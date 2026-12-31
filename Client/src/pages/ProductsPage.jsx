import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Link, useParams, useSearchParams, useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import ProductCard from '../components/ProductCard';
import { ScrollReveal } from '../components/MotionPrimitives';
import { ProductCardSkeleton } from '../components/SkeletonLoaders';
import CategoryRail from '../components/shop/CategoryRail';
import FilterDrawer from '../components/shop/FilterDrawer';
import { FilterGroup, CheckList, SizeChips, PriceFilter } from '../components/shop/FilterControls';
import { normalizeSlug, inr, PRICE_STEP } from '../components/shop/shopShared';
import {
  fetchCategoriesTree,
  fetchProducts,
  getCategoryPageLink,
  normalizeColorOption,
} from '../services/api';
import { useEmbroiderySettings } from '../services/embroideryApi';
import {
  SlidersHorizontal,
  X,
  ChevronDown,
  ChevronRight,
  PackageOpen,
  RefreshCw,
} from 'lucide-react';

const PAGE_SIZE = 24;

const SORT_OPTIONS = [
  { id: 'popular', label: 'Most Popular' },
  { id: 'newest', label: 'New Release' },
  { id: 'price-asc', label: 'Price: Low to High' },
  { id: 'price-desc', label: 'Price: High to Low' },
  { id: 'rating', label: 'Highest Rated' },
];
const SORT_IDS = SORT_OPTIONS.map((o) => o.id);

const SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', '3XL', '4XL', '5XL'];
const HIGHLIGHTS = ['Bestseller', 'New Arrival', 'On Sale', 'In Stock', 'Embroidery Available'];

const highlightsOf = (p, embroideryGloballyEnabled = true) => {
  const out = [];
  if (p.isBestSeller) out.push('Bestseller');
  if (p.isNewArrival) out.push('New Arrival');
  if (Number(p.discountPercent) > 0) out.push('On Sale');
  if (p.inStock) out.push('In Stock');
  if (embroideryGloballyEnabled) {
    const emb = p.raw?.isEmbroideryAvailable ?? p.isEmbroideryAvailable;
    const productAllowed = emb === true || emb === 1 || emb === 'true';
    if (productAllowed) {
      const variants = Array.isArray(p.variants) ? p.variants : [];
      const hasVariantEmbroidery = variants.length > 0
        ? variants.some((v) => {
            const cfg = v?.customEmbroidery;
            return Boolean(cfg?.enabled && (cfg?.top?.enabled || cfg?.bottom?.enabled));
          })
        : true;
      if (hasVariantEmbroidery) out.push('Embroidery Available');
    }
  }
  return out;
};

/*
 * Every filter group on the page. `key` doubles as the URL parameter, so a filtered
 * view can be bookmarked or shared: /products?gender=Women&color=Navy+Blue&size=M
 * Options inside one group are OR-ed, groups are AND-ed.
 */
const FACETS = [
  { key: 'gender', label: 'Gender', order: ['Women', 'Men', 'Unisex'], get: (p) => p.genders },
  { key: 'category', label: 'Category', get: (p) => [p.category] },
  { key: 'type', label: 'Product Type', get: (p) => [p.subCategory] },
  { key: 'fabric', label: 'Fabric Technology', get: (p) => [p.fabric] },
  { key: 'style', label: 'Style', get: (p) => p.styles },
  { key: 'color', label: 'Colour', get: (p) => (p.colors || []).map((c) => normalizeColorOption(c)?.name) },
  { key: 'size', label: 'Size', order: SIZE_ORDER, get: (p) => [...(p.sizes || []), ...(p.topSizes || []), ...(p.bottomSizes || [])] },
  { key: 'pockets', label: 'Pockets', numeric: true, get: (p) => p.pocketTags },
  { key: 'collection', label: 'Collection', get: (p) => p.collections },
  { key: 'highlight', label: 'Offers & Availability', order: HIGHLIGHTS, get: (p) => highlightsOf(p) },
];

const lower = (v) => String(v ?? '').toLowerCase();

// React Router hands updater functions the search params of the last render. Two quick
// clicks before a re-render would then lose the first change, so every update starts
// from the address bar, which is always current.
const liveSearch = () => (typeof window !== 'undefined' ? window.location.search : '');

const uniqueStrings = (list) => {
  const seen = new Set();
  const out = [];
  (Array.isArray(list) ? list : []).forEach((entry) => {
    const text = String(entry ?? '').trim();
    if (!text || seen.has(text.toLowerCase())) return;
    seen.add(text.toLowerCase());
    out.push(text);
  });
  return out;
};

const titleFromSlug = (slug = '') =>
  String(slug)
    .split('-')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');

/* All / Women / Men / Unisex quick switch. Mirrors the Gender filter group. */
const GenderTabs = ({ options, selected, onPick, className = '' }) => {
  const single = selected.length === 1 ? lower(selected[0]) : '';
  const tab = (active) =>
    `min-h-9 px-3.5 sm:px-4 rounded-lg text-sm font-semibold cursor-pointer transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A] ${
      active ? 'bg-[#1A175A] text-white' : 'text-slate-600 hover:text-[#1A175A]'
    }`;

  const genderChoices = ['Women', 'Men', 'Unisex'].map((name) => {
    const found = options.find((o) => lower(o.value) === lower(name));
    return found || { value: name, count: 0 };
  });

  return (
    <div
      role="group"
      aria-label="Shop by gender"
      className={`h-11 shrink-0 items-center gap-0.5 rounded-xl border border-slate-300 bg-white px-1 ${className}`}
    >
      <button type="button" aria-pressed={selected.length === 0} onClick={() => onPick('')} className={tab(selected.length === 0)}>
        All
      </button>
      {genderChoices.map((opt) => (
        <button
          key={opt.value}
          type="button"
          aria-pressed={single === lower(opt.value)}
          onClick={() => onPick(opt.value)}
          className={tab(single === lower(opt.value))}
        >
          {opt.value}
        </button>
      ))}
    </div>
  );
};

