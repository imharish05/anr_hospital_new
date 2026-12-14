import { loaderBus } from '../utils/loaderBus';

const RAW_ENV_BASE = import.meta.env.VITE_API_BASE_URL || '';
const RAW_BASE =
  !RAW_ENV_BASE || RAW_ENV_BASE.includes('anr-garments-api.onrender.com')
    ? 'https://anr-garments-api-n0gf.onrender.com/api'
    : RAW_ENV_BASE;
const API_BASE_URL = RAW_BASE.replace(/\/$/, '');

const RAW_ENV_SERVER = import.meta.env.VITE_SERVER_URL || '';
const SERVER_URL =
  !RAW_ENV_SERVER || RAW_ENV_SERVER.includes('anr-garments-api.onrender.com')
    ? 'https://anr-garments-api-n0gf.onrender.com'
    : RAW_ENV_SERVER;

const SESSION_STORAGE_KEY = 'anr_session_id';

export const getOrCreateSessionId = () => {
  try {
    let sid = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!sid) {
      sid =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `sess_${crypto.randomUUID()}`
          : `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(SESSION_STORAGE_KEY, sid);
    }
    return sid;
  } catch {
    return 'sess_browser';
  }
};

export const getAuthHeaders = () => {
  const headers = { 'x-session-id': getOrCreateSessionId() };
  try {
    const token = localStorage.getItem('anr_token');
    if (token) headers.Authorization = `Bearer ${token}`;
  } catch {
    // Ignore storage access restrictions
  }
  return headers;
};

/**
 * Shared fetch wrapper with 429 rate-limit error parsing and strict error propagation.
 */
const apiRequest = async (path, options = {}) => {
  const url = path.startsWith('http') ? path : `${API_BASE_URL}${path.startsWith('/') ? '' : '/'}${path}`;
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...getAuthHeaders(),
    ...(options.headers || {}),
  };

  loaderBus.startRequest();
  try {
    const res = await fetch(url, {
      cache: options.cache || 'no-store',
      ...options,
      headers,
    });

    let data = null;
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      try {
        data = await res.json();
      } catch {
        data = null;
      }
    }

    if (res.status === 429) {
      const retryAfter =
        Number(res.headers.get('retry-after')) ||
        Number(data?.retryAfterSeconds) ||
        60;
      const rateErr = new Error(
        data?.message || `Too many requests right now. Please wait ${retryAfter}s and try again.`
      );
      rateErr.status = 429;
      rateErr.isRateLimited = true;
      rateErr.retryAfterSeconds = retryAfter;
      throw rateErr;
    }

    if (!res.ok || (data && data.success === false)) {
      const err = new Error(data?.message || `Request failed (${res.status})`);
      err.status = res.status;
      err.code = data?.code;
      err.data = data;
      throw err;
    }

    return data;
  } finally {
    loaderBus.endRequest();
  }
};

export const getImageUrl = (imagePath) => {
  if (!imagePath || typeof imagePath !== 'string') return '';
  const trimmed = imagePath.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  if (trimmed.startsWith('uploads/')) {
    return SERVER_URL ? `${SERVER_URL.replace(/\/$/, '')}/${trimmed}` : `/${trimmed}`;
  }
  if (trimmed.startsWith('/uploads/')) {
    return SERVER_URL ? `${SERVER_URL.replace(/\/$/, '')}${trimmed}` : trimmed;
  }
  return trimmed;
};

/**
 * Asks for a copy of an image no wider than it will be shown.
 * A product card is ~300px wide but the stored photos are ~500 KB each; a sized copy
 * is roughly a tenth of that. Works for photos on our own server (?w=);
 * any other URL is returned unchanged.
 * `width` must be one of the sizes the server allows: 96, 160, 320, 480, 640, 960, 1280.
 */
export const sizedImage = (url, width) => {
  if (!url || typeof url !== 'string' || !width) return url || '';
  if (url.startsWith('data:') || url.startsWith('blob:')) return url;

  if (/\/uploads\//.test(url) && /\.(jpe?g|png|webp)(\?|$)/i.test(url)) {
    if (/[?&]w=\d+/.test(url)) return url;
    return `${url}${url.includes('?') ? '&' : '?'}w=${width}`;
  }

  return url;
};

// ── Caching & in-flight deduplication ─────────────────────────────────────────
const CACHE_TTL_MS = 60 * 1000;
let announcementsPromise = null;
const bannersPromiseCache = new Map();
let categoriesCache = null;
let categoriesPromise = null;
let colorsCache = null;
let colorsPromise = null;
const productsCache = new Map();
const productsPromiseCache = new Map();
const settingsCache = new Map();
const settingsPromiseCache = new Map();

export const fetchAnnouncements = async (forceRefresh = false) => {
  if (forceRefresh) announcementsPromise = null;
  if (!announcementsPromise) {
    announcementsPromise = apiRequest('/marketing-messages')
      .then((data) => {
        const list = Array.isArray(data?.messages) ? data.messages : Array.isArray(data) ? data : [];
        return list
          .filter((item) => item && item.isActive !== false && (item.message || item.text))
          .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
          .map((item) => ({
            id: item.id,
            text: item.message || item.text || '',
            badge: item.badge || '',
            ctaText: item.ctaText || '',
            ctaLink: item.ctaLink || '',
          }));
      })
      .finally(() => {
        setTimeout(() => {
          announcementsPromise = null;
        }, CACHE_TTL_MS);
      });
  }
  return announcementsPromise;
};

export const fetchBanners = async (type = 'HERO', forceRefresh = false) => {
  if (forceRefresh) bannersPromiseCache.delete(type);
  if (!bannersPromiseCache.has(type)) {
    const req = apiRequest(`/banners?type=${encodeURIComponent(type)}`)
      .then((data) => {
        const list = Array.isArray(data?.banners) ? data.banners : Array.isArray(data) ? data : [];
        return list
          .filter((b) => b && b.isActive !== false)
          .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
          .map((b) => ({
            id: b.id,
            title: b.title || '',
            subtitle: b.subtitle || '',
            description: b.description || '',
            badge: b.badgeText || '',
            ctaText: b.ctaText || '',
            ctaLink: b.ctaLink || '/products',
            countdown: b.countdown || null,
            image: getImageUrl(b.image),
          }));
      })
      .finally(() => {
        setTimeout(() => {
          bannersPromiseCache.delete(type);
        }, CACHE_TTL_MS);
      });
    bannersPromiseCache.set(type, req);
  }
  return bannersPromiseCache.get(type);
};

export const getCategoryPageLink = (slug = '') => {
  const s = String(slug || '').trim();
  return s ? `/products/${encodeURIComponent(s)}` : '/products';
};

export const getSubcategoryPageLink = (catSlug = '', subSlug = '') => {
  const c = String(catSlug || '').trim();
  const sub = String(subSlug || '').trim();
  if (c && sub) return `/products/${encodeURIComponent(c)}/${encodeURIComponent(sub)}`;
  if (sub) return `/products/all/${encodeURIComponent(sub)}`;
  return getCategoryPageLink(c);
};

export const fetchCategoriesTree = async (forceRefresh = false) => {
  if (!forceRefresh && categoriesCache) return categoriesCache;
  if (!forceRefresh && categoriesPromise) return categoriesPromise;

  const req = (async () => {
    let rawCats = [];
    try {
      const data = await apiRequest('/categories/tree');
      rawCats = data?.categories || data?.data || (Array.isArray(data) ? data : []);
    } catch (err) {
      if (err.status === 404) {
        const fallbackRes = await apiRequest('/categories?all=true');
        rawCats = fallbackRes?.categories || fallbackRes?.data || [];
      } else {
        throw err;
      }
    }

    const mapped = rawCats
      .filter((cat) => cat && cat.isActive !== false)
      .map((cat) => ({
        id: cat.id,
        name: cat.name || '',
        slug: cat.slug || '',
        description: cat.description || '',
        sortOrder: cat.sortOrder ?? 0,
        showOnHome: Boolean(cat.showOnHome),
        homeGroup: cat.homeGroup || '',
        homeEyebrow: cat.homeEyebrow || '',
        homeTitle: cat.homeTitle || '',
        homeSubtitle: cat.homeSubtitle || '',
        homeCtaText: cat.homeCtaText || '',
        image: getImageUrl(cat.image),
        href: getCategoryPageLink(cat.slug),
        subcategories: (cat.subcategories || cat.subCategories || [])
          .filter((sub) => sub && sub.isActive !== false)
          .map((sub) => ({
            id: sub.id,
            name: sub.name || '',
            slug: sub.slug || '',
            href: getSubcategoryPageLink(cat.slug, sub.slug),
            image: getImageUrl(sub.image) || getImageUrl(cat.image),
          })),
      }));

    categoriesCache = mapped;
    setTimeout(() => {
      categoriesCache = null;
    }, CACHE_TTL_MS);
    return mapped;
  })().finally(() => {
    categoriesPromise = null;
  });

  categoriesPromise = req;
  return categoriesPromise;
};

const COLOR_NAME_HEX_MAP = {
  'royal blue': '#1E40AF',
  'ceil blue': '#3B82F6',
  'ceil / sky blue': '#60A5FA',
  'sky blue': '#60A5FA',
  'navy blue': '#1A175A',
  navy: '#1A175A',
  'teal green': '#0F766E',
  'teal blue': '#0D9488',
  teal: '#0D9488',
  'ot hunter green': '#1C4E3D',
  'hunter green': '#15803D',
  'forest green': '#14532D',
  'midnight charcoal': '#0F172A',
  charcoal: '#374151',
  'slate grey': '#475569',
  'pastel grey': '#E2E8F0',
  'clinical white': '#FFFFFF',
  'doctor white': '#FFFFFF',
  white: '#FFFFFF',
  'burgundy / wine': '#6B1D2F',
  'wine / burgundy': '#831843',
  burgundy: '#800020',
  wine: '#831843',
  'maternity pink': '#EC4899',
  'blush pink': '#F472B6',
  pink: '#F472B6',
  lavender: '#A855F7',
  purple: '#9333EA',
  'beige / khaki': '#D4B996',
  beige: '#F5F5DC',
  khaki: '#D4B996',
  'midnight black': '#0F172A',
  black: '#111111',
  red: '#E53E3E',
  crimson: '#DC143C',
  maroon: '#800000',
  blue: '#3B82F6',
  green: '#22C55E',
  olive: '#6B8E23',
  emerald: '#10B981',
  grey: '#9CA3AF',
  gray: '#9CA3AF',
  silver: '#C0C0C0',
  gold: '#B8860B',
  yellow: '#F59E0B',
  orange: '#F97316',
  brown: '#92400E',
  cream: '#FFFDD0',
  ivory: '#FFFFF0',
};

const normalizeHexString = (value) => {
  if (!value || typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(trimmed)) return trimmed;
  if (/^[0-9a-f]{6}$/i.test(trimmed)) return `#${trimmed}`;
  return '';
};

const resolveColorHex = (colorName, explicitHex) => {
  const validExplicit = normalizeHexString(explicitHex);
  if (validExplicit) return validExplicit;

  const validFromName = normalizeHexString(colorName);
  if (validFromName) return validFromName;

  const lower = String(colorName || '').toLowerCase().trim();
  if (!lower) return '#1A175A';
  if (COLOR_NAME_HEX_MAP[lower]) return COLOR_NAME_HEX_MAP[lower];

  const sortedKeys = Object.keys(COLOR_NAME_HEX_MAP).sort((a, b) => b.length - a.length);
  for (const key of sortedKeys) {
    if (lower.includes(key)) return COLOR_NAME_HEX_MAP[key];
  }
  return '#1A175A';
};

export const normalizeColorOption = (entry) => {
  if (!entry) return null;
  if (typeof entry === 'string') {
    const trimmed = entry.trim();
    return { name: trimmed, hex: resolveColorHex(trimmed), image: '' };
  }
  const hex = normalizeHexString(entry.hex) || resolveColorHex(entry.name || '');
  return {
    name: entry.name || hex,
    hex,
    image: entry.image || '',
  };
};

// ── Shop filter facets ────────────────────────────────────────────────────────
// Each product can carry Gender / Fabric / Style / Pockets / Collection in its
// `attributes` (set from the Admin product form). When an attribute is missing we
// fall back to what the product name and category already say, so existing
// catalogue items still show up under the right filters.
const readAttr = (attrs, keys) => {
  if (!attrs || typeof attrs !== 'object' || Array.isArray(attrs)) return undefined;
  const lowered = {};
  Object.keys(attrs).forEach((k) => {
    lowered[String(k).toLowerCase().replace(/[\s_-]+/g, '')] = attrs[k];
  });
  for (const key of keys) {
    const val = lowered[key];
    if (val !== undefined && val !== null && val !== '') return val;
  }
  return undefined;
};

const toCleanList = (val) => {
  const raw = Array.isArray(val) ? val : typeof val === 'string' ? val.split(/[,|]/) : val != null ? [val] : [];
  const seen = new Set();
  const out = [];
  raw.forEach((entry) => {
    const text = (entry && typeof entry === 'object' ? entry.name || entry.label || '' : String(entry ?? '')).trim();
    if (!text || seen.has(text.toLowerCase())) return;
    seen.add(text.toLowerCase());
    out.push(text);
  });
  return out;
};

const WOMEN_RE = /\b(women|woman|womens|ladies|female|maternity)\b/i;
const MEN_RE = /\b(men|man|mens|male|gents)\b/i;
const UNISEX_RE = /\bunisex\b/i;

const gendersFromText = (text) => {
  const str = String(text || '');
  if (!str) return [];
  const women = WOMEN_RE.test(str);
  const men = MEN_RE.test(str);
  if (UNISEX_RE.test(str) || (women && men)) return ['Unisex', 'Women', 'Men'];
  if (women) return ['Women'];
  if (men) return ['Men'];
  return [];
};

// Most specific source wins: attribute → product name → subcategory → category.
// A product that names no gender anywhere is worn by everyone.
const deriveGenders = (attrs, p) => {
  const sources = [
    toCleanList(readAttr(attrs, ['gender', 'genders'])).join(' '),
    p.name,
    p.subcategory?.name || p.subCategoryName,
    p.category?.name || p.categoryName,
  ];
  for (const source of sources) {
    const found = gendersFromText(source);
    if (found.length) return found;
  }
  return ['Unisex', 'Women', 'Men'];
};

const STYLE_KEYWORDS = [
  [/\bv[\s-]?neck\b/i, 'V-Neck'],
  [/\bmandarin\b/i, 'Mandarin Collar'],
  [/\bcrew\b/i, 'Crew Neck'],
  [/\bjoggers?\b/i, 'Joggers'],
  [/\bcargo\b/i, 'Cargo'],
  [/\blong[\s-]?sleeves?\b/i, 'Long Sleeves'],
  [/\b(half|short)[\s-]?sleeves?\b/i, 'Short Sleeves'],
  [/\bfull[\s-]?length\b/i, 'Full Length'],
  [/\btie[\s-]?back\b/i, 'Tie-Back'],
  [/\bstrip(e|ed|es)\b/i, 'Striped'],
  [/\bprint(ed|s)?\b/i, 'Printed'],
  [/\b(tailored|fitted|slim[\s-]?cut|contoured)\b/i, 'Tailored Fit'],
  [/\b(two[\s-]?piece|pant\s*(&|and)\s*shirt)\b/i, 'Two-Piece Set'],
];

const deriveStyles = (attrs, name) => {
  const explicit = toCleanList(readAttr(attrs, ['style', 'styles', 'fit', 'neck', 'necktype']));
  if (explicit.length) return explicit;
  return STYLE_KEYWORDS.filter(([re]) => re.test(String(name || ''))).map(([, label]) => label);
};

const deriveFabric = (attrs, p) => {
  const explicit = toCleanList(
    readAttr(attrs, ['fabrictechnology', 'fabrictech', 'fabricline', 'fabric', 'material'])
  );
  if (explicit.length) return explicit[0];
  const text = [p.name, p.subcategory?.name, p.category?.name].filter(Boolean).join(' ');
  if (/\becoflex\s*lite\b/i.test(text)) return 'Ecoflex Lite';
  if (/\becoflex\b/i.test(text)) return 'Ecoflex';
  if (/\bfleece\b/i.test(text)) return 'Fleece';
  if (/\bclassic\b/i.test(text)) return 'Classic';
  return '';
};

const derivePockets = (existing, name) => {
  if (existing.length) return existing;
  const str = String(name || '');
  const numbered = str.match(/\b(\d{1,2})[\s-]?pockets?\b/i);
  if (numbered) return [`${Number(numbered[1])} Pockets`];
  if (/\bmulti[\s-]?pockets?\b/i.test(str)) return ['Multi-Pocket'];
  return [];
};

const normalizeProduct = (p) => {
  if (!p) return null;
  let imgs = p.images;
  if (typeof imgs === 'string') {
    try {
      imgs = JSON.parse(imgs);
    } catch {
      imgs = [];
    }
  }
  const resolvedImages = Array.isArray(imgs)
    ? imgs.map((img) => getImageUrl(img)).filter(Boolean)
    : [];

  const firstImg = getImageUrl(p.defaultProductImage) || resolvedImages[0] || '';
  if (firstImg && !resolvedImages.includes(firstImg)) {
    resolvedImages.unshift(firstImg);
  }

  let specs = p.specifications;
  if (typeof specs === 'string') {
    try {
      specs = JSON.parse(specs);
    } catch {
      specs = [];
    }
  }

  let parsedAttributes = {};
  const variants = Array.isArray(p.variants) ? p.variants : [];
  const extractedSizes = [];
  const extractedColors = [];
  const extractedPockets = [];

  variants.forEach((v) => {
    let attrs = v.attributes;
    if (typeof attrs === 'string') {
      try {
        attrs = JSON.parse(attrs);
      } catch {
        attrs = {};
      }
    }
    if (attrs && typeof attrs === 'object') {
      const sizeVal = attrs.Size ?? attrs.size;
      if (sizeVal && !extractedSizes.includes(sizeVal)) {
        extractedSizes.push(sizeVal);
      }
      const colorName = attrs.Color ?? attrs.color ?? attrs.Colour ?? attrs.colour;
      const resolvedHex = resolveColorHex(colorName, v.colorHex || attrs.Hex || attrs.hex || attrs.colorHex);
      if (colorName || v.colorHex) {
        const displayName = colorName ? String(colorName).trim() : resolvedHex;
        const exists = extractedColors.some(
          (c) =>
            c.name.toLowerCase() === displayName.toLowerCase() &&
            c.hex.toLowerCase() === resolvedHex.toLowerCase()
        );
        if (!exists) {
          extractedColors.push({
            name: displayName,
            hex: resolvedHex,
            image: getImageUrl(v.image) || firstImg,
          });
        }
      }
      const pocketVal = attrs['Pocket Style'] ?? attrs['pocket style'] ?? attrs.Pocket ?? attrs.pocket ?? attrs.Pockets ?? attrs.pockets ?? attrs['Pocket Configuration'] ?? attrs['pocket configuration'];
      if (pocketVal && !extractedPockets.includes(String(pocketVal).trim())) {
        extractedPockets.push(String(pocketVal).trim());
      }
    } else if (v.colorHex) {
      const resolvedHex = resolveColorHex('', v.colorHex);
      if (!extractedColors.some((c) => c.hex.toLowerCase() === resolvedHex.toLowerCase())) {
        extractedColors.push({
          name: resolvedHex,
          hex: resolvedHex,
          image: getImageUrl(v.image) || firstImg,
        });
      }
    }
  });

  if (typeof p.attributes === 'string') {
    try {
      parsedAttributes = JSON.parse(p.attributes);
    } catch {
      parsedAttributes = {};
    }
  } else if (p.attributes && typeof p.attributes === 'object') {
    parsedAttributes = p.attributes;
  }

  // Also extract pocket options defined at product attributes level
  const attrPocketVal =
    parsedAttributes['Pocket Style'] ??
    parsedAttributes['pocket style'] ??
    parsedAttributes.Pocket ??
    parsedAttributes.pocket ??
    parsedAttributes.Pockets ??
    parsedAttributes.pockets ??
    parsedAttributes['Pocket Configuration'] ??
    parsedAttributes['pocket configuration'];

  if (attrPocketVal) {
    if (Array.isArray(attrPocketVal)) {
      attrPocketVal.forEach(item => {
        if (item && !extractedPockets.includes(String(item).trim())) {
          extractedPockets.push(String(item).trim());
        }
      });
    } else if (typeof attrPocketVal === 'string' && attrPocketVal.trim()) {
      attrPocketVal.split(',').map(s => s.trim()).filter(Boolean).forEach(item => {
        if (!extractedPockets.includes(item)) {
          extractedPockets.push(item);
        }
      });
    }
  }

  if (extractedColors.length === 0 && parsedAttributes && typeof parsedAttributes === 'object') {
    if (Array.isArray(parsedAttributes.colors)) {
      parsedAttributes.colors.forEach((c) => {
        if (!c) return;
        const rawName = typeof c === 'string' ? c : c.name || c.hex;
        const hex = resolveColorHex(rawName, typeof c === 'object' ? c.hex : '');
        if (!extractedColors.some((item) => item.hex.toLowerCase() === hex.toLowerCase())) {
          extractedColors.push({ name: rawName || hex, hex, image: firstImg });
        }
      });
    } else {
      const attrColorStr =
        parsedAttributes.Color ?? parsedAttributes.color ?? parsedAttributes.Colour ?? parsedAttributes.colour;
      if (typeof attrColorStr === 'string' && attrColorStr.trim()) {
        attrColorStr
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .forEach((name) => {
            const hex = resolveColorHex(name);
            if (!extractedColors.some((item) => item.name.toLowerCase() === name.toLowerCase())) {
              extractedColors.push({ name, hex, image: firstImg });
            }
          });
      }
    }
  }

  // Shop-filter values set in the Admin product form live under attributes.filters;
  // older data may carry the same keys at the top level of attributes.
  const adminFilters =
    parsedAttributes && parsedAttributes.filters && typeof parsedAttributes.filters === 'object'
      ? parsedAttributes.filters
      : {};
  const facetAttrs = { ...parsedAttributes, ...adminFilters };
  const explicitPocketTags = toCleanList(adminFilters.pockets);

  const price = Number(p.price ?? p.basePrice ?? 0);
  const mrp = p.mrp ? Number(p.mrp) : p.compareAtPrice ? Number(p.compareAtPrice) : price;
  const computedDiscount = mrp > price && mrp > 0 ? Math.round(((mrp - price) / mrp) * 100) : 0;

  // Extract Top Size and Bottom Size for two-piece hospital sets (Scrub Suits, Patient Pant & Shirt sets)
  const parseSizeList = (val) => {
    if (!val) return [];
    if (Array.isArray(val)) return val.map((s) => String(s).trim()).filter(Boolean);
    if (typeof val === 'string') {
      return val.split(',').map((s) => s.trim()).filter(Boolean);
    }
    return [String(val).trim()];
  };

  const SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL'];
  const sortSizes = (list) => {
    return [...new Set(list)].sort((a, b) => {
      const idxA = SIZE_ORDER.indexOf(String(a).trim().toUpperCase());
      const idxB = SIZE_ORDER.indexOf(String(b).trim().toUpperCase());
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return String(a).localeCompare(String(b));
    });
  };

  const attrTopSizeVal = parsedAttributes['Top Size'] ?? parsedAttributes['top size'] ?? parsedAttributes.topSize ?? parsedAttributes.topSizes;
  const attrBottomSizeVal = parsedAttributes['Bottom Size'] ?? parsedAttributes['bottom size'] ?? parsedAttributes.bottomSize ?? parsedAttributes.bottomSizes;

  const variantTopSizes = [];
  const variantBottomSizes = [];
  variants.forEach((v) => {
    let vAttrs = {};
    if (typeof v.attributes === 'string') {
      try { vAttrs = JSON.parse(v.attributes); } catch {}
    } else if (v.attributes && typeof v.attributes === 'object') {
      vAttrs = v.attributes;
    }
    const ts = vAttrs['Top Size'] ?? vAttrs['top size'] ?? vAttrs.topSize;
    if (ts && !variantTopSizes.includes(String(ts).trim())) variantTopSizes.push(String(ts).trim());
    const bs = vAttrs['Bottom Size'] ?? vAttrs['bottom size'] ?? vAttrs.bottomSize;
    if (bs && !variantBottomSizes.includes(String(bs).trim())) variantBottomSizes.push(String(bs).trim());
  });

  const parsedTopSizes = parseSizeList(attrTopSizeVal);
  const parsedBottomSizes = parseSizeList(attrBottomSizeVal);

  const finalTopSizes = parsedTopSizes.length > 0 ? parsedTopSizes : variantTopSizes;
  const finalBottomSizes = parsedBottomSizes.length > 0 ? parsedBottomSizes : variantBottomSizes;

  // Only show Top Size & Bottom Size when Admin variants/attributes actually define BOTH Top Size and Bottom Size
  const isSetProduct = Boolean(finalTopSizes.length > 0 && finalBottomSizes.length > 0);

  const rawBaseSizes = extractedSizes.length > 0
    ? extractedSizes
    : (Array.isArray(parsedAttributes.sizes)
        ? parsedAttributes.sizes
        : parseSizeList(parsedAttributes.Size || parsedAttributes.size));
  const baseSizes = rawBaseSizes.length > 0 ? sortSizes(rawBaseSizes) : [];

  const topSizes = isSetProduct ? sortSizes(finalTopSizes) : [];
  const bottomSizes = isSetProduct ? sortSizes(finalBottomSizes) : [];

  // Collect any custom variant attribute keys (e.g. "top size" on non-set items, "Neck Style", "Sleeve", etc.)
  const standardHandledKeys = new Set([
    'color', 'colour', 'size', 'sizes',
    'pocket', 'pockets', 'pocket style', 'pocket configuration',
    ...(isSetProduct ? ['top size', 'topsize', 'bottom size', 'bottomsize'] : []),
  ]);
  const customOptionsMap = new Map();
  variants.forEach((v) => {
    let vAttrs = {};
    if (typeof v.attributes === 'string') {
      try { vAttrs = JSON.parse(v.attributes); } catch {}
    } else if (v.attributes && typeof v.attributes === 'object') {
      vAttrs = v.attributes;
    }
    Object.entries(vAttrs).forEach(([rawKey, rawVal]) => {
      const cleanKey = String(rawKey || '').trim();
      const lowerKey = cleanKey.toLowerCase();
      if (!cleanKey || standardHandledKeys.has(lowerKey)) return;
      const val = rawVal == null ? '' : String(rawVal).trim();
      if (!val) return;
      if (!customOptionsMap.has(lowerKey)) {
        const label = cleanKey
          .split(/[\s_-]+/)
          .filter(Boolean)
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' ');
        customOptionsMap.set(lowerKey, { key: lowerKey, label, values: [] });
      }
      const entry = customOptionsMap.get(lowerKey);
      if (!entry.values.includes(val)) entry.values.push(val);
    });
  });
  const customOptions = Array.from(customOptionsMap.values());

  return {
    id: p.id,
    name: p.name || '',
    slug: p.slug || String(p.id),
    categoryId: p.categoryId || p.category?.id || null,
    subCategoryId: p.subCategoryId || p.subcategory?.id || null,
    category: p.category?.name || p.categoryName || '',
    categorySlug: p.category?.slug || '',
    subCategory: p.subcategory?.name || p.subCategoryName || '',
    subCategorySlug: p.subcategory?.slug || '',
    price,
    mrp,
    discountPercent: p.discountPercent ?? computedDiscount,
    discount: p.discountPercent ? `${p.discountPercent}% OFF` : computedDiscount > 0 ? `${computedDiscount}% OFF` : '',
    rating: p.rating != null ? Number(p.rating) : 0,
    reviews: p.reviewCount ?? 0,
    createdAt: p.createdAt || '',
    image: firstImg,
    images: resolvedImages,
    badge: p.isBestSeller ? 'BESTSELLER' : p.isNewArrival ? 'NEW' : p.isFeatured ? 'FEATURED' : '',
    isActive: p.isActive !== false && p.isActive !== 'false' && p.isActive !== 0,
    isBestSeller: Boolean(p.isBestSeller === true || p.isBestSeller === 'true' || p.isBestSeller === 1),
    isNewArrival: Boolean(p.isNewArrival === true || p.isNewArrival === 'true' || p.isNewArrival === 1),
    isFeatured: Boolean(p.isFeatured === true || p.isFeatured === 'true' || p.isFeatured === 1),
    shortDescription: p.shortDescription || '',
    description: p.description || p.shortDescription || '',
    productSections:
      parsedAttributes.productSections && typeof parsedAttributes.productSections === 'object'
        ? parsedAttributes.productSections
        : null,
    fabricDetails: p.fabricDetails || '',
    specifications: Array.isArray(parsedAttributes.specifications)
      ? parsedAttributes.specifications
      : (Array.isArray(specs) ? specs : []),
    completeLook: Array.isArray(parsedAttributes.completeLook)
      ? parsedAttributes.completeLook
      : [],
    stock: p.stock ?? 0,
    sku: p.sku || '',
    gstRate: p.gstRate || '0%',
    hasTopBottomSizes: isSetProduct,
    topSizes,
    bottomSizes,
    sizes: baseSizes,
    customOptions,
    colors: extractedColors,
    pockets: extractedPockets,
    // Filter-only label; `pockets` above stays the selectable option list on the product page
    pocketTags: derivePockets(
      explicitPocketTags.length ? explicitPocketTags : extractedPockets,
      p.name
    ),
    genders: deriveGenders(facetAttrs, p),
    fabric: deriveFabric(facetAttrs, p),
    styles: deriveStyles(facetAttrs, p.name),
    collections: toCleanList(readAttr(facetAttrs, ['collection', 'collections'])),
    inStock:
      variants.length > 0
        ? variants.some((v) => Number(v.stock) > 0)
        : Number(p.stock) > 0,
    variants: variants.map((v) => {
      let vAttrs = v.attributes;
      if (typeof vAttrs === 'string') {
        try { vAttrs = JSON.parse(vAttrs); } catch { vAttrs = {}; }
      }
      if (!vAttrs || typeof vAttrs !== 'object') vAttrs = {};

      let vImgs = v.images;
      if (typeof vImgs === 'string') {
        try { vImgs = JSON.parse(vImgs); } catch { vImgs = []; }
      }
      const mainVImg = getImageUrl(v.image);
      const galleryVImgs = Array.isArray(vImgs)
        ? vImgs.map((img) => getImageUrl(img)).filter(Boolean)
        : [];
      const variantImages = [...new Set([mainVImg, ...galleryVImgs].filter(Boolean))];

      let vEmb = v.customEmbroidery;
      if (typeof vEmb === 'string') {
        try { vEmb = JSON.parse(vEmb); } catch { vEmb = null; }
      }
      const customEmbroidery = vEmb && typeof vEmb === 'object' ? {
        enabled: Boolean(vEmb.enabled),
        top: {
          enabled: Boolean(vEmb.top?.enabled),
          image: vEmb.top?.image ? getImageUrl(vEmb.top.image) : '',
        },
        bottom: {
          enabled: Boolean(vEmb.bottom?.enabled),
          image: vEmb.bottom?.image ? getImageUrl(vEmb.bottom.image) : '',
        },
      } : null;

      return {
        ...v,
        attributes: vAttrs,
        price: Number(v.price ?? price),
        stock: v.stock ?? 0,
        image: mainVImg || galleryVImgs[0] || firstImg,
        images: galleryVImgs,
        variantImages,
        customEmbroidery,
      };
    }),
    raw: p,
  };
};

