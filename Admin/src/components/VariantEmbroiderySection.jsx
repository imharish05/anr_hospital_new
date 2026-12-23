import React, { useState } from 'react';
import { Camera, X, Scissors, Eye } from 'lucide-react';
import toast from 'react-hot-toast';
import { getImageUrl } from '../utils/imageUrl';

const isLocalPreview = (url) => {
  if (!url || typeof url !== 'string') return false;
  const lower = url.trim().toLowerCase();
  return lower.startsWith('blob:') || lower.startsWith('data:');
};

export const createInitialEmbroideryState = (raw) => {
  let parsed = raw;
  if (typeof parsed === 'string') {
    try { parsed = JSON.parse(parsed); } catch { parsed = null; }
  }
  const hasConfig = Boolean(parsed && typeof parsed === 'object');
  return {
    enabled: hasConfig ? Boolean(parsed.enabled) : false,
    top: {
      enabled: hasConfig ? Boolean(parsed.top?.enabled) : false,
      image: hasConfig && parsed.top?.image ? parsed.top.image : '',
      file: null,
      preview: hasConfig && parsed.top?.image ? getImageUrl(parsed.top.image) : '',
      removeImage: false,
    },
    bottom: {
      enabled: hasConfig ? Boolean(parsed.bottom?.enabled) : false,
      image: hasConfig && parsed.bottom?.image ? parsed.bottom.image : '',
      file: null,
      preview: hasConfig && parsed.bottom?.image ? getImageUrl(parsed.bottom.image) : '',
      removeImage: false,
    },
  };
};

export const serializeEmbroideryPayload = (state) => {
  const s = state || createInitialEmbroideryState(null);
  const serializePos = (pos) => {
    const p = pos || {};
    const savedImage = p.image && !isLocalPreview(p.image) ? p.image : '';
    return {
      enabled: Boolean(p.enabled),
      image: p.removeImage ? null : (savedImage || null),
      ...(p.removeImage ? { removeImage: true } : {}),
    };
  };
  return {
    enabled: Boolean(s.enabled),
    top: serializePos(s.top),
    bottom: serializePos(s.bottom),
  };
};

const MIN_EMBROIDERY_PX = 600;
const MAX_EMBROIDERY_PX = 4096;

const validateEmbroideryImage = (file) => {
  if (!file) return Promise.resolve('No file selected.');
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.type)) {
    return Promise.resolve('Only JPG, PNG, or WebP images are allowed for embroidery.');
  }
  if (file.size > 5 * 1024 * 1024) {
    return Promise.resolve('Embroidery image must be 5MB or smaller.');
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      URL.revokeObjectURL(objectUrl);
      if (w < MIN_EMBROIDERY_PX || h < MIN_EMBROIDERY_PX) {
        resolve(`Embroidery image must be at least ${MIN_EMBROIDERY_PX}×${MIN_EMBROIDERY_PX} px (uploaded ${w}×${h} px).`);
        return;
      }
      if (w > MAX_EMBROIDERY_PX || h > MAX_EMBROIDERY_PX) {
        resolve(`Embroidery image must be ${MAX_EMBROIDERY_PX}×${MAX_EMBROIDERY_PX} px or smaller (uploaded ${w}×${h} px).`);
        return;
      }
      const ratioDiff = Math.abs(w - h) / Math.max(w, h);
      if (ratioDiff > 0.05) {
        resolve(`Embroidery image must be 1:1 square (e.g. 600×600 or 1024×1024 px). Uploaded ${w}×${h} px.`);
        return;
      }
      resolve(null);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve('Could not read image dimensions. Please upload a valid JPG, PNG, or WebP image.');
    };
    img.src = objectUrl;
  });
};

