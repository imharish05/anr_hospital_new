import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, ImagePlus, Loader2, RefreshCw, Save, Scissors, Trash2, Upload, X } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';
import { getImageUrl } from '../utils/imageUrl';
import { validateImageFile } from '../utils/fileValidation';
import {
  BUILT_IN_ICONS,
  DEFAULT_EMBROIDERY_SETTINGS,
  calcEmbroideryPrice,
} from '../utils/embroideryCatalog';

const ICON_MAX_MB = 2;
const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

const toForm = (data) => {
  const d = { ...DEFAULT_EMBROIDERY_SETTINGS, ...(data || {}) };
  return {
    enabled: d.enabled !== false,
    namePrice: String(d.namePrice ?? ''),
    bundlePrice: String(d.bundlePrice ?? ''),
    bottomPrice: String(d.bottomPrice ?? ''),
    fullBundlePrice: String(d.fullBundlePrice ?? ''),
    logoPrice: String(d.logoPrice ?? ''),
    bundlePackageEnabled: d.bundlePackageEnabled !== false,
    bundlePackageTitle: String(d.bundlePackageTitle ?? ''),
    bundlePackageDescription: String(d.bundlePackageDescription ?? ''),
    topPackageEnabled: d.topPackageEnabled !== false,
    topPackageTitle: String(d.topPackageTitle ?? ''),
    topPackageDescription: String(d.topPackageDescription ?? ''),
    bottomPackageEnabled: d.bottomPackageEnabled !== false,
    bottomPackageTitle: String(d.bottomPackageTitle ?? ''),
    bottomPackageBadge: String(d.bottomPackageBadge ?? ''),
    bottomPackageDescription: String(d.bottomPackageDescription ?? ''),
    maxNameLength: String(d.maxNameLength ?? ''),
    maxDeptLength: String(d.maxDeptLength ?? ''),
    allowLogoUpload: d.allowLogoUpload !== false,
    enablePresetIcons: d.enablePresetIcons !== false,
  };
};

const wholeNumber = (value) => (/^\d+$/.test(String(value).trim()) ? Number(value) : NaN);

/* Field-level checks; the server repeats them */
const validate = (form) => {
  const errors = {};
  const price = (key) => {
    const n = wholeNumber(form[key]);
    if (!Number.isFinite(n) || n < 1) errors[key] = 'Enter a whole number of rupees, 1 or more';
    else if (n > 100000) errors[key] = 'That is too high';
    return n;
  };
  const name = price('namePrice');
  const bundle = price('bundlePrice');
  price('bottomPrice');
  price('fullBundlePrice');
  if (!errors.bundlePrice && !errors.namePrice && bundle < name) {
    errors.bundlePrice = 'Cannot be lower than the name-only price';
  }
  const length = (key) => {
    const n = wholeNumber(form[key]);
    if (!Number.isFinite(n) || n < 5 || n > 60) errors[key] = 'Between 5 and 60 characters';
  };
  length('maxNameLength');
  length('maxDeptLength');
  return errors;
};

const toPayload = (form) => {
  const name = Number(form.namePrice);
  const bundle = Number(form.bundlePrice);
  return {
    enabled: Boolean(form.enabled),
    namePrice: name,
    bundlePrice: bundle,
    bottomPrice: Number(form.bottomPrice),
    fullBundlePrice: Number(form.fullBundlePrice),
    // Kept for older screens: the add-on is the gap between the two chest prices
    logoPrice: Math.max(1, bundle - name || wholeNumber(form.logoPrice) || 1),
    bundlePackageEnabled: Boolean(form.bundlePackageEnabled),
    bundlePackageTitle: String(form.bundlePackageTitle || '').trim() || 'Embroidery Bundle',
    bundlePackageDescription: String(form.bundlePackageDescription || '').trim(),
    topPackageEnabled: Boolean(form.topPackageEnabled),
    topPackageTitle: String(form.topPackageTitle || '').trim() || 'Top Embroidery',
    topPackageDescription: String(form.topPackageDescription || '').trim() || 'Your name and icon/logo, stitched on your scrub top.',
    bottomPackageEnabled: Boolean(form.bottomPackageEnabled),
    bottomPackageTitle: String(form.bottomPackageTitle || '').trim() || 'Bottom Embroidery',
    bottomPackageBadge: String(form.bottomPackageBadge || '').trim(),
    bottomPackageDescription: String(form.bottomPackageDescription || '').trim() || 'Your name on your scrub bottom',
    maxNameLength: Number(form.maxNameLength),
    maxDeptLength: Number(form.maxDeptLength),
    allowLogoUpload: Boolean(form.allowLogoUpload),
    enablePresetIcons: Boolean(form.enablePresetIcons),
  };
};