export const fetchProducts = async (options = false) => {
  const opts = typeof options === 'boolean' ? { forceRefresh: options } : options || {};
  const {
    forceRefresh = false,
    category,
    subCategoryId,
    page,
    limit = 100,
    search,
    featured,
    newArrival,
    bestSeller,
    sort,
    order,
    includeMeta = false,
  } = opts;

  const query = new URLSearchParams();
  if (limit) query.set('limit', String(limit));
  if (page) query.set('page', String(page));
  if (category) query.set('category', String(category));
  if (subCategoryId) query.set('subCategoryId', String(subCategoryId));
  if (search) query.set('search', String(search));
  if (featured !== undefined) query.set('featured', String(featured));
  if (newArrival !== undefined) query.set('newArrival', String(newArrival));
  if (bestSeller !== undefined) query.set('bestSeller', String(bestSeller));
  if (sort) query.set('sort', String(sort));
  if (order) query.set('order', String(order));

  const cacheKey = query.toString() || 'default';
  const unwrap = (res) => (includeMeta ? res : res.products);

  if (!forceRefresh) {
    const cached = productsCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return unwrap(cached.data);
    if (productsPromiseCache.has(cacheKey)) return productsPromiseCache.get(cacheKey).then(unwrap);
  }

  const req = apiRequest(`/products?${query.toString()}`)
    .then((data) => {
      const list = Array.isArray(data?.products)
        ? data.products
        : Array.isArray(data?.data)
        ? data.data
        : Array.isArray(data)
        ? data
        : [];
      const mapped = list
        .filter((p) => p && p.isActive !== false)
        .map(normalizeProduct)
        .filter(Boolean);
      const payload = {
        products: mapped,
        total: Number(data?.total ?? mapped.length),
        page: Number(data?.page ?? page ?? 1),
        totalPages: Number(data?.totalPages ?? 1),
      };
      productsCache.set(cacheKey, { data: payload, expiresAt: Date.now() + CACHE_TTL_MS });
      return payload;
    })
    .finally(() => {
      productsPromiseCache.delete(cacheKey);
    });

  productsPromiseCache.set(cacheKey, req);
  return req.then(unwrap);
};

