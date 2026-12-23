import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Upload, Trash2, Check, RotateCcw, Loader2, Shirt, AlertCircle } from 'lucide-react';
import { EmbroideryIcon } from './embroideryIcons';
import { EmbroideryLivePreview } from './EmbroideryLivePreview';
import {
  BUILT_IN_ICONS,
  FONT_OPTIONS,
  LOGO_MAX_MB,
  MAX_PANT_TEXT,
  THREAD_COLORS,
  calcEmbroideryPrice,
  findFont,
  findThread,
  normalizeEmbroiderySettings,
  parseEmbroidery,
} from './embroideryCatalog';
import {
  embroideryImageUrl,
  fetchLibraryIcons,
  resolveGarmentHex,
  uploadEmbroideryLogo,
  validateLogoFile,
} from '../../services/embroideryApi';

const isLightHex = (hex) => {
  const h = String(hex || '').replace('#', '');
  if (h.length !== 6) return false;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62;
};

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

const fieldCls =
  'w-full min-h-12 rounded-xl border bg-white px-3.5 pr-16 text-base text-slate-900 placeholder-slate-400 transition-colors focus:outline-none focus:ring-2 focus:ring-[#1A175A]/20';

/* Capitalizes the first letter and any letter right after a space, dot, or separator */
const capitalizeWordStarts = (str) =>
  String(str || '').replace(/(^|[^a-zA-Z0-9])([a-z])/g, (_, sep, ch) => `${sep}${ch.toUpperCase()}`);

/* A labelled text line with a live character counter */
const TextLine = ({ id, label, hint, value, onChange, max, placeholder, error, inputRef }) => (
  <div>
    <label htmlFor={id} className="mb-1.5 flex items-baseline justify-between gap-3 text-sm font-semibold text-slate-800">
      <span>{label}</span>
      {hint && <span className="text-xs font-normal text-slate-500">{hint}</span>}
    </label>
    <div className="relative">
      <input
        id={id}
        ref={inputRef}
        type="text"
        value={value}
        maxLength={max}
        placeholder={placeholder}
        autoComplete="off"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(e) => onChange(e.target.value)}
        className={`${fieldCls} ${error ? 'border-rose-400 focus:border-rose-500' : 'border-slate-300 hover:border-slate-400 focus:border-[#1A175A]'}`}
      />
      <span
        className={`pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs tabular-nums ${
          value.length >= max ? 'font-semibold text-rose-600' : 'text-slate-400'
        }`}
      >
        {value.length}/{max}
      </span>
    </div>
    {error && (
      <p id={`${id}-error`} className="mt-1.5 flex items-center gap-1.5 text-sm text-rose-600">
        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
        {error}
      </p>
    )}
  </div>
);

const Step = ({ number, title, aside, children }) => (
  <section className="border-b border-slate-200 py-5 first:pt-0 last:border-b-0">
    <div className="mb-3 flex items-center justify-between gap-3">
      <h3 className="flex items-center gap-2.5 text-base font-bold tracking-tight text-slate-900">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1A175A] text-xs font-bold text-white tabular-nums">
          {number}
        </span>
        {title}
      </h3>
      {aside && <span className="shrink-0 text-sm font-semibold text-[#1A175A]">{aside}</span>}
    </div>
    {children}
  </section>
);

