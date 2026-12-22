import { useEffect, useState, useRef, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Search, Edit2, Trash2, X, Upload, ChevronLeft, ChevronRight, ChevronDown, Camera, Copy, Palette, Ruler, AlertTriangle, RefreshCw, Layers, Box, XCircle, Scissors } from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import { PaginationTop, PaginationBottom } from '../components/Pagination';
import currencyJs from 'currency.js';
import toast from 'react-hot-toast';
import api from '../services/api';
import { checkPermission } from '../utils/rbac';
import { getImageUrl } from '../utils/imageUrl';
import { validateImageFile, validateImageDimensionsAndSize } from '../utils/fileValidation';
import { safeBackdropProps } from '../utils/modalBackdrop';
import VariantEmbroiderySection, { createInitialEmbroideryState, serializeEmbroideryPayload } from '../components/VariantEmbroiderySection';

const fmt = (v) => currencyJs(v, { symbol: '₹', precision: 0 }).format();

/** Map color names to CSS color values for visual swatch rendering in Admin */
const COLOR_MAP = {
  red: '#e53e3e', crimson: '#dc143c', maroon: '#800000', pink: '#f687b3', rose: '#f43f5e', magenta: '#d53f8c', hotpink: '#ff69b4', blush: '#ffb6c1',
  blue: '#3b82f6', navy: '#1e3a8a', cobalt: '#0047ab', royal: '#4169e1', sky: '#38bdf8', cyan: '#06b6d4', teal: '#0d9488', aqua: '#00ffff',
  green: '#22c55e', olive: '#6b8e23', mint: '#3eb489', emerald: '#10b981', forest: '#228b22', lime: '#84cc16', sage: '#9dc183',
  yellow: '#f59e0b', gold: '#b8860b', amber: '#f59e0b', lemon: '#fff44f', mustard: '#ffdb58',
  orange: '#f97316', coral: '#ff6b6b', salmon: '#fa8072', peach: '#ffcba4',
  purple: '#9333ea', lavender: '#c4b5fd', violet: '#7c3aed', indigo: '#6366f1', mauve: '#9f8fba', plum: '#8b008b', lilac: '#c8a2c8', burgundy: '#800020',
  brown: '#92400e', tan: '#d2b48c', beige: '#f5f5dc', caramel: '#c68642', chocolate: '#7b3f00', coffee: '#6f4e37',
  black: '#111111', charcoal: '#374151', grey: '#9ca3af', gray: '#9ca3af', silver: '#c0c0c0', ash: '#b2beb5', steel: '#4682b4', neutral: '#d1d5db',
  white: '#ffffff', cream: '#fffdd0', ivory: '#fffff0', off: '#faf9f6', clear: 'linear-gradient(135deg,#e2e8f0 0%,#cbd5e1 100%)', 'pastel blue': '#90caf9',
  multicolor: 'linear-gradient(135deg,#e53e3e 0%,#f59e0b 25%,#22c55e 50%,#3b82f6 75%,#9333ea 100%)',
  multi: 'linear-gradient(135deg,#e53e3e 0%,#f59e0b 25%,#22c55e 50%,#3b82f6 75%,#9333ea 100%)',
};

const resolveColor = (name = '') => {
  if (!name) return '#cccccc';
  const lower = String(name).toLowerCase().trim();
  if (COLOR_MAP[lower]) return COLOR_MAP[lower];
  for (const [key, val] of Object.entries(COLOR_MAP)) {
    if (lower.includes(key)) return val;
  }
  return lower; // allows hex codes like #FF0000 or valid CSS colors directly
};

// Preset suggestion chips per option name (mirrors ProductsAdminPage)
const VARIANT_PRESET_VALUES = {
  Size: ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', 'FREE SIZE'],
  Color: ['Black', 'White', 'Red', 'Blue', 'Green', 'Gray', 'Navy', 'Pink', 'Gold', 'Brown'],
};

/**
 * VariantAttributeChips
 * Replica of Product CRUD Section 5 chip UI with Color Swatches & Color Picker support:
 * - Dashed green "+ Add {label}" button to open inline custom input
 * - Color Picker (input type="color") when label is Color
 * - Preset chips with visual color swatches
 * - Custom typed value chip with color swatch dot
 */
