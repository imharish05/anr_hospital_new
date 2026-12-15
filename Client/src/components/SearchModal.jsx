import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCart, formatColorLabel } from '../context/CartContext';
import { fetchProducts, normalizeColorOption } from '../services/api';
import { SearchItemSkeleton } from './SkeletonLoaders';
import ProductImage from './ProductImage';
import {
  Search,
  X,
  AlertCircle,
  RefreshCw,
  ChevronRight
} from 'lucide-react';

const SearchModal = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const { addToCart, searchQuery, setSearchQuery } = useCart();
  const [productsList, setProductsList] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [searchError, setSearchError] = useState('');
  const [addedProductId, setAddedProductId] = useState(null);
  const inputRef = useRef(null);

  const loadCatalog = useCallback(async (forceRefresh = false) => {
    setLoadingProducts(true);
    setSearchError('');
    try {
      const liveProducts = await fetchProducts(forceRefresh ? { forceRefresh: true } : undefined);
      setProductsList(Array.isArray(liveProducts) ? liveProducts : []);
    } catch (err) {
      setSearchError(err?.message || 'Unable to load catalog right now.');
      setProductsList([]);
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  // Fetch dynamic categories tree and live products from backend
  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  // Autofocus input on open and lock body scroll
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      setTimeout(() => inputRef.current?.focus(), 50);
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Filter products based on searchQuery
  const filteredProducts = useMemo(() => {
    const q = (searchQuery || '').trim().toLowerCase();

    return productsList.filter((product) => {
      if (!q) return true;

      // Text match across fields + variants
      const nameMatch = product.name?.toLowerCase().includes(q);
      const catMatch = String(product.category || '').toLowerCase().includes(q);
      const subCatMatch = String(product.subCategory || product.subcategory?.name || '').toLowerCase().includes(q);
      const skuMatch = product.sku?.toLowerCase().includes(q);
      const overviewMatch = String(product.overview || product.description || product.shortDescription || '').toLowerCase().includes(q);
      const tagsMatch = String(product.tags || '').toLowerCase().includes(q);
      const variantMatch = Array.isArray(product.variants) && product.variants.some((v) => {
        if (String(v.sku || '').toLowerCase().includes(q)) return true;
        const attrs = v.attributes && typeof v.attributes === 'object' ? Object.values(v.attributes) : [];
        return attrs.some((val) => String(val || '').toLowerCase().includes(q));
      });

      return nameMatch || catMatch || subCatMatch || skuMatch || overviewMatch || tagsMatch || variantMatch;
    });
  }, [productsList, searchQuery]);

  const handleAddToCart = (product, e) => {
    e.stopPropagation();
    const defaultColor = formatColorLabel(normalizeColorOption(product.colors?.[0]) || 'Navy Blue');
    addToCart(product, defaultColor, product.sizes?.[0] || "M");
    setAddedProductId(product.id);
    setTimeout(() => setAddedProductId(null), 1500);
  };

  const handleSelectProduct = (product) => {
    onClose();
    if (product?.slug || product?.id) {
      navigate(`/product/${product.slug || product.id}`);
    } else {
      navigate('/products');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm transition-opacity duration-300"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Dialog Card */}
      <div
        className="relative w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto z-10 flex flex-col max-h-[85vh] animate-in fade-in zoom-in-95 duration-200"
        role="dialog"
        aria-modal="true"
        aria-label="Search Products"
      >
        {/* Header Search Input Bar */}
        <div className="p-4 bg-white text-slate-900 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search scrubs, lab coats, colours..."
                className="w-full h-11 bg-white text-slate-900 placeholder-slate-400 pl-10 pr-9 rounded-xl text-sm border border-slate-300 hover:border-slate-400 focus:outline-none focus:border-[#1A175A] focus:ring-2 focus:ring-[#1A175A]/15 transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors focus:outline-none cursor-pointer"
              aria-label="Close search"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Body: Compact & Professional Products List */}
        <div className="flex-1 max-h-[58vh] overflow-y-auto p-3 sm:p-4 bg-slate-50 [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-300 [&::-webkit-scrollbar-track]:bg-transparent">
          {loadingProducts ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <SearchItemSkeleton key={i} />
              ))}
            </div>
          ) : searchError ? (
            <div className="text-center py-10 px-4 bg-white rounded-xl border border-red-200">
              <AlertCircle className="w-8 h-8 text-red-500 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-slate-800 mb-1">
                Unable to load catalog
              </h3>
              <p className="text-xs text-slate-500 mb-3 max-w-md mx-auto">
                {searchError}
              </p>
              <button
                type="button"
                onClick={() => loadCatalog(true)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#1A175A] text-white text-xs font-bold hover:bg-blue-900 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry Search Catalog
              </button>
            </div>
          ) : filteredProducts.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {filteredProducts.map((product) => {
                const isAdded = addedProductId === product.id;
                return (
                  <div
                    key={product.id}
                    onClick={() => handleSelectProduct(product)}
                    className="group bg-white rounded-xl border border-slate-200 p-2.5 hover:border-[#1A175A]/40 hover:shadow-md transition-all cursor-pointer flex items-center gap-3"
                  >
                    {/* Small Product Thumbnail */}
                    <div className="w-16 h-16 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 flex-shrink-0 relative">
                      <ProductImage
                        src={product.image}
                        width={160}
                        alt={product.name}
                        fallbackLabel=""
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        containerClassName="w-full h-full"
                      />
                      {product.badge && (
                        <span className="absolute bottom-0 inset-x-0 bg-[#1A175A]/85 text-white text-[8px] font-bold text-center py-0.5 truncate">
                          {product.badge}
                        </span>
                      )}
                    </div>

                    {/* Product Details */}
                    <div className="flex-1 min-w-0">
                      <span className="text-[10px] font-bold text-blue-700 uppercase tracking-wider block truncate">
                        {product.category}
                      </span>
                      <h4 className="text-xs font-bold text-slate-900 group-hover:text-[#1A175A] transition-colors truncate">
                        {product.name}
                      </h4>
                      <div className="flex items-baseline gap-1.5 mt-0.5">
                        <span className="text-xs font-black text-[#1A175A]">
                          ₹{typeof product.price === 'number' ? product.price.toLocaleString('en-IN') : product.price}
                        </span>
                        {product.originalPrice && (
                          <span className="text-[10px] text-slate-400 line-through">
                            ₹{typeof product.originalPrice === 'number' ? product.originalPrice.toLocaleString('en-IN') : product.originalPrice}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* View Product Indicator */}
                    <div
                      className="p-2 rounded-lg text-xs font-bold text-slate-400 group-hover:text-[#1A175A] group-hover:bg-slate-100 transition-all flex-shrink-0 flex items-center gap-1"
                      title="View Product Details"
                    >
                      <span className="text-[11px] font-semibold hidden sm:inline">View</span>
                      <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#1A175A] transition-colors" />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Empty State */
            <div className="text-center py-10 px-4 bg-white rounded-xl border border-dashed border-slate-300">
              <Search className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-slate-800 mb-1">
                No matching garments found
              </h3>
              <p className="text-xs text-slate-500 mb-3">
                No results for "{searchQuery}". Try searching for scrubs, aprons, underscrubs, or patient wear.
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="px-4 py-1.5 rounded-lg bg-[#1A175A] text-white text-xs font-bold hover:bg-blue-900 transition-colors"
              >
                Clear Search
              </button>
            </div>
          )}
        </div>

        {/* Minimal Professional Footer */}
        <div className="px-4 py-2.5 bg-white border-t border-slate-200 text-xs text-slate-500 flex items-center justify-between gap-3">
          <span className="text-[11px] font-medium">
            Showing <strong className="text-slate-700">{filteredProducts.length}</strong> items
          </span>
          <div className="flex items-center gap-3">
            <Link
              to={searchQuery.trim() ? `/products?q=${encodeURIComponent(searchQuery.trim())}` : '/products'}
              onClick={onClose}
              className="text-[11px] font-bold text-[#1A175A] hover:underline whitespace-nowrap"
            >
              Browse Full Catalog →
            </Link>
            <span className="text-[11px] hidden sm:inline">
              Press <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-[10px] font-mono">ESC</kbd> to close
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SearchModal;
