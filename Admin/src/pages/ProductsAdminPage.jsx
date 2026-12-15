import { getImageUrl } from '../utils/imageUrl';
import { useEffect, useState, useRef, useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Search, Edit2, Trash2, X, Upload, ChevronLeft, ChevronRight, ChevronDown, Check, Eye, Play, Pause, RotateCw, RefreshCw, Sparkles, Box, ShieldCheck, Tag, Camera, Palette, Ruler, Lightbulb, Layers } from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import Switch from '../components/Switch';
import { PaginationTop, PaginationBottom } from '../components/Pagination';
import { fetchAdminProducts, createProduct, updateProduct, deleteProduct } from '../redux/slices/productsSlice';
import currencyJs from 'currency.js';
import toast from 'react-hot-toast';
import api from '../services/api';
import { checkPermission } from '../utils/rbac';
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
  return lower;
};

const PRESET_OPTION_NAMES = [
  'Size',
  'Color',
  'Pocket Style',
];

const PRESET_VALUES_BY_OPTION = {
  Size: ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', 'FREE SIZE'],
  Color: ['Black', 'White', 'Red', 'Blue', 'Green', 'Gray', 'Navy', 'Pink', 'Gold', 'Brown'],
  'Pocket Style': ['1 Pocket', '2 Pockets', '3 Pockets', '4 Pockets', '5 Pockets', '6 Pockets', '7 Pockets', '8 Pockets', '9 Pockets', '10 Pockets'],
};

const resolvePresetValues = (optName = '') => {
  if (!optName || !String(optName).trim()) return [];
  const raw = String(optName).trim();

  // 1. Direct match
  if (PRESET_VALUES_BY_OPTION[raw]) {
    return PRESET_VALUES_BY_OPTION[raw].slice(0, 8);
  }

  // 2. Case-insensitive exact match
  const lower = raw.toLowerCase();
  for (const [key, val] of Object.entries(PRESET_VALUES_BY_OPTION)) {
    if (key.toLowerCase() === lower) return val.slice(0, 8);
  }

  // 3. Normalized match (strip trailing 's')
  const norm = lower.replace(/s$/, '');
  for (const [key, val] of Object.entries(PRESET_VALUES_BY_OPTION)) {
    if (key.toLowerCase().replace(/s$/, '') === norm) return val.slice(0, 8);
  }

  // 4. Substring match
  for (const [key, val] of Object.entries(PRESET_VALUES_BY_OPTION)) {
    if (lower.includes(key.toLowerCase()) || key.toLowerCase().includes(lower)) return val.slice(0, 8);
  }

  // For unselected or custom unrecognized options, return empty array!
  return [];
};