const MoneyField = ({ id, label, help, value, onChange, error }) => (
  <div>
    <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-neutral-800">
      {label}
    </label>
    <div
      className={`flex items-center overflow-hidden rounded-lg border bg-white transition-colors focus-within:border-[#1a175a] ${
        error ? 'border-red-400' : 'border-neutral-300'
      }`}
    >
      <span className="select-none border-r border-neutral-200 bg-neutral-50 px-3 py-2.5 text-sm font-semibold text-neutral-500">₹</span>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, ''))}
        aria-invalid={Boolean(error)}
        className="w-full bg-transparent px-3 py-2.5 text-sm text-neutral-900 tabular-nums focus:outline-none"
      />
    </div>
    {error ? <p className="mt-1 text-xs font-medium text-red-600">{error}</p> : help && <p className="mt-1 text-xs text-neutral-500">{help}</p>}
  </div>
);

const NumberField = ({ id, label, help, value, onChange, error, suffix }) => (
  <div>
    <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-neutral-800">
      {label}
    </label>
    <div
      className={`flex items-center overflow-hidden rounded-lg border bg-white transition-colors focus-within:border-[#1a175a] ${
        error ? 'border-red-400' : 'border-neutral-300'
      }`}
    >
      <input
        id={id}
        type="text"
        inputMode="numeric"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, ''))}
        aria-invalid={Boolean(error)}
        className="w-full bg-transparent px-3 py-2.5 text-sm text-neutral-900 tabular-nums focus:outline-none"
      />
      {suffix && <span className="select-none border-l border-neutral-200 bg-neutral-50 px-3 py-2.5 text-xs text-neutral-500">{suffix}</span>}
    </div>
    {error ? <p className="mt-1 text-xs font-medium text-red-600">{error}</p> : help && <p className="mt-1 text-xs text-neutral-500">{help}</p>}
  </div>
);

const Toggle = ({ checked, onChange, label, help, disabled = false }) => (
  <label className={`flex items-start gap-3 rounded-xl border border-neutral-200 bg-white p-3.5 ${disabled ? 'opacity-60' : 'cursor-pointer hover:border-neutral-300'}`}>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1a175a] focus-visible:ring-offset-2 ${
        checked ? 'bg-[#1a175a]' : 'bg-neutral-300'
      }`}
    >
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`} />
    </button>
    <span>
      <span className="block text-sm font-semibold text-neutral-900">{label}</span>
      {help && <span className="block text-xs text-neutral-500">{help}</span>}
    </span>
  </label>
);

/* An icon on a dark and a light tile, so white artwork never disappears */
const IconTiles = ({ src, svg, name, size = 'h-20 w-20', img = 'h-14 w-14' }) => (
  <span className="flex overflow-hidden rounded-lg border border-neutral-200">
    {['#1a175a', '#ffffff'].map((bg) => (
      <span key={bg} className={`flex ${size} items-center justify-center`} style={{ backgroundColor: bg }}>
        {src ? (
          <img src={src} alt={name} className={`${img} object-contain`} />
        ) : (
          <svg
            viewBox="0 0 48 48"
            className={img}
            role="img"
            aria-label={name}
            style={{ color: bg === '#ffffff' ? '#1a175a' : '#ffffff' }}
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        )}
      </span>
    ))}
  </span>
);