export const fetchAvailableCoupons = async () => {
  const res = await apiRequest('/coupons');
  return Array.isArray(res?.coupons) ? res.coupons : [];
};

export const validateCouponApi = async (code, orderTotal) => {
  const total = Number(orderTotal) || 0;
  return apiRequest('/coupons/validate', {
    method: 'POST',
    body: JSON.stringify({
      code: String(code || '').trim().toUpperCase(),
      subtotal: total,
      orderTotal: total,
    }),
  });
};

export const fetchColorCollections = async (forceRefresh = false) => {
  if (!forceRefresh && colorsCache) return colorsCache;
  if (!forceRefresh && colorsPromise) return colorsPromise;

  colorsPromise = apiRequest('/colors')
    .then((data) => {
      const list = Array.isArray(data?.colors) ? data.colors : Array.isArray(data) ? data : [];
      const mapped = list
        .filter((c) => c && c.isActive !== false)
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
        .map((c) => {
          const colorFilterUrl = c.name
            ? `/products?color=${encodeURIComponent(c.name)}`
            : '/products';
          const link = c.link && c.link.startsWith('/') ? c.link : colorFilterUrl;
          return {
            id: c.id,
            name: c.name || '',
            hex: c.hex || '#1A175A',
            image: getImageUrl(c.image),
            link,
            badge: c.badge || '',
            description: c.description || '',
          };
        });
      colorsCache = mapped;
      setTimeout(() => {
        colorsCache = null;
      }, CACHE_TTL_MS);
      return mapped;
    })
    .finally(() => {
      colorsPromise = null;
    });

  return colorsPromise;
};