const VariantAttributeChips = ({
  label,
  value,
  onChange,
  colorHex,
  suggestions = [],
  existingValues = [],
  existingColorHexMap = {},
}) => {
  const [showInput, setShowInput] = useState(false);
  const [customInput, setCustomInput] = useState('');
  const [colorPickerHex, setColorPickerHex] = useState(colorHex || '#e53e3e');
  const isColor = label.toLowerCase() === 'color';

  const existingSet = useMemo(
    () => new Set((existingValues || []).map(v => String(v).trim().toLowerCase()).filter(Boolean)),
    [existingValues]
  );

  // Resolve presets — case-insensitive + handle plural labels & partial matches
  const presets = useMemo(() => {
    const rawLabel = String(label || '').trim();
    if (!rawLabel) return [];

    let globalPresets = [];
    if (VARIANT_PRESET_VALUES[rawLabel]) {
      globalPresets = VARIANT_PRESET_VALUES[rawLabel];
    } else {
      const normalize = (s) => s.toLowerCase().replace(/s$/, '');
      const labelNorm = normalize(rawLabel);
      const matchedKey = Object.keys(VARIANT_PRESET_VALUES).find(
        k => normalize(k) === labelNorm || rawLabel.toLowerCase().includes(k.toLowerCase()) || k.toLowerCase().includes(rawLabel.toLowerCase())
      );
      if (matchedKey) {
        globalPresets = VARIANT_PRESET_VALUES[matchedKey];
      }
    }

    const slicedGlobal = globalPresets.slice(0, 8);
    // Put already-used values for this product first (or merged cleanly without duplicates)
    const merged = [...existingValues, ...suggestions, ...slicedGlobal];
    const seen = new Set();
    return merged.filter(item => {
      const norm = String(item || '').trim().toLowerCase();
      if (!norm || seen.has(norm)) return false;
      seen.add(norm);
      return true;
    });
  }, [label, suggestions, existingValues]);

  const toggleValue = (v) => {
    // clicking the same value deselects it; clicking another selects it
    const nextVal = value === v ? '' : v;
    const savedHex = isColor ? (existingColorHexMap[String(v).trim().toLowerCase()] || null) : null;
    onChange(nextVal, nextVal ? savedHex : null);
    setShowInput(false);
    setCustomInput('');
  };

  return (
    <div className="bg-white p-4 sm:p-5 rounded-2xl border border-neutral-200 shadow-sm space-y-3 hover:border-neutral-300 transition-all">
      {/* Header row */}
      <div className="flex items-center gap-2 border-b border-neutral-100 pb-2.5">
        {isColor
          ? <Palette size={16} className="text-[#1a175a] shrink-0" />
          : <Ruler size={16} className="text-neutral-500 shrink-0" />}
        <span className="text-xs font-bold text-neutral-800 capitalize">{label}</span>
        <span className="text-red-500 font-bold text-xs">*</span>
      </div>

      {/* Chips row */}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {/* + Add custom (dashed green) */}
        {showInput ? (
          <div className="flex items-center gap-1.5 bg-white border-2 border-emerald-500 rounded-full px-3 py-1 shadow-sm">
            {isColor && (
              <input
                type="color"
                value={colorPickerHex}
                onChange={e => setColorPickerHex(e.target.value)}
                className="w-5 h-5 rounded-full cursor-pointer border border-neutral-300 p-0 overflow-hidden flex-shrink-0"
                title="Pick hex color"
              />
            )}
            <input
              type="text"
              autoFocus
              placeholder={isColor ? 'Type color name or #hex...' : `Type custom ${label}...`}
              value={customInput}
              onChange={e => setCustomInput(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (customInput.trim()) {
                    onChange(customInput.trim(), isColor ? (/^#[0-9a-f]{6}$/i.test(customInput.trim()) ? customInput.trim() : colorPickerHex) : null);
                    setCustomInput('');
                    setShowInput(false);
                  }
                }
                if (e.key === 'Escape') { setShowInput(false); setCustomInput(''); }
              }}
              className="text-xs font-medium focus:outline-none bg-transparent w-36 text-neutral-800"
            />
            <button
              type="button"
              onClick={() => {
                if (customInput.trim()) { onChange(customInput.trim(), isColor ? (/^#[0-9a-f]{6}$/i.test(customInput.trim()) ? customInput.trim() : colorPickerHex) : null); setCustomInput(''); }
                setShowInput(false);
              }}
              className="text-emerald-700 text-xs font-bold hover:text-emerald-900"
            >
              Set
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setCustomInput(value || '');
              setColorPickerHex(colorHex || (/^#[0-9a-f]{6}$/i.test(value) ? value : '#e53e3e'));
              setShowInput(true);
            }}
            className="border-2 border-dashed border-emerald-500 text-emerald-600 bg-emerald-50/40 hover:bg-emerald-50 text-xs font-bold px-3 py-1.5 rounded-full transition-colors flex items-center gap-1 cursor-pointer"
          >
            <Plus size={14} /> Add {label}
          </button>
        )}

        {/* Preset chips */}
        {presets.map(chip => {
          const isSelected = value === chip;
          const isAlreadyAdded = existingSet.has(String(chip).trim().toLowerCase());
          const savedHex = isColor ? existingColorHexMap[String(chip).trim().toLowerCase()] : null;
          return (
            <button
              key={chip}
              type="button"
              onClick={() => toggleValue(chip)}
              title={isAlreadyAdded ? `Already used in this product's variants` : undefined}
              className={`text-xs font-medium px-3.5 py-1.5 rounded-full border transition-all cursor-pointer flex items-center gap-1.5 ${
                isSelected
                  ? 'border-2 border-emerald-500 bg-emerald-50 text-emerald-950 font-bold shadow-sm'
                  : isAlreadyAdded
                    ? 'border-[#1a175a]/35 bg-[#1a175a]/[0.05] hover:bg-[#1a175a]/[0.1] text-[#1a175a] font-semibold'
                    : 'border-neutral-200 bg-white hover:bg-neutral-100 text-neutral-700'
              }`}
            >
              {isColor && (
                <span
                  className="w-3.5 h-3.5 rounded-full border border-neutral-300 shadow-sm flex-shrink-0 inline-block"
                  style={{ background: (isSelected && colorHex) || savedHex || resolveColor(chip) }}
                />
              )}
              <span>{chip}</span>
              {isAlreadyAdded && !isSelected && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#1a175a]/60 shrink-0" />
              )}
            </button>
          );
        })}

        {/* Custom typed chip — shows if value not in presets */}
        {value && !presets.includes(value) && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="text-xs font-bold px-3 py-1.5 rounded-full border-2 border-emerald-500 bg-emerald-50 text-emerald-950 flex items-center gap-1.5 shadow-sm"
          >
            {isColor && (
              <span
                className="w-3.5 h-3.5 rounded-full border border-neutral-300 shadow-sm flex-shrink-0 inline-block"
                style={{ background: colorHex || resolveColor(value) }}
              />
            )}
            <span>{value}</span>
            <X size={12} className="text-emerald-700 hover:text-red-600 ml-0.5" />
          </button>
        )}
      </div>

      {!value && (
        <p className="text-[11px] text-red-400 italic">Select or type a value above</p>
      )}
    </div>
  );
};


// Keys on a product's attributes that describe the product (shop filters, badge, colour
// list...) and are not variant options.
const NON_OPTION_KEYS = ['badge', 'colors', 'features', 'filters', 'sizes', 'fabric', 'occasion'];

const readAttributes = (raw) => {
  if (typeof raw === 'string') {
    try { return JSON.parse(raw) || {}; } catch { return {}; }
  }
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
};

const isOptionKey = (key, value) =>
  String(key || '').trim() !== '' &&
  !NON_OPTION_KEYS.includes(String(key).trim()) &&
  !(value !== null && typeof value === 'object');

const blockNegativeKeys = (e) => {
  if (['-', '+', 'e', 'E', '.'].includes(e.key)) e.preventDefault();
};
const sanitizeNonNegativeInt = (val) => String(val ?? '').replace(/[^\d]/g, '');

const VariantModal = ({ variant, defaultProductId = '', variants = [], onClose, onSave, products, saving = false, uploadProgress = null }) => {
  const isEdit = !!variant;
  const [selectedProductId, setSelectedProductId] = useState(variant?.productId || defaultProductId || '');
  const [sku, setSku] = useState(variant?.sku || '');
  const [price, setPrice] = useState(variant?.price != null ? String(variant.price) : '');
  const [mrp, setMrp] = useState(variant?.mrp != null && Number(variant.mrp) > 0 ? String(variant.mrp) : '');
  const [stock, setStock] = useState(variant?.stock !== undefined ? String(variant?.stock) : '0');
  const [attributes, setAttributes] = useState(variant?.attributes || {});
  const [colorHex, setColorHex] = useState(variant?.colorHex || '');
  
  const [lowStockThreshold, setLowStockThreshold] = useState(variant?.lowStockThreshold !== undefined ? String(variant.lowStockThreshold) : '10');

  const [mainImageFile, setMainImageFile] = useState(null);
  const [mainImagePreview, setMainImagePreview] = useState(variant?.image || '');
  const [customEmbroidery, setCustomEmbroidery] = useState(() => createInitialEmbroideryState(variant?.customEmbroidery || null));
  const [isDraggingMain, setIsDraggingMain] = useState(false);
  const [productDropdownOpen, setProductDropdownOpen] = useState(false);
  const productDropdownRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (productDropdownRef.current && !productDropdownRef.current.contains(e.target)) {
        setProductDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);



  const handlePriceChange = (newPrice) => {
    setPrice(newPrice);

  };

  const handleMrpChange = (newMrp) => {
    setMrp(newMrp);

  };

  // Multi-Image Upload States (Up to 5 Images per Variant)
  const [existingImages, setExistingImages] = useState(() => {
    const mainImg = variant?.image || null;
    const rawImgs = Array.isArray(variant?.images) ? variant.images : (variant?.image ? [variant.image] : []);
    return rawImgs.filter(img => img && img !== mainImg).slice(0, 5);
  });
  const [newImageFiles, setNewImageFiles] = useState([]);
  const [draggedGalleryItem, setDraggedGalleryItem] = useState(null);
  const [dragOverGalleryItem, setDragOverGalleryItem] = useState(null);

  const reorderGalleryList = (list, fromIdx, toIdx) => {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= list.length || toIdx >= list.length) {
      return list;
    }
    const next = [...list];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    return next;
  };

  // Selected Product details
  const selectedProduct = products.find(p => Number(p.id) === Number(selectedProductId));

  // Always use the latest variants list for the selected product (falls back to selectedProduct.variants)
  const productVariants = useMemo(() => {
    const fromAll = (variants || []).filter(v => Number(v.productId) === Number(selectedProductId));
    return fromAll.length > 0 ? fromAll : (selectedProduct?.variants || []);
  }, [variants, selectedProduct, selectedProductId]);

  const existingColorHexMap = useMemo(() => {
    const map = {};
    productVariants.forEach(v => {
      const attrs = readAttributes(v.attributes);
      const colorEntry = Object.entries(attrs).find(([k]) => k.toLowerCase() === 'color');
      const colName = colorEntry?.[1] ? String(colorEntry[1]).trim().toLowerCase() : '';
      if (colName && v.colorHex && !map[colName]) {
        map[colName] = v.colorHex;
      }
    });
    return map;
  }, [productVariants]);

  // Option keys = every option the product's existing variants use (Size, Color...).
  // Only a product with no variants yet falls back to its own attributes, and there
  // the descriptive keys (badge, colors, features, filters...) are not options.
  const optionKeys = useMemo(() => {
    if (!selectedProduct) return [];

    const fromVariants = [];
    productVariants.forEach(v => {
      Object.entries(readAttributes(v.attributes)).forEach(([k, val]) => {
        const key = String(k).trim();
        if (isOptionKey(key, val) && !fromVariants.includes(key)) fromVariants.push(key);
      });
    });
    if (fromVariants.length > 0) return fromVariants;

    if (Array.isArray(selectedProduct.attributes)) {
      return selectedProduct.attributes.map(a => a.optionName || a.name || a.key).filter(Boolean);
    }
    return Object.entries(readAttributes(selectedProduct.attributes))
      .filter(([k, val]) => isOptionKey(k, val))
      .map(([k]) => k.trim());
  }, [selectedProduct, productVariants]);

  // Values already used in this product's existing variants for a given option key
  const getVariantOnlyValues = (key) => {
    const valuesSet = new Set();
    productVariants.forEach(v => {
      const attrs = readAttributes(v.attributes);
      const matched = Object.entries(attrs).find(([k]) => k.toLowerCase() === key.toLowerCase());
      if (matched && matched[1]) {
        valuesSet.add(String(matched[1]).trim());
      }
    });
    return Array.from(valuesSet);
  };

  // Get existing / defined option values for each option key (from Section 4 or existing variants)
  const getExistingValues = (key) => {
    if (!selectedProduct) return [];
    const valuesSet = new Set();
    
    if (selectedProduct.attributes) {
      if (Array.isArray(selectedProduct.attributes)) {
        const item = selectedProduct.attributes.find(a => (a.optionName || a.name || a.key)?.toLowerCase() === key.toLowerCase());
        if (item) {
          const raw = item.optionValue || item.values || item.value || '';
          if (Array.isArray(raw)) raw.forEach(v => valuesSet.add(v));
          else if (typeof raw === 'string') raw.split(',').forEach(v => v.trim() && valuesSet.add(v.trim()));
        }
      } else if (typeof selectedProduct.attributes === 'object') {
        const matchedEntry = Object.entries(selectedProduct.attributes).find(
          ([k]) => k.toLowerCase() === key.toLowerCase()
        );
        const raw = matchedEntry ? matchedEntry[1] : undefined;
        if (Array.isArray(raw)) raw.forEach(v => valuesSet.add(v));
        else if (typeof raw === 'string') raw.split(',').forEach(v => v.trim() && valuesSet.add(v.trim()));
      }
    }

    getVariantOnlyValues(key).forEach(v => valuesSet.add(v));
    return Array.from(valuesSet);
  };

  // Sync attributes with selected product's option keys & auto-generate suggested sequential SKU
  useEffect(() => {
    if (!isEdit && selectedProductId) {
      const nextAttrs = {};
      optionKeys.forEach(k => {
        nextAttrs[k] = '';
      });
      setAttributes(nextAttrs);
      setColorHex('');
      const prodVariants = (variants || selectedProduct?.variants || []).filter(v => Number(v.productId) === Number(selectedProductId));
      const nextNum = prodVariants.length + 1;
      setSku(`SKU-P${selectedProductId}-V${nextNum}`);
    }
  }, [selectedProductId, isEdit, optionKeys, variants]);

  const handleAttributeChange = (key, val) => {
    setAttributes(prev => ({
      ...prev,
      [key]: val
    }));
  };

  const processMainImageFile = async (file) => {
    if (!file) return false;
    const val = await validateImageDimensionsAndSize(file, { maxSizeMB: 5, minWidth: 200, minHeight: 200, requireSquare: false });
    if (!val.isValid) {
      toast.error(val.error);
      return false;
    }
    setMainImageFile(file);
    setMainImagePreview(URL.createObjectURL(file));
    return true;
  };

  const handleMainImageChange = async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      await processMainImageFile(file);
    }
    e.target.value = '';
  };

  const handleMainImageDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingMain(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      await processMainImageFile(file);
    }
  };

  const processMultipleFiles = async (rawFiles) => {
    const validFiles = [];
    for (const file of rawFiles) {
      const val = await validateImageDimensionsAndSize(file, { maxSizeMB: 5, minWidth: 200, minHeight: 200, requireSquare: false });
      if (!val.isValid) {
        toast.error(val.error);
      } else {
        validFiles.push(file);
      }
    }
    if (validFiles.length === 0) return;

    const galleryCount = existingImages.length + newImageFiles.length;
    const remainingSlots = 5 - galleryCount;
    if (remainingSlots <= 0) {
      toast.error('Maximum 5 variant gallery images allowed');
      return;
    }
    const selected = validFiles.slice(0, remainingSlots).map(file => {
      file.preview = URL.createObjectURL(file);
      return file;
    });
    setNewImageFiles(prev => [...prev, ...selected]);
  };

  const handleMultipleFilesSelect = async (e) => {
    const rawFiles = Array.from(e.target.files || []);
    if (rawFiles.length > 0) {
      await processMultipleFiles(rawFiles);
    }
    e.target.value = '';
  };

  const removeExistingImage = (idx) => {
    setExistingImages(prev => prev.filter((_, i) => i !== idx));
  };

  const removeNewFile = (idx) => {
    setNewImageFiles(prev => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!selectedProductId) {
      toast.error('Please select a product');
      return;
    }

    // Verify all required option types have values
    for (const key of optionKeys) {
      if (!attributes[key] || attributes[key].trim() === '') {
        toast.error(`Please provide a value for option "${key}"`);
        return;
      }
    }

    // Check attribute combo conflict for creation and edit
    if (selectedProduct?.variants) {
      const isConflict = selectedProduct.variants.some(v => {
        if (isEdit && Number(v.id) === Number(variant.id)) return false;
        const vAttrs = v.attributes || {};
        return optionKeys.every(k => String(vAttrs[k] || '').trim().toLowerCase() === String(attributes[k] || '').trim().toLowerCase());
      });

      if (isConflict) {
        const comboStr = Object.entries(attributes).map(([k, v]) => `${k}: ${v}`).join(', ');
        toast.error(`Same variant already present! (${comboStr})`);
        return;
      }
    }

    let finalSku = sku ? sku.trim() : '';
    if (!finalSku && selectedProductId) {
      const prodVariants = (variants || selectedProduct?.variants || []).filter(v => Number(v.productId) === Number(selectedProductId));
      finalSku = `SKU-P${selectedProductId}-V${prodVariants.length + 1}`;
    }

    if (!mainImageFile && !mainImagePreview) {
      toast.error('Main Variant Image is required');
      return;
    }

    // Price, MRP and stock rules (the server enforces the same ones)
    const priceNum = String(price).trim() === '' ? NaN : Number(price);
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      toast.error('Selling price must be greater than 0');
      return;
    }
    const mrpText = String(mrp ?? '').trim();
    if (mrpText !== '') {
      const mrpNum = Number(mrpText);
      if (!Number.isFinite(mrpNum) || mrpNum <= 0) {
        toast.error('MRP must be greater than 0, or left empty');
        return;
      }
      if (mrpNum < priceNum) {
        toast.error('MRP cannot be lower than the selling price');
        return;
      }
    }
    const stockNum = String(stock).trim() === '' ? 0 : Number(stock);
    if (!Number.isInteger(stockNum) || stockNum < 0) {
      toast.error('Stock must be a whole number of 0 or more');
      return;
    }
    const thresholdNum = String(lowStockThreshold).trim() === '' ? 10 : Number(lowStockThreshold);
    if (!Number.isInteger(thresholdNum) || thresholdNum < 0) {
      toast.error('Low stock threshold must be a whole number of 0 or more');
      return;
    }

    const fd = new FormData();
    fd.append('productId', selectedProductId);
    fd.append('sku', finalSku);
    fd.append('price', price);
    fd.append('mrp', mrp);
    fd.append('stock', stock);
    fd.append('lowStockThreshold', lowStockThreshold);
    fd.append('attributes', JSON.stringify(attributes));
    fd.append('colorHex', colorHex);
    // Gallery images being kept (the main image is not part of this list)
    fd.append('existingImages', JSON.stringify(existingImages));

    // The main image travels on its own: a new file under "mainImage", or the URL
    // of the one being kept. The gallery can then never replace it.
    if (mainImageFile) {
      fd.append('mainImage', mainImageFile);
    } else if (mainImagePreview && !/^(blob:|data:)/i.test(mainImagePreview)) {
      fd.append('mainImageUrl', mainImagePreview);
    }

    newImageFiles.forEach(file => {
      fd.append('variantImages', file);
    });

    fd.append('customEmbroidery', JSON.stringify(serializeEmbroideryPayload(customEmbroidery)));
    if (customEmbroidery?.top?.file) {
      fd.append('embroideryTopImage', customEmbroidery.top.file);
    }
    if (customEmbroidery?.bottom?.file) {
      fd.append('embroideryBottomImage', customEmbroidery.bottom.file);
    }

    onSave(fd);
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto" {...safeBackdropProps(onClose)}>
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96, y: 10 }}
        className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl border border-neutral-200/80 my-auto"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-200/80 sticky top-0 bg-white/95 backdrop-blur-sm z-10">
          <div>
            <h2 className="font-playfair text-xl font-bold text-neutral-900">{isEdit ? 'Edit Variant' : 'Add Variant'}</h2>
            <p className="text-xs text-neutral-500 font-mono mt-0.5">
              {variant?.product?.name ? `${variant.product.name} ` : ''}
              {variant?.sku ? `• ${variant.sku}` : ''}
            </p>
          </div>
          <button onClick={() => !saving && onClose()} disabled={saving} className="p-2 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 rounded-lg transition-colors disabled:opacity-40" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-6">
          <div className="space-y-4">
            {/* Product selection (read-only in Edit mode) */}
            <div>
              <label className="block text-xs font-semibold text-brand-grey mb-1.5" htmlFor="var-product">Product *</label>
              {isEdit ? (
                <div className="w-full border border-brand-light bg-neutral-50 px-3 py-2 text-sm text-brand-grey font-medium rounded-md">
                  {variant.product?.name}
                </div>
              ) : (
                <div ref={productDropdownRef} className="relative">
                  <button
                    id="var-product"
                    type="button"
                    onClick={() => setProductDropdownOpen(prev => !prev)}
                    className="w-full border border-brand-light bg-white px-3 py-2 text-sm text-left flex items-center justify-between gap-2 focus:outline-none focus:border-[#1a175a] transition-colors rounded-md cursor-pointer"
                  >
                    <span className={`truncate ${selectedProduct ? 'text-neutral-900 font-medium' : 'text-neutral-400'}`}>
                      {selectedProduct ? selectedProduct.name : 'Select Product'}
                    </span>
                    <ChevronDown size={15} className={`text-neutral-400 shrink-0 transition-transform ${productDropdownOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {productDropdownOpen && (
                    <div className="absolute left-0 right-0 mt-1 bg-white border border-neutral-200 rounded-lg shadow-xl z-40 max-h-56 overflow-y-auto py-1">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedProductId('');
                          setProductDropdownOpen(false);
                        }}
                        className={`w-full text-left px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                          !selectedProductId ? 'bg-[#1a175a] text-white font-semibold' : 'text-neutral-500 hover:bg-neutral-100'
                        }`}
                      >
                        Select Product
                      </button>
                      {products.map(p => {
                        const active = Number(selectedProductId) === Number(p.id);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setSelectedProductId(String(p.id));
                              setProductDropdownOpen(false);
                            }}
                            className={`w-full text-left px-3 py-1.5 text-xs transition-colors cursor-pointer truncate ${
                              active ? 'bg-[#1a175a] text-white font-semibold' : 'text-neutral-800 hover:bg-neutral-100'
                            }`}
                          >
                            {p.name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Dynamic Attributes / Option Types inputs */}
            {selectedProductId && (
              <div className="border border-brand-light p-4 bg-neutral-50/50 rounded-lg space-y-4">
                {/* Section header with Copy icon */}
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold text-[#1a175a] uppercase tracking-wider">Configure Product Option Attributes</h3>
                    <p className="text-[11px] text-neutral-500 mt-0.5">Select pre-determined options or type custom specs.</p>
                  </div>
                  {/* Copy icon — always visible if product has at least 1 existing variant */}
                  {productVariants.length > 0 && (() => {
                    // find the first existing variant (exclude current edit variant)
                    const sourceVariant = isEdit
                      ? (productVariants.find(v => Number(v.id) !== Number(variant?.id)) || productVariants[0])
                      : productVariants[0];
                    if (!sourceVariant?.attributes) return null;
                    return (
                      <button
                        type="button"
                        title="Copy values from first existing variant"
                        onClick={() => {
                          const copied = {};
                          optionKeys.forEach(k => { copied[k] = sourceVariant.attributes[k] || ''; });
                          setAttributes(copied);
                          setColorHex(sourceVariant.colorHex || '');
                          toast.success('Variant values copied!');
                        }}
                        className="flex items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-[#1a175a] border border-neutral-200 hover:border-[#1a175a] px-2.5 py-1.5 rounded-lg transition-colors bg-white shadow-sm"
                      >
                        <Copy size={13} /> Copy Existing
                      </button>
                    );
                  })()}
                </div>

                {optionKeys.length === 0 ? (
                  <p className="text-xs text-brand-grey italic">
                    This product does not have custom option types defined in Section 4.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {optionKeys.map(key => {
                      return (
                        <VariantAttributeChips
                          key={`${selectedProductId}-${key}`}
                          label={key}
                          value={attributes[key] || ''}
                          colorHex={key.toLowerCase() === 'color' ? colorHex : null}
                          onChange={(val, hex) => {
                            handleAttributeChange(key, val);
                            if (key.toLowerCase() === 'color') setColorHex(hex || '');
                          }}
                          suggestions={getExistingValues(key)}
                          existingValues={getVariantOnlyValues(key)}
                          existingColorHexMap={existingColorHexMap}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* 1. Identification & Location */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* SKU Code Input */}
              <div>
                <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-1.5" htmlFor="var-sku">
                  SKU Code *
                </label>
                <input
                  id="var-sku"
                  type="text"
                  required
                  value={sku}
                  onChange={e => setSku(e.target.value)}
                  placeholder="e.g. SKU-P104-V1"
                  className="w-full border border-neutral-300 focus:border-[#1a175a] focus:ring-2 focus:ring-[#1a175a]/15 px-3.5 py-2.5 text-sm rounded-lg font-mono uppercase bg-white text-neutral-900 transition-all outline-none"
                />
              </div>


            </div>

            {/* 2. Pricing Section (INR Only) */}
            <div className="rounded-xl border border-neutral-200/90 bg-neutral-50/60 p-4 space-y-4">
              <div className="flex items-center gap-2 pb-2.5 border-b border-neutral-200/70">
                <span className="w-2 h-2 rounded-full bg-[#1a175a] animate-pulse" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-800">
                  Pricing (INR ₹)
                </h4>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Selling Price (₹) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-neutral-700" htmlFor="var-price">
                      Selling Price (₹) *
                    </label>
                    <span className="text-[10px] font-semibold text-neutral-400 uppercase tracking-wider">INR • Base</span>
                  </div>
                  <div className="relative rounded-lg shadow-sm">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                      <span className="text-neutral-500 font-bold text-sm">₹</span>
                    </div>
                    <input
                      id="var-price"
                      type="number"
                      step="1"
                      min="1"
                      required
                      value={price}
                      onKeyDown={blockNegativeKeys}
                      onChange={e => setPrice(sanitizeNonNegativeInt(e.target.value))}
                      placeholder="0"
                      className="w-full pl-8 pr-3 py-2.5 text-sm font-semibold text-neutral-900 bg-white border border-neutral-300 rounded-lg focus:outline-none focus:border-[#1a175a] focus:ring-2 focus:ring-[#1a175a]/15 transition-all"
                    />
                  </div>
                  <p className="text-[10px] text-neutral-400">Customer price in INR</p>
                </div>

                {/* MRP (₹) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-neutral-700" htmlFor="var-mrp">
                      MRP / Compare Price (₹)
                    </label>
                    <span className="text-[10px] font-semibold text-neutral-400 uppercase tracking-wider">INR • Strikethrough</span>
                  </div>
                  <div className="relative rounded-lg shadow-sm">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                      <span className="text-neutral-500 font-bold text-sm">₹</span>
                    </div>
                    <input
                      id="var-mrp"
                      type="number"
                      step="1"
                      min="1"
                      value={mrp}
                      onKeyDown={blockNegativeKeys}
                      onChange={e => setMrp(sanitizeNonNegativeInt(e.target.value))}
                      placeholder="0"
                      className="w-full pl-8 pr-3 py-2.5 text-sm font-semibold text-neutral-900 bg-white border border-neutral-300 rounded-lg focus:outline-none focus:border-[#1a175a] focus:ring-2 focus:ring-[#1a175a]/15 transition-all"
                    />
                  </div>
                  <p className="text-[10px] text-neutral-400">Original price before discount</p>
                </div>
              </div>
            </div>

            {/* 3. Inventory Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider" htmlFor="var-stock">
                    Stock Quantity *
                  </label>
                  {Number(stock) > 0 ? (
                    <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">In Stock</span>
                  ) : (
                    <span className="text-[10px] font-semibold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded-full">Out of Stock</span>
                  )}
                </div>
                <input
                  id="var-stock"
                  type="number"
                  min="0"
                  step="1"
                  required
                  value={stock}
                  onKeyDown={blockNegativeKeys}
                  onChange={e => setStock(sanitizeNonNegativeInt(e.target.value))}
                  placeholder="0"
                  className="w-full border border-neutral-300 focus:border-[#1a175a] focus:ring-2 focus:ring-[#1a175a]/15 px-3.5 py-2.5 text-sm font-semibold rounded-lg bg-white text-neutral-900 transition-all outline-none"
                />
                <p className="text-[10px] text-neutral-400 mt-1">Available inventory units</p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider" htmlFor="var-threshold">
                    Low Stock Threshold
                  </label>
                  <span className="text-[10px] text-neutral-400 font-mono">Default: 10</span>
                </div>
                <input
                  id="var-threshold"
                  type="number"
                  min="0"
                  step="1"
                  value={lowStockThreshold}
                  onKeyDown={blockNegativeKeys}
                  onChange={e => setLowStockThreshold(sanitizeNonNegativeInt(e.target.value))}
                  placeholder="10"
                  className="w-full border border-neutral-300 focus:border-[#1a175a] focus:ring-2 focus:ring-[#1a175a]/15 px-3.5 py-2.5 text-sm font-semibold rounded-lg bg-white text-neutral-900 transition-all outline-none"
                />
                <p className="text-[10px] text-neutral-400 mt-1">Alerts when inventory falls below this</p>
              </div>
            </div>

            {/* Main Variant Image Input (Dashed Dropzone & Rounded Preview Card) */}
            <div className="pt-2 border-t border-neutral-200 space-y-1.5">
              <label className="block text-xs font-semibold text-neutral-700">
                Main Variant Image * • Recommended 400×400px (1:1) • Max: 3MB
              </label>

              {mainImagePreview ? (
                <div className="relative w-28 h-28 border border-neutral-300 rounded-2xl overflow-hidden shadow-md group bg-neutral-900">
                  <img src={getImageUrl(mainImagePreview)} alt="Main Variant" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => {
                      setMainImageFile(null);
                      setMainImagePreview('');
                    }}
                    className="absolute top-2 right-2 bg-black/80 hover:bg-red-600 text-white p-1 rounded-full shadow-lg transition-colors"
                    title="Remove Main Image"
                  >
                    <X size={14} />
                  </button>
                </div>
              ) : (
                <label
                  onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setIsDraggingMain(true); }}
                  onDragEnter={(e) => { e.preventDefault(); e.stopPropagation(); setIsDraggingMain(true); }}
                  onDragLeave={(e) => { e.preventDefault(); e.stopPropagation(); setIsDraggingMain(false); }}
                  onDrop={handleMainImageDrop}
                  className={`border-2 border-dashed ${isDraggingMain ? 'border-[#1a175a] bg-blue-50/60 ring-2 ring-[#1a175a]/30' : 'border-neutral-300 hover:border-[#1a175a] bg-white hover:bg-neutral-50/50'} rounded-xl p-6 flex flex-col items-center justify-center cursor-pointer transition-all group`}
                >
                  <div className="flex items-center gap-1.5 text-xs text-neutral-500 font-medium group-hover:text-neutral-800">
                    <Camera size={16} className={`text-neutral-400 group-hover:text-[#1a175a] transition-transform ${isDraggingMain ? 'text-[#1a175a] scale-125' : ''}`} />
                    <span>Click to <strong>browse</strong> or <strong>drag & drop</strong></span>
                  </div>
                  <span className="text-[10px] text-neutral-400 mt-1">Supports JPG, PNG, WebP up to 5MB</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleMainImageChange} className="hidden" />
                </label>
              )}
            </div>

            {/* Variant Gallery (Up to 5 Images) */}
            <div className="pt-2 border-t border-neutral-200 space-y-2">
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <label className="block text-xs font-bold text-neutral-800">Variant Gallery (Max 5 Images)</label>
                  <span className="text-[11px] text-neutral-400 font-normal">Drag to reorder</span>
                </div>
                <span className="text-xs font-mono font-semibold text-[#1a175a] bg-[#1a175a]/10 px-2 py-0.5 rounded">
                  {existingImages.length + newImageFiles.length} / 5
                </span>
              </div>

              <div className="grid grid-cols-5 gap-3">
                {existingImages.map((imgUrl, idx) => {
                  const isDragging = draggedGalleryItem && !draggedGalleryItem.isNew && draggedGalleryItem.index === idx;
                  const isDragOver = dragOverGalleryItem && !dragOverGalleryItem.isNew && dragOverGalleryItem.index === idx && !isDragging;
                  return (
                    <div
                      key={`existing-${imgUrl}-${idx}`}
                      draggable
                      onDragStart={(e) => {
                        e.stopPropagation();
                        e.dataTransfer.effectAllowed = 'move';
                        setDraggedGalleryItem({ isNew: false, index: idx });
                      }}
                      onDragOver={(e) => {
                        if (!draggedGalleryItem || draggedGalleryItem.isNew) return;
                        e.preventDefault();
                        e.stopPropagation();
                        e.dataTransfer.dropEffect = 'move';
                        if (!dragOverGalleryItem || dragOverGalleryItem.isNew || dragOverGalleryItem.index !== idx) {
                          setDragOverGalleryItem({ isNew: false, index: idx });
                        }
                      }}
                      onDragLeave={(e) => {
                        e.stopPropagation();
                        if (dragOverGalleryItem && !dragOverGalleryItem.isNew && dragOverGalleryItem.index === idx) {
                          setDragOverGalleryItem(null);
                        }
                      }}
                      onDrop={(e) => {
                        if (!draggedGalleryItem || draggedGalleryItem.isNew) return;
                        e.preventDefault();
                        e.stopPropagation();
                        const fromIdx = draggedGalleryItem.index;
                        setExistingImages((prev) => reorderGalleryList(prev, fromIdx, idx));
                        setDraggedGalleryItem(null);
                        setDragOverGalleryItem(null);
                      }}
                      onDragEnd={() => {
                        setDraggedGalleryItem(null);
                        setDragOverGalleryItem(null);
                      }}
                      title="Drag to reorder"
                      className={`relative aspect-square border rounded-md overflow-hidden bg-neutral-100 shadow-sm cursor-grab active:cursor-grabbing transition-all ${
                        isDragging
                          ? 'opacity-40 scale-95 border-[#1a175a]'
                          : isDragOver
                          ? 'ring-2 ring-[#1a175a] border-[#1a175a] scale-[1.03]'
                          : 'border-neutral-300'
                      }`}
                    >
                      <img src={getImageUrl(imgUrl)} alt={`Variant ${idx + 1}`} className="w-full h-full object-cover pointer-events-none" />
                      <span className="absolute top-1 left-1 bg-black/70 text-white text-[9px] font-bold px-1.5 py-0.5 rounded pointer-events-none">
                        #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeExistingImage(idx)}
                        className="absolute top-1 right-1 p-1 bg-red-600 text-white rounded-full opacity-90 hover:opacity-100 shadow"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  );
                })}

                {newImageFiles.map((file, idx) => {
                  const globalPos = existingImages.length + idx + 1;
                  const isDragging = draggedGalleryItem && draggedGalleryItem.isNew && draggedGalleryItem.index === idx;
                  const isDragOver = dragOverGalleryItem && dragOverGalleryItem.isNew && dragOverGalleryItem.index === idx && !isDragging;
                  return (
                    <div
                      key={`new-${idx}`}
                      draggable
                      onDragStart={(e) => {
                        e.stopPropagation();
                        e.dataTransfer.effectAllowed = 'move';
                        setDraggedGalleryItem({ isNew: true, index: idx });
                      }}
                      onDragOver={(e) => {
                        if (!draggedGalleryItem || !draggedGalleryItem.isNew) return;
                        e.preventDefault();
                        e.stopPropagation();
                        e.dataTransfer.dropEffect = 'move';
                        if (!dragOverGalleryItem || !dragOverGalleryItem.isNew || dragOverGalleryItem.index !== idx) {
                          setDragOverGalleryItem({ isNew: true, index: idx });
                        }
                      }}
                      onDragLeave={(e) => {
                        e.stopPropagation();
                        if (dragOverGalleryItem && dragOverGalleryItem.isNew && dragOverGalleryItem.index === idx) {
                          setDragOverGalleryItem(null);
                        }
                      }}
                      onDrop={(e) => {
                        if (!draggedGalleryItem || !draggedGalleryItem.isNew) return;
                        e.preventDefault();
                        e.stopPropagation();
                        const fromIdx = draggedGalleryItem.index;
                        setNewImageFiles((prev) => reorderGalleryList(prev, fromIdx, idx));
                        setDraggedGalleryItem(null);
                        setDragOverGalleryItem(null);
                      }}
                      onDragEnd={() => {
                        setDraggedGalleryItem(null);
                        setDragOverGalleryItem(null);
                      }}
                      title="Drag to reorder"
                      className={`relative aspect-square border-2 rounded-md overflow-hidden bg-neutral-100 shadow-sm cursor-grab active:cursor-grabbing transition-all ${
                        isDragging
                          ? 'opacity-40 scale-95 border-[#1a175a]'
                          : isDragOver
                          ? 'ring-2 ring-[#1a175a] border-[#1a175a] scale-[1.03]'
                          : 'border-[#1a175a]/60'
                      }`}
                    >
                      <img src={file.preview} alt={`Upload ${globalPos}`} className="w-full h-full object-cover pointer-events-none" />
                      <span className="absolute top-1 left-1 bg-[#1a175a] text-white text-[9px] font-bold px-1.5 py-0.5 rounded pointer-events-none">
                        #{globalPos}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeNewFile(idx)}
                        className="absolute top-1 right-1 p-1 bg-red-600 text-white rounded-full opacity-90 hover:opacity-100 shadow"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  );
                })}

                {existingImages.length + newImageFiles.length < 5 && (
                  <label
                    onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                    onDragEnter={(e) => { e.preventDefault(); e.stopPropagation(); }}
                    onDrop={async (e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const files = Array.from(e.dataTransfer?.files || []);
                      if (files.length > 0) {
                        await processMultipleFiles(files);
                      }
                    }}
                    className="aspect-square border-2 border-dashed border-neutral-300 hover:border-[#1a175a] flex flex-col items-center justify-center text-neutral-400 hover:text-[#1a175a] cursor-pointer rounded-md bg-neutral-50 transition-colors"
                    title="Click to browse or drop images here"
                  >
                    <Plus size={20} />
                    <span className="text-[10px] font-semibold mt-1">Add Photo</span>
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={handleMultipleFilesSelect}
                    />
                  </label>
                )}
              </div>
            </div>

            {/* Variant-Wise Custom Embroidery */}
            <VariantEmbroiderySection
              value={customEmbroidery}
              onChange={setCustomEmbroidery}
              productEmbroideryAllowed={selectedProduct?.isEmbroideryAvailable !== false}
            />
          </div>

          <div className="flex gap-3 pt-6 border-t border-brand-light">
            <button type="button" onClick={onClose} disabled={saving} className="w-full border border-brand-light py-3 font-semibold text-xs tracking-wider uppercase text-neutral-800 hover:bg-neutral-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">Cancel</button>
            <button type="submit" disabled={saving} className="w-full bg-neutral-950 text-white hover:bg-neutral-800 py-3 font-semibold text-xs tracking-wider uppercase transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2">
              {saving ? (
                <>
                  <RefreshCw size={14} className="animate-spin" />
                  {uploadProgress !== null && uploadProgress > 0 ? `${uploadProgress}%` : (isEdit ? 'Updating...' : 'Saving...')}
                </>
              ) : (
                isEdit ? 'Update Variant' : 'Save Variant'
              )}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};

