import { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, Plus, Trash2, X, ChevronDown, Check, RefreshCw, Camera, Palette, Ruler, Layers, Search, AlertTriangle
} from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import Switch from '../components/Switch';
import Loader from '../components/Loader';
import VariantEmbroiderySection, { createInitialEmbroideryState, serializeEmbroideryPayload } from '../components/VariantEmbroiderySection';
import { createProduct, updateProduct, fetchAdminProducts } from '../redux/slices/productsSlice';
import { getImageUrl } from '../utils/imageUrl';
import { validateImageDimensionsAndSize } from '../utils/fileValidation';
import api from '../services/api';
import toast from 'react-hot-toast';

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

const PRESET_OPTION_NAMES = ['Top Size', 'Bottom Size', 'Size', 'Color', 'Pocket Style'];

const PRESET_VALUES_BY_OPTION = {
  'Top Size': ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', 'FREE SIZE'],
  'Bottom Size': ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', 'FREE SIZE'],
  Size: ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', 'FREE SIZE'],
  Color: ['Black', 'White', 'Red', 'Blue', 'Green', 'Gray', 'Navy', 'Pink', 'Gold', 'Brown'],
  'Pocket Style': ['1 Pocket', '2 Pockets', '3 Pockets', '4 Pockets', '5 Pockets', '6 Pockets'],
};

const resolvePresetValues = (optName = '') => {
  if (!optName || !String(optName).trim()) return [];
  const raw = String(optName).trim();
  if (PRESET_VALUES_BY_OPTION[raw]) return PRESET_VALUES_BY_OPTION[raw].slice(0, 8);
  const lower = raw.toLowerCase();
  for (const [key, val] of Object.entries(PRESET_VALUES_BY_OPTION)) {
    if (key.toLowerCase() === lower) return val.slice(0, 8);
  }
  const norm = lower.replace(/s$/, '');
  for (const [key, val] of Object.entries(PRESET_VALUES_BY_OPTION)) {
    if (key.toLowerCase().replace(/s$/, '') === norm) return val.slice(0, 8);
  }
  for (const [key, val] of Object.entries(PRESET_VALUES_BY_OPTION)) {
    if (lower.includes(key.toLowerCase()) || key.toLowerCase().includes(lower)) return val.slice(0, 8);
  }
  return [];
};

const EMPTY_FORM = {
  name: '', slug: '', shortDescription: '', description: '', price: '', comparePrice: '',
  stock: '', sku: '', categoryId: '', subCategoryId: '',
  gstRate: '0',
  gstType: 'inclusive',
  weight: '', length: '', breadth: '', height: '',
  isFeatured: false,
  isNewArrival: false, isBestSeller: false, isActive: true, isEmbroideryAvailable: true,
  defaultProductImage: null,
  filterGender: '', filterFabric: '', filterStyle: '', filterPockets: '', filterCollection: '',
  detailsAndFit: '',
  fabricAndCare: '',
  returnAndExchange: '',
};

const parseGstValue = (raw) => {
  const cleaned = String(raw ?? '').replace(/%/g, '').trim();
  if (cleaned === '') return '0';
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? String(Math.round(n)) : '0';
};

const formatGstPercent = (raw) => {
  const n = parseFloat(String(raw ?? '').replace(/%/g, '').trim());
  if (!Number.isFinite(n) || n < 0) return '0%';
  return `${Math.round(n)}%`;
};

const FABRIC_SUGGESTIONS = ['Classic', 'Ecoflex', 'Ecoflex Lite', 'Fleece'];

const parseAttrs = (raw) => {
  if (typeof raw === 'string') {
    try { return JSON.parse(raw) || {}; } catch { return {}; }
  }
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
};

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

const numOrNull = (val) => {
  if (val === undefined || val === null || String(val).trim() === '' || String(val).trim() === 'null') return null;
  return Number(val);
};

const sanitizeMinOne = (val) => {
  if (val === '') return '';
  const n = Math.floor(Number(val));
  return !Number.isFinite(n) || n < 1 ? '1' : String(n);
};

const handleMinOneKeyDown = (e, currentVal) => {
  if (['-', '+', 'e', 'E', '.'].includes(e.key)) {
    e.preventDefault();
    return;
  }
  if (e.key === 'ArrowDown' && (currentVal === '' || Number(currentVal) <= 1)) {
    e.preventDefault();
  }
};

const toFieldValue = (val, fallback = '') => (val !== undefined && val !== null && val !== '' ? String(val) : String(fallback ?? ''));