export const fetchProductReviewsApi = async (productId) => {
  return apiRequest(`/reviews/product/${encodeURIComponent(productId)}`);
};

export const fetchSetting = async (key, forceRefresh = false) => {
  if (!forceRefresh) {
    const cached = settingsCache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.data;
    if (settingsPromiseCache.has(key)) return settingsPromiseCache.get(key);
  }

  const req = apiRequest(`/site-settings/${encodeURIComponent(key)}`)
    .then((data) => {
      const val = data?.data || data?.setting?.value || null;
      settingsCache.set(key, { data: val, expiresAt: Date.now() + CACHE_TTL_MS });
      return val;
    })
    .finally(() => {
      settingsPromiseCache.delete(key);
    });

  settingsPromiseCache.set(key, req);
  return req;
};

export const fetchProductBySlug = async (slug) => {
  try {
    const data = await apiRequest(`/products/${encodeURIComponent(slug)}`);
    const raw = data?.product || data?.data;
    if (!raw) return null;
    return normalizeProduct(raw);
  } catch (err) {
    if (err.status === 404) return null;
    throw err;
  }
};

export const submitContactEnquiry = async (enquiryData) => {
  return apiRequest('/contact-enquiries', {
    method: 'POST',
    body: JSON.stringify(enquiryData),
  });
};

