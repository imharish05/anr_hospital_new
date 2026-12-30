import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, X, Copy, Edit, Trash2, RefreshCw, Package } from 'lucide-react';
import { getImageUrl } from '../utils/imageUrl';
import { toast } from 'react-hot-toast';
import AdminLayout from '../components/AdminLayout';
import Switch from '../components/Switch';
import { PaginationTop, PaginationBottom } from '../components/Pagination';
import api from '../services/api';
import { checkPermission } from '../utils/rbac';
import { safeBackdropProps } from '../utils/modalBackdrop';
import { useFormValidation, ERROR_INPUT_CLASS } from '../utils/formValidation';

function ProductThumbnail({ product }) {
  const [failed, setFailed] = useState('');
  const image = product?.defaultProductImage || product?.images?.[0] ||
    product?.variants?.find(v => v.image)?.image;
  const src = image && getImageUrl(image);
  const style = 'size-11 shrink-0 rounded-lg border border-slate-200 bg-slate-50';
  return src && failed !== src
    ? <img src={src} alt="" loading="lazy" onError={() => setFailed(src)} className={style + ' object-contain'} />
    : <Package aria-hidden="true" className={style + ' p-2.5 text-slate-400'} />;
}

const getTodayDateStr = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Coupon days are stored as Indian calendar days (00:00 – 23:59 IST), so read them back the same way
const IST_OFFSET_MS = 330 * 60 * 1000;
const toDateInput = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
};

