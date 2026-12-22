import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout';
import { useCart, formatColorLabel } from '../context/CartContext';
import { Heart, ShoppingBag, Trash2, ArrowRight, Loader2, ChevronRight } from 'lucide-react';
import ProductImage from '../components/ProductImage';
import { AnimatedText, ScrollReveal } from '../components/MotionPrimitives';
import abstractBg from '../assets/abstract-bg.jpg';

const WISHLIST_BATCH_SIZE = 10;

const WishlistPage = () => {
  const { wishlistItems, removeFromWishlist, addToCart } = useCart();
  const [visibleCount, setVisibleCount] = useState(WISHLIST_BATCH_SIZE);
  const loadMoreRef = useRef(null);

  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || visibleCount >= wishlistItems.length || typeof IntersectionObserver === 'undefined') {
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(wishlistItems.length, prev + WISHLIST_BATCH_SIZE));
        }
      },
      { rootMargin: '140px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [visibleCount, wishlistItems.length]);

  const handleMoveToCart = (product) => {
    const fallbackColor = product.color || product.colors?.[0];
    const fallbackSize =
      product.size || (Array.isArray(product.sizes) && product.sizes[0]) || 'M';
    addToCart(product, formatColorLabel(fallbackColor), fallbackSize);
    removeFromWishlist(product.id);
  };

  return (
    <Layout>
      {/* Page Header (matches ProductsPage) */}
      <section className="bg-slate-50 border-b border-slate-200/80">
        <div className="w-full max-w-[1640px] mx-auto px-3 sm:px-6 xl:px-8 pt-6 sm:pt-8 pb-6 sm:pb-8">
          <nav aria-label="Breadcrumb" className="flex items-center flex-wrap gap-1.5 text-sm text-slate-500">
            <Link to="/" className="hover:text-[#1A175A] transition-colors">Home</Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
            <span className="font-semibold text-[#1A175A]">Wishlist</span>
          </nav>

          <div className="mt-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-blue-700">
                Healthcare Wardrobe
              </p>
              <div className="flex items-center gap-3 mt-2">
                <AnimatedText
                  as="h1"
                  mode="words"
                  immediate
                  className="text-3xl sm:text-4xl font-bold tracking-tight text-[#1A175A] block"
                >
                  Your Wishlist
                </AnimatedText>
                {wishlistItems.length > 0 && (
                  <span className="text-xs font-bold text-[#1A175A] bg-white border border-slate-200 px-3 py-1 rounded-full shadow-2xs">
                    {wishlistItems.length} {wishlistItems.length === 1 ? 'Item' : 'Items'}
                  </span>
                )}
              </div>
            </div>

            <Link
              to="/products"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-300 text-xs sm:text-sm font-semibold text-[#1A175A] hover:bg-[#1A175A] hover:text-white hover:border-[#1A175A] transition-colors shadow-2xs self-start sm:self-auto"
            >
              <span>Continue Shopping</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      <section
        className="bg-[#F8FAFC] py-6 sm:py-8 pb-14 sm:pb-20 min-h-[55vh]"
        style={{
          backgroundImage: `linear-gradient(rgba(248, 250, 252, 0.25), rgba(248, 250, 252, 0.25)), url(${abstractBg})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundAttachment: 'fixed',
        }}
      >
        <div className="w-full max-w-[1640px] mx-auto px-3 sm:px-6 xl:px-8">

          {wishlistItems.length === 0 ? (
            <div className="bg-white rounded-3xl p-12 text-center max-w-md mx-auto border border-slate-200 shadow-sm space-y-4">
              <div className="w-16 h-16 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center mx-auto">
                <Heart className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-black text-slate-900">Your Wishlist is Empty</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
               Save your favourite products to your wishlist and shop them later.
              </p>
              <Link
                to="/products"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#1A175A] hover:bg-[#141247] text-white text-xs font-bold shadow-md transition-all"
              >
                <span>Browse Collections</span>
                <ArrowRight className="w-4 h-4 text-blue-200" />
              </Link>
            </div>
          ) : (
            <>
              <ScrollReveal staggerChildren staggerMs={40} immediate triggerKey={visibleCount} className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-x-2.5 sm:gap-x-5 gap-y-3.5 sm:gap-y-7">
                {wishlistItems.slice(0, visibleCount).map((item) => (
                <div
                  key={item.id}
                  className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col justify-between"
                >
                  <div className="relative aspect-[4/5] bg-slate-100 overflow-hidden group">
                    <Link to={`/product/${item.slug || item.id}`} className="block w-full h-full">
                      <ProductImage
                        src={item.image}
                        width={520}
                        alt={item.name}
                        containerClassName="w-full h-full bg-slate-100"
                        className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                      />
                    </Link>
                    <button
                      type="button"
                      onClick={() => removeFromWishlist(item.id)}
                      className="absolute top-2.5 right-2.5 z-10 p-1.5 rounded-full bg-white/95 text-rose-600 shadow-sm hover:bg-rose-600 hover:text-white transition-colors cursor-pointer"
                      aria-label={`Remove ${item.name} from wishlist`}
                      title="Remove from wishlist"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
                        {item.category || 'Medical Apparel'}
                      </div>
                      <h4 className="text-xs font-bold text-slate-900 line-clamp-2 mt-0.5 leading-snug">
                        {item.name}
                      </h4>
                      {(item.color || item.size) && (
                        <div className="flex flex-wrap items-center gap-1 mt-1.5">
                          {item.color && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-semibold">
                              {formatColorLabel(item.color)}
                            </span>
                          )}
                          {item.size && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-semibold">
                              Size: {item.size}
                            </span>
                          )}
                        </div>
                      )}
                      <div className="text-sm font-black text-[#1A175A] mt-1.5">
                        ₹{Number(item.price || 0).toLocaleString()}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 space-y-1.5">
                      <button
                        type="button"
                        onClick={() => handleMoveToCart(item)}
                        className="w-full py-2 px-3 rounded-xl bg-[#1A175A] hover:bg-[#141247] text-white text-xs font-bold shadow-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <ShoppingBag className="w-3.5 h-3.5 text-blue-200" />
                        <span>Move to Cart</span>
                      </button>

                      <Link
                        to={`/product/${item.slug || item.id}`}
                        className="block text-center text-[11px] text-slate-500 hover:text-[#1A175A] font-semibold py-0.5"
                      >
                        View Full Details
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
              </ScrollReveal>

              {visibleCount < wishlistItems.length && (
                <div ref={loadMoreRef} className="pt-6 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => Math.min(wishlistItems.length, prev + WISHLIST_BATCH_SIZE))}
                    className="px-6 py-2.5 rounded-full bg-white border border-slate-200 hover:border-[#1A175A] text-xs font-bold text-[#1A175A] shadow-xs inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Loading more ({wishlistItems.length - visibleCount} remaining)</span>
                  </button>
                </div>
              )}
            </>
          )}

        </div>
      </section>
    </Layout>
  );
};

export default WishlistPage;