const ProductsPage = () => {
  const { categorySlug, subCategorySlug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [allProducts, setAllProducts] = useState([]);
  const [categoriesTree, setCategoriesTree] = useState([]);
  const { settings: embroiderySettings } = useEmbroiderySettings();
  const embroideryGloballyEnabled = embroiderySettings?.enabled !== false;
  const [loading, setLoading] = useState(true);
  const [loadingMoreCatalog, setLoadingMoreCatalog] = useState(false);
  const [error, setError] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterTriggerRef = useRef(null);
  const closeFilters = useCallback(() => setFiltersOpen(false), []);
  const [priceDraft, setPriceDraft] = useState(null);
  const [pageState, setPageState] = useState({ key: '', pages: 1 });
  const loadSeqRef = useRef(0);
  const loadMoreRef = useRef(null);

  const hasCategoryRoute = Boolean(categorySlug && categorySlug !== 'all');
  const paramsKey = searchParams.toString();

  const searchQ = searchParams.get('q') || '';
  const rawSort = searchParams.get('sort') || '';
  const selectedSort = SORT_IDS.includes(rawSort) ? rawSort : 'popular';
  const rawMinPriceParam = searchParams.get('minPrice');
  const rawMaxPriceParam = searchParams.get('maxPrice');

  const loadData = useCallback(async (forceRefresh = false) => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setError('');
    try {
      const tree = await fetchCategoriesTree(forceRefresh).catch(() => []);
      if (loadSeqRef.current !== seq) return;
      const safeTree = Array.isArray(tree) ? tree : [];
      const normCatSlug = normalizeSlug(categorySlug);
      let targetCategory = categorySlug && categorySlug !== 'all'
        ? safeTree.find((category) => normalizeSlug(category.slug) === normCatSlug || normalizeSlug(category.name) === normCatSlug)
        : null;

      if (!targetCategory && categorySlug && categorySlug !== 'all') {
        targetCategory = safeTree.find((category) => {
          const cSlug = normalizeSlug(category.slug);
          const cName = normalizeSlug(category.name);
          return normCatSlug.includes(cSlug) || cSlug.includes(normCatSlug) ||
                 normCatSlug.includes(cName) || cName.includes(normCatSlug);
        }) || null;
      }

      const targetSubcategory = subCategorySlug
        ? (targetCategory?.subcategories || safeTree.flatMap((category) => category.subcategories || []))
            .find((subcategory) => normalizeSlug(subcategory.slug) === normalizeSlug(subCategorySlug) || normalizeSlug(subcategory.name) === normalizeSlug(subCategorySlug))
        : null;
      const routeCategory = categorySlug && categorySlug !== 'all' ? categorySlug : undefined;
      const scopedCategory = targetCategory?.id ?? (targetSubcategory ? undefined : routeCategory);
      const scopeParams =
        targetSubcategory?.id != null
          ? { subCategoryId: targetSubcategory.id }
          : scopedCategory != null
          ? { category: scopedCategory }
          : {};

      // Fast initial paint: fetch only the first 24 products
      const firstPage = await fetchProducts({
        page: 1,
        limit: PAGE_SIZE,
        ...scopeParams,
        forceRefresh,
        includeMeta: true,
      });
      if (loadSeqRef.current !== seq) return;

      const firstList = Array.isArray(firstPage?.products) ? firstPage.products : [];
      const totalAvailable = Number(firstPage?.total ?? firstList.length);

      setAllProducts(firstList);
      setCategoriesTree(safeTree);
      setLoading(false);

      // Background progressive load for remaining products so all facet filters stay accurate
      if (totalAvailable > firstList.length) {
        setLoadingMoreCatalog(true);
        try {
          const mergeUnique = (prev, additions) => {
            const seen = new Set(prev.map((p) => p.id));
            const next = [...prev];
            for (const item of additions) {
              if (item && !seen.has(item.id)) {
                seen.add(item.id);
                next.push(item);
              }
            }
            return next;
          };

          const smallTotalPages = Math.min(4, Math.ceil(totalAvailable / PAGE_SIZE));
          if (smallTotalPages >= 2) {
            const smallReqs = [];
            for (let p = 2; p <= smallTotalPages; p++) {
              smallReqs.push(
                fetchProducts({ page: p, limit: PAGE_SIZE, ...scopeParams, forceRefresh })
                  .catch(() => [])
              );
            }
            const smallChunks = await Promise.all(smallReqs);
            if (loadSeqRef.current !== seq) return;
            setAllProducts((prev) => mergeUnique(prev, smallChunks.flat()));
          }

          // For catalogs larger than 96 products, fetch remaining pages in 96-item chunks
          const largeChunkSize = PAGE_SIZE * 4;
          if (totalAvailable > largeChunkSize) {
            const largeTotalPages = Math.ceil(totalAvailable / largeChunkSize);
            for (let p = 2; p <= largeTotalPages; p += 3) {
              if (loadSeqRef.current !== seq) return;
              const batch = [];
              for (let b = p; b < p + 3 && b <= largeTotalPages; b++) {
                batch.push(
                  fetchProducts({ page: b, limit: largeChunkSize, ...scopeParams, forceRefresh })
                    .catch(() => [])
                );
              }
              const chunks = await Promise.all(batch);
              if (loadSeqRef.current !== seq) return;
              setAllProducts((prev) => mergeUnique(prev, chunks.flat()));
            }
          }
        } finally {
          if (loadSeqRef.current === seq) setLoadingMoreCatalog(false);
        }
      } else {
        setLoadingMoreCatalog(false);
      }
    } catch (err) {
      if (loadSeqRef.current !== seq) return;
      setError(err?.message || 'Unable to load product catalog right now.');
      setAllProducts([]);
      setLoading(false);
    }
  }, [categorySlug, subCategorySlug]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeCategoryObj = useMemo(() => {
    if (!hasCategoryRoute) return null;
    const target = normalizeSlug(categorySlug);
    const exact = categoriesTree.find(
      (c) => normalizeSlug(c.slug) === target || normalizeSlug(c.name) === target
    );
    if (exact) return exact;
    return (
      categoriesTree.find((c) => {
        const cSlug = normalizeSlug(c.slug);
        const cName = normalizeSlug(c.name);
        return target.includes(cSlug) || cSlug.includes(target) ||
               target.includes(cName) || cName.includes(target);
      }) || null
    );
  }, [categoriesTree, categorySlug, hasCategoryRoute]);

  const activeSubcategoryObj = useMemo(() => {
    if (!subCategorySlug) return null;
    const target = normalizeSlug(subCategorySlug);
    const pool = activeCategoryObj
      ? activeCategoryObj.subcategories || []
      : categoriesTree.flatMap((c) => c.subcategories || []);
    return (
      pool.find(
        (s) => normalizeSlug(s.slug) === target || normalizeSlug(s.name) === target
      ) || null
    );
  }, [activeCategoryObj, categoriesTree, subCategorySlug]);

  // Products that belong to the category / subcategory in the URL path
  const scopedProducts = useMemo(() => {
    return allProducts.filter((p) => {
      if (hasCategoryRoute) {
        const targetCat = normalizeSlug(categorySlug);
        const prodCatSlug = normalizeSlug(p.categorySlug || p.category);
        const matchesCatId =
          activeCategoryObj?.id != null &&
          Number(p.categoryId) === Number(activeCategoryObj.id);
        const matchesSlug =
          prodCatSlug === targetCat ||
          (activeCategoryObj &&
            (prodCatSlug === normalizeSlug(activeCategoryObj.slug) ||
              normalizeSlug(p.category) === normalizeSlug(activeCategoryObj.name)));
        if (!matchesCatId && !matchesSlug) return false;
      }

      if (subCategorySlug) {
        const targetSub = normalizeSlug(subCategorySlug);
        const prodSubSlug = normalizeSlug(p.subCategorySlug || p.subCategory);
        const matchesSubId =
          activeSubcategoryObj?.id != null &&
          Number(p.subCategoryId) === Number(activeSubcategoryObj.id);
        const matchesSubSlug =
          prodSubSlug === targetSub ||
          (activeSubcategoryObj &&
            (prodSubSlug === normalizeSlug(activeSubcategoryObj.slug) ||
              normalizeSlug(p.subCategory) === normalizeSlug(activeSubcategoryObj.name)));
        if (!matchesSubId && !matchesSubSlug) return false;
      }

      return true;
    });
  }, [allProducts, categorySlug, subCategorySlug, hasCategoryRoute, activeCategoryObj, activeSubcategoryObj]);

  // Live product counts for the category rail
  const catalogCounts = useMemo(() => {
    const catMatch = (p, c) =>
      (c.id != null && Number(p.categoryId) === Number(c.id)) ||
      normalizeSlug(p.categorySlug || p.category) === normalizeSlug(c.slug) ||
      normalizeSlug(p.category) === normalizeSlug(c.name);
    const subMatch = (p, s) =>
      (s.id != null && Number(p.subCategoryId) === Number(s.id)) ||
      normalizeSlug(p.subCategorySlug || p.subCategory) === normalizeSlug(s.slug) ||
      normalizeSlug(p.subCategory) === normalizeSlug(s.name);

    const cat = {};
    const sub = {};
    categoriesTree.forEach((c) => {
      cat[c.slug] = allProducts.filter((p) => catMatch(p, c)).length;
      (c.subcategories || []).forEach((s) => {
        sub[`${c.slug}/${s.slug}`] = allProducts.filter((p) => catMatch(p, c) && subMatch(p, s)).length;
      });
    });
    return { all: allProducts.length, cat, sub };
  }, [allProducts, categoriesTree]);

  // Category is already fixed by the URL path on a category page, so that group is
  // replaced by "Product Type" (its subcategories) there.
  const enabledFacets = useMemo(
    () =>
      FACETS.filter((f) => {
        if (f.key === 'category') return !hasCategoryRoute && !subCategorySlug;
        if (f.key === 'type') return hasCategoryRoute && !subCategorySlug;
        return true;
      }),
    [hasCategoryRoute, subCategorySlug]
  );

  const selected = useMemo(() => {
    const params = new URLSearchParams(paramsKey);
    const out = {};
    FACETS.forEach((f) => {
      out[f.key] = uniqueStrings(params.getAll(f.key));
    });
    return out;
  }, [paramsKey]);

  // Pre-compute each product's value for every filter group once
  const indexed = useMemo(
    () =>
      scopedProducts.map((p) => {
        const vals = {};
        FACETS.forEach((f) => {
          vals[f.key] = uniqueStrings(
            f.key === 'highlight' ? highlightsOf(p, embroideryGloballyEnabled) : f.get(p)
          );
        });
        return {
          p,
          vals,
          colors: (p.colors || [])
            .map(normalizeColorOption)
            .filter(Boolean)
            .map((c) => ({ name: lower(c.name), hex: lower(c.hex) })),
          hay: lower(
            [p.name, p.category, p.subCategory, p.sku, p.shortDescription, p.description, p.fabric, ...(p.styles || [])]
              .filter(Boolean)
              .join(' ')
          ),
          price: Number(p.price || 0),
        };
      }),
    [scopedProducts, embroideryGloballyEnabled]
  );

  const knownColors = useMemo(() => {
    const names = new Set();
    indexed.forEach((item) => item.colors.forEach((c) => names.add(c.name)));
    return names;
  }, [indexed]);

  // Price boundaries of what is on this page, rounded to ₹50 steps
  const priceBounds = useMemo(() => {
    const source = scopedProducts.length > 0 ? scopedProducts : allProducts;
    const prices = source
      .map((p) => Number(p?.price))
      .filter((n) => Number.isFinite(n) && n >= 0);
    if (prices.length === 0) {
      return { min: 0, max: 5000 };
    }
    const rawMin = Math.min(...prices);
    const rawMax = Math.max(...prices);
    const min = Math.max(0, Math.floor(rawMin / PRICE_STEP) * PRICE_STEP);
    const max = Math.max(min + 200, Math.ceil(rawMax / PRICE_STEP) * PRICE_STEP);
    return { min, max };
  }, [scopedProducts, allProducts]);

  const parsedMinPrice =
    rawMinPriceParam !== null && rawMinPriceParam !== '' && Number.isFinite(Number(rawMinPriceParam))
      ? Math.max(priceBounds.min, Math.min(Number(rawMinPriceParam), priceBounds.max - PRICE_STEP))
      : priceBounds.min;
  const parsedMaxPrice =
    rawMaxPriceParam !== null && rawMaxPriceParam !== '' && Number.isFinite(Number(rawMaxPriceParam))
      ? Math.min(priceBounds.max, Math.max(Number(rawMaxPriceParam), priceBounds.min + PRICE_STEP))
      : priceBounds.max;

  const urlMinPrice = Math.min(parsedMinPrice, parsedMaxPrice - PRICE_STEP);
  const urlMaxPrice = Math.max(parsedMaxPrice, urlMinPrice + PRICE_STEP);

  const sliderMinPrice = priceDraft ? priceDraft[0] : urlMinPrice;
  const sliderMaxPrice = priceDraft ? priceDraft[1] : urlMaxPrice;
  const hasPriceFilter = sliderMinPrice > priceBounds.min || sliderMaxPrice < priceBounds.max;

  // One place that decides whether a product survives the active filters.
  // `skipKey` leaves one group out, which is how option counts are worked out.
  const passes = useCallback(
    (item, skipKey = '') => {
      const q = lower(searchQ.trim());
      if (q && !item.hay.includes(q)) return false;

      if (skipKey !== 'price' && hasPriceFilter) {
        if (item.price < sliderMinPrice || item.price > sliderMaxPrice) return false;
      }

      for (const facet of enabledFacets) {
        if (facet.key === skipKey) continue;
        const wanted = selected[facet.key];
        if (!wanted.length) continue;

        if (facet.key === 'color') {
          // A colour ticked in the filter matches by exact name. Links from the home
          // page may instead pass a partial name or a hex code, so those match loosely.
          const hit = wanted.some((raw) => {
            const w = lower(raw);
            if (knownColors.has(w)) return item.colors.some((c) => c.name === w);
            return item.colors.some((c) => c.name.includes(w) || c.hex === w);
          });
          if (!hit) return false;
        } else {
          const have = item.vals[facet.key].map(lower);
          if (!wanted.some((raw) => have.includes(lower(raw)))) return false;
        }
      }

      // Variant-level cross-filtering: when any variant-specific filter is active,
      // ensure at least one variant satisfies all active variant criteria together.
      const activeHighlights = skipKey === 'highlight' ? [] : selected.highlight || [];
      const wantsInStock = activeHighlights.some((h) => lower(h) === 'in stock');
      const wantsEmbroidery = activeHighlights.some((h) => lower(h) === 'embroidery available');
      const activeColors = skipKey === 'color' ? [] : selected.color || [];
      const activeSizes = skipKey === 'size' ? [] : selected.size || [];
      const hasVariantCriteria = wantsInStock || wantsEmbroidery || activeColors.length > 0 || activeSizes.length > 0;
      if (hasVariantCriteria && Array.isArray(item.p.variants) && item.p.variants.length > 0) {
        const hasMatchingVariant = item.p.variants.some((v) => {
          if (wantsInStock && Number(v?.stock) <= 0) return false;
          if (wantsEmbroidery) {
            const cfg = v?.customEmbroidery;
            if (!cfg?.enabled || (!cfg?.top?.enabled && !cfg?.bottom?.enabled)) return false;
          }
          const attrs = v?.attributes && typeof v.attributes === 'object' ? v.attributes : {};
          if (activeColors.length > 0) {
            const rawColor = attrs.Color || attrs.color || attrs.Colour || attrs.colour || v?.color;
            const normColor = normalizeColorOption(rawColor);
            if (!normColor) return false;
            const vName = lower(normColor.name);
            const vHex = lower(normColor.hex);
            const colorHit = activeColors.some((raw) => {
              const w = lower(raw);
              if (knownColors.has(w)) return vName === w;
              return vName.includes(w) || vHex === w;
            });
            if (!colorHit) return false;
          }
          if (activeSizes.length > 0) {
            const vSizes = [
              attrs.Size,
              attrs.size,
              attrs['Top Size'],
              attrs['Bottom Size'],
              v?.size,
            ]
              .filter(Boolean)
              .map(lower);
            if (!activeSizes.some((s) => vSizes.includes(lower(s)))) {
              return false;
            }
          }
          return true;
        });
        if (!hasMatchingVariant) return false;
      }

      return true;
    },
    [searchQ, hasPriceFilter, sliderMinPrice, sliderMaxPrice, enabledFacets, selected, knownColors]
  );

  // Options for each filter group with a live count of matching products
  const facetOptions = useMemo(() => {
    const swatches = new Map();
    indexed.forEach((item) => item.colors.forEach((c) => swatches.has(c.name) || swatches.set(c.name, c.hex)));

    const treeOrder = {
      category: categoriesTree.map((c) => c.name),
      type: (activeCategoryObj?.subcategories || []).map((s) => s.name),
    };

    const out = {};
    enabledFacets.forEach((facet) => {
      const totals = new Map();
      const counts = new Map();
      indexed.forEach((item) => {
        const survives = passes(item, facet.key);
        item.vals[facet.key].forEach((value) => {
          const k = lower(value);
          if (!totals.has(k)) totals.set(k, { value, total: 0 });
          totals.get(k).total += 1;
          if (survives) counts.set(k, (counts.get(k) || 0) + 1);
        });
      });

      const order = (facet.order || treeOrder[facet.key] || []).map(lower);
      const rank = (v) => {
        const i = order.indexOf(lower(v));
        return i === -1 ? order.length : i;
      };

      out[facet.key] = Array.from(totals.entries())
        .map(([k, entry]) => ({
          value: entry.value,
          total: entry.total,
          count: counts.get(k) || 0,
          swatch: facet.key === 'color' ? swatches.get(k) : undefined,
        }))
        .sort((a, b) => {
          if (order.length) return rank(a.value) - rank(b.value) || a.value.localeCompare(b.value);
          if (facet.numeric) {
            const na = parseInt(a.value, 10);
            const nb = parseInt(b.value, 10);
            const fa = Number.isFinite(na) ? na : Infinity;
            const fb = Number.isFinite(nb) ? nb : Infinity;
            if (fa !== fb) return fa - fb;
          }
          return b.total - a.total || a.value.localeCompare(b.value);
        });
    });
    return out;
  }, [indexed, enabledFacets, passes, categoriesTree, activeCategoryObj]);

  // Show every filter group that has at least 1 option (or an active selection)
  const visibleFacets = enabledFacets.filter(
    (f) => (facetOptions[f.key] || []).length >= 1 || selected[f.key].length > 0
  );

  const filteredProducts = useMemo(() => {
    const list = indexed.filter((item) => passes(item)).map((item) => item.p);
    const byPrice = (a, b) => Number(a.price || 0) - Number(b.price || 0);
    const popularity = (p) => (p.isBestSeller ? 2 : 0) + (p.isFeatured ? 1 : 0);

    const sorted = [...list];
    switch (selectedSort) {
      case 'price-asc':
        sorted.sort(byPrice);
        break;
      case 'price-desc':
        sorted.sort((a, b) => byPrice(b, a));
        break;
      case 'rating':
        sorted.sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0) || Number(b.reviews || 0) - Number(a.reviews || 0));
        break;
      case 'discount':
        sorted.sort((a, b) => Number(b.discountPercent || 0) - Number(a.discountPercent || 0));
        break;
      case 'newest':
        sorted.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0) || Number(b.id || 0) - Number(a.id || 0));
        break;
      case 'name-asc':
        sorted.sort((a, b) => String(a.name).localeCompare(String(b.name)));
        break;
      case 'name-desc':
        sorted.sort((a, b) => String(b.name).localeCompare(String(a.name)));
        break;
      default:
        sorted.sort(
          (a, b) =>
            popularity(b) - popularity(a) ||
            Number(b.reviews || 0) - Number(a.reviews || 0) ||
            Number(b.rating || 0) - Number(a.rating || 0)
        );
        break;
    }
    return sorted;
  }, [indexed, passes, selectedSort]);

  // "Load more" / infinite scroll paging. Any change to the filters starts again from the first page.
  const listKey = `${categorySlug || ''}/${subCategorySlug || ''}?${paramsKey}`;
  const pagesShown = pageState.key === listKey ? pageState.pages : 1;
  const visibleProducts = filteredProducts.slice(0, pagesShown * PAGE_SIZE);
  const remaining = filteredProducts.length - visibleProducts.length;

  // Automatically reveal the next 24 products as the user scrolls near the bottom
  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || remaining <= 0 || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setPageState((prev) => {
            const currentPages = prev.key === listKey ? prev.pages : 1;
            return { key: listKey, pages: currentPages + 1 };
          });
        }
      },
      { rootMargin: '400px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [listKey, remaining, pagesShown]);

  /* ---------------------------- URL updates ---------------------------- */
  const updateParam = (key, value) => {
    setSearchParams(
      () => {
        const next = new URLSearchParams(liveSearch());
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true }
    );
  };

  const toggleFacet = (key, value) => {
    setSearchParams(
      () => {
        const next = new URLSearchParams(liveSearch());
        const current = uniqueStrings(next.getAll(key));
        const has = current.some((v) => lower(v) === lower(value));
        next.delete(key);
        (has ? current.filter((v) => lower(v) !== lower(value)) : [...current, value]).forEach((v) =>
          next.append(key, v)
        );
        return next;
      },
      { replace: true }
    );
  };

  const setFacet = (key, values) => {
    setSearchParams(
      () => {
        const next = new URLSearchParams(liveSearch());
        next.delete(key);
        values.filter(Boolean).forEach((v) => next.append(key, v));
        return next;
      },
      { replace: true }
    );
  };

  const commitPriceParams = useCallback(
    (nextMin, nextMax) => {
      setSearchParams(
        () => {
          const next = new URLSearchParams(liveSearch());
          if (nextMin > priceBounds.min) next.set('minPrice', String(nextMin));
          else next.delete('minPrice');
          if (nextMax < priceBounds.max) next.set('maxPrice', String(nextMax));
          else next.delete('maxPrice');
          return next;
        },
        { replace: true }
      );
      setPriceDraft(null);
    },
    [priceBounds.min, priceBounds.max, setSearchParams]
  );

  const handlePriceRangeChange = useCallback(
    (nextMin, nextMax) => {
      const clampedMin = Math.max(priceBounds.min, Math.min(nextMin, priceBounds.max - PRICE_STEP));
      const clampedMax = Math.min(priceBounds.max, Math.max(nextMax, clampedMin + PRICE_STEP));
      setPriceDraft([clampedMin, clampedMax]);
    },
    [priceBounds.min, priceBounds.max]
  );

  const resetPriceFilter = () => {
    setPriceDraft(null);
    setSearchParams(
      () => {
        const next = new URLSearchParams(liveSearch());
        next.delete('minPrice');
        next.delete('maxPrice');
        return next;
      },
      { replace: true }
    );
  };

  // Clears search and every filter, but keeps the chosen sort order
  const resetFacetFilters = () => {
    setPriceDraft(null);
    setSearchParams(
      () => {
        const next = new URLSearchParams();
        const sort = new URLSearchParams(liveSearch()).get('sort');
        if (sort) next.set('sort', sort);
        return next;
      },
      { replace: true }
    );
  };

  const clearAllFilters = () => {
    setPriceDraft(null);
    if (categorySlug || subCategorySlug) {
      navigate('/products');
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  /* ------------------------------ Labels ------------------------------ */
  const activeCategoryName =
    activeCategoryObj?.name || (hasCategoryRoute ? titleFromSlug(categorySlug) : 'All Medical Apparel');
  const activeSubcategoryName =
    activeSubcategoryObj?.name || (subCategorySlug ? titleFromSlug(subCategorySlug) : '');
  const pageTitle = activeSubcategoryName || activeCategoryName;
  const pageBlurb = !subCategorySlug ? activeCategoryObj?.description || '' : '';

  const chips = enabledFacets.flatMap((f) =>
    selected[f.key].map((value) => ({
      id: `${f.key}:${value}`,
      label: f.key === 'size' ? `Size ${value}` : value,
      remove: () => toggleFacet(f.key, value),
    }))
  );
  const activeDrawerCount = chips.length + (hasPriceFilter ? 1 : 0);
  const hasFacetFilters = Boolean(searchQ || activeDrawerCount > 0);

  const crumbs = [{ label: 'Products', to: hasCategoryRoute ? '/products' : null }];
  if (hasCategoryRoute) {
    crumbs.push({
      label: activeCategoryName,
      to: subCategorySlug ? getCategoryPageLink(activeCategoryObj?.slug || categorySlug) : null,
    });
  }
  if (subCategorySlug) crumbs.push({ label: activeSubcategoryName, to: null });

  // Search ideas come straight from the real catalogue structure
  const searchIdeas = useMemo(() => {
    const names = categoriesTree.flatMap((c) => [c.name, ...(c.subcategories || []).map((s) => s.name)]);
    return Array.from(new Set(names.filter(Boolean))).slice(0, 7);
  }, [categoriesTree]);

  const priceSummary = hasPriceFilter
    ? sliderMinPrice > priceBounds.min
      ? `${inr(sliderMinPrice)} – ${inr(sliderMaxPrice)}`
      : `Up to ${inr(sliderMaxPrice)}`
    : '';

  const genderOptions = facetOptions.gender || [];
  const showGenderTabs = genderOptions.length >= 2;
  const pickGender = (value) => setFacet('gender', value ? [value] : []);

  const filterPanels = (
    <div>
      {visibleFacets.map((facet, idx) => {
        const options = facetOptions[facet.key] || [];
        const picked = selected[facet.key];
        return (
          <FilterGroup
            key={facet.key}
            title={facet.label}
            badge={picked.length}
            defaultOpen={idx < 6 || picked.length > 0}
            onReset={picked.length ? () => setFacet(facet.key, []) : null}
          >
            {facet.key === 'size' ? (
              <SizeChips options={options} selected={picked} onToggle={(v) => toggleFacet('size', v)} />
            ) : (
              <CheckList
                label={facet.label}
                options={options}
                selected={picked}
                onToggle={(v) => toggleFacet(facet.key, v)}
              />
            )}
          </FilterGroup>
        );
      })}

      <PriceFilter
        minBound={priceBounds.min}
        maxBound={priceBounds.max}
        step={PRICE_STEP}
        minVal={sliderMinPrice}
        maxVal={sliderMaxPrice}
        onLive={handlePriceRangeChange}
        onCommit={commitPriceParams}
        onReset={resetPriceFilter}
      />
    </div>
  );

  const chipBase =
    'inline-flex min-h-9 items-center gap-1.5 pl-3.5 pr-2.5 rounded-full border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:border-[#1A175A] cursor-pointer transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A]';

  // Same horizontal rhythm as the navbar so everything lines up cleanly across full HD width
  const wrap = 'w-full max-w-[1640px] mx-auto px-3 sm:px-6 xl:px-8';
  const gridCols = 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5';
  const gridGap = 'gap-x-2.5 sm:gap-x-5 gap-y-3.5 sm:gap-y-7';
  const total = filteredProducts.length;

  return (
    <Layout>
      {/* Page header */}
      <section className="bg-slate-50">
        <div className={`${wrap} pt-6 sm:pt-8 pb-6 sm:pb-8`}>
          <nav aria-label="Breadcrumb" className="flex items-center flex-wrap gap-1.5 text-sm text-slate-500">
            <Link to="/" className="hover:text-[#1A175A] transition-colors">Home</Link>
            {crumbs.map((c, i) => (
              <React.Fragment key={`${c.label}-${i}`}>
                <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
                {c.to ? (
                  <Link to={c.to} className="hover:text-[#1A175A] transition-colors">{c.label}</Link>
                ) : (
                  <span className="font-semibold text-[#1A175A]">{c.label}</span>
                )}
              </React.Fragment>
            ))}
          </nav>

          <div className="mt-5 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-blue-700">ANR Hospital Garments</p>
              <h1 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-[#1A175A]">{pageTitle}</h1>
              {pageBlurb && <p className="mt-2 max-w-2xl text-sm sm:text-base text-slate-600">{pageBlurb}</p>}
            </div>
          </div>
        </div>
      </section>

      {/* Category + subcategory rail */}
      <CategoryRail
        tree={categoriesTree}
        counts={catalogCounts}
        activeCategory={activeCategoryObj}
        activeSubSlug={subCategorySlug}
        loading={loading}
      />

      {/* Filter · gender · grid · sort bar. Stays under the navbar while scrolling. */}
      <div className="sticky top-[var(--anr-navbar-height,80px)] z-20 border-b border-slate-200 bg-white">
        <div className={`${wrap} flex items-center gap-2 sm:gap-3 py-3`}>
          <button
            ref={filterTriggerRef}
            type="button"
            onClick={() => setFiltersOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={filtersOpen}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2.5 h-11 px-4 sm:px-5 rounded-xl border text-sm font-semibold cursor-pointer transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A] focus-visible:ring-offset-2 ${
              activeDrawerCount > 0
                ? 'border-[#1A175A] bg-[#1A175A]/5 text-[#1A175A] hover:bg-[#1A175A]/10'
                : 'border-slate-300 bg-white text-slate-800 hover:border-[#1A175A] hover:text-[#1A175A]'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4 text-[#1A175A]" aria-hidden="true" />
            <span>Filter</span>
            {activeDrawerCount > 0 && (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#1A175A] px-1.5 text-[11px] font-bold text-white tabular-nums">
                {activeDrawerCount}
              </span>
            )}
          </button>

          {showGenderTabs && (
            <GenderTabs
              options={genderOptions}
              selected={selected.gender}
              onPick={pickGender}
              className="hidden md:inline-flex"
            />
          )}

          <div className="hidden sm:block sm:flex-1" />

          <div className="relative flex-1 sm:flex-initial">
            <select
              value={selectedSort}
              onChange={(e) => updateParam('sort', e.target.value === 'popular' ? '' : e.target.value)}
              aria-label="Sort products"
              className="w-full sm:w-auto appearance-none h-11 pl-4 pr-9 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 hover:border-[#1A175A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A] cursor-pointer transition-colors"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* Catalogue */}
      <section className="bg-white pb-8 sm:pb-10 min-h-[36vh]">
        <div className={`${wrap} pt-4 sm:pt-5`}>
          {showGenderTabs && (
            <GenderTabs
              options={genderOptions}
              selected={selected.gender}
              onPick={pickGender}
              className="inline-flex md:hidden"
            />
          )}

          {/* Active filters (wrap, never clipped) */}
          {hasFacetFilters && (
            <div className="flex flex-wrap items-center gap-2 pt-3 md:pt-0">
              {searchQ && (
                <button type="button" onClick={() => updateParam('q', '')} className={chipBase} aria-label={`Remove search ${searchQ}`}>
                  Search: {searchQ}
                  <X className="w-3.5 h-3.5 text-slate-400" />
                </button>
              )}
              {chips.map((chip) => (
                <button key={chip.id} type="button" onClick={chip.remove} className={chipBase} aria-label={`Remove filter ${chip.label}`}>
                  {chip.label}
                  <X className="w-3.5 h-3.5 text-slate-400" />
                </button>
              ))}
              {hasPriceFilter && (
                <button type="button" onClick={resetPriceFilter} className={chipBase} aria-label="Remove price filter">
                  {priceSummary}
                  <X className="w-3.5 h-3.5 text-slate-400" />
                </button>
              )}
              <button
                type="button"
                onClick={resetFacetFilters}
                className="ml-1 min-h-9 text-sm font-semibold text-[#1A175A] hover:underline cursor-pointer"
              >
                Clear all
              </button>
            </div>
          )}

          {/* Grid / states */}
          <div className="pt-5">
            {loading ? (
              <div className={`grid ${gridCols} ${gridGap}`}>
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
                  <ProductCardSkeleton key={i} />
                ))}
              </div>
            ) : error ? (
              <div className="py-20 text-center space-y-4">
                <p className="text-sm font-semibold text-slate-800">{error}</p>
                <button
                  type="button"
                  onClick={() => loadData(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#1A175A] text-white text-sm font-semibold hover:bg-[#282479] cursor-pointer transition-colors"
                >
                  <RefreshCw className="w-4 h-4" />
                  Try again
                </button>
              </div>
            ) : total === 0 ? (
              <div className="py-16 text-center space-y-5">
                <PackageOpen className="w-10 h-10 text-slate-300 mx-auto" strokeWidth={1.5} />
                <div className="space-y-1.5">
                  <h2 className="text-lg font-bold text-slate-900">
                    {hasFacetFilters ? 'No garments match these filters' : 'No garments here yet'}
                  </h2>
                  <p className="text-sm text-slate-500 max-w-sm mx-auto">
                    {hasFacetFilters
                      ? 'Remove a filter or two, or start from one of these:'
                      : 'This section is being stocked. Browse the rest of the range meanwhile.'}
                  </p>
                </div>
                {searchIdeas.length > 0 && (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {searchIdeas.slice(0, 5).map((idea) => (
                      <button
                        key={idea}
                        type="button"
                        onClick={() => {
                          setPriceDraft(null);
                          setSearchParams({ q: idea }, { replace: true });
                        }}
                        className="px-3.5 py-2 rounded-full border border-slate-200 text-sm font-medium text-slate-700 hover:border-[#1A175A] hover:text-[#1A175A] cursor-pointer transition-colors"
                      >
                        {idea}
                      </button>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-center gap-3">
                  {hasFacetFilters && (
                    <button
                      type="button"
                      onClick={resetFacetFilters}
                      className="px-5 py-2.5 rounded-md border border-slate-300 text-sm font-semibold text-slate-800 hover:border-[#1A175A] cursor-pointer transition-colors"
                    >
                      Reset filters
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="px-5 py-2.5 rounded-md bg-[#1A175A] text-white text-sm font-semibold hover:bg-[#282479] cursor-pointer transition-colors"
                  >
                    View all apparel
                  </button>
                </div>
              </div>
            ) : (
              <>
                <ScrollReveal
                  staggerChildren
                  staggerMs={32}
                  immediate
                  triggerKey={`${categorySlug || 'all'}-${subCategorySlug || ''}-${paramsKey}-${visibleProducts.length}`}
                  className={`grid ${gridCols} ${gridGap}`}
                >
                  {visibleProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      preferredColors={selected.color}
                      showTaxNote
                    />
                  ))}
                </ScrollReveal>

                <div className="mt-6 flex flex-col items-center gap-2.5">
                  <p className="text-sm text-slate-500">
                    Showing <span className="font-semibold text-slate-800">{visibleProducts.length}</span> of{' '}
                    <span className="font-semibold text-slate-800">{total}</span> {total === 1 ? 'item' : 'items'}
                  </p>
                  <div
                    className="h-1 w-48 overflow-hidden rounded-full bg-slate-200"
                    role="progressbar"
                    aria-label="Products shown"
                    aria-valuemin={0}
                    aria-valuemax={total}
                    aria-valuenow={visibleProducts.length}
                  >
                    <div
                      className="h-full rounded-full bg-[#1A175A] transition-[width] duration-300"
                      style={{ width: `${(visibleProducts.length / total) * 100}%` }}
                    />
                  </div>
                  {remaining > 0 && (
                    <div ref={loadMoreRef} className="pt-1">
                      <button
                        type="button"
                        onClick={() => setPageState({ key: listKey, pages: pagesShown + 1 })}
                        className="min-h-11 px-8 rounded-xl border border-[#1A175A] text-sm font-semibold text-[#1A175A] hover:bg-[#1A175A] hover:text-white cursor-pointer transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A175A] focus-visible:ring-offset-2"
                      >
                        Load {Math.min(PAGE_SIZE, remaining)} more
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Slide-out filter drawer (all viewports) */}
      <FilterDrawer
        open={filtersOpen}
        onClose={closeFilters}
        onReset={resetFacetFilters}
        hasActiveFilters={hasFacetFilters}
        activeCount={activeDrawerCount}
        resultCount={total}
        returnFocusRef={filterTriggerRef}
        subtitle={
          loadingMoreCatalog
            ? `${total} ${total === 1 ? 'item' : 'items'} match (syncing full catalog…)`
            : `${total} ${total === 1 ? 'item' : 'items'} match`
        }
      >
        {filterPanels}
      </FilterDrawer>
    </Layout>
  );
};

export default ProductsPage;
