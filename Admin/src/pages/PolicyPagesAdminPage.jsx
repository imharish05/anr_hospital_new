import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Save, RefreshCw, ExternalLink, Truck, RotateCcw, Scale, Lock } from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import PolicySettingsEditor from '../components/PolicySettingsEditor';
import {
  SHIPPING_POLICY_DEFAULTS,
  REFUND_POLICY_DEFAULTS,
  TERMS_POLICY_DEFAULTS,
  PRIVACY_POLICY_DEFAULTS,
} from '../content/policyDefaults';
import api from '../services/api';
import toast from 'react-hot-toast';

const POLICY_TABS = [
  { id: 'shipping', label: 'Shipping Policy', icon: Truck, previewPath: '/shipping-policy' },
  { id: 'refund', label: 'Refund Policy', icon: RotateCcw, previewPath: '/cancellation-refund-policy' },
  { id: 'terms', label: 'Terms & Conditions', icon: Scale, previewPath: '/terms' },
  { id: 'privacy', label: 'Privacy Policy', icon: Lock, previewPath: '/privacy-policy' },
];

const PolicyPagesAdminPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const [activeTab, setActiveTabState] = useState(() =>
    POLICY_TABS.some((t) => t.id === tabParam) ? tabParam : 'shipping'
  );

  useEffect(() => {
    if (tabParam && POLICY_TABS.some((t) => t.id === tabParam)) {
      setActiveTabState(tabParam);
    }
  }, [tabParam]);

  const setActiveTab = (nextTab) => {
    setActiveTabState(nextTab);
    setSearchParams({ tab: nextTab }, { replace: true });
  };
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [shippingPolicy, setShippingPolicy] = useState(SHIPPING_POLICY_DEFAULTS);
  const [refundPolicy, setRefundPolicy] = useState(REFUND_POLICY_DEFAULTS);
  const [termsPolicy, setTermsPolicy] = useState(TERMS_POLICY_DEFAULTS);
  const [privacyPolicy, setPrivacyPolicy] = useState(PRIVACY_POLICY_DEFAULTS);

  const loadPolicies = async () => {
    try {
      setLoading(true);
      const [shipRes, refRes, termsRes, privRes] = await Promise.all([
        api.get('/site-settings/policy_shipping').catch(() => null),
        api.get('/site-settings/policy_refund').catch(() => null),
        api.get('/site-settings/policy_terms').catch(() => null),
        api.get('/site-settings/policy_privacy').catch(() => null),
      ]);
      const merge = (remote, def) => {
        if (!remote || typeof remote !== 'object' || Object.keys(remote).length === 0) return def;
        if (typeof remote.content === 'string' && remote.content.trim()) {
          return {
            title: remote.title || def.title,
            effectiveLine: remote.effectiveLine ?? def.effectiveLine ?? '',
            content: remote.content,
          };
        }
        return def;
      };
      if (shipRes?.data?.success) setShippingPolicy(merge(shipRes.data.data, SHIPPING_POLICY_DEFAULTS));
      if (refRes?.data?.success) setRefundPolicy(merge(refRes.data.data, REFUND_POLICY_DEFAULTS));
      if (termsRes?.data?.success) setTermsPolicy(merge(termsRes.data.data, TERMS_POLICY_DEFAULTS));
      if (privRes?.data?.success) setPrivacyPolicy(merge(privRes.data.data, PRIVACY_POLICY_DEFAULTS));
    } catch (err) {
      toast.error('Failed to load policy pages');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPolicies();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await Promise.all([
        api.post('/site-settings/policy_shipping', shippingPolicy),
        api.post('/site-settings/policy_refund', refundPolicy),
        api.post('/site-settings/policy_terms', termsPolicy),
        api.post('/site-settings/policy_privacy', privacyPolicy),
      ]);
      toast.success('Policy pages saved successfully!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save policy pages');
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const currentTabMeta = POLICY_TABS.find((t) => t.id === activeTab) || POLICY_TABS[0];

  if (loading) {
    return (
      <AdminLayout title="Policy Pages">
        <div className="space-y-6 w-full animate-pulse">
          <div className="h-24 bg-white rounded-2xl border border-brand-light" />
          <div className="h-14 bg-white rounded-2xl border border-brand-light" />
          <div className="h-64 bg-white rounded-2xl border border-brand-light" />
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout title="Policy Pages">
      <div className="w-full space-y-6">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-brand-light shadow-sm">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#1a175a]" />
              <span className="text-xs font-semibold uppercase tracking-widest text-[#1a175a]">
                Store Legal &amp; Policy Pages
              </span>
            </div>
            <h2 className="text-2xl font-playfair font-bold text-brand-text mt-1">
              Policy Pages Management
            </h2>
            <p className="text-xs text-brand-grey mt-1">
              Edit each policy page independently — Shipping, Cancellation &amp; Refund, Terms &amp; Conditions, and Privacy Policy.
            </p>
          </div>

          <a
            href={`http://localhost:5173${currentTabMeta.previewPath}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border border-[#1a175a]/30 text-[#1a175a] hover:bg-blue-50/50 transition-colors w-fit"
          >
            <span>Preview {currentTabMeta.label}</span>
            <ExternalLink size={14} />
          </a>
        </div>

        {/* Policy Page Tabs */}
        <div className="flex flex-wrap gap-1.5 bg-white p-2 rounded-2xl border border-brand-light shadow-sm" role="tablist">
          {POLICY_TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              onClick={() => setActiveTab(id)}
              className={`flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-medium rounded-xl whitespace-nowrap transition-all ${
                activeTab === id
                  ? 'bg-[#1a175a] text-white font-semibold shadow-sm'
                  : 'text-brand-grey hover:text-brand-text hover:bg-neutral-100/80'
              }`}
            >
              <Icon size={15} />
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSave} className="space-y-6">
          <AnimatePresence mode="wait">
            {activeTab === 'shipping' && (
              <motion.div
                key="shipping"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
              >
                <PolicySettingsEditor
                  title="Shipping & Delivery Policy"
                  subtitle="Edit the Shipping & Delivery Policy title and rich text content."
                  value={shippingPolicy}
                  onChange={setShippingPolicy}
                />
              </motion.div>
            )}

            {activeTab === 'refund' && (
              <motion.div
                key="refund"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
              >
                <PolicySettingsEditor
                  title="Cancellation & Refund Policy"
                  subtitle="Edit the Cancellation & Refund Policy title and rich text content."
                  value={refundPolicy}
                  onChange={setRefundPolicy}
                />
              </motion.div>
            )}

            {activeTab === 'terms' && (
              <motion.div
                key="terms"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
              >
                <PolicySettingsEditor
                  title="Terms & Conditions"
                  subtitle="Edit the Terms & Conditions title and rich text content."
                  value={termsPolicy}
                  onChange={setTermsPolicy}
                />
              </motion.div>
            )}

            {activeTab === 'privacy' && (
              <motion.div
                key="privacy"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
              >
                <PolicySettingsEditor
                  title="Privacy Policy"
                  subtitle="Edit the Privacy Policy title and rich text content."
                  value={privacyPolicy}
                  onChange={setPrivacyPolicy}
                />
              </motion.div>
            )}
          </AnimatePresence>

          {/* Sticky Save Bar */}
          <div className="bg-white rounded-2xl border border-brand-light p-4 shadow-sm flex items-center justify-between sticky bottom-4 z-10">
            <div className="text-xs text-brand-grey flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              <span>All policy page changes reflect immediately on the website upon saving.</span>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="btn-primary flex items-center gap-2 px-6 py-2.5 font-semibold text-sm shadow-md disabled:opacity-50"
            >
              {saving ? (
                <>
                  <RefreshCw className="animate-spin" size={16} />
                  Saving Policies...
                </>
              ) : (
                <>
                  <Save size={16} />
                  Save Policy Pages
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </AdminLayout>
  );
};

export default PolicyPagesAdminPage;