export const submitBulkEnquiry = async (bulkData) => {
  const messageBody = [
    `[BULK INSTITUTIONAL ENQUIRY]`,
    `Organization: ${bulkData.hospitalName || 'N/A'}`,
    `Estimated Units: ${bulkData.estimatedQty || 'N/A'}`,
    `Apparel Category: ${bulkData.garmentType || 'N/A'}`,
    `Embroidery Required: ${bulkData.embroideryRequired ? 'Yes' : 'No'}`,
    `Notes: ${bulkData.notes || 'None'}`,
  ].join('\n');

  return submitContactEnquiry({
    name: bulkData.contactName || bulkData.hospitalName,
    email: bulkData.email,
    phone: bulkData.phone,
    subject: `Bulk Order Inquiry: ${bulkData.hospitalName} (${bulkData.estimatedQty || 'Bulk'})`,
    message: messageBody,
    institutionName: bulkData.hospitalName,
    enquiryType: 'BULK',
  });
};

export const uploadEmbroideryLogoApi = async (file) => {
  const formData = new FormData();
  formData.append('logo', file);
  return apiRequest('/orders/upload-embroidery-logo', {
    method: 'POST',
    body: formData,
  });
};

export const syncServerCart = async (items = []) => {
  const mappedItems = (Array.isArray(items) ? items : [])
    .filter((i) => i && (i.productId || i.id))
    .map((i) => ({
      productId: Number(i.productId || i.id),
      variantId: i.variantId ? Number(i.variantId) : null,
      quantity: Math.max(1, Number(i.quantity) || 1),
      price: i.price,
      selectedVariant: i.selectedVariant || {
        ...(i.size ? { Size: i.size } : {}),
        ...(i.color ? { Color: i.color } : {}),
        ...(i.pocket ? { Pocket: i.pocket } : {}),
      },
      embroidery: i.embroidery || null,
    }))
    .filter((i) => Number.isFinite(i.productId) && i.productId > 0);

  return apiRequest('/cart/sync', {
    method: 'POST',
    body: JSON.stringify({ items: mappedItems }),
  });
};

