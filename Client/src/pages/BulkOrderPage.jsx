import React, { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import Layout from '../components/Layout';
import Breadcrumbs from '../components/Breadcrumbs';
import SearchableSelect from '../components/SearchableSelect';
import { BulkTierSkeleton } from '../components/SkeletonLoaders';
import { fetchSetting, submitBulkEnquiry, fetchShiprocketPostcodeDetails, INDIAN_STATES } from '../services/api';
import { getDistrictsForState } from '../utils/indiaLocations';
import useStorefrontSetting from '../hooks/useStorefrontSetting';
import { AnimatedText, ScrollReveal } from '../components/MotionPrimitives';
import {
  validateIndianPhone,
  sanitizePhoneInput,
  validateOrganizationName,
  validateContactPerson,
  validateOfficialEmail,
  validateDeliveryLocation,
} from '../utils/formValidation';
import {
  Building2,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  MessageCircle,
  Sparkles,
  Truck,
  Send,
  RefreshCw,
  Award,
  Clock,
  Layers,
} from 'lucide-react';

const BulkOrderPage = () => {
  const { data: storefront } = useStorefrontSetting('storefront');
  const [tiers, setTiers] = useState([]);

  const [formData, setFormData] = useState({
    organizationName: '',
    contactPerson: '',
    designation: '',
    phone: '',
    email: '',
    addressLine: '',
    landmark: '',
    state: '',
    district: '',
    city: '',
    pincode: '',
    category: 'Scrub Suits',
    estimatedQuantity: '100-499 pcs (Tier 2)',
    colorSizeMix: '',
    customizationRequirements: '',
    notes: '',
  });
  const [postcodeLoading, setPostcodeLoading] = useState(false);
  const [districtOptions, setDistrictOptions] = useState([]);
  const [cityOptions, setCityOptions] = useState([]);

  const [loading, setLoading] = useState(false);
  const [loadingTiers, setLoadingTiers] = useState(true);
  const [tiersError, setTiersError] = useState('');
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
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const loadTiers = useCallback(async () => {
    setLoadingTiers(true);
    setTiersError('');
    try {
      const [data, pageCfg] = await Promise.all([
        fetchSetting('bulk_tiers'),
        fetchSetting('bulk_page').catch(() => null),
      ]);
      setTiers(Array.isArray(data?.tiers) ? data.tiers : []);
      if (pageCfg && typeof pageCfg === 'object') {
        const nextCats = Array.isArray(pageCfg.categories) && pageCfg.categories.length > 0
          ? pageCfg.categories
          : null;
        const nextQtys = Array.isArray(pageCfg.quantityOptions) && pageCfg.quantityOptions.length > 0
          ? pageCfg.quantityOptions
          : null;
        setBulkPageConfig((prev) => ({
          categories: nextCats || prev.categories,
          quantityOptions: nextQtys || prev.quantityOptions,
          whatsappNumber: pageCfg.whatsappNumber || '',
        }));
        setFormData((prev) => ({
          ...prev,
          category: nextCats && !nextCats.includes(prev.category) ? nextCats[0] : prev.category,
          estimatedQuantity: nextQtys && !nextQtys.includes(prev.estimatedQuantity) ? nextQtys[0] : prev.estimatedQuantity,
        }));
      }
    } catch (err) {
      setTiersError(err?.message || 'Unable to load volume discount tiers.');
      setTiers([]);
    } finally {
      setLoadingTiers(false);
    }
  }, []);

  useEffect(() => {
    loadTiers();
  }, [loadTiers]);

  // Auto-fill State, District & City via Shiprocket when 6-digit pincode is entered
  useEffect(() => {
    const cleanPin = String(formData.pincode || '').replace(/\D/g, '');
    if (!/^[1-9]\d{5}$/.test(cleanPin)) return undefined;
    let cancelled = false;
    setPostcodeLoading(true);
    fetchShiprocketPostcodeDetails(cleanPin)
      .then((res) => {
        if (cancelled || !res?.success) return;
        const nextDistricts = Array.isArray(res.districts) && res.districts.length > 0
          ? res.districts
          : res.district ? [res.district] : [];
        const nextCities = Array.isArray(res.cities) && res.cities.length > 0
          ? res.cities
          : res.city ? [res.city] : [];
        setDistrictOptions(nextDistricts);
        setCityOptions(nextCities);
        setFormData((prev) => ({
          ...prev,
          state: res.state || prev.state,
          district: res.district || nextDistricts[0] || prev.district,
          city: res.city || nextCities[0] || prev.city,
        }));
        setFieldErrors((prev) => ({ ...prev, state: '', district: '', city: '', pincode: '' }));
      })
      .finally(() => {
        if (!cancelled) setPostcodeLoading(false);
      });
    return () => { cancelled = true; };
  }, [formData.pincode]);

  const primaryPhone = Array.isArray(storefront?.phones) ? storefront.phones[0] : '';

  const validateField = (field, value) => {
    switch (field) {
      case 'organizationName':
        return validateOrganizationName(value);
      case 'contactPerson':
        return validateContactPerson(value);
      case 'phone': {
        const res = validateIndianPhone(value, { required: true });
        return res.isValid ? '' : res.message;
      }
      case 'email':
        return validateOfficialEmail(value);
      case 'addressLine': {
        const trimmed = String(value || '').trim();
        if (!trimmed) return 'Street / hospital building address is required.';
        if (trimmed.length < 5) return 'Enter at least 5 characters for the street address.';
        return '';
      }
      case 'state':
        return String(value || '').trim() ? '' : 'Please select a state.';
      case 'district':
        return String(value || '').trim() ? '' : 'Please select a district.';
      case 'city':
        return String(value || '').trim() ? '' : 'Please select a city.';
      case 'pincode': {
        const pin = String(value || '').replace(/\D/g, '');
        if (!pin) return 'PIN code is required.';
        if (!/^[1-9]\d{5}$/.test(pin)) return 'Enter a valid 6-digit PIN code.';
        return '';
      }
      case 'customizationRequirements':
        return String(value || '').trim().length > 200
          ? 'Customization requirements must be 200 characters or fewer.'
          : '';
      case 'notes':
        return String(value || '').trim().length > 1000
          ? 'Notes must be 1000 characters or fewer.'
          : '';
      default:
        return '';
    }
  };

  const handleFieldChange = (field, rawValue) => {
    const value = field === 'phone' ? String(rawValue || '').replace(/\D/g, '').slice(0, 10) : rawValue;
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: '' }));
    }
    if (errorMsg) setErrorMsg('');
  };

  const handleFieldBlur = (field) => {
    const err = validateField(field, formData[field]);
    if (err) {
      setFieldErrors((prev) => ({ ...prev, [field]: err }));
    }
  };

  const validateForm = () => {
    const fields = [
      'organizationName',
      'contactPerson',
      'phone',
      'email',
      'addressLine',
      'state',
      'district',
      'city',
      'pincode',
      'customizationRequirements',
      'notes',
    ];
    const errors = {};
    for (const field of fields) {
      const err = validateField(field, formData[field]);
      if (err) errors[field] = err;
    }
    setFieldErrors(errors);
    return errors;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const errors = validateForm();
    if (Object.keys(errors).length > 0) {
      setErrorMsg('Please fix the highlighted fields before submitting.');
      toast.error('Please fill in all required fields.');
      const firstInvalid = ['organizationName', 'contactPerson', 'phone', 'email', 'addressLine', 'state', 'district', 'city', 'pincode'].find(
        (k) => errors[k]
      );
      if (firstInvalid) {
        document.getElementById(`bulk-${firstInvalid}`)?.focus();
      }
      return;
    }

    const phoneResult = validateIndianPhone(formData.phone, { required: true });
    const orgName = formData.organizationName.trim();
    const contactName = formData.contactPerson.trim();
    const emailVal = formData.email.trim().toLowerCase();
    const fullAddressParts = [
      formData.addressLine.trim(),
      formData.landmark.trim(),
      formData.city.trim(),
      formData.district.trim(),
      `${formData.state.trim()} - ${formData.pincode.trim()}`,
      'India',
    ].filter(Boolean);
    const fullAddress = fullAddressParts.join(', ');
    const customReqVal = formData.customizationRequirements.trim();
    const notesVal = formData.notes.trim();

    setLoading(true);
    try {
      const res = await submitBulkEnquiry({
        hospitalName: orgName,
        contactName,
        phone: phoneResult.formatted,
        email: emailVal,
        estimatedQty: formData.estimatedQuantity,
        garmentType: formData.category,
        embroideryRequired: Boolean(customReqVal),
        notes: [
          formData.designation && `Designation: ${formData.designation}`,
          `Delivery Address: ${fullAddress}`,
          formData.colorSizeMix && `Color/Size Mix: ${formData.colorSizeMix}`,
          customReqVal && `Embroidery Details: ${customReqVal}`,
          notesVal && `Colors, Sizes & Notes: ${notesVal}`,
        ]
          .filter(Boolean)
          .join('\n'),
      });
      if (res.success) {
        const msg = `Thank you, ${contactName}. Your bulk procurement requisition for ${orgName} has been received. Our Institutional Accounts Manager will contact you with a formal quote and fabric swatch kit within 4 working hours.`;
        setSuccessMsg(msg);
        toast.success('Bulk requisition submitted successfully!');
        setFieldErrors({});
        setDistrictOptions([]);
        setCityOptions([]);
        setFormData({
          organizationName: '',
          contactPerson: '',
          designation: '',
          phone: '',
          email: '',
          addressLine: '',
          landmark: '',
          state: '',
          district: '',
          city: '',
          pincode: '',
          category: bulkPageConfig.categories[0] || 'Scrub Suits',
          estimatedQuantity: bulkPageConfig.quantityOptions[0] || '100-499 pcs (Tier 2)',
          colorSizeMix: '',
          customizationRequirements: '',
          notes: '',
        });
      } else {
        const errText = res.message || 'Failed to submit bulk enquiry.';
        setErrorMsg(errText);
        toast.error(errText);
      }
    } catch (err) {
      const errText = err?.message || 'Server communication error. Please try again in a moment.';
      setErrorMsg(errText);
      toast.error(errText);
    } finally {
      setLoading(false);
    }
  };

  const cleanWaPhone = (bulkPageConfig.whatsappNumber || primaryPhone)
    ? String(bulkPageConfig.whatsappNumber || primaryPhone).replace(/\D/g, '')
    : '';
  const waTargetPhone =
    cleanWaPhone.length === 12 && cleanWaPhone.startsWith('91')
      ? cleanWaPhone
      : cleanWaPhone.length === 10
        ? `91${cleanWaPhone}`
        : cleanWaPhone;
  const whatsappUrl = waTargetPhone
    ? `https://wa.me/${waTargetPhone}?text=${encodeURIComponent(
        'Hello ANR Hospital Garments, I would like to enquire about institutional bulk uniform procurement for my healthcare facility.'
      )}`
    : '';

  const inputCls = (hasError) =>
    `w-full h-11 px-3.5 text-sm bg-white border rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all ${
      hasError
        ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
        : 'border-slate-300 hover:border-slate-400 focus:border-[#1A175A] focus:ring-[#1A175A]/15'
    }`;

  const textareaCls = (hasError) =>
    `w-full px-3.5 py-3 text-sm bg-white border rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all resize-none ${
      hasError
        ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
        : 'border-slate-300 hover:border-slate-400 focus:border-[#1A175A] focus:ring-[#1A175A]/15'
    }`;

  return (
    <Layout>
      <Breadcrumbs items={[{ label: 'Institutional Bulk Orders' }]} />

      {/* Hero Header with Abstract Medical & Garment Graphics */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#0D0B33] via-[#1A175A] to-[#1E3A8A] text-white py-10 sm:py-16">
        {/* Abstract SVG Background */}
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <span className="absolute -top-24 -left-20 w-80 h-80 rounded-full" style={{ background: 'radial-gradient(circle, rgba(40,184,181,0.2) 0%, transparent 70%)' }} />
          <span className="absolute -bottom-28 right-10 w-96 h-96 rounded-full" style={{ background: 'radial-gradient(circle, rgba(56,189,248,0.16) 0%, transparent 70%)' }} />
          <svg className="absolute inset-0 h-full w-full opacity-25" viewBox="0 0 1200 420" preserveAspectRatio="none">
            <defs>
              <pattern id="bulk-hero-dots" width="28" height="28" patternUnits="userSpaceOnUse">
                <circle cx="2" cy="2" r="1.1" fill="#FFFFFF" fillOpacity="0.28" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#bulk-hero-dots)" />
            <path d="M0 330 Q 300 240 620 310 T 1200 260 L 1200 420 L 0 420 Z" fill="#FFFFFF" fillOpacity="0.06" />
            <circle cx="1020" cy="95" r="130" fill="none" stroke="#5EEAD4" strokeOpacity="0.22" strokeWidth="1.5" />
            <circle cx="1020" cy="95" r="185" fill="none" stroke="#FFFFFF" strokeOpacity="0.1" strokeWidth="1" />
          </svg>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-7 space-y-5 text-center lg:text-left">
              <ScrollReveal direction="pop" immediate className="inline-block">
                <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 text-teal-200 text-xs font-bold uppercase tracking-widest">
                  <Building2 className="w-3.5 h-3.5" />
                  Hospital &amp; Institutional Procurement Desk
                </span>
              </ScrollReveal>

              <AnimatedText
                as="h1"
                immediate
                className="text-2xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-[1.15] text-white"
              >
                Outfit Your Healthcare Facility with Direct Factory Pricing
              </AnimatedText>

              <AnimatedText
                as="p"
                mode="words"
                immediate
                delay={120}
                className="text-sm sm:text-base text-blue-100/90 max-w-2xl mx-auto lg:mx-0 leading-relaxed"
              >
                Wholesale medical scrubs, lab coats, and OT attire for hospitals, clinics, and diagnostic labs across India — complete with Tajima hospital crest embroidery and GST tax invoices.
              </AnimatedText>

              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2.5 pt-1">
                {[
                  { icon: Clock, text: '4-Hr Quote Turnaround' },
                  { icon: Sparkles, text: 'Custom Crest Embroidery' },
                  { icon: ShieldCheck, text: '100% GST Input Credit' },
                ].map(({ icon: Icon, text }) => (
                  <span
                    key={text}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-xs font-semibold text-white"
                  >
                    <Icon className="w-3.5 h-3.5 text-[#5EEAD4]" />
                    {text}
                  </span>
                ))}
              </div>
            </div>

            {/* Right Abstract Institutional Visual Card */}
            <div className="lg:col-span-5">
              <div className="relative rounded-2xl sm:rounded-3xl bg-[#18164F]/90 border border-white/20 p-4 sm:p-6 shadow-2xl overflow-hidden">
                <div className="pointer-events-none absolute -right-10 -top-10 w-40 h-40 rounded-full" style={{ background: 'radial-gradient(circle, rgba(40,184,181,0.25) 0%, transparent 70%)' }} aria-hidden="true" />
                <div className="relative flex items-center justify-between gap-4 pb-4 border-b border-white/15">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-widest text-teal-200">
                      Factory Direct Supply
                    </p>
                    <h2 className="text-lg font-extrabold text-white mt-0.5">
                      Institutional Swatch &amp; Quote Kit
                    </h2>
                  </div>
                  {/* Abstract Medical Apparel Crest SVG */}
                  <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                    <svg viewBox="0 0 40 40" className="w-7 h-7" fill="none">
                      <rect x="6" y="6" width="28" height="28" rx="8" stroke="#5EEAD4" strokeWidth="2" strokeDasharray="4 3" />
                      <path d="M20 12V28M12 20H28" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
                    </svg>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3 text-center">
                  <div className="rounded-xl sm:rounded-2xl bg-white/10 border border-white/10 p-2.5 sm:p-3">
                    <p className="text-base sm:text-lg font-black text-white">25+</p>
                    <p className="text-[10px] sm:text-[11px] text-blue-100/80 mt-0.5">Min. Units</p>
                  </div>
                  <div className="rounded-xl sm:rounded-2xl bg-white/10 border border-white/10 p-2.5 sm:p-3">
                    <p className="text-base sm:text-lg font-black text-[#5EEAD4]">20%</p>
                    <p className="text-[10px] sm:text-[11px] text-blue-100/80 mt-0.5">Max Savings</p>
                  </div>
                  <div className="rounded-xl sm:rounded-2xl bg-white/10 border border-white/10 p-2.5 sm:p-3">
                    <p className="text-base sm:text-lg font-black text-white">Pan-IN</p>
                    <p className="text-[10px] sm:text-[11px] text-blue-100/80 mt-0.5">Dispatch</p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-blue-100/90 pt-3 border-t border-white/15">
                  <span className="inline-flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-[#5EEAD4]" />
                    Banashankari, Bangalore Hub
                  </span>
                  <a
                    href="#bulk-requisition-form"
                    className="font-bold text-[#5EEAD4] hover:text-white transition-colors"
                  >
                    Request Quote ↓
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Dynamic Institutional Discount Tiers Strip */}
      <section className="bg-white border-b border-slate-200/80 py-10 sm:py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
            <div>
              <span className="text-[11px] uppercase font-black tracking-widest text-[#28B8B5]">
                Volume Pricing Brackets
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-[#1A175A] mt-0.5">
                Active Institutional Volume Discounts
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              Tiered wholesale savings applied automatically per quotation
            </p>
          </div>

          {loadingTiers ? (
            <BulkTierSkeleton />
          ) : tiersError ? (
            <div className="max-w-lg mx-auto bg-red-50 border border-red-200 rounded-2xl p-6 text-center">
              <AlertCircle className="w-7 h-7 text-red-500 mx-auto mb-2" />
              <p className="text-sm font-semibold text-red-700">{tiersError}</p>
              <button
                type="button"
                onClick={loadTiers}
                className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1A175A] text-white text-xs font-bold hover:bg-blue-900 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry Pricing Tiers
              </button>
            </div>
          ) : tiers.length === 0 ? (
            <div className="text-center py-6 text-sm text-slate-500">
              Volume discount brackets are calculated custom per quotation.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {tiers.map((tier, idx) => (
                <div
                  key={tier.id || idx}
                  className="relative overflow-hidden p-5 sm:p-6 rounded-2xl border border-slate-200/90 bg-gradient-to-br from-white via-slate-50/60 to-[#EEF7F7]/50 shadow-xs hover:border-[#1A175A]/40 hover:shadow-md transition-all flex flex-col justify-between"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-6 -top-6 w-20 h-20 rounded-full bg-[#28B8B5]/10"
                  />
                  <div className="relative">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                        {tier.label || `Tier ${idx + 1}`}
                      </span>
                      <span className="text-[11px] font-extrabold text-[#1A175A] bg-[#EEF1FB] px-2.5 py-0.5 rounded-full border border-[#1A175A]/15 whitespace-nowrap shrink-0">
                        Save {tier.discountPercent}%
                      </span>
                    </div>

                    <div className="text-2xl sm:text-3xl font-black text-[#1A175A] mt-3">
                      {tier.minQty}
                      {tier.maxQty ? ` – ${tier.maxQty}` : '+'} Units
                    </div>

                    <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                      Ideal for{' '}
                      {idx === 0
                        ? 'specialty clinics and department teams'
                        : idx === 1
                          ? 'nursing homes and multi-bed hospitals'
                          : 'large institutional hospital networks'}
                      .
                    </p>
                  </div>

                  <div className="relative mt-4 pt-3 border-t border-slate-200/70 text-[11px] text-emerald-700 font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>Free Bangalore dispatched sample kit available</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Main Form Section (Balanced 2-Column Alignment, Form first on mobile) */}
      <section id="bulk-requisition-form" className="py-8 sm:py-12 lg:py-14 bg-[#FAF9F6]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-7 items-start">

            {/* Left Column on Desktop, Below Form on Mobile: Visual Process & Institutional Benefits */}
            <aside className="order-2 lg:order-1 lg:col-span-4 space-y-5 lg:sticky lg:top-24">
              <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
                <div className="relative bg-gradient-to-br from-[#141247] via-[#1A175A] to-[#2563EB] p-6 text-white overflow-hidden">
                  <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-20" viewBox="0 0 320 140" preserveAspectRatio="none" aria-hidden="true">
                    <circle cx="280" cy="25" r="55" fill="none" stroke="#5EEAD4" strokeWidth="1.5" />
                    <path d="M0 110 Q 90 75 180 105 T 320 85 L 320 140 L 0 140 Z" fill="#FFFFFF" fillOpacity="0.15" />
                  </svg>
                  <div className="relative space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-teal-200">
                      How It Works
                    </span>
                    <h3 className="text-lg font-extrabold text-white">
                      3-Step Procurement Process
                    </h3>
                  </div>
                </div>

                <div className="p-5 space-y-4">
                  {[
                    {
                      step: '01',
                      title: 'Submit Requisition',
                      desc: 'Share your garment mix, quantity tier, and embroidery needs.',
                    },
                    {
                      step: '02',
                      title: 'Swatch Kit & Formal Quote',
                      desc: 'Receive GST quotation and fabric samples within 24 working hours.',
                    },
                    {
                      step: '03',
                      title: 'Custom Production & Dispatch',
                      desc: 'Custom embroidery and tracked factory dispatch across India.',
                    },
                  ].map((item) => (
                    <div key={item.step} className="flex items-start gap-3">
                      <span className="w-8 h-8 rounded-xl bg-[#EEF1FB] text-[#1A175A] text-xs font-black flex items-center justify-center shrink-0">
                        {item.step}
                      </span>
                      <div>
                        <p className="text-xs font-bold text-slate-900">{item.title}</p>
                        <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{item.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-3.5">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#1A175A] flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#28B8B5]" />
                  Institutional Advantages
                </h4>
                <div className="space-y-2.5 text-xs text-slate-600">
                  <div className="flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>GST Commercial Tax Invoices with full Input Tax Credit</span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Truck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                    <span>Direct Bangalore factory freight dispatch pan-India</span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Sparkles className="w-4 h-4 text-[#1A175A] shrink-0 mt-0.5" />
                    <span>Free sample fabric kit on institutional requests</span>
                  </div>
                </div>

                
              </div>
            </aside>

            {/* Right Column on Desktop, First on Mobile: Official Requisition Form */}
            <div className="order-1 lg:order-2 lg:col-span-8 bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-7 lg:p-9 border border-slate-200/90 shadow-sm space-y-5 sm:space-y-6">
              <div className="border-b border-slate-200 pb-4 sm:pb-5 space-y-1.5">
                <span className="text-[11px] uppercase font-extrabold tracking-widest text-[#28B8B5]">
                  Official Requisition Form
                </span>
                <h2 className="text-xl sm:text-2xl lg:text-3xl font-black text-[#1A175A]">
                  Submit Institutional Bulk Requisition
                </h2>
                <p className="text-xs sm:text-sm text-slate-600">
                  Complete the details below. Our Institutional Sales team will prepare a formal GST commercial quotation.
                </p>
              </div>

              {successMsg && (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm font-semibold flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{successMsg}</span>
                </div>
              )}

              {errorMsg && (
                <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2.5">
                  <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="space-y-6">
                {/* 1. Facility & Contact */}
                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 sm:p-5 space-y-4">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-[#1A175A] text-white text-xs font-bold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <h3 className="text-sm font-bold text-slate-900">
                      Healthcare Facility &amp; Contact
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="bulk-organizationName" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Organization / Hospital Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="bulk-organizationName"
                        type="text"
                        required
                        maxLength={120}
                        value={formData.organizationName}
                        onChange={(e) => handleFieldChange('organizationName', e.target.value)}
                        onBlur={() => handleFieldBlur('organizationName')}
                        aria-invalid={Boolean(fieldErrors.organizationName)}
                        placeholder="e.g. Manipal Hospitals, Apollo Clinic"
                        className={inputCls(fieldErrors.organizationName)}
                      />
                      {fieldErrors.organizationName && (
                        <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.organizationName}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="bulk-contactPerson" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Contact Person &amp; Title <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="bulk-contactPerson"
                        type="text"
                        required
                        maxLength={80}
                        value={formData.contactPerson}
                        onChange={(e) => handleFieldChange('contactPerson', e.target.value)}
                        onBlur={() => handleFieldBlur('contactPerson')}
                        aria-invalid={Boolean(fieldErrors.contactPerson)}
                        placeholder="e.g. Dr. Ramesh / Purchase Manager"
                        className={inputCls(fieldErrors.contactPerson)}
                      />
                      {fieldErrors.contactPerson && (
                        <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.contactPerson}</p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="bulk-phone" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Official Phone (India) <span className="text-rose-500">*</span>
                      </label>
                      <div className="flex">
                        <span className="inline-flex items-center px-3 h-11 text-xs font-semibold text-slate-500 bg-slate-100 border border-r-0 border-slate-300 rounded-l-xl shrink-0">
                          IN +91
                        </span>
                        <input
                          id="bulk-phone"
                          type="tel"
                          inputMode="numeric"
                          required
                          maxLength={10}
                          value={formData.phone}
                          onChange={(e) => handleFieldChange('phone', e.target.value)}
                          onBlur={() => handleFieldBlur('phone')}
                          aria-invalid={Boolean(fieldErrors.phone)}
                          placeholder="98765 43210"
                          className={`w-full h-11 px-3.5 text-sm bg-white border rounded-r-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all ${
                            fieldErrors.phone
                              ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                              : 'border-slate-300 hover:border-slate-400 focus:border-[#1A175A] focus:ring-[#1A175A]/15'
                          }`}
                        />
                      </div>
                      {fieldErrors.phone && (
                        <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.phone}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="bulk-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Official Email <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="bulk-email"
                        type="email"
                        required
                        maxLength={150}
                        value={formData.email}
                        onChange={(e) => handleFieldChange('email', e.target.value)}
                        onBlur={() => handleFieldBlur('email')}
                        aria-invalid={Boolean(fieldErrors.email)}
                        placeholder="purchase@hospital.com"
                        className={inputCls(fieldErrors.email)}
                      />
                      {fieldErrors.email && (
                        <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.email}</p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="bulk-addressLine" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Delivery Street Address / Hospital Wing <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="bulk-addressLine"
                      type="text"
                      required
                      maxLength={255}
                      value={formData.addressLine}
                      onChange={(e) => handleFieldChange('addressLine', e.target.value)}
                      onBlur={() => handleFieldBlur('addressLine')}
                      aria-invalid={Boolean(fieldErrors.addressLine)}
                      placeholder="e.g. No. 45, 3rd Floor, Procurement / Surgery Wing, Outer Ring Road"
                      className={inputCls(fieldErrors.addressLine)}
                    />
                    {fieldErrors.addressLine && (
                      <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.addressLine}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="bulk-landmark" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Area / Landmark <span className="text-slate-400 font-normal">(optional)</span>
                    </label>
                    <input
                      id="bulk-landmark"
                      type="text"
                      maxLength={120}
                      value={formData.landmark}
                      onChange={(e) => handleFieldChange('landmark', e.target.value)}
                      placeholder="e.g. Near Metro Station / Main Gate"
                      className={inputCls(false)}
                    />
                  </div>

                  {/* State & District */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="bulk-state" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        State <span className="text-rose-500">*</span>
                      </label>
                      <SearchableSelect
                        id="bulk-state"
                        value={formData.state}
                        onChange={(val) => {
                          setDistrictOptions([]);
                          setCityOptions([]);
                          setFormData((prev) => ({
                            ...prev,
                            state: val,
                            district: prev.state === val ? prev.district : '',
                            city: prev.state === val ? prev.city : '',
                          }));
                          setFieldErrors((prev) => ({ ...prev, state: '' }));
                        }}
                        options={[formData.state, ...INDIAN_STATES]}
                        placeholder="Select State"
                        searchPlaceholder="Search state..."
                        hasError={Boolean(fieldErrors.state)}
                      />
                      {fieldErrors.state && (
                        <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.state}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="bulk-district" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        District <span className="text-rose-500">*</span>
                      </label>
                      <SearchableSelect
                        id="bulk-district"
                        value={formData.district}
                        onChange={(val) => {
                          setFormData((prev) => ({ ...prev, district: val, city: prev.city || val }));
                          setFieldErrors((prev) => ({ ...prev, district: '' }));
                        }}
                        options={[formData.district, ...districtOptions, ...getDistrictsForState(formData.state), formData.city]}
                        placeholder={postcodeLoading ? 'Loading...' : 'Select District'}
                        searchPlaceholder="Search district..."
                        disabled={!formData.state && districtOptions.length === 0 && !formData.district}
                        disabledText="Select State or enter Pincode"
                        hasError={Boolean(fieldErrors.district)}
                      />
                      {fieldErrors.district && (
                        <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.district}</p>
                      )}
                    </div>
                  </div>

                  {/* City & Pincode */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="bulk-city" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        City <span className="text-rose-500">*</span>
                      </label>
                      <SearchableSelect
                        id="bulk-city"
                        value={formData.city}
                        onChange={(val) => {
                          setFormData((prev) => ({ ...prev, city: val }));
                          setFieldErrors((prev) => ({ ...prev, city: '' }));
                        }}
                        options={[formData.city, ...cityOptions, formData.district, ...getDistrictsForState(formData.state)]}
                        placeholder={postcodeLoading ? 'Loading...' : 'Select City'}
                        searchPlaceholder="Search city..."
                        disabled={!formData.state && cityOptions.length === 0 && !formData.city}
                        disabledText="Select State or enter Pincode"
                        hasError={Boolean(fieldErrors.city)}
                      />
                      {fieldErrors.city && (
                        <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.city}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="bulk-pincode" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Pincode <span className="text-rose-500">*</span>
                        {postcodeLoading && <span className="ml-2 text-[11px] font-normal text-slate-500">Fetching via Shiprocket...</span>}
                      </label>
                      <input
                        id="bulk-pincode"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={formData.pincode}
                        onChange={(e) => handleFieldChange('pincode', e.target.value.replace(/\D/g, '').slice(0, 6))}
                        onBlur={() => handleFieldBlur('pincode')}
                        aria-invalid={Boolean(fieldErrors.pincode)}
                        placeholder="6 digits (e.g. 560070)"
                        className={inputCls(fieldErrors.pincode)}
                      />
                      {fieldErrors.pincode && (
                        <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.pincode}</p>
                      )}
                    </div>
                  </div>

                  {/* Country */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Country
                      </label>
                      <input
                        type="text"
                        value="India"
                        readOnly
                        disabled
                        className="w-full h-11 px-3.5 text-sm bg-slate-100 text-slate-600 border border-slate-200 rounded-xl"
                      />
                    </div>
                  </div>
                </div>

                {/* 2. Apparel Requirements */}
                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 sm:p-5 space-y-4">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-[#1A175A] text-white text-xs font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <h3 className="text-sm font-bold text-slate-900">
                      Apparel Requirements &amp; Quantities
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="bulk-category" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Primary Uniform Category
                      </label>
                      <SearchableSelect
                        id="bulk-category"
                        value={formData.category}
                        onChange={(val) => setFormData({ ...formData, category: val })}
                        options={bulkPageConfig.categories}
                        placeholder="Select Uniform Category"
                        searchPlaceholder="Search category..."
                      />
                    </div>

                    <div>
                      <label htmlFor="bulk-quantity" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Estimated Total Quantity
                      </label>
                      <SearchableSelect
                        id="bulk-quantity"
                        value={formData.estimatedQuantity}
                        onChange={(val) => setFormData({ ...formData, estimatedQuantity: val })}
                        options={bulkPageConfig.quantityOptions}
                        placeholder="Select Quantity Tier"
                        searchPlaceholder="Search tier..."
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="bulk-customizationRequirements" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Embroidery / Logo Details <span className="text-slate-400 font-normal">(optional)</span>
                    </label>
                    <input
                      id="bulk-customizationRequirements"
                      type="text"
                      maxLength={200}
                      value={formData.customizationRequirements}
                      onChange={(e) => handleFieldChange('customizationRequirements', e.target.value)}
                      onBlur={() => handleFieldBlur('customizationRequirements')}
                      aria-invalid={Boolean(fieldErrors.customizationRequirements)}
                      placeholder="e.g. Hospital logo on left chest, doctor name on right chest"
                      className={inputCls(fieldErrors.customizationRequirements)}
                    />
                    {fieldErrors.customizationRequirements && (
                      <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.customizationRequirements}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="bulk-notes" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Colors, Sizes &amp; Additional Notes <span className="text-slate-400 font-normal">(optional)</span>
                    </label>
                    <textarea
                      id="bulk-notes"
                      rows={3}
                      maxLength={1000}
                      value={formData.notes}
                      onChange={(e) => handleFieldChange('notes', e.target.value)}
                      onBlur={() => handleFieldBlur('notes')}
                      aria-invalid={Boolean(fieldErrors.notes)}
                      placeholder="e.g. 50 Navy Blue (M: 20, L: 20, XL: 10), 50 Ceil Blue..."
                      className={textareaCls(fieldErrors.notes)}
                    />
                    {fieldErrors.notes && (
                      <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.notes}</p>
                    )}
                  </div>
                </div>

                <div className="pt-2 flex flex-col sm:flex-row gap-3 items-center">
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-12 px-6 rounded-xl bg-[#1A175A] hover:bg-[#141247] text-white font-bold text-sm shadow-lg shadow-[#1A175A]/15 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-70"
                  >
                    <span>{loading ? 'Submitting Requisition...' : 'Submit Institutional Requisition'}</span>
                    <Send className="w-4 h-4 text-teal-300" />
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </section>
    </Layout>
  );
};

export default BulkOrderPage;
