import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useParams, useNavigate, Link, useSearchParams } from 'react-router-dom';
import Layout from '../components/Layout';
import Breadcrumbs from '../components/Breadcrumbs';
import ProductImage from '../components/ProductImage';
import ProductCard from '../components/ProductCard';
import { ProductDetailSkeleton } from '../components/SkeletonLoaders';
import { useCart } from '../context/CartContext';
import { CustomEmbroideryWidget } from '../components/embroidery/CustomEmbroideryWidget';
import { calcEmbroideryPrice, normalizeEmbroiderySettings } from '../components/embroidery/embroideryCatalog';
import { resolveGarmentHex } from '../services/embroideryApi';
import {
  parseProductVariants,
  resolveInitialVariant,
  resolveAttributeSelection,
  getAttributeOptionState,
  normText,
} from '../utils/variantResolver';
import howToMeasureImg from '../assets/how-to-measure-guide.jpg';
import {
  fetchProductBySlug,
  fetchProducts,
  fetchSetting,
  checkPincodeServiceability,
  normalizeColorOption,
  getCategoryPageLink,
  fetchProductReviewsApi
} from '../services/api';
// Lightweight self-contained notification banner (no external toast library required)
const toast = {
  success: (msg) => {
    if (typeof document === 'undefined') return;
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;bottom:24px;right:24px;z-index:9999;background:#1A175A;color:#fff;padding:12px 18px;border-radius:12px;font-size:12px;font-weight:700;box-shadow:0 10px 25px -5px rgba(0,0,0,0.3);display:flex;align-items:center;gap:8px;border:1px solid #3b82f6;';
    el.innerHTML = `<span>✓</span><span>${msg}</span>`;
    document.body.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity 0.3s'; setTimeout(() => el.remove(), 300); }, 3000);
  },
  error: (msg) => {
    if (typeof document === 'undefined') return;
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;bottom:24px;right:24px;z-index:9999;background:#be123c;color:#fff;padding:12px 18px;border-radius:12px;font-size:12px;font-weight:700;box-shadow:0 10px 25px -5px rgba(0,0,0,0.3);display:flex;align-items:center;gap:8px;';
    el.innerHTML = `<span>⚠️</span><span>${msg}</span>`;
    document.body.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity 0.3s'; setTimeout(() => el.remove(), 300); }, 3500);
  }
};

const formatReviewDate = (dateStr) => {
  if (!dateStr) return '';
  const trimmed = String(dateStr).trim();
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? new Date(`${trimmed}T00:00:00`)
    : new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};
import {
  Star,
  ShoppingBag,
  Heart,
  ShieldCheck,
  Ruler,
  Scissors,
  Activity,
  ArrowRight,
  X,
  FileText,
  CheckCircle2,
  Loader2,
  Sparkles,
  ThumbsUp,
  MessageSquare,
  Award,
  MapPin,
  Truck,
  ZoomIn,
  RefreshCw,
  Banknote,
  Plus,
  Minus,
  Layers,
  PackageCheck,
  SlidersHorizontal,
  Share2,
  Check,
  Copy,
  Mail,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ArrowUpDown
} from 'lucide-react';

import { sizedImage } from '../services/api';

const renderFormattedSection = (rawText) => {
  const lines = String(rawText || '').split(/\r?\n/);
  const blocks = [];
  let listItems = [];

  const flushList = () => {
    if (listItems.length > 0) {
      blocks.push({ type: 'list', items: listItems });
      listItems = [];
    }
  };

  lines.forEach((rawLine) => {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      return;
    }
    const bulletMatch = line.match(/^(?:•|-|\*)\s+(.+)$/);
    if (bulletMatch) {
      listItems.push(bulletMatch[1]);
    } else {
      flushList();
      blocks.push({ type: 'p', text: line });
    }
  });
  flushList();

  return blocks.map((block, idx) =>
    block.type === 'list' ? (
      <ul key={idx} className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-slate-700 leading-relaxed">
        {block.items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    ) : (
      <p key={idx} className="text-xs sm:text-sm text-slate-700 leading-relaxed">
        {block.text}
      </p>
    )
  );
};

const SIZE_CHART_DATA = [
  { size: 'XS', chestIn: '29-31', shoulderIn: '14.5', lengthIn: '24.5', waistIn: '26-28' },
  { size: 'S', chestIn: '31-33', shoulderIn: '15', lengthIn: '25', waistIn: '28-30' },
  { size: 'M', chestIn: '33-35', shoulderIn: '15.5', lengthIn: '26', waistIn: '31-33' },
  { size: 'L', chestIn: '35-37', shoulderIn: '16', lengthIn: '27', waistIn: '34-36' },
  { size: 'XL', chestIn: '37-39', shoulderIn: '16.5', lengthIn: '28', waistIn: '37-39' },
  { size: '2XL', chestIn: '40-42', shoulderIn: '17.5', lengthIn: '29', waistIn: '40-42' },
  { size: '3XL', chestIn: '43-45', shoulderIn: '18.5', lengthIn: '30', waistIn: '43-45' },
];

const formatMeasurement = (val, unit) => {
  if (!val) return '—';
  if (unit === 'in') return String(val);
  const parts = String(val).split('-').map((p) => {
    const n = parseFloat(p.trim());
    return Number.isFinite(n) ? (n * 2.54).toFixed(1).replace(/\.0$/, '') : p;
  });
  return parts.join('-');
};

