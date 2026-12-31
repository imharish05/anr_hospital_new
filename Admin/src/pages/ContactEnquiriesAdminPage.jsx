import { getImageUrl as bulkImageUrl } from '../utils/imageUrl';
import { stages, parseBulkEnquiry } from '../utils/bulkRequests';
import { useEffect, useState, useRef } from 'react';
import { useSelector } from 'react-redux';
import { checkPermission } from '../utils/rbac';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Mail, Search, Trash2, RefreshCw,
  Eye, X, ExternalLink, Building2, MapPin, Package
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import AdminLayout from '../components/AdminLayout';
import { PaginationBottom } from '../components/Pagination';
import api from '../services/api';
import { safeBackdropProps } from '../utils/modalBackdrop';

const ContactEnquiriesAdminPage = ({ bulk = false }) => {
  const rowGrid = bulk
    ? 'px-4 gap-3 lg:grid-cols-[18px_100px_minmax(0,1.1fr)_minmax(0,1fr)_140px_110px]'
    : 'px-4 gap-3 lg:grid-cols-[18px_100px_minmax(0,1.1fr)_minmax(0,1fr)_140px_70px]';
  const admin = useSelector(state => state.auth.admin);
  const canUpdate = checkPermission(admin, bulk ? 'update_orders' : 'manage_customers');
  const labels = bulk ? stages : { PENDING: 'New', IN_PROGRESS: 'In progress', RESOLVED: 'Resolved' };
  const stageOptions = Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>);
  const canDelete = checkPermission(admin, 'delete_contact_enquiry');
  const endpoint = bulk ? '/bulk-orders' : '/contact-enquiries';
  const title = bulk ? 'Bulk Orders' : 'Contact Enquiries';
  const latest = useRef(0);
  const [saving, setSaving] = useState(null);
  const [enquiries, setEnquiries] = useState([]);
  const [loading, setLoading] = useState(true);


  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(15);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [selectedIds, setSelectedIds] = useState([]);

  // Detail Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedEnquiry, setSelectedEnquiry] = useState(null);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && modalOpen) {
        setModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalOpen]);

  const loadData = async () => {
    const request = ++latest.current;
    setSelectedIds([]);
    try {
      setLoading(true);
      const params = new URLSearchParams({
        page,
        limit,
        search: search.trim(), status,
      });

      const res = await api.get(endpoint + '?' + params.toString());
      if (request !== latest.current) return;
      if (res.data.success) {
        setEnquiries(res.data.enquiries || []);
        setTotal(res.data.total || 0);
        setTotalPages(res.data.totalPages || 1);
        if (page > (res.data.totalPages || 1)) setPage(res.data.totalPages || 1);
      }
    } catch (err) {
      if (request === latest.current) toast.error(err.response?.data?.message || 'Failed to load ' + title);
    } finally {
      if (request === latest.current) setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    return () => { latest.current += 1; };
  }, [page, limit, search, status, endpoint]);

  const visibleEnquiries = enquiries;

  async function updateStage(item, next) {
    setSaving(item.id);
    try {
      const { data } = await api.put(endpoint + '/' + item.id, { status: next });
      setSelectedEnquiry(prev => prev?.id === item.id ? data.enquiry : prev);
      window.dispatchEvent(new Event('pendingCountsChanged'));
      toast.success('Request #' + item.id + ' updated to ' + labels[next]);
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to save status');
    } finally {
      setSaving(null);
    }
  }

  const stageControl = item => canUpdate ? (
    <select value={item.status} aria-label={'Status for request ' + item.id}
      disabled={saving !== null || loading} onChange={e => updateStage(item, e.target.value)}
      className={'w-full max-w-[150px] rounded-lg border px-2 py-2 text-xs font-semibold disabled:opacity-60 ' +
        (item.status === 'PENDING' ? 'bg-amber-50 border-amber-200 text-amber-900' :
          ['RESOLVED','DELIVERED'].includes(item.status) ? 'bg-emerald-50 border-emerald-200 text-emerald-800' :
          'bg-white border-neutral-200 text-indigo-950')}>
      {stageOptions}
    </select>
  ) : <span className="text-sm">{labels[item.status]}</span>;

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(visibleEnquiries.map(item => item.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectOne = (id) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const openDetailModal = (enquiry) => {
    setSelectedEnquiry(enquiry);
    setModalOpen(true);
  };

  const executeDelete = async (id) => {
    try {
      await api.delete(endpoint + '/' + id);
      window.dispatchEvent(new Event('pendingCountsChanged'));
      toast.success('Enquiry deleted successfully');
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete enquiry');
    }
  };

  const handleDelete = (id, customerName) => {
    toast((t) => (
      <div className="flex flex-col items-center text-center gap-2 p-1">
        <p className="text-sm font-semibold text-neutral-800">Delete enquiry from {customerName}?</p>
        <p className="text-xs text-neutral-600 max-w-xs">
          Are you sure you want to permanently delete this message?
        </p>
        <div className="flex justify-center items-center gap-3 mt-2 w-full">
          <button
            onClick={() => {
              toast.dismiss(t.id);
              executeDelete(id);
            }}
            className="px-3.5 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold uppercase transition-colors rounded shadow-sm"
          >
            Yes, Delete
          </button>
          <button
            onClick={() => toast.dismiss(t.id)}
            className="px-3.5 py-1.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-xs font-semibold uppercase transition-colors rounded border border-neutral-200"
          >
            Cancel
          </button>
        </div>
      </div>
    ), { duration: 5000, position: 'top-center' });
  };

  const handleBulkDelete = () => {
    if (selectedIds.length === 0) return;
    toast((t) => (
      <div className="flex flex-col items-center text-center gap-2 p-1">
        <p className="text-sm font-semibold text-neutral-800">Delete {selectedIds.length} Enquiries?</p>
        <p className="text-xs text-neutral-600 max-w-xs">
          This action will permanently delete all selected enquiries.
        </p>
        <div className="flex justify-center items-center gap-3 mt-2 w-full">
          <button
            onClick={async () => {
              toast.dismiss(t.id);
              try {
                await api.delete(endpoint + '/bulk', { data: { ids: selectedIds } });
                window.dispatchEvent(new Event('pendingCountsChanged'));
                toast.success(`Deleted ${selectedIds.length} enquiries`);
                setSelectedIds([]);
                loadData();
              } catch (err) {
                toast.error('Bulk deletion failed');
              }
            }}
            className="px-3.5 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold uppercase transition-colors rounded shadow-sm"
          >
            Yes, Delete All
          </button>
          <button
            onClick={() => toast.dismiss(t.id)}
            className="px-3.5 py-1.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-xs font-semibold uppercase transition-colors rounded border border-neutral-200"
          >
            Cancel
          </button>
        </div>
      </div>
    ), { duration: 5000, position: 'top-center' });
  };

  return (
    <AdminLayout title={title}>
      <div className="space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-neutral-900">{title}</h1>
            <span className="rounded-md bg-indigo-50 px-2 py-1 text-xs font-semibold text-indigo-950">{total}</span>
          </div>
          <button type="button" disabled={saving !== null || loading} onClick={loadData}
            className="inline-flex items-center gap-2 rounded-lg bg-white border px-3 h-9 text-xs font-semibold">
            <RefreshCw size={14} /> Refresh
          </button>
        </header>
        <section className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
          <div className="flex flex-wrap items-center gap-3 p-4">
            <div className="relative w-full sm:flex-1 sm:max-w-md">
              <Search size={15} className="absolute left-3 top-3 text-neutral-400" />
              <input type="search" aria-label={'Search ' + title} value={search} disabled={saving !== null}
                placeholder={bulk ? 'Search facility, phone or email' : 'Search name, email or subject'}
                onChange={e => { setSearch(e.target.value); setPage(1); }}
                className="w-full h-10 pl-9 pr-3 border rounded-lg text-sm" />
            </div>
            <select value={status} aria-label="Filter by status" disabled={saving !== null}
              onChange={e => { setStatus(e.target.value); setPage(1); }}
              className="h-10 rounded-lg border px-3 text-sm bg-white">
              <option value="ALL">All statuses</option>
              {stageOptions}
            </select>
            {selectedIds.length > 0 && <button onClick={handleBulkDelete} className="text-xs text-red-700 font-semibold">Delete selected ({selectedIds.length})</button>}
            <label className="ml-auto flex items-center gap-2 text-xs text-neutral-600">Rows
              <select value={limit} onChange={e => { setLimit(Number(e.target.value)); setPage(1); }}
                className="h-10 rounded-lg border bg-white px-2">
                {[10,15,25,50,100].map(n => <option key={n}>{n}</option>)}
              </select>
            </label>
          </div>
          <div className={rowGrid + ' hidden lg:grid bg-slate-50 text-xs font-semibold text-slate-600 border-t py-3'}>
            <div>{canDelete && <input type="checkbox" aria-label="Select all on this page" checked={enquiries.length > 0 && selectedIds.length === enquiries.length} onChange={handleSelectAll} />}</div>
            <span>Received</span>
            <span>{bulk ? 'Facility & contact' : 'Customer'}</span>
            <span>{bulk ? 'Request' : 'Message'}</span>
            <span>Status</span>
            <span className="text-right">Actions</span>
          </div>
          {loading ? <p role="status" className="border-t py-10 text-center text-sm">Loading...</p> :
            !enquiries.length ? <div className="border-t py-12 text-center text-sm text-neutral-600">
              {status !== 'ALL' || search ? 'No matches. Clear your search or change the status.' : bulk ? 'New bulk order requests will appear here.' : 'New contact messages will appear here.'}
            </div> :
            enquiries.map(item => {
              const details = bulk ? parseBulkEnquiry(item) : null;
              const received = new Date(item.createdAt);
              return (
                <article key={item.id} className={rowGrid + ' grid grid-cols-[1fr_auto] items-center border-t py-4 hover:bg-slate-50'}>
                  <div className="lg:block flex items-center gap-2">
                    {canDelete && <input type="checkbox" aria-label={'Select request ' + item.id}
                      checked={selectedIds.includes(item.id)} onChange={() => handleSelectOne(item.id)} />}
                    <span className="lg:hidden text-xs text-slate-500">#{item.id}</span>
                  </div>
                  <div className="text-xs text-slate-500 text-right lg:text-left">
                    <div className="font-medium text-neutral-800">{received.toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})}</div>
                    {received.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})}
                  </div>
                  <div className="min-w-0 col-span-2 lg:col-span-1 text-xs space-y-1">
                    <div className="text-sm font-semibold text-neutral-900 break-words">{details?.organization || item.name}</div>
                    {details?.organization && details.organization !== item.name && <div>{item.name}</div>}
                    <a className="block break-all text-indigo-900 hover:underline" href={'mailto:' + item.email}>{item.email}</a>
                    {item.phone && <a className="block text-slate-600 hover:underline" href={'tel:' + item.phone}>{item.phone}</a>}
                  </div>
                  <div className="min-w-0 col-span-2 lg:col-span-1 space-y-1 text-xs text-slate-600">
                    <button type="button" className="block text-left font-semibold text-neutral-900 hover:underline break-words" onClick={() => openDetailModal(item)}>
                      #{item.id} &middot; {details?.category || item.subject}
                    </button>
                    {bulk ? <>
                      <div className="flex flex-wrap gap-1">
                        <span className="rounded-md bg-indigo-50 text-indigo-900 px-2 py-1">{details.estimatedUnits}</span>
                        {item.referenceType && <span className="rounded-md px-2 py-1 bg-emerald-50 text-emerald-800">Reference attached</span>}
                      </div>
                      {details.subcategory && <p>{details.subcategory}</p>}
                      {details.product && <p className="break-words">{details.product}</p>}
                      {details.embroidery && <div>Embroidery &middot; {details.embroidery}</div>}
                    </> : <p className="line-clamp-2 break-words">{item.message}</p>}
                  </div>
                  <div className="min-w-0">{stageControl(item)}</div>
                  <div className="flex justify-end items-center">
                    <button type="button" title="View details" aria-label={'View request ' + item.id} onClick={() => openDetailModal(item)} className="inline-flex items-center gap-1 p-2 rounded-md text-indigo-950 hover:bg-indigo-50"><Eye size={16} />{bulk && <span className="text-xs font-semibold">View</span>}</button>
                    {canDelete && <button type="button" title="Delete" aria-label={'Delete request ' + item.id} onClick={() => handleDelete(item.id,item.name)} className="p-2 rounded-md text-neutral-500 hover:text-red-700"><Trash2 size={16} /></button>}
                  </div>
                </article>
              );
            })}
          {totalPages > 1 && <PaginationBottom page={page} total={total} limit={limit} totalPages={totalPages} onPageChange={setPage} />}
        </section>

        {/* View Details Modal */}
        <AnimatePresence>
          {modalOpen && selectedEnquiry && (() => {
            const modalIsBulk = bulk;
            const bulkInfo = modalIsBulk ? parseBulkEnquiry(selectedEnquiry) : null;
            return (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 md:p-6 bg-black/50"
                {...safeBackdropProps(() => setModalOpen(false))}
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.96, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 8 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                  className="bg-white rounded-2xl shadow-md w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden border border-neutral-200"
                >
                  {/* Modal Header */}
                  <div className="flex items-center justify-between p-4 sm:p-5 border-b border-neutral-100 bg-neutral-50/60 flex-shrink-0">
                    <div className="flex items-center gap-3 min-w-0 mr-2">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold flex-shrink-0 ${
                        modalIsBulk ? 'bg-indigo-100 text-[#1a175a]' : 'bg-emerald-100 text-emerald-700'
                      }`}>
                        {modalIsBulk ? <Building2 className="w-5 h-5" /> : <Mail className="w-5 h-5" />}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="font-playfair text-lg sm:text-xl font-semibold text-neutral-900 truncate">
                            {modalIsBulk ? `Bulk Order #${selectedEnquiry.id}` : `Contact Enquiry #${selectedEnquiry.id}`}
                          </h3>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            modalIsBulk ? 'bg-indigo-50 text-[#1a175a] border border-indigo-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}>
                            {labels[selectedEnquiry.status]}
                          </span>
                        </div>
                        <p className="text-xs text-neutral-500 truncate mt-0.5">
                          Submitted on {new Date(selectedEnquiry.createdAt).toLocaleString()}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      className="w-8 h-8 rounded-full bg-neutral-100 hover:bg-neutral-200 text-neutral-500 hover:text-neutral-800 flex items-center justify-center transition-colors flex-shrink-0 cursor-pointer"
                      title="Close"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Modal Content */}
                  <div className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1">
                    {modalIsBulk ? (
                      <>
                        <div className="bg-slate-50/90 p-4 sm:p-5 rounded-xl border border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <span className="text-neutral-900 font-bold block text-xs mb-1">
                              Organization / Hospital
                            </span>
                            <span className="text-neutral-700 font-normal text-sm block break-words">
                              {bulkInfo.organization || '—'}
                            </span>
                          </div>
                          <div>
                            <span className="text-neutral-900 font-bold block text-xs mb-1">
                              Contact Person
                            </span>
                            <span className="text-neutral-700 font-normal text-sm block break-words">
                              {selectedEnquiry.name || '—'}
                            </span>
                          </div>
                          <div>
                            <span className="text-neutral-900 font-bold block text-xs mb-1">
                              Email Address
                            </span>
                            <a href={`mailto:${selectedEnquiry.email}`} className="text-[#1a175a] hover:underline font-normal text-sm inline-flex items-center gap-1 break-all">
                              {selectedEnquiry.email}
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          </div>
                          <div>
                            <span className="text-neutral-900 font-bold block text-xs mb-1">
                              Phone Number
                            </span>
                            <a href={`tel:${selectedEnquiry.phone}`} className="text-neutral-700 hover:text-[#1a175a] font-normal text-sm">
                              {selectedEnquiry.phone || '—'}
                            </a>
                          </div>
                        </div>

                        <div className="bg-indigo-50/40 p-4 sm:p-5 rounded-xl border border-indigo-100 grid grid-cols-1 sm:grid-cols-3 gap-4">
                          <div>
                            <span className="text-neutral-900 font-bold block text-xs mb-1">
                              Uniform Category
                            </span>
                            <span className="text-neutral-700 font-normal text-sm flex items-center gap-1.5">
                              <Package className="w-3.5 h-3.5 text-[#1a175a] shrink-0" />
                              {bulkInfo.category || '—'}
                            </span>
                          </div>
                          <div>
                            <span className="text-neutral-900 font-bold block text-xs mb-1">
                              Quantity Tier
                            </span>
                            <span className="text-neutral-700 font-normal text-sm">
                              {bulkInfo.estimatedUnits || '—'}
                            </span>
                          </div>
                          <div>
                            <span className="text-neutral-900 font-bold block text-xs mb-1">
                              Embroidery Required
                            </span>
                            <span className="text-neutral-700 font-normal text-sm">
                              {bulkInfo.embroidery || 'No'}
                            </span>
                          </div>
                        </div>

                        {bulkInfo.subcategory && <p className="text-sm"><strong>Subcategory</strong> &middot; {bulkInfo.subcategory}</p>}
                        {bulkInfo.product && <p className="text-sm break-words"><strong>Product or SKU</strong> &middot; {bulkInfo.product}</p>}
                        {bulkInfo.uniforms.map((text,i) => {
                          const logo = text.match(/ \| (\/uploads\/embroidery\/[a-zA-Z0-9_.-]+\.(?:png|jpe?g|webp))$/i);
                          return <div key={i} className="rounded-lg border border-slate-200 bg-white p-3 text-sm break-words">
                            {logo ? text.slice(0,logo.index) : text}
                            {logo && <a className="block mt-2 underline" target="_blank" rel="noopener noreferrer" href={bulkImageUrl(logo[1])}>View embroidery logo</a>}
                          </div>;
                        })}
                        {bulkInfo.deliveryAddress && (
                          <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-1.5">
                            <span className="text-neutral-900 font-bold text-xs flex items-center gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-[#1a175a]" />
                              Delivery Address
                            </span>
                            <p className="text-sm text-neutral-700 font-normal leading-relaxed break-words">
                              {bulkInfo.deliveryAddress}
                            </p>
                          </div>
                        )}

                        {bulkInfo.customization && (
                          <div className="bg-neutral-50 p-4 rounded-xl border border-neutral-200/80 space-y-1.5">
                            <span className="text-neutral-900 font-bold block text-xs">
                              Embroidery / Logo Details
                            </span>
                            <p className="text-sm text-neutral-700 font-normal break-words leading-relaxed">
                              {bulkInfo.customization}
                            </p>
                          </div>
                        )}

                        {selectedEnquiry.referenceType && <button className="rounded-lg bg-[#1a175a] px-4 py-3 text-white text-sm font-semibold" onClick={async ()=>{
                          try {
                            const {data} = await api.get('/bulk-orders/'+selectedEnquiry.id+'/reference',{responseType:'blob'});
                            const link = document.createElement('a');
                            link.href = URL.createObjectURL(data);
                            link.download = 'reference-'+selectedEnquiry.id+'.'+selectedEnquiry.referenceType;
                            link.click();
                            setTimeout(()=>URL.revokeObjectURL(link.href),60000);
                          } catch {toast.error('Unable to download reference');}
                        }}>Download reference ({selectedEnquiry.referenceType})</button>}
                        {bulkInfo.extraNotes.length > 0 && (
                          <div className="bg-neutral-50 p-4 rounded-xl border border-neutral-200/80 space-y-1.5">
                            <span className="text-neutral-900 font-bold block text-xs">
                              Colors, Sizes &amp; Additional Notes
                            </span>
                            <p className="text-sm text-neutral-700 font-normal whitespace-pre-wrap break-words leading-relaxed">
                              {bulkInfo.extraNotes.join('\n')}
                            </p>
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="bg-neutral-50/90 p-4 sm:p-5 rounded-xl border border-neutral-200/80 grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
                          <div className="min-w-0">
                            <span className="text-neutral-900 font-bold block text-xs mb-1">
                              Customer Name
                            </span>
                            <span className="text-neutral-700 font-normal text-sm break-words block">
                              {selectedEnquiry.name || 'Anonymous'}
                            </span>
                          </div>

                          <div className="min-w-0">
                            <span className="text-neutral-900 font-bold block text-xs mb-1">
                              Subject
                            </span>
                            <span className="text-neutral-700 font-normal text-sm break-words block">
                              {selectedEnquiry.subject || 'General Inquiry'}
                            </span>
                          </div>

                          <div className="min-w-0">
                            <span className="text-neutral-900 font-bold block text-xs mb-1">
                              Email Address
                            </span>
                            {selectedEnquiry.email ? (
                              <a
                                href={`mailto:${selectedEnquiry.email}`}
                                className="text-[#1a175a] hover:underline font-normal text-sm inline-flex items-center gap-1.5 break-all max-w-full group"
                                title={selectedEnquiry.email}
                              >
                                <span className="break-all">{selectedEnquiry.email}</span>
                                <ExternalLink className="w-3.5 h-3.5 flex-shrink-0 text-[#1a175a]" />
                              </a>
                            ) : (
                              <span className="text-neutral-400 italic text-sm">Not provided</span>
                            )}
                          </div>

                          <div className="min-w-0">
                            <span className="text-neutral-900 font-bold block text-xs mb-1">
                              Phone Number
                            </span>
                            {selectedEnquiry.phone ? (
                              <a
                                href={`tel:${selectedEnquiry.phone}`}
                                className="text-neutral-700 hover:text-[#1a175a] hover:underline font-normal text-sm break-all inline-block"
                              >
                                {selectedEnquiry.phone}
                              </a>
                            ) : (
                              <span className="text-neutral-400 italic text-sm">Not provided</span>
                            )}
                          </div>
                        </div>

                        <div className="space-y-2">
                          <label className="block text-xs font-bold text-neutral-900">
                            Message
                          </label>
                          <div className="bg-blue-50/40 p-4 sm:p-5 rounded-xl border border-blue-200/60 text-sm font-normal text-neutral-700 leading-relaxed whitespace-pre-wrap break-words font-sans max-h-60 overflow-y-auto">
                            {selectedEnquiry.message || <span className="text-neutral-400 italic">No message content provided.</span>}
                          </div>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Footer Close Button */}
                  <div className="flex items-center justify-end p-4 sm:p-5 border-t border-neutral-100 bg-neutral-50/50 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      className="px-5 py-2 bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold rounded-xl transition-colors shadow-xs cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                </motion.div>
              </div>
            );
          })()}
        </AnimatePresence>

      </div>
    </AdminLayout>
  );
};

export default ContactEnquiriesAdminPage;
