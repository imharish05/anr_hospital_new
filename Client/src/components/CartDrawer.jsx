import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useCart, formatColorLabel } from '../context/CartContext';
import { getShippingCharge } from '../utils/shipping';
import { X, Trash2, Plus, Minus, ArrowRight, ShoppingBag, ShieldCheck } from 'lucide-react';
import { EmbroiderySummary } from './embroidery/EmbroiderySummary';
import { CustomEmbroideryModal } from './embroidery/CustomEmbroideryModal';
import { calcEmbroideryPrice } from './embroidery/embroideryCatalog';
import { useEmbroiderySettings } from '../services/embroideryApi';

import { sizedImage } from '../services/api';
/* ---------- Drawer ---------- */
const CartDrawer = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    isCartOpen,
    setIsCartOpen,
    cartItems,
    removeFromCart,
    updateQuantity,
    updateEmbroidery,
    repriceEmbroidery,
    totalItems,
    subtotal,
    currentUser
  } = useCart();
  const shippingCharge = getShippingCharge(subtotal);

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
        if (e.key === 'Escape' && !document.querySelector('[data-embroidery-studio]')) setIsCartOpen(false);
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

  const handleProceedCheckout = () => {
    setIsCartOpen(false);
    // Requirement #2: Mandatory login before checkout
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

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10 pointer-events-none">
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
          <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3 bg-slate-50/60">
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
              cartItems.map((item, index) => {
                const colorText = typeof item.color === 'object' && item.color !== null
                  ? (item.color.name || item.color.hex)
                  : item.color;
                const metaParts = [colorText, item.size, item.pocket].filter(Boolean);
                const hasEmbroidery = Boolean(item.embroidery);
                const embPricePerUnit = hasEmbroidery ? Number(item.embroidery?.price) || 0 : 0;
                const lineTotal = (Number(item.price) + embPricePerUnit) * item.quantity;

                return (
                  <div
                    key={`${item.id}-${formatColorLabel(item.color)}-${item.size}-${item.pocket || ''}-${index}`}
                    className={`rounded-2xl border p-3.5 space-y-3 transition-all ${
                      hasEmbroidery
                        ? 'border-[#1A175A]/30 bg-white shadow-sm ring-1 ring-[#1A175A]/5'
                        : 'border-slate-200/80 bg-white shadow-2xs'
                    }`}
                  >
                    <div className="flex gap-3.5">
                      <img
                        src={sizedImage(item.image, 160)}
                        alt={item.name}
                        loading="lazy"
                        decoding="async"
                        className="w-20 h-24 object-cover rounded-xl bg-slate-50 border border-slate-100 flex-shrink-0"
                      />

                      <div className="flex-1 min-w-0 flex flex-col justify-between">
                        <div>
                          <div className="flex justify-between items-start gap-2">
                            <h4 className="text-sm font-bold text-slate-900 line-clamp-2 leading-snug">
                              {item.name}
                            </h4>
                            <button
                              onClick={() => removeFromCart(item.id, item.color, item.size, item.embroidery, item.pocket)}
                              className="text-slate-400 hover:text-rose-600 p-1 rounded-md hover:bg-rose-50 transition-colors shrink-0 -mt-0.5 -mr-1 cursor-pointer"
                              title="Remove item"
                              aria-label="Remove item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {metaParts.length > 0 && (
                            <p className="text-[11px] text-slate-500 font-medium mt-1 leading-relaxed">
                              {metaParts.join('  •  ')}
                            </p>
                          )}
                          {hasEmbroidery && (
                            <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[#1A175A]/8 px-2 py-0.5 text-[10px] font-bold text-[#1A175A]">
                              With Custom Embroidery
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-between pt-2">
                          <div className="inline-flex items-center border border-slate-200 rounded-full bg-slate-50/70">
                            <button
                              onClick={() => updateQuantity(item.id, item.color, item.size, -1, item.embroidery, item.pocket)}
                              className="w-7 h-7 flex items-center justify-center text-slate-600 hover:text-[#1A175A] rounded-l-full hover:bg-slate-200/60 transition-colors cursor-pointer"
                              aria-label="Decrease quantity"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="px-2.5 text-xs font-bold text-slate-900 tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              onClick={() => updateQuantity(item.id, item.color, item.size, 1, item.embroidery, item.pocket)}
                              disabled={item.maxStock != null && Number.isFinite(Number(item.maxStock)) && item.quantity >= Number(item.maxStock)}
                              className="w-7 h-7 flex items-center justify-center text-slate-600 hover:text-[#1A175A] rounded-r-full hover:bg-slate-200/60 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                              aria-label="Increase quantity"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>

                          <div className="text-right">
                            <span className="text-sm font-black text-[#1A175A] tabular-nums">
                              ₹{lineTotal.toLocaleString()}
                            </span>
                            {embPricePerUnit > 0 && (
                              <p className="text-[10px] font-medium text-slate-400 tabular-nums">
                                incl. ₹{(embPricePerUnit * item.quantity).toLocaleString()} emb.
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Custom embroidery: full width so it has room */}
                    {item.embroidery && (
                      <EmbroiderySummary
                        embroidery={item.embroidery}
                        onEdit={() => setEditIndex(index)}
                        onRemove={() => updateEmbroidery(item.id, item.color, item.size, item.embroidery, item.pocket, null)}
                      />
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Clean Footer Subtotal & Checkout */}
          {cartItems.length > 0 && (
            <div className="px-6 py-5 border-t border-slate-200 bg-white space-y-3.5">
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-500">
                  <span>Subtotal ({totalItems} {totalItems === 1 ? 'item' : 'items'})</span>
                  <span className="font-semibold text-slate-900 tabular-nums">₹{subtotal.toLocaleString()}</span>
                </div>
              </div>

              <div className="flex justify-between items-baseline text-base font-black text-[#1A175A] pt-2.5 border-t border-slate-100">
                <span>Total</span>
                <span className="tabular-nums">₹{(subtotal + shippingCharge).toLocaleString()}</span>
              </div>

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={handleProceedCheckout}
                  className="w-full py-3.5 px-4 rounded-xl bg-[#1A175A] hover:bg-[#141247] text-white font-bold text-sm shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <span>Proceed to Checkout</span>
                  <ArrowRight className="w-4 h-4 text-blue-200" />
                </button>

                <Link
                  to="/cart"
                  onClick={() => setIsCartOpen(false)}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-800 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                >
                  <span>View Full Cart</span>
                </Link>
              </div>

              <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>Secure Checkout • Express Hospital Dispatch</span>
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