const parseBool = (val, defaultVal = false) => {
  if (val === undefined || val === null) return defaultVal;
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val === 1;
  if (typeof val === 'string') return val.toLowerCase() === 'true' || val === '1';
  return Boolean(val);
};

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
    <div className="relative w-full min-w-[180px]" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        className="w-full border border-neutral-300 px-3 py-2 text-xs rounded-lg bg-white flex items-center justify-between cursor-pointer hover:border-[#1a175a] focus:border-[#1a175a] transition-colors font-medium text-neutral-800 shadow-2xs"
      >
        <span className={value ? 'text-neutral-900 font-semibold' : 'text-neutral-400'}>
          {value || 'Select type...'}
        </span>
        <ChevronDown size={14} className={`text-neutral-500 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute left-0 top-full mt-1.5 w-full min-w-[220px] bg-white border border-neutral-200 shadow-2xl rounded-xl z-50 p-2.5 space-y-2">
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

          <div className="max-h-48 overflow-y-auto space-y-1 py-0.5">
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
                  className={`w-full text-left px-3 py-2 text-xs rounded-md flex items-center justify-between transition-colors ${isSelected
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

const ProductFormInner = ({ product, categories, subCategories, saving, uploadProgress, onSave, onCancel }) => {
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
    gstRate: parseGstValue(product.gstRate),
    gstType: product.gstType === 'exclusive' ? 'exclusive' : 'inclusive',
    weight: toFieldValue(product.weight),
    length: toFieldValue(product.length),
    breadth: toFieldValue(product.breadth),
    height: toFieldValue(product.height),
    isFeatured: parseBool(product.isFeatured),
    isNewArrival: parseBool(product.isNewArrival),
    isBestSeller: parseBool(product.isBestSeller),
    isActive: parseBool(product.isActive, true),
    isEmbroideryAvailable: parseBool(product.isEmbroideryAvailable, true),
    defaultProductImage: product.defaultProductImage || product.images?.[0] || null,
    ...(() => {
      const attrs = parseAttrs(product.attributes);
      const filters = parseAttrs(attrs.filters);
      const sections = parseAttrs(attrs.productSections);
      return {
        filterGender: filters.gender || '',
        filterFabric: filters.fabric || '',
        filterStyle: joinList(filters.style),
        filterPockets: joinList(filters.pockets),
        filterCollection: joinList(filters.collection),
        detailsAndFit: sections.detailsAndFit || '',
        fabricAndCare: sections.fabricAndCare || '',
        returnAndExchange: sections.returnAndExchange || '',
      };
    })(),
  } : { ...EMPTY_FORM });

  const [specRows, setSpecRows] = useState(() => {
    const attrs = parseAttrs(product?.attributes);
    if (Array.isArray(attrs.specifications) && attrs.specifications.length > 0) {
      return attrs.specifications.map((s, idx) => ({
        id: Date.now() + idx,
        label: String(s?.label || ''),
        value: String(s?.value || ''),
      }));
    }
    return [];
  });

  const [completeLookIds, setCompleteLookIds] = useState(() => {
    const attrs = parseAttrs(product?.attributes);
    if (Array.isArray(attrs.completeLook)) {
      return attrs.completeLook.map(Number).filter(n => Number.isInteger(n) && n > 0);
    }
    return [];
  });
  const [catalogProducts, setCatalogProducts] = useState([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [lookSearch, setLookSearch] = useState('');

  useEffect(() => {
    let alive = true;
    setCatalogLoading(true);
    api.get('/products', { params: { limit: 200, admin: true } })
      .then((res) => {
        if (!alive) return;
        const list = Array.isArray(res.data?.products)
          ? res.data.products
          : Array.isArray(res.data?.data?.products)
            ? res.data.data.products
            : Array.isArray(res.data)
              ? res.data
              : [];
        setCatalogProducts(list);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setCatalogLoading(false);
      });
    return () => { alive = false; };
  }, []);

  const [optionRows, setOptionRows] = useState(() => {
    if (product && Array.isArray(product.variants) && product.variants.length > 0) {
      const defaultVar = product.variants[0];
      const aggregated = new Map();
      const firstColorHex = defaultVar.colorHex || '#8B0000';
      const rawAttrs = typeof defaultVar.attributes === 'string'
        ? (() => { try { return JSON.parse(defaultVar.attributes) || {}; } catch { return {}; } })()
        : (defaultVar.attributes || {});
      Object.entries(rawAttrs).forEach(([k, val]) => {
        const keyStr = String(k || '').trim();
        const valStr = Array.isArray(val) ? val.join(', ') : (val !== null && val !== undefined ? String(val).trim() : '');
        if (!keyStr || !valStr) return;
        if (!aggregated.has(keyStr)) aggregated.set(keyStr, []);
        valStr.split(',').map(s => s.trim()).filter(Boolean).forEach((item) => {
          if (!aggregated.get(keyStr).some(existing => existing.toLowerCase() === item.toLowerCase())) {
            aggregated.get(keyStr).push(item);
          }
        });
      });
      if (aggregated.size > 0) {
        return Array.from(aggregated.entries()).map(([keyStr, vals], i) => {
          const valStr = vals.join(', ');
          return {
            id: Date.now() + i,
            optionName: keyStr,
            optionValue: valStr,
            colorHex: firstColorHex,
            savedColorHex: keyStr.toLowerCase() === 'color' ? firstColorHex : null,
          };
        });
      }
    }
    return [{ id: Date.now(), optionName: 'Size', optionValue: '', colorHex: '#8B0000' }];
  });

  const [applyOptionBackfill, setApplyOptionBackfill] = useState(true);
  const [optionBackfillDefaults, setOptionBackfillDefaults] = useState({});

  // Detect option keys added to Default Variant that are missing on existing sibling variants
  const missingOptionsInfo = useMemo(() => {
    if (!product?.id || !Array.isArray(product.variants) || product.variants.length <= 1) {
      return [];
    }
    const siblingVariants = product.variants.slice(1);
    const parsedSiblingAttrs = siblingVariants.map((sv) => {
      let attrs = sv.attributes || {};
      if (typeof attrs === 'string') {
        try { attrs = JSON.parse(attrs) || {}; } catch { attrs = {}; }
      }
      return (attrs && typeof attrs === 'object' && !Array.isArray(attrs)) ? attrs : {};
    });

    const results = [];
    optionRows.forEach((row) => {
      const optName = String(row.optionName || '').trim();
      const rawVal = Array.isArray(row.optionValue) ? row.optionValue.join(', ') : String(row.optionValue || '');
      const firstVal = rawVal.split(',').map(v => v.trim()).filter(Boolean)[0] || '';
      if (!optName || !firstVal) return;

      const missingCount = parsedSiblingAttrs.reduce((acc, attrs) => {
        const matchKey = Object.keys(attrs).find(k => k.trim().toLowerCase() === optName.toLowerCase());
        const hasVal = matchKey && String(attrs[matchKey] ?? '').trim() !== '';
        return hasVal ? acc : acc + 1;
      }, 0);

      if (missingCount > 0) {
        results.push({
          optionName: optName,
          firstValue: firstVal,
          missingCount,
          totalSiblings: siblingVariants.length,
        });
      }
    });
    return results;
  }, [product, optionRows]);

  useEffect(() => {
    if (missingOptionsInfo.length === 0) return;
    setOptionBackfillDefaults((prev) => {
      let changed = false;
      const next = { ...prev };
      missingOptionsInfo.forEach(({ optionName, firstValue }) => {
        if (next[optionName] === undefined) {
          next[optionName] = firstValue;
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [missingOptionsInfo]);

  const generateAutoVariantSku = useCallback((baseSku, _productName, _combo, idx = 0) => {
    if (product?.id) {
      return `SKU-P${product.id}-V${idx + 1}`;
    }
    if (baseSku && baseSku.trim() !== '') {
      const cleanPrefix = baseSku.trim().toUpperCase().replace(/^SKU-/, '');
      return `SKU-${cleanPrefix}-V${idx + 1}`;
    }
    return `SKU-P-V${idx + 1}`;
  }, [product]);

  const [productVariants, setProductVariants] = useState(() => {
    if (product && Array.isArray(product.variants) && product.variants.length > 0) {
      return [product.variants[0]].map((primaryVar, idx) => {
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
          price: toFieldValue(primaryVar.price, product.price),
          mrp: toFieldValue(primaryVar.mrp),
          stock: toFieldValue(primaryVar.stock, product.stock ?? '0'),
          lowStockThreshold: toFieldValue(primaryVar.lowStockThreshold, '10'),
          gstRate: formatGstPercent(product?.gstRate || primaryVar.gstRate || '0%'),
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
      if (vals.length > 0) optionMap.push({ name, vals });
    });

    if (optionMap.length === 0) {
      setProductVariants([]);
      return;
    }

    const cartesian = (arrays) => arrays.reduce((acc, curr) => acc.flatMap(d => curr.vals.map(e => ({ ...d, [curr.name]: e }))), [{}]);
    const combinations = cartesian(optionMap);
    const fallbackColorHex = validRows.find(r => r.optionName.toLowerCase() === 'color')?.savedColorHex || null;

    setProductVariants(prev => {
      const existingMap = new Map();
      const colorHexByName = new Map();
      prev.forEach(v => {
        const key = Object.entries(v.attributes || {})
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, val]) => `${k.trim().toLowerCase()}:${String(val).trim().toLowerCase()}`)
          .join('|');
        existingMap.set(key, v);

        const cEntry = Object.entries(v.attributes || {}).find(([k]) => k.trim().toLowerCase() === 'color');
        if (cEntry && v.colorHex) {
          colorHexByName.set(String(cEntry[1]).trim().toLowerCase(), v.colorHex);
        }
      });

      return combinations.map((combo, idx) => {
        const key = Object.entries(combo)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, val]) => `${k.trim().toLowerCase()}:${String(val).trim().toLowerCase()}`)
          .join('|');
        const existing = existingMap.get(key);
        const generatedSku = generateAutoVariantSku(form.sku, form.name, combo, idx);

        const comboColorEntry = Object.entries(combo).find(([k]) => k.trim().toLowerCase() === 'color');
        const comboColorKey = comboColorEntry ? String(comboColorEntry[1]).trim().toLowerCase() : '';
        const resolvedComboHex =
          existing?.colorHex ||
          (comboColorKey && colorHexByName.get(comboColorKey)) ||
          (comboColorEntry ? resolveColor(comboColorEntry[1]) : null) ||
          fallbackColorHex;

        if (existing) {
          const currentSku = (existing.sku && existing.sku.trim() !== '') ? existing.sku : generatedSku;
          return {
            ...existing,
            attributes: combo,
            colorHex: resolvedComboHex,
            sku: currentSku,
            customEmbroidery: existing.customEmbroidery || createInitialEmbroideryState(null),
          };
        }

        return {
          id: Date.now() + Math.random() + idx,
          sku: generatedSku,
          price: form.price || '',
          mrp: form.comparePrice || '',
          stock: form.stock || '',
          lowStockThreshold: '',
          gstRate: formatGstPercent(form.gstRate),
          attributes: combo,
          colorHex: resolvedComboHex,
          existingImages: [],
          newFiles: [],
          customEmbroidery: createInitialEmbroideryState(null),
        };
      });
    });
  }, [optionRows, form.sku, form.name, form.price, form.comparePrice, generateAutoVariantSku]);

  const [defaultProductImageFile, setDefaultProductImageFile] = useState(null);
  const [defaultProductImagePreview, setDefaultProductImagePreview] = useState(form.defaultProductImage);
  const [isDraggingDefault, setIsDraggingDefault] = useState(false);

  const [hoverImageFile, setHoverImageFile] = useState(null);
  const [hoverImagePreview, setHoverImagePreview] = useState(
    product?.hoverImage || (product?.images && product.images.length > 1 ? product.images[1] : null)
  );
  const [isDraggingHover, setIsDraggingHover] = useState(false);

  const [existingVariantImages, setExistingVariantImages] = useState(() => {
    if (!product || !Array.isArray(product.images)) return [];
    const mainImg = product.defaultProductImage || product.images[0] || null;
    const hvrImg = product.hoverImage || (product.images.length > 1 ? product.images[1] : null);
    return product.images.filter(img => img && img !== mainImg && img !== hvrImg);
  });
  const [newVariantImageFiles, setNewVariantImageFiles] = useState([]);

  const [fieldErrors, setFieldErrors] = useState({});
  const clearFieldError = (key) => {
    setFieldErrors(prev => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };
  const scrollToField = (id) => {
    if (!id || typeof document === 'undefined') return;
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (typeof el.focus === 'function') el.focus({ preventScroll: true });
    }
  };

  const set = (k, v) => {
    clearFieldError(k);
    setForm(p => ({ ...p, [k]: v }));
  };
  const filteredSubCategories = subCategories.filter(sub => Number(sub.categoryId) === Number(form.categoryId));

  const richEditorRef = useRef(null);
  useEffect(() => {
    if (richEditorRef.current && form.description) {
      richEditorRef.current.innerHTML = form.description;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyRichTextCommand = (command, value = null) => {
    richEditorRef.current?.focus();
    if (command === 'formatBlock' && value === 'P') {
      const selection = window.getSelection();
      if (selection && selection.rangeCount) {
        let node = selection.getRangeAt(0).startContainer;
        if (node.nodeType === Node.TEXT_NODE) node = node.parentNode;
        let cursor = node;
        while (cursor && cursor !== richEditorRef.current) {
          if (cursor.tagName === 'UL') { document.execCommand('insertUnorderedList'); break; }
          if (cursor.tagName === 'OL') { document.execCommand('insertOrderedList'); break; }
          cursor = cursor.parentNode;
        }
      }
    }
    document.execCommand(command, false, value);
    if (richEditorRef.current) set('description', richEditorRef.current.innerHTML);
  };

  const handleEditorKeyDown = (e) => {
    if (e.key !== 'Enter') return;
    const selection = window.getSelection();
    if (!selection || !selection.rangeCount) return;
    let node = selection.getRangeAt(0).startContainer;
    if (node.nodeType === Node.TEXT_NODE) node = node.parentNode;
    let li = null;
    let cursor = node;
    while (cursor && cursor !== richEditorRef.current) {
      if (cursor.tagName === 'LI') { li = cursor; break; }
      cursor = cursor.parentNode;
    }
    if (li && li.textContent.trim() === '') {
      e.preventDefault();
      const parentList = li.parentNode;
      const listParent = parentList?.parentNode;
      parentList.removeChild(li);
      if (parentList && parentList.children.length === 0) listParent?.removeChild(parentList);
      const p = document.createElement('p');
      p.innerHTML = '<br>';
      if (listParent) {
        const refNode = parentList.parentNode ? parentList.nextSibling : null;
        richEditorRef.current.insertBefore(p, refNode);
      } else {
        richEditorRef.current.appendChild(p);
      }
      const range = document.createRange();
      range.setStart(p, 0);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
      if (richEditorRef.current) set('description', richEditorRef.current.innerHTML);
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

  const addOptionRow = () => {
    if (optionRows.length >= 10) return toast.error('Maximum variant options reached');
    if (!optionRows.every(isOptionRowComplete)) {
      return toast.error('Please select an option type and add at least one value before adding another option');
    }
    setOptionRows(prev => [...prev, { id: Date.now(), optionName: '', optionValue: '', colorHex: '#8B0000' }]);
  };

  const removeOptionRow = (id) => {
    if (optionRows.length === 1) return toast.error('At least 1 variant option is required');
    setOptionRows(prev => prev.filter(r => r.id !== id));
  };

  const updateOptionRow = (id, key, value) => {
    if (key === 'optionName' && value.trim() !== '') {
      const isDuplicate = optionRows.some(r => r.id !== id && r.optionName.trim().toLowerCase() === value.trim().toLowerCase());
      if (isDuplicate) return toast.error(`Option type '${value}' is already added!`);
    }
    setOptionRows(prev => prev.map(r => r.id === id ? { ...r, [key]: value } : r));
  };

  const updateVariantRow = (variantId, field, val) => {
    setProductVariants(prev => prev.map(v => v.id === variantId ? { ...v, [field]: val } : v));
  };

  const removeVariantRow = (variantId) => {
    setProductVariants(prev => prev.filter(v => v.id !== variantId));
  };

  const processDefaultImageFile = async (file) => {
    if (!file) return false;
    const val = await validateImageDimensionsAndSize(file, { maxSizeMB: 5, minWidth: 200, minHeight: 200, requireSquare: false });
    if (!val.isValid) { toast.error(val.error); return false; }
    setDefaultProductImageFile(file);
    setDefaultProductImagePreview(URL.createObjectURL(file));
    return true;
  };

  const processHoverImageFile = async (file) => {
    if (!file) return false;
    const val = await validateImageDimensionsAndSize(file, { maxSizeMB: 5, minWidth: 200, minHeight: 200, requireSquare: false });
    if (!val.isValid) { toast.error(val.error); return false; }
    setHoverImageFile(file);
    setHoverImagePreview(URL.createObjectURL(file));
    return true;
  };

  const processVariantMainImage = async (variantId, file) => {
    if (!file) return false;
    const val = await validateImageDimensionsAndSize(file, { maxSizeMB: 5, minWidth: 200, minHeight: 200, requireSquare: false });
    if (!val.isValid) { toast.error(val.error); return false; }
    updateVariantRow(variantId, 'mainImageFile', file);
    updateVariantRow(variantId, 'mainImagePreview', URL.createObjectURL(file));
    return true;
  };

  const processVariantGalleryFiles = async (variantId, rawFiles) => {
    const validFiles = [];
    for (const file of rawFiles) {
      const val = await validateImageDimensionsAndSize(file, { maxSizeMB: 5, minWidth: 200, minHeight: 200, requireSquare: false });
      if (!val.isValid) toast.error(val.error);
      else validFiles.push(file);
    }
    if (validFiles.length === 0) return;

    setProductVariants(prev => prev.map(v => {
      if (v.id !== variantId) return v;
      const galleryCount = (v.existingImages?.length || 0) + (v.newFiles?.length || 0);
      const remaining = 5 - galleryCount;
      if (remaining <= 0) { toast.error('Maximum 5 gallery images allowed'); return v; }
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
      return isNew
        ? { ...v, newFiles: v.newFiles.filter((_, i) => i !== idx) }
        : { ...v, existingImages: v.existingImages.filter((_, i) => i !== idx) };
    }));
  };

  const [draggedGalleryItem, setDraggedGalleryItem] = useState(null);
  const [dragOverGalleryKey, setDragOverGalleryKey] = useState(null);

  const reorderVariantGalleryImage = (variantId, isNew, fromIdx, toIdx) => {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0) return;
    setProductVariants(prev => prev.map(v => {
      if (v.id !== variantId) return v;
      const listKey = isNew ? 'newFiles' : 'existingImages';
      const list = [...(v[listKey] || [])];
      if (fromIdx >= list.length || toIdx >= list.length) return v;
      const [moved] = list.splice(fromIdx, 1);
      list.splice(toIdx, 0, moved);
      return { ...v, [listKey]: list };
    }));
  };

  const handleVariantImagesSelect = async (e) => {
    const rawFiles = Array.from(e.target.files || []);
    const validFiles = [];
    for (const file of rawFiles) {
      const val = await validateImageDimensionsAndSize(file, { maxSizeMB: 5, minWidth: 200, minHeight: 200, requireSquare: false });
      if (!val.isValid) toast.error(val.error);
      else validFiles.push(file);
    }
    if (validFiles.length === 0) return;
    const remainingSlots = 10 - (existingVariantImages.length + newVariantImageFiles.length);
    if (remainingSlots <= 0) return toast.error('Maximum 10 gallery images allowed');
    const selected = validFiles.slice(0, remainingSlots).map(file => {
      file.preview = URL.createObjectURL(file);
      return file;
    });
    setNewVariantImageFiles(prev => [...prev, ...selected]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errors = {};
    let firstErrorId = null;
    let firstErrorMsg = '';
    const recordError = (key, id, msg) => {
      errors[key] = msg;
      if (!firstErrorId) {
        firstErrorId = id;
        firstErrorMsg = msg;
      }
    };

    if (!form.name || form.name.trim() === '') {
      recordError('name', 'product-name', 'Product Name is required');
    }
    if (!form.categoryId) {
      recordError('categoryId', 'org-category', 'Category is required');
    }
    if (filteredSubCategories.length > 0 && !form.subCategoryId) {
      recordError('subCategoryId', 'org-subcategory', 'Sub-Category is required');
    }
    if (!form.filterGender) {
      recordError('filterGender', 'org-gender', 'Gender is required');
    }
    const rawGst = String(form.gstRate ?? '').replace(/%/g, '').trim();
    const parsedGst = /^\d+$/.test(rawGst) ? parseInt(rawGst, 10) : NaN;
    if (!Number.isInteger(parsedGst) || parsedGst < 0 || parsedGst > 100) {
      recordError('gstRate', 'product-gst-rate', 'GST Rate must be a whole number between 0 and 100');
    }

    const validOptions = optionRows.filter(r => {
      const name = String(r.optionName || '');
      const val = Array.isArray(r.optionValue) ? r.optionValue.join(', ') : String(r.optionValue || '');
      return name.trim() !== '' && val.trim() !== '';
    });
    if (validOptions.length === 0) {
      recordError('options', 'section-variant-options', 'At least 1 variant option is required before publishing');
    }

    if (!defaultProductImageFile && !defaultProductImagePreview) {
      recordError('primaryImage', 'field-primary-image', 'Primary / Front Image is required');
    }
    if (!hoverImageFile && !hoverImagePreview) {
      recordError('hoverImage', 'field-hover-image', 'Hover / Alternate Image is required');
    }

    const parsedWeight = parseFloat(form.weight);
    const parsedLength = parseFloat(form.length);
    const parsedBreadth = parseFloat(form.breadth);
    const parsedHeight = parseFloat(form.height);
    if (!Number.isFinite(parsedWeight) || parsedWeight <= 0) {
      recordError('weight', 'product-weight', 'Shipping Weight (kg) is required and must be greater than 0');
    }
    if (!Number.isFinite(parsedLength) || parsedLength <= 0) {
      recordError('length', 'product-length', 'Shipping Length (cm) is required and must be greater than 0');
    }
    if (!Number.isFinite(parsedBreadth) || parsedBreadth <= 0) {
      recordError('breadth', 'product-breadth', 'Shipping Breadth (cm) is required and must be greater than 0');
    }
    if (!Number.isFinite(parsedHeight) || parsedHeight <= 0) {
      recordError('height', 'product-height', 'Shipping Height (cm) is required and must be greater than 0');
    }

    if (productVariants.length > 0) {
      for (let i = 0; i < productVariants.length; i++) {
        const v = productVariants[i];
        const nameStr = v.attributes ? Object.values(v.attributes).join(' / ') : `Variant ${i + 1}`;
        const p = numOrNull(v.price);
        if (p === null || !Number.isFinite(p) || p <= 0) {
          recordError(`variantPrice_${v.id}`, `field-variant-price-${v.id}`, `Selling price is required and must be greater than 0 (${nameStr})`);
        }
        const m = numOrNull(v.mrp);
        if (m !== null && (!Number.isFinite(m) || m <= 0)) {
          recordError(`variantMrp_${v.id}`, `field-variant-mrp-${v.id}`, `MRP must be greater than 0, or left empty (${nameStr})`);
        } else if (m !== null && p !== null && m < p) {
          recordError(`variantMrp_${v.id}`, `field-variant-mrp-${v.id}`, `MRP cannot be lower than selling price (${nameStr})`);
        }
        const s = numOrNull(v.stock);
        if (s !== null && (!Number.isInteger(s) || s < 0)) {
          recordError(`variantStock_${v.id}`, `field-variant-stock-${v.id}`, `Stock must be a whole number of 0 or more (${nameStr})`);
        }
        const hasMain = Boolean(v.mainImageFile || (v.mainImagePreview && String(v.mainImagePreview).trim()) || (v.existingImages && v.existingImages.length > 0));
        if (!hasMain) {
          recordError(`variantMain_${v.id}`, `field-variant-main-${v.id}`, `Main Variant Image is required for variant (${nameStr})`);
        }
      }
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      toast.error(firstErrorMsg);
      scrollToField(firstErrorId);
      return;
    }
    setFieldErrors({});

    const generatedSlug = form.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const firstVar = productVariants[0];
    const topPrice = (firstVar && firstVar.price !== undefined && firstVar.price !== '') ? firstVar.price : (form.price || '');
    const topComparePrice = firstVar
      ? (numOrNull(firstVar.mrp) === null ? '' : firstVar.mrp)
      : (form.comparePrice || '');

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
      if (p === null || !Number.isFinite(p) || p <= 0) return toast.error(`${row.label}Selling price must be greater than 0`);
      const m = numOrNull(row.mrp);
      if (m !== null && (!Number.isFinite(m) || m <= 0)) return toast.error(`${row.label}MRP must be greater than 0, or left empty`);
      if (m !== null && m < p) return toast.error(`${row.label}MRP cannot be lower than the selling price`);
      const s = numOrNull(row.stock);
      if (s !== null && (!Number.isInteger(s) || s < 0)) return toast.error(`${row.label}Stock must be a whole number of 0 or more`);
    }

    const fd = new FormData();
    fd.append('name', form.name.trim());
    fd.append('slug', form.slug && form.slug.trim() !== '' ? form.slug.trim() : generatedSlug);
    fd.append('sku', form.sku ? form.sku.trim() : '');
    fd.append('price', String(topPrice));
    fd.append('comparePrice', String(topComparePrice ?? ''));
    fd.append('stock', form.stock === '' ? '0' : String(form.stock));
    fd.append('shortDescription', form.shortDescription || '');
    fd.append('description', form.description || '');
    fd.append('categoryId', form.categoryId || '');
    fd.append('subCategoryId', form.subCategoryId || '');
    fd.append('gstRate', formatGstPercent(parsedGst));
    fd.append('gstType', form.gstType === 'exclusive' ? 'exclusive' : 'inclusive');
    fd.append('weight', String(parsedWeight));
    fd.append('length', String(parsedLength));
    fd.append('breadth', String(parsedBreadth));
    fd.append('height', String(parsedHeight));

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
    fd.append('productSections', JSON.stringify({
      detailsAndFit: form.detailsAndFit || '',
      fabricAndCare: form.fabricAndCare || '',
      returnAndExchange: form.returnAndExchange || '',
    }));
    fd.append('specifications', JSON.stringify(
      specRows
        .map(r => ({ label: String(r.label || '').trim(), value: String(r.value || '').trim() }))
        .filter(r => r.label && r.value)
    ));
    fd.append('completeLook', JSON.stringify(completeLookIds));

    fd.append('isFeatured', String(Boolean(form.isFeatured)));
    fd.append('isNewArrival', String(form.isNewArrival));
    fd.append('isBestSeller', String(form.isBestSeller));
    fd.append('isActive', String(form.isActive));
    fd.append('isEmbroideryAvailable', String(form.isEmbroideryAvailable !== false));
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

    fd.append('existingVariantImages', JSON.stringify(existingVariantImages));
    newVariantImageFiles.forEach(file => fd.append('variantImages', file));

    if (productVariants.length > 0) {
      if (product?.id) {
        fd.append('isSingleVariantEdit', 'true');
        if (applyOptionBackfill && missingOptionsInfo.length > 0) {
          const backfillPayload = {};
          for (const item of missingOptionsInfo) {
            const chosenDefault = String(optionBackfillDefaults[item.optionName] ?? item.firstValue ?? '').trim();
            if (!chosenDefault) {
              toast.error(`Please enter a default value for "${item.optionName}" to backfill existing variants`);
              scrollToField('section-variant-options');
              return;
            }
            backfillPayload[item.optionName] = chosenDefault;
          }
          fd.append('optionBackfill', JSON.stringify(backfillPayload));
        }
      }
      const sanitizedVariants = productVariants.map((v, idx) => {
        const sanitizedExisting = Array.isArray(v.existingImages)
          ? v.existingImages.filter(url => url && !isLocalPreviewUrl(url))
          : [];
        const sanitizedMain = (v.mainImagePreview && !isLocalPreviewUrl(v.mainImagePreview)) ? v.mainImagePreview : null;
        return {
          id: typeof v.id === 'number' && v.id < 1000000000000 ? v.id : undefined,
          sku: v.sku || generateAutoVariantSku(form.sku, form.name, v.attributes, idx),
          price: Number(v.price) || 0,
          mrp: numOrNull(v.mrp),
          stock: Number(v.stock) || 0,
          lowStockThreshold: Number(v.lowStockThreshold) || 10,
          gstRate: formatGstPercent(parsedGst),
          attributes: v.attributes || {},
          colorHex: v.colorHex || null,
          mainImage: sanitizedMain,
          existingImages: sanitizedExisting,
          warehouseId: v.warehouseId || null,
          customEmbroidery: serializeEmbroideryPayload(v.customEmbroidery),
        };
      });
      fd.append('variants', JSON.stringify(sanitizedVariants));

      productVariants.forEach((v, vIdx) => {
        if (v.mainImageFile) fd.append(`variantMainImage_${vIdx}`, v.mainImageFile);
        if (Array.isArray(v.newFiles)) {
          v.newFiles.forEach(file => fd.append(`variantImages_${vIdx}`, file));
        }
        if (v.customEmbroidery?.top?.file) fd.append(`variantEmbroideryTop_${vIdx}`, v.customEmbroidery.top.file);
        if (v.customEmbroidery?.bottom?.file) fd.append(`variantEmbroideryBottom_${vIdx}`, v.customEmbroidery.bottom.file);
      });
    } else {
      fd.append('defaultCustomEmbroidery', JSON.stringify(serializeEmbroideryPayload(defaultEmbroidery)));
      if (defaultEmbroidery?.top?.file) fd.append('defaultEmbroideryTop', defaultEmbroidery.top.file);
      if (defaultEmbroidery?.bottom?.file) fd.append('defaultEmbroideryBottom', defaultEmbroidery.bottom.file);
    }

    await onSave(fd);
  };

  const ActionButtons = () => (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={onCancel}
        disabled={saving}
        className="px-4 py-2 text-xs font-semibold text-neutral-700 bg-white hover:bg-neutral-50 border border-neutral-300 rounded-lg transition-colors uppercase tracking-wider disabled:opacity-50"
      >
        Cancel
      </button>
      <button
        type="submit"
        disabled={saving}
        className="px-5 py-2 text-xs font-bold text-white bg-[#1a175a] hover:bg-[#141247] rounded-lg transition-colors uppercase tracking-wider shadow-sm disabled:opacity-50 flex items-center gap-2"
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
  );

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {/* Top Page Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
        <div>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-grey hover:text-[#1a175a] transition-colors mb-1.5"
          >
            <ArrowLeft size={14} /> Back to Products
          </button>
          <h2 className="font-playfair text-2xl font-bold text-brand-text">
            {product ? 'Edit Product' : 'Add New Product'}
          </h2>
          <p className="text-xs text-brand-grey mt-0.5">
            {product ? `Editing: ${product.name}` : 'Single Base Variant Catalog Architecture'}
          </p>
        </div>
        <ActionButtons />
      </div>

      {/* 2-Column Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (8/12) */}
        <div className="lg:col-span-8 space-y-6">
          {/* 1. DETAILS */}
          <section className="bg-white p-5 sm:p-6 rounded-xl border border-brand-light shadow-2xs space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#1a175a]">1. Details</h3>
              <span className="text-[11px] text-brand-grey">* Required Fields</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="product-name" className="block text-xs font-semibold text-neutral-700 mb-1.5">Product Name *</label>
                <input
                  id="product-name"
                  type="text"
                  value={form.name}
                  onChange={e => set('name', e.target.value)}
                  required
                  placeholder="e.g. Classic 4-Pocket Medical Scrub Set"
                  className={`w-full border px-3.5 py-2.5 text-sm focus:outline-none rounded-lg bg-white ${
                    fieldErrors.name ? 'border-red-500 ring-2 ring-red-500/20' : 'border-brand-light focus:border-[#1a175a]'
                  }`}
                />
                {fieldErrors.name && <p className="text-xs font-semibold text-red-600 mt-1">{fieldErrors.name}</p>}
              </div>
            </div>
          </section>

          {/* 2. DESCRIPTION */}
          <section className="bg-white p-5 sm:p-6 rounded-xl border border-brand-light shadow-2xs space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#1a175a] border-b border-neutral-100 pb-3">2. Description</h3>

            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label htmlFor="product-short-desc" className="text-xs font-semibold text-neutral-700">Short Description (Cards/Listings)</label>
                <span className={`text-[11px] font-mono font-semibold ${form.shortDescription.length > 160 ? 'text-red-500' : 'text-neutral-500'}`}>
                  {form.shortDescription.length} / 160 chars
                </span>
              </div>
              <textarea
                id="product-short-desc"
                rows={2}
                maxLength={200}
                value={form.shortDescription}
                onChange={e => set('shortDescription', e.target.value)}
                placeholder="Brief excerpt shown on product cards."
                className="w-full border border-brand-light px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#1a175a] rounded-lg bg-white resize-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">Long Description (Product Detail Page)</label>
              <div className="border border-brand-light rounded-lg bg-white overflow-hidden">
                <div className="flex flex-wrap items-center gap-1.5 p-2 bg-neutral-50 border-b border-brand-light text-xs font-semibold text-neutral-700">
                  <button type="button" title="Heading 1" onClick={() => applyRichTextCommand('formatBlock', 'H1')} className="px-2.5 py-1 bg-white border border-neutral-300 rounded text-[11px] font-extrabold hover:bg-[#1a175a] hover:text-white hover:border-[#1a175a] transition-colors">H1</button>
                  <button type="button" title="Heading 2" onClick={() => applyRichTextCommand('formatBlock', 'H2')} className="px-2.5 py-1 bg-white border border-neutral-300 rounded text-[11px] font-bold hover:bg-[#1a175a] hover:text-white hover:border-[#1a175a] transition-colors">H2</button>
                  <button type="button" title="Heading 3" onClick={() => applyRichTextCommand('formatBlock', 'H3')} className="px-2.5 py-1 bg-white border border-neutral-300 rounded text-[11px] font-semibold hover:bg-[#1a175a] hover:text-white hover:border-[#1a175a] transition-colors">H3</button>
                  <span className="w-px h-4 bg-neutral-300 mx-0.5" />
                  <button type="button" title="Bullet List" onClick={() => applyRichTextCommand('insertUnorderedList')} className="px-2.5 py-1 bg-white border border-neutral-300 rounded hover:bg-[#1a175a] hover:text-white hover:border-[#1a175a] transition-colors">• List</button>
                  <span className="w-px h-4 bg-neutral-300 mx-0.5" />
                  <button type="button" title="Normal Paragraph" onClick={() => applyRichTextCommand('formatBlock', 'P')} className="px-2.5 py-1 bg-white border border-neutral-300 rounded text-[11px] hover:bg-neutral-200 transition-colors">¶ Normal</button>
                </div>

                <div
                  ref={richEditorRef}
                  contentEditable
                  suppressContentEditableWarning
                  onKeyDown={handleEditorKeyDown}
                  onInput={() => {
                    if (richEditorRef.current) set('description', richEditorRef.current.innerHTML);
                  }}
                  data-placeholder="Detailed text description..."
                  className="w-full p-3.5 text-sm focus:outline-none min-h-[140px] font-sans rich-editor-area"
                  style={{ lineHeight: '1.6' }}
                />
              </div>
              <p className="text-[11px] text-neutral-400 mt-1.5">Use the toolbar to add headings, bullet points, and text formatting.</p>
            </div>

            <div className="pt-4 border-t border-neutral-100 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#1a175a]">
                    Product Specifications (Website Table)
                  </h4>
                  <p className="text-[11px] text-neutral-500 mt-0.5">
                    Add, edit, or remove custom specification rows shown in the Product Specifications table.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const newId = Date.now() + Math.random();
                    setSpecRows(prev => [...prev, { id: newId, label: '', value: '' }]);
                    setTimeout(() => {
                      const el = document.getElementById(`spec-row-${newId}`);
                      if (el) {
                        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        el.classList.add('ring-2', 'ring-[#1a175a]/40', 'border-[#1a175a]', 'bg-blue-50/40');
                        el.querySelector('input')?.focus();
                        setTimeout(() => {
                          el.classList.remove('ring-2', 'ring-[#1a175a]/40', 'border-[#1a175a]', 'bg-blue-50/40');
                        }, 2200);
                      }
                    }, 60);
                  }}
                  className="bg-[#1a175a] text-white text-[11px] px-3 py-1.5 font-semibold uppercase tracking-wider rounded-lg flex items-center gap-1 hover:bg-[#141247] transition-colors"
                >
                  <Plus size={13} /> Add Specification
                </button>
              </div>

              <div className="space-y-2.5">
                {specRows.map((row, idx) => (
                  <div key={row.id} id={`spec-row-${row.id}`} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-neutral-50/70 p-2.5 rounded-lg border border-neutral-200 transition-all duration-300">
                    <input
                      type="text"
                      value={row.label}
                      onChange={e => setSpecRows(prev => prev.map((r, i) => i === idx ? { ...r, label: e.target.value } : r))}
                      placeholder="Label (e.g. Fabric & Weave)"
                      className="sm:col-span-4 border border-brand-light px-3 py-2 text-xs font-semibold rounded-lg bg-white focus:outline-none focus:border-[#1a175a]"
                    />
                    <input
                      type="text"
                      value={row.value}
                      onChange={e => setSpecRows(prev => prev.map((r, i) => i === idx ? { ...r, value: e.target.value } : r))}
                      placeholder="Value (e.g. 75% Poly, 25% Viscose)"
                      className="sm:col-span-7 border border-brand-light px-3 py-2 text-xs rounded-lg bg-white focus:outline-none focus:border-[#1a175a]"
                    />
                    <button
                      type="button"
                      onClick={() => setSpecRows(prev => prev.filter((_, i) => i !== idx))}
                      className="sm:col-span-1 flex items-center justify-center p-2 text-neutral-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors"
                      title="Remove specification"
                      aria-label="Remove specification"
                    >
                      <X size={15} />
                    </button>
                  </div>
                ))}
                {specRows.length === 0 && (
                  <p className="text-xs text-neutral-400 italic">No custom specifications added. Click &quot;Add Specification&quot; above to add one.</p>
                )}
              </div>
            </div>

            {/* Complete the Look (Editable Website Pairing) */}
            <div className="pt-5 border-t border-neutral-100 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#1a175a]">
                    Complete the Look (Website Product Sidebar)
                  </h4>
                  <p className="text-[11px] text-neutral-500 mt-0.5">
                    Select complementary products shown in the &quot;Complete the look:&quot; section on this product&apos;s page.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] font-bold text-[#1a175a] bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-full">
                    {completeLookIds.length} Selected
                  </span>
                  {completeLookIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setCompleteLookIds([])}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 bg-rose-50 hover:bg-rose-600 hover:text-white border border-rose-200 px-2.5 py-1 rounded-full transition-colors cursor-pointer"
                    >
                      <X size={12} /> Clear all
                    </button>
                  )}
                </div>
              </div>

              {/* Selected Complete the Look Items */}
              {completeLookIds.length > 0 && (
                <div className="space-y-2">
                  {completeLookIds.map((lookId, idx) => {
                    const item = catalogProducts.find(p => Number(p.id) === Number(lookId));
                    const thumb = item?.defaultProductImage || item?.images?.[0] || item?.image;
                    return (
                      <div
                        key={lookId}
                        className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-[#1a175a]/20 bg-[#1a175a]/[0.03] hover:border-[#1a175a]/35 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-6 h-6 rounded-full bg-[#1a175a] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                            #{idx + 1}
                          </span>
                          <div className="w-10 h-12 rounded-lg overflow-hidden bg-white border border-neutral-200 shrink-0 shadow-2xs">
                            {thumb ? (
                              <img src={getImageUrl(thumb)} alt={item?.name || `Product #${lookId}`} className="w-full h-full object-cover" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[10px] text-neutral-400">IMG</div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-neutral-900 truncate">
                              {item?.name || `Product #${lookId}`}
                            </p>
                            <p className="text-[11px] text-neutral-500">
                              {item ? `₹${Number(item.price || 0).toLocaleString()}${item.sku ? ` • ${item.sku}` : ''}` : `ID: ${lookId}`}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCompleteLookIds(prev => prev.filter(id => Number(id) !== Number(lookId)))}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white border border-rose-200 text-[11px] font-semibold transition-all shrink-0 cursor-pointer"
                          title="Remove from Complete the Look"
                          aria-label={`Remove ${item?.name || 'product'}`}
                        >
                          <X size={13} />
                          <span className="hidden sm:inline">Remove</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Search & Add Products */}
              <div className="space-y-2.5">
                  <div className="relative">
                    <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                    <input
                      type="text"
                      value={lookSearch}
                      onChange={(e) => setLookSearch(e.target.value)}
                      placeholder="Search products by name or SKU to add to Complete the look..."
                      className="w-full border border-brand-light pl-9 pr-8 py-2 text-xs rounded-lg bg-white focus:outline-none focus:border-[#1a175a]"
                    />
                    {lookSearch && (
                      <button
                        type="button"
                        onClick={() => setLookSearch('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 transition-colors cursor-pointer"
                        aria-label="Clear search"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                  {(() => {
                    const q = lookSearch.trim().toLowerCase();
                    const candidates = catalogProducts
                      .filter(p => Number(p.id) !== Number(product?.id) && !completeLookIds.includes(Number(p.id)))
                      .filter(p => !q || String(p.name || '').toLowerCase().includes(q) || String(p.sku || '').toLowerCase().includes(q));
                    if (candidates.length === 0) {
                      return (
                        <p className="text-xs text-neutral-400 py-2 px-1">
                          {catalogLoading ? 'Loading catalog products...' : 'No matching products found.'}
                        </p>
                      );
                    }
                    return (
                      <div className="max-h-56 overflow-y-auto border border-neutral-200 rounded-xl divide-y divide-neutral-100 bg-white">
                        {candidates.map(p => {
                          const thumb = p.defaultProductImage || p.images?.[0] || p.image;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setCompleteLookIds(prev => prev.includes(Number(p.id)) ? prev : [...prev, Number(p.id)]);
                                setLookSearch('');
                              }}
                              className="group w-full flex items-center justify-between gap-3 px-3 py-2 text-left hover:bg-blue-50/50 transition-colors cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-8 h-10 rounded-md overflow-hidden bg-neutral-100 border border-neutral-200 shrink-0">
                                  {thumb && <img src={getImageUrl(thumb)} alt={p.name} className="w-full h-full object-cover" />}
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-neutral-900 truncate">{p.name}</p>
                                  <p className="text-[10px] text-neutral-500 truncate">
                                    ₹{Number(p.price || 0).toLocaleString()} {p.sku ? `• ${p.sku}` : ''}
                                  </p>
                                </div>
                              </div>
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1a175a]/10 text-[#1a175a] group-hover:bg-[#1a175a] group-hover:text-white text-[11px] font-bold transition-colors shrink-0">
                                <Plus size={12} /> Add
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
            </div>
          </section>

          {/* 3. PRODUCT IMAGE & GALLERY */}
          <section className="bg-white p-5 sm:p-6 rounded-xl border border-brand-light shadow-2xs space-y-4">
            <div className="border-b border-neutral-100 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#1a175a]">3. Product Image &amp; Gallery</h3>
                <p className="text-[11px] text-neutral-500 mt-0.5">Primary listing photo, hover alternate photo, and optional gallery shots.</p>
              </div>
              <span className="text-[10px] font-semibold text-neutral-400">JPG, PNG, WebP up to 5MB</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Primary Listing Image */}
              <div id="field-primary-image" className={`bg-neutral-50/70 p-4 rounded-xl border space-y-2.5 ${fieldErrors.primaryImage ? 'border-red-500 ring-2 ring-red-500/20' : 'border-neutral-200'}`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-blue-600" />
                    <span className="text-xs font-bold text-neutral-800 uppercase tracking-wider">Primary / Front Image *</span>
                  </div>
                  <span className="text-[10px] font-semibold bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full border border-blue-200">Default View</span>
                </div>

                {defaultProductImagePreview ? (
                  <div className="relative w-full h-64 border border-neutral-200 rounded-xl overflow-hidden bg-neutral-50">
                    <img src={getImageUrl(defaultProductImagePreview)} alt="Primary Thumbnail" className="w-full h-full object-contain" />
                    <button
                      type="button"
                      onClick={() => { setDefaultProductImageFile(null); setDefaultProductImagePreview(null); }}
                      className="absolute top-2 right-2 bg-black/80 hover:bg-red-600 text-white p-1.5 rounded-full shadow-lg transition-colors"
                      title="Remove Primary Image"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <label
                    onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setIsDraggingDefault(true); }}
                    onDragLeave={(e) => { e.preventDefault(); e.stopPropagation(); setIsDraggingDefault(false); }}
                    onDrop={async (e) => {
                      e.preventDefault(); e.stopPropagation(); setIsDraggingDefault(false);
                      const file = e.dataTransfer?.files?.[0];
                      if (file) await processDefaultImageFile(file);
                    }}
                    className={`border-2 border-dashed ${isDraggingDefault ? 'border-[#1a175a] bg-blue-50/60' : 'border-neutral-300 hover:border-[#1a175a] bg-white'} rounded-xl h-44 flex flex-col items-center justify-center cursor-pointer transition-all p-4 text-center`}
                  >
                    <Camera size={22} className="text-neutral-400" />
                    <span className="text-xs font-semibold text-neutral-700 mt-2">Upload Primary Image</span>
                    <span className="text-[10px] text-neutral-400 mt-0.5">Click to browse or drag &amp; drop</span>
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { const ok = await processDefaultImageFile(f); if (ok) clearFieldError('primaryImage'); } e.target.value = ''; }} className="hidden" />
                  </label>
                )}
                {fieldErrors.primaryImage && <p className="text-xs font-semibold text-red-600">{fieldErrors.primaryImage}</p>}
              </div>

              {/* Hover Image */}
              <div id="field-hover-image" className={`bg-neutral-50/70 p-4 rounded-xl border space-y-2.5 ${fieldErrors.hoverImage ? 'border-red-500 ring-2 ring-red-500/20' : 'border-neutral-200'}`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-purple-600" />
                    <span className="text-xs font-bold text-neutral-800 uppercase tracking-wider">Hover / Alternate Image *</span>
                  </div>
                  <span className="text-[10px] font-semibold bg-purple-50 text-purple-700 px-2 py-0.5 rounded-full border border-purple-200">On-Hover View</span>
                </div>

                {hoverImagePreview ? (
                  <div className="relative w-full h-64 border border-neutral-200 rounded-xl overflow-hidden bg-neutral-50">
                    <img src={getImageUrl(hoverImagePreview)} alt="Hover Alternate" className="w-full h-full object-contain" />
                    <button
                      type="button"
                      onClick={() => { setHoverImageFile(null); setHoverImagePreview(null); }}
                      className="absolute top-2 right-2 bg-black/80 hover:bg-red-600 text-white p-1.5 rounded-full shadow-lg transition-colors"
                      title="Remove Hover Image"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <label
                    onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setIsDraggingHover(true); }}
                    onDragLeave={(e) => { e.preventDefault(); e.stopPropagation(); setIsDraggingHover(false); }}
                    onDrop={async (e) => {
                      e.preventDefault(); e.stopPropagation(); setIsDraggingHover(false);
                      const file = e.dataTransfer?.files?.[0];
                      if (file) await processHoverImageFile(file);
                    }}
                    className={`border-2 border-dashed ${isDraggingHover ? 'border-purple-600 bg-purple-50/60' : 'border-neutral-300 hover:border-purple-600 bg-white'} rounded-xl h-44 flex flex-col items-center justify-center cursor-pointer transition-all p-4 text-center`}
                  >
                    <Camera size={22} className="text-neutral-400" />
                    <span className="text-xs font-semibold text-neutral-700 mt-2">Upload Hover Image</span>
                    <span className="text-[10px] text-neutral-400 mt-0.5">Click to browse or drag &amp; drop</span>
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { const ok = await processHoverImageFile(f); if (ok) clearFieldError('hoverImage'); } e.target.value = ''; }} className="hidden" />
                  </label>
                )}
                {fieldErrors.hoverImage && <p className="text-xs font-semibold text-red-600">{fieldErrors.hoverImage}</p>}
              </div>
            </div>
          </section>

          {/* 4. VARIANT OPTIONS & COLOR PICKER */}
          <section id="section-variant-options" className={`bg-white p-5 sm:p-6 rounded-xl border shadow-2xs space-y-4 ${fieldErrors.options ? 'border-red-500 ring-2 ring-red-500/20' : 'border-brand-light'}`}>
            <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#1a175a]">4. Variant Options &amp; Color Picker</h3>
                <p className="text-[11px] text-neutral-500 mt-0.5">Select pre-determined options (Size, Color, Pocket Style) or type custom specs.</p>
                {fieldErrors.options && <p className="text-xs font-semibold text-red-600 mt-1">{fieldErrors.options}</p>}
              </div>
              <span className="text-xs font-bold text-neutral-600 bg-neutral-100 px-2.5 py-1 rounded-md border border-neutral-200">{optionRows.length} Options</span>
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
                  <div key={row.id} className="bg-neutral-50/60 p-4 rounded-xl border border-neutral-200 space-y-3">
                    <div className="flex items-center justify-between border-b border-neutral-200/70 pb-2.5 gap-2">
                      <div className="flex items-center gap-2">
                        {isColor ? <Palette size={16} className="text-[#1a175a] shrink-0" /> : optName.toLowerCase().includes('pocket') ? <Layers size={16} className="text-[#1a175a] shrink-0" /> : <Ruler size={16} className="text-neutral-500 shrink-0" />}
                        <OptionTypeSelect
                          value={row.optionName}
                          onChange={(newName) => updateOptionRow(row.id, 'optionName', newName)}
                          usedOptions={optionRows.map(r => r.optionName)}
                        />
                        <span className="text-red-500 font-bold text-xs">*</span>
                      </div>
                      <button type="button" onClick={() => removeOptionRow(row.id)} className="text-xs font-semibold text-red-600 hover:text-red-700 hover:underline flex items-center gap-1">
                        <X size={14} /> Remove Option
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {row.showCustomInput ? (
                        <div className="flex items-center gap-1.5 bg-white border-2 border-emerald-500 rounded-full px-3 py-1 shadow-2xs">
                          {isColor && (
                            <input type="color" value={row.colorHex || '#8B0000'} onChange={e => updateOptionRow(row.id, 'colorHex', e.target.value)} className="w-5 h-5 rounded-full cursor-pointer border-0 p-0" />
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

                      {presets.map(val => {
                        const isSelected = selectedValue === val;
                        return (
                          <button
                            key={val}
                            type="button"
                            onClick={() => toggleValue(val)}
                            className={`text-xs font-medium px-3.5 py-1.5 rounded-full border transition-all cursor-pointer flex items-center gap-1.5 ${isSelected
                                ? 'border-2 border-emerald-500 bg-emerald-50 text-emerald-950 font-bold shadow-2xs'
                                : 'border-neutral-200 bg-white hover:bg-neutral-100 text-neutral-700'
                              }`}
                          >
                            {isColor && (
                              <span className="w-3.5 h-3.5 rounded-full border border-neutral-300 shrink-0 inline-block" style={{ background: (isSelected && row.savedColorHex) || resolveColor(val) }} />
                            )}
                            <span>{val}</span>
                          </button>
                        );
                      })}

                      {selectedValue && !presets.includes(selectedValue) && (
                        <button
                          type="button"
                          onClick={() => toggleValue(selectedValue)}
                          className="text-xs font-bold px-3 py-1.5 rounded-full border-2 border-emerald-500 bg-emerald-50 text-emerald-950 flex items-center gap-1.5 shadow-2xs cursor-pointer"
                        >
                          {isColor && (
                            <span className="w-3.5 h-3.5 rounded-full border border-neutral-300 shrink-0 inline-block" style={{ background: row.savedColorHex || resolveColor(selectedValue) }} />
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
                  className="bg-[#1a175a] text-white text-xs px-4 py-2 font-semibold uppercase tracking-wider rounded-lg flex items-center gap-1.5 hover:bg-[#141247] transition-colors shadow-2xs disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Plus size={14} /> Add Another Option
                </button>
                {!canAddOption && optionRows.length < 10 && (
                  <span className="text-[11px] text-neutral-500">
                    Select an option type and at least one value above to add another option.
                  </span>
                )}
              </div>

              {missingOptionsInfo.length > 0 && (
                <div className="bg-amber-50/90 border border-amber-200 rounded-xl p-4 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-1 flex-1">
                      <p className="text-xs font-bold text-amber-900">
                        Existing variants are missing {missingOptionsInfo.map(m => `"${m.optionName}"`).join(', ')}
                      </p>
                      <p className="text-[11px] text-amber-800 leading-relaxed">
                        In e-commerce, all variants of a product should share the same option types. Apply a default value to the other {missingOptionsInfo[0].totalSiblings} {missingOptionsInfo[0].totalSiblings === 1 ? 'variant' : 'variants'} now, and customize individual variants later in the Variants page.
                      </p>
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs font-semibold text-amber-950 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={applyOptionBackfill}
                      onChange={(e) => setApplyOptionBackfill(e.target.checked)}
                      className="rounded border-amber-400 text-[#1a175a] focus:ring-[#1a175a]"
                    />
                    Automatically backfill missing options to other variants on save
                  </label>

                  {applyOptionBackfill ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      {missingOptionsInfo.map((item) => (
                        <div key={item.optionName} className="bg-white border border-amber-200 rounded-lg p-2.5 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-neutral-800">
                              Default for {item.optionName}
                            </span>
                            <span className="text-[10px] font-semibold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">
                              Missing in {item.missingCount} {item.missingCount === 1 ? 'variant' : 'variants'}
                            </span>
                          </div>
                          <input
                            type="text"
                            value={optionBackfillDefaults[item.optionName] ?? item.firstValue}
                            onChange={(e) => setOptionBackfillDefaults(prev => ({ ...prev, [item.optionName]: e.target.value }))}
                            placeholder={`e.g. ${item.firstValue} or None`}
                            className="w-full border border-neutral-300 rounded-md px-2.5 py-1.5 text-xs font-medium text-neutral-800 focus:outline-none focus:border-[#1a175a]"
                          />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-amber-800 italic">
                      Other variants will be left unchanged — missing options will be highlighted in the Variants page.
                    </p>
                  )}
                </div>
              )}
            </div>

            {productVariants.length > 0 && (
              <div className="pt-4 border-t border-neutral-200 space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-bold uppercase tracking-wider text-neutral-600">
                    {product?.id ? 'Default Variant' : `Generated Variant Combinations (${productVariants.length})`}
                  </span>
                  {product?.id && product.variants?.length > 1 && (
                    <span className="text-[11px] text-neutral-500">
                      Editing default variant only ({product.variants.length - 1} other {product.variants.length - 1 === 1 ? 'variant is' : 'variants are'} managed in Variants).
                    </span>
                  )}
                </div>

                {productVariants.map((v) => {
                  const galleryCount = (v.existingImages?.length || 0) + (v.newFiles?.length || 0);
                  return (
                    <div key={v.id} className="bg-neutral-50/50 p-4 sm:p-5 border border-blue-200 rounded-xl space-y-4">
                      <div className="flex items-center justify-between border-b border-neutral-200/70 pb-3">
                        <div className="flex items-center gap-2 flex-wrap">
                          {Object.entries(v.attributes || {}).map(([k, val]) => (
                            <span key={k} className="text-xs font-semibold bg-blue-50 text-[#1a175a] border border-blue-200 px-2.5 py-1 rounded-md">
                              {k}: <strong className="font-bold">{val}</strong>
                            </span>
                          ))}
                        </div>
                        <button type="button" onClick={() => removeVariantRow(v.id)} className="p-1.5 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors" title="Remove Variant">
                          <Trash2 size={16} />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-600 mb-1">SKU CODE</label>
                          <input type="text" value={v.sku ?? ''} onChange={e => updateVariantRow(v.id, 'sku', e.target.value)} placeholder="Auto-assigned if blank" className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-xs font-medium text-neutral-800 focus:outline-none focus:border-[#1a175a] bg-white" />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-600 mb-1">STOCK QTY</label>
                          <input id={`field-variant-stock-${v.id}`} type="number" min={1} step={1} value={v.stock ?? ''} onKeyDown={e => handleMinOneKeyDown(e, v.stock)} onChange={e => { updateVariantRow(v.id, 'stock', sanitizeMinOne(e.target.value)); clearFieldError(`variantStock_${v.id}`); }} placeholder="Enter stock" className={`w-full border rounded-lg px-3 py-2 text-xs font-medium text-neutral-800 focus:outline-none focus:border-[#1a175a] bg-white ${fieldErrors[`variantStock_${v.id}`] ? 'border-red-500 ring-2 ring-red-500/20' : 'border-neutral-300'}`} />
                          {fieldErrors[`variantStock_${v.id}`] && (
                            <p className="text-xs font-semibold text-red-600 mt-1">{fieldErrors[`variantStock_${v.id}`]}</p>
                          )}
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-600 mb-1">LOW STOCK THRESHOLD</label>
                          <input type="number" min={1} step={1} value={v.lowStockThreshold ?? ''} onKeyDown={e => handleMinOneKeyDown(e, v.lowStockThreshold)} onChange={e => updateVariantRow(v.id, 'lowStockThreshold', sanitizeMinOne(e.target.value))} placeholder="e.g. 10" className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-xs font-medium text-neutral-800 focus:outline-none focus:border-[#1a175a] bg-white" />
                        </div>
                      </div>

                      <div className="bg-white p-3.5 rounded-xl border border-neutral-200 space-y-3">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-[#1a175a]" />
                          <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-700">Pricing (INR ₹)</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div>
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-700 mb-1">SELLING PRICE (₹) *</label>
                            <div className="relative">
                              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-2.5 text-neutral-500 font-bold text-xs">₹</span>
                              <input id={`field-variant-price-${v.id}`} type="number" step={1} min={1} value={v.price ?? ''} onKeyDown={e => handleMinOneKeyDown(e, v.price)} onChange={e => { updateVariantRow(v.id, 'price', sanitizeMinOne(e.target.value)); clearFieldError(`variantPrice_${v.id}`); }} placeholder="Enter price" className={`w-full pl-7 pr-3 py-2 text-xs font-semibold text-neutral-900 bg-white border focus:border-[#1a175a] rounded-lg outline-none ${fieldErrors[`variantPrice_${v.id}`] ? 'border-red-500 ring-2 ring-red-500/20' : 'border-neutral-300'}`} />
                            </div>
                            {fieldErrors[`variantPrice_${v.id}`] && (
                              <p className="text-xs font-semibold text-red-600 mt-1">{fieldErrors[`variantPrice_${v.id}`]}</p>
                            )}
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-700 mb-1">MRP / COMPARE (₹)</label>
                            <div className="relative">
                              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-2.5 text-neutral-500 font-bold text-xs">₹</span>
                              <input id={`field-variant-mrp-${v.id}`} type="number" step={1} min={1} value={v.mrp ?? ''} onKeyDown={e => handleMinOneKeyDown(e, v.mrp)} onChange={e => { updateVariantRow(v.id, 'mrp', sanitizeMinOne(e.target.value)); clearFieldError(`variantMrp_${v.id}`); }} placeholder="Optional" className={`w-full pl-7 pr-3 py-2 text-xs font-semibold text-neutral-900 bg-white border focus:border-[#1a175a] rounded-lg outline-none ${fieldErrors[`variantMrp_${v.id}`] ? 'border-red-500 ring-2 ring-red-500/20' : 'border-neutral-300'}`} />
                            </div>
                            {fieldErrors[`variantMrp_${v.id}`] && (
                              <p className="text-xs font-semibold text-red-600 mt-1">{fieldErrors[`variantMrp_${v.id}`]}</p>
                            )}
                          </div>
                        </div>
                      </div>

                      <div id={`field-variant-main-${v.id}`} className="space-y-1.5 pt-2 border-t border-neutral-200/70">
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-600">
                          Main Variant Image * (400×400px recommended • Max 5MB)
                        </label>
                        {v.mainImagePreview ? (
                          <div className="relative w-24 h-24 border border-neutral-300 rounded-xl overflow-hidden bg-neutral-900">
                            <img src={getImageUrl(v.mainImagePreview)} alt="Main Variant" className="w-full h-full object-cover" />
                            <button type="button" onClick={() => { updateVariantRow(v.id, 'mainImagePreview', ''); updateVariantRow(v.id, 'mainImageFile', null); }} className="absolute top-1.5 right-1.5 bg-black/80 hover:bg-red-600 text-white p-1 rounded-full shadow">
                              <X size={12} />
                            </button>
                          </div>
                        ) : (
                          <label
                            onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                            onDrop={async (e) => { e.preventDefault(); e.stopPropagation(); const f = e.dataTransfer?.files?.[0]; if (f) { const ok = await processVariantMainImage(v.id, f); if (ok) clearFieldError(`variantMain_${v.id}`); } }}
                            className={`border-2 border-dashed bg-white rounded-xl p-4 flex flex-col items-center justify-center cursor-pointer transition-all ${
                              fieldErrors[`variantMain_${v.id}`] ? 'border-red-500 ring-2 ring-red-500/20' : 'border-neutral-300 hover:border-[#1a175a]'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 text-xs text-neutral-500 font-medium">
                              <Camera size={16} className="text-neutral-400" />
                              <span>Click to <strong>browse</strong> or <strong>drag &amp; drop</strong> main image</span>
                            </div>
                            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={async e => { const f = e.target.files?.[0]; if (f) { const ok = await processVariantMainImage(v.id, f); if (ok) clearFieldError(`variantMain_${v.id}`); } e.target.value = ''; }} className="hidden" />
                          </label>
                        )}
                        {fieldErrors[`variantMain_${v.id}`] && (
                          <p className="text-xs font-semibold text-red-600">{fieldErrors[`variantMain_${v.id}`]}</p>
                        )}
                      </div>

                      <div className="space-y-2.5 pt-3 border-t border-neutral-200/70">
                        <div className="flex justify-between items-center">
                          <div>
                            <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-700">Variant Gallery (Max 5 Images)</label>
                            <p className="text-[10px] text-neutral-400">Drag &amp; drop to add or reorder up to 5 gallery photos for this variant</p>
                          </div>
                          <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-neutral-100 text-[#1a175a] border border-neutral-200">{galleryCount} / 5</span>
                        </div>
                        <div
                          onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                          onDrop={async (e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setDraggedGalleryItem(null);
                            setDragOverGalleryKey(null);
                            const files = Array.from(e.dataTransfer?.files || []);
                            if (files.length) await processVariantGalleryFiles(v.id, files);
                          }}
                          className="grid grid-cols-3 sm:grid-cols-5 gap-3 pt-1"
                        >
                          {v.existingImages?.map((imgUrl, iIdx) => {
                            const itemKey = `${v.id}-exist-${iIdx}`;
                            const isDragging = draggedGalleryItem?.variantId === v.id && !draggedGalleryItem.isNew && draggedGalleryItem.index === iIdx;
                            const isDropTarget = dragOverGalleryKey === itemKey && draggedGalleryItem?.variantId === v.id && !draggedGalleryItem.isNew;
                            return (
                              <div
                                key={`exist-${iIdx}`}
                                draggable
                                onDragStart={(e) => {
                                  e.stopPropagation();
                                  e.dataTransfer.effectAllowed = 'move';
                                  setDraggedGalleryItem({ variantId: v.id, isNew: false, index: iIdx });
                                }}
                                onDragOver={(e) => {
                                  if (!draggedGalleryItem || draggedGalleryItem.variantId !== v.id || draggedGalleryItem.isNew) return;
                                  e.preventDefault();
                                  e.stopPropagation();
                                  e.dataTransfer.dropEffect = 'move';
                                  if (dragOverGalleryKey !== itemKey) setDragOverGalleryKey(itemKey);
                                }}
                                onDragLeave={() => {
                                  if (dragOverGalleryKey === itemKey) setDragOverGalleryKey(null);
                                }}
                                onDrop={(e) => {
                                  if (!draggedGalleryItem || draggedGalleryItem.variantId !== v.id || draggedGalleryItem.isNew) return;
                                  e.preventDefault();
                                  e.stopPropagation();
                                  reorderVariantGalleryImage(v.id, false, draggedGalleryItem.index, iIdx);
                                  setDraggedGalleryItem(null);
                                  setDragOverGalleryKey(null);
                                }}
                                onDragEnd={() => {
                                  setDraggedGalleryItem(null);
                                  setDragOverGalleryKey(null);
                                }}
                                title="Drag to reorder"
                                className={`relative aspect-square border rounded-xl overflow-hidden bg-neutral-100 group shadow-2xs cursor-grab active:cursor-grabbing transition-all ${
                                  isDragging ? 'opacity-40 scale-95 border-[#1a175a]' : isDropTarget ? 'ring-2 ring-[#1a175a] border-[#1a175a] scale-[1.03]' : 'border-neutral-300'
                                }`}
                              >
                                <img src={getImageUrl(imgUrl)} alt={`Variant ${iIdx + 1}`} className="w-full h-full object-cover pointer-events-none" />
                                <span className="absolute top-1.5 left-1.5 bg-black/70 text-white text-[9px] font-bold px-1.5 py-0.5 rounded">#{iIdx + 1}</span>
                                <button type="button" onClick={() => removeVariantRowImage(v.id, false, iIdx)} className="absolute top-1.5 right-1.5 bg-red-600 hover:bg-red-700 text-white p-1 rounded-full shadow transition-colors" aria-label="Remove image">
                                  <X size={11} />
                                </button>
                              </div>
                            );
                          })}
                          {v.newFiles?.map((file, iIdx) => {
                            const globalPos = (v.existingImages?.length || 0) + iIdx + 1;
                            const itemKey = `${v.id}-new-${iIdx}`;
                            const isDragging = draggedGalleryItem?.variantId === v.id && draggedGalleryItem.isNew && draggedGalleryItem.index === iIdx;
                            const isDropTarget = dragOverGalleryKey === itemKey && draggedGalleryItem?.variantId === v.id && draggedGalleryItem.isNew;
                            return (
                              <div
                                key={`new-${iIdx}`}
                                draggable
                                onDragStart={(e) => {
                                  e.stopPropagation();
                                  e.dataTransfer.effectAllowed = 'move';
                                  setDraggedGalleryItem({ variantId: v.id, isNew: true, index: iIdx });
                                }}
                                onDragOver={(e) => {
                                  if (!draggedGalleryItem || draggedGalleryItem.variantId !== v.id || !draggedGalleryItem.isNew) return;
                                  e.preventDefault();
                                  e.stopPropagation();
                                  e.dataTransfer.dropEffect = 'move';
                                  if (dragOverGalleryKey !== itemKey) setDragOverGalleryKey(itemKey);
                                }}
                                onDragLeave={() => {
                                  if (dragOverGalleryKey === itemKey) setDragOverGalleryKey(null);
                                }}
                                onDrop={(e) => {
                                  if (!draggedGalleryItem || draggedGalleryItem.variantId !== v.id || !draggedGalleryItem.isNew) return;
                                  e.preventDefault();
                                  e.stopPropagation();
                                  reorderVariantGalleryImage(v.id, true, draggedGalleryItem.index, iIdx);
                                  setDraggedGalleryItem(null);
                                  setDragOverGalleryKey(null);
                                }}
                                onDragEnd={() => {
                                  setDraggedGalleryItem(null);
                                  setDragOverGalleryKey(null);
                                }}
                                title="Drag to reorder"
                                className={`relative aspect-square border-2 rounded-xl overflow-hidden bg-neutral-100 group shadow-2xs cursor-grab active:cursor-grabbing transition-all ${
                                  isDragging ? 'opacity-40 scale-95 border-[#1a175a]' : isDropTarget ? 'ring-2 ring-[#1a175a] border-[#1a175a] scale-[1.03]' : 'border-[#1a175a]/50'
                                }`}
                              >
                                <img src={file.preview} alt={`Upload ${globalPos}`} className="w-full h-full object-cover pointer-events-none" />
                                <span className="absolute top-1.5 left-1.5 bg-[#1a175a] text-white text-[9px] font-bold px-1.5 py-0.5 rounded">#{globalPos}</span>
                                <button type="button" onClick={() => removeVariantRowImage(v.id, true, iIdx)} className="absolute top-1.5 right-1.5 bg-red-600 hover:bg-red-700 text-white p-1 rounded-full shadow transition-colors" aria-label="Remove image">
                                  <X size={11} />
                                </button>
                              </div>
                            );
                          })}
                          {galleryCount < 5 && (
                            <label className="aspect-square border-2 border-dashed border-neutral-300 hover:border-[#1a175a] flex flex-col items-center justify-center text-neutral-500 hover:text-[#1a175a] cursor-pointer rounded-xl bg-white hover:bg-blue-50/30 transition-all p-2 text-center">
                              <Plus size={18} className="mb-1" />
                              <span className="text-[11px] font-semibold">Add Photo</span>
                              <span className="text-[9px] text-neutral-400">JPG, PNG, WebP</span>
                              <input type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={async e => { const files = Array.from(e.target.files || []); if (files.length) await processVariantGalleryFiles(v.id, files); e.target.value = ''; }} className="hidden" />
                            </label>
                          )}
                        </div>
                      </div>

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
          </section>

        </div>

        {/* RIGHT SIDEBAR COLUMN (4/12) */}
        <div className="lg:col-span-4 space-y-6 lg:sticky lg:top-2">
          {/* ORGANISATION */}
          <section className="bg-white p-5 sm:p-6 rounded-xl border border-brand-light shadow-2xs space-y-4">
            <div className="border-b border-neutral-100 pb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#1a175a]">Organisation</h3>
              <p className="text-[11px] text-neutral-500 mt-0.5">Category classification, tax &amp; tracking SKU</p>
            </div>

            <div>
              <label htmlFor="org-category" className="block text-xs font-semibold text-neutral-700 mb-1.5">Category *</label>
              <select
                id="org-category"
                value={form.categoryId}
                onChange={e => {
                  clearFieldError('categoryId');
                  clearFieldError('subCategoryId');
                  setForm(p => ({ ...p, categoryId: e.target.value, subCategoryId: '' }));
                }}
                required
                className={`w-full border bg-white px-3 py-2.5 text-sm focus:outline-none rounded-lg ${
                  fieldErrors.categoryId ? 'border-red-500 ring-2 ring-red-500/20' : 'border-brand-light focus:border-[#1a175a]'
                }`}
              >
                <option value="">Select Category</option>
                {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              {fieldErrors.categoryId && <p className="text-xs font-semibold text-red-600 mt-1">{fieldErrors.categoryId}</p>}
            </div>

            <div>
              <label htmlFor="org-subcategory" className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Sub-Category {filteredSubCategories.length > 0 ? '*' : ''}
              </label>
              <select
                id="org-subcategory"
                value={form.subCategoryId}
                onChange={e => { set('subCategoryId', e.target.value); clearFieldError('subCategoryId'); }}
                required={filteredSubCategories.length > 0}
                disabled={!form.categoryId}
                className={`w-full border bg-white px-3 py-2.5 text-sm focus:outline-none rounded-lg disabled:bg-neutral-100 disabled:text-neutral-400 ${
                  fieldErrors.subCategoryId ? 'border-red-500 ring-2 ring-red-500/20' : 'border-brand-light focus:border-[#1a175a]'
                }`}
              >
                <option value="">{!form.categoryId ? '— Select Category First —' : 'Select Sub-Category'}</option>
                {filteredSubCategories.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              {fieldErrors.subCategoryId && <p className="text-xs font-semibold text-red-600 mt-1">{fieldErrors.subCategoryId}</p>}
            </div>

            <div>
              <label htmlFor="org-gender" className="block text-xs font-semibold text-neutral-700 mb-1.5">Gender *</label>
              <select
                id="org-gender"
                value={form.filterGender}
                onChange={e => { set('filterGender', e.target.value); clearFieldError('filterGender'); }}
                required
                className={`w-full border bg-white px-3 py-2.5 text-sm focus:outline-none rounded-lg ${
                  fieldErrors.filterGender ? 'border-red-500 ring-2 ring-red-500/20' : 'border-brand-light focus:border-[#1a175a]'
                }`}
              >
                <option value="">Select Gender</option>
                <option value="Men">Men</option>
                <option value="Women">Women</option>
                <option value="Unisex">Unisex</option>
              </select>
              {fieldErrors.filterGender && <p className="text-xs font-semibold text-red-600 mt-1">{fieldErrors.filterGender}</p>}
            </div>

            <div>
              <label htmlFor="org-sku" className="block text-xs font-semibold text-neutral-700 mb-1.5">
                SKU (optional) <span className="text-neutral-400 font-normal">(auto-assigned if blank)</span>
              </label>
              <input
                id="org-sku"
                type="text"
                value={form.sku}
                onChange={e => set('sku', e.target.value)}
                placeholder="AUTO-ASSIGNED (E.G. SKU-P104)"
                className="w-full border border-brand-light px-3 py-2.5 text-sm focus:outline-none focus:border-[#1a175a] rounded-lg bg-white font-mono uppercase"
              />
            </div>

            <div>
              <label htmlFor="product-gst-rate" className="block text-xs font-semibold text-neutral-700 mb-1.5">GST Rate (%) *</label>
              <div className="relative">
                <input
                  id="product-gst-rate"
                  type="number"
                  step="1"
                  min="0"
                  max="100"
                  inputMode="numeric"
                  required
                  placeholder="0"
                  value={form.gstRate ?? ''}
                  onKeyDown={e => { if (['.', ',', 'e', 'E', '+', '-'].includes(e.key)) e.preventDefault(); }}
                  onChange={e => {
                    const digitsOnly = e.target.value.replace(/\D/g, '');
                    set('gstRate', digitsOnly);
                    clearFieldError('gstRate');
                  }}
                  className={`w-full border bg-white pl-3 pr-8 py-2.5 text-sm focus:outline-none rounded-lg ${
                    fieldErrors.gstRate ? 'border-red-500 ring-2 ring-red-500/20' : 'border-brand-light focus:border-[#1a175a]'
                  }`}
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-neutral-400">%</span>
              </div>
              {fieldErrors.gstRate && <p className="text-xs font-semibold text-red-600 mt-1">{fieldErrors.gstRate}</p>}
            </div>

            <div>
              <label htmlFor="product-gst-type" className="block text-xs font-semibold text-neutral-700 mb-1.5">GST Calculation</label>
              <select
                id="product-gst-type"
                value={form.gstType || 'inclusive'}
                onChange={e => set('gstType', e.target.value)}
                className="w-full border border-brand-light bg-white px-3 py-2.5 text-sm focus:outline-none focus:border-[#1a175a] rounded-lg"
              >
                <option value="inclusive">Inclusive of GST (Price includes tax)</option>
                <option value="exclusive">Exclusive of GST (Tax added at checkout)</option>
              </select>
            </div>
          </section>

          {/* SHIPPING & DIMENSIONS */}
          <section className="bg-white p-5 sm:p-6 rounded-xl border border-brand-light shadow-2xs space-y-4">
            <div className="border-b border-neutral-100 pb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#1a175a]">Shipping &amp; Dimensions</h3>
              <p className="text-[11px] text-neutral-500 mt-0.5">Used to calculate Shiprocket shipping rates &amp; package size</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="product-weight" className="block text-xs font-semibold text-neutral-700 mb-1.5">Weight (kg) *</label>
                <input
                  id="product-weight"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  placeholder="0.40"
                  value={form.weight ?? ''}
                  onChange={e => { set('weight', e.target.value); clearFieldError('weight'); }}
                  className={`w-full border px-3 py-2 text-sm focus:outline-none focus:border-[#1a175a] rounded-lg bg-white ${fieldErrors.weight ? 'border-red-500 ring-2 ring-red-500/20' : 'border-brand-light'}`}
                />
                {fieldErrors.weight && <p className="text-xs font-semibold text-red-600 mt-1">{fieldErrors.weight}</p>}
              </div>
              <div>
                <label htmlFor="product-length" className="block text-xs font-semibold text-neutral-700 mb-1.5">Length (cm) *</label>
                <input
                  id="product-length"
                  type="number"
                  step="0.1"
                  min="0.1"
                  required
                  placeholder="30"
                  value={form.length ?? ''}
                  onChange={e => { set('length', e.target.value); clearFieldError('length'); }}
                  className={`w-full border px-3 py-2 text-sm focus:outline-none focus:border-[#1a175a] rounded-lg bg-white ${fieldErrors.length ? 'border-red-500 ring-2 ring-red-500/20' : 'border-brand-light'}`}
                />
                {fieldErrors.length && <p className="text-xs font-semibold text-red-600 mt-1">{fieldErrors.length}</p>}
              </div>
              <div>
                <label htmlFor="product-breadth" className="block text-xs font-semibold text-neutral-700 mb-1.5">Breadth (cm) *</label>
                <input
                  id="product-breadth"
                  type="number"
                  step="0.1"
                  min="0.1"
                  required
                  placeholder="25"
                  value={form.breadth ?? ''}
                  onChange={e => { set('breadth', e.target.value); clearFieldError('breadth'); }}
                  className={`w-full border px-3 py-2 text-sm focus:outline-none focus:border-[#1a175a] rounded-lg bg-white ${fieldErrors.breadth ? 'border-red-500 ring-2 ring-red-500/20' : 'border-brand-light'}`}
                />
                {fieldErrors.breadth && <p className="text-xs font-semibold text-red-600 mt-1">{fieldErrors.breadth}</p>}
              </div>
              <div>
                <label htmlFor="product-height" className="block text-xs font-semibold text-neutral-700 mb-1.5">Height (cm) *</label>
                <input
                  id="product-height"
                  type="number"
                  step="0.1"
                  min="0.1"
                  required
                  placeholder="5"
                  value={form.height ?? ''}
                  onChange={e => { set('height', e.target.value); clearFieldError('height'); }}
                  className={`w-full border px-3 py-2 text-sm focus:outline-none focus:border-[#1a175a] rounded-lg bg-white ${fieldErrors.height ? 'border-red-500 ring-2 ring-red-500/20' : 'border-brand-light'}`}
                />
                {fieldErrors.height && <p className="text-xs font-semibold text-red-600 mt-1">{fieldErrors.height}</p>}
              </div>
            </div>
          </section>

          {/* VISIBILITY */}
          <section className="bg-white p-5 sm:p-6 rounded-xl border border-brand-light shadow-2xs space-y-3">
            <div className="border-b border-neutral-100 pb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#1a175a]">Visibility</h3>
              <p className="text-[11px] text-neutral-500 mt-0.5">Control where and how this product appears</p>
            </div>

            <label className="flex items-center justify-between p-3 rounded-lg border border-neutral-200/80 hover:border-neutral-300 cursor-pointer">
              <div>
                <span className="text-xs font-semibold text-neutral-800 block">Visible in store</span>
                <span className="text-[11px] text-neutral-500">Switch off to hide without deleting</span>
              </div>
              <Switch checked={form.isActive} onChange={val => set('isActive', typeof val === 'boolean' ? val : Boolean(val?.target?.checked))} />
            </label>

            <label className="flex items-center justify-between p-3 rounded-lg border border-neutral-200/80 hover:border-neutral-300 cursor-pointer">
              <div>
                <span className="text-xs font-semibold text-neutral-800 block">Best seller</span>
                <span className="text-[11px] text-neutral-500">Shown in the home page best sellers</span>
              </div>
              <Switch checked={form.isBestSeller} onChange={val => set('isBestSeller', typeof val === 'boolean' ? val : Boolean(val?.target?.checked))} />
            </label>

            <label className="flex items-center justify-between p-3 rounded-lg border border-neutral-200/80 hover:border-neutral-300 cursor-pointer">
              <div>
                <span className="text-xs font-semibold text-neutral-800 block">New arrival</span>
                <span className="text-[11px] text-neutral-500">Shows a &quot;New&quot; tag across listings</span>
              </div>
              <Switch checked={form.isNewArrival} onChange={val => set('isNewArrival', typeof val === 'boolean' ? val : Boolean(val?.target?.checked))} />
            </label>

            <label className="flex items-center justify-between p-3 rounded-lg border border-neutral-200/80 hover:border-neutral-300 cursor-pointer">
              <div>
                <span className="text-xs font-semibold text-neutral-800 block">Featured</span>
                <span className="text-[11px] text-neutral-500">Highlighted in featured collections</span>
              </div>
              <Switch checked={Boolean(form.isFeatured)} onChange={val => set('isFeatured', typeof val === 'boolean' ? val : Boolean(val?.target?.checked))} />
            </label>
          </section>
        </div>
      </div>

      {/* Bottom Sticky/Footer Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-brand-light">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-grey hover:text-[#1a175a] transition-colors"
        >
          <ArrowLeft size={14} /> Back to Products
        </button>
        <ActionButtons />
      </div>
    </form>
  );
};

const ProductFormPage = () => {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const { items: reduxProducts } = useSelector(s => s.products);
  const [product, setProduct] = useState(() => (isEdit ? reduxProducts.find(p => String(p.id) === String(id)) || null : null));
  const [categories, setCategories] = useState([]);
  const [subCategories, setSubCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);

  useEffect(() => {
    let alive = true;
    const loadAll = async () => {
      try {
        const [catRes, subRes] = await Promise.all([
          api.get('/categories?all=true'),
          api.get('/subcategories?all=true'),
        ]);
        if (!alive) return;
        setCategories(catRes.data.categories || []);
        setSubCategories(subRes.data.subCategories || []);

        if (isEdit) {
          let found = reduxProducts.find(p => String(p.id) === String(id));
          if (!found) {
            const prodRes = await api.get('/products', { params: { limit: 1000, includeInactive: true } });
            const list = prodRes.data?.products || [];
            found = list.find(p => String(p.id) === String(id)) || null;
          }
          if (!alive) return;
          if (!found) {
            toast.error('Product not found');
            navigate('/products', { replace: true });
            return;
          }
          setProduct(found);
        }
      } catch (err) {
        console.error('Failed to load product form metadata:', err);
        toast.error('Failed to load product details');
      } finally {
        if (alive) setLoading(false);
      }
    };
    loadAll();
    return () => { alive = false; };
  }, [id, isEdit, navigate, reduxProducts]);

  const handleSave = async (formData) => {
    setSaving(true);
    setUploadProgress(0);
    const onUploadProgress = (progressEvent) => {
      if (progressEvent.total) {
        setUploadProgress(Math.round((progressEvent.loaded * 100) / progressEvent.total));
      }
    };

    try {
      if (isEdit && product) {
        await dispatch(updateProduct({ id: product.id, data: formData, onUploadProgress })).unwrap();
        toast.success('Product updated');
      } else {
        await dispatch(createProduct({ data: formData, onUploadProgress })).unwrap();
        toast.success('Product created');
      }
      dispatch(fetchAdminProducts({ page: 1, limit: 10 }));
      navigate('/products');
    } catch (err) {
      toast.error(err || 'Operation failed');
    } finally {
      setSaving(false);
      setUploadProgress(null);
    }
  };

  return (
    <AdminLayout title={isEdit ? 'Edit Product' : 'Add Product'}>
      {loading ? (
        <div className="py-16 flex justify-center"><Loader /></div>
      ) : (
        <ProductFormInner
          key={product?.id || 'new'}
          product={product}
          categories={categories}
          subCategories={subCategories}
          saving={saving}
          uploadProgress={uploadProgress}
          onSave={handleSave}
          onCancel={() => navigate('/products')}
        />
      )}
    </AdminLayout>
  );
};

export default ProductFormPage;