const CouponsAdminPage = () => {
  const { admin } = useSelector((s) => s.auth);
  const canAddCoupon = checkPermission(admin, 'add_coupon');
  const canEditCoupon = checkPermission(admin, 'edit_coupon');
  const canDeleteCoupon = checkPermission(admin, 'delete_coupon');
  const canShowActions = canEditCoupon || canDeleteCoupon;

  const couponHeaders = ['Code', 'Type', 'Value', 'Min Order', 'Limit (Per Person)', 'Total Used', 'Valid Until', 'Status'];
  if (canShowActions) couponHeaders.push('Actions');

  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { fieldErrors, clearFieldError, validateFields } = useFormValidation();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ code: '', type: 'PERCENT', value: '', minOrderValue: 0, maxDiscount: '', usageLimit: 1, validFrom: '', validTo: '', isActive: true });

  const [products, setProducts] = useState([]);
  const [productSearch, setProductSearch] = useState('');
  const [catalogue, setCatalogue] = useState('loading');
  const selected = form.eligibleProductIds;
  const restricted = Array.isArray(selected);
  useEffect(() => {
    if (!modalOpen || !restricted) return;
    const controller = new AbortController();
    setCatalogue('loading');
    setProductSearch('');
    (async () => {
      const rows = [];
      for (let page = 1; ; page++) {
        const {data} = await api.get('/products', {params:{admin:true,page,limit:100},signal:controller.signal});
        if (!data.success) throw new Error();
        rows.push(...data.products);
        if (page >= (data.totalPages || 1) || !data.products.length) break;
      }
      setProducts(rows);
      setCatalogue('ready');
    })().catch(() => { if (!controller.signal.aborted) setCatalogue('error'); });
    return () => controller.abort();
  }, [modalOpen, restricted]);

  const todayStr = getTodayDateStr();

  const load = async () => {
    try {
      setLoading(true);
      const query = `/coupons?page=${page}&limit=${limit}${search ? `&search=${encodeURIComponent(search)}` : ''}`;
      const res = await api.get(query).catch(() => ({ data: { coupons: [] } }));
      setCoupons(res.data?.coupons || []);
      setTotal(res.data?.total || 0);
      setTotalPages(res.data?.totalPages || 1);
    } catch { } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [page, limit, search]);

  const openAddModal = () => {
    setForm({ code: '', type: 'PERCENT', value: '', minOrderValue: 0, maxDiscount: '', usageLimit: 1, validFrom: todayStr, validTo: '', isActive: true });
    setEditingId(null);
    setPreviewOpen(false);
    setModalOpen(true);
  };

  const handleEdit = (coupon) => {
    setForm({
      code: coupon.code,
      type: coupon.type,
      value: coupon.value,
      eligibleProductIds: coupon.eligibleProductIds ?? null,
      sameProductOnly: Boolean(coupon.sameProductOnly),
      minQuantity: coupon.minQuantity || 1,
      minOrderValue: coupon.minOrderValue || 0,
      maxDiscount: Number(coupon.maxDiscount) > 0 ? coupon.maxDiscount : '',
      usageLimit: coupon.usageLimit !== null && coupon.usageLimit !== undefined ? coupon.usageLimit : '',
      validFrom: toDateInput(coupon.validFrom),
      validTo: toDateInput(coupon.validUntil || coupon.validTo),
      isActive: coupon.isActive ?? true
    });
    setEditingId(coupon.id);
    setPreviewOpen(false);
    setModalOpen(true);
  };

  const executeDelete = async (id) => {
    try {
      await api.delete(`/coupons/${id}`);
      toast.success('Coupon deleted successfully.');
      load();
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.message || 'Failed to delete coupon');
    }
  };

  const handleDelete = (id) => {
    toast((t) => (
      <div className="flex flex-col items-center text-center gap-2 p-1">
        <p className="text-sm font-semibold text-neutral-800">Confirm Deletion</p>
        <p className="text-xs text-neutral-600 max-w-xs">
          Are you sure you want to permanently delete this coupon? This action cannot be undone.
        </p>
        <div className="flex justify-center items-center gap-3 mt-2 w-full">
          <button
            onClick={() => {
              toast.dismiss(t.id);
              executeDelete(id);
            }}
            className="px-3.5 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold uppercase tracking-wider transition-colors rounded shadow-sm"
          >
            Yes, Delete
          </button>
          <button
            onClick={() => toast.dismiss(t.id)}
            className="px-3.5 py-1.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-xs font-semibold uppercase tracking-wider transition-colors rounded border border-neutral-200"
          >
            Cancel
          </button>
        </div>
      </div>
    ), { duration: 6000, position: 'top-center', style: { minWidth: '350px' } });
  };

  const handleToggleActive = async (coupon) => {
    if (!canEditCoupon) return;
    const previousStatus = coupon.isActive;
    const nextStatus = !previousStatus;

    // 1. Optimistic UI update
    setCoupons((prev) => prev.map((c) => (c.id === coupon.id ? { ...c, isActive: nextStatus } : c)));

    try {
      // 2. Silent backend sync
      await api.put(`/coupons/${coupon.id}`, { isActive: nextStatus });
      toast.success(`Coupon status updated to ${nextStatus ? 'Active' : 'Inactive'}`);
    } catch (err) {
      // 3. Rollback on error
      setCoupons((prev) => prev.map((c) => (c.id === coupon.id ? { ...c, isActive: previousStatus } : c)));
      console.error(err);
      toast.error(err.response?.data?.message || 'Failed to toggle status');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setPreviewOpen(false);
    if (restricted && !selected.length && form.isActive) {
      toast.error('Select at least one product before activating this coupon.');
      document.getElementById('coupon-products')?.focus();
      return;
    }
    const code = String(form.code || '').trim().toUpperCase();
    const value = Number(form.value);
    const minOrderValue = form.minOrderValue === '' || form.minOrderValue === null ? 0 : Number(form.minOrderValue);
    const hasCap = form.type === 'PERCENT' && form.maxDiscount !== '' && form.maxDiscount !== null && Number(form.maxDiscount) > 0;

    const units = Number(form.minQuantity ?? 1);
    const isValid = validateFields([
      { key: 'minQuantity', id: 'coup-qty', invalid: !Number.isInteger(units) || units < 1 || units > 100000, message: 'Enter 1 to 100,000 whole items.' },
      { key: 'code', id: 'coup-code', invalid: !code, message: 'Enter a coupon code.' },
      { key: 'value', id: 'coup-val', invalid: !Number.isFinite(value) || value <= 0, message: 'Coupon value must be greater than 0.' },
      { key: 'value', id: 'coup-val', invalid: form.type === 'PERCENT' && value > 100, message: 'A percentage coupon cannot be more than 100%.' },
      { key: 'minOrderValue', id: 'coup-min', invalid: !Number.isFinite(minOrderValue) || minOrderValue < 0, message: 'Min Order cannot be negative.' },
      { key: 'validFrom', id: 'coup-from', invalid: !editingId && Boolean(form.validFrom) && form.validFrom < todayStr, message: 'Valid From date cannot be in the past.' },
      { key: 'validTo', id: 'coup-to', invalid: Boolean(form.validTo) && form.validTo < todayStr, message: 'Valid To date cannot be in the past.' },
      { key: 'validTo', id: 'coup-to', invalid: Boolean(form.validFrom && form.validTo) && form.validTo < form.validFrom, message: 'Valid To date cannot be earlier than Valid From date.' },
    ]);
    if (!isValid) return;

    setSaving(true);
    try {
      if (form.type === 'PERCENT' && form.maxDiscount !== '' && Number(form.maxDiscount) < 0) {
        toast.error('Max Disc cannot be negative');
        return;
      }

      const payload = {
        ...form,
        code,
        value,
        minQuantity: Number(form.minQuantity ?? 1), minOrderValue,
        // Blank = no cap. Sent as null so it is never stored as a ₹0 cap.
        maxDiscount: hasCap ? Number(form.maxDiscount) : null,
        usageLimit: form.usageLimit === '' || form.usageLimit === null || form.usageLimit === undefined || form.usageLimit === '0' || form.usageLimit === 0 ? null : Number(form.usageLimit)
      };

      if (editingId) {
        await api.put(`/coupons/${editingId}`, payload);
        toast.success('Coupon updated successfully.');
      } else {
        await api.post('/coupons', payload);
        toast.success('Coupon created successfully.');
      }
      setModalOpen(false);
      setForm({ code: '', type: 'PERCENT', value: '', minOrderValue: 0, maxDiscount: '', usageLimit: 1, validFrom: todayStr, validTo: '', isActive: true });
      setEditingId(null);
      load();
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.message || 'Failed to save coupon');
    } finally {
      setSaving(false);
    }
  };

  const fieldStyle = 'mt-1 block w-full min-w-0 rounded-lg border bg-white px-3 h-10 text-sm font-normal text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-700';
  const field = (key, id, label, props = {}) => (
    <label className="block min-w-0 text-xs font-semibold text-slate-700" htmlFor={id}>
      {label}
      <input id={id} type="number" value={form[key] ?? (key === 'minQuantity' ? 1 : '')}
        className={fieldStyle + ' ' + (fieldErrors[key] ? ERROR_INPUT_CLASS : 'border-slate-300')}
        onChange={e => {
          const value = key === 'code' ? e.target.value.toUpperCase() : e.target.value;
          setForm(prev => ({...prev, [key]:value}));
          clearFieldError(key);
        }} {...props} />
      {fieldErrors[key] && <span role="alert" className="block mt-1 text-red-600">{fieldErrors[key]}</span>}
    </label>
  );
  const percent = form.type === 'PERCENT';
  const money = value => '₹' + Number(value).toLocaleString('en-IN');
  const [previewOpen, setPreviewOpen] = useState(false);
  const original = editingId ? coupons.find(c => c.id === editingId) : null;
  const start = form.validFrom || toDateInput(original?.validFrom) || todayStr;
  const end = form.validTo || toDateInput(original?.validUntil || original?.validTo)
    || new Date(Date.parse(start) + 30 * 86400000).toISOString().slice(0,10);
  const formatDay = day => new Date(day+'T00:00:00').toLocaleDateString('en-GB', {
    day:'numeric', month:'short', year:'numeric'
  });
  const status = !form.isActive ? 'Disabled' : end < start ? 'Check dates' : end < todayStr ? 'Expired'
    : start > todayStr ? 'Scheduled' : 'Active';
  const units = Number(form.minQuantity ?? 1);
  const uses = Number(form.usageLimit);
  const terms = [
    ['Minimum order', Number(form.minOrderValue) > 0 ? money(form.minOrderValue) : 'No minimum'],
    [form.sameProductOnly ? 'Per product' : 'Minimum items', units === 1 ? '1 item' : units > 1 && Number.isInteger(units) ? units+' items' : 'Check quantity'],
    ['Per customer', uses === 1 ? 'Once' : uses > 1 ? uses+' uses' : 'Unlimited'],
  ];

  return (
    <AdminLayout title="Coupons">
      <div className="flex justify-between items-center mb-6">
        <p className="text-sm text-brand-grey">{total} {total === 1 ? 'coupon' : 'coupons'}</p>
        {canAddCoupon && (
          <button onClick={openAddModal} className="btn-primary flex items-center gap-2" id="add-coupon-btn"><Plus size={16} /> Add Coupon</button>
        )}
      </div>

      <div className="bg-white rounded-xl shadow-sm overflow-hidden">
        <PaginationTop
          search={search}
          onSearchChange={(s) => { setSearch(s); setPage(1); }}
          searchPlaceholder="Search coupon code..."
          currentPage={page}
          totalItems={total}
          limit={limit}
          onLimitChange={(l) => { setLimit(l); setPage(1); }}
        />
        <div className="overflow-x-auto">
          <table className="w-full text-sm" aria-label="Coupons table">
            <thead>
              <tr className="bg-brand-light/40 text-left">
                {couponHeaders.map(h => (
                  <th key={h} className="px-4 py-3 text-xs font-semibold text-brand-grey uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? [...Array(4)].map((_, i) => <tr key={i} className="border-b border-brand-light">{[...Array(couponHeaders.length)].map((_,j)=><td key={j} className="px-4 py-3"><div className="skeleton h-4 w-20"/></td>)}</tr>)
              : coupons.length === 0 ? (
                <tr>
                  <td colSpan={couponHeaders.length} className="text-center py-10 text-brand-grey text-sm font-medium">
                    No coupons found. Click <span className="font-semibold text-[#1a175a]">'+ Add Coupon'</span> to create one.
                  </td>
                </tr>
              ) : (
                coupons.map(coupon => (
                  <tr key={coupon.id} className="border-b border-brand-light hover:bg-brand-light/20 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-brand-text bg-brand-light px-2 py-0.5 rounded text-xs">{coupon.code}</span>
                        <button onClick={() => navigator.clipboard.writeText(coupon.code)} className="text-brand-grey hover:text-[#1a175a]" aria-label="Copy coupon code" id={`copy-${coupon.code}`}><Copy size={12} /></button>
                      </div>
                    </td>
                    <td className="px-4 py-3"><span className={`text-xs px-2 py-0.5 rounded-full ${coupon.type === 'PERCENT' ? 'bg-blue-50 text-blue-700' : 'bg-purple-50 text-purple-700'}`}>{coupon.type}</span></td>
                    <td className="px-4 py-3 font-semibold">{coupon.type === 'PERCENT' ? `${coupon.value}%` : `₹${coupon.value}`}</td>
                    <td className="px-4 py-3 text-brand-grey">₹{coupon.minOrderValue || 0} &middot; {coupon.minQuantity || 1}+ {coupon.sameProductOnly ? "per product" : "items"}
                      {Array.isArray(coupon.eligibleProductIds) && <div className="text-xs text-indigo-800">
                        {coupon.eligibleProductIds.length ? coupon.eligibleProductIds.length+' selected' : 'Select products to activate'}
                      </div>}</td>
                    <td className="px-4 py-3 font-medium text-brand-text">
                      {coupon.usageLimit ? (
                        <span className="bg-blue-50 text-[#1a175a] border border-blue-200/60 px-2 py-0.5 rounded text-xs font-semibold">
                          {coupon.usageLimit} {coupon.usageLimit === 1 ? 'use' : 'uses'} / person
                        </span>
                      ) : (
                        <span className="bg-emerald-50 text-emerald-800 border border-emerald-200/60 px-2 py-0.5 rounded text-xs font-semibold">
                          ∞ Infinite
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-brand-grey font-medium">{coupon.usageCount || 0}</td>
                    <td className="px-4 py-3 text-brand-grey text-xs">{coupon.validUntil ? new Date(coupon.validUntil).toLocaleDateString('en-IN') : (coupon.validTo ? new Date(coupon.validTo).toLocaleDateString('en-IN') : '—')}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={coupon.isActive}
                          disabled={!canEditCoupon}
                          onChange={() => canEditCoupon && handleToggleActive(coupon)}
                          id={`toggle-coupon-${coupon.id}`}
                        />
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${coupon.isActive ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                          {coupon.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                    </td>
                    {canShowActions && (
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {canEditCoupon && (
                            <button onClick={() => handleEdit(coupon)} className="p-1.5 text-brand-grey hover:text-[#1a175a] transition-colors" title="Edit" id={`edit-${coupon.code}`}>
                              <Edit size={14} />
                            </button>
                          )}
                          {canDeleteCoupon && (
                            <button onClick={() => handleDelete(coupon.id)} className="p-1.5 text-brand-grey hover:text-red-500 transition-colors" title="Delete" id={`delete-${coupon.code}`}>
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <PaginationBottom
          currentPage={page}
          totalPages={totalPages}
          totalItems={total}
          onPageChange={(p) => setPage(p)}
        />
      </div>

      <AnimatePresence>
        {modalOpen && (
          <div className="fixed inset-0 bg-slate-950/50 z-50 flex items-center justify-center p-2 sm:p-4" {...safeBackdropProps(() => !saving && setModalOpen(false))}>
            <motion.div initial={{opacity:0,scale:0.98}} animate={{opacity:1,scale:1}} exit={{opacity:0}}
              role="dialog" aria-modal="true" aria-labelledby="coupon-heading"
              onKeyDown={e => { if (e.key === 'Escape' && !saving) setModalOpen(false); }}
              className="bg-white rounded-2xl w-full max-w-2xl lg:max-w-5xl overflow-hidden shadow-2xl flex flex-col max-h-[94dvh]">
              <div className="flex shrink-0 items-center justify-between px-5 py-3 border-b border-brand-light">
                <h2 id="coupon-heading" className="text-lg font-semibold">{editingId ? 'Edit Coupon' : 'Add Coupon'}</h2>
                <button type="button" aria-controls="offer-preview" aria-expanded={previewOpen}
                  onClick={()=>setPreviewOpen(open=>!open)}
                  className="lg:hidden ml-auto mr-2 rounded-lg bg-indigo-50 text-indigo-950 text-sm font-semibold px-3 py-2">
                  {previewOpen ? 'Back to form' : 'Preview'}
                </button>
                <button aria-label="Close"  disabled={saving} onClick={()=>setModalOpen(false)} className="p-2 rounded-lg hover:bg-slate-100"><X size={18}/></button>
              </div>
              <form onSubmit={handleSave} noValidate className="flex flex-col min-h-0">
                <div className="min-h-0 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] flex flex-col">
                <div className={`overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4 lg:block ${previewOpen ? 'hidden' : ''}`}>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {field('code','coup-code','Coupon code *',{type:'text',placeholder:'WELCOME20',required:true,autoFocus:true})}
                    <label className="text-xs font-semibold text-slate-700">Discount type
                      <select id="coup-type" value={form.type} onChange={e=>setForm(p=>({...p,type:e.target.value}))} className={fieldStyle + ' border-slate-300'}>
                        <option value="PERCENT">Percentage</option>
                        <option value="FLAT">Fixed amount</option>
                      </select>
                    </label>
                    {field('value','coup-val',percent ? 'Discount (%) *' : 'Discount (₹) *',{min:0.01,step:'any',max:percent ? 100 : undefined,required:true})}
                  </div>
                  <fieldset className="min-w-0">
                    <legend className="text-sm font-bold mb-2">Order requirements</legend>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {field('minOrderValue','coup-min','Minimum order (₹)',{min:0,step:'any'})}
                      {field('minQuantity','coup-qty','Minimum items',{min:1,max:100000,required:true})}
                    </div>
                    <label className="block mt-3 text-xs font-semibold text-slate-700">Eligible products
                      <select className={fieldStyle + ' border-slate-300'} value={restricted ? 'selected' : 'all'}
                        onChange={e => setForm({...form,eligibleProductIds:e.target.value==='selected' ? [] : null,
                          sameProductOnly:e.target.value==='selected'})}>
                        <option value="all">All products</option>
                        <option value="selected">Selected products only</option>
                      </select>
                    </label>
                    {restricted && <div className="mt-2 border rounded-lg overflow-hidden">
                      <div className="flex gap-2 items-center px-3 border-b">
                        <input id="coupon-products" aria-label="Search products" className="py-2 text-sm flex-1 min-w-0" placeholder="Search by product or SKU"
                          value={productSearch} onKeyDown={e=>{if(e.key==='Enter') e.preventDefault();}}
                          onChange={e=>setProductSearch(e.target.value)}/>
                        <span className="text-xs font-semibold text-indigo-800">{selected.length} selected</span>
                      </div>
                      <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 text-xs">
                        {catalogue !== 'ready' ? <p className="p-3">{catalogue==='loading' ? 'Loading products...' : 'Unable to load products. Reopen to retry.'}</p> :
                          products.filter(p=>[p.name,p.sku,...(p.variants||[]).map(v=>v.sku)].join(' ').toLowerCase().includes(productSearch.trim().toLowerCase())).map(p=>(
                            <label key={p.id} className="flex items-center gap-3 px-3 py-2.5 hover:bg-indigo-50 cursor-pointer">
                              <input type="checkbox" checked={selected.includes(p.id)}
                                onChange={e=>setForm({...form,eligibleProductIds:e.target.checked ? [...selected,p.id] : selected.filter(id=>id!==p.id)})}/>
                              <ProductThumbnail product={p}/>
                              <span className="min-w-0 break-words font-medium">{p.name}
                                {p.sku && <span className="block mt-1 text-slate-500 font-mono">{p.sku}</span>}
                              </span>
                            </label>
                          ))}
                        {catalogue==='ready' && <p className="hidden only:block p-3">No matching products.</p>}
                      </div>
                    </div>}
                    {!restricted && <label className="flex items-center gap-2 mt-3 text-xs font-semibold">
                      <input type="checkbox" checked={!!form.sameProductOnly} onChange={e=>setForm({...form,sameProductOnly:e.target.checked})}/>
                      Count items separately for each product
                    </label>}
                    <p className="mt-1 text-xs text-slate-600">{form.sameProductOnly
                      ? 'Only qualifying products get the discount. Sizes and colours can be mixed.'
                      : 'Both minimums apply. Three of the same product count as three items.'}</p>
                  </fieldset>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {percent && field('maxDiscount','coup-max','Maximum discount (₹)',{min:0,step:'any',placeholder:'No cap'})}
                    {field('usageLimit','coup-limit','Uses per customer',{min:1,placeholder:'Unlimited'})}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-brand-grey mb-1.5" htmlFor="coup-from">Start date</label>
                      <input
                        id="coup-from"
                        type="date"
                        min={editingId && form.validFrom && form.validFrom < todayStr ? form.validFrom : todayStr}
                        value={form.validFrom}
                        onChange={e => {
                          const newFrom = e.target.value;
                          setForm(p => ({
                            ...p,
                            validFrom: newFrom,
                            validTo: p.validTo && p.validTo < newFrom ? '' : p.validTo
                          }));
                        }}
                        className={fieldStyle + " border-slate-300"}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-brand-grey mb-1.5" htmlFor="coup-to">End date</label>
                      <input
                        id="coup-to"
                        type="date"
                        min={form.validFrom ? (form.validFrom > todayStr ? form.validFrom : todayStr) : todayStr}
                        value={form.validTo}
                        onChange={e => setForm(p => ({ ...p, validTo: e.target.value }))}
                        className={fieldStyle + " border-slate-300"}
                      />
                    </div>
                  </div>
                  {!editingId && !form.validTo && <p className="text-xs text-slate-600">Leave the end date blank for a 30-day offer.</p>}
                  <div className="flex items-center justify-between p-3 bg-brand-light/30 rounded-lg border border-brand-light">
                    <div>
                      <span className="block text-xs font-semibold text-brand-text">Available at checkout</span>

                    </div>
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={form.isActive}
                        onChange={(e) => setForm((p) => ({ ...p, isActive: typeof e === 'boolean' ? e : Boolean(e?.target?.checked) }))}
                        id="coup-is-active"
                      />
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${form.isActive ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                        {form.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                  </div>
                </div>
                <aside id="offer-preview" aria-label="Live coupon preview"
                  className={`min-h-0 overflow-y-auto overscroll-contain bg-slate-50 p-4 sm:p-6 lg:border-l border-slate-200 lg:block ${previewOpen ? '' : 'hidden'}`}>
                  <div className="max-w-sm mx-auto">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="font-semibold text-sm text-slate-800">Offer preview</h3>
                      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${status === 'Active' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}>{status}</span>
                    </div>
                    <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
                      <div className="bg-[#1a175a] text-white text-center p-5">
                        <p className="text-xs text-indigo-100 mb-2">Use code</p>
                        <strong className="inline-block break-all font-mono text-lg tracking-wide rounded-lg border border-dashed border-indigo-300 px-4 py-1.5">
                          {(form.code || '').trim() || 'YOUR CODE'}
                        </strong>
                        <p className="mt-4 text-3xl font-bold break-words">
                          {Number(form.value)>0 && (!percent || Number(form.value)<=100)
                            ? (percent ? Number(form.value)+'%' : money(form.value))+' off' : 'Set discount'}
                        </p>
                        {percent && Number(form.maxDiscount)>0 &&
                          <p className="mt-1 text-sm text-indigo-100">Save up to {money(form.maxDiscount)}</p>}
                      </div>
                      <dl className="px-5 py-4 space-y-3 text-sm">
                        {restricted && <div>
                          <dt className="font-semibold">Eligible products ({selected.length})</dt>
                          <dd className="mt-1 max-h-28 overflow-y-auto text-xs text-slate-600">
                            {selected.length===0 ? 'Choose products to activate' : selected.map(id=>{
                              const product = products.find(p=>p.id===id);
                              const name = product?.name || 'Product #'+id;
                              return (
                                <div className="flex items-center py-1 gap-2" key={id}>
                                  <ProductThumbnail product={product}/>
                                  <span className="flex-1 min-w-0 break-words">{name}</span>
                                  <button type="button" className="p-1.5" aria-label={'Remove '+name} onClick={()=>setForm({...form,eligibleProductIds:selected.filter(x=>x!==id)})}><X size={15}/></button>
                                </div>
                              );
                            })}
                          </dd>
                        </div>}
                        {terms.map(([label,value])=>(
                          <div key={label} className="flex justify-between gap-2">
                            <dt className="text-slate-600">{label}</dt>
                            <dd className="text-right font-semibold text-slate-900 break-all">{value}</dd>
                          </div>
                        ))}
                      </dl>
                      <div className="relative border-t border-dashed border-slate-300 mx-5 py-4 text-center">
                        <span className="absolute -left-7 -top-2 rounded-full size-4 bg-slate-50"/>
                        <span className="absolute -right-7 -top-2 rounded-full size-4 bg-slate-50"/>
                        <p className="text-xs text-slate-500 mb-1">Valid from</p>
                        <p className="text-sm font-semibold">{formatDay(start)} to {formatDay(end)}</p>
                      </div>
                    </div>
                  </div>
                </aside>
                </div>
                  <div className="shrink-0 flex gap-3 px-4 py-3 border-t border-brand-light">
                    <button type="button" onClick={()=>setModalOpen(false)} disabled={saving} className="btn-outline flex-1 sm:flex-none sm:ml-auto" id="coup-cancel">Cancel</button>
                    <button type="submit" disabled={saving} className="btn-primary flex-1 sm:flex-none flex items-center justify-center gap-2" id="coup-save">
                      {saving ? (
                        <>
                          <RefreshCw size={14} className="animate-spin" />
                          {editingId ? 'Updating...' : 'Saving...'}
                        </>
                      ) : (
                        editingId ? 'Update Coupon' : 'Save Coupon'
                      )}
                    </button>
                  </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </AdminLayout>
  );
};

export default CouponsAdminPage;