const EmbroiderySettingsPanel = () => {
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(() => toForm(null));
  const [savedForm, setSavedForm] = useState(() => toForm(null));
  const [saving, setSaving] = useState(false);
  const [touched, setTouched] = useState(false);

  const [icons, setIcons] = useState([]);
  const [draftFile, setDraftFile] = useState(null);
  const [draftPreview, setDraftPreview] = useState('');
  const [draftName, setDraftName] = useState('');
  const [draftError, setDraftError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [busyIcon, setBusyIcon] = useState('');
  const [showBuiltIn, setShowBuiltIn] = useState(true);
  const fileRef = useRef(null);
  const draftNameRef = useRef(null);

  useEffect(() => {
    let alive = true;
    Promise.all([
      api.get('/settings/embroidery').catch(() => null),
      api.get('/settings/embroidery_icons').catch(() => null),
    ]).then(([settingsRes, iconsRes]) => {
      if (!alive) return;
      const next = toForm(settingsRes?.data?.data);
      setForm(next);
      setSavedForm(next);
      setIcons(Array.isArray(iconsRes?.data?.data?.icons) ? iconsRes.data.data.icons : []);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Release the temporary preview address of a picked file
  useEffect(() => () => draftPreview && URL.revokeObjectURL(draftPreview), [draftPreview]);

  const errors = useMemo(() => validate(form), [form]);
  const hasErrors = Object.keys(errors).length > 0;
  const dirty = JSON.stringify(form) !== JSON.stringify(savedForm);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const shown = (key) => (touched || form[key] !== savedForm[key] ? errors[key] : '');

  const examples = useMemo(() => {
    if (hasErrors) return [];
    const settings = toPayload(form);
    const price = (emb) => calcEmbroideryPrice(emb, settings);
    return [
      ['Name on the chest', price({ scope: 'top', line1: 'x' })],
      ['Name + icon or logo on the chest', price({ scope: 'top', line1: 'x', enableIcon: true, selectedIconId: 'heart' })],
      ['Text on the pant only', price({ scope: 'bottom', enableBottom: true, bottomText: 'x' })],
      ['Name on the chest + text on the pant', price({ scope: 'top', line1: 'x', enableBottom: true, bottomText: 'x' })],
      ['Name + icon on the chest + text on the pant', price({ scope: 'top', line1: 'x', enableIcon: true, selectedIconId: 'heart', enableBottom: true, bottomText: 'x' })],
    ];
  }, [form, hasErrors]);

  const handleSave = async (e) => {
    e.preventDefault();
    setTouched(true);
    if (hasErrors) {
      toast.error('Fix the highlighted fields first');
      return;
    }
    setSaving(true);
    try {
      const res = await api.put('/settings/embroidery', toPayload(form));
      const next = toForm(res?.data?.data || toPayload(form));
      setForm(next);
      setSavedForm(next);
      setTouched(false);
      toast.success('Embroidery settings saved');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save the embroidery settings');
    } finally {
      setSaving(false);
    }
  };

  const clearDraft = () => {
    setDraftFile(null);
    setDraftPreview('');
    setDraftName('');
    setDraftError('');
  };

  const pickFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const check = validateImageFile(file, { maxSizeMB: ICON_MAX_MB });
    if (!check.isValid) {
      setDraftError(check.error);
      return;
    }
    setDraftError('');
    setDraftFile(file);
    setDraftPreview(URL.createObjectURL(file));
    // Leave name empty so the admin enters a clean, customer-friendly name on upload
    setDraftName('');
    setTimeout(() => draftNameRef.current?.focus(), 40);
  };

  const addIcon = async () => {
    const name = draftName.trim();
    if (!draftFile) {
      setDraftError('Choose an image first');
      return;
    }
    if (!name) {
      setDraftError('Give the icon a name customers will recognise');
      return;
    }
    setUploading(true);
    setDraftError('');
    try {
      const body = new FormData();
      body.append('icon', draftFile);
      body.append('name', name);
      const res = await api.post('/settings/embroidery-icons', body);
      setIcons(res.data.icons || []);
      clearDraft();
      toast.success(`"${name}" added. Customers can pick it now.`);
    } catch (err) {
      setDraftError(err.response?.data?.message || 'The icon could not be uploaded');
    } finally {
      setUploading(false);
    }
  };

  const patchIcon = async (icon, changes, message) => {
    setBusyIcon(icon.id);
    try {
      const res = await api.patch(`/settings/embroidery-icons/${icon.id}`, changes);
      setIcons(res.data.icons || []);
      if (message) toast.success(message);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update the icon');
    } finally {
      setBusyIcon('');
    }
  };

  const [iconPendingDelete, setIconPendingDelete] = useState(null);

  const confirmDeleteIcon = async () => {
    const icon = iconPendingDelete;
    if (!icon) return;
    setBusyIcon(icon.id);
    try {
      const res = await api.delete(`/settings/embroidery-icons/${icon.id}`);
      setIcons(res.data.icons || []);
      toast.success(`"${icon.name}" deleted`);
      setIconPendingDelete(null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not delete the icon');
    } finally {
      setBusyIcon('');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-10 text-sm text-neutral-500">
        <Loader2 size={16} className="animate-spin" /> Loading embroidery settings…
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* ---------------- Prices and rules ---------------- */}
      <form onSubmit={handleSave} className="space-y-6" noValidate>
        <div className="flex items-start gap-2.5 border-b border-neutral-100 pb-3">
          <Scissors className="mt-0.5 text-[#1a175a]" size={20} aria-hidden="true" />
          <div>
            <h2 className="font-playfair text-lg font-semibold text-neutral-900 sm:text-xl"></h2>
            <p className="text-sm text-neutral-500">
              What customers can stitch on a garment and what it costs. Changes apply to the store as soon as you save.
            </p>
          </div>
        </div>

        <Toggle
          checked={form.enabled}
          onChange={set('enabled')}
          label="Offer embroidery on the store"
          help="When off, the embroidery option disappears from every product page. Individual products can also be switched off from the product form."
        />

        <fieldset className="space-y-4">
          <legend className="text-sm font-bold uppercase tracking-wider text-neutral-500">Prices per garment</legend>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MoneyField id="emb-name-price" label="Name on the chest" help="One or two lines of text." value={form.namePrice} onChange={set('namePrice')} error={shown('namePrice')} />
            <MoneyField id="emb-bundle-price" label="Top (Name + icon/logo)" help="Total for chest text + icon or logo." value={form.bundlePrice} onChange={set('bundlePrice')} error={shown('bundlePrice')} />
            <MoneyField id="emb-bottom-price" label="Bottom (Pant text)" help="Name or initials on pant." value={form.bottomPrice} onChange={set('bottomPrice')} error={shown('bottomPrice')} />
            <MoneyField id="emb-full-bundle-price" label="Embroidery Bundle" help="Discounted price for Top + Icon + Bottom." value={form.fullBundlePrice} onChange={set('fullBundlePrice')} error={shown('fullBundlePrice')} />
          </div>

          {examples.length > 0 && (
            <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">What a customer pays with these prices</p>
              <table className="mt-2 w-full text-sm">
                <tbody className="divide-y divide-neutral-200">
                  {examples.map(([label, amount]) => (
                    <tr key={label}>
                      <td className="py-1.5 pr-3 text-neutral-700">{label}</td>
                      <td className="py-1.5 text-right font-semibold tabular-nums text-[#1a175a]">{inr(amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="text-sm font-bold uppercase tracking-wider text-neutral-500">Package cards (Add Your Identity)</legend>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-4 space-y-3">
              <Toggle checked={form.bundlePackageEnabled} onChange={set('bundlePackageEnabled')} label="Show Embroidery Bundle" help="Top + Icon + Bottom bundle card." />
              <div>
                <label className="mb-1 block text-xs font-semibold text-neutral-700">Bundle Title</label>
                <input type="text" value={form.bundlePackageTitle} onChange={(e) => set('bundlePackageTitle')(e.target.value)} className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs focus:border-[#1a175a] focus:outline-none" placeholder="Embroidery Bundle" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-neutral-700">Bundle Description (optional)</label>
                <input type="text" value={form.bundlePackageDescription} onChange={(e) => set('bundlePackageDescription')(e.target.value)} className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs focus:border-[#1a175a] focus:outline-none" placeholder="Auto: Name + Icon + Name on bottoms" />
              </div>
            </div>

            <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-4 space-y-3">
              <Toggle checked={form.topPackageEnabled} onChange={set('topPackageEnabled')} label="Show Top Embroidery" help="Top-only card." />
              <div>
                <label className="mb-1 block text-xs font-semibold text-neutral-700">Top Card Title</label>
                <input type="text" value={form.topPackageTitle} onChange={(e) => set('topPackageTitle')(e.target.value)} className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs focus:border-[#1a175a] focus:outline-none" placeholder="Top Embroidery" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-neutral-700">Top Card Description</label>
                <input type="text" value={form.topPackageDescription} onChange={(e) => set('topPackageDescription')(e.target.value)} className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs focus:border-[#1a175a] focus:outline-none" placeholder="Your name and icon/logo, stitched on your scrub top." />
              </div>
            </div>

            <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-4 space-y-3">
              <Toggle checked={form.bottomPackageEnabled} onChange={set('bottomPackageEnabled')} label="Show Bottom Embroidery" help="Bottom-only card." />
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-neutral-700">Bottom Card Title</label>
                  <input type="text" value={form.bottomPackageTitle} onChange={(e) => set('bottomPackageTitle')(e.target.value)} className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs focus:border-[#1a175a] focus:outline-none" placeholder="Bottom Embroidery" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-neutral-700">Badge</label>
                  <input type="text" value={form.bottomPackageBadge} onChange={(e) => set('bottomPackageBadge')(e.target.value)} className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs focus:border-[#1a175a] focus:outline-none" placeholder="New" />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-neutral-700">Bottom Card Description</label>
                <input type="text" value={form.bottomPackageDescription} onChange={(e) => set('bottomPackageDescription')(e.target.value)} className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs focus:border-[#1a175a] focus:outline-none" placeholder="Your name on your scrub bottom" />
              </div>
            </div>
          </div>
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="text-sm font-bold uppercase tracking-wider text-neutral-500">Text limits</legend>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <NumberField id="emb-max-name" label="Line 1 (name)" help="Longest name a customer can type." suffix="characters" value={form.maxNameLength} onChange={set('maxNameLength')} error={shown('maxNameLength')} />
            <NumberField id="emb-max-dept" label="Line 2 (department)" help="Longest second line a customer can type." suffix="characters" value={form.maxDeptLength} onChange={set('maxDeptLength')} error={shown('maxDeptLength')} />
          </div>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="text-sm font-bold uppercase tracking-wider text-neutral-500">Icons and logos</legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Toggle checked={form.enablePresetIcons} onChange={set('enablePresetIcons')} label="Let customers choose an icon" help="The built-in icons plus the ones you add below." />
            <Toggle checked={form.allowLogoUpload} onChange={set('allowLogoUpload')} label="Let customers upload a logo" help="PNG, JPG or WEBP. You can download it from the order." />
          </div>
        </fieldset>

        <div className="bg-white rounded-2xl border border-brand-light p-4 shadow-sm flex flex-wrap items-center justify-between gap-3 sticky bottom-4 z-10">
          <div className="text-xs text-brand-grey flex items-center gap-2">
            <span className={`h-1.5 w-1.5 rounded-full ${dirty ? 'bg-orange-500' : 'bg-emerald-500'}`} />
            {dirty ? (
              <>
                <span className="font-medium text-orange-700">You have unsaved changes</span>
                <button type="button" onClick={() => { setForm(savedForm); setTouched(false); }} className="font-semibold text-neutral-600 underline-offset-2 hover:underline">
                  Discard
                </button>
              </>
            ) : (
              <span>All changes reflect immediately on the website upon saving.</span>
            )}
          </div>
          <button type="submit" disabled={saving || !dirty} className="btn-primary flex items-center gap-2 px-6 py-2.5 font-semibold text-sm shadow-md disabled:cursor-not-allowed disabled:opacity-50">
            {saving ? <RefreshCw size={15} className="animate-spin" /> : <Save size={15} />}
            {saving ? 'Saving…' : 'Save Embroidery Settings'}
          </button>
        </div>
      </form>

      {/* ---------------- Icon library ---------------- */}
      <section className="space-y-4 border-t border-neutral-200 pt-6" aria-labelledby="emb-icons-title">
        <div>
          <h3 id="emb-icons-title" className="font-playfair text-lg font-semibold text-neutral-900">
            Embroidery icons
          </h3>
          <p className="text-sm text-neutral-500">
            Add your own icons, for example a department crest. Each icon is shown on a dark and a light garment so you can check it is visible on both.
          </p>
        </div>

        {/* Add an icon */}
        <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4">
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={pickFile} className="sr-only" aria-label="Icon image" />
          {draftFile ? (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
              <div className="shrink-0">
                <IconTiles src={draftPreview} name="New icon preview" size="h-24 w-24" img="h-16 w-16" />
                <p className="mt-1 text-center text-[11px] text-neutral-500">Preview</p>
              </div>
              <div className="min-w-0 flex-1 space-y-3">
                <div>
                  <label htmlFor="emb-icon-name" className="mb-1.5 block text-sm font-semibold text-neutral-800">
                    Icon name <span className="text-red-500">*</span>
                  </label>
                  <input
                    ref={draftNameRef}
                    id="emb-icon-name"
                    type="text"
                    required
                    value={draftName}
                    maxLength={40}
                    onChange={(e) => { setDraftName(e.target.value); if (draftError) setDraftError(''); }}
                    placeholder="e.g. Cardiology crest"
                    className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-sm text-neutral-900 focus:border-[#1a175a] focus:outline-none"
                  />
                  <p className="mt-1 text-xs text-neutral-500">Customers see this name under the icon.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={addIcon} disabled={uploading} className="btn-primary flex items-center gap-2 px-4 py-2.5 text-sm disabled:opacity-60">
                    {uploading ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
                    {uploading ? 'Adding…' : 'Add icon'}
                  </button>
                  <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className="rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-semibold text-neutral-700 hover:border-neutral-400">
                    Choose another image
                  </button>
                  <button type="button" onClick={clearDraft} disabled={uploading} className="flex items-center gap-1 px-2 py-2.5 text-sm font-semibold text-neutral-500 hover:text-neutral-800">
                    <X size={14} /> Cancel
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex w-full flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-neutral-300 bg-white p-6 text-center transition-colors hover:border-[#1a175a]"
            >
              <ImagePlus size={24} className="text-[#1a175a]" aria-hidden="true" />
              <span className="text-sm font-semibold text-neutral-900">Upload an icon</span>
              <span className="text-xs text-neutral-500">PNG with a transparent background works best. JPG and WEBP also accepted, up to {ICON_MAX_MB} MB.</span>
            </button>
          )}
          {draftError && (
            <p className="mt-2 text-sm font-medium text-red-600" role="alert">
              {draftError}
            </p>
          )}
        </div>

        {/* Your icons */}
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-neutral-500">Your icons ({icons.length})</p>
          {icons.length === 0 ? (
            <p className="rounded-xl border border-dashed border-neutral-300 p-5 text-center text-sm text-neutral-500">
              No icons added yet. Upload one above and it appears here straight away.
            </p>
          ) : (
            <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-6" data-embroidery-icon-grid>
              {icons.map((icon) => (
                <li
                  key={icon.id}
                  className={`group relative flex flex-col items-center gap-1.5 rounded-xl border bg-white p-2.5 text-center transition-all ${
                    icon.enabled ? 'border-neutral-200 hover:border-[#1a175a]/40' : 'border-neutral-200 opacity-60'
                  }`}
                >
                  <button
                    type="button"
                    disabled={busyIcon === icon.id}
                    onClick={() => setIconPendingDelete(icon)}
                    title="Delete icon"
                    aria-label={`Delete ${icon.name}`}
                    className="absolute top-1.5 right-1.5 z-10 flex h-5 w-5 items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-500 shadow-2xs transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 cursor-pointer"
                  >
                    <X size={11} />
                  </button>
                  <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-lg bg-slate-50 p-1.5">
                    <img
                      src={getImageUrl(icon.url)}
                      alt={icon.name}
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <input
                    type="text"
                    defaultValue={icon.name}
                    maxLength={40}
                    aria-label={`Name of icon ${icon.name}`}
                    title="Click to rename"
                    onBlur={(e) => {
                      const next = e.target.value.trim();
                      if (!next) e.target.value = icon.name;
                      else if (next !== icon.name) patchIcon(icon, { name: next }, 'Icon renamed');
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                    className="w-full truncate rounded bg-transparent px-1 py-0.5 text-center text-[11px] font-semibold text-neutral-800 outline-none hover:bg-slate-50 focus:bg-slate-50 focus:ring-1 focus:ring-[#1a175a]"
                  />
                  <button
                    type="button"
                    disabled={busyIcon === icon.id}
                    onClick={() => patchIcon(icon, { enabled: !icon.enabled }, icon.enabled ? 'Icon hidden from customers' : 'Icon shown to customers')}
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                      icon.enabled
                        ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        : 'bg-neutral-100 text-neutral-500 hover:bg-neutral-200'
                    }`}
                  >
                    {icon.enabled ? 'Shown' : 'Hidden'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Built-in icons */}
        <div>
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
              Built-in icons ({BUILT_IN_ICONS.length})
            </p>
            <button type="button" onClick={() => setShowBuiltIn((v) => !v)} aria-expanded={showBuiltIn} className="text-xs font-semibold text-[#1a175a] underline-offset-2 hover:underline cursor-pointer">
              {showBuiltIn ? 'Hide' : 'Show'}
            </button>
          </div>
          {showBuiltIn && (
            <ul className="mt-2.5 grid grid-cols-3 gap-2.5 sm:grid-cols-6">
              {BUILT_IN_ICONS.map((icon) => (
                <li key={icon.id} className="flex flex-col items-center gap-1.5 rounded-xl border border-neutral-200 bg-white p-2.5 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-slate-50 p-2 text-[#1a175a]">
                    <svg
                      viewBox="0 0 48 48"
                      aria-hidden="true"
                      className="h-8 w-8"
                      dangerouslySetInnerHTML={{ __html: icon.svg }}
                    />
                  </div>
                  <span className="w-full truncate text-[11px] font-semibold text-neutral-800">{icon.name}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* DELETE ICON CONFIRMATION MODAL */}
      <AnimatePresence>
        {iconPendingDelete && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6 text-center border border-neutral-100"
            >
              <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto mb-3">
                <Trash2 size={24} />
              </div>
              <h3 className="font-playfair text-lg sm:text-xl font-semibold text-neutral-900">Delete Icon?</h3>
              <p className="text-xs text-neutral-500 mt-2">
                Delete the icon <strong>"{iconPendingDelete.name}"</strong>? Customers will no longer be able to pick it. Orders already placed keep it.
              </p>

              <div className="mt-6 flex items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={busyIcon === iconPendingDelete.id}
                  onClick={() => setIconPendingDelete(null)}
                  className="px-4 py-2 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 rounded-xl disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busyIcon === iconPendingDelete.id}
                  onClick={confirmDeleteIcon}
                  className="px-5 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow disabled:opacity-50"
                >
                  {busyIcon === iconPendingDelete.id ? 'Deleting...' : 'Confirm Delete'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default EmbroiderySettingsPanel;