const PlacementGuidesOverlay = ({ isBottom }) => (
  <svg
    viewBox="0 0 600 600"
    className="absolute inset-0 w-full h-full pointer-events-none"
    preserveAspectRatio="xMidYMid meet"
  >
    {isBottom ? (
      <g opacity="0.9">
        <rect x="350" y="330" width="180" height="62" rx="8" fill="rgba(15,23,42,0.28)" stroke="rgba(255,255,255,0.9)" strokeWidth="2" strokeDasharray="6 5" />
        <text x="440" y="366" textAnchor="middle" fontFamily="Inter, Arial, sans-serif" fontSize="14" fontWeight="700" fill="#FFFFFF">
          Pant text
        </text>
      </g>
    ) : (
      <g opacity="0.9">
        <rect x="396" y="174" width="108" height="86" rx="8" fill="rgba(15,23,42,0.28)" stroke="rgba(255,255,255,0.9)" strokeWidth="2" strokeDasharray="6 5" />
        <text x="450" y="222" textAnchor="middle" fontFamily="Inter, Arial, sans-serif" fontSize="14" fontWeight="700" fill="#FFFFFF">
          Icon
        </text>
        <rect x="360" y="272" width="180" height="62" rx="8" fill="rgba(15,23,42,0.28)" stroke="rgba(255,255,255,0.9)" strokeWidth="2" strokeDasharray="6 5" />
        <text x="450" y="308" textAnchor="middle" fontFamily="Inter, Arial, sans-serif" fontSize="14" fontWeight="700" fill="#FFFFFF">
          Your name
        </text>
      </g>
    )}
  </svg>
);