const VariantsAdminPage = () => {
  const [variants, setVariants] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [defaultProductId, setDefaultProductId] = useState('');
  const [expandedProducts, setExpandedProducts] = useState({});
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);

  const fetchInitialData = async () => {
    setLoading(true);
    try {
      const [vRes, pRes, wRes] = await Promise.all([
        api.get('/variants'),
        api.get('/products?limit=1000&admin=true'),
      ]);
      setVariants(vRes.data.variants || []);
      setProducts(pRes.data.products || []);
    } catch (err) {
      toast.error('Failed to load variants database');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInitialData();
  }, []);

  const handleSave = async (formData) => {
    setSaving(true);
    setUploadProgress(0);
    try {
      const config = {
        onUploadProgress: (pe) => {
          if (pe.total) {
            setUploadProgress(Math.round((pe.loaded / pe.total) * 100));
          }
        },
      };
      if (editing) {
        await api.put(`/variants/update/${editing.id}`, formData, config);
        toast.success('Variant updated successfully');
      } else {
        await api.post('/variants/add', formData, config);
        toast.success('Variant created successfully');
      }
      setModalOpen(false);
      setEditing(null);
      fetchInitialData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save variant');
    } finally {
      setSaving(false);
      setUploadProgress(null);
    }
  };

  const executeDelete = async (id) => {
    try {
      const res = await api.delete(`/variants/${id}`);
      const data = res.data;

      if (data.cascadeDeletedProduct) {
        toast.success(`Last variant deleted — product has been removed from the catalog.`);
      } else {
        toast.success('Variant deleted. Product default updated to next available variant.');
      }

      fetchInitialData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete variant');
    }
  };

  const handleDelete = (id) => {
    const targetVar = variants.find(v => Number(v.id) === Number(id));

    // Count how many variants this product has (using local state for UI context)
    const prodVariants = targetVar
      ? variants.filter(v => Number(v.productId) === Number(targetVar.productId))
      : [];

    const isLastVariant = prodVariants.length <= 1;
    const productName = targetVar?.product?.name || 'this product';
    const variantSku = targetVar?.sku || 'this variant';

    // ── CASE: Last remaining variant → cascade warning ───────────────────────
    if (isLastVariant) {
      toast((t) => (
        <div className="flex flex-col items-center text-center gap-2 p-1 bg-white">
          <p className="text-sm font-semibold text-neutral-800">Delete Last Variant?</p>
          <p className="text-xs text-neutral-600 max-w-xs leading-relaxed">
            This is the last variant of <strong className="text-neutral-900 font-semibold">{productName}</strong>.
            <br />
            Deleting it will permanently remove the entire product.
          </p>
          <div className="flex justify-center items-center gap-3 mt-2 w-full">
            <button
              onClick={() => { toast.dismiss(t.id); executeDelete(id); }}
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
      ), { duration: 6000, position: 'top-center' });
      return;
    }

    // ── CASE: Multiple variants exist → standard confirmation ─────────────────
    toast((t) => (
      <div className="flex flex-col items-center text-center gap-2 p-1">
        <p className="text-sm font-semibold text-neutral-800">Confirm Deletion</p>
        <p className="text-xs text-neutral-600 max-w-xs">
          Delete variant <strong>{variantSku}</strong>? The product's default variant will automatically update to the next available option.
        </p>
        <div className="flex justify-center items-center gap-3 mt-2 w-full">
          <button
            onClick={() => { toast.dismiss(t.id); executeDelete(id); }}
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
    ), { duration: 6000, position: 'top-center' });
  };

  // Filter variants based on search (product name or SKU) and product selection
  const filteredVariants = useMemo(() => {
    const q = search.trim().toLowerCase();
    return variants.filter(v => {
      if (!q) return true;
      return (
        v.sku?.toLowerCase().includes(q) ||
        v.product?.name?.toLowerCase().includes(q)
      );
    });
  }, [variants, search]);

  // Group filtered variants by parent product
  const groupedProducts = useMemo(() => {
    const map = new Map();
    filteredVariants.forEach(v => {
      const pid = String(v.productId || 'unassigned');
      if (!map.has(pid)) {
        const prodObj = v.product || products.find(p => String(p.id) === pid) || {};
        map.set(pid, {
          productId: v.productId,
          productName: prodObj.name || 'Unnamed Product',
          categoryName: prodObj.category?.name || prodObj.subcategory?.name || '',
          productImage: prodObj.defaultProductImage || prodObj.images?.[0] || v.image || '',
          variants: [],
          totalStock: 0,
        });
      }
      const group = map.get(pid);
      group.variants.push(v);
      group.totalStock += Number(v.stock || 0);
    });
    return Array.from(map.values());
  }, [filteredVariants, products]);

  // Summary stats across all variants
  const summaryStats = useMemo(() => {
    const uniqueProducts = new Set(variants.map(v => v.productId).filter(Boolean)).size;
    let lowStock = 0;
    let outOfStock = 0;
    variants.forEach(v => {
      const st = Number(v.stock || 0);
      const thresh = Number(v.lowStockThreshold ?? 5);
      if (st <= 0) outOfStock++;
      else if (st <= thresh) lowStock++;
    });
    return { uniqueProducts, totalVariants: variants.length, lowStock, outOfStock };
  }, [variants]);

  const totalPages = Math.max(1, Math.ceil(groupedProducts.length / limit));

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [totalPages, page]);

  const paginatedGroups = useMemo(() => {
    const startIndex = (page - 1) * limit;
    return groupedProducts.slice(startIndex, startIndex + limit);
  }, [groupedProducts, page, limit]);

  const toggleGroup = (pid) => {
    const key = String(pid);
    setExpandedProducts(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const { admin } = useSelector((s) => s.auth);
  const canAddVariant = checkPermission(admin, 'add_variant');
  const canEditVariant = checkPermission(admin, 'edit_variant');
  const canDeleteVariant = checkPermission(admin, 'delete_variant');
  const canShowActions = canEditVariant || canDeleteVariant;

  return (
    <AdminLayout title="Variants">
      {canAddVariant && (
        <div className="mb-5 flex justify-end">
          <button onClick={() => { setEditing(null); setDefaultProductId(''); setModalOpen(true); }} className="btn-primary flex items-center gap-2 whitespace-nowrap">
            <Plus size={16} /> Add Variant
          </button>
        </div>
      )}

      {/* 4 Summary Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-xl border border-brand-light p-4 shadow-2xs flex items-start justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-brand-grey">Products with Variants</p>
            <p className="text-2xl font-bold text-brand-text mt-1 tabular-nums">{summaryStats.uniqueProducts}</p>
          </div>
          <Layers size={18} className="text-[#1a175a]" />
        </div>
        <div className="bg-white rounded-xl border border-brand-light p-4 shadow-2xs flex items-start justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-brand-grey">Total Variants</p>
            <p className="text-2xl font-bold text-brand-text mt-1 tabular-nums">{summaryStats.totalVariants}</p>
          </div>
          <Box size={18} className="text-[#1a175a]" />
        </div>
        <div className="bg-white rounded-xl border border-brand-light p-4 shadow-2xs flex items-start justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-brand-grey">Low Stock</p>
            <p className="text-2xl font-bold text-orange-600 mt-1 tabular-nums">{summaryStats.lowStock}</p>
          </div>
          <AlertTriangle size={18} className="text-orange-500" />
        </div>
        <div className="bg-white rounded-xl border border-brand-light p-4 shadow-2xs flex items-start justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-brand-grey">Out of Stock</p>
            <p className="text-2xl font-bold text-red-600 mt-1 tabular-nums">{summaryStats.outOfStock}</p>
          </div>
          <XCircle size={18} className="text-red-500" />
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-brand-light overflow-hidden">
        <PaginationTop
          search={search}
          onSearchChange={(s) => { setSearch(s); setPage(1); }}
          searchPlaceholder="Search SKU or Product..."
          currentPage={page}
          totalItems={groupedProducts.length}
          limit={limit}
          onLimitChange={(l) => { setLimit(l); setPage(1); }}
        />

        <div className="p-3 sm:p-4 space-y-3 bg-slate-50/40">
          {loading ? (
            <div className="space-y-3">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="skeleton h-14 w-full rounded-xl" />
              ))}
            </div>
          ) : groupedProducts.length === 0 ? (
            <div className="px-4 py-12 text-center text-brand-grey italic text-sm bg-white rounded-xl border border-neutral-200">
              No variants found matching criteria
            </div>
          ) : (
            paginatedGroups.map(group => {
              const isExpanded = Boolean(expandedProducts[String(group.productId)] || search.trim());
              return (
                <div
                  key={group.productId || group.productName}
                  className={`rounded-xl border bg-white overflow-hidden transition-all ${
                    isExpanded
                      ? 'border-[#1a175a]/45 shadow-sm'
                      : 'border-neutral-200/90 hover:border-[#1a175a]/30'
                  }`}
                >
                  {/* Parent Product Header Row */}
                  <div
                    onClick={() => toggleGroup(group.productId)}
                    className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 cursor-pointer transition-colors ${
                      isExpanded
                        ? 'bg-[#1a175a]/[0.05] border-b border-[#1a175a]/15'
                        : 'hover:bg-neutral-50/80'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); toggleGroup(group.productId); }}
                        aria-expanded={isExpanded}
                        className={`w-7 h-7 flex items-center justify-center rounded-full transition-colors ${
                          isExpanded
                            ? 'bg-[#1a175a]/12 text-[#1a175a]'
                            : 'text-brand-grey hover:bg-neutral-100 hover:text-[#1a175a]'
                        }`}
                      >
                        {isExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                      </button>
                      <img
                        src={getImageUrl(group.productImage) || 'https://images.unsplash.com/photo-1469334031218-e382a71b716b?w=80'}
                        alt={group.productName}
                        className="w-10 h-10 object-cover rounded-lg border border-neutral-200 shrink-0 bg-white"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-brand-text truncate">{group.productName}</p>
                        <p className="text-xs text-brand-grey">
                          {group.categoryName ? `${group.categoryName} · ` : ''}Stock: {group.totalStock}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5" onClick={(e) => e.stopPropagation()}>
                      {canAddVariant && (
                        <button
                          type="button"
                          onClick={() => { setEditing(null); setDefaultProductId(group.productId); setModalOpen(true); }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-brand-text bg-white border border-neutral-200 hover:border-[#1a175a] hover:text-[#1a175a] rounded-lg transition-colors"
                        >
                          <Plus size={13} /> Add
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleGroup(group.productId)}
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg transition-colors ${
                          isExpanded
                            ? 'text-[#1a175a] bg-[#1a175a]/10'
                            : 'text-neutral-600 hover:text-[#1a175a] hover:bg-neutral-100'
                        }`}
                      >
                        <span>{group.variants.length} {group.variants.length === 1 ? 'variant' : 'variants'}</span>
                        {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      </button>
                    </div>
                  </div>

                  {/* Expanded Variants Sub-Table */}
                  {isExpanded && (
                    <div className="overflow-x-auto bg-white">
                      <table className="w-full text-sm" aria-label={`Variants for ${group.productName}`}>
                        <thead>
                          <tr className="bg-neutral-50/90 border-b border-neutral-200/80 text-left">
                            <th className="px-4 py-2.5 text-[11px] font-bold text-neutral-500 uppercase tracking-wider w-10">#</th>
                            <th className="px-4 py-2.5 text-[11px] font-bold text-neutral-500 uppercase tracking-wider">Image</th>
                            <th className="px-4 py-2.5 text-[11px] font-bold text-neutral-500 uppercase tracking-wider">SKU</th>
                            <th className="px-4 py-2.5 text-[11px] font-bold text-neutral-500 uppercase tracking-wider">Variant Attributes</th>
                            <th className="px-4 py-2.5 text-[11px] font-bold text-neutral-500 uppercase tracking-wider">MRP</th>
                            <th className="px-4 py-2.5 text-[11px] font-bold text-neutral-500 uppercase tracking-wider">Selling Price</th>
                            <th className="px-4 py-2.5 text-[11px] font-bold text-neutral-500 uppercase tracking-wider">Stock</th>
                            {canShowActions && (
                              <th className="px-4 py-2.5 text-[11px] font-bold text-neutral-500 uppercase tracking-wider text-right">Actions</th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-200/70 bg-white">
                          {(() => {
                            const groupOptionKeys = [];
                            group.variants.forEach((gv) => {
                              const attrs = readAttributes(gv.attributes);
                              Object.entries(attrs).forEach(([k, val]) => {
                                const key = String(k).trim();
                                if (
                                  key &&
                                  !['id', 'sku', 'price', 'stock', 'hex', 'colorhex'].includes(key.toLowerCase()) &&
                                  isOptionKey(key, val) &&
                                  !groupOptionKeys.some(existing => existing.toLowerCase() === key.toLowerCase())
                                ) {
                                  groupOptionKeys.push(key);
                                }
                              });
                            });
                            return group.variants.map((variant, vIdx) => {
                            let rawAttrs = variant.attributes;
                            for (let k = 0; k < 4; k++) {
                              if (typeof rawAttrs === 'string') {
                                try { rawAttrs = JSON.parse(rawAttrs); } catch { break; }
                              }
                            }
                            if (Array.isArray(rawAttrs) && rawAttrs.length > 0) rawAttrs = rawAttrs[0];

                            const attrEntries = (rawAttrs && typeof rawAttrs === 'object')
                              ? Object.entries(rawAttrs).filter(
                                  ([k, v]) => v !== undefined && v !== null && v !== '' && !['id', 'sku', 'price', 'stock', 'hex', 'colorhex'].includes(k.toLowerCase())
                                )
                              : [];
                            const fallbackAttrStr = (!attrEntries.length && typeof rawAttrs === 'string' && rawAttrs !== '{}') ? rawAttrs : '';

                            const isLastVariant = group.variants.length <= 1;
                            const mrpNum = Number(variant.mrp || 0);
                            const priceNum = Number(variant.price || 0);
                            const discountPct = mrpNum > priceNum && mrpNum > 0 ? Math.round(((mrpNum - priceNum) / mrpNum) * 100) : 0;

                            let embObj = variant.customEmbroidery;
                            if (typeof embObj === 'string') {
                              try { embObj = JSON.parse(embObj); } catch { embObj = null; }
                            }
                            const embTop = Boolean(embObj?.top?.enabled);
                            const embBottom = Boolean(embObj?.bottom?.enabled);
                            const hasEmbroidery = Boolean(embObj && embObj.enabled && (embTop || embBottom));
                            const embLabel = embTop && embBottom ? 'Top & Bottom' : embTop ? 'Top' : 'Bottom';

                            return (
                              <tr key={variant.id} className="hover:bg-blue-50/40 transition-colors">
                                <td className="px-4 py-3 text-xs text-brand-grey font-mono">{vIdx + 1}</td>
                                <td className="px-4 py-3">
                                  <img
                                    src={getImageUrl(variant.image || group.productImage) || 'https://images.unsplash.com/photo-1469334031218-e382a71b716b?w=80'}
                                    alt={variant.sku}
                                    className="w-10 h-10 object-cover rounded-lg border border-neutral-200 shadow-2xs"
                                  />
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap">
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-neutral-100 border border-neutral-200 font-mono text-xs font-bold text-[#1a175a]">
                                    {variant.sku}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-xs text-brand-text font-medium">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {attrEntries.length > 0 ? (
                                      attrEntries.map(([k, v]) => {
                                        const isColorKey = k.toLowerCase() === 'color' || k.toLowerCase() === 'colour';
                                        return (
                                          <span
                                            key={`${variant.id}-${k}`}
                                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50/90 border border-indigo-200/80 text-[11px] font-semibold text-[#1a175a]"
                                          >
                                            {isColorKey && variant.colorHex && (
                                              <span
                                                className="w-2.5 h-2.5 rounded-full border border-neutral-300 shrink-0"
                                                style={{ backgroundColor: variant.colorHex }}
                                              />
                                            )}
                                            {k.toLowerCase() === 'variant' ? (
                                              <span>{String(v)}</span>
                                            ) : (
                                              <span>
                                                <span className="text-indigo-500 font-medium">{k}:</span>{' '}
                                                <strong className="font-bold text-[#1a175a]">{String(v)}</strong>
                                              </span>
                                            )}
                                          </span>
                                        );
                                      })
                                    ) : fallbackAttrStr ? (
                                      <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-indigo-50/90 border border-indigo-200/80 text-[11px] font-semibold text-[#1a175a]">
                                        {fallbackAttrStr}
                                      </span>
                                    ) : (
                                      <span className="italic text-neutral-400">Default Variant</span>
                                    )}
                                    {hasEmbroidery && (
                                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-[#1a175a] border border-blue-200">
                                        <Scissors size={10} /> Embroidery ({embLabel})
                                      </span>
                                    )}
                                    {groupOptionKeys
                                      .filter((optKey) => !attrEntries.some(([k]) => k.trim().toLowerCase() === optKey.toLowerCase()))
                                      .map((missingKey) => (
                                        <span
                                          key={`${variant.id}-missing-${missingKey}`}
                                          title={`This variant is missing "${missingKey}". Edit variant to set a value.`}
                                          className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200"
                                        >
                                          Missing: {missingKey}
                                        </span>
                                      ))}
                                  </div>
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap text-xs text-brand-grey">
                                  {mrpNum > 0 ? fmt(mrpNum) : '—'}
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-semibold text-brand-text">{fmt(priceNum)}</span>
                                    {discountPct > 0 && (
                                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                        -{discountPct}%
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap">
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums border ${
                                      variant.stock <= 5
                                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    }`}
                                  >
                                    {variant.stock}
                                  </span>
                                </td>
                                {canShowActions && (
                                  <td className="px-4 py-3">
                                    <div className="flex items-center justify-end gap-2">
                                      {canEditVariant && (
                                        <button onClick={() => { setEditing(variant); setDefaultProductId(''); setModalOpen(true); }} className="p-1.5 text-brand-grey hover:text-[#1a175a] transition-colors" aria-label="Edit">
                                          <Edit2 size={14} />
                                        </button>
                                      )}
                                      {canDeleteVariant && (
                                        <button
                                          onClick={() => handleDelete(variant.id)}
                                          title={isLastVariant ? 'Delete Variant (will also delete product)' : 'Delete Variant'}
                                          className={`p-1.5 transition-colors ${isLastVariant ? 'text-red-400 hover:text-red-600' : 'text-brand-grey hover:text-red-400'}`}
                                          aria-label="Delete"
                                        >
                                          <Trash2 size={14} />
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                )}
                              </tr>
                            );
                          });
                          })()}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        <PaginationBottom
          currentPage={page}
          totalPages={totalPages}
          totalItems={groupedProducts.length}
          limit={limit}
          onPageChange={(p) => setPage(p)}
        />
      </div>

      <AnimatePresence>
        {modalOpen && (
          <VariantModal 
            variant={editing} 
            defaultProductId={defaultProductId}
            variants={variants}
            products={products} 
            onClose={() => { if (!saving) { setModalOpen(false); setEditing(null); setDefaultProductId(''); } }} 
            onSave={handleSave} 
            saving={saving}
            uploadProgress={uploadProgress}
          />
        )}
      </AnimatePresence>
    </AdminLayout>
  );
};

export default VariantsAdminPage;