const EmbroideryStudio = ({
  onClose,
  initialData,
  productColor,
  garmentHex,
  embroideryMockupImage,
  bottomMockupImage = '',
  productName,
  pricing,
  allowTop = true,
  allowPant = true,
  onConfirm,
}) => {
  const settings = useMemo(() => normalizeEmbroiderySettings(pricing), [pricing]);
  const initial = useMemo(() => parseEmbroidery(initialData) || {}, [initialData]);
  const isEditing = Boolean(initialData);

  const fabricHex = garmentHex || resolveGarmentHex(productColor);
  const garmentName = typeof productColor === 'string' && !productColor.startsWith('#') ? productColor : productColor?.name || '';

  const startedOnPantOnly = initial.scope === 'bottom';
  const startedWithPant = startedOnPantOnly || initial.scope === 'bundle' || Boolean(initial.enableBottom && initial.bottomText);
  const topOffered = Boolean(allowTop);
  // Pant embroidery is only offered when enabled for this variant/product (or kept if already configured and top is also disabled)
  const pantOffered = Boolean(allowPant) || (!topOffered && startedWithPant);
  const startLogoPath = initial.customLogoPath || initial.customLogoUrl || '';

  const [topOn, setTopOn] = useState(() => {
    if (!isEditing) return false;
    return topOffered ? (!startedOnPantOnly || !pantOffered) : false;
  });
  const [pantOn, setPantOn] = useState(() => {
    if (!isEditing) return false;
    return pantOffered ? (startedWithPant || !topOffered) : false;
  });
  const [selectedPkg, setSelectedPkg] = useState(() => {
    if (!isEditing) return '';
    if (initial.packageType === 'full_bundle' || initial.isFullBundle) return 'full_bundle';
    if (startedOnPantOnly && pantOffered) return 'bottom';
    if (startedWithPant && (initial.enableIcon || initial.selectedIconId) && topOffered && pantOffered) return 'full_bundle';
    return topOffered ? 'top' : 'bottom';
  });
  const [syncPantWithLine1, setSyncPantWithLine1] = useState(() => {
    const l1 = String(initial.line1 || initial.doctorName || '').trim();
    const bt = String(initial.bottomText || '').trim();
    return !bt || bt === l1;
  });
  const [line1, setLine1] = useState(String(initial.line1 || initial.doctorName || '').slice(0, settings.maxNameLength));
  const [line2, setLine2] = useState(String(initial.line2 || initial.designation || '').slice(0, settings.maxDeptLength));
  const [pantText, setPantText] = useState(String(initial.bottomText || '').slice(0, MAX_PANT_TEXT));
  const [fontId, setFontId] = useState(findFont(initial.fontId).id);
  const [threadId, setThreadId] = useState(
    findThread(initial.threadColorId)?.id || (isLightHex(fabricHex) ? 'navy' : 'white')
  );
  const [iconMode, setIconMode] = useState(
    startLogoPath ? 'logo' : initial.enableIcon && initial.selectedIconId && initial.selectedIconId !== 'custom_logo' ? 'icon' : 'none'
  );
  const [iconId, setIconId] = useState(
    initial.selectedIconId && initial.selectedIconId !== 'custom_logo' ? initial.selectedIconId : ''
  );
  const [logo, setLogo] = useState(
    startLogoPath ? { path: startLogoPath, url: embroideryImageUrl(startLogoPath), name: initial.customLogoName || 'Your logo' } : null
  );
  const [uploading, setUploading] = useState(false);
  const [libraryIcons, setLibraryIcons] = useState([]);
  const [view, setView] = useState(() => (!topOffered && pantOffered ? 'bottom' : startedOnPantOnly && pantOffered ? 'bottom' : 'top'));
  const [errors, setErrors] = useState({});

  const line1Ref = useRef(null);
  const pantRef = useRef(null);
  const closeRef = useRef(null);
  const fileRef = useRef(null);

  // Lock the page behind the sheet, close on Escape. Runs once per opening: the parent
  // usually passes a new onClose function on every render, so it is read through a ref.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') onCloseRef.current?.();
    };
    window.addEventListener('keydown', onKey);
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  // Icons the admin added to the library
  useEffect(() => {
    let alive = true;
    if (settings.enablePresetIcons) {
      fetchLibraryIcons().then((list) => alive && setLibraryIcons(list));
    }
    return () => {
      alive = false;
    };
  }, [settings.enablePresetIcons]);

  const allIcons = useMemo(
    () => [
      ...BUILT_IN_ICONS.map((icon) => ({ ...icon, kind: 'builtin' })),
      ...libraryIcons.map((icon) => ({ ...icon, kind: 'library' })),
    ],
    [libraryIcons]
  );

  // An icon saved earlier that the admin has since removed still shows for this item
  const savedLibraryIcon =
    iconId && initial.selectedIconId === iconId && !allIcons.some((i) => i.id === iconId) && (initial.selectedIconPath || initial.selectedIconUrl)
      ? {
          id: iconId,
          kind: 'library',
          name: initial.selectedIconName || 'Icon',
          path: initial.selectedIconPath || initial.selectedIconUrl,
          src: embroideryImageUrl(initial.selectedIconPath || initial.selectedIconUrl),
        }
      : null;
  const pickerIcons = savedLibraryIcon ? [...allIcons, savedLibraryIcon] : allIcons;
  const selectedIcon = pickerIcons.find((i) => i.id === iconId) || null;

  const iconsAllowed = settings.enablePresetIcons;
  const logoAllowed = settings.allowLogoUpload;
  const iconStepShown = iconsAllowed || logoAllowed;
  const effectiveIconMode =
    (iconMode === 'icon' && !iconsAllowed) || (iconMode === 'logo' && !logoAllowed) ? 'none' : iconMode;

  const thread = findThread(threadId) || THREAD_COLORS[0];
  const font = findFont(fontId);

  /* The record that goes into the cart and on to the order */
  const draft = useMemo(() => {
    const name = topOn ? line1.trim() : '';
    const second = topOn ? line2.trim() : '';
    const usingLogo = topOn && effectiveIconMode === 'logo' && Boolean(logo);
    const usingIcon = topOn && effectiveIconMode === 'icon' && Boolean(selectedIcon);
    const hasIcon = usingLogo || usingIcon;
    const pant = pantOn ? pantText.trim() : '';
    const hasTop = Boolean(name || second || hasIcon);
    const isFullBundle = Boolean(topOn && pantOn && hasIcon && Boolean(pant) && selectedPkg === 'full_bundle');

    const emb = {
      // 'top' covers chest embroidery with or without a pant add-on; 'bottom' is pant only
      scope: hasTop ? 'top' : 'bottom',
      packageType: isFullBundle ? 'full_bundle' : hasTop ? 'top' : 'bottom',
      isFullBundle,
      line1: name,
      line2: second,
      fontId: font.id,
      fontName: font.name,
      threadColorId: thread.id,
      threadColorName: thread.name,
      threadColorHex: thread.hex,
      enableIcon: hasIcon,
      selectedIconId: usingLogo ? 'custom_logo' : usingIcon ? selectedIcon.id : null,
      selectedIconName: usingLogo ? 'Uploaded logo' : usingIcon ? selectedIcon.name : null,
      selectedIconPath: usingIcon && selectedIcon.kind === 'library' ? selectedIcon.path : '',
      selectedIconUrl: usingIcon && selectedIcon.kind === 'library' ? selectedIcon.src : '',
      customLogoUrl: usingLogo ? logo.url : '',
      customLogoPath: usingLogo ? logo.path : '',
      customLogoName: usingLogo ? logo.name : '',
      hasLogo: usingLogo,
      enableBottom: Boolean(pant),
      bottomText: pant,
      placement: hasTop ? (hasIcon && name ? 'Icon above name on left chest' : hasIcon ? 'Icon on left chest' : 'left_chest') : 'bottom_pant',
      // Names used by older order screens
      doctorName: name,
      designation: second,
      threadColor: thread.name,
    };
    const filled = hasTop || Boolean(pant);
    return { emb, filled, hasTop, hasIcon, hasName: Boolean(name || second), pant, isFullBundle, price: filled ? calcEmbroideryPrice(emb, settings) : 0 };
  }, [topOn, pantOn, selectedPkg, line1, line2, pantText, font, thread, effectiveIconMode, logo, selectedIcon, settings]);

  const priceLines = [];
  if (draft.isFullBundle) {
    priceLines.push({ label: settings.bundlePackageTitle, amount: settings.fullBundlePrice });
  } else {
    if (draft.hasTop) {
      priceLines.push({
        label: draft.hasIcon ? (draft.hasName ? 'Name and icon on chest' : 'Icon on chest') : 'Name on chest',
        amount: draft.hasIcon ? settings.bundlePrice : settings.namePrice,
      });
    }
    if (draft.pant) priceLines.push({ label: 'Text on pant', amount: settings.bottomPrice });
  }

  const clearError = (key) => setErrors((prev) => (prev[key] ? { ...prev, [key]: '' } : prev));

  const toggleTop = () => {
    const next = !topOn;
    setTopOn(next);
    setView(next ? 'top' : pantOn ? 'bottom' : 'top');
    clearError('where');
  };
  const selectPackage = (pkg) => {
    setSelectedPkg(pkg);
    clearError('where');
    clearError('pant');
    if (pkg === 'full_bundle') {
      setTopOn(true);
      setPantOn(true);
      if (!pantText.trim() && line1.trim()) {
        setPantText(line1.slice(0, MAX_PANT_TEXT));
        setSyncPantWithLine1(true);
      }
      if (effectiveIconMode === 'none') {
        if (iconsAllowed) setIconMode('icon');
        else if (logoAllowed) setIconMode('logo');
      }
      setView('top');
    } else if (pkg === 'top') {
      setTopOn(true);
      setPantOn(false);
      setView('top');
    } else if (pkg === 'bottom') {
      setTopOn(false);
      setPantOn(true);
      setView('bottom');
    }
  };

  const togglePant = () => {
    const next = !pantOn;
    setPantOn(next);
    if (next && !pantText.trim() && line1.trim()) {
      setPantText(line1.slice(0, MAX_PANT_TEXT));
      setSyncPantWithLine1(true);
    }
    if (!next && selectedPkg === 'full_bundle') {
      setSelectedPkg('top');
    }
    if (!next && view === 'bottom') {
      setView('top');
    }
    clearError('where');
    clearError('pant');
  };

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const problem = validateLogoFile(file);
    if (problem) {
      setErrors((prev) => ({ ...prev, logo: problem }));
      return;
    }
    clearError('logo');
    setUploading(true);
    try {
      setLogo(await uploadEmbroideryLogo(file));
      setView('top');
    } catch (err) {
      setErrors((prev) => ({ ...prev, logo: err?.message || 'The logo could not be uploaded. Please try again.' }));
    } finally {
      setUploading(false);
    }
  };

  const handleReset = () => {
    setSelectedPkg('');
    setTopOn(false);
    setPantOn(false);
    setLine1('');
    setLine2('');
    setPantText('');
    setFontId('block');
    setThreadId(isLightHex(fabricHex) ? 'navy' : 'white');
    setIconMode('none');
    setIconId('');
    setLogo(null);
    setErrors({});
    setView(!topOffered && pantOffered ? 'bottom' : 'top');
  };

  const handleConfirm = () => {
    const next = {};
    if (!topOn && !pantOn) next.where = 'Choose the top, the pant, or both.';
    if (topOn) {
      const wantsLogo = effectiveIconMode === 'logo';
      const wantsIcon = effectiveIconMode === 'icon';
      if (line2.trim() && !line1.trim()) next.line1 = 'Fill line 1 first, then the second line.';
      else if (!line1.trim() && !wantsLogo && !wantsIcon) next.line1 = 'Type a name, or add an icon or logo below.';
      if (wantsLogo && !logo) next.logo = uploading ? 'Wait for the logo to finish uploading.' : 'Upload your logo, or choose "No icon".';
      if (wantsIcon && !selectedIcon) next.icon = 'Pick one of the icons, or choose "No icon".';
    }
    if (pantOn && !pantText.trim()) next.pant = 'Type the initials or name for the pant.';
    if (uploading && !next.logo) next.logo = 'Wait for the logo to finish uploading.';

    setErrors(next);
    if (Object.keys(next).length > 0) {
      if (next.line1) line1Ref.current?.focus();
      else if (next.pant) pantRef.current?.focus();
      return;
    }

    onConfirm({ ...draft.emb, price: draft.price });
    onClose();
  };

  const previewIcon =
    draft.emb.hasLogo && logo ? { src: logo.url } : draft.hasIcon && selectedIcon ? (selectedIcon.kind === 'library' ? { src: selectedIcon.src } : { svg: selectedIcon.svg }) : null;

  const choice = (active) =>
    `flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-semibold cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A] focus-visible:ring-offset-1 ${
      active ? 'border-[#1A175A] bg-[#1A175A] text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-[#1A175A]'
    }`;

  const whereCard = (active, onClick, title, sub, price) => (
    <button
      type="button"
      role="checkbox"
      aria-checked={active}
      onClick={onClick}
      className={`flex min-h-[4.5rem] flex-1 items-center gap-3 rounded-xl border p-3 text-left cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A] focus-visible:ring-offset-1 ${
        active ? 'border-[#1A175A] bg-[#1A175A]/5' : 'border-slate-300 bg-white hover:border-slate-400'
      }`}
    >
      <span
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${
          active ? 'border-[#1A175A] bg-[#1A175A] text-white' : 'border-slate-300 bg-white text-transparent'
        }`}
      >
        <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold text-slate-900">{title}</span>
        <span className="block text-xs text-slate-500 leading-snug">{sub}</span>
      </span>
      <span className="shrink-0 whitespace-nowrap text-xs sm:text-sm font-semibold text-[#1A175A]">{price}</span>
    </button>
  );

  let stepNo = 0;
  const nextStep = () => {
    stepNo += 1;
    return stepNo;
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex bg-slate-950/60 md:items-center md:justify-center md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Custom embroidery"
      data-embroidery-studio
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-white md:h-auto md:max-h-[92vh] md:max-w-5xl md:rounded-2xl md:shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4 py-2.5 md:px-6 md:py-4">
          <div className="min-w-0">
            <h2 className="text-lg font-bold tracking-tight text-[#1A175A]">Custom embroidery</h2>
            <p className="truncate text-xs text-slate-500 md:text-sm">{productName || 'Stitched to order on your garment'}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A]"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Reset
            </button>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label="Close embroidery"
              className="flex h-11 w-11 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Body: preview stays in view, the steps scroll */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <div className="h-[30dvh] shrink-0 border-b border-slate-200 bg-slate-50 p-3 md:h-auto md:w-[46%] md:border-b-0 md:border-r md:p-6">
            <EmbroideryLivePreview
              view={view}
              onViewChange={setView}
              showViewToggle={topOffered && pantOffered && topOn && pantOn}
              garmentHex={fabricHex}
              garmentName={garmentName}
              mockupImage={topOffered ? embroideryMockupImage : ''}
              bottomMockupImage={pantOffered ? bottomMockupImage : ''}
              line1={topOn ? line1 : ''}
              line2={topOn ? line2 : ''}
              pantText={pantOn ? pantText : ''}
              fontId={fontId}
              threadHex={thread.hex}
              threadName={thread.name}
              icon={previewIcon}
              showNameZone={topOn}
              showIconZone={topOn && iconStepShown}
              title={`Preview of your embroidery on ${garmentName || 'the garment'}`}
            />
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 md:px-6 md:py-6">
            {(topOffered || pantOffered) && (
            <Step number={nextStep()} title="Add Your Identity">
              <div className="space-y-3">
                {settings.bundlePackageEnabled && topOffered && pantOffered && (() => {
                  const active = selectedPkg === 'full_bundle' && topOn && pantOn;
                  const regularTotal = Math.max(
                    settings.bundlePrice + settings.bottomPrice,
                    settings.namePrice + settings.logoPrice + settings.bottomPrice
                  );
                  const saveAmt = Math.max(0, regularTotal - settings.fullBundlePrice);
                  const desc =
                    settings.bundlePackageDescription ||
                    `Name and Designation (${inr(settings.namePrice)}) + Icon (${inr(settings.logoPrice)}) + Name on bottoms (${inr(settings.bottomPrice)})`;
                  return (
                    <button
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => selectPackage('full_bundle')}
                      className={`w-full rounded-xl border p-3.5 text-left cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A] ${
                        active ? 'border-[#1A175A] bg-[#1A175A]/[0.04] ring-1 ring-[#1A175A]' : 'border-slate-200 bg-white hover:border-slate-400'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${active ? 'border-[#1A175A] bg-[#1A175A] text-white' : 'border-slate-300 bg-white text-transparent'}`}>
                            <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
                          </span>
                          <span className="text-sm font-bold text-slate-900">{settings.bundlePackageTitle}</span>
                          {saveAmt > 0 && (
                            <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-bold text-emerald-700 whitespace-nowrap">
                              Save {inr(saveAmt)}
                            </span>
                          )}
                        </div>
                        <div className="flex items-baseline gap-1.5 shrink-0 whitespace-nowrap">
                          {saveAmt > 0 && (
                            <span className="text-xs text-slate-400 line-through">{inr(regularTotal)}</span>
                          )}
                          <span className="text-sm font-bold text-[#1A175A]">{inr(settings.fullBundlePrice)}</span>
                        </div>
                      </div>
                      <p className="mt-1.5 pl-7 text-xs text-slate-600 leading-relaxed">{desc}</p>
                    </button>
                  );
                })()}

                {settings.bundlePackageEnabled && topOffered && pantOffered && (settings.topPackageEnabled || settings.bottomPackageEnabled) && (
                  <div className="flex items-center gap-3 text-xs text-slate-400">
                    <span className="h-px flex-1 bg-slate-200" />
                    <span>or</span>
                    <span className="h-px flex-1 bg-slate-200" />
                  </div>
                )}

                {settings.topPackageEnabled && topOffered && (() => {
                  const active = selectedPkg === 'top' && topOn && !pantOn;
                  return (
                    <button
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => selectPackage('top')}
                      className={`w-full rounded-xl border p-3.5 text-left cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A] ${
                        active ? 'border-[#1A175A] bg-[#1A175A]/[0.04] ring-1 ring-[#1A175A]' : 'border-slate-200 bg-white hover:border-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${active ? 'border-[#1A175A] bg-[#1A175A] text-white' : 'border-slate-300 bg-white text-transparent'}`}>
                            <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
                          </span>
                          <span className="text-sm font-bold text-slate-900">{settings.topPackageTitle}</span>
                        </div>
                        <span className="text-sm font-bold text-[#1A175A] shrink-0">{inr(settings.bundlePrice)}</span>
                      </div>
                      <p className="mt-1 pl-7 text-xs text-slate-600">{settings.topPackageDescription}</p>
                    </button>
                  );
                })()}

                {settings.bottomPackageEnabled && pantOffered && (() => {
                  const active = selectedPkg === 'bottom' && pantOn && !topOn;
                  return (
                    <button
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => selectPackage('bottom')}
                      className={`w-full rounded-xl border p-3.5 text-left cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A] ${
                        active ? 'border-[#1A175A] bg-[#1A175A]/[0.04] ring-1 ring-[#1A175A]' : 'border-slate-200 bg-white hover:border-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${active ? 'border-[#1A175A] bg-[#1A175A] text-white' : 'border-slate-300 bg-white text-transparent'}`}>
                            <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
                          </span>
                          <span className="text-sm font-bold text-slate-900">{settings.bottomPackageTitle}</span>
                          {settings.bottomPackageBadge && (
                            <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white uppercase tracking-wide">
                              {settings.bottomPackageBadge}
                            </span>
                          )}
                        </div>
                        <span className="text-sm font-bold text-[#1A175A] shrink-0">{inr(settings.bottomPrice)}</span>
                      </div>
                      <p className="mt-1 pl-7 text-xs text-slate-600">{settings.bottomPackageDescription}</p>
                    </button>
                  );
                })()}
              </div>
              {errors.where && (
                <p className="mt-2 flex items-center gap-1.5 text-sm text-rose-600">
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {errors.where}
                </p>
              )}
            </Step>
            )}

            {topOn && (
              <Step number={nextStep()} title="Name on the chest" aside={inr(settings.namePrice)}>
                <div className="space-y-3.5">
                  <TextLine
                    id="emb-line1"
                    inputRef={line1Ref}
                    label="Text Line 1"
                    hint={topOn && pantOffered && pantOn ? <span className="font-medium text-emerald-700">*on both top and bottom</span> : 'Your name'}
                    value={line1}
                    max={settings.maxNameLength}
                    placeholder="Dr. Rajesh Kumar"
                    error={errors.line1}
                    onChange={(v) => {
                      const next = capitalizeWordStarts(v);
                      setLine1(next);
                      if (pantOn && syncPantWithLine1) {
                        setPantText(next.slice(0, MAX_PANT_TEXT));
                        clearError('pant');
                      }
                      setView('top');
                      clearError('line1');
                    }}
                  />
                  <TextLine
                    id="emb-line2"
                    label="Text Line 2"
                    hint={topOn && pantOffered && pantOn ? '*on top only' : 'Optional: department or degree'}
                    value={line2}
                    max={settings.maxDeptLength}
                    placeholder="Dept. of Cardiology"
                    onChange={(v) => {
                      setLine2(capitalizeWordStarts(v));
                      setView('top');
                      clearError('line1');
                    }}
                  />
                  {pantOffered && (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={pantOn}
                      onClick={togglePant}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A] ${
                        pantOn ? 'border-[#1A175A]/40 bg-[#1A175A]/[0.04]' : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                      }`}
                    >
                      <span className="text-sm font-semibold text-slate-900">
                        Add name to bottom scrub <span className="font-bold text-[#1A175A]">· {inr(settings.bottomPrice)}</span>
                      </span>
                      <span
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                          pantOn ? 'bg-[#1A175A]' : 'bg-slate-300'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                            pantOn ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </span>
                    </button>
                  )}
                </div>
              </Step>
            )}

            {topOn && iconStepShown && (
              <Step
                number={nextStep()}
                title="Icon or logo"
                aside={
                  settings.bundlePrice > settings.namePrice
                    ? `+${inr(settings.bundlePrice - settings.namePrice)} with a name`
                    : inr(settings.bundlePrice)
                }
              >
                <div role="radiogroup" aria-label="Icon or logo" className="flex gap-2">
                  <button type="button" role="radio" aria-checked={effectiveIconMode === 'none'} onClick={() => { setIconMode('none'); clearError('icon'); clearError('logo'); }} className={choice(effectiveIconMode === 'none')}>
                    No icon
                  </button>
                  {iconsAllowed && (
                    <button type="button" role="radio" aria-checked={effectiveIconMode === 'icon'} onClick={() => { setIconMode('icon'); setView('top'); clearError('logo'); clearError('line1'); }} className={choice(effectiveIconMode === 'icon')}>
                      Choose icon
                    </button>
                  )}
                  {logoAllowed && (
                    <button type="button" role="radio" aria-checked={effectiveIconMode === 'logo'} onClick={() => { setIconMode('logo'); setView('top'); clearError('icon'); clearError('line1'); }} className={choice(effectiveIconMode === 'logo')}>
                      Upload logo
                    </button>
                  )}
                </div>

                {effectiveIconMode === 'icon' && (
                  <div className="mt-3">
                    <div role="radiogroup" aria-label="Icons" className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                      {pickerIcons.map((icon) => {
                        const active = iconId === icon.id;
                        return (
                          <button
                            key={icon.id}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            title={icon.specialty ? `${icon.name} · ${icon.specialty}` : icon.name}
                            onClick={() => {
                              setIconId(icon.id);
                              setView('top');
                              clearError('icon');
                              clearError('line1');
                            }}
                            className={`flex min-h-[4.75rem] flex-col items-center justify-center gap-1 rounded-xl border p-1.5 cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A] ${
                              active ? 'border-[#1A175A] bg-[#1A175A]/5 ring-1 ring-[#1A175A]' : 'border-slate-200 bg-white hover:border-slate-400'
                            }`}
                          >
                            <EmbroideryIcon svg={icon.svg} src={icon.kind === 'library' ? icon.src : ''} name="" size={34} color="#1A175A" />
                            <span className="w-full truncate text-center text-[11px] font-medium leading-tight text-slate-700">{icon.name}</span>
                          </button>
                        );
                      })}
                    </div>
                    {errors.icon && (
                      <p className="mt-2 flex items-center gap-1.5 text-sm text-rose-600">
                        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                        {errors.icon}
                      </p>
                    )}
                  </div>
                )}

                {effectiveIconMode === 'logo' && (
                  <div className="mt-3">
                    <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={handleFile} className="sr-only" aria-label="Logo file" />
                    {logo ? (
                      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white">
                          <img src={logo.url} alt="Your uploaded logo" className="h-full w-full object-contain p-1" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-slate-900">{logo.name}</span>
                          <span className="flex items-center gap-1 text-xs text-emerald-700">
                            <Check className="h-3.5 w-3.5" aria-hidden="true" /> Uploaded
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => fileRef.current?.click()}
                          className="min-h-11 rounded-lg px-3 text-sm font-semibold text-[#1A175A] hover:bg-[#1A175A]/10 cursor-pointer"
                        >
                          Replace
                        </button>
                        <button
                          type="button"
                          aria-label="Remove logo"
                          onClick={() => setLogo(null)}
                          className="flex h-11 w-11 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={uploading}
                        onClick={() => fileRef.current?.click()}
                        className="flex min-h-24 w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-300 bg-white p-4 text-center cursor-pointer transition-colors hover:border-[#1A175A] disabled:cursor-wait disabled:opacity-70 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A]"
                      >
                        {uploading ? (
                          <Loader2 className="h-6 w-6 animate-spin text-[#1A175A]" aria-hidden="true" />
                        ) : (
                          <Upload className="h-6 w-6 text-[#1A175A]" aria-hidden="true" />
                        )}
                        <span className="text-sm font-semibold text-slate-900">{uploading ? 'Uploading your logo…' : 'Choose your logo file'}</span>
                        <span className="text-xs text-slate-500">PNG, JPG or WEBP, up to {LOGO_MAX_MB} MB</span>
                      </button>
                    )}
                    {errors.logo && (
                      <p className="mt-2 flex items-center gap-1.5 text-sm text-rose-600" role="alert">
                        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                        {errors.logo}
                      </p>
                    )}
                  </div>
                )}
              </Step>
            )}

            {pantOn && (
              <Step number={nextStep()} title="Name on the pant" aside={inr(settings.bottomPrice)}>
                <TextLine
                  id="emb-pant"
                  inputRef={pantRef}
                  label="Name or initials"
                  value={pantText}
                  max={MAX_PANT_TEXT}
                  placeholder="Dr. Rajesh Kumar"
                  error={errors.pant}
                  onChange={(v) => {
                    setPantText(capitalizeWordStarts(v));
                    setSyncPantWithLine1(false);
                    setView('bottom');
                    clearError('pant');
                  }}
                />
              </Step>
            )}

            {(topOn || pantOn) && (
              <>
                <Step number={nextStep()} title="Lettering style">
                  <div role="radiogroup" aria-label="Lettering style" className="flex gap-2">
                    {FONT_OPTIONS.map((f) => (
                      <button key={f.id} type="button" role="radio" aria-checked={fontId === f.id} onClick={() => setFontId(f.id)} className={`${choice(fontId === f.id)} flex-col !gap-0 py-2`}>
                        <span style={{ fontFamily: f.family, fontStyle: f.italic ? 'italic' : 'normal', fontWeight: f.weight }} className="text-base leading-tight">
                          {f.sample}
                        </span>
                        <span className="text-[11px] font-medium opacity-80">{f.name}</span>
                      </button>
                    ))}
                  </div>
                </Step>

                <Step number={nextStep()} title="Thread colour" aside={thread.name}>
                  <div role="radiogroup" aria-label="Thread colour" className="flex flex-wrap gap-x-1 gap-y-2">
                    {THREAD_COLORS.map((c) => {
                      const active = threadId === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          aria-label={c.name}
                          title={c.name}
                          onClick={() => setThreadId(c.id)}
                          className="flex h-12 w-12 items-center justify-center rounded-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A]"
                        >
                          <span
                            className={`flex h-9 w-9 items-center justify-center rounded-full ring-1 ring-slate-300 transition-shadow ${
                              active ? 'shadow-[0_0_0_2px_#fff,0_0_0_4px_#1A175A]' : ''
                            }`}
                            style={{ backgroundColor: c.hex }}
                          >
                            {active && <Check className={`h-4 w-4 ${isLightHex(c.hex) ? 'text-slate-900' : 'text-white'}`} strokeWidth={3} aria-hidden="true" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </Step>
              </>
            )}

            <p className="flex items-start gap-2 pt-4 text-xs leading-relaxed text-slate-500">
              <Shirt className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              Embroidered garments are stitched to order, so they take a few extra days and cannot be returned.
            </p>
          </div>
        </div>

        {/* Price and confirm, always on screen */}
        <div className="shrink-0 border-t border-slate-200 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:px-6 md:py-4">
          <div className="flex items-center gap-4">
            <div className="min-w-0 flex-1">
              {priceLines.length > 0 ? (
                <>
                  <p className="hidden truncate text-xs text-slate-500 sm:block">
                    {priceLines.map((l) => `${l.label} ${inr(l.amount)}`).join('  +  ')}
                  </p>
                  <p className="text-sm text-slate-600">
                    Embroidery <span className="text-lg font-bold text-[#1A175A] tabular-nums">+{inr(draft.price)}</span>
                    <span className="hidden text-xs text-slate-500 sm:inline"> per garment</span>
                  </p>
                </>
              ) : (
                <p className="text-sm text-slate-600">
                  Starts at <span className="text-lg font-bold text-[#1A175A] tabular-nums">{inr(pantOffered ? Math.min(settings.namePrice, settings.bottomPrice) : settings.namePrice)}</span>
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={uploading}
              className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#1A175A] px-6 text-sm font-bold text-white transition-colors hover:bg-[#282479] active:scale-[0.98] disabled:opacity-60 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A] focus-visible:ring-offset-2"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              {isEditing ? 'Save changes' : 'Add embroidery'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Full-screen sheet on phones, centred dialog on wider screens.
 * The studio is only mounted while open, so every opening starts from `initialData`.
 */
export const CustomEmbroideryModal = ({ isOpen, ...props }) => {
  if (!isOpen || typeof document === 'undefined') return null;
  // Rendered on <body>: a transformed ancestor (the cart panel, animated page sections)
  // would otherwise trap the fixed sheet inside itself.
  return createPortal(<EmbroideryStudio {...props} />, document.body);
};

export default CustomEmbroideryModal;
