import { useEffect, useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Mail, Search, Trash2, RefreshCw,
  Eye, X, ExternalLink, Building2, MapPin, Package
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import AdminLayout from '../components/AdminLayout';
import { PaginationTop, PaginationBottom } from '../components/Pagination';
import api from '../services/api';
import { safeBackdropProps } from '../utils/modalBackdrop';

const isBulkEnquiryItem = (item) =>
  Boolean(
    String(item?.subject || '').toLowerCase().includes('bulk order') ||
    String(item?.message || '').includes('[BULK INSTITUTIONAL ENQUIRY]')
  );

const parseBulkEnquiry = (item) => {
  const raw = String(item?.message || '');
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const out = {
    organization: '',
    estimatedUnits: '',
    category: '',
    embroidery: '',
    deliveryAddress: '',
    customization: '',
    extraNotes: [],
  };

  for (const line of lines) {
    if (line === '[BULK INSTITUTIONAL ENQUIRY]') continue;
    if (line.startsWith('Organization:')) out.organization = line.replace('Organization:', '').trim();
    else if (line.startsWith('Estimated Units:')) out.estimatedUnits = line.replace('Estimated Units:', '').trim();
    else if (line.startsWith('Apparel Category:')) out.category = line.replace('Apparel Category:', '').trim();
    else if (line.startsWith('Embroidery Required:')) out.embroidery = line.replace('Embroidery Required:', '').trim();
    else if (line.startsWith('Delivery Address:')) out.deliveryAddress = line.replace('Delivery Address:', '').trim();
    else if (line.startsWith('Embroidery Details:')) out.customization = line.replace('Embroidery Details:', '').trim();
    else if (line.startsWith('Customization:')) out.customization = line.replace('Customization:', '').trim();
    else if (line.startsWith('Colors, Sizes & Notes:')) {
      const rest = line.replace('Colors, Sizes & Notes:', '').trim();
      if (rest) out.extraNotes.push(rest);
    } else if (line.startsWith('Notes:')) {
      const rest = line.replace('Notes:', '').trim();
      if (rest.startsWith('Delivery Address:')) {
        out.deliveryAddress = rest.replace('Delivery Address:', '').trim();
      } else if (rest) {
        out.extraNotes.push(rest);
      }
    } else {
      out.extraNotes.push(line);
    }
  }
  return out;
};

const ContactEnquiriesAdminPage = () => {
  const [enquiries, setEnquiries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [totalEnquiries, setTotalEnquiries] = useState(0);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL'); // 'ALL' | 'BULK' | 'CONTACT'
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
    try {
      setLoading(true);
      const params = new URLSearchParams({
        page,
        limit,
        search: search.trim(),
      });

      const res = await api.get(`/contact-enquiries?${params.toString()}`);
      if (res.data.success) {
        setEnquiries(res.data.enquiries || []);
        setTotal(res.data.total || 0);
        setTotalPages(res.data.totalPages || 1);
        setTotalEnquiries(res.data.stats?.totalEnquiries || res.data.total || 0);
      }
    } catch (err) {
      console.error('Failed to load contact enquiries:', err);
      toast.error(err.response?.data?.message || 'Failed to load contact enquiries');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [page, limit, search]);

  const bulkCount = useMemo(() => enquiries.filter(isBulkEnquiryItem).length, [enquiries]);
  const contactCount = useMemo(() => enquiries.length - bulkCount, [enquiries, bulkCount]);

  const visibleEnquiries = useMemo(() => {
    if (typeFilter === 'BULK') return enquiries.filter(isBulkEnquiryItem);
    if (typeFilter === 'CONTACT') return enquiries.filter((item) => !isBulkEnquiryItem(item));
    return enquiries;
  }, [enquiries, typeFilter]);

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
      await api.delete(`/contact-enquiries/${id}`);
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
                await api.delete('/contact-enquiries/bulk', { data: { ids: selectedIds } });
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
    <AdminLayout title="Enquiries & Bulk Orders">
      <div className="p-4 sm:p-6 space-y-5 sm:space-y-6 max-w-7xl mx-auto">

        {/* Title Banner */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 sm:p-6 rounded-2xl border border-neutral-200/80 shadow-sm">
          <div>
            <h1 className="font-playfair text-2xl sm:text-[30px] font-bold text-neutral-900 tracking-tight flex items-center gap-2.5">
              <Mail className="w-6 h-6 sm:w-7 sm:h-7 text-[#1a175a] flex-shrink-0" />
              <span>Enquiries &amp; Bulk Orders</span>
            </h1>
            <p className="text-xs sm:text-sm text-neutral-500 mt-1">
              Clearly separated view for institutional bulk orders and general contact messages.
            </p>
          </div>

          <button
            onClick={loadData}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-xs font-semibold rounded-xl border border-neutral-300 transition-all shadow-sm self-stretch sm:self-auto flex-shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh Messages
          </button>
        </div>

        {/* Differentiated Type Filter Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => setTypeFilter('ALL')}
            className={`text-left p-5 rounded-2xl border transition-all flex items-center justify-between cursor-pointer ${
              typeFilter === 'ALL'
                ? 'bg-[#1a175a] text-white border-[#1a175a] shadow-md'
                : 'bg-white text-neutral-900 border-neutral-200/80 hover:border-[#1a175a]/40 shadow-sm'
            }`}
          >
            <div>
              <p className={`text-[11px] font-semibold uppercase tracking-wider ${typeFilter === 'ALL' ? 'text-blue-200' : 'text-neutral-500'}`}>
                All Enquiries
              </p>
              <p className="text-2xl font-bold mt-1">{totalEnquiries}</p>
            </div>
            <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${typeFilter === 'ALL' ? 'bg-white/15 text-white' : 'bg-slate-100 text-[#1a175a]'}`}>
              <Mail className="w-5 h-5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTypeFilter('BULK')}
            className={`text-left p-5 rounded-2xl border transition-all flex items-center justify-between cursor-pointer ${
              typeFilter === 'BULK'
                ? 'bg-[#1a175a] text-white border-[#1a175a] shadow-md'
                : 'bg-white text-neutral-900 border-neutral-200/80 hover:border-[#1a175a]/40 shadow-sm'
            }`}
          >
            <div>
              <p className={`text-[11px] font-semibold uppercase tracking-wider ${typeFilter === 'BULK' ? 'text-blue-200' : 'text-neutral-500'}`}>
                Bulk Orders
              </p>
              <p className="text-2xl font-bold mt-1">{bulkCount}</p>
            </div>
            <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${typeFilter === 'BULK' ? 'bg-white/15 text-white' : 'bg-indigo-50 text-[#1a175a]'}`}>
              <Building2 className="w-5 h-5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTypeFilter('CONTACT')}
            className={`text-left p-5 rounded-2xl border transition-all flex items-center justify-between cursor-pointer ${
              typeFilter === 'CONTACT'
                ? 'bg-emerald-700 text-white border-emerald-700 shadow-md'
                : 'bg-white text-neutral-900 border-neutral-200/80 hover:border-emerald-500/40 shadow-sm'
            }`}
          >
            <div>
              <p className={`text-[11px] font-semibold uppercase tracking-wider ${typeFilter === 'CONTACT' ? 'text-emerald-100' : 'text-neutral-500'}`}>
                Contact Messages
              </p>
              <p className="text-2xl font-bold mt-1">{contactCount}</p>
            </div>
            <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${typeFilter === 'CONTACT' ? 'bg-white/15 text-white' : 'bg-emerald-50 text-emerald-700'}`}>
              <Mail className="w-5 h-5" />
            </div>
          </button>
        </div>

        {/* Filter & Search Bar */}
        <div className="bg-white p-4 rounded-2xl border border-neutral-200/80 shadow-sm flex flex-col sm:flex-row gap-3 sm:gap-4 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 sm:max-w-md">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              placeholder="Search name, hospital, email, subject..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full pl-10 pr-9 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#1a175a]/20 focus:border-[#1a175a]"
            />
            {search && (
              <button
                type="button"
                onClick={() => { setSearch(''); setPage(1); }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 p-0.5"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {selectedIds.length > 0 && (
            <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
              <button
                onClick={handleBulkDelete}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-xl text-xs font-semibold transition-all w-full sm:w-auto shadow-2xs"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Selected ({selectedIds.length})
              </button>
            </div>
          )}
        </div>

        {/* Data Table */}
        <div className="bg-white rounded-2xl border border-neutral-200/80 shadow-sm overflow-hidden">
          <PaginationTop
            page={page}
            limit={limit}
            total={total}
            onPageChange={setPage}
            onLimitChange={(l) => { setLimit(l); setPage(1); }}
          />

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[820px]">
              <thead>
                <tr className="bg-neutral-50 border-b border-neutral-200 text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">
                  <th className="p-4 w-10">
                    <input
                      type="checkbox"
                      checked={visibleEnquiries.length > 0 && selectedIds.length === visibleEnquiries.length}
                      onChange={handleSelectAll}
                      className="rounded border-neutral-300 text-[#1a175a] focus:ring-[#1a175a]"
                    />
                  </th>
                  <th className="p-4 whitespace-nowrap">Type</th>
                  <th className="p-4 whitespace-nowrap">Date &amp; Time</th>
                  <th className="p-4 whitespace-nowrap">Contact / Facility</th>
                  <th className="p-4 whitespace-nowrap">Email / Phone</th>
                  <th className="p-4 whitespace-nowrap">Summary</th>
                  <th className="p-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 text-sm">
                {loading ? (
                  <tr>
                    <td colSpan="7" className="p-8 text-center text-neutral-400">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="w-6 h-6 animate-spin text-[#1a175a]" />
                        <span>Loading enquiries...</span>
                      </div>
                    </td>
                  </tr>
                ) : visibleEnquiries.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="p-8 text-center text-neutral-500">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <Mail className="w-8 h-8 text-neutral-300" />
                        <span className="font-semibold text-neutral-700">No enquiries found</span>
                        <span className="text-xs text-neutral-400">Try switching the filter tab or clearing your search.</span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  visibleEnquiries.map((item) => {
                    const isBulk = isBulkEnquiryItem(item);
                    const parsedBulk = isBulk ? parseBulkEnquiry(item) : null;
                    return (
                      <tr key={item.id} className="hover:bg-neutral-50/70 transition-colors">
                        <td className="p-4">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(item.id)}
                            onChange={() => handleSelectOne(item.id)}
                            className="rounded border-neutral-300 text-[#1a175a] focus:ring-[#1a175a]"
                          />
                        </td>
                        <td className="p-4 whitespace-nowrap">
                          {isBulk ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-50 text-[#1a175a] border border-indigo-200/80">
                              <Building2 className="w-3 h-3" />
                              Bulk Order
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                              <Mail className="w-3 h-3" />
                              Contact
                            </span>
                          )}
                        </td>
                        <td className="p-4 text-xs text-neutral-500 whitespace-nowrap">
                          {new Date(item.createdAt).toLocaleString('en-IN', {
                            month: 'short', day: 'numeric', year: 'numeric',
                            hour: '2-digit', minute: '2-digit'
                          })}
                        </td>
                        <td className="p-4 min-w-[140px] max-w-[200px]">
                          <div className="font-semibold text-neutral-900 truncate">{item.name}</div>
                          {isBulk && parsedBulk?.organization && (
                            <div className="text-[11px] text-neutral-500 truncate mt-0.5">
                              {parsedBulk.organization}
                            </div>
                          )}
                        </td>
                        <td className="p-4 text-xs space-y-0.5 min-w-[180px] max-w-[230px]">
                          <a
                            href={`mailto:${item.email}`}
                            className="text-[#1a175a] hover:underline font-medium block truncate"
                            title={item.email}
                          >
                            {item.email}
                          </a>
                          {item.phone && (
                            <span className="text-neutral-500 block truncate" title={item.phone}>
                              {item.phone}
                            </span>
                          )}
                        </td>
                        <td className="p-4 text-xs min-w-[220px] max-w-sm">
                          {isBulk ? (
                            <div className="space-y-0.5">
                              <div className="font-semibold text-neutral-800 truncate">
                                {[parsedBulk?.category, parsedBulk?.estimatedUnits].filter(Boolean).join(' • ') || item.subject}
                              </div>
                              {parsedBulk?.deliveryAddress && (
                                <div className="text-neutral-500 truncate" title={parsedBulk.deliveryAddress}>
                                  {parsedBulk.deliveryAddress}
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="space-y-0.5">
                              <div className="font-semibold text-neutral-800 truncate" title={item.subject}>
                                {item.subject || 'General Inquiry'}
                              </div>
                              <p className="text-neutral-500 truncate" title={item.message}>
                                {item.message}
                              </p>
                            </div>
                          )}
                        </td>
                        <td className="p-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => openDetailModal(item)}
                              className="p-1.5 text-neutral-500 hover:text-[#1a175a] hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                              title="View Details"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDelete(item.id, item.name)}
                              className="p-1.5 text-neutral-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                              title="Delete"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <PaginationBottom
            page={page}
            totalPages={totalPages}
            onPageChange={setPage}
          />
        </div>

        {/* View Details Modal */}
        <AnimatePresence>
          {modalOpen && selectedEnquiry && (() => {
            const modalIsBulk = isBulkEnquiryItem(selectedEnquiry);
            const bulkInfo = modalIsBulk ? parseBulkEnquiry(selectedEnquiry) : null;
            return (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 md:p-6 bg-black/50 backdrop-blur-sm"
                {...safeBackdropProps(() => setModalOpen(false))}
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.96, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 8 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                  className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden border border-neutral-200"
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
                            {modalIsBulk ? 'Bulk Order' : 'Contact'}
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
