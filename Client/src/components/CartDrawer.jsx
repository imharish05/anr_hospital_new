import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import CartLine, { money } from './CartLine';
import { getShippingCharge } from '../utils/shipping';
import { X, ArrowRight, ShoppingBag } from 'lucide-react';
import { CustomEmbroideryModal } from './embroidery/CustomEmbroideryModal';
import { calcEmbroideryPrice } from './embroidery/embroideryCatalog';
import { useEmbroiderySettings } from '../services/embroideryApi';


/* ---------- Drawer ---------- */
const CartDrawer = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    isCartOpen,
    setIsCartOpen,
    cartItems, checkCart, checkingCart, cartWarning,
    validOffer,
    updateEmbroidery,
    repriceEmbroidery,
    totalItems,
    subtotal,
    currentUser
  } = useCart();
  const shippingCharge = validOffer?.freeShipping ? 0 : getShippingCharge(subtotal);
  const discount = Number(validOffer?.discountAmount || 0);

  // Embroidery: current Admin prices, and which cart line is open in the studio
  const { settings: embroiderySettings, loaded: embroideryLoaded } = useEmbroiderySettings();
  const [editIndex, setEditIndex] = useState(-1);
  const editItem = editIndex >= 0 ? cartItems[editIndex] : null;

  // Keep embroidered lines on today's prices so the cart matches what checkout bills
  useEffect(() => {
    if (embroideryLoaded && repriceEmbroidery) {
      repriceEmbroidery((emb) => calcEmbroideryPrice(emb, embroiderySettings));
    }
  }, [embroideryLoaded, embroiderySettings, cartItems.length]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setIsCartOpen(false);
  }, [location.pathname, location.search, setIsCartOpen]);

  // Lock background scroll when drawer is open and handle ESC key
  useEffect(() => {
    if (isCartOpen) {
      document.body.style.overflow = 'hidden';
      const handleKeyDown = (e) => {
        if (e.key === 'Escape' && !document.querySelector('[data-embroidery-studio], [data-cart-editor]')) setIsCartOpen(false);
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => {
        document.body.style.overflow = '';
        window.removeEventListener('keydown', handleKeyDown);
      };
    } else {
      document.body.style.overflow = '';
    }
  }, [isCartOpen, setIsCartOpen]);

  const handleProceedCheckout = async () => {
    if (checkingCart || !await checkCart()) return;
    setIsCartOpen(false);
    if (validOffer) sessionStorage.setItem('cartCoupon',validOffer.coupon.code);
    else sessionStorage.removeItem('cartCoupon');
    const loggedIn = currentUser || localStorage.getItem('anr_user');
    if (loggedIn) {
      navigate('/checkout');
    } else {
      navigate('/login?redirect=/checkout');
    }
  };

  const content = (
    <>
    <div
      className={`fixed inset-0 z-50 overflow-hidden transition-all duration-300 ${
        isCartOpen ? 'visible pointer-events-auto' : 'invisible pointer-events-none'
      }`}
      aria-hidden={!isCartOpen}
    >
      {/* Backdrop with smooth fade */}
      <div
        className={`fixed inset-0 bg-black/60 transition-opacity duration-300 ease-out ${
          isCartOpen ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={() => setIsCartOpen(false)}
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex sm:pl-10 pointer-events-none">
        <div
          className={`w-screen max-w-md bg-white shadow-2xl flex flex-col font-sans h-full pointer-events-auto transform transition-transform duration-300 ease-out ${
            isCartOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        >

          {/* Clean Minimal Header */}
          <div className="px-6 py-4 bg-white border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#1A175A]/8 text-[#1A175A] flex items-center justify-center">
                <ShoppingBag className="w-4 h-4" />
              </div>
              <h2 className="text-base font-extrabold text-slate-900 tracking-tight">Shopping Cart</h2>
              <span className="text-[11px] bg-slate-100 text-[#1A175A] px-2.5 py-0.5 rounded-full font-bold">
                {totalItems} {totalItems === 1 ? 'item' : 'items'}
              </span>
            </div>
            <button
              onClick={() => setIsCartOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label="Close cart"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Items List (Separated Cards for Clear Differentiation) */}
          <div data-cart-list className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5 bg-white">
            {cartItems.length === 0 ? (
              <div className="py-20 text-center space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto text-slate-400">
                  <ShoppingBag className="w-7 h-7" />
                </div>
                <h4 className="text-base font-bold text-slate-800">Your cart is empty</h4>
                <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                  Explore our classic scrubs, ecoflex stretch sets, and doctor lab coats.
                </p>
                <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
                  <Link
                    to="/products"
                    onClick={() => setIsCartOpen(false)}
                    className="px-5 py-2.5 rounded-xl bg-[#1A175A] text-white text-xs font-bold hover:bg-[#141247] transition-colors"
                  >
                    Browse Catalog
                  </Link>
                  <Link
                    to="/cart"
                    onClick={() => setIsCartOpen(false)}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-[#1A175A] text-xs font-bold hover:border-[#1A175A] transition-colors"
                  >
                    View Cart Page
                  </Link>
                </div>
              </div>
            ) : (
              cartItems.map((item,index)=><CartLine key={[item.id,item.variantId,index].join('-')} compact item={item} onEdit={()=>setEditIndex(index)}/>)
            )}
          </div>
          {cartItems.length > 0 && (
            <div className="max-h-[48dvh] shrink-0 overflow-y-auto px-4 py-3 border-t border-slate-200 bg-white space-y-2 text-sm">
              <div className="flex justify-between text-slate-600"><span>Subtotal</span><span>{money(subtotal)}</span></div>
              {discount > 0 && <div className="flex justify-between text-emerald-700"><span>Coupon discount</span><span>-{money(discount)}</span></div>}
              <div className="flex justify-between text-slate-600"><span>Estimated shipping</span><span>{shippingCharge ? money(shippingCharge) : 'Free'}</span></div>
              <div className="flex justify-between text-base font-bold text-[#1a175a] border-t pt-2" aria-live="polite">
                <span>Estimated total</span><span>{money(subtotal + shippingCharge - discount)}</span>
              </div>
              <div className="space-y-2 pt-1">
                {cartWarning && <p role="alert" className="text-sm text-red-800">{cartWarning}</p>}
                <button
                  type="button"
                  disabled={checkingCart} onClick={handleProceedCheckout}
                  className="w-full py-3.5 px-4 rounded-xl bg-[#1A175A] hover:bg-[#141247] text-white font-bold text-sm shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <span>{checkingCart ? 'Checking availability...' : 'Checkout'}</span>
                  <ArrowRight className="w-4 h-4 text-blue-200" />
                </button>

                <Link
                  to="/cart"
                  onClick={() => setIsCartOpen(false)}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-800 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                >
                  <span>View cart</span>
                </Link>
              </div>

            </div>
          )}

        </div>
      </div>
    </div>

    {/* Embroidery studio for the cart line being edited (outside the sliding panel) */}
    <CustomEmbroideryModal
      isOpen={Boolean(editItem?.embroidery)}
      onClose={() => setEditIndex(-1)}
      initialData={editItem?.embroidery || null}
      productColor={editItem?.color || ''}
      productName={editItem?.name || ''}
      pricing={embroiderySettings}
      allowPant={/bottom/i.test(String(editItem?.size || ''))}
      onConfirm={(next) =>
        editItem && updateEmbroidery(editItem.id, editItem.color, editItem.size, editItem.embroidery, editItem.pocket, next)
      }
    />
    </>
  );

  if (typeof document === 'undefined') return content;
  return createPortal(content, document.body);
};

export default CartDrawer;