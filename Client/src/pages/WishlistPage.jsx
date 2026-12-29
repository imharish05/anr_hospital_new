import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout';
import { useCart, formatColorLabel } from '../context/CartContext';
import { Heart, ShoppingBag, Trash2, ArrowRight, Loader2, Pencil } from 'lucide-react';
import ProductImage from '../components/ProductImage';
import { ScrollReveal } from '../components/MotionPrimitives';
import { Editor } from '../components/CartVariant';

import { fetchProductBySlug } from '../services/api';
import { wishlistOptions, remainingStock } from '../utils/wishlist.js';

const WISHLIST_BATCH_SIZE = 10;

function WishlistCard({ saved }) {
  const { cartItems, addToCart, removeFromWishlist, updateWishlistOption } = useCart();
  const [live, setLive] = useState();
  const [editing,setEditing] = useState(false);
  const [selected, setSelected] = useState(saved.variantId?.toString());
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const request = useRef(0);
  const cart = useRef(cartItems);
  cart.current = cartItems;

  const refresh = React.useCallback(async () => {
    const version = ++request.current;
    setFailed(false);
    try {
      const data = await fetchProductBySlug(saved.id);
      if (version !== request.current) return;
      const current = String(data?.id) === String(saved.id) ? data : null;
      setLive(current);
      return current;
    } catch {
      if (version === request.current) {
        setLive(null);
        setFailed(true);
      }
    }
  }, [saved.id]);

  useEffect(() => {
    refresh();
    window.addEventListener('focus', refresh);
    return () => {
      request.current++;
      window.removeEventListener('focus', refresh);
    };
  }, [refresh]);

  const item = live || saved;
  const options = React.useMemo(() => wishlistOptions(live), [live]);
  const preferred = options.find(o => (!saved.size || saved.size === o.size) &&
    (!saved.color || formatColorLabel(saved.color) === o.color) && o.product.stock > 0);
  const choice = selected ? options.find(o => o.key === selected) : preferred || options[0];
  const selectionMissing = !choice && options.length > 0;
  const details = (item.slug || item.id) + (choice?.product.variantId ? `?variant=${choice.key}` : '');
  const needsDetails = live && !live.variants.length && (live.hasTopBottomSizes ||
    live.colors.length > 1 || live.sizes.length > 1 || live.pockets.length || live.customOptions.length);
  const available = choice && remainingStock(cartItems, choice.product) > 0;
  const status = failed ? 'Could not check availability' : live === undefined ? 'Checking availability...'
    : !live ? 'Unavailable' : !choice ? 'Saved option unavailable'
    : !(choice.product.stock > 0) ? 'Out of stock' : !available ? 'All available units in cart' : 'In stock';

  async function move() {
    if (!available || busy) return;
    setBusy(true);
    setNotice('');
    setSelected(choice.key);
    const fresh = wishlistOptions(await refresh()).find(o => o.key === choice.key);
    setBusy(false);
    if (!fresh || !(remainingStock(cart.current, fresh.product) > 0)) return;
    if (fresh.product.price !== choice.product.price || fresh.label !== choice.label) {
      setNotice('Product updated. Review the details and try again.');
      return;
    }
    addToCart(fresh.product, fresh.color, fresh.size, 1, null, fresh.pocket);
    removeFromWishlist(saved.id);
  }

  return (
    <div
      className="min-w-0 bg-white flex flex-col justify-between"
    >
      <div className="relative aspect-[4/5] rounded-xl bg-slate-100 overflow-hidden group">
        <Link to={`/product/${details}`} className="block w-full h-full">
          <ProductImage
            src={choice?.product.image || item.image}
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

      <div className="py-3 space-y-2.5 flex-1 flex flex-col justify-between">
        <div>
          <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
            {item.category || 'Medical Apparel'}
          </div>
          <h4 className="text-sm font-semibold text-slate-900 line-clamp-2 mt-1 leading-5 min-h-10">
            {item.name}
          </h4>
          <div className="mt-1 flex min-h-10 items-center gap-1 text-xs text-slate-600">
            <span className="min-w-0 break-words">{choice ? [choice.color !== 'Default' && choice.color, choice.size !== 'Standard' && 'Size '+choice.size, choice.pocket].filter(Boolean).join(' \u00b7 ') : ''}</span>
            {(options.length > 1 || selectionMissing) && <button type="button" aria-label="Edit selection" title="Edit selection" aria-haspopup="dialog" disabled={busy}
              className="grid size-9 shrink-0 place-items-center rounded-full text-[#1a175a] hover:bg-indigo-50"
              onClick={()=>setEditing(true)}><Pencil size={15}/></button>}
          </div>
          {editing && <Editor item={{...item,quantity:1,variantId:choice?.product.variantId ?? options[0]?.product.variantId}}
            close={()=>setEditing(false)} onChoose={option=>{
              updateWishlistOption(saved.id, option);
              setSelected(option.key);
              setNotice('');
              refresh();
            }}/>}
          {choice && <>
            <div className="text-sm font-black text-[#1A175A] mt-1.5">&#8377;{Number(choice.product.price).toLocaleString('en-IN')}</div>
          </>}
          <p role="status" className={`mt-1 text-xs font-semibold ${available ? 'text-emerald-700' : 'text-slate-600'}`}>{status}</p>
          {notice && <p role="alert" className="mt-1 text-xs text-amber-800">{notice}</p>}
        </div>

        <div className="pt-2 border-t border-slate-100 space-y-1.5">
          {failed ? <button type="button" onClick={refresh} className="w-full py-2 text-sm font-bold text-indigo-900">Retry</button>
          : needsDetails && available ? <Link to={`/product/${details}`} className="block text-center rounded-xl bg-[#1A175A] py-2 text-xs text-white">Choose options</Link>
          : <button type="button" onClick={move} disabled={busy || !available}
            className="w-full py-2 px-2 rounded-xl bg-[#1A175A] hover:bg-[#141247] disabled:bg-slate-200 disabled:text-slate-600 disabled:cursor-not-allowed text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
            <ShoppingBag className="w-3.5 h-3.5" />
            {busy ? 'Checking...' : 'Move to Cart'}
          </button>}

          <Link
            to={`/product/${details}`}
            className="block text-center text-[11px] text-slate-500 hover:text-[#1A175A] font-semibold py-0.5"
          >
            View Full Details
          </Link>
        </div>
      </div>
    </div>
  );
}

const WishlistPage = () => {
  const { wishlistItems } = useCart();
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

  return (
    <Layout>
      <section className="min-h-[60vh] bg-white py-6 sm:py-10">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Wishlist <span className="text-base text-slate-500">({wishlistItems.length})</span></h1>
            <Link to="/products" className="text-sm font-semibold text-[#1a175a] hover:underline">Continue shopping</Link>
          </header>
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
              <ScrollReveal staggerChildren staggerMs={40} immediate triggerKey={visibleCount} className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-2.5 sm:gap-x-5 gap-y-3.5 sm:gap-y-7">
                {wishlistItems.slice(0, visibleCount).map((item) => (
                <WishlistCard key={item.id} saved={item} />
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