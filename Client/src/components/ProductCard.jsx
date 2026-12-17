import React from 'react';
import { Link } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { Star, Eye, Heart, BadgePercent } from 'lucide-react';
import ProductImage from './ProductImage';
import { normalizeColorOption, sizedImage } from '../services/api';

const SIZES = ["S", "M", "L", "XL", "2XL"];
const EMPTY_COLORS = [];

/**
 * `preferredColors` and `showTaxNote` are opt-in extras used by the shop page:
 * the card opens on the colour the shopper filtered by, and shows the tax note.
 * Without them the card renders exactly as before.
 */
const ProductCard = ({ product, preferredColors = EMPTY_COLORS }) => {
  const { addToWishlist, removeFromWishlist, isInWishlist } = useCart();
  const isLiked = Boolean(product?.id != null && isInWishlist(product.id));

  // second photo: product.hoverImage, or product.images?.[1]
  const altImage = product.hoverImage || product.images?.[1] || null;

  const allColors = (product.colors || []).map(normalizeColorOption).filter(Boolean);
  const preferredIdx = preferredColors.length
    ? allColors.findIndex((c) =>
        preferredColors.some((want) => {
          const w = String(want || '').toLowerCase();
          const name = String(c.name || '').toLowerCase();
          return w && (name === w || name.includes(w) || String(c.hex || '').toLowerCase() === w);
        })
      )
    : -1;
  const pickedIdx = preferredIdx >= 0 ? preferredIdx : 0;
  const safeColorIdx = pickedIdx < allColors.length ? pickedIdx : 0;
  const activeColor = allColors[safeColorIdx] || { name: 'Navy Blue', hex: '#1A175A', image: '' };
  const availableSizes = Array.isArray(product.sizes) && product.sizes.length > 0 ? product.sizes : SIZES;
  const savings = product.originalPrice ? product.originalPrice - product.price : 0;
  const displayImage = (safeColorIdx > 0 && activeColor.image) ? activeColor.image : product.image;

  const productLink = `/product/${product.slug || product.id}${activeColor?.hex ? `?color=${encodeURIComponent(activeColor.hex)}` : ''}`;

  const handleWishlist = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!product?.id) return;
    if (isLiked) {
      removeFromWishlist(product.id);
    } else {
      addToWishlist(product);
    }
  };

  return (
    <article className="group relative flex h-full flex-col rounded-xl sm:rounded-2xl bg-white p-2.5 sm:p-3 shadow-sm ring-1 ring-slate-900/5 transition-[transform,box-shadow] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-1 hover:shadow-xl hover:shadow-[#1A175A]/10">
      {/* ---------- Image (clicking opens Product Detail Page) ---------- */}
      <div className="relative aspect-[4/5] overflow-hidden rounded-lg sm:rounded-xl bg-white">
        <Link
          to={productLink}
          className="absolute inset-0 block h-full w-full cursor-pointer"
          aria-label={`View details of ${product.name}`}
        >
          {/* primary */}
          <ProductImage
            src={displayImage}
            width={640}
            alt={product.name}
            fallbackLabel="No product image"
            containerClassName={`absolute inset-0 h-full w-full bg-white ${
              altImage ? 'opacity-100 [@media(hover:hover)]:group-hover:opacity-0' : ''
            }`}
            className={`absolute inset-0 h-full w-full object-contain object-center p-2 transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              altImage ? '[@media(hover:hover)]:group-hover:opacity-0' : 'group-hover:scale-[1.04]'
            }`}
          />
          {/* secondary / hover view */}
          {altImage && (
            <img
              src={sizedImage(altImage, 640)}
              alt={`${product.name} – hover view`}
              loading="lazy"
              decoding="async"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
              className="absolute inset-0 h-full w-full scale-105 bg-[#F5F6FA] object-contain object-center opacity-0 transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] [@media(hover:hover)]:group-hover:scale-100 [@media(hover:hover)]:group-hover:opacity-100"
            />
          )}

          {/* soft vignette so overlays always read on primary */}
          <div
            className={`pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/15 via-transparent to-slate-950/5 transition-opacity duration-300 ${
              altImage ? '[@media(hover:hover)]:group-hover:opacity-0' : ''
            }`}
          />
        </Link>

        {/* Badge */}
        {product.badge && (
          <span
            className={`pointer-events-none absolute left-2 top-2 sm:left-3 sm:top-3 z-10 rounded-full bg-white/95 px-2 py-0.5 sm:px-2.5 sm:py-1 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-[#1A175A] shadow-sm transition-opacity duration-200 ${
              altImage ? '[@media(hover:hover)]:group-hover:opacity-0' : ''
            }`}
          >
            {product.badge}
          </span>
        )}

        {/* Wishlist */}
        <button
          type="button"
          onClick={handleWishlist}
          aria-label={isLiked ? 'Remove from wishlist' : 'Add to wishlist'}
          aria-pressed={isLiked}
          className={`absolute right-2 top-2 sm:right-3 sm:top-3 z-10 grid h-7 w-7 sm:h-8 sm:w-8 place-items-center rounded-full shadow-sm transition-transform duration-150 ${
            isLiked
              ? 'scale-105 bg-rose-50 text-rose-600'
              : 'bg-white/95 text-slate-600 hover:scale-110 hover:text-rose-500'
          }`}
        >
          <Heart className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${isLiked ? 'fill-rose-500 text-rose-500' : ''}`} />
        </button>

        {/* Discount */}
        {product.discount && (
          <span
            className={`pointer-events-none absolute bottom-2 left-2 sm:bottom-3 sm:left-3 z-10 inline-flex items-center gap-0.5 sm:gap-1 rounded-full bg-emerald-500 px-1.5 sm:px-2.5 py-0.5 text-[9px] sm:text-[10px] font-bold text-white shadow-md transition-opacity duration-300 ${
              altImage ? '[@media(hover:hover)]:group-hover:opacity-0' : ''
            }`}
          >
            <BadgePercent className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
            {product.discount}
          </span>
        )}

        {/* Photo indicator dots */}
        {altImage && (
          <div className="pointer-events-none absolute bottom-2 right-2 sm:bottom-3 sm:right-3 z-10 flex items-center gap-1" aria-hidden="true">
            <span className="h-1.5 w-3.5 rounded-full bg-white shadow transition-all duration-300 [@media(hover:hover)]:group-hover:w-1.5 [@media(hover:hover)]:group-hover:opacity-60" />
            <span className="h-1.5 w-1.5 rounded-full bg-white opacity-60 shadow transition-all duration-300 [@media(hover:hover)]:group-hover:w-3.5 [@media(hover:hover)]:group-hover:opacity-100" />
          </div>
        )}
      </div>

      {/* ---------- Details ---------- */}
      <div className="flex flex-1 flex-col pt-2.5 sm:pt-3.5 pb-1 sm:pb-1.5">
        {/* category + rating */}
        <div className="flex items-center justify-between gap-1.5 sm:gap-2">
          <span className="truncate text-[9px] sm:text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            {product.category}
          </span>
          {Number(product.rating) > 0 ? (
            <span className="inline-flex flex-none items-center gap-0.5 sm:gap-1 rounded-full bg-blue-50 px-1.5 sm:px-2 py-0.5 text-[9px] sm:text-[10px] font-bold text-[#1A175A]">
              <Star className="h-2.5 w-2.5 fill-[#1A175A] text-[#1A175A]" />
              {product.rating}
              {Number(product.reviews) > 0 ? <span className="font-medium text-blue-700/70 hidden min-[420px]:inline">({product.reviews})</span> : null}
            </span>
          ) : null}
        </div>

        {/* title */}
        <h3 className="mt-1 sm:mt-1.5 line-clamp-2 min-h-[2rem] sm:min-h-[2.4rem] text-xs sm:text-[14px] font-bold leading-tight sm:leading-snug text-slate-900 transition-colors group-hover:text-[#1A175A]">
          <Link to={productLink} className="hover:underline">
            {product.name}
          </Link>
        </h3>

        {/* price */}
        <div className="mt-1.5 sm:mt-2.5 flex flex-wrap items-baseline gap-x-1.5 sm:gap-x-2 gap-y-0.5">
          <span className="text-base sm:text-xl font-black tracking-tight text-[#1A175A]">
            ₹{product.price.toLocaleString()}
          </span>
          {product.originalPrice && (
            <span className="text-[10px] sm:text-xs font-medium text-slate-400 line-through">
              ₹{product.originalPrice.toLocaleString()}
            </span>
          )}
          {savings > 0 && (
            <span className="text-[9px] sm:text-[10px] font-semibold text-emerald-600 block sm:inline">
              Save ₹{savings.toLocaleString()}
            </span>
          )}
        </div>

        {/* Available Variants Summary: overlapping color swatches + count & sizes */}
        <div className="mt-2.5 sm:mt-3 pt-2 sm:pt-2.5 border-t border-slate-100 flex items-center gap-2 min-w-0">
          {allColors.length > 0 && (
            <div className="flex items-center -space-x-1.5 flex-shrink-0" aria-hidden="true">
              {allColors.slice(0, 4).map((colorObj, idx) => (
                <span
                  key={`${colorObj.name}-${idx}`}
                  title={colorObj.name}
                  className="h-5 w-5 rounded-full ring-2 ring-white border border-slate-900/10"
                  style={{ backgroundColor: colorObj.hex }}
                />
              ))}
            </div>
          )}
          <span
            className="text-[11px] sm:text-xs font-medium text-slate-500 truncate"
            title={`Available sizes: ${availableSizes.join(', ')}`}
          >
            {allColors.length > 0
              ? `${allColors.length} ${allColors.length === 1 ? 'colour' : 'colours'} · `
              : ''}
            {availableSizes.length} {availableSizes.length === 1 ? 'size' : 'sizes'} available
          </span>
        </div>

        {/* View Product Button */}
        <div className="mt-auto pt-3 sm:pt-3.5">
          <Link
            to={productLink}
            className="flex w-full items-center justify-center gap-1.5 sm:gap-2 rounded-lg sm:rounded-xl px-2 py-2 sm:py-2.5 text-xs sm:text-[13px] font-bold text-white bg-[#1A175A] shadow-md shadow-[#1A175A]/20 transition-all duration-200 hover:bg-[#282479] hover:shadow-lg hover:shadow-[#1A175A]/25 active:scale-[0.98]"
          >
            <Eye className="h-3.5 w-3.5 sm:h-4 sm:w-4 flex-none" />
            <span>View Product</span>
          </Link>
        </div>
      </div>
    </article>
  );
};

export default ProductCard;