const PositionCard = ({ label, subtitle, posState, onToggle, onFileSelect, onRemove }) => {
  const [previewOpen, setPreviewOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const displaySrc = posState.preview || (posState.image ? getImageUrl(posState.image) : '');
  const isEnabled = Boolean(posState.enabled);
  const isBottom = label.toLowerCase() === 'bottom';

  const processSelectedFile = async (file) => {
    if (!file) return;
    const err = await validateEmbroideryImage(file);
    if (err) {
      toast.error(err);
      return;
    }
    const preview = URL.createObjectURL(file);
    onFileSelect(file, preview);
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    await processSelectedFile(file);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    await processSelectedFile(file);
  };

  return (
    <div
      className={`rounded-xl border p-3.5 transition-all space-y-3 ${
        isEnabled ? 'bg-white border-[#1a175a]/30 shadow-2xs' : 'bg-neutral-50/70 border-neutral-200'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={isEnabled}
            onChange={onToggle}
            className="h-4 w-4 rounded border-neutral-300 text-[#1a175a] focus:ring-[#1a175a] cursor-pointer"
          />
          <div>
            <span className="text-xs font-bold text-neutral-900 block">{label} Embroidery</span>
            <span className="text-[10px] text-neutral-500 block">{subtitle}</span>
          </div>
        </label>
        <span
          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
            isEnabled
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-neutral-100 text-neutral-500 border-neutral-200'
          }`}
        >
          {isEnabled ? 'Enabled' : 'Off'}
        </span>
      </div>

      {isEnabled && (
        displaySrc ? (
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`relative w-full aspect-square border rounded-xl overflow-hidden bg-slate-100 transition-all ${
              isDragging ? 'border-[#1a175a] ring-2 ring-[#1a175a]/30' : 'border-neutral-200'
            }`}
          >
            <img src={displaySrc} alt={`${label} embroidery`} className="w-full h-full object-contain" />
            <PlacementGuidesOverlay isBottom={isBottom} />
            <div className="absolute top-2 right-2 flex items-center gap-1.5 z-10">
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                title={`Full size preview (${label})`}
                aria-label={`Full size preview (${label})`}
                className="bg-white/90 hover:bg-[#1a175a] text-neutral-800 hover:text-white p-1.5 rounded-full shadow-lg transition-colors"
              >
                <Eye size={14} />
              </button>
              <button
                type="button"
                onClick={onRemove}
                title={`Remove ${label} image`}
                aria-label={`Remove ${label} image`}
                className="bg-black/80 hover:bg-red-600 text-white p-1.5 rounded-full shadow-lg transition-colors"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        ) : (
          <label
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-lg h-36 p-4 flex flex-col items-center justify-center cursor-pointer transition-all group text-center ${
              isDragging
                ? 'border-[#1a175a] bg-blue-50/40 ring-2 ring-[#1a175a]/20'
                : 'border-neutral-300 hover:border-[#1a175a] bg-neutral-50/60 hover:bg-blue-50/20'
            }`}
          >
            <Camera size={20} className={`mb-1.5 ${isDragging ? 'text-[#1a175a]' : 'text-neutral-400 group-hover:text-[#1a175a]'}`} />
            <span className={`text-xs font-semibold ${isDragging ? 'text-[#1a175a]' : 'text-neutral-700 group-hover:text-[#1a175a]'}`}>
              {isDragging ? `Drop ${label} Image Here` : `Drag & Drop or Click to Upload ${label} Image`}
            </span>
            <span className="text-[10px] text-neutral-400 mt-0.5">1:1 Square (min 600×600) • JPG, PNG, WebP • Max 5MB</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFileChange} className="hidden" />
          </label>
        )
      )}

      {previewOpen && displaySrc && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewOpen(false)}
        >
          <div
            className="relative bg-white rounded-2xl max-w-xl w-full p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-neutral-900">{label} Embroidery Preview</h4>
                <p className="text-[11px] text-neutral-500">Shows where customer embroidery will appear on the website</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="p-1.5 rounded-full bg-neutral-100 hover:bg-neutral-200 text-neutral-700"
                aria-label="Close preview"
              >
                <X size={16} />
              </button>
            </div>
            <div className="relative w-full aspect-square rounded-xl overflow-hidden bg-slate-100 border border-neutral-200">
              <img src={displaySrc} alt={`${label} embroidery full preview`} className="w-full h-full object-contain" />
              <PlacementGuidesOverlay isBottom={isBottom} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const VariantEmbroiderySection = ({ value, onChange, productEmbroideryAllowed = true }) => {
  const state = value || createInitialEmbroideryState(null);

  const toggleMain = () => {
    onChange({
      ...state,
      enabled: !state.enabled,
    });
  };

  const togglePosition = (posKey) => {
    const currentPos = state[posKey] || {};
    onChange({
      ...state,
      [posKey]: {
        ...currentPos,
        enabled: !currentPos.enabled,
      },
    });
  };

  const handleFileSelect = (posKey, file, preview) => {
    const currentPos = state[posKey] || {};
    onChange({
      ...state,
      [posKey]: {
        ...currentPos,
        enabled: true,
        file,
        preview,
        removeImage: false,
      },
    });
  };

  const handleRemoveImage = (posKey) => {
    const currentPos = state[posKey] || {};
    onChange({
      ...state,
      [posKey]: {
        ...currentPos,
        file: null,
        preview: '',
        image: '',
        removeImage: true,
      },
    });
  };

  if (!productEmbroideryAllowed) {
    return (
      <div className="pt-2 border-t border-neutral-100">
        <div className="flex items-center gap-2 text-[11px] text-neutral-500 bg-neutral-50 border border-neutral-200 rounded-lg px-3 py-2">
          <Scissors size={13} className="text-neutral-400 shrink-0" />
          <span>Custom Embroidery is disabled at the product level.</span>
        </div>
      </div>
    );
  }

  const hasPositionEnabled = Boolean(state.top?.enabled || state.bottom?.enabled);
  const isLiveOnWebsite = Boolean(state.enabled && hasPositionEnabled);

  return (
    <div className="pt-3 border-t border-neutral-100 space-y-3">
      <div className="flex items-center justify-between gap-3 bg-neutral-50/90 border border-neutral-200 rounded-xl px-3.5 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <Scissors size={14} className="text-[#1a175a] shrink-0" />
          <div className="min-w-0">
            <span className="text-xs font-bold text-neutral-800 block">Custom Embroidery Allowed (This Variant)</span>
            <span className="text-[10px] text-neutral-500">
              {isLiveOnWebsite
                ? 'Shown on website for this variant'
                : state.enabled
                  ? 'Enable Top or Bottom below to show on website'
                  : 'Hidden on website for this variant'}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <span
            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
              isLiveOnWebsite
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : state.enabled
                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                  : 'bg-neutral-100 text-neutral-500 border-neutral-200'
            }`}
          >
            {isLiveOnWebsite ? 'Active on Website' : state.enabled ? 'Select Top / Bottom' : 'Off'}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(state.enabled)}
            onClick={toggleMain}
            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
              state.enabled ? 'bg-[#1a175a]' : 'bg-neutral-300'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                state.enabled ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>

      {state.enabled && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
          <PositionCard
            label="Top"
            subtitle="Chest / Scrub top placement"
            posState={state.top || {}}
            onToggle={() => togglePosition('top')}
            onFileSelect={(file, preview) => handleFileSelect('top', file, preview)}
            onRemove={() => handleRemoveImage('top')}
          />
          <PositionCard
            label="Bottom"
            subtitle="Pant / Trouser placement"
            posState={state.bottom || {}}
            onToggle={() => togglePosition('bottom')}
            onFileSelect={(file, preview) => handleFileSelect('bottom', file, preview)}
            onRemove={() => handleRemoveImage('bottom')}
          />
        </div>
      )}
    </div>
  );
};

export default VariantEmbroiderySection;