// ── Custom Searchable Combobox Dropdown for Option Type ─────────────────────
const OptionTypeSelect = ({ value, onChange, usedOptions = [] }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const containerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredPresets = PRESET_OPTION_NAMES.filter(name =>
    name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const isExactPreset = PRESET_OPTION_NAMES.some(
    name => name.toLowerCase() === searchTerm.trim().toLowerCase()
  );

  const handleSelect = (selectedName) => {
    const isUsedByOther = usedOptions.some(
      u => String(u || '').trim().toLowerCase() === String(selectedName || '').trim().toLowerCase() &&
           String(u || '').trim().toLowerCase() !== String(value || '').trim().toLowerCase()
    );
    if (isUsedByOther) {
      toast.error(`Option type '${selectedName}' is already added!`);
      return;
    }
    onChange(selectedName);
    setIsOpen(false);
    setSearchTerm('');
  };

  return (
    <div className="relative w-full" ref={containerRef}>
      {/* Trigger Button matching reference UI */}
      <div
        onClick={() => setIsOpen(prev => !prev)}
        className="w-full border border-neutral-300 px-3 py-2 text-xs rounded-lg bg-white flex items-center justify-between cursor-pointer hover:border-[#1a175a] focus:border-[#1a175a] transition-colors font-medium text-neutral-800 shadow-sm"
      >
        <span className={value ? 'text-neutral-900 font-semibold' : 'text-neutral-400'}>
          {value || 'Select type...'}
        </span>
        <ChevronDown size={14} className={`text-neutral-500 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </div>

      {/* Floating Dropdown Menu */}
      {isOpen && (
        <div className="absolute left-0 top-full mt-1.5 w-full min-w-[220px] bg-white border border-neutral-200 shadow-2xl rounded-xl z-50 p-2.5 space-y-2 animate-in fade-in slide-in-from-top-1 duration-150">
          {/* Search or type custom input box */}
          <input
            type="text"
            autoFocus
            placeholder="Search or type custom..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && searchTerm.trim()) {
                e.preventDefault();
                handleSelect(searchTerm.trim());
              }
            }}
            className="w-full border border-neutral-300 px-3 py-1.5 text-xs rounded-md focus:outline-none focus:border-[#1a175a] bg-neutral-50 font-medium text-neutral-800"
          />

          {/* Options List */}
          <div className="max-h-48 overflow-y-auto space-y-1 custom-scrollbar py-0.5">
            {filteredPresets.map((name) => {
              const isSelected = value && String(value || '').trim().toLowerCase() === name.trim().toLowerCase();
              const isUsedByOther = usedOptions.some(
                u => String(u || '').trim().toLowerCase() === name.trim().toLowerCase() &&
                     String(u || '').trim().toLowerCase() !== String(value || '').trim().toLowerCase()
              );

              return (
                <button
                  key={name}
                  type="button"
                  disabled={isUsedByOther}
                  onClick={() => handleSelect(name)}
                  className={`w-full text-left px-3 py-2 text-xs rounded-md flex items-center justify-between transition-colors ${
                    isSelected
                      ? 'bg-blue-50 text-[#1a175a] font-bold'
                      : isUsedByOther
                      ? 'bg-neutral-100 text-neutral-400 cursor-not-allowed line-through opacity-60'
                      : 'hover:bg-neutral-100 text-neutral-800 font-medium'
                  }`}
                >
                  <span>{name}</span>
                  {isSelected && <Check size={14} className="text-[#1a175a]" />}
                  {isUsedByOther && <span className="text-[9px] font-bold text-neutral-400 uppercase tracking-wider">Added</span>}
                </button>
              );
            })}

            {/* Custom option prompt if user types custom name */}
            {searchTerm.trim() && !isExactPreset && (
              <button
                type="button"
                onClick={() => handleSelect(searchTerm.trim())}
                className="w-full text-left px-3 py-2 text-xs rounded-md bg-blue-50 hover:bg-blue-100 text-[#1a175a] font-semibold flex items-center gap-1.5 mt-1 border border-blue-200 transition-colors"
              >
                <Plus size={13} /> Add "{searchTerm.trim()}"
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const EMPTY_FORM = {
  name: '', slug: '', shortDescription: '', description: '', price: '', comparePrice: '',
  stock: '', sku: '', categoryId: '', subCategoryId: '',
  gstRate: '0%',
  isFeatured: false,
  isNewArrival: false, isBestSeller: false, isActive: true, isEmbroideryAvailable: true,
  embroideryMockupImage: '',
  defaultProductImage: null,
  // Shop filters (stored as attributes.filters, read by the storefront filter drawer)
  filterGender: '', filterFabric: '', filterStyle: '', filterPockets: '', filterCollection: '',
};

const GST_RATES = ['0%', '5%', '12%', '18%'];
const FABRIC_SUGGESTIONS = ['Classic', 'Ecoflex', 'Ecoflex Lite', 'Fleece'];

const parseAttrs = (raw) => {
  if (typeof raw === 'string') {
    try { return JSON.parse(raw) || {}; } catch { return {}; }
  }
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
};

// "V-Neck, Short Sleeves" <-> ['V-Neck', 'Short Sleeves']
const splitList = (text) => {
  const seen = new Set();
  return String(text || '')
    .split(',')
    .map(s => s.trim())
    .filter(s => {
      if (!s || seen.has(s.toLowerCase())) return false;
      seen.add(s.toLowerCase());
      return true;
    });
};
const joinList = (val) => (Array.isArray(val) ? val.join(', ') : (typeof val === 'string' ? val : ''));

// A number typed into a price / stock box, or null when the box is empty
const numOrNull = (val) => {
  if (val === undefined || val === null || String(val).trim() === '' || String(val).trim() === 'null') return null;
  return Number(val);
};

// Stored values arrive as 1299.00 / null; the form wants '1299.00' / ''
const toFieldValue = (val, fallback = '') => (val !== undefined && val !== null && val !== '' ? String(val) : String(fallback ?? ''));

const getFullImageUrl = getImageUrl;

// ── Storefront Product Live Preview Modal ────────────────────────────────────
const ProductLivePreviewModal = ({ product, onClose }) => {
  const [activeImg, setActiveImg] = useState(product?.defaultProductImage || product?.images?.[0] || 'https://images.unsplash.com/photo-1469334031218-e382a71b716b?w=600');

  const images = product?.images && product.images.length > 0 ? product.images : [activeImg];
  const discountPct = product.comparePrice && product.comparePrice > product.price
    ? Math.round(((product.comparePrice - product.price) / product.comparePrice) * 100)
    : 0;

  const attributes = typeof product.attributes === 'string' ? JSON.parse(product.attributes) : (product.attributes || {});

  return (
    <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4" {...safeBackdropProps(onClose)}>
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        className="bg-white rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 bg-neutral-900 text-white flex items-center justify-between border-b border-neutral-800">
          <div className="flex items-center gap-2">
            <Eye size={18} className="text-[#1a175a]" />
            <div>
              <h2 className="font-playfair text-lg font-semibold">Storefront Live Preview</h2>
              <p className="text-[11px] text-neutral-400">Live Customer View Showcase</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 text-neutral-400 hover:text-white transition-colors">
            <X size={20} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-8">
          
          {/* Card View Preview */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#1a175a] mb-3">1. Product Card View (Listing Page)</h3>
            <div className="w-full max-w-xs bg-white rounded-xl border border-neutral-200 shadow-sm overflow-hidden group">
              <div className="relative aspect-[4/5] bg-neutral-100 overflow-hidden">
                <img src={activeImg} alt={product.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                {discountPct > 0 && (
                  <span className="absolute top-2 left-2 bg-red-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full uppercase">
                    {discountPct}% OFF
                  </span>
                )}
                
              </div>
              <div className="p-4 space-y-2">
                <p className="text-xs text-neutral-500 font-medium">{product.category?.name || 'Category'}</p>
                <h4 className="font-playfair text-base font-semibold text-neutral-900 line-clamp-1">{product.name || 'Untitled Product'}</h4>
                <div className="flex items-baseline gap-2">
                  <span className="text-base font-bold text-neutral-900">{fmt(product.price || 0)}</span>
                  {product.comparePrice > 0 && (
                    <span className="text-xs text-neutral-400 line-through">{fmt(product.comparePrice)}</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Full Showcase View */}
          <div className="border-t border-neutral-200 pt-6">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#1a175a] mb-3">2. Product Details View (PDP)</h3>
            
            <div className="grid md:grid-cols-2 gap-8 bg-neutral-50 p-6 rounded-xl border border-neutral-200">
              
              {/* Media Section */}
              <div className="space-y-4">
                <div className="space-y-3">
                  <div className="aspect-[4/5] bg-white rounded-lg border border-neutral-200 overflow-hidden">
                    <img src={activeImg} alt={product.name} className="w-full h-full object-cover" />
                  </div>
                  {images.length > 1 && (
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {images.map((img, i) => (
                        <button
                          key={i}
                          onClick={() => setActiveImg(img)}
                          className={`w-14 h-14 rounded overflow-hidden border-2 flex-shrink-0 ${activeImg === img ? 'border-[#1a175a]' : 'border-neutral-200'}`}
                        >
                          <img src={img} alt={`Thumb ${i}`} className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

              </div>

              {/* Details Section */}
              <div className="space-y-4">
                <div>
                  <span className="text-xs text-[#1a175a] font-bold uppercase tracking-wider">{product.category?.name || 'Category'}</span>
                  <h2 className="font-playfair text-2xl font-bold text-neutral-900 mt-1">{product.name || 'Untitled Product'}</h2>
                  <p className="text-xs text-neutral-500 font-mono mt-0.5">SKU: {product.sku || 'N/A'}</p>
                </div>

                <div className="flex items-baseline gap-3">
                  <span className="text-2xl font-bold text-neutral-900">{fmt(product.price || 0)}</span>
                  {product.comparePrice > 0 && (
                    <span className="text-base text-neutral-400 line-through">{fmt(product.comparePrice)}</span>
                  )}
                </div>

                {product.shortDescription && (
                  <p className="text-xs text-neutral-600 leading-relaxed border-t border-b border-neutral-200 py-3">{product.shortDescription}</p>
                )}

                {/* Attributes / Options */}
                {Object.keys(attributes).length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-neutral-800 uppercase tracking-wider">Specifications & Attributes</h4>
                    <div className="flex flex-wrap gap-2">
                      {Object.entries(attributes).map(([k, v]) => (
                        <div key={k} className="bg-white border border-neutral-200 px-3 py-1.5 rounded text-xs flex items-center gap-2">
                          <span className="font-semibold text-neutral-500">{k}:</span>
                          <span className="font-bold text-neutral-900">{v}</span>
                          {k.toLowerCase() === 'color' && (
                            <span className="w-3 h-3 rounded-full border border-neutral-300" style={{ backgroundColor: v.startsWith('#') ? v : '#000' }} />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}



                <div className="flex items-center gap-3 text-xs pt-2">
                  <span className={`px-2.5 py-1 rounded font-bold ${product.stock > 0 ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                    {product.stock > 0 ? `In Stock (${product.stock} units)` : 'Out of Stock'}
                  </span>
                  
                </div>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

// ── Product Add / Edit Modal Component ──────────────────────────────────────
const parseBool = (val, defaultVal = false) => {
  if (val === undefined || val === null) return defaultVal;
  return val === true || val === 1 || val === '1' || val === 'true';
};

const ProductModal = ({ product, onClose, onSave, saving = false, uploadProgress = null }) => {
  const [form, setForm] = useState(product ? {
    name: product.name || '',
    sku: product.sku || '',
    slug: product.slug || '',
    shortDescription: product.shortDescription || '',
    description: product.description || '',
    price: product.price || '',
    comparePrice: product.comparePrice || '',
    stock: product.stock !== undefined ? product.stock : '0',
    categoryId: product.categoryId || '',
    subCategoryId: product.subCategoryId || '',
    gstRate: product.gstRate || '0%',

    isFeatured: parseBool(product.isFeatured),
    isNewArrival: parseBool(product.isNewArrival),
    isBestSeller: parseBool(product.isBestSeller),
        isActive: parseBool(product.isActive, true),
    isEmbroideryAvailable: parseBool(product.isEmbroideryAvailable, true),
    embroideryMockupImage: product.embroideryMockupImage || '',
        defaultProductImage: product.defaultProductImage || product.images?.[0] || null,
    ...(() => {
      const filters = parseAttrs(parseAttrs(product.attributes).filters);
      return {
        filterGender: filters.gender || '',
        filterFabric: filters.fabric || '',
        filterStyle: joinList(filters.style),
        filterPockets: joinList(filters.pockets),
        filterCollection: joinList(filters.collection),
      };
    })(),
  } : { ...EMPTY_FORM });



  const [categories, setCategories] = useState([]);
  const [subCategories, setSubCategories] = useState([]);

  // Live Storefront Preview state inside modal
  const [previewOpen, setPreviewOpen] = useState(false);

  // Dynamic Key-Value Option Rows with Color Support (Single Base Variant focus)
  const [optionRows, setOptionRows] = useState(() => {
    // 1. Extract primary variant attributes from product.variants[0] if present
    if (product && Array.isArray(product.variants) && product.variants.length > 0) {
      const primaryVar = product.variants[0];
      const rawAttrs = typeof primaryVar.attributes === 'string' ? (JSON.parse(primaryVar.attributes) || {}) : (primaryVar.attributes || {});
      if (Object.keys(rawAttrs).length > 0) {
        return Object.entries(rawAttrs).map(([k, v], i) => {
          const keyStr = String(k || '').trim();
          const valStr = Array.isArray(v) ? v.join(', ') : (v !== null && v !== undefined ? String(v).trim() : '');
          return {
            id: Date.now() + i,
            optionName: keyStr,
            optionValue: valStr,
            colorHex: primaryVar.colorHex || (valStr.startsWith('#') ? valStr : '#8B0000'),
            savedColorHex: keyStr.toLowerCase() === 'color' ? (primaryVar.colorHex || null) : null,
          };
        });
      }
    }
    return [{ id: Date.now(), optionName: 'Size', optionValue: '', colorHex: '#8B0000' }];
  });

  const generateAutoVariantSku = useCallback((baseSku, productName, combo, idx = 0) => {
    if (product?.id) {
      return `SKU-P${product.id}-V${idx + 1}`;
    }
    if (baseSku && baseSku.trim() !== '') {
      const cleanPrefix = baseSku.trim().toUpperCase().replace(/^SKU-/, '');
      return `SKU-${cleanPrefix}-V${idx + 1}`;
    }
    return `SKU-P-V${idx + 1}`;
  }, [product]);

  // Product Variants Matrix State (loads all existing variants on edit)
  const [productVariants, setProductVariants] = useState(() => {
    if (product && Array.isArray(product.variants) && product.variants.length > 0) {
      return product.variants.map((primaryVar, idx) => {
        const rawAttrs = typeof primaryVar.attributes === 'string' ? (JSON.parse(primaryVar.attributes) || {}) : (primaryVar.attributes || {});
        const rawImgs = typeof primaryVar?.images === 'string' ? (JSON.parse(primaryVar.images) || []) : (Array.isArray(primaryVar?.images) ? primaryVar.images : []);
        const mainImg = primaryVar.image || null;
        const gallery = rawImgs.filter(img => img && img !== mainImg).slice(0, 5);

        const initialSku = (primaryVar.sku && primaryVar.sku.trim() !== '')
          ? primaryVar.sku.trim()
          : generateAutoVariantSku(product.sku || form.sku, product.name || form.name, rawAttrs, idx);

        return {
          id: primaryVar.id || (Date.now() + idx),
          sku: initialSku,
          // A variant without a price falls back to the product's; a variant without an MRP has none
          price: toFieldValue(primaryVar.price, product.price),
          mrp: toFieldValue(primaryVar.mrp),
          stock: toFieldValue(primaryVar.stock, product.stock ?? '0'),
          lowStockThreshold: toFieldValue(primaryVar.lowStockThreshold, '10'),
          gstRate: product?.gstRate || primaryVar.gstRate || '0%',
          attributes: rawAttrs,
          colorHex: primaryVar.colorHex || null,
          existingImages: gallery,
          mainImagePreview: mainImg,
          warehouseId: primaryVar.warehouseId || '',
          newFiles: [],
          customEmbroidery: createInitialEmbroideryState(primaryVar.customEmbroidery),
        };
      });
    }
    return [];
  });

  const [defaultEmbroidery, setDefaultEmbroidery] = useState(() =>
    createInitialEmbroideryState(product?.variants?.[0]?.customEmbroidery || null)
  );

  const isInitialMountRef = useRef(true);

  // Real-time auto-sync variant combinations from Section 4 optionRows
  useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      if (product && Array.isArray(product.variants) && product.variants.length > 0) {
        return;
      }
    }

    const validRows = optionRows.filter(r => {
      const name = String(r.optionName || '');
      const val = Array.isArray(r.optionValue) ? r.optionValue.join(', ') : String(r.optionValue || '');
      return name.trim() !== '' && val.trim() !== '';
    });
    if (validRows.length === 0) {
      setProductVariants([]);
      return;
    }

    const optionMap = [];
    validRows.forEach(r => {
      const name = String(r.optionName || '').trim();
      const valStr = Array.isArray(r.optionValue) ? r.optionValue.join(', ') : String(r.optionValue || '');
      const vals = valStr.split(',').map(v => v.trim()).filter(Boolean);
      if (vals.length > 0) {
        optionMap.push({ name, vals });
      }
    });

    if (optionMap.length === 0) {
      setProductVariants([]);
      return;
    }

    const cartesian = (arrays) => {
      return arrays.reduce((acc, curr) => {
        return acc.flatMap(d => curr.vals.map(e => ({ ...d, [curr.name]: e })));
      }, [{}]);
    };

    const combinations = cartesian(optionMap);
    const colorHex = validRows.find(r => r.optionName.toLowerCase() === 'color')?.savedColorHex || null;

    setProductVariants(prev => {
      const existingMap = new Map();
      prev.forEach(v => {
        const key = Object.entries(v.attributes || {})
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, val]) => `${k.trim().toLowerCase()}:${String(val).trim().toLowerCase()}`)
          .join('|');
        existingMap.set(key, v);
      });

      return combinations.map((combo, idx) => {
        const key = Object.entries(combo)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, val]) => `${k.trim().toLowerCase()}:${String(val).trim().toLowerCase()}`)
          .join('|');
        const existing = existingMap.get(key) || prev[idx];
        const generatedSku = generateAutoVariantSku(form.sku, form.name, combo, idx);

        if (existing) {
          const currentSku = (existing.sku && existing.sku.trim() !== '') ? existing.sku : generatedSku;
          return { ...existing, attributes: combo, colorHex, sku: currentSku, customEmbroidery: existing.customEmbroidery || createInitialEmbroideryState(null) };
        }

        const basePrice = form.price || '';
        const baseMrp = form.comparePrice || '';

        return {
          id: Date.now() + Math.random() + idx,
          sku: generatedSku,
          price: basePrice,
          mrp: baseMrp,
          stock: form.stock || '0',
          lowStockThreshold: '10',
          gstRate: form.gstRate || '0%',
          attributes: combo,
          colorHex,
          existingImages: [],
          newFiles: [],
          customEmbroidery: createInitialEmbroideryState(null),
        };
      });
    });
  }, [optionRows, form.sku, form.name, form.price, form.comparePrice, generateAutoVariantSku]);

  const handleVariantPriceChange = (variantId, val) => {
    setProductVariants(prev => prev.map(v => (v.id === variantId ? { ...v, price: val } : v)));
  };

  const handleVariantMrpChange = (variantId, val) => {
    setProductVariants(prev => prev.map(v => (v.id === variantId ? { ...v, mrp: val } : v)));
  };

  const removeVariantRow = (variantId) => {
    setProductVariants(prev => prev.filter(v => v.id !== variantId));
  };

  const updateVariantRow = (variantId, field, val) => {
    setProductVariants(prev => prev.map(v => v.id === variantId ? { ...v, [field]: val } : v));
  };

  const updateVariantAttribute = (variantId, attrKey, attrVal) => {
    setProductVariants(prev => {
      const target = prev.find(v => v.id === variantId);
      if (!target) return prev;

      const nextAttrs = { ...(target.attributes || {}), [attrKey]: attrVal };

      const conflict = prev.some(v => {
        if (v.id === variantId) return false;
        const eAttrs = v.attributes || {};
        const keysA = Object.keys(eAttrs).sort();
        const keysB = Object.keys(nextAttrs).sort();
        if (keysA.length !== keysB.length) return false;
        return keysA.every(k => String(eAttrs[k]).trim().toLowerCase() === String(nextAttrs[k]).trim().toLowerCase());
      });

      if (conflict) {
        const label = Object.entries(nextAttrs).map(([k, v]) => `${k}: ${v}`).join(', ');
        toast.error(`Variant combination '${label}' already exists!`);
        return prev;
      }

      return prev.map(v => v.id === variantId ? { ...v, attributes: nextAttrs } : v);
    });
  };

  const handleVariantRowFilesSelect = async (variantId, e) => {
    const rawFiles = Array.from(e.target.files || []);
    const validFiles = [];
    for (const file of rawFiles) {
      const val = await validateImageDimensionsAndSize(file, { maxSizeMB: 3, minWidth: 400, minHeight: 400, requireSquare: true });
      if (!val.isValid) {
        toast.error(val.error);
      } else {
        validFiles.push(file);
      }
    }
    if (validFiles.length === 0) return;

    setProductVariants(prev => prev.map(v => {
      if (v.id !== variantId) return v;
      const galleryCount = (v.existingImages?.length || 0) + (v.newFiles?.length || 0);
      const remaining = 5 - galleryCount;
      if (remaining <= 0) {
        toast.error('Maximum 5 gallery images allowed');
        return v;
      }
      const selected = validFiles.slice(0, remaining).map(file => {
        file.preview = URL.createObjectURL(file);
        return file;
      });
      return { ...v, newFiles: [...(v.newFiles || []), ...selected] };
    }));
  };

  const removeVariantRowImage = (variantId, isNew, idx) => {
    setProductVariants(prev => prev.map(v => {
      if (v.id !== variantId) return v;
      if (isNew) {
        return { ...v, newFiles: v.newFiles.filter((_, i) => i !== idx) };
      } else {
        return { ...v, existingImages: v.existingImages.filter((_, i) => i !== idx) };
      }
    }));
  };

  // Image Upload States
  const [defaultProductImageFile, setDefaultProductImageFile] = useState(null);
  const [defaultProductImagePreview, setDefaultProductImagePreview] = useState(form.defaultProductImage);
  const [isDraggingDefault, setIsDraggingDefault] = useState(false);

  // Hover / Alternate Image States
  const [hoverImageFile, setHoverImageFile] = useState(null);
  const [hoverImagePreview, setHoverImagePreview] = useState(
    product?.hoverImage || (product?.images && product.images.length > 1 ? product.images[1] : null)
  );
  const [isDraggingHover, setIsDraggingHover] = useState(false);

  // Additional Gallery Images (excluding primary and hover)
  const [existingVariantImages, setExistingVariantImages] = useState(() => {
    if (!product || !Array.isArray(product.images)) return [];
    const mainImg = product.defaultProductImage || product.images[0] || null;
    const hvrImg = product.hoverImage || (product.images.length > 1 ? product.images[1] : null);
    return product.images.filter(img => img && img !== mainImg && img !== hvrImg);
  });
  const [newVariantImageFiles, setNewVariantImageFiles] = useState([]);

  useEffect(() => {
    const loadMetadata = async () => {
      try {
        const [catRes, subRes, venRes, whRes] = await Promise.all([
          api.get('/categories?all=true'),
          api.get('/subcategories?all=true'),
          
        ]);
        setCategories(catRes.data.categories || []);
        setSubCategories(subRes.data.subCategories || []);
                        
        
      } catch (err) {
        console.error('Error fetching metadata', err);
      }
    };
    loadMetadata();
  }, []);

  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));

  const handleNameChange = (nameVal) => {
    setForm(p => ({ ...p, name: nameVal }));
  };

  // Filtered Subcategories
  const filteredSubCategories = subCategories.filter(
    sub => Number(sub.categoryId) === Number(form.categoryId)
  );

  const handleCategoryChange = (val) => {
    setForm(p => ({ ...p, categoryId: val, subCategoryId: '' }));
  };

  const handleSubCategoryChange = (val) => {
    setForm(p => ({ ...p, subCategoryId: val }));
  };

  // Rich Text Editor Ref & Helpers
  const richEditorRef = useRef(null);

  // Seed editor content when editing an existing product
  useEffect(() => {
    if (richEditorRef.current && form.description) {
      richEditorRef.current.innerHTML = form.description;
    }
    // Only run on mount — we don't want to reset on every form change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyRichTextCommand = (command, value = null) => {
    richEditorRef.current?.focus();

    // Smart "Normal" — exit any active list before switching to paragraph
    if (command === 'formatBlock' && value === 'P') {
      const selection = window.getSelection();
      if (selection && selection.rangeCount) {
        let node = selection.getRangeAt(0).startContainer;
        if (node.nodeType === Node.TEXT_NODE) node = node.parentNode;
        let cursor = node;
        while (cursor && cursor !== richEditorRef.current) {
          if (cursor.tagName === 'UL') {
            document.execCommand('insertUnorderedList'); // toggles UL off
            break;
          }
          if (cursor.tagName === 'OL') {
            document.execCommand('insertOrderedList'); // toggles OL off
            break;
          }
          cursor = cursor.parentNode;
        }
      }
    }

    document.execCommand(command, false, value);
    // Sync HTML back to form state after command
    if (richEditorRef.current) {
      set('description', richEditorRef.current.innerHTML);
    }
  };

  // Exit list on Enter when current <li> is empty
  const handleEditorKeyDown = (e) => {
    if (e.key !== 'Enter') return;

    const selection = window.getSelection();
    if (!selection || !selection.rangeCount) return;

    // Walk up from cursor to find the nearest <li>
    let node = selection.getRangeAt(0).startContainer;
    if (node.nodeType === Node.TEXT_NODE) node = node.parentNode;

    let li = null;
    let cursor = node;
    while (cursor && cursor !== richEditorRef.current) {
      if (cursor.tagName === 'LI') { li = cursor; break; }
      cursor = cursor.parentNode;
    }

    if (li && li.textContent.trim() === '') {
      // Empty list item — break out of the list and insert a normal paragraph
      e.preventDefault();
      const parentList = li.parentNode; // UL or OL
      const listParent = parentList?.parentNode;

      // Remove the empty <li>
      parentList.removeChild(li);

      // Remove the list element too if it became empty
      if (parentList && parentList.children.length === 0) {
        listParent?.removeChild(parentList);
      }

      // Insert a fresh <p> after the list
      const p = document.createElement('p');
      p.innerHTML = '<br>'; // keeps the block focusable

      if (listParent) {
        // Insert after the list (or after where it was)
        const refNode = parentList.parentNode ? parentList.nextSibling : null;
        richEditorRef.current.insertBefore(p, refNode);
      } else {
        richEditorRef.current.appendChild(p);
      }

      // Move cursor into the new paragraph
      const range = document.createRange();
      range.setStart(p, 0);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);

      if (richEditorRef.current) {
        set('description', richEditorRef.current.innerHTML);
      }
    }
  };

  const isOptionRowComplete = (row) => {
    if (!row) return false;
    const nameOk = String(row.optionName || '').trim() !== '';
    const valOk = Array.isArray(row.optionValue)
      ? row.optionValue.some(v => String(v || '').trim() !== '')
      : String(row.optionValue || '').trim() !== '';
    return nameOk && valOk;
  };

  const canAddOption = optionRows.length < 10 && optionRows.every(isOptionRowComplete);

  // Option Row Handlers
  const addOptionRow = () => {
    if (optionRows.length >= 10) {
      toast.error('Maximum variant options reached');
      return;
    }
    if (!optionRows.every(isOptionRowComplete)) {
      toast.error('Please select an option type and add at least one value before adding another option');
      return;
    }
    setOptionRows(prev => [...prev, { id: Date.now(), optionName: '', optionValue: '', colorHex: '#8B0000' }]);
  };

  const removeOptionRow = (id) => {
    if (optionRows.length === 1) {
      toast.error('At least 1 variant option is required');
      return;
    }
    setOptionRows(prev => prev.filter(r => r.id !== id));
  };

  const updateOptionRow = (id, key, value) => {
    if (key === 'optionName' && value.trim() !== '') {
      const isDuplicate = optionRows.some(r => r.id !== id && r.optionName.trim().toLowerCase() === value.trim().toLowerCase());
      if (isDuplicate) {
        toast.error(`Option type '${value}' is already added!`);
        return;
      }
    }
    setOptionRows(prev => prev.map(r => r.id === id ? { ...r, [key]: value } : r));
  };

  // Image Selection & Drag-and-Drop Handlers
  const processDefaultImageFile = async (file) => {
    if (!file) return false;
    const val = await validateImageDimensionsAndSize(file, { maxSizeMB: 5, minWidth: 200, minHeight: 200, requireSquare: false });
    if (!val.isValid) {
      toast.error(val.error);
      return false;
    }
    setDefaultProductImageFile(file);
    setDefaultProductImagePreview(URL.createObjectURL(file));
    return true;
  };

  const handleDefaultImageSelect = async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      await processDefaultImageFile(file);
    }
    e.target.value = '';
  };

  const handleDefaultImageDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingDefault(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      await processDefaultImageFile(file);
    }
  };

  const processHoverImageFile = async (file) => {
    if (!file) return false;
    const val = await validateImageDimensionsAndSize(file, { maxSizeMB: 5, minWidth: 200, minHeight: 200, requireSquare: false });
    if (!val.isValid) {
      toast.error(val.error);
      return false;
    }
    setHoverImageFile(file);
    setHoverImagePreview(URL.createObjectURL(file));
    return true;
  };

  const handleHoverImageSelect = async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      await processHoverImageFile(file);
    }
    e.target.value = '';
  };

  const handleHoverImageDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingHover(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      await processHoverImageFile(file);
    }
  };

  const processVariantMainImage = async (variantId, file) => {
    if (!file) return false;
    const val = await validateImageDimensionsAndSize(file, { maxSizeMB: 5, minWidth: 200, minHeight: 200, requireSquare: false });
    if (!val.isValid) {
      toast.error(val.error);
      return false;
    }
    updateVariantRow(variantId, 'mainImageFile', file);
    updateVariantRow(variantId, 'mainImagePreview', URL.createObjectURL(file));
    return true;
  };

  const processVariantGalleryFiles = async (variantId, rawFiles) => {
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

    setProductVariants(prev => prev.map(v => {
      if (v.id !== variantId) return v;
      const galleryCount = (v.existingImages?.length || 0) + (v.newFiles?.length || 0);
      const remaining = 5 - galleryCount;
      if (remaining <= 0) {
        toast.error('Maximum 5 gallery images allowed');
        return v;
      }
      const selected = validFiles.slice(0, remaining).map(file => {
        file.preview = URL.createObjectURL(file);
        return file;
      });
      return { ...v, newFiles: [...(v.newFiles || []), ...selected] };
    }));
  };

  const handleVariantImagesSelect = async (e) => {
    const rawFiles = Array.from(e.target.files || []);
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

    const remainingSlots = 10 - (existingVariantImages.length + newVariantImageFiles.length);
    if (remainingSlots <= 0) {
      toast.error('Maximum 10 variant gallery images allowed');
      return;
    }
    const selected = validFiles.slice(0, remainingSlots).map(file => {
      file.preview = URL.createObjectURL(file);
      return file;
    });
    setNewVariantImageFiles(prev => [...prev, ...selected]);
  };

  const removeExistingVariantImage = (index) => {
    setExistingVariantImages(prev => prev.filter((_, i) => i !== index));
  };

  const removeNewVariantFile = (index) => {
    setNewVariantImageFiles(prev => prev.filter((_, i) => i !== index));
  };

  const moveNewVariantFile = (index, direction) => {
    const newIdx = index + direction;
    if (newIdx < 0 || newIdx >= newVariantImageFiles.length) return;
    setNewVariantImageFiles(prev => {
      const arr = [...prev];
      const temp = arr[index];
      arr[index] = arr[newIdx];
      arr[newIdx] = temp;
      return arr;
    });
  };

  // Form Submission
  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!form.name || form.name.trim() === '') {
      toast.error('Product Name is required');
      return;
    }
    let finalProductSku = form.sku ? form.sku.trim() : '';
    if (!form.categoryId) {
      toast.error('Category is required');
      return;
    }
    

    const validOptions = optionRows.filter(r => {
      const name = String(r.optionName || '');
      const val = Array.isArray(r.optionValue) ? r.optionValue.join(', ') : String(r.optionValue || '');
      return name.trim() !== '' && val.trim() !== '';
    });
    if (validOptions.length === 0) {
      toast.error('At least 1 variant option is required before publishing');
      return;
    }

    if (!defaultProductImageFile && !defaultProductImagePreview) {
      toast.error('Primary / Front Image is required');
      return;
    }
    if (!hoverImageFile && !hoverImagePreview) {
      toast.error('Hover / Alternate Image is required');
      return;
    }

    if (productVariants.length > 0) {
      for (let i = 0; i < productVariants.length; i++) {
        const v = productVariants[i];
        const hasMain = Boolean(v.mainImageFile || (v.mainImagePreview && String(v.mainImagePreview).trim()) || (v.existingImages && v.existingImages.length > 0));
        if (!hasMain) {
          const nameStr = v.attributes ? Object.values(v.attributes).join(' / ') : `Variant ${i + 1}`;
          toast.error(`Main Variant Image is required for variant (${nameStr})`);
          return;
        }
      }
    }

    

    const finalSubCategoryId = form.subCategoryId;

    const generatedSlug = form.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

    const firstVar = productVariants[0];
    const topPrice = (firstVar && firstVar.price !== undefined && firstVar.price !== '') ? firstVar.price : (form.price || '');
    // With a variant on screen its MRP box is the source of truth: emptying it clears the MRP
    const topComparePrice = firstVar
      ? (numOrNull(firstVar.mrp) === null ? '' : firstVar.mrp)
      : (form.comparePrice || '');

    // Price, MRP and stock rules (the server enforces the same ones)
    const priceRows = productVariants.length > 0
      ? productVariants.map((v, i) => ({
          label: productVariants.length > 1
            ? `Variant ${i + 1}${v.attributes ? ` (${Object.values(v.attributes).join(' / ')})` : ''}: `
            : '',
          price: v.price,
          mrp: v.mrp,
          stock: v.stock,
        }))
      : [{ label: '', price: topPrice, mrp: topComparePrice, stock: form.stock }];

    for (const row of priceRows) {
      const p = numOrNull(row.price);
      if (p === null || !Number.isFinite(p) || p <= 0) {
        toast.error(`${row.label}Selling price must be greater than 0`);
        return;
      }
      const m = numOrNull(row.mrp);
      if (m !== null && (!Number.isFinite(m) || m <= 0)) {
        toast.error(`${row.label}MRP must be greater than 0, or left empty`);
        return;
      }
      if (m !== null && m < p) {
        toast.error(`${row.label}MRP cannot be lower than the selling price`);
        return;
      }
      const s = numOrNull(row.stock);
      if (s !== null && (!Number.isInteger(s) || s < 0)) {
        toast.error(`${row.label}Stock must be a whole number of 0 or more`);
        return;
      }
    }

    const fd = new FormData();
    fd.append('name', form.name.trim());
    fd.append('slug', form.slug && form.slug.trim() !== '' ? form.slug.trim() : generatedSlug);
    fd.append('sku', finalProductSku);
    fd.append('price', String(topPrice));
    // Always sent: an empty value clears the MRP instead of silently keeping the old one
    fd.append('comparePrice', String(topComparePrice ?? ''));
    fd.append('stock', form.stock === '' ? '0' : String(form.stock));
    fd.append('shortDescription', form.shortDescription || '');
    fd.append('description', form.description || '');
    fd.append('categoryId', form.categoryId || '');
    fd.append('subCategoryId', finalSubCategoryId || '');
    fd.append('gstRate', form.gstRate || '0%');

    // Shop filters for the storefront filter drawer. Empty values are left out;
    // an empty object tells the server to remove the key.
    const shopFilters = {};
    if (form.filterGender) shopFilters.gender = form.filterGender;
    if (form.filterFabric && form.filterFabric.trim()) shopFilters.fabric = form.filterFabric.trim();
    const styleList = splitList(form.filterStyle);
    if (styleList.length) shopFilters.style = styleList;
    const pocketList = splitList(form.filterPockets);
    if (pocketList.length) shopFilters.pockets = pocketList;
    const collectionList = splitList(form.filterCollection);
    if (collectionList.length) shopFilters.collection = collectionList;
    fd.append('filters', JSON.stringify(shopFilters));

    fd.append('isFeatured', String(Boolean(form.isFeatured)));
    fd.append('isNewArrival', String(form.isNewArrival));
    fd.append('isBestSeller', String(form.isBestSeller));
    fd.append('isActive', String(form.isActive));
    fd.append('isEmbroideryAvailable', String(form.isEmbroideryAvailable !== false));
    fd.append('embroideryMockupImage', form.embroideryMockupImage || '');

    fd.append('variantOptions', JSON.stringify(validOptions));

    const isLocalPreviewUrl = (url) => {
      if (!url || typeof url !== 'string') return true;
      const lower = url.trim().toLowerCase();
      return lower.startsWith('blob:') || lower.startsWith('data:');
    };

    if (defaultProductImageFile) {
      fd.append('defaultProductImage', defaultProductImageFile);
    } else if (defaultProductImagePreview && !isLocalPreviewUrl(defaultProductImagePreview)) {
      fd.append('defaultProductImage', defaultProductImagePreview);
    }

    if (hoverImageFile) {
      fd.append('hoverImage', hoverImageFile);
    } else if (hoverImagePreview && !isLocalPreviewUrl(hoverImagePreview)) {
      fd.append('hoverImageUrl', hoverImagePreview);
    }

    if (productVariants.length > 0) {
      fd.append('variants', JSON.stringify(productVariants.map((v, vIdx) => {
        const rawId = Number(v.id);
        const isValidDbId = Boolean(v.id && !isNaN(rawId) && rawId > 0 && rawId < 1000000000000);
        const autoVariantSku = (v.sku && v.sku.trim() !== '')
          ? v.sku.trim()
          : generateAutoVariantSku(finalProductSku, form.name, v.attributes, vIdx);

        return {
          id: isValidDbId ? rawId : null,
          sku: autoVariantSku,
          price: v.price,
          mrp: v.mrp,
          stock: v.stock,
          lowStockThreshold: v.lowStockThreshold || '10',
          // GST is chosen once for the product and copied to each variant
          gstRate: form.gstRate || '0%',
          attributes: v.attributes,
          colorHex: v.colorHex || null,
          image: (v.mainImagePreview && !isLocalPreviewUrl(v.mainImagePreview)) ? v.mainImagePreview : (v.existingImages?.[0] || null),
          existingImages: (v.existingImages || []).filter(img => img && !isLocalPreviewUrl(img) && img !== v.mainImagePreview),
          warehouseId: v.warehouseId || form.warehouseId || null,
          customEmbroidery: serializeEmbroideryPayload(v.customEmbroidery),
        };
      })));

      productVariants.forEach((v, vIdx) => {
        if (v.mainImageFile) {
          fd.append(`variantMain_${vIdx}`, v.mainImageFile);
        }
        if (Array.isArray(v.newFiles)) {
          v.newFiles.forEach(file => {
            fd.append(`variantFiles_${vIdx}`, file);
          });
        }
        if (v.customEmbroidery?.top?.file) {
          fd.append(`variantEmbroideryTop_${vIdx}`, v.customEmbroidery.top.file);
        }
        if (v.customEmbroidery?.bottom?.file) {
          fd.append(`variantEmbroideryBottom_${vIdx}`, v.customEmbroidery.bottom.file);
        }
      });
    } else {
      fd.append('defaultCustomEmbroidery', JSON.stringify(serializeEmbroideryPayload(defaultEmbroidery)));
      if (defaultEmbroidery?.top?.file) {
        fd.append('defaultEmbroideryTop', defaultEmbroidery.top.file);
      }
      if (defaultEmbroidery?.bottom?.file) {
        fd.append('defaultEmbroideryBottom', defaultEmbroidery.bottom.file);
      }
    }

    fd.append('isSingleVariantEdit', productVariants.length <= 1 ? 'true' : 'false');
    const preservedImages = [
      ...(defaultProductImagePreview && !isLocalPreviewUrl(defaultProductImagePreview) ? [defaultProductImagePreview] : []),
      ...(hoverImagePreview && !isLocalPreviewUrl(hoverImagePreview) ? [hoverImagePreview] : []),
      ...existingVariantImages.filter(img => !isLocalPreviewUrl(img) && img !== defaultProductImagePreview && img !== hoverImagePreview)
    ];
    fd.append('existingImages', JSON.stringify(preservedImages));
    newVariantImageFiles.forEach(file => {
      fd.append('variantImages', file);
    });

    onSave(fd);
  };


  const constructedPreviewProduct = {
    ...form,
    images: [
      ...(defaultProductImagePreview ? [defaultProductImagePreview] : []),
      ...existingVariantImages,
      ...newVariantImageFiles.map(f => f.preview)
    ],
    attributes: optionRows.reduce((acc, r) => {
      const name = String(r.optionName || '').trim();
      const val = Array.isArray(r.optionValue) ? r.optionValue.join(', ') : String(r.optionValue || '');
      if (name && val) acc[name] = val;
      return acc;
    }, {}),
    category: categories.find(c => String(c.id) === String(form.categoryId)),
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" {...safeBackdropProps(onClose, !saving)}>
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        className="bg-white rounded-xl w-full max-w-6xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-brand-light bg-neutral-900 text-white">
          <div>
            <h2 className="font-playfair text-xl font-semibold">{product ? 'Edit Product' : 'Add New Product'}</h2>
            <p className="text-xs text-neutral-400 font-sans">Single Base Variant Catalog Architecture</p>
          </div>
          <div className="flex items-center gap-3">
            {/* Live Preview button commented out as requested */}
            {/* <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="px-3 py-1.5 bg-[#1a175a] text-white hover:bg-[#120f40] text-xs font-bold rounded flex items-center gap-1.5 transition-colors uppercase tracking-wider"
            >
              <Eye size={14} /> Live Preview
            </button> */}
            <button onClick={() => !saving && onClose()} disabled={saving} className="p-1.5 text-neutral-400 hover:text-white transition-colors disabled:opacity-40" aria-label="Close">
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-8 overflow-y-auto flex-1 text-neutral-800">
          
          {/* SECTION 1: BASIC INFORMATION */}
          <div className="bg-neutral-50 p-5 rounded-lg border border-brand-light space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-200 pb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#1a175a]">1. Basic Information</h3>
              <span className="text-[10px] text-neutral-400">* Required Fields</span>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* Product Name */}
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Product Name *</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={e => handleNameChange(e.target.value)}
                  required
                  placeholder="e.g. Emerald Silk Kaftan"
                  className="w-full border border-brand-light px-3 py-2 text-sm focus:outline-none focus:border-[#1a175a] rounded-sm bg-white"
                />
              </div>

              {/* Product SKU */}
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Product SKU <span className="text-neutral-400 font-normal">(leave blank for auto genarate)</span>
                </label>
                <input
                  type="text"
                  value={form.sku}
                  onChange={e => set('sku', e.target.value)}
                  placeholder="Auto-assigned (e.g. SKU-P104)"
                  className="w-full border border-brand-light px-3 py-2 text-sm focus:outline-none focus:border-[#1a175a] rounded-sm bg-white font-mono uppercase"
                />
              </div>



              {/* Category */}
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Category *</label>
                <select
                  value={form.categoryId}
                  onChange={e => handleCategoryChange(e.target.value)}
                  required
                  className="w-full border border-brand-light bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#1a175a] rounded-sm"
                >
                  <option value="">Select Category</option>
                  {categories.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              {/* Sub-Category */}
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Sub-Category {filteredSubCategories.length > 0 ? '*' : ''}
                </label>
                <select
                  value={form.subCategoryId}
                  onChange={e => handleSubCategoryChange(e.target.value)}
                  required={filteredSubCategories.length > 0}
                  disabled={!form.categoryId}
                  className="w-full border border-brand-light bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#1a175a] rounded-sm disabled:bg-neutral-100 disabled:text-neutral-400 font-medium text-neutral-800"
                >
                  <option value="">
                    {!form.categoryId ? '— Select Category First —' : 'Select Sub-Category'}
                  </option>
                  {filteredSubCategories.map(s => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>

              {/* GST rate (applies to the product and all of its variants) */}
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1" htmlFor="product-gst-rate">
                  GST Rate <span className="text-neutral-400 font-normal">(charged on orders, applies to all variants)</span>
                </label>
                <select
                  id="product-gst-rate"
                  value={form.gstRate || '0%'}
                  onChange={e => set('gstRate', e.target.value)}
                  className="w-full border border-brand-light bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#1a175a] rounded-sm"
                >
                  {(GST_RATES.includes(form.gstRate || '0%') ? GST_RATES : [form.gstRate, ...GST_RATES]).map(rate => (
                    <option key={rate} value={rate}>{rate === '0%' ? '0% (No GST)' : rate}</option>
                  ))}
                </select>
              </div>

            </div>
          </div>

          {/* SECTION 2: DESCRIPTION */}
          <div className="bg-neutral-50 p-5 rounded-lg border border-brand-light space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#1a175a] border-b border-neutral-200 pb-2">2. Description</h3>
            
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs font-semibold text-neutral-700">Short Description (Cards/Listings)</label>
                <span className={`text-[11px] font-mono font-semibold ${form.shortDescription.length > 160 ? 'text-red-500' : 'text-neutral-500'}`}>
                  {form.shortDescription.length} / 160 chars
                </span>
              </div>
              <textarea
                rows={2}
                maxLength={200}
                value={form.shortDescription}
                onChange={e => set('shortDescription', e.target.value)}
                placeholder="Brief excerpt shown on product cards."
                className="w-full border border-brand-light px-3 py-2 text-sm focus:outline-none focus:border-[#1a175a] rounded-sm bg-white resize-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Long Description (Product Detail Page)</label>
              <div className="border border-brand-light rounded-sm bg-white overflow-hidden">
                {/* Toolbar */}
                <div className="flex flex-wrap items-center gap-1 p-2 bg-neutral-100 border-b border-brand-light text-xs font-semibold text-neutral-700">
                  {/* Heading buttons */}
                  <button
                    type="button"
                    title="Heading 1"
                    onClick={() => applyRichTextCommand('formatBlock', 'H1')}
                    className="px-2.5 py-1 bg-white border border-neutral-300 rounded text-[11px] font-extrabold hover:bg-[#1a175a] hover:text-white hover:border-[#1a175a] transition-colors"
                  >H1</button>
                  <button
                    type="button"
                    title="Heading 2"
                    onClick={() => applyRichTextCommand('formatBlock', 'H2')}
                    className="px-2.5 py-1 bg-white border border-neutral-300 rounded text-[11px] font-bold hover:bg-[#1a175a] hover:text-white hover:border-[#1a175a] transition-colors"
                  >H2</button>
                  <button
                    type="button"
                    title="Heading 3"
                    onClick={() => applyRichTextCommand('formatBlock', 'H3')}
                    className="px-2.5 py-1 bg-white border border-neutral-300 rounded text-[11px] font-semibold hover:bg-[#1a175a] hover:text-white hover:border-[#1a175a] transition-colors"
                  >H3</button>

                  <span className="w-px h-4 bg-neutral-300 mx-0.5" />

                  {/* List buttons */}
                  <button
                    type="button"
                    title="Bullet List"
                    onClick={() => applyRichTextCommand('insertUnorderedList')}
                    className="px-2.5 py-1 bg-white border border-neutral-300 rounded hover:bg-[#1a175a] hover:text-white hover:border-[#1a175a] transition-colors"
                  >• List</button>

                  <span className="w-px h-4 bg-neutral-300 mx-0.5" />

                  {/* Reset to paragraph */}
                  <button
                    type="button"
                    title="Normal Paragraph"
                    onClick={() => applyRichTextCommand('formatBlock', 'P')}
                    className="px-2.5 py-1 bg-white border border-neutral-300 rounded text-[11px] hover:bg-neutral-200 transition-colors"
                  >¶ Normal</button>
                </div>

                {/* Contenteditable editor */}
                <div
                  ref={richEditorRef}
                  contentEditable
                  suppressContentEditableWarning
                  onKeyDown={handleEditorKeyDown}
                  onInput={() => {
                    if (richEditorRef.current) {
                      set('description', richEditorRef.current.innerHTML);
                    }
                  }}
                  data-placeholder="Detailed text description..."
                  className="w-full p-3 text-sm focus:outline-none min-h-[120px] font-sans rich-editor-area"
                  style={{ lineHeight: '1.6' }}
                />
              </div>
              <p className="text-[11px] text-neutral-400 mt-1">Use the toolbar to add headings, bullet points, and text formatting. Content renders as-is on the product page.</p>
            </div>
          </div>

          {/* SECTION 3: PRODUCT IMAGES (PRIMARY & HOVER VIEW) */}
          <div className="bg-neutral-50 p-5 rounded-lg border border-brand-light space-y-4">
            <div className="border-b border-neutral-200 pb-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#1a175a]">3. Product Images (Front & Hover View)</h3>
                <p className="text-[11px] text-neutral-500">
                  Clearly define what customers see first, and what alternate image reveals when they hover over the product card.
                </p>
              </div>
              <span className="text-[10px] font-semibold text-neutral-400 self-start sm:self-auto">JPG, PNG, WebP up to 5MB</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Box 1: Primary Listing Image */}
              <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-2xs space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-blue-600" />
                    <label className="text-xs font-bold text-neutral-800 uppercase tracking-wider">
                      Primary / Front Image *
                    </label>
                  </div>
                  <span className="text-[10px] font-semibold bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full border border-blue-200">
                    Default View
                  </span>
                </div>
                <p className="text-[11px] text-neutral-500">
                  Displayed as the main front photo on the website product cards &amp; catalog.
                </p>

                {defaultProductImagePreview ? (
                  <div className="relative w-full h-44 border border-neutral-200 rounded-xl overflow-hidden shadow-xs group bg-neutral-900">
                    <img src={getImageUrl(defaultProductImagePreview)} alt="Primary Thumbnail" className="w-full h-full object-contain" />
                    <button
                      type="button"
                      onClick={() => { setDefaultProductImageFile(null); setDefaultProductImagePreview(null); }}
                      className="absolute top-2 right-2 bg-black/80 hover:bg-red-600 text-white p-1.5 rounded-full shadow-lg transition-colors"
                      title="Remove Primary Image"
                    >
                      <X size={14} />
                    </button>
                    <span className="absolute bottom-2 left-2 bg-black/70 backdrop-blur-xs text-white text-[10px] font-semibold px-2 py-0.5 rounded">
                      Front Photo
                    </span>
                  </div>
                ) : (
                  <label
                    onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setIsDraggingDefault(true); }}
                    onDragEnter={(e) => { e.preventDefault(); e.stopPropagation(); setIsDraggingDefault(true); }}
                    onDragLeave={(e) => { e.preventDefault(); e.stopPropagation(); setIsDraggingDefault(false); }}
                    onDrop={handleDefaultImageDrop}
                    className={`border-2 border-dashed ${isDraggingDefault ? 'border-[#1a175a] bg-blue-50/60 ring-2 ring-[#1a175a]/30' : 'border-neutral-300 hover:border-[#1a175a] bg-neutral-50/50 hover:bg-white'} rounded-xl h-44 flex flex-col items-center justify-center cursor-pointer transition-all group p-4 text-center`}
                  >
                    <Camera size={22} className={`text-neutral-400 group-hover:text-[#1a175a] transition-transform ${isDraggingDefault ? 'text-[#1a175a] scale-125' : ''}`} />
                    <span className="text-xs font-semibold text-neutral-700 mt-2">
                      Upload Primary Image
                    </span>
                    <span className="text-[10px] text-neutral-400 mt-0.5">Click to browse or drag &amp; drop</span>
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleDefaultImageSelect} className="hidden" />
                  </label>
                )}
              </div>

              {/* Box 2: Hover / Alternate Image */}
              <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-2xs space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-purple-600" />
                    <label className="text-xs font-bold text-neutral-800 uppercase tracking-wider">
                      Hover / Alternate Image
                    </label>
                  </div>
                  <span className="text-[10px] font-semibold bg-purple-50 text-purple-700 px-2 py-0.5 rounded-full border border-purple-200">
                    On-Hover View
                  </span>
                </div>
                <p className="text-[11px] text-neutral-500">
                  Revealed automatically when customer hovers over the card on desktop or taps on mobile.
                </p>

                {hoverImagePreview ? (
                  <div className="relative w-full h-44 border border-neutral-200 rounded-xl overflow-hidden shadow-xs group bg-neutral-900">
                    <img src={getImageUrl(hoverImagePreview)} alt="Hover Alternate" className="w-full h-full object-contain" />
                    <button
                      type="button"
                      onClick={() => { setHoverImageFile(null); setHoverImagePreview(null); }}
                      className="absolute top-2 right-2 bg-black/80 hover:bg-red-600 text-white p-1.5 rounded-full shadow-lg transition-colors"
                      title="Remove Hover Image"
                    >
                      <X size={14} />
                    </button>
                    <span className="absolute bottom-2 left-2 bg-purple-900/80 backdrop-blur-xs text-white text-[10px] font-semibold px-2 py-0.5 rounded">
                      Hover View
                    </span>
                  </div>
                ) : (
                  <label
                    onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setIsDraggingHover(true); }}
                    onDragEnter={(e) => { e.preventDefault(); e.stopPropagation(); setIsDraggingHover(true); }}
                    onDragLeave={(e) => { e.preventDefault(); e.stopPropagation(); setIsDraggingHover(false); }}
                    onDrop={handleHoverImageDrop}
                    className={`border-2 border-dashed ${isDraggingHover ? 'border-purple-600 bg-purple-50/60 ring-2 ring-purple-600/30' : 'border-neutral-300 hover:border-purple-600 bg-neutral-50/50 hover:bg-white'} rounded-xl h-44 flex flex-col items-center justify-center cursor-pointer transition-all group p-4 text-center`}
                  >
                    <Camera size={22} className={`text-neutral-400 group-hover:text-purple-600 transition-transform ${isDraggingHover ? 'text-purple-600 scale-125' : ''}`} />
                    <span className="text-xs font-semibold text-neutral-700 mt-2">
                      Upload Hover Image
                    </span>
                    <span className="text-[10px] text-neutral-400 mt-0.5">Click to browse or drag &amp; drop</span>
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleHoverImageSelect} className="hidden" />
                  </label>
                )}
              </div>
            </div>
          </div>

          {/* SECTION 4: VARIANT OPTIONS & COLOR PICKER */}
          <div className="bg-neutral-50 p-5 rounded-lg border border-brand-light space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-200 pb-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#1a175a]">4. Variant Options & Color Picker</h3>
                <p className="text-[11px] text-neutral-500">Select pre-determined options (Color, Size, Material) or type custom specs.</p>
              </div>
              <span className="text-xs font-bold text-neutral-600 bg-neutral-200 px-2 py-0.5 rounded">{optionRows.length} Options</span>
            </div>

            <div className="space-y-4">
              {optionRows.map((row) => {
                const optName = String(row.optionName || '');
                const isColor = optName.toLowerCase() === 'color';
                const selectedValue = Array.isArray(row.optionValue)
                  ? (row.optionValue[0] || '').trim()
                  : (String(row.optionValue || '').split(',')[0] || '').trim();

                const presets = resolvePresetValues(optName);

                const toggleValue = (valToToggle, hex = null) => {
                  const nextValue = selectedValue === valToToggle ? '' : valToToggle;
                  updateOptionRow(row.id, 'optionValue', nextValue);
                  if (isColor) updateOptionRow(row.id, 'savedColorHex', nextValue ? hex : null);
                };

                return (
                  <div key={row.id} className="bg-white p-4 sm:p-5 rounded-2xl border border-neutral-200 shadow-sm space-y-3 hover:border-neutral-300 transition-all">
                    {/* Header: Icon + Option Name + Red Remove Option */}
                    <div className="flex items-center justify-between border-b border-neutral-100 pb-2.5">
                      <div className="flex items-center gap-2">
                        {isColor ? (
                          <Palette size={16} className="text-[#1a175a] shrink-0" />
                        ) : optName.toLowerCase().includes('pocket') ? (
                          <Layers size={16} className="text-[#1a175a] shrink-0" />
                        ) : (
                          <Ruler size={16} className="text-neutral-500 shrink-0" />
                        )}
                        <OptionTypeSelect
                          value={row.optionName}
                          onChange={(newName) => updateOptionRow(row.id, 'optionName', newName)}
                          usedOptions={optionRows.map(r => r.optionName)}
                        />
                        <span className="text-red-500 font-bold text-xs">*</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeOptionRow(row.id)}
                        className="text-xs font-semibold text-red-600 hover:text-red-700 hover:underline flex items-center gap-1 transition-colors"
                      >
                        <X size={14} /> Remove Option
                      </button>
                    </div>

                    {/* Sub-row: Green Dashed Add Pill Button + Value Chips */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {row.showCustomInput ? (
                        <div className="flex items-center gap-1.5 bg-white border-2 border-emerald-500 rounded-full px-3 py-1 shadow-sm">
                          {isColor && (
                            <input
                              type="color"
                              value={row.colorHex || '#8B0000'}
                              onChange={e => updateOptionRow(row.id, 'colorHex', e.target.value)}
                              className="w-5 h-5 rounded-full cursor-pointer border-0 p-0"
                            />
                          )}
                          <input
                            type="text"
                            autoFocus
                            placeholder={`Type custom ${row.optionName || 'value'}...`}
                            value={row.customInput || ''}
                            onChange={e => updateOptionRow(row.id, 'customInput', e.target.value)}
                            onKeyDown={e => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                if (row.customInput?.trim()) {
                                  toggleValue(row.customInput.trim(), isColor ? (/^#[0-9a-f]{6}$/i.test(row.customInput.trim()) ? row.customInput.trim() : row.colorHex) : null);
                                  updateOptionRow(row.id, 'customInput', '');
                                  updateOptionRow(row.id, 'showCustomInput', false);
                                }
                              }
                            }}
                            className="text-xs font-medium focus:outline-none bg-transparent w-32 text-neutral-800"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (row.customInput?.trim()) {
                                toggleValue(row.customInput.trim(), isColor ? (/^#[0-9a-f]{6}$/i.test(row.customInput.trim()) ? row.customInput.trim() : row.colorHex) : null);
                                updateOptionRow(row.id, 'customInput', '');
                              }
                              updateOptionRow(row.id, 'showCustomInput', false);
                            }}
                            className="text-emerald-700 text-xs font-bold hover:text-emerald-900"
                          >
                            Set
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => updateOptionRow(row.id, 'showCustomInput', true)}
                          className="border-2 border-dashed border-emerald-500 text-emerald-600 bg-emerald-50/40 hover:bg-emerald-50 text-xs font-bold px-3 py-1.5 rounded-full transition-colors flex items-center gap-1 cursor-pointer"
                        >
                          <Plus size={14} /> Add {row.optionName || 'Option'}
                        </button>
                      )}

                      {/* Preset Option Values Chips (Single Value Selection) */}
                      {presets.map(val => {
                        const isSelected = selectedValue === val;
                        return (
                          <button
                            key={val}
                            type="button"
                            onClick={() => toggleValue(val)}
                            className={`text-xs font-medium px-3.5 py-1.5 rounded-full border transition-all cursor-pointer flex items-center gap-1.5 ${
                              isSelected
                                ? 'border-2 border-emerald-500 bg-emerald-50 text-emerald-950 font-bold shadow-sm'
                                : 'border-neutral-200 bg-white hover:bg-neutral-100 text-neutral-700'
                            }`}
                          >
                            {isColor && (
                              <span
                                className="w-3.5 h-3.5 rounded-full border border-neutral-300 shadow-sm flex-shrink-0 inline-block"
                                style={{ background: (isSelected && row.savedColorHex) || resolveColor(val) }}
                              />
                            )}
                            <span>{val}</span>
                          </button>
                        );
                      })}

                      {/* Custom Added Value Chip (if custom value selected and not in presets) */}
                      {selectedValue && !presets.includes(selectedValue) && (
                        <button
                          type="button"
                          onClick={() => toggleValue(selectedValue)}
                          className="text-xs font-bold px-3 py-1.5 rounded-full border-2 border-emerald-500 bg-emerald-50 text-emerald-950 flex items-center gap-1.5 shadow-sm cursor-pointer"
                        >
                          {isColor && (
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-neutral-300 shadow-sm flex-shrink-0 inline-block"
                              style={{ background: row.savedColorHex || resolveColor(selectedValue) }}
                            />
                          )}
                          <span>{selectedValue}</span>
                          <X size={12} className="text-emerald-700 hover:text-red-600 ml-0.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={addOptionRow}
                  disabled={!canAddOption}
                  className="bg-[#1a175a] text-white text-xs px-4 py-2 font-semibold uppercase tracking-wider rounded-lg flex items-center gap-1.5 hover:bg-[#120f40] transition-colors shadow-sm disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Plus size={14} /> Add Option
                </button>
                {!canAddOption && optionRows.length < 10 && (
                  <span className="text-[11px] text-neutral-500">
                    Select an option type and at least one value above to add another option.
                  </span>
                )}
              </div>
            </div>

            {/* Generated Variant Cards */}
            {productVariants.length > 0 && (
              <div className="pt-4 border-t border-neutral-200 space-y-4">
                {productVariants.map((v, vIdx) => {
                  const galleryCount = (v.existingImages?.length || 0) + (v.newFiles?.length || 0);

                  return (
                    <div key={v.id} className="bg-white p-5 border border-blue-200 rounded-xl shadow-sm space-y-4 hover:border-blue-400 transition-colors">
                      {/* Top Header: Selected Option Value Tags & Delete Action */}
                      <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                        <div className="flex items-center gap-2 flex-wrap">
                          {Object.entries(v.attributes || {}).map(([k, val]) => (
                            <span key={k} className="text-xs font-semibold bg-blue-50 text-[#1a175a] border border-blue-200 px-2.5 py-1 rounded-md">
                              {k}: <strong className="font-bold">{val}</strong>
                            </span>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeVariantRow(v.id)}
                          className="p-1.5 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                          title="Remove Variant"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>

                      {/* Row 1: SKU CODE, STOCK QTY, LOW STOCK THRESHOLD */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-600 mb-1">SKU CODE</label>
                          <input
                            type="text"
                            value={v.sku}
                            onChange={e => updateVariantRow(v.id, 'sku', e.target.value)}
                            placeholder="SKU Code"
                            className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-xs font-sans font-medium text-neutral-800 focus:outline-none focus:border-[#1a175a] bg-white"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-600 mb-1">STOCK QTY</label>
                          <input
                            type="number"
                            value={v.stock !== undefined ? v.stock : ''}
                            onChange={e => updateVariantRow(v.id, 'stock', e.target.value)}
                            placeholder="0"
                            className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-xs font-sans font-medium text-neutral-800 focus:outline-none focus:border-[#1a175a] bg-white"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-600 mb-1">LOW STOCK THRESHOLD</label>
                          <input
                            type="number"
                            value={v.lowStockThreshold || '10'}
                            onChange={e => updateVariantRow(v.id, 'lowStockThreshold', e.target.value)}
                            placeholder="10"
                            className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-xs font-sans font-medium text-neutral-800 focus:outline-none focus:border-[#1a175a] bg-white"
                          />
                        </div>
                      </div>

                      {/* Row 2: Pricing (₹ INR Only) */}
                      <div className="bg-neutral-50/80 p-3.5 rounded-xl border border-neutral-200/80 space-y-3">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-[#1a175a]" />
                          <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-700">
                            Pricing (INR ₹)
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          {/* 1. SELLING PRICE (₹) */}
                          <div>
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-700 mb-1">
                              SELLING PRICE (₹) *
                            </label>
                            <div className="relative rounded-lg shadow-sm">
                              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-2.5">
                                <span className="text-neutral-500 font-bold text-xs">₹</span>
                              </div>
                              <input
                                type="number"
                                step="1"
                                min="0"
                                value={v.price !== undefined ? v.price : ''}
                                onChange={e => handleVariantPriceChange(v.id, e.target.value)}
                                placeholder="0.00"
                                className="w-full pl-7 pr-3 py-2 text-xs font-sans font-semibold text-neutral-900 bg-white border border-neutral-300 focus:border-[#1a175a] focus:ring-1 focus:ring-[#1a175a] rounded-lg outline-none transition-all"
                              />
                            </div>
                            <p className="text-[9px] text-neutral-400 mt-1">Base price in INR</p>
                          </div>

                          {/* 2. MRP (₹) */}
                          <div>
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-700 mb-1">
                              MRP / COMPARE (₹)
                            </label>
                            <div className="relative rounded-lg shadow-sm">
                              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-2.5">
                                <span className="text-neutral-500 font-bold text-xs">₹</span>
                              </div>
                              <input
                                type="number"
                                step="1"
                                min="0"
                                value={v.mrp !== undefined ? v.mrp : ''}
                                onChange={e => handleVariantMrpChange(v.id, e.target.value)}
                                placeholder="0.00"
                                className="w-full pl-7 pr-3 py-2 text-xs font-sans font-semibold text-neutral-900 bg-white border border-neutral-300 focus:border-[#1a175a] focus:ring-1 focus:ring-[#1a175a] rounded-lg outline-none transition-all"
                              />
                            </div>
                            <p className="text-[9px] text-neutral-400 mt-1">Base MRP in INR</p>
                          </div>
                        </div>
                      </div>

                      {/* Main Variant Image (PDP / Cart / Checkout Display) */}
                      <div className="space-y-1.5 pt-2 border-t border-neutral-100">
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-600">
                          Main Variant Image * (PDP / Cart / Checkout Display) • Recommended 400×400px (1:1) • Max: 3MB
                        </label>
                        {v.mainImagePreview ? (
                          <div className="relative w-24 h-24 border border-neutral-300 rounded-xl overflow-hidden shadow-md bg-neutral-900">
                            <img src={v.mainImagePreview} alt="Main Variant" className="w-full h-full object-cover" />
                            <button
                              type="button"
                              onClick={() => {
                                updateVariantRow(v.id, 'mainImagePreview', '');
                                updateVariantRow(v.id, 'mainImageFile', null);
                              }}
                              className="absolute top-1.5 right-1.5 bg-black/80 hover:bg-red-600 text-white p-1 rounded-full shadow transition-colors"
                            >
                              <X size={12} />
                            </button>
                          </div>
                        ) : (
                          <label
                            onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                            onDragEnter={(e) => { e.preventDefault(); e.stopPropagation(); }}
                            onDrop={async (e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              const file = e.dataTransfer?.files?.[0];
                              if (file) {
                                await processVariantMainImage(v.id, file);
                              }
                            }}
                            className="border-2 border-dashed border-neutral-300 hover:border-[#1a175a] bg-white hover:bg-neutral-50/50 rounded-xl p-4 flex flex-col items-center justify-center cursor-pointer transition-all group"
                          >
                            <div className="flex items-center gap-1.5 text-xs text-neutral-500 font-medium group-hover:text-neutral-800">
                              <Camera size={16} className="text-neutral-400 group-hover:text-[#1a175a]" />
                              <span>Click to <strong>browse</strong> or <strong>drag & drop</strong> main image</span>
                            </div>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              onChange={async e => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  await processVariantMainImage(v.id, file);
                                }
                                e.target.value = '';
                              }}
                              className="hidden"
                            />
                          </label>
                        )}
                      </div>

                      {/* Variant Gallery (Max 5 Images) */}
                      <div className="space-y-1.5 pt-2 border-t border-neutral-100">
                        <div className="flex justify-between items-center">
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-600">
                            VARIANT GALLERY (MAX 5 IMAGES)
                          </label>
                          <span className="text-[10px] font-mono font-bold text-orange-600">{galleryCount} / 5</span>
                        </div>
                        <div className="flex items-center gap-2 overflow-x-auto py-1 custom-scrollbar">
                          {v.existingImages?.map((imgUrl, iIdx) => (
                            <div key={`exist-${iIdx}`} className="relative w-14 h-14 border border-neutral-300 rounded-lg overflow-hidden flex-shrink-0 bg-neutral-100">
                              <img src={imgUrl} alt={`Variant ${iIdx + 1}`} className="w-full h-full object-cover" />
                              <span className="absolute top-0.5 left-0.5 bg-black/70 text-white text-[8px] font-bold px-1 rounded">#{iIdx + 1}</span>
                              <button
                                type="button"
                                onClick={() => removeVariantRowImage(v.id, false, iIdx)}
                                className="absolute top-0.5 right-0.5 bg-red-600 text-white p-0.5 rounded-full opacity-90 hover:opacity-100 shadow"
                              >
                                <X size={10} />
                              </button>
                            </div>
                          ))}
                          {v.newFiles?.map((file, iIdx) => {
                            const globalPos = (v.existingImages?.length || 0) + iIdx + 1;
                            return (
                              <div key={`new-${iIdx}`} className="relative w-14 h-14 border-2 border-[#1a175a]/60 rounded-lg overflow-hidden flex-shrink-0 bg-neutral-100">
                                <img src={file.preview} alt={`Upload ${globalPos}`} className="w-full h-full object-cover" />
                                <span className="absolute top-0.5 left-0.5 bg-[#1a175a] text-white text-[8px] font-bold px-1 rounded">#{globalPos}</span>
                                <button
                                  type="button"
                                  onClick={() => removeVariantRowImage(v.id, true, iIdx)}
                                  className="absolute top-0.5 right-0.5 bg-red-600 text-white p-0.5 rounded-full opacity-90 hover:opacity-100 shadow"
                                >
                                  <X size={10} />
                                </button>
                              </div>
                            );
                          })}
                          {galleryCount < 5 && (
                            <label
                              onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                              onDragEnter={(e) => { e.preventDefault(); e.stopPropagation(); }}
                              onDrop={async (e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                const files = Array.from(e.dataTransfer?.files || []);
                                if (files.length > 0) {
                                  await processVariantGalleryFiles(v.id, files);
                                }
                              }}
                              className="w-14 h-14 border-2 border-dashed border-neutral-300 hover:border-[#1a175a] flex flex-col items-center justify-center text-neutral-400 hover:text-[#1a175a] cursor-pointer rounded-lg bg-neutral-50 transition-colors"
                              title="Click to browse or drop images here"
                            >
                              <Plus size={16} />
                              <span className="text-[9px] font-semibold">Image</span>
                              <input
                                type="file"
                                multiple
                                accept="image/jpeg,image/png,image/webp"
                                onChange={e => handleVariantRowFilesSelect(v.id, e)}
                                className="hidden"
                              />
                            </label>
                          )}
                        </div>
                      </div>

                      {/* Variant-Wise Custom Embroidery */}
                      <VariantEmbroiderySection
                        value={v.customEmbroidery}
                        onChange={(nextEmb) => updateVariantRow(v.id, 'customEmbroidery', nextEmb)}
                        productEmbroideryAllowed={form.isEmbroideryAvailable !== false}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* SECTION 5: STATUS & STOREFRONT TOGGLES */}
          <div className="bg-neutral-50 p-5 rounded-lg border border-brand-light space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#1a175a] border-b border-neutral-200 pb-2">5. Status & Storefront Toggles</h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="flex items-center justify-between bg-white p-3 border border-brand-light rounded-sm cursor-pointer">
                <span className="text-xs font-semibold text-neutral-700">New Arrival</span>
                <Switch checked={form.isNewArrival} onChange={val => set('isNewArrival', typeof val === 'boolean' ? val : Boolean(val?.target?.checked))} />
              </label>

              <label className="flex items-center justify-between bg-white p-3 border border-brand-light rounded-sm cursor-pointer">
                <span className="text-xs font-semibold text-neutral-700">Best Seller</span>
                <Switch checked={form.isBestSeller} onChange={val => set('isBestSeller', typeof val === 'boolean' ? val : Boolean(val?.target?.checked))} />
              </label>

              <label className="flex items-center justify-between bg-white p-3 border border-brand-light rounded-sm cursor-pointer">
                <span className="text-xs font-semibold text-neutral-700">Featured</span>
                <Switch checked={Boolean(form.isFeatured)} onChange={val => set('isFeatured', typeof val === 'boolean' ? val : Boolean(val?.target?.checked))} />
              </label>


              <label className="flex items-center justify-between bg-white p-3 border border-brand-light rounded-sm cursor-pointer">
                <span className="text-xs font-semibold text-neutral-700">Active (Visible)</span>
                <Switch checked={form.isActive} onChange={val => set('isActive', typeof val === 'boolean' ? val : Boolean(val?.target?.checked))} />
              </label>

              <label className="flex items-center justify-between bg-white p-3 border border-brand-light rounded-sm cursor-pointer col-span-2">
                <div>
                  <span className="text-xs font-semibold text-neutral-800 block">Custom Embroidery Allowed</span>
                  <span className="text-[11px] text-neutral-500">Allow customers to personalize this garment with doctor name, medical icons, or crest logo</span>
                </div>
                <Switch checked={form.isEmbroideryAvailable !== false} onChange={val => set('isEmbroideryAvailable', typeof val === 'boolean' ? val : Boolean(val?.target?.checked))} />
              </label>

              {form.isEmbroideryAvailable !== false && (
                <div className="col-span-2 space-y-3">
                  {productVariants.length === 0 && (
                    <VariantEmbroiderySection
                      value={defaultEmbroidery}
                      onChange={setDefaultEmbroidery}
                      productEmbroideryAllowed={true}
                    />
                  )}
                  <div className="bg-neutral-50/70 p-3 border border-brand-light rounded-sm space-y-1.5">
                    <label className="block text-xs font-semibold text-neutral-800">
                      Custom Embroidery Studio Mockup Image (Optional)
                    </label>
                    <input
                      type="text"
                      value={form.embroideryMockupImage || ''}
                      onChange={(e) => set('embroideryMockupImage', e.target.value)}
                      placeholder="e.g. /uploads/products/chest-closeup-navy.png (Leave empty to use ANR photorealistic mockup)"
                      className="w-full px-3 py-2 text-xs border border-brand-light rounded-sm focus:outline-none focus:border-[#1a175a] bg-white"
                    />
                    <p className="text-[10px] text-neutral-500">
                      Fallback close-up image used when a variant does not have its own Top/Bottom embroidery image.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Footer Action Buttons */}
          <div className="flex items-center justify-between pt-4 border-t border-brand-light">
            {/* Preview Product button commented out as requested */}
            {/* <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="px-4 py-2 text-xs font-bold text-neutral-800 bg-neutral-100 hover:bg-neutral-200 border border-neutral-300 rounded-sm transition-colors flex items-center gap-1.5 uppercase tracking-wider"
            >
              <Eye size={14} className="text-[#1a175a]" /> Preview Product
            </button> */}
            <div />

            <div className="flex gap-3">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="px-5 py-2 text-xs font-semibold text-neutral-600 hover:text-neutral-900 border border-neutral-300 rounded-sm transition-colors uppercase tracking-wider disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2 text-xs font-bold text-white bg-[#1a175a] hover:bg-[#120f40] rounded-lg transition-colors uppercase tracking-wider shadow-sm disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {saving ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    {uploadProgress !== null && uploadProgress > 0 ? `${uploadProgress}%` : (product ? 'Updating...' : 'Saving...')}
                  </>
                ) : (
                  product ? 'Update Product' : 'Add Product'
                )}
              </button>
            </div>
          </div>
        </form>
      </motion.div>

      {/* Live Storefront Preview Modal */}
      <AnimatePresence>
        {previewOpen && (
          <ProductLivePreviewModal
            product={constructedPreviewProduct}
            onClose={() => setPreviewOpen(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

// ── Main Products Admin Page ────────────────────────────────────────────────
const ProductsAdminPage = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { items, loading, total, totalPages, page: serverPage, limit: serverLimit } = useSelector(s => s.products);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [categories, setCategories] = useState([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [previewProduct, setPreviewProduct] = useState(null);

  useEffect(() => {
    api.get('/categories?all=true')
      .then((res) => setCategories(res.data?.categories || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    dispatch(fetchAdminProducts({
      search: search || undefined,
      category: selectedCategory || undefined,
      page,
      limit,
    }));
  }, [search, selectedCategory, page, limit, dispatch]);

  // Deleting the last row of the last page would otherwise leave an empty table
  useEffect(() => {
    if (!loading && totalPages >= 1 && page > totalPages) {
      setPage(totalPages);
    }
  }, [loading, totalPages, page]);

  const handleSave = async (form) => {
    setSaving(true);
    setUploadProgress(0);
    try {
      const onUploadProgress = (pe) => {
        if (pe.total) {
          const pct = Math.round((pe.loaded / pe.total) * 100);
          setUploadProgress(pct);
        }
      };

      if (editing) {
        await dispatch(updateProduct({ id: editing.id, data: form, onUploadProgress })).unwrap();
        toast.success('Product updated successfully');
      } else {
        await dispatch(createProduct({ data: form, onUploadProgress })).unwrap();
        toast.success('Product created successfully');
      }
      setModalOpen(false);
      setEditing(null);
      dispatch(fetchAdminProducts({
        search: search || undefined,
        category: selectedCategory || undefined,
        page,
        limit,
      }));
    } catch (err) {
      const errMsg = typeof err === 'string' ? err : (err?.message || err?.error || 'Failed to save product');
      toast.error(errMsg);
    } finally {
      setSaving(false);
      setUploadProgress(null);
    }
  };

  const executeDelete = async (id) => {
    try {
      await dispatch(deleteProduct(id)).unwrap();
      toast.success('Product deleted successfully');
      dispatch(fetchAdminProducts({
        search: search || undefined,
        category: selectedCategory || undefined,
        page,
        limit,
      }));
    } catch (err) {
      toast.error(typeof err === 'string' ? err : 'Failed to delete product');
    }
  };

  const handleDelete = (id) => {
    toast((t) => (
      <div className="flex flex-col items-center text-center gap-2 p-1">
        <p className="text-sm font-semibold text-neutral-800">Confirm Deletion</p>
        <p className="text-xs text-neutral-600 max-w-xs">Are you sure you want to delete this product?</p>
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
    ), {
      duration: 6000,
      position: 'top-center'
    });
  };

  const { admin } = useSelector((s) => s.auth);
  const canAddProduct = checkPermission(admin, 'add_product');
  const canEditProduct = checkPermission(admin, 'edit_product');
  const canDeleteProduct = checkPermission(admin, 'delete_product');
  const canShowActions = canEditProduct || canDeleteProduct;

  const tableHeaders = ['Image', 'Name', 'Category', 'Price', 'Stock', 'Status'];
  if (canShowActions) tableHeaders.push('Actions');

  return (
    <AdminLayout title="Products">
      {canAddProduct && (
        <div className="mb-6 flex justify-end">
          <button onClick={() => navigate('/products/new')} className="btn-primary flex items-center gap-2 whitespace-nowrap" id="add-product-btn">
            <Plus size={16} /> Add Product
          </button>
        </div>
      )}

      {/* Category Filter Tabs */}
      {categories.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-4 scrollbar-none">
          <button
            type="button"
            onClick={() => { setSelectedCategory(''); setPage(1); }}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all shadow-2xs ${
              selectedCategory === ''
                ? 'bg-[#1a175a] text-white shadow-sm'
                : 'bg-white text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 border border-neutral-200'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => { setSelectedCategory(String(cat.id)); setPage(1); }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all shadow-2xs ${
                String(selectedCategory) === String(cat.id)
                  ? 'bg-[#1a175a] text-white shadow-sm'
                  : 'bg-white text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 border border-neutral-200'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      )}

      <div className="bg-white rounded-xl shadow-sm overflow-hidden">
        <PaginationTop
          search={search}
          onSearchChange={(s) => { setSearch(s); setPage(1); }}
          searchPlaceholder="Search products..."
          currentPage={page}
          totalItems={total || 0}
          limit={limit}
          onLimitChange={(l) => { setLimit(l); setPage(1); }}
        />
        <div className="overflow-x-auto">
          <table className="w-full text-sm" aria-label="Products table">
            <thead>
              <tr className="bg-brand-light/40 text-left">
                {tableHeaders.map(h => (
                  <th key={h} className="px-4 py-3 text-xs font-semibold text-brand-grey uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [...Array(8)].map((_, i) => (
                  <tr key={i} className="border-b border-brand-light">
                    {[...Array(tableHeaders.length)].map((_, j) => <td key={j} className="px-4 py-3"><div className="skeleton h-4 w-16" /></td>)}
                  </tr>
                ))
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={tableHeaders.length} className="px-4 py-12 text-center text-sm text-neutral-500">
                    {search ? `No products found matching "${search}".` : 'No products found.'}
                  </td>
                </tr>
              ) : items.map(product => (
                <tr key={product.id} className="border-b border-brand-light hover:bg-brand-light/20 transition-colors">
                  <td className="px-4 py-3">
                    <img src={product.defaultProductImage || product.images?.[0] || product.variants?.[0]?.image || 'https://images.unsplash.com/photo-1469334031218-e382a71b716b?w=80'} alt={product.name} className="w-10 h-12 object-cover rounded" />
                  </td>
                  <td className="px-4 py-3 font-medium text-brand-text max-w-xs truncate" title={product.name}>{product.name}</td>
                  <td className="px-4 py-3 text-brand-grey">{product.category?.name || '—'}</td>
                  <td className="px-4 py-3 font-semibold">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {/* product.price / comparePrice / stock are kept in sync with the variants by the server */}
                      <span>{fmt(product.price)}</span>
                      {(() => {
                        const inrMrp = product.comparePrice;
                        return inrMrp && Number(inrMrp) > Number(product.price) ? (
                          <span className="text-xs text-neutral-400 line-through">{fmt(inrMrp)}</span>
                        ) : null;
                      })()}
                    </div>

                  </td>
                  <td className="px-4 py-3">
                    {(() => {
                      const variantList = Array.isArray(product.variants) ? product.variants : [];
                      const displayStock = variantList.length > 0
                        ? variantList.reduce((sum, v) => sum + (parseInt(v.stock, 10) || 0), 0)
                        : (parseInt(product.stock, 10) || 0);
                      return (
                        <span className={`font-semibold ${displayStock > 0 ? 'text-green-600' : 'text-red-500'}`}>
                          {displayStock > 0 ? `${displayStock} in stock` : 'Out of stock'}
                        </span>
                      );
                    })()}
                  </td>


                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${product.isActive ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                      {product.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  {canShowActions && (
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        {canEditProduct && (
                          <button onClick={() => navigate(`/products/${product.id}/edit`)} className="p-1.5 text-brand-grey hover:text-[#1a175a] transition-colors" title="Edit">
                            <Edit2 size={14} />
                          </button>
                        )}
                        {canDeleteProduct && (
                          <button onClick={() => handleDelete(product.id)} className="p-1.5 text-brand-grey hover:text-red-400 transition-colors" title="Delete">
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <PaginationBottom
          currentPage={page}
          totalPages={totalPages || 1}
          totalItems={total || 0}
          onPageChange={(p) => setPage(p)}
        />
      </div>

      <AnimatePresence>
        {previewProduct && <ProductLivePreviewModal product={previewProduct} onClose={() => setPreviewProduct(null)} />}
      </AnimatePresence>
    </AdminLayout>
  );
};

export default ProductsAdminPage;