export const createCheckoutOrder = async (orderPayload) => {
  const items = Array.isArray(orderPayload?.items) ? orderPayload.items : [];
  if (!orderPayload?.isBuyNow && items.length > 0) {
    await syncServerCart(items);
  }

  return apiRequest('/orders', {
    method: 'POST',
    body: JSON.stringify(orderPayload),
  });
};

export const initiatePaymentApi = async (orderId) => {
  return apiRequest('/payments/initiate', {
    method: 'POST',
    body: JSON.stringify({ orderId }),
  });
};

export const verifyPaymentApi = async (payload) => {
  return apiRequest('/payments/verify', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
};

export const fetchCustomerOrders = async () => {
  const data = await apiRequest('/orders/my');
  return Array.isArray(data?.orders) ? data.orders : [];
};

export const trackOrderByIdentifier = async (identifier) => {
  const data = await apiRequest(`/orders/track/${encodeURIComponent(identifier)}`);
  return data?.order || null;
};

export const fetchCustomerOrderById = async (orderId) => {
  try {
    const data = await apiRequest(`/orders/my/${encodeURIComponent(orderId)}`);
    return data?.order || null;
  } catch (err) {
    if (err.status === 401 || err.status === 404) {
      return trackOrderByIdentifier(orderId);
    }
    throw err;
  }
};

export const requestOrderCancellation = async (orderId, reason) => {
  return apiRequest(`/orders/my/${encodeURIComponent(orderId)}/cancel`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
};

export const sendLoginOtpApi = async (email) => {
  return apiRequest('/auth/send-login-otp', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
};

export const verifyLoginOtpApi = async (email, otp) => {
  return apiRequest('/auth/verify-login-otp', {
    method: 'POST',
    body: JSON.stringify({ email, otp }),
  });
};

export const INDIAN_STATES = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
];

export const fetchShiprocketPostcodeDetails = async (pincode) => {
  const clean = String(pincode || '').replace(/\D/g, '');
  if (!/^[1-9]\d{5}$/.test(clean)) {
    return { success: false, message: 'Enter a valid 6-digit pincode.' };
  }
  try {
    const res = await fetch(`${API_BASE_URL}/shipping/public/postcode?pincode=${encodeURIComponent(clean)}`);
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      return {
        success: false,
        message: data?.message || 'Unable to fetch address details from Shiprocket.',
      };
    }
    return data;
  } catch {
    return {
      success: false,
      message: 'Unable to reach Shiprocket address lookup.',
    };
  }
};

export const checkPincodeServiceability = async (pincode, { cod = false, weight } = {}) => {

  const clean = String(pincode || '').replace(/\D/g, '');
  if (!/^\d{6}$/.test(clean)) {
    return { success: false, serviceable: false, message: 'Please enter a valid 6-digit pincode.' };
  }
  try {
    const params = new URLSearchParams({ pincode: clean });
    if (cod) params.set('cod', '1');
    if (weight) params.set('weight', String(weight));
    const res = await fetch(`${API_BASE_URL}/shipping/public/serviceability?${params.toString()}`);
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        success: false,
        serviceable: false,
        code: data?.code,
        message: data?.message || 'Unable to check delivery for this pincode.',
      };
    }
    return data;
  } catch {
    return {
      success: false,
      serviceable: false,
      message: 'Unable to reach the delivery serviceability server.',
    };
  }
};
