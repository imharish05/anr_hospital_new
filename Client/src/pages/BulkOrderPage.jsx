import { quoteItem, ProductPhoto } from '../components/BulkProductOptions';
import BulkCatalogPicker from '../components/BulkCatalogPicker';
import React, { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import Layout from '../components/Layout';
import SearchableSelect from '../components/SearchableSelect';
import { fetchSetting, submitBulkEnquiry, fetchShiprocketPostcodeDetails, INDIAN_STATES } from '../services/api';
import { getDistrictsForState } from '../utils/indiaLocations';
import useStorefrontSetting from '../hooks/useStorefrontSetting';
import {
  validateIndianPhone,
  sanitizePhoneInput,
  validateOrganizationName,
  validateContactPerson,
  validateOfficialEmail,
  validateDeliveryLocation,
} from '../utils/formValidation';
import { Upload, CheckCircle2, AlertCircle, MessageCircle, Send } from 'lucide-react';

const BulkOrderPage = () => {
  const { data: storefront } = useStorefrontSetting('storefront');
  const [custom, setCustom] = useState(false);
  const nextKey = React.useRef(1);
  const [groups, setGroups] = useState([{key:0}]);
  const resetGroups = () => setGroups([{key:nextKey.current++}]);
  const rows = groups.flatMap(g => g.items || []);
  const pieces = rows.reduce((sum,item) => sum + Number(item.quantity),0);
  const canAdd = groups.reduce((n,g) => n + (g.items?.length || 1),0) < 30;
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
  const copy = (key, fallback) => {
    const value = bulkPageConfig.content?.[key];
    return typeof value === 'string' && value.trim() ? value.trim() : fallback;
  };
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const loadTiers = useCallback(async () => {
    setLoadingTiers(true);
    setTiersError('');
    try {
      const [data, pageCfg] = await Promise.all([
        fetchSetting('bulk_tiers', true).catch(err => {
          setTiersError(err?.message || 'Unable to load volume discount tiers.');
          return null;
        }),
        fetchSetting('bulk_page', true).catch(() => null),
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
          content: pageCfg.content,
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
    if (!/^[1-9]\d{5}$/.test(cleanPin)) {
      setPostcodeLoading(false);
      return;
    }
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
      .catch(() => {
        if (!cancelled) toast.error('Could not find the PIN code. Select your location below.');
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

    if (!custom) {
      for (const group of groups) {
        if (!group.product) {
          document.getElementById((group.category ? 'bulk-product-' : 'bulk-category-')+group.key)?.focus();
          return toast.error('Choose a product for each entry or remove the unused entry.');
        }
        if (!group.items?.length) return toast.error('Please wait for product options to load.');
        const missing = group.items.findIndex(row => !Number(row.quantity));
        if (missing >= 0) {
          document.getElementById('bulk-pieces-'+group.key+'-'+missing)?.focus();
          return toast.error('Enter a quantity for each size and color.');
        }
      }
    }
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
    const customReqVal = custom ? formData.customizationRequirements.trim() : '';
    const notesVal = formData.notes.trim();

    setLoading(true);
    try {
      const res = await submitBulkEnquiry({
        reference: formData.reference,
        hospitalName: orgName,
        contactName,
        phone: phoneResult.formatted,
        email: emailVal,
        estimatedQty: custom ? formData.estimatedQuantity : pieces+' pcs',
        garmentType: custom ? formData.category : groups[0].category.name,
        catalogSelection: custom ? undefined : { groups: groups.map(group => ({
          categoryId: group.category.id,
          subCategoryId: group.product.subCategoryId ?? null,
          productId: group.product.id,
          items: group.items.map(quoteItem)
        })) },
        embroideryRequired: Boolean(customReqVal || rows.some(row => row.embroidery)),
        notes: [
          formData.designation && `Designation: ${formData.designation}`,
          `Delivery Address: ${fullAddress}`,
          formData.colorSizeMix && `Color/Size Mix: ${formData.colorSizeMix}`,
          customReqVal && `Embroidery Details: ${customReqVal}`,
          custom && formData.productName && 'Product: ' + formData.productName,
          notesVal && `Colors, Sizes & Notes: ${notesVal}`,
        ]
          .filter(Boolean)
          .join('\n'),
      });
      if (res.success) {
        const msg = 'Thank you, '+contactName+'. We received your request and will contact you with a quote.';
        document.getElementById('bulk-requisition-form')?.scrollIntoView({block:'start'});
        setSuccessMsg(msg);
        resetGroups();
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
      <section id="bulk-requisition-form" className="scroll-mt-28 bg-slate-50 py-6 sm:py-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <h1 className="text-3xl font-bold text-[#1a175a]">{copy('title', 'Bulk orders')}</h1>
          <p className="mt-2 mb-6 text-sm text-slate-600">{copy('description', 'Request a quote for your team. We will confirm pricing and delivery before you place an order.')}</p>
          <div className="grid gap-x-6 lg:grid-cols-[minmax(0,1fr)_310px] items-start">
            <aside className="empty:hidden lg:col-start-2 lg:row-start-1 lg:sticky lg:top-28 space-y-4">
              <div className="hidden lg:block rounded-2xl bg-[#1a175a] text-white p-5 space-y-4">
                <h2 className="font-semibold text-lg">{copy('summary', 'Your request')}</h2>
                <div className="max-h-60 overflow-y-auto">
                {groups.map(group => group.items?.map((row,i) => <div key={group.key+'-'+i} className="mb-3 flex items-center gap-3 text-sm">
                  <ProductPhoto src={row.variant?.image || group.details.image || group.product.image} alt="" className="h-14 w-11 shrink-0 rounded-md" />
                  <div className="min-w-0"><div className="truncate">{group.product.name}</div>
                    <div className="text-xs text-indigo-200">{Object.values(row.selection).join(' / ')}</div>
                    <div>{row.quantity || 0} pcs{row.embroidery ? ' with embroidery' : ''}</div>
                  </div>
                </div>))}
                </div>
                <dl className="space-y-3 text-sm">
                  {[[copy('summaryUniform', 'Uniform'),custom && formData.category],
                    [copy('product', 'Product name or SKU'), custom && formData.productName],
                    [copy('summaryQuantity', 'Quantity'),custom ? formData.estimatedQuantity : pieces ? pieces+' pcs' : ''],[copy('summaryDelivery', 'Delivery'), [formData.city,formData.state].filter(Boolean).join(', ')],[copy('summaryReference', 'Reference'),formData.reference?.name]].map(([key,value], index)=>
                    value && <div key={index}><dt className="text-indigo-200 text-xs mb-1">{key}</dt><dd className="break-words">{value}</dd></div>)}
                </dl>
              </div>
              {(tiers.length > 0 || tiersError || loadingTiers) && <details open className="mb-4 rounded-2xl bg-white border border-slate-200 px-5">
                <summary className="cursor-pointer py-4 font-semibold text-[#1a175a]">{copy('discounts', 'Volume discounts')}</summary>
                {loadingTiers ? <p className="pb-4 text-sm">Loading prices...</p> : tiersError ?
                  <button type="button" onClick={loadTiers} className="pb-4 text-sm underline">{copy('retry', 'Retry loading discounts')}</button> :
                  tiers.map((tier,i)=><div key={tier.id || i} className="flex justify-between gap-3 border-t py-3 text-sm">
                    <span>{tier.minQty}{tier.maxQty ? ' - '+tier.maxQty : '+'} pieces</span>
                    <strong className="text-emerald-700">{tier.discountPercent}% off</strong>
                  </div>)}
              </details>}
              {whatsappUrl && <a className="hidden lg:flex items-center gap-2 text-sm text-emerald-800 font-semibold p-2" href={whatsappUrl} target="_blank" rel="noreferrer"><MessageCircle size={18}/> {copy('whatsapp', 'Ask us on WhatsApp')}</a>}
            </aside>
            <div className="min-w-0 lg:col-start-1 lg:row-start-1 space-y-4">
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
                <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-4">
                  <h2 className="flex items-center gap-3 text-base font-bold text-[#1a175a]">
                    <span className="grid place-items-center size-7 rounded-full bg-indigo-50 text-sm">1</span>{copy('uniformHeading', 'Uniforms and quantity')}
                  </h2>
                  <div className="flex flex-wrap gap-4 text-sm font-medium">
                    {['Choose from catalog', 'Custom request'].map((text, i) => (
                      <label key={text} className="flex items-center gap-2">
                        <input type="radio" name="requestMode" checked={custom === Boolean(i)}
                          onChange={() => { if (rows.some(row=>row.quantity || row.embroidery) && !window.confirm('Switch to a custom request and clear these selections?')) return; setCustom(Boolean(i)); resetGroups(); setErrorMsg(''); }} />
                        {text}
                      </label>
                    ))}
                  </div>
                  {!custom && <div className="divide-y divide-slate-200">
                    {groups.map(group => <div key={group.key} className="py-3 first:pt-0">
                      <BulkCatalogPicker value={group} copy={copy} canAdd={canAdd}
                        onChange={next => setGroups(prev => prev.map(g => g.key === group.key ? {...next,key:g.key} : g))}/>
                      {groups.length > 1 && <button type="button" className="text-xs font-medium text-rose-700"
                        onClick={() => setGroups(prev => prev.filter(g => g.key !== group.key))}>Remove product</button>}
                    </div>)}
                    {rows.length > 0 && <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
                      {canAdd && groups.every(g => g.items) && <button type="button" className="rounded-lg border border-indigo-900 px-3 py-2 text-sm font-semibold text-indigo-950"
                        onClick={() => { const key = nextKey.current++; setGroups(prev => [...prev,{key}]); }}>+ Add product</button>}
                      <strong aria-live="polite" className="ml-auto text-sm text-indigo-950">Total {pieces.toLocaleString('en-IN')} pieces</strong>
                    </div>}
                  </div>}
                  {custom && <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="bulk-category" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        {copy('category', 'Uniform category')}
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
                        {copy('quantity', 'Estimated quantity')}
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
                      {copy('embroidery', 'Embroidery / Logo Details')} <span className="text-slate-400 font-normal">(optional)</span>
                    </label>
                    <input
                      id="bulk-customizationRequirements"
                      type="text"
                      maxLength={200}
                      value={formData.customizationRequirements}
                      onChange={(e) => handleFieldChange('customizationRequirements', e.target.value)}
                      onBlur={() => handleFieldBlur('customizationRequirements')}
                      aria-invalid={Boolean(fieldErrors.customizationRequirements)}
                      placeholder="e.g. Logo on left chest"
                      className={inputCls(fieldErrors.customizationRequirements)}
                    />
                    {fieldErrors.customizationRequirements && (
                      <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.customizationRequirements}</p>
                    )}
                  </div>

                  </>}
                  <div>
                    {custom && <label className="block text-xs font-semibold mb-4">{copy('product', 'Product name or SKU')} (optional)
                      <input placeholder="e.g. Classic scrub set" className={inputCls(false) + " mt-2"} maxLength={150} value={formData.productName || ''} onChange={e=>handleFieldChange('productName',e.target.value)}/>
                    </label>}
                    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-indigo-200 bg-slate-50 p-3">
                      <label className="relative flex min-w-0 flex-1 items-center gap-3 text-sm text-[#1a175a] rounded-lg focus-within:ring-2 focus-within:ring-indigo-400">
                        <Upload size={20} className="shrink-0"/>
                        <span className="min-w-0"><strong className="block truncate">{formData.reference?.name || (copy('attach', 'Attach a reference') + ' (optional)')}</strong>
                          <span className="text-xs text-slate-500">{copy('fileHint', 'Logo or design')} &middot; PDF, JPG or PNG up to 2 MB</span>
                        </span>
                        <input type="file" className="absolute inset-0 opacity-0 cursor-pointer w-full" accept=".pdf,.jpg,.jpeg,.png" onChange={e=>{
                          const file=e.target.files[0];
                          e.target.value='';
                          if (!file) return;
                          if (file.size > 2097152 || !/\.(pdf|jpe?g|png)$/i.test(file.name)) return toast.error('Choose a PDF, JPG or PNG up to 2 MB.');
                          setFormData(prev=>({...prev,reference:file}));
                        }}/>
                      </label>
                      {formData.reference && <button type="button" className="p-2 text-xs font-semibold text-rose-700" onClick={()=>setFormData(prev=>({...prev,reference:null}))}>{copy('remove', 'Remove')}</button>}
                    </div>
                    <label htmlFor="bulk-notes" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {copy('notes', 'Colors, Sizes & Additional Notes')} <span className="text-slate-400 font-normal">(optional)</span>
                    </label>
                    <textarea
                      id="bulk-notes"
                      rows={3}
                      maxLength={1000}
                      value={formData.notes}
                      onChange={(e) => handleFieldChange('notes', e.target.value)}
                      onBlur={() => handleFieldBlur('notes')}
                      aria-invalid={Boolean(fieldErrors.notes)}
                      placeholder={custom ? 'e.g. 50 Navy Blue (M: 20, L: 20, XL: 10)' : 'Add sizing instructions, individual names or special requests'}
                      className={textareaCls(fieldErrors.notes)}
                    />
                    {fieldErrors.notes && (
                      <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.notes}</p>
                    )}
                  </div>
                </section>

                <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-4">
                  <h2 className="flex items-center gap-3 text-base font-bold text-[#1a175a]">
                    <span className="grid place-items-center size-7 rounded-full bg-indigo-50 text-sm">2</span>{copy('contactHeading', 'Contact details')}
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="bulk-organizationName" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        {copy('organization', 'Organization / Hospital Name')} <span className="text-rose-500">*</span>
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
                        {copy('person', 'Contact Person & Title')} <span className="text-rose-500">*</span>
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
                        {copy('phone', 'Official Phone (India)')} <span className="text-rose-500">*</span>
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
                        {copy('email', 'Work email')} <span className="text-rose-500">*</span>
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

                </section>

                <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-4">
                  <h2 className="flex items-center gap-3 text-base font-bold text-[#1a175a]">
                    <span className="grid place-items-center size-7 rounded-full bg-indigo-50 text-sm">3</span>{copy('deliveryHeading', 'Delivery address')}
                  </h2>
                  <div>
                    <label htmlFor="bulk-addressLine" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {copy('address', 'Street address or hospital wing')} <span className="text-rose-500">*</span>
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
                      {copy('landmark', 'Area / Landmark')} <span className="text-slate-400 font-normal">(optional)</span>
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

                  {/* Enter the PIN first to populate the location fields. */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="bulk-pincode" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        {copy('pincode', 'Pincode')} <span className="text-rose-500">*</span>
                        {postcodeLoading && <span className="ml-2 text-[11px] font-normal text-slate-500">Finding location...</span>}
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
                        placeholder="Enter 6 digits to find your city"
                        className={inputCls(fieldErrors.pincode)}
                      />
                      {fieldErrors.pincode && (
                        <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.pincode}</p>
                      )}
                    </div>
                    <div>
                      <label htmlFor="bulk-state" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        {copy('state', 'State')} <span className="text-rose-500">*</span>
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

                  </div>

                  {/* District and city */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="bulk-district" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        {copy('district', 'District')} <span className="text-rose-500">*</span>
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
                    <div>
                      <label htmlFor="bulk-city" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        {copy('city', 'City')} <span className="text-rose-500">*</span>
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

                  </div>

                </section>

                <div className="pt-2 flex flex-col sm:flex-row gap-3 items-center">
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-12 px-6 rounded-xl bg-[#1A175A] hover:bg-[#141247] text-white font-bold text-sm shadow-lg shadow-[#1A175A]/15 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-70"
                  >
                    <span>{loading ? copy('sending', 'Sending...') : copy('submit', 'Request a quote')}</span>
                    <Send className="w-4 h-4 text-teal-300" />
                  </button>
                </div>
              </form>
              {whatsappUrl && <a className="lg:hidden flex justify-center gap-2 py-2 text-sm text-emerald-800" href={whatsappUrl} target="_blank" rel="noreferrer"><MessageCircle size={17}/> {copy('whatsapp', 'Ask us on WhatsApp')}</a>}
            </div>
          </div>
        </div>
      </section>
    </Layout>
  );
};

export default BulkOrderPage;