const ProductDetailPage = () => {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { addToCart, addToWishlist, isInWishlist, removeFromWishlist, currentUser, setIsCartOpen } = useCart();

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [productError, setProductError] = useState('');
  const [activeImageIndex, setActiveImageIndex] = useState(0);

  // Dynamic variant & attribute selection state
  const [selectedAttributes, setSelectedAttributes] = useState({});
  const [selectedVariantId, setSelectedVariantId] = useState(null);
  const [variantSwitchNotice, setVariantSwitchNotice] = useState('');

  // Derived convenience states (kept synced with selectedAttributes for embroidery, cart, etc.)
  const [selectedColor, setSelectedColor] = useState(searchParams.get('color') || '#1A175A');
  const [selectedSize, setSelectedSize] = useState(searchParams.get('size') || '');
  const [selectedTopSize, setSelectedTopSize] = useState(searchParams.get('topSize') || '');
  const [selectedBottomSize, setSelectedBottomSize] = useState(searchParams.get('bottomSize') || '');
  const [selectedPocket, setSelectedPocket] = useState('');
  const [selectedCustomOptions, setSelectedCustomOptions] = useState({});
  const [quantity, setQuantity] = useState(1);

  // Image hover zoom
  const [isZooming, setIsZooming] = useState(false);
  const [zoomPos, setZoomPos] = useState({ x: 50, y: 50 });
  const [openAccordion, setOpenAccordion] = useState(null);

  // Size chart modal
  const [showSizeChart, setShowSizeChart] = useState(false);
  const [sizeChartTab, setSizeChartTab] = useState('chart'); // 'chart' | 'measure'
  const [measurementUnit, setMeasurementUnit] = useState('in'); // 'in' | 'cm'

  // Delivery pincode check
  const [pincode, setPincode] = useState('');
  const [pincodeLoading, setPincodeLoading] = useState(false);
  const [pincodeResult, setPincodeResult] = useState(null);
  const [pincodeError, setPincodeError] = useState('');

  // Custom Embroidery Studio State (Fetched from Admin /settings/embroidery)
  const [embroideryPricing, setEmbroideryPricing] = useState(() => normalizeEmbroiderySettings(null));

  const [configuredEmbroidery, setConfiguredEmbroidery] = useState(null);

  // UI state
  const [relatedProducts, setRelatedProducts] = useState([]);
  const [completeLookProducts, setCompleteLookProducts] = useState([]);
  const [selectedLookItems, setSelectedLookItems] = useState({});
  const [selectedLookSizes, setSelectedLookSizes] = useState({});
  const [selectedLookColors, setSelectedLookColors] = useState({});

  const computeSelectionShippingWeight = useCallback(() => {
    const mainPw = Number(product?.weight);
    const mainUnit = Number.isFinite(mainPw) && mainPw > 0 ? mainPw : 0.4;
    let total = mainUnit * (Number(quantity) || 1);
    const checkedLook = completeLookProducts.filter((item) => Boolean(selectedLookItems[item.id]));
    checkedLook.forEach((item) => {
      const lw = Number(item?.weight);
      total += Number.isFinite(lw) && lw > 0 ? lw : 0.4;
    });
    return Math.round(Math.max(0.1, total) * 100) / 100;
  }, [product, quantity, completeLookProducts, selectedLookItems]);

  const handleCheckPincode = async (e) => {
    e?.preventDefault();
    const clean = pincode.replace(/\D/g, '');
    if (!/^\d{6}$/.test(clean)) {
      setPincodeError('Please enter a valid 6-digit pincode.');
      setPincodeResult(null);
      return;
    }
    setPincodeLoading(true);
    setPincodeError('');
    setPincodeResult(null);
    const weight = computeSelectionShippingWeight();
    const res = await checkPincodeServiceability(clean, { weight });
    setPincodeLoading(false);
    if (!res?.success) {
      setPincodeError(res?.message || 'Unable to check delivery for this pincode.');
      return;
    }
    setPincodeResult(res);
  };

  useEffect(() => {
    const clean = String(pincodeResult?.pincode || '').replace(/\D/g, '');
    if (!/^\d{6}$/.test(clean) || !pincodeResult?.serviceable) return;
    let cancelled = false;
    const weight = computeSelectionShippingWeight();
    checkPincodeServiceability(clean, { weight }).then((res) => {
      if (!cancelled && res?.success) {
        setPincodeResult(res);
      }
    }).catch(() => {});
    return () => { cancelled = true; };
    // Re-query shipping rate when quantity or Complete the look selection changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [computeSelectionShippingWeight]);
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);

  useEffect(() => {
    if (!showSizeChart && !showReviewModal && !showShareModal) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setShowSizeChart(false);
        setShowReviewModal(false);
        setShowShareModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showSizeChart, showReviewModal, showShareModal]);
  const REVIEWS_BATCH_SIZE = 4;
  const [visibleReviewCount, setVisibleReviewCount] = useState(REVIEWS_BATCH_SIZE);
  const [reviewStarFilter, setReviewStarFilter] = useState('all');
  const [reviewSortBy, setReviewSortBy] = useState('newest');
  const [openReviewDropdown, setOpenReviewDropdown] = useState(null);
  const reviewToolbarRef = useRef(null);
  const reviewSentinelRef = useRef(null);
  const [activeTab, setActiveTab] = useState('description'); // 'description' | 'reviews' | 'care'
  const [reviewsList, setReviewsList] = useState([]);
  const [reviewForm, setReviewForm] = useState({
    rating: 5,
    title: '',
    comment: '',
    reviewerName: '',
    role: 'Doctor / Medical Professional'
  });
  const [helpfulClicked, setHelpfulClicked] = useState({});
  const [isAddedRecently, setIsAddedRecently] = useState(false);

  // Fetch product and settings
  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setProductError('');
    setConfiguredEmbroidery(null);
    setVisibleReviewCount(REVIEWS_BATCH_SIZE);
    setReviewStarFilter('all');
    setReviewSortBy('newest');
    setOpenReviewDropdown(null);
    setSelectedLookItems({});
    setSelectedLookSizes({});
    setSelectedLookColors({});

    Promise.all([
      fetchProductBySlug(slug),
      fetchSetting('embroidery').catch(() => null),
      fetchProducts().catch(() => [])
    ]).then(([p, embSettings, allProducts]) => {
      if (!isMounted) return;

      if (p) {
        setProduct(p);
        setVariantSwitchNotice('');

        const variantList = Array.isArray(p.variants) ? p.variants : [];
        const defs = parseProductVariants(variantList);
        const urlVariantParam = searchParams.get('variant') || searchParams.get('variantId');
        const { variant: initialVariant, selection: initialSelection } = resolveInitialVariant(
          variantList,
          urlVariantParam,
          defs
        );

        setSelectedAttributes(initialSelection);
        setSelectedVariantId(initialVariant?.id ?? null);

        // Sync convenience states from resolved initialSelection
        const vColorName = initialSelection.color || initialSelection.colour || '';
        const matchedProductColor = (p.colors || [])
          .map(normalizeColorOption)
          .filter(Boolean)
          .find((c) => vColorName && normText(c.name) === normText(vColorName));
        const firstColor = matchedProductColor || normalizeColorOption(p.colors?.[0]);
        setSelectedColor(firstColor?.name || vColorName || '');

        if (p.hasTopBottomSizes) {
          setSelectedTopSize(initialSelection['top size'] || initialSelection.topsize || p.topSizes?.[0] || '');
          setSelectedBottomSize(initialSelection['bottom size'] || initialSelection.bottomsize || p.bottomSizes?.[0] || '');
          setSelectedSize('');
        } else if (initialSelection.size) {
          setSelectedSize(initialSelection.size);
        } else if (Array.isArray(p.sizes) && p.sizes.length > 0) {
          setSelectedSize(p.sizes[0]);
        } else {
          setSelectedSize('');
        }

        const vPocket =
          initialSelection['pocket style'] ||
          initialSelection.pocket ||
          initialSelection.pockets ||
          initialSelection['pocket configuration'] ||
          '';
        setSelectedPocket(vPocket || (p.pockets?.[0] || ''));

        if (Array.isArray(p.customOptions) && p.customOptions.length > 0) {
          const initCustom = {};
          p.customOptions.forEach((opt) => {
            if (opt?.key && Array.isArray(opt.values) && opt.values.length > 0) {
              initCustom[opt.key] = initialSelection[normText(opt.key)] || opt.values[0];
            }
          });
          setSelectedCustomOptions(initCustom);
        } else {
          setSelectedCustomOptions({});
        }
        if (allProducts && allProducts.length > 0) {
          const others = allProducts.filter(item => String(item.id) !== String(p.id));
          const sameCat = others.filter(item => item.category === p.category);
          const otherCats = others.filter(item => item.category !== p.category);
          const combined = [...sameCat, ...otherCats].slice(0, 4);
          setRelatedProducts(combined);

          // Curate "Complete the look" strictly from Admin-configured IDs (hide if none configured)
          const adminLookIds = Array.isArray(p.completeLook) ? p.completeLook.map(Number).filter(Boolean) : [];
          const lookList = adminLookIds
            .map(lookId => others.find(item => Number(item.id) === lookId))
            .filter(Boolean);
          setCompleteLookProducts(lookList);

          const initialSizes = {};
          const initialColors = {};
          lookList.forEach(item => {
            const sizesArr = Array.isArray(item.sizes) && item.sizes.length > 0 ? item.sizes : [];
            if (sizesArr.length > 0) {
              initialSizes[item.id] = sizesArr.includes('M') ? 'M' : sizesArr[0];
            }
            const colorsArr = Array.isArray(item.colors) ? item.colors.map(normalizeColorOption).filter(Boolean) : [];
            if (colorsArr.length > 0) {
              initialColors[item.id] = colorsArr[0].name;
            }
          });
          setSelectedLookSizes(initialSizes);
          setSelectedLookColors(initialColors);
        }

        if (p.id) {
          let localSaved = [];
          try {
            const rawLocal = localStorage.getItem(`anr_product_reviews_${p.id}`);
            if (rawLocal) {
              const parsed = JSON.parse(rawLocal);
              if (Array.isArray(parsed)) localSaved = parsed;
            }
          } catch {}

          if (localSaved.length > 0) {
            setReviewsList(localSaved);
          }

          fetchProductReviewsApi(p.id)
            .then(res => {
              const apiRevs = Array.isArray(res?.reviews) ? res.reviews : [];
              if (apiRevs.length > 0 || localSaved.length > 0) {
                const seen = new Set();
                const merged = [...localSaved, ...apiRevs].filter(r => {
                  if (!r || !r.id || seen.has(r.id)) return false;
                  seen.add(r.id);
                  return true;
                });
                setReviewsList(merged);
              }
            })
            .catch(() => {});
        }
      }

      if (embSettings) {
        setEmbroideryPricing(normalizeEmbroiderySettings(embSettings));
      }
      setLoading(false);
    }).catch(err => {
      if (!isMounted) return;
      setProductError(err?.message || 'Unable to load product details right now.');
      setLoading(false);
    });

    return () => {
      isMounted = false;
    };
  }, [slug]);

  const handleReviewSubmit = (e) => {
    e.preventDefault();
    if (!reviewForm.title.trim() || !reviewForm.comment.trim()) {
      toast.error('Please provide a title and review comment.');
      return;
    }
    const newRev = {
      id: `rev-${Date.now()}`,
      reviewerName: reviewForm.reviewerName.trim() || currentUser?.name || 'Verified Practitioner',
      role: reviewForm.role || 'Doctor / Medical Professional',
      rating: Number(reviewForm.rating) || 5,
      title: reviewForm.title.trim(),
      comment: reviewForm.comment.trim(),
      createdAt: new Date().toISOString().slice(0, 10),
      isVerifiedPurchase: true,
      helpfulCount: 1,
    };
    setReviewsList(prev => {
      const updated = [newRev, ...prev];
      if (product?.id) {
        try {
          const existingLocal = JSON.parse(localStorage.getItem(`anr_product_reviews_${product.id}`) || '[]');
          const nextLocal = Array.isArray(existingLocal) ? [newRev, ...existingLocal] : [newRev];
          localStorage.setItem(`anr_product_reviews_${product.id}`, JSON.stringify(nextLocal));
        } catch {}
      }
      return updated;
    });
    setShowReviewModal(false);
    setReviewForm({ rating: 5, title: '', comment: '', reviewerName: '', role: 'Doctor / Medical Professional' });
    toast.success('Thank you! Your verified review has been added.');
  };

  const handleHelpful = (id) => {
    if (helpfulClicked[id]) return;
    setHelpfulClicked(prev => ({ ...prev, [id]: true }));
    toast.success('Marked as helpful!');
  };

  const handleCopyShareLink = async () => {
    const shareUrl = typeof window !== 'undefined' ? window.location.href : '';
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setCopiedShareLink(true);
        toast.success('Product link copied to clipboard!');
        setTimeout(() => setCopiedShareLink(false), 2000);
      }
    } catch {
      toast.error('Unable to copy link. Please copy from the address bar.');
    }
  };

  const handleNativeShare = async () => {
    const shareUrl = typeof window !== 'undefined' ? window.location.href : '';
    const shareTitle = product?.name || 'ANR Hospital Uniforms';
    const shareText = `Check out ${shareTitle} from ANR Hospital Uniforms`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: shareTitle, text: shareText, url: shareUrl });
      } catch (err) {
        if (err?.name !== 'AbortError') {
          handleCopyShareLink();
        }
      }
    } else {
      handleCopyShareLink();
    }
  };

  const handleShareProduct = () => {
    setShowShareModal(true);
  };

  useEffect(() => {
    if (!openReviewDropdown) return undefined;
    const handleClickOutside = (e) => {
      if (reviewToolbarRef.current && !reviewToolbarRef.current.contains(e.target)) {
        setOpenReviewDropdown(null);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setOpenReviewDropdown(null);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [openReviewDropdown]);

  // Use live API / submitted reviews only (no hardcoded fallback)
  const effectiveReviews = useMemo(() => {
    const customAndApi = Array.isArray(reviewsList) ? reviewsList : [];
    const seen = new Set();
    return customAndApi
      .filter((rev) => {
        if (!rev) return false;
        const key = rev.id || `${rev.reviewerName}-${rev.title}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map((rev) => ({
        ...rev,
        comment: rev.comment || rev.body || '',
        createdAt: rev.createdAt ? String(rev.createdAt).slice(0, 10) : '',
      }));
  }, [reviewsList]);

  const filteredReviews = useMemo(() => {
    const base = reviewStarFilter === 'all'
      ? effectiveReviews
      : effectiveReviews.filter((r) => Math.round(Number(r.rating) || 5) === Number(reviewStarFilter));
    return [...base].sort((a, b) => {
      if (reviewSortBy === 'highest') return (Number(b.rating) || 5) - (Number(a.rating) || 5);
      if (reviewSortBy === 'lowest') return (Number(a.rating) || 5) - (Number(b.rating) || 5);
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });
  }, [effectiveReviews, reviewStarFilter, reviewSortBy]);

  useEffect(() => {
    setVisibleReviewCount(REVIEWS_BATCH_SIZE);
  }, [reviewStarFilter, reviewSortBy]);

  useEffect(() => {
    const el = reviewSentinelRef.current;
    if (!el || visibleReviewCount >= filteredReviews.length || typeof IntersectionObserver === 'undefined') {
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleReviewCount((prev) => Math.min(filteredReviews.length, prev + REVIEWS_BATCH_SIZE));
        }
      },
      { rootMargin: '120px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [visibleReviewCount, filteredReviews.length]);

  // Derive dynamic average rating & breakdown
  const averageRating = effectiveReviews.length > 0
    ? (effectiveReviews.reduce((acc, r) => acc + (Number(r.rating) || 5), 0) / effectiveReviews.length).toFixed(1)
    : (Number(product?.rating) > 0 ? Number(product.rating).toFixed(1) : '0.0');

  const displayRating = effectiveReviews.length > 0
    ? averageRating
    : (Number(product?.rating) > 0 ? Number(product.rating).toFixed(1) : '0.0');
  const displayReviewCount = Math.max(Number(product?.reviews) || 0, effectiveReviews.length);

  const ratingBreakdown = [5, 4, 3, 2, 1].map((stars) => {
    const count = effectiveReviews.filter((r) => Math.round(Number(r.rating) || 5) === stars).length;
    const pct = effectiveReviews.length > 0 ? Math.round((count / effectiveReviews.length) * 100) : 0;
    return { stars, count, pct };
  });

  const dynamicAttributeDefs = useMemo(
    () => parseProductVariants(product?.variants),
    [product?.variants]
  );

  const activeVariant = useMemo(() => {
    const list = Array.isArray(product?.variants) ? product.variants : [];
    if (list.length === 0) return null;
    if (selectedVariantId != null) {
      const byId = list.find((v) => String(v.id) === String(selectedVariantId));
      if (byId) return byId;
    }
    return list[0];
  }, [product?.variants, selectedVariantId]);

  // Synchronize active variant ID to URL (?variant=...) without losing other params
  useEffect(() => {
    if (!activeVariant?.id) return;
    const currentVariantParam = searchParams.get('variant');
    const nextId = String(activeVariant.id);
    if (currentVariantParam === nextId && !searchParams.get('variantId')) return;

    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('variant', nextId);
    nextParams.delete('variantId');
    setSearchParams(nextParams, { replace: true });
  }, [activeVariant?.id, searchParams, setSearchParams]);

  const syncConvenienceStates = (selection, prod) => {
    if (!prod) return;
    const vColorName = selection.color || selection.colour || '';
    const matchedCol = (prod.colors || [])
      .map(normalizeColorOption)
      .filter(Boolean)
      .find((c) => vColorName && normText(c.name) === normText(vColorName));
    if (matchedCol?.name) setSelectedColor(matchedCol.name);
    else if (vColorName) setSelectedColor(vColorName);

    if (prod.hasTopBottomSizes) {
      setSelectedTopSize(selection['top size'] || selection.topsize || prod.topSizes?.[0] || '');
      setSelectedBottomSize(selection['bottom size'] || selection.bottomsize || prod.bottomSizes?.[0] || '');
      setSelectedSize('');
    } else if (selection.size) {
      setSelectedSize(selection.size);
    } else if (Array.isArray(prod.sizes) && prod.sizes.length > 0) {
      setSelectedSize(prod.sizes[0]);
    } else {
      setSelectedSize('');
    }

    const vPocket =
      selection['pocket style'] ||
      selection.pocket ||
      selection.pockets ||
      selection['pocket configuration'] ||
      '';
    setSelectedPocket(vPocket || (prod.pockets?.[0] || ''));

    if (Array.isArray(prod.customOptions) && prod.customOptions.length > 0) {
      const nextCustom = {};
      prod.customOptions.forEach((opt) => {
        nextCustom[opt.key] = selection[normText(opt.key)] || opt.values?.[0] || '';
      });
      setSelectedCustomOptions(nextCustom);
    }
  };

  const handleSelectAttribute = (attrKey, attrValue) => {
    if (!product) return;
    const list = Array.isArray(product.variants) ? product.variants : [];
    const keyLower = normText(attrKey);

    if (list.length === 0) {
      const nextSelection = { ...selectedAttributes, [keyLower]: attrValue };
      setSelectedAttributes(nextSelection);
      syncConvenienceStates(nextSelection, product);
      setActiveImageIndex(0);
      return;
    }

    const { variant, selection, switchedAttributes } = resolveAttributeSelection(
      list,
      selectedAttributes,
      keyLower,
      attrValue,
      dynamicAttributeDefs
    );

    setSelectedAttributes(selection);
    setSelectedVariantId(variant?.id ?? null);
    syncConvenienceStates(selection, product);
    setActiveImageIndex(0);

    if (switchedAttributes.length > 0) {
      const summary = switchedAttributes
        .map((sw) => `${sw.label} automatically changed to ${sw.to}`)
        .join(', ');
      setVariantSwitchNotice(`${summary} for ${attrValue}.`);
    } else {
      setVariantSwitchNotice('');
    }
  };

  const calculateEmbroideryTotal = () => {
    return configuredEmbroidery ? calcEmbroideryPrice(configuredEmbroidery, embroideryPricing) : 0;
  };

  const embroideryCost = calculateEmbroideryTotal();
  const baseUnitPrice = activeVariant
    ? Number(activeVariant.price ?? product?.price ?? 0)
    : (product ? Number(product.price || 0) : 0);
  const activeMrp = activeVariant && activeVariant.mrp != null && Number(activeVariant.mrp) > 0
    ? Number(activeVariant.mrp)
    : Number(product?.originalPrice || 0);
  const activeStock = activeVariant
    ? Number(activeVariant.stock ?? 0)
    : Number(product?.stock ?? 0);
  const singleItemTotal = baseUnitPrice + embroideryCost;
  const totalPayable = singleItemTotal * quantity;
  const checkedLookItems = completeLookProducts.filter(item => Boolean(selectedLookItems[item.id]));
  const checkedLookTotal = checkedLookItems.reduce((sum, item) => sum + Number(item.price || 0), 0);
  const combinedTotal = totalPayable + checkedLookTotal;

  const buildPurchasePayload = () => {
    const embroideryData = configuredEmbroidery ? {
      ...configuredEmbroidery,
      doctorName: configuredEmbroidery.line1,
      designation: configuredEmbroidery.line2,
      threadColor: configuredEmbroidery.threadColorName,
      price: embroideryCost
    } : null;

    const effectiveSize = product?.hasTopBottomSizes
      ? `Top: ${selectedTopSize} | Bottom: ${selectedBottomSize}`
      : (selectedSize || selectedAttributes.size || 'Standard');

    const customSummary = Object.entries(selectedAttributes)
      .filter(([k]) => !['color', 'colour', 'size', 'top size', 'topsize', 'bottom size', 'bottomsize', 'pocket style', 'pocket', 'pockets', 'pocket configuration'].includes(k))
      .map(([k, val]) => {
        const def = dynamicAttributeDefs.find((d) => d.key === k);
        return val ? `${def?.label || k}: ${val}` : '';
      })
      .filter(Boolean)
      .join(' • ');
    const effectivePocket = [selectedPocket, customSummary].filter(Boolean).join(' • ');

    const variantProduct = activeVariant
      ? {
          ...product,
          variantId: activeVariant.id,
          variantAttributes: { ...selectedAttributes },
          price: baseUnitPrice,
          originalPrice: activeMrp,
          sku: activeVariant.sku || product.sku,
          stock: activeStock,
          image: activeVariant.image || product.image,
        }
      : {
          ...product,
          variantId: null,
          variantAttributes: { ...selectedAttributes },
        };

    const selectedColorName = selectedColor || selectedAttributes.color || selectedAttributes.colour || 'Default';
    const items = [
      {
        product: variantProduct,
        color: selectedColorName,
        size: effectiveSize,
        quantity,
        embroidery: embroideryData,
        pocket: effectivePocket,
      },
    ];

    if (checkedLookItems.length > 0) {
      checkedLookItems.forEach((item) => {
        const itemSizes = Array.isArray(item.sizes) && item.sizes.length > 0 ? item.sizes : [];
        const chosenSize = selectedLookSizes[item.id] || itemSizes[0] || 'FREE SIZE';
        const firstCol = selectedLookColors[item.id] || normalizeColorOption(item.colors?.[0])?.name || 'Default';
        items.push({
          product: item,
          color: firstCol,
          size: chosenSize,
          quantity: 1,
          embroidery: null,
          pocket: '',
        });
      });
    }

    return items;
  };

  const handleAddToCart = () => {
    if (!product) return;
    const items = buildPurchasePayload();
    items.forEach((entry) => {
      addToCart(entry.product, entry.color, entry.size, entry.quantity, entry.embroidery, entry.pocket);
    });

    if (checkedLookItems.length > 0) {
      setSelectedLookItems({});
    }

    setIsAddedRecently(true);
    setTimeout(() => setIsAddedRecently(false), 1600);
  };

  const handleBuyNow = () => {
    if (!product) return;
    const items = buildPurchasePayload().map((entry) => {
      const unitBase = Number(entry.product?.price) || 0;
      const embPrice = Number(entry.embroidery?.price) || 0;
      return {
        id: entry.product.id,
        productId: entry.product.id,
        variantId: entry.product.variantId || null,
        name: entry.product.name,
        slug: entry.product.slug,
        price: unitBase,
        image: entry.product.image || entry.product.defaultProductImage || entry.product.images?.[0] || '',
        selectedColor: entry.color,
        selectedSize: entry.size,
        quantity: entry.quantity,
        weight: entry.product.weight ?? null,
        length: entry.product.length ?? null,
        breadth: entry.product.breadth ?? null,
        height: entry.product.height ?? null,
        embroidery: entry.embroidery,
        pocket: entry.pocket,
        lineTotal: (unitBase + embPrice) * entry.quantity,
      };
    });

    try {
      sessionStorage.setItem('anr_buy_now_items', JSON.stringify(items));
    } catch { /* ignore */ }

    setIsCartOpen(false);
    const loggedIn = currentUser || localStorage.getItem('anr_user');
    if (loggedIn) {
      navigate('/checkout?mode=buy_now');
    } else {
      navigate('/login?redirect=/checkout?mode=buy_now');
    }
  };

  const galleryImages = useMemo(() => {
    if (activeVariant?.variantImages && activeVariant.variantImages.length > 0) {
      return activeVariant.variantImages;
    }
    return Array.isArray(product?.images) ? product.images : [];
  }, [activeVariant, product]);

  const displayGalleryImages = useMemo(() => {
    if (galleryImages && galleryImages.length > 0) return galleryImages;
    return [product?.image || ''];
  }, [galleryImages, product?.image]);

  const galleryScrollRef = useRef(null);
  const thumbsScrollRef = useRef(null);
  const wheelLockRef = useRef(0);
  const dragStateRef = useRef({ active: false, startX: 0, startScrollLeft: 0, didDrag: false });

  const scrollToImage = useCallback((idx) => {
    const count = displayGalleryImages.length;
    if (count === 0) return;
    const clamped = Math.max(0, Math.min(count - 1, idx));
    setActiveImageIndex(clamped);
    setIsZooming(false);
    setZoomPos({ x: 50, y: 50 });
    const el = galleryScrollRef.current;
    if (el && el.clientWidth) {
      el.scrollTo({ left: clamped * el.clientWidth, behavior: 'smooth' });
    }
  }, [displayGalleryImages.length]);

  useEffect(() => {
    setActiveImageIndex(0);
    setConfiguredEmbroidery(null);
    setIsZooming(false);
    setQuantity(1);
    if (galleryScrollRef.current) {
      galleryScrollRef.current.scrollTo({ left: 0, behavior: 'auto' });
    }
  }, [activeVariant?.id]);

  // Mouse wheel scrolling on main product image gallery
  useEffect(() => {
    const el = galleryScrollRef.current;
    if (!el || displayGalleryImages.length <= 1) return;

    const handleWheel = (e) => {
      if (isZooming) return;
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (delta === 0) return;

      const dir = delta > 0 ? 1 : -1;
      const atStart = activeImageIndex <= 0 && dir < 0;
      const atEnd = activeImageIndex >= displayGalleryImages.length - 1 && dir > 0;
      if (atStart || atEnd) return;

      e.preventDefault();
      const now = Date.now();
      if (now - wheelLockRef.current < 260) return;
      wheelLockRef.current = now;
      scrollToImage(activeImageIndex + dir);
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [activeImageIndex, displayGalleryImages.length, isZooming, scrollToImage]);

  // Mouse wheel horizontal scrolling on thumbnail strip
  useEffect(() => {
    const el = thumbsScrollRef.current;
    if (!el) return;

    const handleThumbWheel = (e) => {
      if (el.scrollWidth <= el.clientWidth) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
      }
    };

    el.addEventListener('wheel', handleThumbWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleThumbWheel);
  }, [galleryImages.length]);

  useEffect(() => {
    if (activeStock > 0 && quantity > activeStock) {
      setQuantity(activeStock);
    }
  }, [activeStock, quantity]);

  const variantEmbroideryConfig = (() => {
    let raw = activeVariant?.customEmbroidery || null;
    if (typeof raw === 'string') {
      try { raw = JSON.parse(raw); } catch { raw = null; }
    }
    return raw && typeof raw === 'object' ? raw : null;
  })();
  const isVariantEmbroideryEnabled = Boolean(
    variantEmbroideryConfig?.enabled &&
    (variantEmbroideryConfig?.top?.enabled || variantEmbroideryConfig?.bottom?.enabled)
  );
  const isEmbroideryAvailableForSelection =
    product?.isEmbroideryAvailable !== false &&
    embroideryPricing?.enabled !== false &&
    isVariantEmbroideryEnabled;
  const allowTopEmbroidery = Boolean(variantEmbroideryConfig?.enabled && variantEmbroideryConfig?.top?.enabled);
  const allowBottomEmbroidery = Boolean(variantEmbroideryConfig?.enabled && variantEmbroideryConfig?.bottom?.enabled);
  const topEmbroideryImage = allowTopEmbroidery
    ? (variantEmbroideryConfig?.top?.image || product?.embroideryMockupImage || '')
    : '';
  const bottomEmbroideryImage = allowBottomEmbroidery
    ? (variantEmbroideryConfig?.bottom?.image || '')
    : '';

  useEffect(() => {
    if (!isEmbroideryAvailableForSelection && configuredEmbroidery) {
      setConfiguredEmbroidery(null);
    }
  }, [isEmbroideryAvailableForSelection, configuredEmbroidery]);

  if (loading) {
    return (
      <Layout>
        <ProductDetailSkeleton />
      </Layout>
    );
  }

  if (!product) {
    return (
      <Layout>
        <div className="py-24 text-center space-y-4 max-w-md mx-auto px-4">
          <h2 className="text-2xl font-black text-slate-900">
            {productError ? 'Unable to Load Product' : 'Product Not Found'}
          </h2>
          <p className="text-sm text-slate-600">
            {productError || 'The requested medical garment may have been updated or moved.'}
          </p>
          <Link to="/products" className="inline-block px-6 py-3 rounded-xl bg-[#1A175A] text-white text-xs font-bold">
            Browse All Scrub Suits & Coats
          </Link>
        </div>
      </Layout>
    );
  }

  const isLiked = isInWishlist(product.id);

  return (
    <Layout>
      <Breadcrumbs
        items={[
          { label: product.category, to: getCategoryPageLink(product.categorySlug) },
          { label: product.name }
        ]}
      />

      <div className="bg-white py-8 sm:py-12 font-sans">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          
          {/* Main 2-Col Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 lg:items-start">
            
            {/* Left 6-7 Cols: Sticky Image Gallery */}
            <div className="lg:col-span-7 space-y-4 lg:sticky lg:top-24 lg:self-start">
              <div className="relative aspect-[4/5] rounded-3xl overflow-hidden bg-slate-100 border border-slate-200/90 shadow-sm group select-none">
                {/* Scrollable Image Track */}
                <div
                  ref={galleryScrollRef}
                  onScroll={(e) => {
                    if (isZooming) return;
                    const el = e.currentTarget;
                    if (!el.clientWidth) return;
                    const idx = Math.round(el.scrollLeft / el.clientWidth);
                    if (idx !== activeImageIndex && idx >= 0 && idx < displayGalleryImages.length) {
                      setActiveImageIndex(idx);
                    }
                  }}
                  onMouseDown={(e) => {
                    if (isZooming || displayGalleryImages.length <= 1 || e.button !== 0) return;
                    const el = galleryScrollRef.current;
                    if (!el) return;
                    dragStateRef.current = {
                      active: true,
                      startX: e.clientX,
                      startScrollLeft: el.scrollLeft,
                      didDrag: false,
                    };
                  }}
                  onMouseMove={(e) => {
                    if (dragStateRef.current.active && !isZooming) {
                      const el = galleryScrollRef.current;
                      if (!el) return;
                      const dx = e.clientX - dragStateRef.current.startX;
                      if (Math.abs(dx) > 5) {
                        dragStateRef.current.didDrag = true;
                        el.scrollLeft = dragStateRef.current.startScrollLeft - dx;
                      }
                    }
                  }}
                  onMouseUp={() => {
                    if (dragStateRef.current.active) {
                      dragStateRef.current.active = false;
                      setTimeout(() => { dragStateRef.current.didDrag = false; }, 50);
                    }
                  }}
                  onMouseLeave={() => {
                    if (dragStateRef.current.active) {
                      dragStateRef.current.active = false;
                      dragStateRef.current.didDrag = false;
                    }
                    if (isZooming) {
                      setIsZooming(false);
                      setZoomPos({ x: 50, y: 50 });
                    }
                  }}
                  className={`flex w-full h-full scrollbar-none ${
                    isZooming
                      ? 'overflow-hidden'
                      : 'overflow-x-auto snap-x snap-mandatory scroll-smooth'
                  }`}
                >
                  {displayGalleryImages.map((imgSrc, idx) => {
                    const isCurrent = idx === activeImageIndex;
                    return (
                      <div
                        key={idx}
                        onClick={(e) => {
                          if (dragStateRef.current.didDrag) return;
                          if (isZooming) {
                            setIsZooming(false);
                            setZoomPos({ x: 50, y: 50 });
                            return;
                          }
                          if (!isCurrent) {
                            scrollToImage(idx);
                            return;
                          }
                          const rect = e.currentTarget.getBoundingClientRect();
                          if (rect.width && rect.height) {
                            const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
                            const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
                            setZoomPos({ x, y });
                          }
                          setIsZooming(true);
                        }}
                        onMouseMove={(e) => {
                          if (!isZooming || !isCurrent) return;
                          const rect = e.currentTarget.getBoundingClientRect();
                          if (!rect.width || !rect.height) return;
                          const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
                          const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
                          setZoomPos({ x, y });
                        }}
                        onTouchMove={(e) => {
                          if (!isZooming || !isCurrent || !e.touches?.[0]) return;
                          const rect = e.currentTarget.getBoundingClientRect();
                          if (!rect.width || !rect.height) return;
                          const x = Math.max(0, Math.min(100, ((e.touches[0].clientX - rect.left) / rect.width) * 100));
                          const y = Math.max(0, Math.min(100, ((e.touches[0].clientY - rect.top) / rect.height) * 100));
                          setZoomPos({ x, y });
                        }}
                        className={`relative w-full h-full shrink-0 snap-center overflow-hidden ${
                          isZooming && isCurrent ? 'cursor-zoom-out' : 'cursor-zoom-in'
                        }`}
                      >
                        <ProductImage
                          src={imgSrc}
                          width={1280}
                          alt={`${product.name} ${idx + 1}`}
                          eager={idx === 0}
                          fallbackLabel="No product image"
                          containerClassName="w-full h-full"
                          draggable={false}
                          className="w-full h-full object-cover object-center transition-transform duration-150 ease-out will-change-transform"
                          style={{
                            transformOrigin: `${zoomPos.x}% ${zoomPos.y}%`,
                            transform: isZooming && isCurrent ? 'scale(2.2)' : 'scale(1)',
                          }}
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Badges */}
                <div className="absolute top-4 left-4 flex flex-col gap-1.5 z-10 pointer-events-none">
                  <span className="px-3 py-1 rounded-full bg-white/95 backdrop-blur-md text-[#1A175A] font-bold text-[11px] uppercase tracking-wider shadow-sm">
                    {product.category}
                  </span>
                </div>

                {/* Prev / Next Navigation Arrows */}
                {displayGalleryImages.length > 1 && !isZooming && (
                  <>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        scrollToImage(activeImageIndex - 1);
                      }}
                      disabled={activeImageIndex <= 0}
                      aria-label="Previous image"
                      className={`absolute left-3 top-1/2 -translate-y-1/2 z-10 p-2 rounded-full bg-white/90 backdrop-blur-md text-[#1A175A] shadow-md transition-all ${
                        activeImageIndex <= 0
                          ? 'opacity-0 pointer-events-none'
                          : 'opacity-80 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-white hover:scale-105'
                      }`}
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        scrollToImage(activeImageIndex + 1);
                      }}
                      disabled={activeImageIndex >= displayGalleryImages.length - 1}
                      aria-label="Next image"
                      className={`absolute right-3 top-1/2 -translate-y-1/2 z-10 p-2 rounded-full bg-white/90 backdrop-blur-md text-[#1A175A] shadow-md transition-all ${
                        activeImageIndex >= displayGalleryImages.length - 1
                          ? 'opacity-0 pointer-events-none'
                          : 'opacity-80 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-white hover:scale-105'
                      }`}
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>

                    {/* Slide Counter */}
                    <div className="absolute bottom-4 left-4 z-10 px-2.5 py-1 rounded-full bg-white/90 backdrop-blur-md text-[#1A175A] text-[11px] font-bold shadow-sm pointer-events-none">
                      {activeImageIndex + 1} / {displayGalleryImages.length}
                    </div>
                  </>
                )}

                {/* Click/touch-to-zoom hint */}
                <div className="flex items-center gap-1.5 absolute bottom-4 right-4 px-3 py-1.5 rounded-full bg-white/90 backdrop-blur-md text-slate-700 text-[11px] font-semibold shadow-sm pointer-events-none transition-opacity duration-200 z-10">
                  <ZoomIn className="w-3.5 h-3.5 text-[#1A175A]" />
                  <span>{isZooming ? 'Click to zoom out' : 'Click to zoom'}</span>
                </div>

                {/* Wishlist Button */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isLiked) {
                      removeFromWishlist(product.id);
                    } else {
                      addToWishlist({ ...product, color: selectedColor, size: selectedSize });
                    }
                  }}
                  className={`absolute top-4 right-4 z-10 p-2.5 rounded-full shadow-md backdrop-blur-md transition-all ${
                    isLiked
                      ? 'bg-rose-50 text-rose-600 scale-105'
                      : 'bg-white/90 text-slate-600 hover:scale-110 hover:text-rose-500'
                  }`}
                  aria-label="Save to Wishlist"
                >
                  <Heart className={`w-5 h-5 ${isLiked ? 'fill-rose-500' : ''}`} />
                </button>
              </div>

              {/* Thumbnails Strip */}
              {galleryImages && galleryImages.length > 1 && (
                <div ref={thumbsScrollRef} className="flex gap-3 overflow-x-auto pb-2 scrollbar-none">
                  {galleryImages.map((img, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => scrollToImage(idx)}
                      className={`relative w-20 h-24 rounded-2xl overflow-hidden border-2 transition-all shrink-0 ${
                        activeImageIndex === idx
                          ? 'border-[#1A175A] ring-2 ring-[#1A175A]/20 scale-105'
                          : 'border-slate-200 opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={sizedImage(img, 160)}
                        alt={`View ${idx + 1}`}
                        loading="lazy"
                        decoding="async"
                        onError={(e) => { e.currentTarget.style.display = 'none'; }}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}

            </div>

            {/* Right 5-6 Cols: Configuration & Purchase */}
            <div className="lg:col-span-5 space-y-5">
              
              {/* Title, Share & Rating */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold uppercase tracking-widest text-[#1A175A]">
                      ANR Hospital Uniforms
                    </span>
                    <span className="text-slate-300">•</span>
                    <span className="text-xs font-mono text-slate-500">
                      SKU: {activeVariant?.sku || product.sku}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleShareProduct}
                    aria-label="Share this product"
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer shrink-0 ${
                      copiedShareLink
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-[#1A175A] hover:text-[#1A175A] shadow-2xs'
                    }`}
                  >
                    {copiedShareLink ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="w-3.5 h-3.5" />
                        <span>Share</span>
                      </>
                    )}
                  </button>
                </div>

                <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight leading-snug">
                  {product.name}
                </h1>

                <div className="flex items-center flex-wrap gap-2.5 mt-3">
                  <button
                    type="button"
                    onClick={() => {
                      const el = document.getElementById('customer-reviews');
                      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className="inline-flex items-center gap-2 bg-blue-50/80 hover:bg-blue-100/70 px-3 py-1 rounded-full border border-blue-200/80 text-xs font-bold text-[#1A175A] transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((st) => (
                        <Star
                          key={st}
                          className={`w-3.5 h-3.5 ${
                            st <= Math.round(Number(displayRating))
                              ? 'fill-amber-400 text-amber-400'
                              : 'fill-slate-200 text-slate-300'
                          }`}
                        />
                      ))}
                    </span>
                    <span>{displayRating}</span>
                    <span className="text-blue-700/80 font-semibold">
                      ({displayReviewCount} {displayReviewCount === 1 ? 'Review' : 'Reviews'})
                    </span>
                  </button>

                  {activeStock <= 0 && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full border text-rose-700 bg-rose-50 border-rose-200">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                      Out of Stock
                    </span>
                  )}
                </div>
              </div>

              {/* Price Display */}
              <div>
                <div className="flex items-baseline justify-between flex-wrap gap-3">
                  <div className="flex items-baseline gap-2.5 flex-wrap">
                    <span className="text-3xl sm:text-4xl font-black text-[#1A175A] tracking-tight">
                      ₹{singleItemTotal.toLocaleString()}
                    </span>
                    {activeMrp > singleItemTotal && (
                      <span className="text-base font-semibold text-slate-400 line-through">
                        ₹{activeMrp.toLocaleString()}
                      </span>
                    )}
                    {activeMrp > singleItemTotal && (
                      <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                        {Math.round(((activeMrp - singleItemTotal) / activeMrp) * 100)}% OFF
                      </span>
                    )}
                  </div>
                  {embroideryCost > 0 && (
                    <span className="text-xs font-bold text-[#1A175A] bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-lg">
                      Includes +₹{embroideryCost} Customization
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {product?.gstType === 'exclusive' && product?.gstRate && product.gstRate !== '0%'
                    ? `+ ${product.gstRate} GST (added at checkout)`
                    : 'Inclusive of all applicable taxes'}
                </p>
              </div>

              {/* Product Short Description & Clinical Badges (Editorial style) */}
              <div className="space-y-3 pt-1 border-b border-slate-100 pb-3">
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed line-clamp-3">
                  {product.description
                    ? product.description.replace(/<[^>]*>/g, '')
                    : 'Engineered for 12-hour hospital shifts with breathable clinical cotton blend, reinforced double stitching, and ergonomic 4-way flexibility.'}
                </p>
                <div className="flex items-center gap-2.5 text-[11px] font-semibold text-slate-500 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      const el = document.getElementById('product-deep-dive');
                      if (el) el.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="text-[#1A175A] font-bold hover:underline cursor-pointer"
                  >
                    View Specs & Reviews &darr;
                  </button>
                </div>
              </div>

              {/* Dynamic Variant Attribute Selectors (Parsed from product.variants) */}
              {dynamicAttributeDefs.length > 0 ? (
                <div className="space-y-5">
                  {dynamicAttributeDefs.map((attrDef) => {
                    const isColorAttr = attrDef.key === 'color' || attrDef.key === 'colour';
                    const isSizeAttr = ['size', 'top size', 'bottom size', 'topsize', 'bottomsize'].includes(attrDef.key);
                    const currentVal = selectedAttributes[attrDef.key] || '';

                    if (isColorAttr) {
                      const productColors = (product.colors || []).map(normalizeColorOption).filter(Boolean);
                      return (
                        <div key={attrDef.key} className="space-y-2">
                          <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
                            {attrDef.label}
                            {currentVal ? (
                              <span className="ml-2 text-[#1A175A]">• {currentVal}</span>
                            ) : null}
                          </label>
                          <div className="flex items-center gap-3 flex-wrap py-1">
                            {attrDef.values.map((val, idx) => {
                              const state = getAttributeOptionState(product.variants, selectedAttributes, attrDef.key, val);
                              const matchedColor =
                                productColors.find((c) => normText(c.name) === normText(val)) ||
                                normalizeColorOption(val);
                              const hex = matchedColor?.hex || resolveGarmentHex(val) || '#1A175A';
                              return (
                                <button
                                  key={`${attrDef.key}-${val}-${idx}`}
                                  type="button"
                                  onClick={() => handleSelectAttribute(attrDef.key, val)}
                                  title={
                                    state === 'unavailable'
                                      ? `${val} (switches other options to match)`
                                      : val
                                  }
                                  aria-label={`Select ${attrDef.label} ${val}`}
                                  aria-pressed={state === 'selected'}
                                  className={`relative h-8 w-8 rounded-full bg-white flex items-center justify-center p-[2.5px] transition-all cursor-pointer ${
                                    state === 'selected'
                                      ? 'border-2 border-black scale-110 shadow-xs'
                                      : 'border border-slate-300 hover:border-black/60 hover:scale-105'
                                  }`}
                                >
                                  <span
                                    className="w-full h-full rounded-full block"
                                    style={{
                                      backgroundColor: hex,
                                      boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.08)',
                                    }}
                                  />
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div key={attrDef.key} className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
                            {attrDef.label}
                            {currentVal ? (
                              <span className="ml-2 text-[#1A175A]">• {currentVal}</span>
                            ) : null}
                          </label>
                          {isSizeAttr && (
                            <button
                              type="button"
                              onClick={() => setShowSizeChart(true)}
                              className="inline-flex items-center gap-1 text-xs font-bold text-[#1A175A] hover:underline cursor-pointer"
                            >
                              <Ruler className="w-3.5 h-3.5 text-[#1A175A]" />
                              <span>View Size Guide</span>
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                          {attrDef.values.map((val) => {
                            const state = getAttributeOptionState(product.variants, selectedAttributes, attrDef.key, val);
                            return (
                              <button
                                key={`${attrDef.key}-${val}`}
                                type="button"
                                onClick={() => handleSelectAttribute(attrDef.key, val)}
                                aria-pressed={state === 'selected'}
                                title={
                                  state === 'unavailable'
                                    ? `${val} (auto-switches conflicting options)`
                                    : val
                                }
                                className={`min-w-[48px] py-2 px-3.5 rounded-xl text-xs font-bold transition-all cursor-pointer inline-flex items-center justify-center ${
                                  state === 'selected'
                                    ? 'bg-[#1A175A] text-white shadow-sm'
                                    : 'bg-white border border-slate-200 text-slate-700 hover:border-[#1A175A] hover:text-[#1A175A]'
                                }`}
                              >
                                {val}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                  {variantSwitchNotice && (
                    <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-blue-50/90 border border-blue-200 text-xs font-semibold text-[#1A175A]">
                      <span>{variantSwitchNotice}</span>
                      <button
                        type="button"
                        onClick={() => setVariantSwitchNotice('')}
                        aria-label="Dismiss notice"
                        className="text-[#1A175A]/60 hover:text-[#1A175A] cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                /* Graceful Fallback for Products Without Variants */
                <div className="space-y-5">
                  {(() => {
                    const productColors = (product.colors || []).map(normalizeColorOption).filter(Boolean);
                    if (productColors.length === 0) return null;
                    return (
                      <div className="space-y-2">
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
                          Colour
                          {selectedColor ? <span className="ml-2 text-[#1A175A]">• {selectedColor}</span> : null}
                        </label>
                        <div className="flex items-center gap-3 flex-wrap py-1">
                          {productColors.map((colorObj, idx) => {
                            const active = normText(colorObj.name) === normText(selectedColor);
                            return (
                              <button
                                key={`${colorObj.name}-${idx}`}
                                type="button"
                                onClick={() => handleSelectAttribute('color', colorObj.name)}
                                className={`h-8 w-8 rounded-full bg-white flex items-center justify-center p-[2.5px] transition-all cursor-pointer ${
                                  active ? 'border-2 border-black scale-110 shadow-xs' : 'border border-slate-300 hover:border-black/60'
                                }`}
                                title={colorObj.name}
                              >
                                <span className="w-full h-full rounded-full block" style={{ backgroundColor: colorObj.hex }} />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  {Array.isArray(product.sizes) && product.sizes.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
                          Size {selectedSize ? <span className="ml-2 text-[#1A175A]">• {selectedSize}</span> : null}
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowSizeChart(true)}
                          className="inline-flex items-center gap-1 text-xs font-bold text-[#1A175A] hover:underline cursor-pointer"
                        >
                          <Ruler className="w-3.5 h-3.5 text-[#1A175A]" />
                          <span>View Size Guide</span>
                        </button>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        {product.sizes.map((sz) => (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => handleSelectAttribute('size', sz)}
                            className={`min-w-[48px] py-2 px-3.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                              normText(selectedSize) === normText(sz)
                                ? 'bg-[#1A175A] text-white shadow-sm'
                                : 'bg-white border border-slate-200 text-slate-700 hover:border-[#1A175A]'
                            }`}
                          >
                            {sz}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {Array.isArray(product.pockets) && product.pockets.length > 0 && (
                    <div className="space-y-2">
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
                        Pocket Style {selectedPocket ? <span className="ml-2 text-[#1A175A]">• {selectedPocket}</span> : null}
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        {product.pockets.map((pkt) => (
                          <button
                            key={pkt}
                            type="button"
                            onClick={() => handleSelectAttribute('pocket style', pkt)}
                            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                              normText(selectedPocket) === normText(pkt)
                                ? 'bg-[#1A175A] text-white shadow-xs'
                                : 'bg-white border border-slate-200 text-slate-700 hover:border-[#1A175A]'
                            }`}
                          >
                            {pkt}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 4. Custom Computerized Tajima Embroidery Studio Widget */}
              {isEmbroideryAvailableForSelection && (
                <CustomEmbroideryWidget
                  key={activeVariant?.id || 'default'}
                  productColor={
                    (product.colors || []).map(normalizeColorOption).filter(Boolean)
                      .find((c) => c.name === selectedColor || c.hex === selectedColor)?.name || selectedColor
                  }
                  garmentHex={resolveGarmentHex(
                    (product.colors || []).map(normalizeColorOption).filter(Boolean)
                      .find((c) => c.name === selectedColor || c.hex === selectedColor) || selectedColor
                  )}
                  embroideryMockupImage={topEmbroideryImage}
                  bottomMockupImage={bottomEmbroideryImage}
                  productName={product.name}
                  pricing={embroideryPricing}
                  allowTop={allowTopEmbroidery}
                  allowPant={allowBottomEmbroidery}
                  value={configuredEmbroidery}
                  onChange={setConfiguredEmbroidery}
                />
              )}

              {/* Quantity Counter (Never blocked when stock is 0) */}
              <div className="flex flex-wrap items-center gap-4">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Quantity
                </span>
                <div className="flex items-center border border-slate-300 rounded-xl bg-slate-50">
                  <button
                    type="button"
                    disabled={quantity <= 1}
                    onClick={() => setQuantity(q => Math.max(1, q - 1))}
                    className="px-3.5 py-2 text-sm font-bold text-slate-700 hover:bg-slate-200 rounded-l-xl disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    -
                  </button>
                  <span className="px-4 text-xs font-bold text-slate-900">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (activeStock > 0 && quantity >= activeStock) {
                        toast.error(`Only ${activeStock} units available in stock`);
                        return;
                      }
                      setQuantity(q => (activeStock > 0 ? Math.min(activeStock, q + 1) : q + 1));
                    }}
                    className="px-3.5 py-2 text-sm font-bold text-slate-700 hover:bg-slate-200 rounded-r-xl cursor-pointer"
                  >
                    +
                  </button>
                </div>
                {activeStock > 0 && (
                  <span className="text-xs font-semibold text-slate-500">
                    {activeStock} in stock
                  </span>
                )}
                {activeStock > 0 && quantity >= 5 && (
                  <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg">
                    Bulk discount eligible at checkout!
                  </span>
                )}
              </div>

              {/* Complete the look: (Interactive Sidebar Pairing Widget — Editable from Admin) */}
              {completeLookProducts.length > 0 && (
                <div className="pt-2 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-[#1A175A] tracking-tight">
                      Complete the look:
                    </h3>
                    {checkedLookItems.length > 0 && (
                      <span className="text-[11px] font-bold text-[#1A175A] bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-full">
                        +{checkedLookItems.length} included
                      </span>
                    )}
                  </div>

                  <div className="space-y-2.5">
                    {completeLookProducts.map((item) => {
                      const isChecked = Boolean(selectedLookItems[item.id]);
                      const itemSizes = Array.isArray(item.sizes) && item.sizes.length > 0 ? item.sizes : [];
                      const currentLookSize = selectedLookSizes[item.id] || itemSizes[0] || '';
                      const itemColors = Array.isArray(item.colors) ? item.colors.map(normalizeColorOption).filter(Boolean) : [];
                      const currentLookColor = selectedLookColors[item.id] || itemColors[0]?.name || '';
                      const itemUrl = `/product/${item.slug || item.id}`;
                      const itemPrice = Number(item.price || 0);
                      const itemMrp = Number(item.originalPrice || 0);

                      return (
                        <div
                          key={item.id}
                          className={`rounded-xl border p-2.5 flex items-center gap-3 transition-all ${
                            isChecked
                              ? 'border-[#1A175A] bg-[#1A175A]/[0.03] shadow-2xs'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          {/* Thumbnail */}
                          <Link
                            to={itemUrl}
                            className="w-14 h-16 rounded-lg overflow-hidden bg-slate-50 border border-slate-100 shrink-0"
                          >
                            <ProductImage
                              src={item.image}
                              alt={item.name}
                              containerClassName="w-full h-full"
                              className="w-full h-full object-cover object-center"
                            />
                          </Link>

                          {/* Info + Price + Size Dropdown */}
                          <div className="flex-1 min-w-0 space-y-1">
                            <Link
                              to={itemUrl}
                              className="block text-xs font-bold text-slate-900 hover:text-[#1A175A] truncate"
                            >
                              {item.name}
                            </Link>
                            <div className="flex items-baseline gap-2 flex-wrap">
                              <span className="text-xs font-black text-[#1A175A]">
                                ₹{itemPrice.toLocaleString()}
                              </span>
                              {itemMrp > itemPrice && (
                                <span className="text-[11px] text-slate-400 line-through">
                                  ₹{itemMrp.toLocaleString()}
                                </span>
                              )}
                            </div>

                            {(itemSizes.length > 0 || itemColors.length > 0) && (
                              <div className="pt-1 flex items-center gap-2 flex-wrap">
                                {itemSizes.length > 0 && (
                                  <select
                                    value={currentLookSize}
                                    aria-label={`Select size for ${item.name}`}
                                    onChange={(e) =>
                                      setSelectedLookSizes(prev => ({ ...prev, [item.id]: e.target.value }))
                                    }
                                    className="text-[11px] font-bold text-[#1A175A] bg-slate-50 border border-slate-200 rounded-md px-2 py-0.5 focus:outline-none focus:border-[#1A175A] cursor-pointer"
                                  >
                                    {itemSizes.map(sz => (
                                      <option key={sz} value={sz}>{sz}</option>
                                    ))}
                                  </select>
                                )}
                                {itemColors.length > 0 && (
                                  <div className="flex items-center gap-1 flex-wrap" role="group" aria-label={`Select color for ${item.name}`}>
                                    {itemColors.map(col => {
                                      const isColSelected = currentLookColor === col.name;
                                      return (
                                        <button
                                          key={col.name}
                                          type="button"
                                          title={col.name}
                                          aria-label={`Select color ${col.name} for ${item.name}`}
                                          onClick={() =>
                                            setSelectedLookColors(prev => ({ ...prev, [item.id]: col.name }))
                                          }
                                          className={`w-4 h-4 rounded-full border transition-transform ${
                                            isColSelected
                                              ? 'border-[#1A175A] ring-1 ring-[#1A175A] ring-offset-1 scale-110'
                                              : 'border-slate-300 hover:scale-105'
                                          }`}
                                          style={{ backgroundColor: col.hex || '#1A175A' }}
                                        />
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Selection Checkbox */}
                          <div className="pr-1 shrink-0">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              aria-label={`Select ${item.name} to complete the look`}
                              onChange={() =>
                                setSelectedLookItems(prev => ({ ...prev, [item.id]: !prev[item.id] }))
                              }
                              className="w-4 h-4 rounded border-slate-300 text-[#1A175A] focus:ring-[#1A175A] accent-[#1A175A] cursor-pointer"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Action Buttons (Main Product + Ticked Complete the Look Items) */}
              <div className="space-y-3 pt-2">
                {checkedLookItems.length > 0 && (
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2">
                    <span>
                      Main item + {checkedLookItems.length} Complete the Look {checkedLookItems.length === 1 ? 'item' : 'items'}
                    </span>
                    <span className="font-black text-[#1A175A]">
                      ₹{combinedTotal.toLocaleString()}
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleAddToCart}
                  className={`w-full py-4 px-6 rounded-2xl font-bold text-sm shadow-xl flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    isAddedRecently
                      ? 'bg-emerald-700 text-white scale-[0.99]'
                      : 'bg-[#1A175A] hover:bg-[#141247] text-white hover:scale-[1.01]'
                  }`}
                >
                  {isAddedRecently ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-200" />
                      <span>Added to Hospital Order Cart!</span>
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="w-4 h-4 text-blue-200" />
                      <span>
                        Add to Cart • ₹{combinedTotal.toLocaleString()}
                      </span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleBuyNow}
                  className="w-full py-4 px-6 rounded-2xl bg-white hover:bg-blue-50 text-[#1A175A] border-2 border-[#1A175A] font-extrabold text-sm shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <span>
                    {checkedLookItems.length > 0 ? `Buy Now • ₹${combinedTotal.toLocaleString()}` : 'Buy Now'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              {/* Shipping & Payment Perks Strip */}
              <div className="grid grid-cols-3 gap-2 pt-2 pb-1 text-center">
                <div className="flex flex-col items-center gap-1.5 px-2">
                  <Truck className="w-5 h-5 text-slate-600" strokeWidth={1.6} />
                  <span className="text-[11px] sm:text-xs font-medium text-slate-600 leading-snug">
                    1-3 Day express shipping
                  </span>
                </div>
                <div className="flex flex-col items-center gap-1.5 px-2">
                  <RefreshCw className="w-5 h-5 text-slate-600" strokeWidth={1.6} />
                  <span className="text-[11px] sm:text-xs font-medium text-slate-600 leading-snug">
                    Easy exchange &amp; returns
                  </span>
                </div>
                <div className="flex flex-col items-center gap-1.5 px-2">
                  <Banknote className="w-5 h-5 text-slate-600" strokeWidth={1.6} />
                  <span className="text-[11px] sm:text-xs font-medium text-slate-600 leading-snug">
                    Cash on Delivery Available
                  </span>
                </div>
              </div>

              {/* Delivery Details (Shiprocket Pincode Serviceability Check) */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Truck className="w-4 h-4 text-[#1A175A]" />
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#1A175A]">
                      Delivery Details
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500 font-medium">Shiprocket Express</span>
                </div>

                <form onSubmit={handleCheckPincode} className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={pincode}
                      onChange={(e) => {
                        setPincode(e.target.value.replace(/\D/g, '').slice(0, 6));
                        if (pincodeError) setPincodeError('');
                      }}
                      placeholder="Enter 6-digit pincode"
                      aria-label="Delivery pincode"
                      className="w-full pl-9 pr-3 py-2.5 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-[#1A175A]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={pincodeLoading || pincode.length !== 6}
                    className="px-4 py-2.5 rounded-xl bg-[#1A175A] hover:bg-[#141247] text-white text-xs font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5 shrink-0"
                  >
                    {pincodeLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Check'}
                  </button>
                </form>

                {pincodeError && (
                  <p className="text-xs font-semibold text-red-600">{pincodeError}</p>
                )}

                {pincodeResult && (
                  <div
                    className={`p-3 rounded-xl border text-xs ${
                      pincodeResult.serviceable
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-red-50 border-red-200 text-red-800'
                    }`}
                  >
                    {pincodeResult.serviceable ? (
                      <div className="space-y-1">
                        <p className="font-bold flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>Delivery available to {pincodeResult.pincode || pincode}</span>
                        </p>
                        <p className="text-[11px] text-emerald-800 pl-5">
                          {pincodeResult.etd
                            ? `Estimated delivery by ${pincodeResult.etd}`
                            : pincodeResult.estimatedDays
                            ? `Estimated delivery in ${pincodeResult.estimatedDays} business days`
                            : pincodeResult.message || 'Standard delivery available'}
                          {pincodeResult.courierName ? ` • via ${pincodeResult.courierName}` : ''}
                          {Number(pincodeResult.rate || pincodeResult.couriers?.[0]?.rate) > 0
                            ? ` • Shipping ₹${Math.round(Number(pincodeResult.rate || pincodeResult.couriers?.[0]?.rate))}`
                            : ''}
                        </p>
                      </div>
                    ) : (
                      <p className="font-semibold">
                        Sorry, delivery is currently unavailable for pincode {pincodeResult.pincode || pincode}.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Product Details, Fabric & Care, Return & Exchange Accordions */}
              {(() => {
                const accordionSections = [
                  {
                    id: 'detailsAndFit',
                    title: 'Details & Fit',
                    content: product?.productSections?.detailsAndFit || '',
                  },
                  {
                    id: 'fabricAndCare',
                    title: 'Fabric & Care',
                    content: product?.productSections?.fabricAndCare || '',
                  },
                  {
                    id: 'returnAndExchange',
                    title: 'Return & Exchange',
                    content: product?.productSections?.returnAndExchange || '',
                  },
                ].filter((s) => String(s.content).trim() !== '');

                if (accordionSections.length === 0) return null;

                return (
                  <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
                    {accordionSections.map((sec) => {
                      const isOpen = openAccordion === sec.id;
                      return (
                        <div key={sec.id}>
                          <button
                            type="button"
                            onClick={() => setOpenAccordion(isOpen ? null : sec.id)}
                            aria-expanded={isOpen}
                            className="w-full flex items-center justify-between py-4 text-left cursor-pointer group"
                          >
                            <span className="text-base font-bold text-slate-900 group-hover:text-[#1A175A] transition-colors">
                              {sec.title}
                            </span>
                            {isOpen ? (
                              <Minus className="w-4 h-4 text-[#1A175A] shrink-0" />
                            ) : (
                              <Plus className="w-4 h-4 text-slate-600 shrink-0" />
                            )}
                          </button>
                          {isOpen && (
                            <div className="pb-5 space-y-2.5">
                              {renderFormattedSection(sec.content)}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}

              {/* Institutional Bulk CTA Strip */}
              <div className="p-4 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-between gap-3">
                <div className="text-xs text-slate-700">
                  Need 25+ sets for your hospital or clinical department?
                </div>
                <Link
                  to="/bulk-order"
                  className="px-3 py-1.5 rounded-lg bg-[#1A175A] text-white text-[11px] font-bold hover:bg-[#141247] shrink-0"
                >
                  Bulk Inquiry
                </Link>
              </div>

            </div>

          </div>

          {/* Centered Clinical Trust Points */}
          <div className="mt-10 pt-8 border-t border-slate-200">
            <div className="max-w-4xl mx-auto grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col items-center justify-center text-center gap-1.5">
                <Activity className="w-5 h-5 text-[#1A175A]" />
                <div className="text-xs sm:text-sm font-bold text-slate-900">4-Way Stretch</div>
                <div className="text-[11px] text-slate-500">Unrestricted clinical reach</div>
              </div>
              <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col items-center justify-center text-center gap-1.5">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                <div className="text-xs sm:text-sm font-bold text-slate-900">Antimicrobial</div>
                <div className="text-[11px] text-slate-500">Fluid-repellent shield</div>
              </div>
              {isEmbroideryAvailableForSelection ? (
                <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col items-center justify-center text-center gap-1.5">
                  <Scissors className="w-5 h-5 text-[#1A175A]" />
                  <div className="text-xs sm:text-sm font-bold text-slate-900">Custom Embroidery</div>
                  <div className="text-[11px] text-slate-500">Bangalore factory crest</div>
                </div>
              ) : (
                <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col items-center justify-center text-center gap-1.5">
                  <Award className="w-5 h-5 text-[#1A175A]" />
                  <div className="text-xs sm:text-sm font-bold text-slate-900">Hospital Grade</div>
                  <div className="text-[11px] text-slate-500">Precision clinical fit</div>
                </div>
              )}
            </div>
          </div>

          {/* ============================================================ */}
          {/* PRODUCT DEEP DIVE: Description, Technicalities & Reviews     */}
          {/* Non-boxy editorial design with fluid horizontal tab bar      */}
          {/* ============================================================ */}
          <section id="product-deep-dive" className="mt-10 pt-8 border-t border-slate-200">
            {/* Tab Bar (Clean underlines: Description, Reviews, Hospital Care) */}
            <div className="flex items-center gap-6 sm:gap-10 border-b border-slate-200 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setActiveTab('description')}
                className={`flex items-center gap-2 pb-3.5 text-xs sm:text-sm font-bold transition-all relative shrink-0 cursor-pointer ${
                  activeTab === 'description'
                    ? 'text-[#1A175A]'
                    : 'text-slate-400 hover:text-slate-700'
                }`}
              >
                <FileText className="w-4 h-4" />
                <span>Description</span>
                {activeTab === 'description' && (
                  <span className="absolute bottom-0 inset-x-0 h-0.5 bg-[#1A175A]" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById('customer-reviews');
                  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="flex items-center gap-2 pb-3.5 text-xs sm:text-sm font-bold text-slate-400 hover:text-[#1A175A] transition-all relative shrink-0 cursor-pointer"
              >
                <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                <span>Customer Reviews ({displayReviewCount})</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('care')}
                className={`flex items-center gap-2 pb-3.5 text-xs sm:text-sm font-bold transition-all relative shrink-0 cursor-pointer ${
                  activeTab === 'care'
                    ? 'text-[#1A175A]'
                    : 'text-slate-400 hover:text-slate-700'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Hospital Care</span>
                {activeTab === 'care' && (
                  <span className="absolute bottom-0 inset-x-0 h-0.5 bg-[#1A175A]" />
                )}
              </button>
            </div>

            {/* TAB 1: Product Description (Fully Integrated from Admin Details) */}
            {activeTab === 'description' && (
              <div className="py-8 sm:py-10 space-y-8 animate-fade-in">
                {/* Admin Product Title & Description Content */}
                <div className="w-full space-y-4">
                  <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    {product.name}
                  </h3>
                  
                  {/* Real Admin Description from database */}
                  {product.description && /<[a-z][\s\S]*>/i.test(product.description) ? (
                    <div
                      className="prose prose-slate max-w-none text-slate-700 text-sm sm:text-base leading-relaxed space-y-3"
                      dangerouslySetInnerHTML={{ __html: product.description }}
                    />
                  ) : (
                    <div className="text-slate-700 text-sm sm:text-base leading-relaxed space-y-3 whitespace-pre-line">
                      {product.description || product.shortDescription || 'No description provided.'}
                    </div>
                  )}

                  {product.shortDescription && product.shortDescription !== product.description && (
                    <p className="text-xs sm:text-sm text-slate-500 italic pt-1">
                      {product.shortDescription}
                    </p>
                  )}
                </div>

                {/* Real Admin Product Specifications */}
                {(() => {
                  const customSpecs = Array.isArray(product.specifications)
                    ? product.specifications.filter(s => s && s.label && s.value)
                    : [];

                  const skuValue = activeVariant?.sku || product.sku;
                  const categoryValue = product.category;
                  const subCategoryValue = product.subCategory || product.subcategory;
                  const colorItems = Array.isArray(product.colors)
                    ? product.colors
                        .map(c => {
                          if (typeof c === 'string') return { name: c, hex: null };
                          const name = c?.name || c?.label || '';
                          return name ? { name, hex: c?.hex || c?.colorCode || c?.color || null } : null;
                        })
                        .filter(Boolean)
                    : [];
                  const sizeItems = product.hasTopBottomSizes
                    ? [...new Set([...(product.topSizes || []), ...(product.bottomSizes || [])])].filter(Boolean)
                    : (product.sizes || []).filter(Boolean);
                  const gstValue = (() => {
                    const rawGst = activeVariant?.gstRate ?? product.gstRate;
                    if (rawGst == null || rawGst === '') return '5% (Full ITC Eligible Tax Invoice)';
                    const gstStr = String(rawGst).trim();
                    return `${gstStr.includes('%') ? gstStr : `${gstStr}%`} (Full ITC Eligible)`;
                  })();

                  const specItems = [
                    skuValue && { label: 'SKU Code', value: skuValue, type: 'sku' },
                    categoryValue && { label: 'Category', value: categoryValue, type: 'text' },
                    subCategoryValue && { label: 'Sub-Category', value: subCategoryValue, type: 'text' },
                    colorItems.length > 0 && { label: 'Available Colors', items: colorItems, type: 'colors' },
                    sizeItems.length > 0 && { label: 'Available Sizes', items: sizeItems, type: 'sizes' },
                    ...customSpecs.map(s => ({ label: s.label, value: s.value, type: 'text' })),
                    {
                      label: 'Availability',
                      value: activeStock > 0 ? `${activeStock} units in stock • Ready to Dispatch` : 'Made to order',
                      inStock: activeStock > 0,
                      type: 'status'
                    },
                    {
                      label: 'GST Billing Rate',
                      value: gstValue,
                      type: 'gst'
                    },
                  ].filter(Boolean);

                  return (
                    <div className="w-full pt-8 border-t border-slate-200/80">
                      {/* Section Header */}
                      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-[#1A175A]/8 border border-[#1A175A]/15 flex items-center justify-center text-[#1A175A] shrink-0">
                            <SlidersHorizontal className="w-4 h-4" />
                          </div>
                          <div>
                            <h4 className="text-sm sm:text-base font-extrabold text-[#1A175A] tracking-tight">
                              Product Specifications
                            </h4>
                            <p className="text-[11px] sm:text-xs text-slate-500 font-medium">
                              Garment attributes, stock status &amp; B2B tax compliance
                            </p>
                          </div>
                        </div>

                        {skuValue && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 border border-slate-200/80 text-[11px] font-mono font-bold text-slate-700">
                            <Layers className="w-3.5 h-3.5 text-[#1A175A]" />
                            {skuValue}
                          </span>
                        )}
                      </div>

                      {/* Modern 2-Column Hairline Grid */}
                      <div className="rounded-2xl border border-slate-200/90 bg-white shadow-sm overflow-hidden">
                        <dl className="grid grid-cols-1 md:grid-cols-2 gap-px bg-slate-200/70">
                          {specItems.map((spec, idx) => {
                            const isOddLast = specItems.length % 2 === 1 && idx === specItems.length - 1;
                            return (
                              <div
                                key={`${spec.label}-${idx}`}
                                className={`bg-white hover:bg-slate-50/80 transition-colors px-5 py-4 sm:px-6 flex flex-col justify-center gap-1.5 ${
                                  isOddLast ? 'md:col-span-2' : ''
                                }`}
                              >
                                <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                  {spec.label}
                                </dt>

                                <dd className="text-sm font-semibold text-slate-900">
                                  {spec.type === 'sku' && (
                                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200/80 font-mono text-xs font-bold text-[#1A175A]">
                                      {spec.value}
                                    </span>
                                  )}

                                  {spec.type === 'colors' && (
                                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                      {spec.items.map((color, cIdx) => {
                                        const swatchHex = color.hex || resolveGarmentHex?.(color.name) || '#e2e8f0';
                                        return (
                                          <span
                                            key={`${color.name}-${cIdx}`}
                                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-50 border border-slate-200/90 text-xs font-semibold text-slate-700"
                                          >
                                            <span
                                              className="w-3 h-3 rounded-full border border-slate-300/90 shrink-0 shadow-2xs"
                                              style={{ backgroundColor: swatchHex }}
                                            />
                                            {color.name}
                                          </span>
                                        );
                                      })}
                                    </div>
                                  )}

                                  {spec.type === 'sizes' && (
                                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                      {spec.items.map((sz, sIdx) => (
                                        <span
                                          key={`${sz}-${sIdx}`}
                                          className="inline-flex items-center justify-center min-w-[2.25rem] px-2.5 py-1 rounded-lg bg-slate-100/90 border border-slate-200/80 text-xs font-bold text-slate-800 tracking-wide"
                                        >
                                          {sz}
                                        </span>
                                      ))}
                                    </div>
                                  )}

                                  {spec.type === 'status' && (
                                    <span
                                      className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold border ${
                                        spec.inStock
                                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                                          : 'bg-slate-100 text-slate-700 border-slate-200'
                                      }`}
                                    >
                                      <span
                                        className={`w-2 h-2 rounded-full ${
                                          spec.inStock ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                                        }`}
                                      />
                                      {spec.value}
                                    </span>
                                  )}

                                  {spec.type === 'gst' && (
                                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-indigo-50/70 border border-indigo-200/70 text-xs font-bold text-[#1A175A]">
                                      <PackageCheck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                                      {spec.value}
                                    </span>
                                  )}

                                  {spec.type === 'text' && (
                                    <span className="text-slate-900 font-semibold leading-snug">
                                      {spec.value}
                                    </span>
                                  )}
                                </dd>
                              </div>
                            );
                          })}
                        </dl>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* TAB 2: Hospital Care & Sanitization */}
            {activeTab === 'care' && (
              <div className="py-10 space-y-6 animate-fade-in w-full">
                <div className="space-y-2">
                  <h4 className="font-bold text-slate-900 text-base sm:text-lg">Sterilization &amp; Laundering Protocols</h4>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    ANR garments are manufactured using pre-shrunk, color-fast biomedical dyed yarns engineered to survive repeated clinical wash cycles.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
                  <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                    <h5 className="text-xs sm:text-sm font-bold text-[#1A175A]">Commercial Washing</h5>
                    <p className="text-xs text-slate-600 leading-relaxed">Machine wash warm up to 60°C (140°F) with standard hospital-grade detergent.</p>
                  </div>
                  <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                    <h5 className="text-xs sm:text-sm font-bold text-[#1A175A]">Bleach Guidelines</h5>
                    <p className="text-xs text-slate-600 leading-relaxed">Non-chlorine oxygen bleach recommended. Avoid straight chlorine bleach on colored scrubs.</p>
                  </div>
                  <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                    <h5 className="text-xs sm:text-sm font-bold text-[#1A175A]">Drying &amp; Ironing</h5>
                    <p className="text-xs text-slate-600 leading-relaxed">Tumble dry low or hang dry. Warm iron if needed; iron embroidery from the reverse side.</p>
                  </div>
                  <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                    <h5 className="text-xs sm:text-sm font-bold text-[#1A175A]">Autoclave Disinfection</h5>
                    <p className="text-xs text-slate-600 leading-relaxed">Safe for standard OT steam autoclave cycles at 121°C for sterile surgical ward entry.</p>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* ============================================================ */}
          {/* CUSTOMER REVIEWS & RATINGS SECTION                           */}
          {/* ============================================================ */}
          <section id="customer-reviews" className="mt-14 pt-6 scroll-mt-24">
            <div className="w-full space-y-6">
              {/* Header Row */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                    Customer Reviews
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowReviewModal(true)}
                  className="h-10 rounded-full bg-[#1A175A] hover:bg-[#141247] px-5 text-xs font-semibold text-white shadow-sm inline-flex items-center gap-2 transition-all hover:shadow-md cursor-pointer self-start sm:self-auto"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Write a Review</span>
                </button>
              </div>

              {/* Soft Rating Summary Card (No harsh lines) */}
              <div className="rounded-2xl bg-slate-50/90 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                <div className="flex items-center gap-5">
                  <div className="text-4xl sm:text-5xl font-bold text-[#1A175A] leading-none tabular-nums">
                    {displayRating}
                  </div>
                  <div>
                    <div className="flex items-center gap-1 mb-1.5">
                      {[1, 2, 3, 4, 5].map((st) => (
                        <Star
                          key={st}
                          className={`w-4 h-4 ${
                            st <= Math.round(Number(displayRating))
                              ? 'fill-amber-400 text-amber-400'
                              : 'fill-slate-200 text-slate-200'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="text-xs text-slate-500">
                      Based on <span className="font-semibold text-slate-900">{displayReviewCount}</span> {displayReviewCount === 1 ? 'review' : 'reviews'}
                    </div>
                  </div>
                </div>

                {/* Interactive Rating Breakdown */}
                <div className="space-y-1.5 w-full sm:w-64 text-xs">
                  {ratingBreakdown.map((bar) => (
                    <button
                      key={bar.stars}
                      type="button"
                      onClick={() => setReviewStarFilter(prev => prev === String(bar.stars) ? 'all' : String(bar.stars))}
                      className="w-full flex items-center gap-2.5 group cursor-pointer"
                    >
                      <span className="w-7 text-left text-slate-600 group-hover:text-[#1A175A] font-semibold shrink-0">
                        {bar.stars} ★
                      </span>
                      <div className="flex-1 h-2 bg-slate-200/80 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            reviewStarFilter === String(bar.stars) ? 'bg-[#1A175A]' : 'bg-amber-400'
                          }`}
                          style={{ width: `${bar.pct}%` }}
                        />
                      </div>
                      <span className="w-8 text-right text-slate-500 tabular-nums text-[11px] shrink-0">
                        {bar.pct}%
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Filter Toolbar + Review List */}
              <div className="space-y-4">
                <div ref={reviewToolbarRef} className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    {/* Rating Filter Dropdown */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setOpenReviewDropdown(prev => prev === 'rating' ? null : 'rating')}
                        className="h-10 rounded-full border border-slate-300 hover:border-slate-900 bg-white px-4 text-xs text-slate-900 inline-flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <Star className="w-3.5 h-3.5 text-slate-600" />
                        <span className="uppercase tracking-wider text-slate-400 font-semibold text-[11px] hidden sm:inline">
                          Rating
                        </span>
                        <span className="font-semibold text-slate-900">
                          {reviewStarFilter === 'all' ? 'All Ratings' : `${reviewStarFilter} ${reviewStarFilter === '1' ? 'Star' : 'Stars'}`}
                        </span>
                        <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${openReviewDropdown === 'rating' ? 'rotate-180' : ''}`} />
                      </button>

                      {openReviewDropdown === 'rating' && (
                        <div className="absolute left-0 mt-2 w-56 rounded-2xl border border-slate-200 bg-white shadow-xl p-1.5 z-30">
                          {[
                            { value: 'all', label: 'All Ratings' },
                            { value: '5', label: '5 Stars ★★★★★' },
                            { value: '4', label: '4 Stars ★★★★☆' },
                            { value: '3', label: '3 Stars ★★★☆☆' },
                            { value: '2', label: '2 Stars ★★☆☆☆' },
                            { value: '1', label: '1 Star ★☆☆☆☆' },
                          ].map((opt) => {
                            const active = reviewStarFilter === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => {
                                  setReviewStarFilter(opt.value);
                                  setOpenReviewDropdown(null);
                                }}
                                className={`w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-[#1A175A] font-semibold text-white'
                                    : 'text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                <span>{opt.label}</span>
                                {active && <Check className="w-3.5 h-3.5" />}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Sort Filter Dropdown */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setOpenReviewDropdown(prev => prev === 'sort' ? null : 'sort')}
                        className="h-10 rounded-full border border-slate-300 hover:border-slate-900 bg-white px-4 text-xs text-slate-900 inline-flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <ArrowUpDown className="w-3.5 h-3.5 text-slate-600" />
                        <span className="uppercase tracking-wider text-slate-400 font-semibold text-[11px] hidden sm:inline">
                          Sort
                        </span>
                        <span className="font-semibold text-slate-900">
                          {reviewSortBy === 'highest'
                            ? 'Highest Rating'
                            : reviewSortBy === 'lowest'
                              ? 'Lowest Rating'
                              : 'Newest First'}
                        </span>
                        <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${openReviewDropdown === 'sort' ? 'rotate-180' : ''}`} />
                      </button>

                      {openReviewDropdown === 'sort' && (
                        <div className="absolute left-0 mt-2 w-48 rounded-2xl border border-slate-200 bg-white shadow-xl p-1.5 z-30">
                          {[
                            { value: 'newest', label: 'Newest First' },
                            { value: 'highest', label: 'Highest Rating' },
                            { value: 'lowest', label: 'Lowest Rating' },
                          ].map((opt) => {
                            const active = reviewSortBy === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => {
                                  setReviewSortBy(opt.value);
                                  setOpenReviewDropdown(null);
                                }}
                                className={`w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-[#1A175A] font-semibold text-white'
                                    : 'text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                <span>{opt.label}</span>
                                {active && <Check className="w-3.5 h-3.5" />}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Showing count */}
                  <div className="text-xs text-slate-500">
                    Showing <span className="font-semibold text-slate-900">{filteredReviews.length}</span> of{' '}
                    <span className="font-semibold text-slate-900">{effectiveReviews.length}</span> reviews
                  </div>
                </div>

                {/* Review List Container (Line-free soft cards) */}
                {filteredReviews.length === 0 ? (
                  <div className="py-10 rounded-2xl bg-slate-50/70 text-center">
                    <p className="text-base font-medium text-slate-800">No reviews found</p>
                    <p className="text-xs text-slate-500 mt-1">No reviews match the selected rating filter.</p>
                    <button
                      type="button"
                      onClick={() => setReviewStarFilter('all')}
                      className="mt-4 px-4 py-2 rounded-full bg-white shadow-xs hover:shadow-sm text-xs font-semibold text-[#1A175A] transition-all cursor-pointer"
                    >
                      Clear Filter
                    </button>
                  </div>
                ) : (
                  <div className="relative">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {filteredReviews.slice(0, visibleReviewCount).map((rev) => {
                        const revScore = Math.max(1, Math.min(5, Number(rev.rating) || 5));
                        return (
                          <article
                            key={rev.id}
                            className="rounded-2xl bg-slate-50/80 hover:bg-white hover:shadow-md p-5 sm:p-6 transition-all duration-200 flex flex-col justify-between gap-3.5"
                          >
                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-0.5">
                                  {[1, 2, 3, 4, 5].map((st) => (
                                    <Star
                                      key={st}
                                      className={`w-3.5 h-3.5 ${
                                        st <= revScore
                                          ? 'fill-amber-400 text-amber-400'
                                          : 'fill-slate-200 text-slate-200'
                                      }`}
                                    />
                                  ))}
                                </div>
                                <span className="text-xs text-slate-400">{formatReviewDate(rev.createdAt)}</span>
                              </div>

                              <h5 className="font-semibold text-slate-900 text-sm sm:text-[15px] leading-snug">
                                {rev.title}
                              </h5>
                              <p className="text-sm text-slate-600 leading-relaxed">
                                {rev.comment}
                              </p>
                            </div>

                            <div className="flex items-center justify-between gap-3 pt-1">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-xs font-semibold text-slate-800 truncate">
                                  {rev.reviewerName}
                                </span>
                                {rev.isVerifiedPurchase !== false && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 shrink-0">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Verified
                                  </span>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() => handleHelpful(rev.id)}
                                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer shrink-0 ${
                                  helpfulClicked[rev.id]
                                    ? 'bg-[#1A175A] text-white'
                                    : 'bg-white text-slate-700 hover:bg-slate-100 shadow-2xs'
                                }`}
                              >
                                <ThumbsUp className="w-3 h-3" />
                                <span>Helpful ({Number(rev.helpfulCount || 0) + (helpfulClicked[rev.id] ? 1 : 0)})</span>
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>

                    {/* Subtle Bottom Fade Effect while more reviews remain */}
                    {visibleReviewCount < filteredReviews.length && (
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-white via-white/85 to-transparent" />
                    )}
                  </div>
                )}

                {/* Infinite Scroll Sentinel + Manual Fallback */}
                {visibleReviewCount < filteredReviews.length && (
                  <div ref={reviewSentinelRef} className="-mt-4 relative z-10 flex flex-col items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setVisibleReviewCount((prev) => Math.min(filteredReviews.length, prev + REVIEWS_BATCH_SIZE))}
                      className="px-6 py-2.5 rounded-tl-2xl rounded-br-2xl rounded-tr-sm rounded-bl-sm bg-[#1A175A] hover:bg-[#141247] text-white text-xs font-semibold tracking-wide shadow-md hover:shadow-lg transition-all inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Loader2 className="w-3.5 h-3.5 animate-spin opacity-80" />
                      <span>Loading more ({filteredReviews.length - visibleReviewCount} remaining)</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* ============================================================ */}
          {/* MATCHING PRODUCTS SECTION                                    */}
          {/* Properly aligned 4-column grid powered by ProductCard        */}
          {/* ============================================================ */}
          {relatedProducts.length > 0 && (
            <section className="mt-16 pt-14 border-t border-slate-200">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
                <div>
                  <span className="text-xs font-bold uppercase tracking-widest text-[#1A175A] flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-blue-600" />
                    Matching Products
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
                    Frequently Paired Uniforms
                  </h2>
                  <p className="text-sm text-slate-500 mt-1">
                    Medical scrubs, doctor coats, and clinical garments crafted with matching fabric standards.
                  </p>
                </div>
                <Link
                  to="/products"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1A175A] hover:underline shrink-0"
                >
                  <span>Explore All Products</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-6 items-stretch">
                {relatedProducts.slice(0, 4).map(rel => (
                  <ProductCard key={rel.id} product={rel} />
                ))}
              </div>
            </section>
          )}

        </div>
      </div>

      {/* Interactive Size Chart Modal */}
      {showSizeChart && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          onClick={() => setShowSizeChart(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-3xl w-full overflow-hidden shadow-2xl border border-slate-200 flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-white">
              <h3 className="text-lg sm:text-xl font-bold text-[#1A175A]">Size Chart</h3>
              <button
                type="button"
                onClick={() => setShowSizeChart(false)}
                aria-label="Close size chart"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 2-Tab Bar: Size Chart | How to Measure? */}
            <div className="grid grid-cols-2 border-b border-slate-200 text-sm font-bold">
              <button
                type="button"
                onClick={() => setSizeChartTab('chart')}
                className={`py-3.5 text-center transition-colors border-b-2 ${
                  sizeChartTab === 'chart'
                    ? 'bg-white text-[#1A175A] border-[#1A175A]'
                    : 'bg-slate-100 text-slate-600 border-transparent hover:text-[#1A175A]'
                }`}
              >
                Size Chart
              </button>
              <button
                type="button"
                onClick={() => setSizeChartTab('measure')}
                className={`py-3.5 text-center transition-colors border-b-2 ${
                  sizeChartTab === 'measure'
                    ? 'bg-white text-[#1A175A] border-[#1A175A]'
                    : 'bg-slate-100 text-slate-600 border-transparent hover:text-[#1A175A]'
                }`}
              >
                How to Measure?
              </button>
            </div>

            {/* Body */}
            <div className="overflow-y-auto flex-1">
              {sizeChartTab === 'chart' ? (
                <div>
                  {/* Sub-bar: Product / Garment Title + IN / CM Toggle */}
                  <div className="flex items-center justify-between px-6 py-3.5 bg-slate-50 border-b border-slate-200">
                    <span className="text-sm font-semibold text-slate-800 truncate pr-4">
                      {product?.name || 'ANR Medical Uniform'}
                    </span>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className={`text-xs font-bold ${measurementUnit === 'in' ? 'text-[#1A175A]' : 'text-slate-400'}`}>
                        IN
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={measurementUnit === 'cm'}
                        aria-label="Toggle between Inches and Centimeters"
                        onClick={() => setMeasurementUnit((u) => (u === 'in' ? 'cm' : 'in'))}
                        className="relative inline-flex h-6 w-12 items-center rounded-full bg-[#1A175A] transition-colors cursor-pointer focus:outline-none"
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                            measurementUnit === 'cm' ? 'translate-x-7' : 'translate-x-1'
                          }`}
                        />
                      </button>
                      <span className={`text-xs font-bold ${measurementUnit === 'cm' ? 'text-[#1A175A]' : 'text-slate-400'}`}>
                        CM
                      </span>
                    </div>
                  </div>

                  {/* Size Chart Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-center border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-white text-[#1A175A] font-bold">
                          <th className="py-3.5 px-4 border-r border-slate-100">Size</th>
                          <th className="py-3.5 px-4 border-r border-slate-100">Chest</th>
                          <th className="py-3.5 px-4 border-r border-slate-100">Shoulder</th>
                          <th className="py-3.5 px-4">Length</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-slate-700">
                        {SIZE_CHART_DATA.map((row) => (
                          <tr key={row.size} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-3.5 px-4 font-bold text-[#1A175A] border-r border-slate-100">{row.size}</td>
                            <td className="py-3.5 px-4 border-r border-slate-100 tabular-nums">
                              {formatMeasurement(row.chestIn, measurementUnit)}
                            </td>
                            <td className="py-3.5 px-4 border-r border-slate-100 tabular-nums">
                              {formatMeasurement(row.shoulderIn, measurementUnit)}
                            </td>
                            <td className="py-3.5 px-4 tabular-nums">
                              {formatMeasurement(row.lengthIn, measurementUnit)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                /* How to Measure? Tab */
                <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center p-6 sm:p-8 bg-white">
                  <div className="md:col-span-7 space-y-7">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2.5">
                        <span className="w-6 h-6 rounded-full bg-[#1A175A] text-white text-xs font-bold flex items-center justify-center shrink-0">
                          1
                        </span>
                        <h4 className="text-base font-bold text-[#1A175A]">Shoulder</h4>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-600 pl-8.5">
                        Measure from left shoulder end to the right shoulder end.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2.5">
                        <span className="w-6 h-6 rounded-full bg-[#1A175A] text-white text-xs font-bold flex items-center justify-center shrink-0">
                          2
                        </span>
                        <h4 className="text-base font-bold text-[#1A175A]">Chest</h4>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-600 pl-8.5">
                        Measure around the fullest part of your chest.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2.5">
                        <span className="w-6 h-6 rounded-full bg-[#1A175A] text-white text-xs font-bold flex items-center justify-center shrink-0">
                          3
                        </span>
                        <h4 className="text-base font-bold text-[#1A175A]">Length</h4>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-600 pl-8.5">
                        Measure from the highest point of your shoulder to the hip.
                      </p>
                    </div>
                  </div>

                  {/* Body Measurement Guide Illustration */}
                  <div className="md:col-span-5 flex items-center justify-center">
                    <img
                      src={howToMeasureImg}
                      alt="Body measurement guide showing shoulder, chest, and length lines"
                      loading="lazy"
                      decoding="async"
                      className="h-72 sm:h-80 w-auto object-contain select-none"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Disclaimer Banner */}
            <div className="bg-[#1A175A] text-white px-6 py-3.5 text-xs sm:text-sm font-medium">
              *All the measurements are body measurements and not garment measurements.
            </div>
          </div>
        </div>
      )}

      {/* Persistent Mobile Bottom Action Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 p-3 shadow-2xl flex items-center justify-between gap-3">
        <div>
          <div className="text-[10px] uppercase font-bold text-slate-400">Total</div>
          <div className="text-lg font-black text-[#1A175A]">₹{combinedTotal.toLocaleString()}</div>
        </div>
        <button
          type="button"
          onClick={handleAddToCart}
          className="flex-1 py-3 px-4 rounded-xl bg-[#1A175A] text-white font-bold text-xs flex items-center justify-center gap-2"
        >
          <ShoppingBag className="w-4 h-4 text-blue-200" />
          <span>
            Add to Cart{product?.hasTopBottomSizes ? ` • Top: ${selectedTopSize} / Bottom: ${selectedBottomSize}` : selectedSize ? ` • Size ${selectedSize}` : ''}
          </span>
        </button>
      </div>

      {/* Write a Review Modal */}
      {showReviewModal && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowReviewModal(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 sm:p-7 shadow-2xl border border-slate-200 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Write a Review</h3>
                <p className="text-xs text-slate-500 mt-0.5">Share your experience with this product.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowReviewModal(false)}
                aria-label="Close modal"
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleReviewSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Your Rating</label>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map(st => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setReviewForm(p => ({ ...p, rating: st }))}
                      className="p-0.5 cursor-pointer transition-transform hover:scale-110"
                    >
                      <Star
                        className={`w-6 h-6 ${
                          st <= reviewForm.rating
                            ? 'fill-amber-400 text-amber-400'
                            : 'fill-slate-200 text-slate-300'
                        }`}
                      />
                    </button>
                  ))}
                  <span className="text-xs font-semibold text-slate-600 ml-2">
                    {reviewForm.rating} / 5 Stars
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Your Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Dr. Aravind"
                  value={reviewForm.reviewerName}
                  onChange={e => setReviewForm(p => ({ ...p, reviewerName: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-[#1A175A] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Review Headline</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Comfortable scrub set with sharp embroidery"
                  value={reviewForm.title}
                  onChange={e => setReviewForm(p => ({ ...p, title: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-[#1A175A] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Your Review</label>
                <textarea
                  required
                  rows={4}
                  placeholder="How was the fabric, fit, and overall quality?"
                  value={reviewForm.comment}
                  onChange={e => setReviewForm(p => ({ ...p, comment: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-[#1A175A] focus:outline-none resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowReviewModal(false)}
                  className="px-4 py-2.5 rounded-full border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-600 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-full bg-[#1A175A] hover:bg-[#141247] text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
                >
                  Submit Review
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Share Product Modal */}
      {showShareModal && (() => {
        const shareUrl = typeof window !== 'undefined' ? window.location.href : '';
        const shareTitle = product?.name || 'ANR Hospital Uniforms';
        const shareText = `Check out ${shareTitle} (₹${singleItemTotal.toLocaleString()}) at ANR Hospital Uniforms`;
        const encodedUrl = encodeURIComponent(shareUrl);
        const encodedText = encodeURIComponent(`${shareText}\n${shareUrl}`);
        const whatsappUrl = `https://wa.me/?text=${encodedText}`;
        const mailtoUrl = `mailto:?subject=${encodeURIComponent(shareTitle)}&body=${encodedText}`;
        const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodedUrl}`;
        const linkedinUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`;

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs"
            onClick={() => setShowShareModal(false)}
          >
            <div
              className="relative bg-gradient-to-b from-[#faf9ff] via-white to-[#f4f1ff] rounded-[28px] max-w-lg w-full overflow-hidden shadow-2xl border border-indigo-200/80"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Curved Deep Navy-Indigo Header */}
              <div className="relative bg-gradient-to-br from-[#1A175A] via-[#2b2280] to-[#5b3ce6] px-6 pt-6 pb-9 text-white overflow-hidden">
                {/* Decorative paper-plane & soft glow */}
                <div className="absolute -right-6 -top-6 w-36 h-36 rounded-full bg-white/10 blur-xl pointer-events-none" />
                <svg
                  viewBox="0 0 120 70"
                  className="absolute right-12 bottom-1 w-24 h-14 text-indigo-200/35 pointer-events-none"
                  fill="none"
                >
                  <path
                    d="M4 58 C 28 62, 42 36, 26 32 C 14 29, 18 48, 46 44 C 70 40, 86 24, 108 10"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeDasharray="4 4"
                    strokeLinecap="round"
                  />
                  <path
                    d="M95 10 L114 6 L104 23 L100 15 Z"
                    fill="currentColor"
                  />
                </svg>

                {/* Close Button */}
                <button
                  type="button"
                  onClick={() => setShowShareModal(false)}
                  aria-label="Close share dialog"
                  className="absolute top-4 right-4 z-20 w-8 h-8 rounded-full bg-white text-[#1A175A] hover:bg-indigo-50 shadow-md flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>

                <div className="relative z-10 flex items-center gap-4 pr-10">
                  <div className="w-12 h-12 rounded-full bg-white/15 border border-white/25 backdrop-blur-md flex items-center justify-center shadow-inner shrink-0">
                    <Share2 className="w-5 h-5 text-white" />
                  </div>
                  <div className="pl-3 border-l border-white/25">
                    <h3 className="text-lg sm:text-xl font-black tracking-tight leading-tight">
                      Share This Product
                    </h3>
                    <p className="text-[11px] sm:text-xs text-indigo-100/90 mt-0.5 leading-snug">
                      Send to your friends, colleagues or share on social media.
                    </p>
                  </div>
                </div>

                {/* Curved bottom wave cutout */}
                <svg
                  viewBox="0 0 500 40"
                  preserveAspectRatio="none"
                  className="absolute bottom-0 left-0 w-full h-6 text-[#faf9ff] pointer-events-none"
                >
                  <path
                    d="M0,32 C140,4 320,42 500,8 L500,40 L0,40 Z"
                    fill="currentColor"
                  />
                </svg>
              </div>

              {/* Modal Body */}
              <div className="px-6 sm:px-7 pb-7 pt-3 space-y-5 relative z-10">
                {/* Product Preview Card */}
                <div className="flex items-center gap-4 p-3.5 rounded-2xl bg-white border border-indigo-100 shadow-sm">
                  <div className="relative w-24 h-28 rounded-xl overflow-hidden bg-slate-50 border border-slate-100 shrink-0">
                    <ProductImage
                      src={galleryImages?.[0] || product?.image}
                      alt={shareTitle}
                      containerClassName="w-full h-full"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-1.5 left-1.5 w-5 h-5 rounded-full bg-gradient-to-br from-[#1A175A] to-[#5b3ce6] text-white flex items-center justify-center shadow-xs">
                      <Sparkles className="w-2.5 h-2.5" />
                    </span>
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    {product?.category && (
                      <span className="inline-block px-2.5 py-0.5 rounded-full bg-indigo-100/80 text-[#1A175A] text-[10px] font-extrabold uppercase tracking-wider truncate max-w-full">
                        {product.category}
                      </span>
                    )}
                    <h4 className="text-sm sm:text-base font-black text-slate-900 truncate">
                      {shareTitle}
                    </h4>
                    <p className="text-lg font-black text-[#1A175A] leading-none">
                      ₹{singleItemTotal.toLocaleString()}
                    </p>
                    <div className="flex items-center gap-1.5 pt-0.5">
                      <span className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((st) => (
                          <Star
                            key={st}
                            className={`w-3 h-3 ${
                              st <= Math.round(Number(displayRating))
                                ? 'fill-amber-400 text-amber-400'
                                : 'fill-slate-200 text-slate-200'
                            }`}
                          />
                        ))}
                      </span>
                      <span className="text-[11px] font-bold text-slate-800">{displayRating}</span>
                      <span className="text-[11px] text-slate-500">({displayReviewCount} Reviews)</span>
                    </div>
                  </div>
                </div>

                {/* 5-Tile Share Action Strip */}
                <div className="grid grid-cols-5 gap-2">
                  {/* WhatsApp */}
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group rounded-2xl bg-white border border-emerald-200 hover:border-emerald-400 shadow-xs hover:shadow-md p-2.5 flex flex-col items-center justify-center gap-1.5 transition-all"
                  >
                    <span className="w-9 h-9 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform">
                      <MessageSquare className="w-4 h-4 fill-white/20" />
                    </span>
                    <span className="text-[10px] font-bold text-slate-800 truncate max-w-full">WhatsApp</span>
                  </a>

                  {/* Email */}
                  <a
                    href={mailtoUrl}
                    className="group rounded-2xl bg-white border border-slate-200 hover:border-blue-300 shadow-xs hover:shadow-md p-2.5 flex flex-col items-center justify-center gap-1.5 transition-all"
                  >
                    <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform">
                      <Mail className="w-4 h-4" />
                    </span>
                    <span className="text-[10px] font-bold text-slate-800 truncate max-w-full">Email</span>
                  </a>

                  {/* Share on X */}
                  <a
                    href={twitterUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group rounded-2xl bg-white border border-slate-200 hover:border-slate-400 shadow-xs hover:shadow-md p-2.5 flex flex-col items-center justify-center gap-1.5 transition-all"
                  >
                    <span className="w-9 h-9 rounded-full bg-slate-900 text-white font-black text-sm flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform">
                      𝕏
                    </span>
                    <span className="text-[10px] font-bold text-slate-800 truncate max-w-full">Share on X</span>
                  </a>

                  {/* Copy Link */}
                  <button
                    type="button"
                    onClick={handleCopyShareLink}
                    className="group rounded-2xl bg-white border border-slate-200 hover:border-indigo-300 shadow-xs hover:shadow-md p-2.5 flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer"
                  >
                    <span className="w-9 h-9 rounded-full bg-indigo-50 text-[#5b3ce6] flex items-center justify-center group-hover:scale-105 transition-transform">
                      {copiedShareLink ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    </span>
                    <span className="text-[10px] font-bold text-slate-800 truncate max-w-full">
                      {copiedShareLink ? 'Copied!' : 'Copy Link'}
                    </span>
                  </button>

                  {/* More (Native Share or LinkedIn) */}
                  {typeof navigator !== 'undefined' && navigator.share ? (
                    <button
                      type="button"
                      onClick={handleNativeShare}
                      className="group rounded-2xl bg-white border border-slate-200 hover:border-indigo-300 shadow-xs hover:shadow-md p-2.5 flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer"
                    >
                      <span className="w-9 h-9 rounded-full bg-slate-100 text-slate-700 font-black text-sm flex items-center justify-center group-hover:scale-105 transition-transform">
                        •••
                      </span>
                      <span className="text-[10px] font-bold text-slate-800 truncate max-w-full">More</span>
                    </button>
                  ) : (
                    <a
                      href={linkedinUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group rounded-2xl bg-white border border-slate-200 hover:border-indigo-300 shadow-xs hover:shadow-md p-2.5 flex flex-col items-center justify-center gap-1.5 transition-all"
                    >
                      <span className="w-9 h-9 rounded-full bg-slate-100 text-[#1A175A] font-black text-xs flex items-center justify-center group-hover:scale-105 transition-transform">
                        in
                      </span>
                      <span className="text-[10px] font-bold text-slate-800 truncate max-w-full">LinkedIn</span>
                    </a>
                  )}
                </div>

                {/* Direct Product Link Card */}
                <div className="rounded-2xl bg-white border border-indigo-100 p-3 shadow-xs flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-indigo-50 text-[#5b3ce6] flex items-center justify-center shrink-0">
                    <ExternalLink className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <label className="block text-xs font-extrabold text-slate-900">
                      Direct Product Link
                    </label>
                    <input
                      type="text"
                      readOnly
                      value={shareUrl}
                      onClick={(e) => e.currentTarget.select()}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50/80 text-[11px] text-slate-600 font-mono truncate focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyShareLink}
                    className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer shrink-0 shadow-sm ${
                      copiedShareLink
                        ? 'bg-emerald-600 text-white'
                        : 'bg-gradient-to-r from-[#1A175A] to-[#5b3ce6] hover:opacity-95 text-white'
                    }`}
                  >
                    {copiedShareLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedShareLink ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                {/* Footer Badge */}
                <div className="flex items-center justify-center gap-3 pt-1">
                  <span className="h-px flex-1 bg-indigo-200/70" />
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#1A175A]">
                    <span className="w-4 h-4 rounded-full bg-indigo-100 text-[#5b3ce6] flex items-center justify-center">
                      <Check className="w-2.5 h-2.5" />
                    </span>
                    Share made easy!
                  </span>
                  <span className="h-px flex-1 bg-indigo-200/70" />
                </div>
              </div>
            </div>
          </div>
        );
      })()}

    </Layout>
  );
};

export default ProductDetailPage;