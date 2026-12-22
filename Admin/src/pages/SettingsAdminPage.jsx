import { useState, useEffect } from 'react';
import {
  Save,
  RefreshCw,
  Check,
  CreditCard,
  Scissors,
  Layers,
  Warehouse,
  Plus,
  Trash2,
  ShieldCheck,
  Info,
  Share2
} from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import ScrollableTabs from '../components/ScrollableTabs';
import EmbroiderySettingsPanel from '../components/EmbroiderySettingsPanel';
import SocialLinksSettingsPanel from '../components/SocialLinksSettingsPanel';
import { useSearchParams } from 'react-router-dom';
import api from '../services/api';
import toast from 'react-hot-toast';

const TABS = [
  { id: 'Custom Embroidery', label: 'Custom Embroidery', icon: Scissors },
  { id: 'Payment & COD', label: 'Payment & COD', icon: CreditCard },
  { id: 'Bulk Order Tiers', label: 'Bulk Order Tiers', icon: Layers },
  { id: 'Inventory Alerts', label: 'Inventory Alerts', icon: Warehouse },
  { id: 'Social Links', label: 'Social Links', icon: Share2 },
];

// Kept at module scope on purpose: defined inside the page component it was a new
// component type on every render, so each keystroke remounted the input and dropped focus.
const Field = ({ label, helpText, ...props }) => (
  <div>
    <label className="block text-xs font-semibold text-neutral-800 mb-1.5">{label}</label>
    <input
      {...props}
      className="w-full border border-neutral-300 rounded-lg p-2.5 text-xs text-neutral-900 focus:border-[#1a175a] focus:outline-none bg-white transition-colors"
    />
    {helpText && <p className="text-[11px] text-neutral-400 mt-1">{helpText}</p>}
  </div>
);

const SettingsAdminPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const [tab, setTabState] = useState(() =>
    TABS.some((t) => t.id === tabParam) ? tabParam : 'Custom Embroidery'
  );

  useEffect(() => {
    if (tabParam && TABS.some((t) => t.id === tabParam)) {
      setTabState(tabParam);
    }
  }, [tabParam]);

  const setTab = (nextTab) => {
    setTabState(nextTab);
    setSearchParams({ tab: nextTab }, { replace: true });
  };
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // 2. Payment & COD State
  const [paymentSettings, setPaymentSettings] = useState({
    enableCod: true,
    enableOnline: true,
    razorpayKeyId: 'rzp_test_TBPx9EL1T1aqhC',
    codMinimumOrder: 0,
    codMaximumOrder: 50000,
  });

  // 3. Bulk Order Discount Tiers State
  const [bulkTiers, setBulkTiers] = useState([
    { id: 'tier-1', minQty: 25, maxQty: 99, discountPercent: 10, label: 'Tier 1 (Clinics & Small Teams)' },
    { id: 'tier-2', minQty: 100, maxQty: 499, discountPercent: 15, label: 'Tier 2 (Hospitals & Nursing Homes)' },
    { id: 'tier-3', minQty: 500, maxQty: '', discountPercent: 20, label: 'Tier 3 (Enterprise Hospital Chains)' },
  ]);

  const [bulkPageConfig, setBulkPageConfig] = useState({
    categories: [
      'Scrub Suits',
      'Doctor Lab Coats & Aprons',
      'OT & Surgical Attire',
      'Patient Gowns & Wear',
      'Hospital Linen & Drapes',
      'Complete Hospital Uniform Package',
    ],
    quantityOptions: [
      '25-99 pcs (Tier 1)',
      '100-499 pcs (Tier 2)',
      '500+ pcs (Tier 3 Enterprise)',
      '1000+ Annual Institutional Rate Contract',
    ],
    whatsappNumber: '',
  });

  // 4. Global Inventory Low Stock Alert Threshold State
  const [inventorySettings, setInventorySettings] = useState({
    globalLowStockThreshold: 10,
  });

  // Fetch settings on mount
  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    setLoading(true);
    try {
      const [payRes, tiersRes, invRes, bulkPageRes] = await Promise.all([
        api.get('/settings/payment').catch(() => null),
        api.get('/settings/bulk_tiers').catch(() => null),
        api.get('/settings/inventory').catch(() => null),
        api.get('/settings/bulk_page').catch(() => null),
      ]);

      if (payRes?.data?.success && payRes?.data?.data) {
        setPaymentSettings(s => ({ ...s, ...payRes.data.data }));
      }

      if (tiersRes?.data?.success && tiersRes?.data?.data?.tiers) {
        setBulkTiers(tiersRes.data.data.tiers);
      }

      if (invRes?.data?.success && invRes?.data?.data) {
        setInventorySettings({
          globalLowStockThreshold: invRes.data.data.globalLowStockThreshold ?? 10,
        });
      }

      if (bulkPageRes?.data?.success && bulkPageRes?.data?.data) {
        const bp = bulkPageRes.data.data;
        setBulkPageConfig((prev) => ({
          categories: Array.isArray(bp.categories) && bp.categories.length > 0 ? bp.categories : prev.categories,
          quantityOptions: Array.isArray(bp.quantityOptions) && bp.quantityOptions.length > 0 ? bp.quantityOptions : prev.quantityOptions,
          whatsappNumber: bp.whatsappNumber || '',
        }));
      }
    } catch (err) {
      console.warn('Failed to load settings:', err.message);
    } finally {
      setLoading(false);
    }
  };

  // Save Payment & COD Settings
  const handleSavePayment = async (e) => {
    e.preventDefault();
    const minCod = Number(paymentSettings.codMinimumOrder || 0);
    const maxCod = Number(paymentSettings.codMaximumOrder || 0);
    if (!Number.isFinite(minCod) || minCod < 0 || !Number.isFinite(maxCod) || maxCod < 0) {
      toast.error('COD minimum and maximum order amounts cannot be negative');
      return;
    }
    if (maxCod > 0 && maxCod < minCod) {
      toast.error('Maximum COD order amount cannot be less than minimum COD order amount');
      return;
    }
    setSaving(true);
    try {
      await api.put('/settings/payment', {
        enableCod: Boolean(paymentSettings.enableCod),
        enableOnline: Boolean(paymentSettings.enableOnline),
        razorpayKeyId: String(paymentSettings.razorpayKeyId || 'rzp_test_TBPx9EL1T1aqhC'),
        codMinimumOrder: minCod,
        codMaximumOrder: maxCod || 50000,
      });
      setSaved(true);
      toast.success('Payment options & COD toggle saved live!');
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save payment settings');
    } finally {
      setSaving(false);
    }
  };

  // Save Bulk Tiers
  const handleSaveBulkTiers = async (e) => {
    e.preventDefault();
    for (let i = 0; i < bulkTiers.length; i++) {
      const t = bulkTiers[i];
      const minQty = Number(t.minQty);
      const maxQty = t.maxQty ? Number(t.maxQty) : null;
      const pct = Number(t.discountPercent);
      if (!Number.isInteger(minQty) || minQty < 1) {
        toast.error(`Tier #${i + 1}: Min Qty must be at least 1`);
        return;
      }
      if (maxQty !== null && (!Number.isInteger(maxQty) || maxQty < minQty)) {
        toast.error(`Tier #${i + 1}: Max Qty must be greater than or equal to Min Qty`);
        return;
      }
      if (!Number.isFinite(pct) || pct < 1 || pct > 90) {
        toast.error(`Tier #${i + 1}: Discount (%) must be between 1 and 90`);
        return;
      }
    }
    setSaving(true);
    try {
      await Promise.all([
        api.put('/settings/bulk_tiers', {
          tiers: bulkTiers.map(t => ({
            ...t,
            minQty: Number(t.minQty),
            maxQty: t.maxQty ? Number(t.maxQty) : null,
            discountPercent: Number(t.discountPercent),
          }))
        }),
        api.put('/settings/bulk_page', {
          categories: bulkPageConfig.categories.map((c) => String(c || '').trim()).filter(Boolean),
          quantityOptions: bulkPageConfig.quantityOptions.map((q) => String(q || '').trim()).filter(Boolean),
          whatsappNumber: String(bulkPageConfig.whatsappNumber || '').replace(/\D/g, ''),
        }),
      ]);
      setSaved(true);
      toast.success('Bulk Order tiers & form dropdowns saved live!');
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save bulk discount tiers');
    } finally {
      setSaving(false);
    }
  };

  // Save Inventory Settings
  const handleSaveInventorySettings = async (e) => {
    e.preventDefault();
    const threshold = Number(inventorySettings.globalLowStockThreshold);
    if (!Number.isInteger(threshold) || threshold < 0) {
      toast.error('Global low stock threshold must be a whole number of 0 or more');
      return;
    }
    setSaving(true);
    try {
      await api.put('/settings/inventory', {
        globalLowStockThreshold: threshold
      });
      setSaved(true);
      toast.success('Global Inventory Stock Alert Threshold saved!');
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save inventory settings');
    } finally {
      setSaving(false);
    }
  };

  const addTier = () => {
    setBulkTiers([
      ...bulkTiers,
      {
        id: `tier-${Date.now()}`,
        minQty: 10,
        maxQty: 50,
        discountPercent: 5,
        label: 'New Institutional Tier'
      }
    ]);
  };

  const removeTier = (index) => {
    if (bulkTiers.length <= 1) {
      toast.error('At least one bulk discount tier is required');
      return;
    }
    setBulkTiers(bulkTiers.filter((_, i) => i !== index));
  };

  const updateTierField = (index, field, value) => {
    const updated = [...bulkTiers];
    updated[index] = { ...updated[index], [field]: value };
    setBulkTiers(updated);
  };

  return (
    <AdminLayout title="System Settings">
      {/* Tabs Bar */}
      <ScrollableTabs tabs={TABS} activeTab={tab} onChange={setTab} className="mb-6" />

      <div className="bg-white rounded-xl shadow-sm p-6 sm:p-8 w-full border border-neutral-100">
        {loading ? (
          <div className="space-y-6 animate-pulse">
            <div className="flex items-center gap-3 pb-3 border-b border-neutral-100">
              <div className="w-6 h-6 rounded bg-neutral-200" />
              <div className="space-y-1.5">
                <div className="h-5 bg-neutral-200 rounded w-48" />
                <div className="h-3 bg-neutral-200 rounded w-64" />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="p-4 rounded-xl border border-neutral-100 bg-neutral-50/60 space-y-2">
                  <div className="h-3.5 bg-neutral-200 rounded w-28" />
                  <div className="h-9 bg-neutral-200 rounded-lg w-full" />
                </div>
              ))}
            </div>
            <div className="h-10 bg-neutral-200 rounded-xl w-36" />
          </div>
        ) : (
          <>
            {/* 1. CUSTOM EMBROIDERY TAB */}
            {tab === 'Custom Embroidery' && <EmbroiderySettingsPanel />}

            {/* SOCIAL LINKS TAB */}
            {tab === 'Social Links' && <SocialLinksSettingsPanel />}

            {/* 2. PAYMENT & COD TAB */}
            {tab === 'Payment & COD' && (
              <form onSubmit={handleSavePayment} className="space-y-6">
                <div className="flex items-start gap-3 pb-4 border-b border-neutral-100">
                  <div className="w-9 h-9 rounded-xl bg-[#1a175a]/8 text-[#1a175a] flex items-center justify-center shrink-0 mt-0.5">
                    <CreditCard size={18} />
                  </div>
                  <div>
                    <h2 className="font-playfair text-lg sm:text-xl font-semibold text-neutral-900">
                      Payment Options &amp; Cash on Delivery (COD)
                    </h2>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Toggle Cash on Delivery visibility on checkout and manage Razorpay online gateway settings.
                    </p>
                  </div>
                </div>

                {/* Dynamic COD Toggle Box */}
                <div className={`p-4 rounded-xl border transition-all ${
                  paymentSettings.enableCod
                    ? 'bg-emerald-50/70 border-emerald-200'
                    : 'bg-neutral-50 border-neutral-200'
                }`}>
                  <label className="flex items-center gap-2.5 text-sm font-semibold text-neutral-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={paymentSettings.enableCod}
                      onChange={e => setPaymentSettings(s => ({ ...s, enableCod: e.target.checked }))}
                      className="w-4 h-4 accent-emerald-600 rounded cursor-pointer shrink-0"
                    />
                    <span>Enable Cash on Delivery (COD) at Checkout</span>
                  </label>
                  <p className="text-xs text-neutral-600 pl-7 mt-1.5 leading-relaxed">
                    {paymentSettings.enableCod ? (
                      <span className="text-emerald-700 font-medium">
                        ✓ <strong>Active:</strong> Cash on Delivery is enabled and will be offered as a payment option on the customer checkout page.
                      </span>
                    ) : (
                      <span className="text-neutral-500">
                        ✕ <strong>Disabled:</strong> Cash on Delivery will NOT be shown at checkout. Customers must pay online via Razorpay.
                      </span>
                    )}
                  </p>
                </div>

                {/* Online Payment (Razorpay) Toggle Box */}
                <div className="p-4 bg-blue-50/70 border border-blue-200/80 rounded-xl space-y-3">
                  <label className="flex items-center gap-2.5 text-sm font-semibold text-neutral-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={paymentSettings.enableOnline}
                      onChange={e => setPaymentSettings(s => ({ ...s, enableOnline: e.target.checked }))}
                      className="w-4 h-4 accent-[#1a175a] rounded cursor-pointer shrink-0"
                    />
                    <span>Enable Online Payments (Razorpay: UPI, Cards, Net Banking)</span>
                  </label>

                  <div className="pl-7">
                    <div className="bg-white p-3.5 rounded-lg border border-blue-200 text-xs">
                      <div className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider mb-1">
                        Active Razorpay Key ID (Test Mode)
                      </div>
                      <div className="font-mono text-xs text-[#1a175a] font-bold">
                        {paymentSettings.razorpayKeyId || 'rzp_test_TBPx9EL1T1aqhC'}
                      </div>
                      <p className="text-[11px] text-neutral-500 mt-1">
                        Loaded from environment configuration. Online transactions use the verified sandbox credentials.
                      </p>
                    </div>
                  </div>
                </div>

                {/* COD Order Limits */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <Field
                    label="Minimum COD Order (₹)"
                    type="number"
                    min="0"
                    value={paymentSettings.codMinimumOrder}
                    onChange={e => setPaymentSettings(s => ({ ...s, codMinimumOrder: e.target.value }))}
                    helpText="Minimum cart subtotal required to use Cash on Delivery."
                  />

                  <Field
                    label="Maximum COD Order (₹)"
                    type="number"
                    min="0"
                    value={paymentSettings.codMaximumOrder}
                    onChange={e => setPaymentSettings(s => ({ ...s, codMaximumOrder: e.target.value }))}
                    helpText="Maximum order value allowed for COD (large orders require online payment)."
                  />
                </div>

                {/* Bulk Page Form Dropdowns & WhatsApp */}
                <div className="pt-4 border-t border-neutral-200 space-y-5">
                  <div>
                    <h3 className="text-sm font-bold text-neutral-900">Bulk Order Form Dropdowns &amp; Contact</h3>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Customize the dropdown options shown on the public Bulk Order page.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {/* Primary Uniform Categories */}
                    <div className="p-4 rounded-xl border border-neutral-200 bg-neutral-50/70 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-neutral-800">Primary Uniform Categories</span>
                        <button
                          type="button"
                          onClick={() => setBulkPageConfig((prev) => ({ ...prev, categories: [...prev.categories, ''] }))}
                          className="text-[11px] font-bold text-[#1a175a] hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <Plus size={12} /> Add Option
                        </button>
                      </div>
                      <div className="space-y-2">
                        {bulkPageConfig.categories.map((cat, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <input
                              type="text"
                              value={cat}
                              onChange={(e) => {
                                const next = [...bulkPageConfig.categories];
                                next[idx] = e.target.value;
                                setBulkPageConfig((prev) => ({ ...prev, categories: next }));
                              }}
                              placeholder="Category name"
                              className="flex-1 border border-neutral-300 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:border-[#1a175a] focus:outline-none"
                            />
                            {bulkPageConfig.categories.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setBulkPageConfig((prev) => ({
                                  ...prev,
                                  categories: prev.categories.filter((_, i) => i !== idx),
                                }))}
                                className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                                title="Remove category"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Quantity Options */}
                    <div className="p-4 rounded-xl border border-neutral-200 bg-neutral-50/70 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-neutral-800">Quantity Dropdown Options</span>
                        <button
                          type="button"
                          onClick={() => setBulkPageConfig((prev) => ({ ...prev, quantityOptions: [...prev.quantityOptions, ''] }))}
                          className="text-[11px] font-bold text-[#1a175a] hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <Plus size={12} /> Add Option
                        </button>
                      </div>
                      <div className="space-y-2">
                        {bulkPageConfig.quantityOptions.map((opt, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <input
                              type="text"
                              value={opt}
                              onChange={(e) => {
                                const next = [...bulkPageConfig.quantityOptions];
                                next[idx] = e.target.value;
                                setBulkPageConfig((prev) => ({ ...prev, quantityOptions: next }));
                              }}
                              placeholder="Quantity option"
                              className="flex-1 border border-neutral-300 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:border-[#1a175a] focus:outline-none"
                            />
                            {bulkPageConfig.quantityOptions.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setBulkPageConfig((prev) => ({
                                  ...prev,
                                  quantityOptions: prev.quantityOptions.filter((_, i) => i !== idx),
                                }))}
                                className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                                title="Remove option"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="max-w-sm">
                    <label className="block text-xs font-bold text-neutral-700 mb-1.5">
                      Bulk Desk WhatsApp Number (optional override)
                    </label>
                    <input
                      type="text"
                      value={bulkPageConfig.whatsappNumber}
                      onChange={(e) => setBulkPageConfig((prev) => ({
                        ...prev,
                        whatsappNumber: e.target.value.replace(/\D/g, '').slice(0, 12),
                      }))}
                      placeholder="e.g. 919844028489"
                      className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-xs bg-white focus:border-[#1a175a] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-brand-light p-4 shadow-sm flex flex-wrap items-center justify-between gap-3 sticky bottom-4 z-10">
                  <div className="text-xs text-brand-grey flex items-center gap-1.5">
                    <span className={`h-1.5 w-1.5 rounded-full ${saved ? 'bg-emerald-500' : 'bg-emerald-500'}`} />
                    <span>
                      {saved ? 'Payment settings updated live!' : 'All changes reflect immediately on the website upon saving.'}
                    </span>
                  </div>
                  <button type="submit" disabled={saving} className="btn-primary flex items-center gap-2 px-6 py-2.5 font-semibold text-sm shadow-md disabled:opacity-50">
                    {saving ? <RefreshCw size={15} className="animate-spin" /> : <Save size={15} />}
                    {saving ? 'Saving...' : 'Save Payment Settings'}
                  </button>
                </div>
              </form>
            )}

            {/* 3. BULK ORDER TIERS TAB */}
            {tab === 'Bulk Order Tiers' && (
              <form onSubmit={handleSaveBulkTiers} className="space-y-6">
                <div className="flex items-start justify-between pb-4 border-b border-neutral-100 flex-wrap gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#1a175a]/8 text-[#1a175a] flex items-center justify-center shrink-0 mt-0.5">
                      <Layers size={18} />
                    </div>
                    <div>
                      <h2 className="font-playfair text-lg sm:text-xl font-semibold text-neutral-900">
                        Bulk Institutional Quantity Discount Tiers
                      </h2>
                      <p className="text-xs text-neutral-500 mt-0.5">
                        Manage quantity brackets and discounts shown on the Bulk Order enquiry page and offers section.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={addTier}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1a175a] text-white text-xs font-semibold hover:bg-[#141247] transition-all shrink-0"
                  >
                    <Plus size={14} /> Add Tier
                  </button>
                </div>

                <div className="space-y-4">
                  {bulkTiers.map((tier, idx) => (
                    <div
                      key={tier.id || idx}
                      className="p-4 sm:p-5 rounded-xl border border-neutral-200 bg-neutral-50/70 hover:bg-white transition-all space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#1a175a] uppercase tracking-wider">
                          Tier #{idx + 1}
                        </span>
                        {bulkTiers.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeTier(idx)}
                            className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors"
                            title="Remove tier"
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                        <div className="sm:col-span-5">
                          <label className="block text-[11px] font-semibold text-neutral-700 mb-1.5">
                            Tier Title / Target
                          </label>
                          <input
                            type="text"
                            value={tier.label}
                            onChange={e => updateTierField(idx, 'label', e.target.value)}
                            placeholder="e.g. Clinics & Small Teams"
                            className="w-full border border-neutral-300 rounded-lg p-2.5 text-xs focus:border-[#1a175a] focus:outline-none bg-white"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold text-neutral-700 mb-1.5">
                            Min Qty
                          </label>
                          <input
                            type="number"
                            min="1"
                            value={tier.minQty}
                            onChange={e => updateTierField(idx, 'minQty', e.target.value)}
                            className="w-full border border-neutral-300 rounded-lg p-2.5 text-xs focus:border-[#1a175a] focus:outline-none bg-white"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold text-neutral-700 mb-1.5">
                            Max Qty
                          </label>
                          <input
                            type="number"
                            min="1"
                            value={tier.maxQty || ''}
                            onChange={e => updateTierField(idx, 'maxQty', e.target.value)}
                            placeholder="Unlimited"
                            className="w-full border border-neutral-300 rounded-lg p-2.5 text-xs focus:border-[#1a175a] focus:outline-none bg-white"
                          />
                        </div>

                        <div className="sm:col-span-3">
                          <label className="block text-[11px] font-semibold text-neutral-700 mb-1.5">
                            Discount (%)
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              min="1"
                              max="90"
                              value={tier.discountPercent}
                              onChange={e => updateTierField(idx, 'discountPercent', e.target.value)}
                              className="w-full border border-neutral-300 rounded-lg p-2.5 pr-7 text-xs focus:border-[#1a175a] focus:outline-none bg-white font-bold"
                            />
                            <span className="absolute right-3 top-2.5 text-xs text-neutral-400 font-bold">%</span>
                          </div>
                        </div>
                      </div>

                      <p className="text-[11px] text-neutral-500">
                        Applies to orders of <strong>{tier.minQty}</strong> {tier.maxQty ? `to ${tier.maxQty}` : '+'} units.
                      </p>
                    </div>
                  ))}
                </div>

                {/* Bulk Page Form Dropdowns & WhatsApp */}
                <div className="pt-4 border-t border-neutral-200 space-y-5">
                  <div>
                    <h3 className="text-sm font-bold text-neutral-900">Bulk Order Form Dropdowns &amp; Contact</h3>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Customize the dropdown options shown on the public Bulk Order page.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {/* Primary Uniform Categories */}
                    <div className="p-4 rounded-xl border border-neutral-200 bg-neutral-50/70 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-neutral-800">Primary Uniform Categories</span>
                        <button
                          type="button"
                          onClick={() => setBulkPageConfig((prev) => ({ ...prev, categories: [...prev.categories, ''] }))}
                          className="text-[11px] font-bold text-[#1a175a] hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <Plus size={12} /> Add Option
                        </button>
                      </div>
                      <div className="space-y-2">
                        {bulkPageConfig.categories.map((cat, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <input
                              type="text"
                              value={cat}
                              onChange={(e) => {
                                const next = [...bulkPageConfig.categories];
                                next[idx] = e.target.value;
                                setBulkPageConfig((prev) => ({ ...prev, categories: next }));
                              }}
                              placeholder="Category name"
                              className="flex-1 border border-neutral-300 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:border-[#1a175a] focus:outline-none"
                            />
                            {bulkPageConfig.categories.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setBulkPageConfig((prev) => ({
                                  ...prev,
                                  categories: prev.categories.filter((_, i) => i !== idx),
                                }))}
                                className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                                title="Remove category"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Quantity Options */}
                    <div className="p-4 rounded-xl border border-neutral-200 bg-neutral-50/70 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-neutral-800">Quantity Dropdown Options</span>
                        <button
                          type="button"
                          onClick={() => setBulkPageConfig((prev) => ({ ...prev, quantityOptions: [...prev.quantityOptions, ''] }))}
                          className="text-[11px] font-bold text-[#1a175a] hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <Plus size={12} /> Add Option
                        </button>
                      </div>
                      <div className="space-y-2">
                        {bulkPageConfig.quantityOptions.map((opt, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <input
                              type="text"
                              value={opt}
                              onChange={(e) => {
                                const next = [...bulkPageConfig.quantityOptions];
                                next[idx] = e.target.value;
                                setBulkPageConfig((prev) => ({ ...prev, quantityOptions: next }));
                              }}
                              placeholder="Quantity option"
                              className="flex-1 border border-neutral-300 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:border-[#1a175a] focus:outline-none"
                            />
                            {bulkPageConfig.quantityOptions.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setBulkPageConfig((prev) => ({
                                  ...prev,
                                  quantityOptions: prev.quantityOptions.filter((_, i) => i !== idx),
                                }))}
                                className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                                title="Remove option"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="max-w-sm">
                    <label className="block text-xs font-bold text-neutral-700 mb-1.5">
                      Bulk Desk WhatsApp Number (optional override)
                    </label>
                    <input
                      type="text"
                      value={bulkPageConfig.whatsappNumber}
                      onChange={(e) => setBulkPageConfig((prev) => ({
                        ...prev,
                        whatsappNumber: e.target.value.replace(/\D/g, '').slice(0, 12),
                      }))}
                      placeholder="e.g. 919844028489"
                      className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-xs bg-white focus:border-[#1a175a] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-brand-light p-4 shadow-sm flex flex-wrap items-center justify-between gap-3 sticky bottom-4 z-10">
                  <div className="text-xs text-brand-grey flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    <span>
                      {saved ? 'Bulk tiers updated live!' : 'All changes reflect immediately on the website upon saving.'}
                    </span>
                  </div>
                  <button type="submit" disabled={saving} className="btn-primary flex items-center gap-2 px-6 py-2.5 font-semibold text-sm shadow-md disabled:opacity-50">
                    {saving ? <RefreshCw size={15} className="animate-spin" /> : <Save size={15} />}
                    {saving ? 'Saving...' : 'Save Bulk Discount Tiers'}
                  </button>
                </div>
              </form>
            )}

            {/* 4. INVENTORY ALERTS TAB */}
            {tab === 'Inventory Alerts' && (
              <form onSubmit={handleSaveInventorySettings} className="space-y-6">
                <div className="flex items-start gap-3 pb-4 border-b border-neutral-100">
                  <div className="w-9 h-9 rounded-xl bg-[#1a175a]/8 text-[#1a175a] flex items-center justify-center shrink-0 mt-0.5">
                    <Warehouse size={18} />
                  </div>
                  <div>
                    <h2 className="font-playfair text-lg sm:text-xl font-semibold text-neutral-900">
                      Global Inventory Stock Alert Threshold
                    </h2>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Global default limit to trigger low stock warnings in the top notification bell.
                    </p>
                  </div>
                </div>

                <Field
                  label="Global Low Stock Threshold (units)"
                  id="inv-global-threshold"
                  type="number"
                  min="0"
                  step="1"
                  onKeyDown={e => { if (['-', '+', 'e', 'E', '.'].includes(e.key)) e.preventDefault(); }}
                  value={inventorySettings.globalLowStockThreshold}
                  onChange={e => setInventorySettings(s => ({ ...s, globalLowStockThreshold: e.target.value.replace(/[^\d]/g, '') }))}
                  helpText="When stock falls to or below this unit limit, an alert triggers in the admin header notification bell."
                />

                {/* Bulk Page Form Dropdowns & WhatsApp */}
                <div className="pt-4 border-t border-neutral-200 space-y-5">
                  <div>
                    <h3 className="text-sm font-bold text-neutral-900">Bulk Order Form Dropdowns &amp; Contact</h3>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Customize the dropdown options shown on the public Bulk Order page.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {/* Primary Uniform Categories */}
                    <div className="p-4 rounded-xl border border-neutral-200 bg-neutral-50/70 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-neutral-800">Primary Uniform Categories</span>
                        <button
                          type="button"
                          onClick={() => setBulkPageConfig((prev) => ({ ...prev, categories: [...prev.categories, ''] }))}
                          className="text-[11px] font-bold text-[#1a175a] hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <Plus size={12} /> Add Option
                        </button>
                      </div>
                      <div className="space-y-2">
                        {bulkPageConfig.categories.map((cat, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <input
                              type="text"
                              value={cat}
                              onChange={(e) => {
                                const next = [...bulkPageConfig.categories];
                                next[idx] = e.target.value;
                                setBulkPageConfig((prev) => ({ ...prev, categories: next }));
                              }}
                              placeholder="Category name"
                              className="flex-1 border border-neutral-300 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:border-[#1a175a] focus:outline-none"
                            />
                            {bulkPageConfig.categories.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setBulkPageConfig((prev) => ({
                                  ...prev,
                                  categories: prev.categories.filter((_, i) => i !== idx),
                                }))}
                                className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                                title="Remove category"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Quantity Options */}
                    <div className="p-4 rounded-xl border border-neutral-200 bg-neutral-50/70 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-neutral-800">Quantity Dropdown Options</span>
                        <button
                          type="button"
                          onClick={() => setBulkPageConfig((prev) => ({ ...prev, quantityOptions: [...prev.quantityOptions, ''] }))}
                          className="text-[11px] font-bold text-[#1a175a] hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <Plus size={12} /> Add Option
                        </button>
                      </div>
                      <div className="space-y-2">
                        {bulkPageConfig.quantityOptions.map((opt, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <input
                              type="text"
                              value={opt}
                              onChange={(e) => {
                                const next = [...bulkPageConfig.quantityOptions];
                                next[idx] = e.target.value;
                                setBulkPageConfig((prev) => ({ ...prev, quantityOptions: next }));
                              }}
                              placeholder="Quantity option"
                              className="flex-1 border border-neutral-300 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:border-[#1a175a] focus:outline-none"
                            />
                            {bulkPageConfig.quantityOptions.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setBulkPageConfig((prev) => ({
                                  ...prev,
                                  quantityOptions: prev.quantityOptions.filter((_, i) => i !== idx),
                                }))}
                                className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                                title="Remove option"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="max-w-sm">
                    <label className="block text-xs font-bold text-neutral-700 mb-1.5">
                      Bulk Desk WhatsApp Number (optional override)
                    </label>
                    <input
                      type="text"
                      value={bulkPageConfig.whatsappNumber}
                      onChange={(e) => setBulkPageConfig((prev) => ({
                        ...prev,
                        whatsappNumber: e.target.value.replace(/\D/g, '').slice(0, 12),
                      }))}
                      placeholder="e.g. 919844028489"
                      className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-xs bg-white focus:border-[#1a175a] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-brand-light p-4 shadow-sm flex flex-wrap items-center justify-between gap-3 sticky bottom-4 z-10">
                  <div className="text-xs text-brand-grey flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    <span>
                      {saved ? 'Threshold updated!' : 'All changes reflect immediately on the website upon saving.'}
                    </span>
                  </div>
                  <button type="submit" disabled={saving} className="btn-primary flex items-center gap-2 px-6 py-2.5 font-semibold text-sm shadow-md disabled:opacity-50">
                    {saving ? <RefreshCw size={15} className="animate-spin" /> : <Save size={15} />}
                    {saving ? 'Saving...' : 'Save Inventory Threshold'}
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </AdminLayout>
  );
};

export default SettingsAdminPage;