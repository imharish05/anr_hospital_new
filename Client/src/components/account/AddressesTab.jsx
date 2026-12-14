import React, { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { MapPin, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { Alert, Field, PrimaryButton, inputClass } from './AuthParts';
import SearchableSelect from '../SearchableSelect';
import { confirmDeleteToast } from '../../utils/confirmToast';
import { INDIAN_STATES, fetchShiprocketPostcodeDetails } from '../../services/api';
import { getDistrictsForState } from '../../utils/indiaLocations';
import {
  phoneError,
  toNationalPhone,
  fetchAddressesApi,
  createAddressApi,
  updateAddressApi,
  setDefaultAddressApi,
  deleteAddressApi,
} from '../../services/authApi';

const LABELS = ['Hospital', 'Clinic', 'Home', 'Other'];

const emptyForm = (user) => ({
  label: 'Hospital',
  name: user?.name || '',
  phone: toNationalPhone(user?.phone),
  address: '',
  addressLine2: '',
  landmark: '',
  city: '',
  district: '',
  state: '',
  pincode: '',
  isDefault: false,
});

const secondaryBtn =
  'inline-flex min-h-11 items-center justify-center gap-1.5 px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:border-[#1A175A] hover:text-[#1A175A] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A]';

/* "Hospital Delivery Addresses": the customer's saved addresses, with add / edit / delete */
const AddressesTab = ({ user }) => {
  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [feedback, setFeedback] = useState({ tone: '', text: '' });

  const [editingId, setEditingId] = useState(null); // null = closed, 'new' = adding, id = editing
  const [form, setForm] = useState(() => emptyForm(user));
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [postcodeLoading, setPostcodeLoading] = useState(false);
  const [districtOptions, setDistrictOptions] = useState([]);
  const [cityOptions, setCityOptions] = useState([]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      setAddresses(await fetchAddressesApi());
    } catch (err) {
      setLoadError(err?.message || 'Could not load your saved addresses.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openNew = () => {
    setForm(emptyForm(user));
    setDistrictOptions([]);
    setCityOptions([]);
    setFieldErrors({});
    setFeedback({ tone: '', text: '' });
    setEditingId('new');
  };

  const openEdit = (addr) => {
    setForm({
      label: addr.label || 'Hospital',
      name: addr.name || '',
      phone: toNationalPhone(addr.phone),
      address: addr.address || '',
      addressLine2: addr.addressLine2 || '',
      landmark: addr.landmark || '',
      city: addr.city || '',
      district: addr.district || '',
      state: addr.state || '',
      pincode: addr.pincode || '',
      isDefault: Boolean(addr.isDefault),
    });
    setDistrictOptions(addr.district ? [addr.district] : addr.city ? [addr.city] : []);
    setCityOptions(addr.city ? [addr.city] : []);
    setFieldErrors({});
    setFeedback({ tone: '', text: '' });
    setEditingId(addr.id);
  };

  useEffect(() => {
    if (editingId === null) return undefined;
    const cleanPin = String(form.pincode || '').replace(/\D/g, '');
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
        setForm((prev) => ({
          ...prev,
          state: res.state || prev.state,
          district: res.district || nextDistricts[0] || prev.district,
          city: res.city || nextCities[0] || prev.city,
        }));
        setFieldErrors((prev) => ({ ...prev, state: '', district: '', city: '' }));
      })
      .finally(() => {
        if (!cancelled) setPostcodeLoading(false);
      });
    return () => { cancelled = true; };
  }, [form.pincode, editingId]);

  const closeForm = () => {
    setEditingId(null);
    setFieldErrors({});
  };

  const validateAddressField = (key, value) => {
    const trimmed = String(value || '').trim();
    if (key === 'name') {
      if (!trimmed) return 'Recipient name is required';
      if (trimmed.length < 2) return 'Enter at least 2 characters for the recipient name';
    }
    if (key === 'phone') {
      if (!trimmed) return 'Mobile number is required';
      return phoneError(trimmed) || '';
    }
    if (key === 'address') {
      if (!trimmed) return 'Building, street and floor is required';
      if (trimmed.length < 5) return 'Enter the building, street and floor (min 5 characters)';
    }
    if (key === 'city') {
      if (!trimmed) return 'City is required';
      if (trimmed.length < 2) return 'Enter a valid city name';
    }
    if (key === 'state') {
      if (!trimmed) return 'State is required';
      if (trimmed.length < 2) return 'Enter a valid state name';
    }
    if (key === 'pincode') {
      if (!trimmed) return 'PIN code is required';
      if (!/^[1-9][0-9]{5}$/.test(trimmed)) return 'Enter a valid 6-digit PIN code';
    }
    return '';
  };

  const setField = (key) => (e) => {
    let value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    if (key === 'phone') value = value.replace(/\D/g, '').slice(0, 10);
    if (key === 'pincode') value = value.replace(/\D/g, '').slice(0, 6);
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) setFieldErrors((prev) => ({ ...prev, [key]: '' }));
  };

  const handleBlur = (key) => () => {
    const err = validateAddressField(key, form[key]);
    if (err) setFieldErrors((prev) => ({ ...prev, [key]: err }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errors = {};
    for (const key of ['name', 'phone', 'pincode', 'address', 'city', 'state']) {
      const err = validateAddressField(key, form[key]);
      if (err) errors[key] = err;
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      const first = ['name', 'phone', 'pincode', 'address', 'city', 'state'].find((k) => errors[k]);
      document.getElementById(`address-${first}`)?.focus();
      toast.error('Please fill in all required address fields.');
      return;
    }

    const payload = {
      label: form.label,
      name: form.name.trim(),
      phone: form.phone,
      address: form.address.trim(),
      addressLine2: form.addressLine2.trim(),
      landmark: form.landmark.trim(),
      city: form.city.trim(),
      state: form.state.trim(),
      pincode: form.pincode,
      country: 'India',
      isDefault: form.isDefault,
    };

    setSaving(true);
    setFeedback({ tone: '', text: '' });
    try {
      if (editingId === 'new') await createAddressApi(payload);
      else await updateAddressApi(editingId, payload);
      const wasNew = editingId === 'new';
      setEditingId(null);
      await load();
      setFeedback({ tone: 'success', text: wasNew ? 'Address saved.' : 'Address updated.' });
    } catch (err) {
      setFeedback({ tone: 'error', text: err?.message || 'Could not save this address. Please try again.' });
    } finally {
      setSaving(false);
    }
  };

  const makeDefault = async (id) => {
    setBusyId(id);
    setFeedback({ tone: '', text: '' });
    try {
      await setDefaultAddressApi(id);
      await load();
      setFeedback({ tone: 'success', text: 'Default delivery address changed.' });
    } catch (err) {
      setFeedback({ tone: 'error', text: err?.message || 'Could not change the default address.' });
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (id) => {
    setBusyId(id);
    setFeedback({ tone: '', text: '' });
    try {
      await deleteAddressApi(id);
      await load();
      toast.success('Address deleted.');
    } catch (err) {
      const msg = err?.message || 'Could not delete this address.';
      toast.error(msg);
      setFeedback({ tone: 'error', text: msg });
    } finally {
      setBusyId(null);
    }
  };

  const handleRequestDelete = (addr) => {
    setFeedback({ tone: '', text: '' });
    confirmDeleteToast({
      id: `delete-address-${addr.id}`,
      title: 'Delete this address?',
      description: `${addr.label || 'Address'} • ${addr.name}${addr.city ? ` (${addr.city})` : ''}`,
      confirmText: 'Delete',
      cancelText: 'Keep',
      onConfirm: () => remove(addr.id),
    });
  };

  const formOpen = editingId !== null;

  return (
    <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">Saved delivery addresses</h2>
          <p className="text-sm text-slate-600 mt-1">Hospitals, clinics or home addresses you order to.</p>
        </div>
        {!formOpen && !loading && !loadError && (
          <button type="button" onClick={openNew} className={`${secondaryBtn} shrink-0`}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add address
          </button>
        )}
      </div>

      {feedback.text && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

      {formOpen && (
        <form onSubmit={handleSubmit} noValidate className="mb-6 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-6">
          <h3 className="text-sm font-bold text-slate-900 mb-4">
            {editingId === 'new' ? 'New delivery address' : 'Edit delivery address'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="address-label" className="block text-sm font-semibold text-slate-800 mb-1.5">
                Address type
                <span className="ml-1 text-rose-500 font-bold" aria-hidden="true">*</span>
              </label>
              <select id="address-label" value={form.label} onChange={setField('label')} className={inputClass(false)}>
                {(LABELS.includes(form.label) ? LABELS : [form.label, ...LABELS]).map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <Field
              id="address-name"
              label="Recipient name"
              type="text"
              autoComplete="name"
              maxLength={120}
              required
              value={form.name}
              onChange={setField('name')}
              onBlur={handleBlur('name')}
              placeholder="Dr. Arjun Mehta"
              error={fieldErrors.name}
            />
            <Field
              id="address-phone"
              label="Mobile number"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              pattern="[0-9]*"
              maxLength={10}
              required
              prefix="+91"
              value={form.phone}
              onChange={setField('phone')}
              onBlur={handleBlur('phone')}
              placeholder="98765 43210"
              error={fieldErrors.phone}
            />
            <Field
              id="address-address"
              className="sm:col-span-2"
              label="Building, street and floor / department"
              type="text"
              autoComplete="address-line1"
              maxLength={255}
              required
              value={form.address}
              onChange={setField('address')}
              onBlur={handleBlur('address')}
              placeholder="e.g. 3rd Floor, Surgery Wing, No. 45 Outer Ring Road"
              error={fieldErrors.address}
            />
            <Field
              id="address-addressLine2"
              label="Area / locality"
              optional
              type="text"
              autoComplete="address-line2"
              maxLength={255}
              value={form.addressLine2}
              onChange={setField('addressLine2')}
              placeholder="e.g. Banashankari 2nd Stage"
            />
            <Field
              id="address-landmark"
              label="Landmark"
              optional
              type="text"
              maxLength={120}
              value={form.landmark}
              onChange={setField('landmark')}
              placeholder="e.g. Opposite the metro station"
            />
            <div>
              <label htmlFor="address-state" className="block text-sm font-semibold text-slate-800 mb-1.5">
                State
                <span className="ml-1 text-rose-500 font-bold" aria-hidden="true">*</span>
              </label>
              <SearchableSelect
                id="address-state"
                value={form.state}
                onChange={(val) => {
                  setDistrictOptions([]);
                  setCityOptions([]);
                  setForm((prev) => ({
                    ...prev,
                    state: val,
                    district: prev.state === val ? prev.district : '',
                    city: prev.state === val ? prev.city : '',
                  }));
                  setFieldErrors((prev) => ({ ...prev, state: '' }));
                }}
                options={[form.state, ...INDIAN_STATES]}
                placeholder="Select State"
                searchPlaceholder="Search state..."
                hasError={Boolean(fieldErrors.state)}
              />
              {fieldErrors.state && <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.state}</p>}
            </div>

            <div>
              <label htmlFor="address-district" className="block text-sm font-semibold text-slate-800 mb-1.5">
                District
                <span className="ml-1 text-rose-500 font-bold" aria-hidden="true">*</span>
              </label>
              <SearchableSelect
                id="address-district"
                value={form.district}
                onChange={(val) => setForm((prev) => ({ ...prev, district: val, city: prev.city || val }))}
                options={[form.district, ...districtOptions, ...getDistrictsForState(form.state), form.city]}
                placeholder={postcodeLoading ? 'Loading...' : 'Select District'}
                searchPlaceholder="Search district..."
                disabled={!form.state && districtOptions.length === 0 && !form.district}
                disabledText="Select State or enter Pincode"
              />
            </div>

            <div>
              <label htmlFor="address-city" className="block text-sm font-semibold text-slate-800 mb-1.5">
                City
                <span className="ml-1 text-rose-500 font-bold" aria-hidden="true">*</span>
              </label>
              <SearchableSelect
                id="address-city"
                value={form.city}
                onChange={(val) => {
                  setForm((prev) => ({ ...prev, city: val }));
                  setFieldErrors((prev) => ({ ...prev, city: '' }));
                }}
                options={[form.city, ...cityOptions, form.district, ...getDistrictsForState(form.state)]}
                placeholder={postcodeLoading ? 'Loading...' : 'Select City'}
                searchPlaceholder="Search city..."
                disabled={!form.state && cityOptions.length === 0 && !form.city}
                disabledText="Select State or enter Pincode"
                hasError={Boolean(fieldErrors.city)}
              />
              {fieldErrors.city && <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.city}</p>}
            </div>

            <Field
              id="address-pincode"
              label={postcodeLoading ? 'PIN code (Fetching via Shiprocket...)' : 'PIN code'}
              type="text"
              inputMode="numeric"
              autoComplete="postal-code"
              pattern="[0-9]*"
              maxLength={6}
              required
              value={form.pincode}
              onChange={setField('pincode')}
              onBlur={handleBlur('pincode')}
              placeholder="560085"
              error={fieldErrors.pincode}
            />
          </div>

          <label className="mt-4 flex min-h-11 items-center gap-3 text-sm text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={form.isDefault}
              onChange={setField('isDefault')}
              className="w-5 h-5 accent-[#1A175A] rounded shrink-0"
            />
            Use as my default delivery address
          </label>

          <div className="mt-5 flex flex-col-reverse sm:flex-row gap-3">
            <button type="button" onClick={closeForm} disabled={saving} className={secondaryBtn}>
              Cancel
            </button>
            <PrimaryButton type="submit" loading={saving} loadingText="Saving…" className="sm:!w-auto sm:px-8">
              {editingId === 'new' ? 'Save address' : 'Save changes'}
            </PrimaryButton>
          </div>
        </form>
      )}

      {loading ? (
        <div className="space-y-3" aria-busy="true">
          {[0, 1].map((i) => (
            <div key={i} className="h-28 rounded-2xl skeleton-bone" />
          ))}
        </div>
      ) : loadError ? (
        <div className="p-6 rounded-2xl bg-rose-50 border border-rose-200 text-center">
          <p className="text-sm font-semibold text-rose-700">{loadError}</p>
          <button type="button" onClick={load} className={`${secondaryBtn} mt-3`}>
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            Try again
          </button>
        </div>
      ) : addresses.length === 0 && !formOpen ? (
        <div className="p-6 rounded-2xl bg-slate-50 border border-dashed border-slate-300 text-center">
          <MapPin className="w-9 h-9 text-slate-300 mx-auto mb-3" aria-hidden="true" />
          <p className="text-sm font-semibold text-slate-800">No saved addresses yet</p>
          <p className="text-sm text-slate-600 mt-1">Save your hospital or clinic address once and reuse it on every order.</p>
          <button type="button" onClick={openNew} className={`${secondaryBtn} mt-4`}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add your first address
          </button>
        </div>
      ) : (
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {addresses.map((addr) => {
            const busy = busyId === addr.id;
            return (
              <li key={addr.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#1A175A]">{addr.label || 'Address'}</span>
                  {addr.isDefault && (
                    <span className="text-[11px] font-bold uppercase text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2.5 py-0.5">
                      Default
                    </span>
                  )}
                </div>
                <div className="mt-2 flex-1 text-sm text-slate-700 space-y-0.5 break-words">
                  <p className="font-bold text-slate-900">{addr.name}</p>
                  <p>{addr.address}</p>
                  {addr.addressLine2 && <p>{addr.addressLine2}</p>}
                  {addr.landmark && <p>Landmark: {addr.landmark}</p>}
                  <p>
                    {[addr.city, addr.state].filter(Boolean).join(', ')}
                    {addr.pincode ? ` - ${addr.pincode}` : ''}
                  </p>
                  <p className="pt-1 text-slate-600">Mobile: +91 {toNationalPhone(addr.phone)}</p>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" onClick={() => openEdit(addr)} disabled={busy} className={secondaryBtn} aria-label={`Edit address for ${addr.name}`}>
                    <Pencil className="w-4 h-4" aria-hidden="true" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRequestDelete(addr)}
                    disabled={busy}
                    className={`${secondaryBtn} hover:!border-rose-400 hover:!text-rose-600`}
                    aria-label={`Delete address for ${addr.name}`}
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    {busy ? 'Deleting…' : 'Delete'}
                  </button>
                  {!addr.isDefault && (
                    <button type="button" onClick={() => makeDefault(addr.id)} disabled={busy} className={secondaryBtn}>
                      {busy ? 'Saving…' : 'Make default'}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default AddressesTab;
