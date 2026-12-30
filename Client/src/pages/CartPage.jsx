import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import CartLine, { money } from '../components/CartLine';
import ProductOffers from '../components/ProductOffers';
import { validateCouponApi } from '../services/api';
import Layout from '../components/Layout';
import { useCart } from '../context/CartContext';
import { CustomEmbroideryModal } from '../components/embroidery/CustomEmbroideryModal';
import { calcEmbroideryPrice } from '../components/embroidery/embroideryCatalog';
import { useEmbroiderySettings } from '../services/embroideryApi';
import { getShippingCharge } from '../utils/shipping';
import {
  ShoppingBag,
  Trash2,
  TicketPercent, ChevronRight,
  ArrowRight,
  Check,
} from 'lucide-react';
import { ScrollReveal } from '../components/MotionPrimitives';
const CartPage = () => {
  const navigate = useNavigate();
  const {
    cartItems, checkCart, checkingCart, cartWarning,
    validOffer, setOffer, offerKey,
    clearCart,
    updateEmbroidery,
    repriceEmbroidery,
    totalItems,
    subtotal,
    currentUser
  } = useCart();
  const [code,setCode] = useState('');
  const [applying,setApplying] = useState(false);
  const [couponError,setCouponError] = useState('');
  const discount = Number(validOffer?.discountAmount || 0);
  const shippingCharge = validOffer?.freeShipping ? 0 : getShippingCharge(subtotal);
  const total = money(subtotal + shippingCharge - discount);
  async function applyCode(selectedCode) {
    if (applying || !selectedCode.trim()) return;
    setCode(selectedCode);
    setApplying(true);
    setCouponError('');
    setOffer(null);
    try {
      const result = await validateCouponApi(selectedCode,subtotal,totalItems,cartItems);
      if (!result.valid) throw new Error(result.message || 'Invalid coupon');
      setOffer({...result,key:offerKey});
    } catch (err) {setCouponError(err.message);}
    finally {setApplying(false);}
  }

  // Keep embroidered lines on today's Admin prices so the cart matches what checkout bills
  const { settings: embroiderySettings, loaded: embroideryLoaded } = useEmbroiderySettings();
  // Which cart line is open in the embroidery studio
  const [editIndex, setEditIndex] = useState(-1);
  const editItem = editIndex >= 0 ? cartItems[editIndex] : null;
  useEffect(() => {
    if (embroideryLoaded && repriceEmbroidery) {
      repriceEmbroidery((emb) => calcEmbroideryPrice(emb, embroiderySettings));
    }
  }, [embroideryLoaded, embroiderySettings, cartItems.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Redirect unauthenticated doctors to login before checkout
  const handleProceedCheckout = async () => {
    if (checkingCart || !await checkCart()) return;
    if (validOffer) sessionStorage.setItem('cartCoupon',validOffer.coupon.code);
    else sessionStorage.removeItem('cartCoupon');
    const loggedIn = currentUser || localStorage.getItem('anr_user');
    if (loggedIn) {
      navigate('/checkout');
    } else {
      navigate('/login?redirect=/checkout');
    }
  };

  return (
    <Layout>
      <section className="min-h-[60vh] bg-white pt-6 pb-28 lg:py-10">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          {cartItems.length === 0 ? (
            <ScrollReveal direction="zoom-in" immediate className="relative overflow-hidden bg-white rounded-3xl p-10 sm:p-16 text-center max-w-lg mx-auto border border-slate-200/80 shadow-lg shadow-[#1A175A]/5 space-y-6">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-12 -right-12 w-36 h-36 rounded-full border-[16px] border-[#1A175A]/[0.04]"
              />
              <div className="relative mx-auto w-24 h-24 flex items-center justify-center">
                <span className="absolute inset-0 rounded-full border border-dashed border-[#1A175A]/20" aria-hidden="true" />
                <div className="w-18 h-18 rounded-2xl bg-gradient-to-br from-[#EEF2FF] to-white border border-blue-100 text-[#1A175A] flex items-center justify-center shadow-sm p-4">
                  <ShoppingBag className="w-9 h-9 text-[#1A175A]" />
                </div>
              </div>
              <div className="space-y-2">
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                  Your Cart is Empty
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 leading-relaxed max-w-sm mx-auto">
                  Looks like you haven't added any tailored medical scrubs, lab coats, or doctor aprons to your cart yet.
                </p>
              </div>
              <div className="pt-2">
                <Link
                  to="/products"
                  className="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-xl bg-[#1A175A] hover:bg-[#141247] text-white text-xs sm:text-sm font-bold shadow-md hover:shadow-lg transition-all"
                >
                  <span>Browse Medical Scrubs & Coats</span>
                  <ArrowRight className="w-4 h-4 text-blue-200" />
                </Link>
              </div>
            </ScrollReveal>
          ) : (
            <div>
              <header className="mb-2 sm:mb-5 flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Your cart <span className="text-base font-medium text-slate-500">({totalItems})</span></h1>
                <Link to="/products" className="text-sm font-semibold text-[#1a175a] hover:underline">Continue shopping</Link>
              </header>
              <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px] xl:gap-8">
                <div className="min-w-0 border-t border-slate-200">
                  {!validOffer && <ProductOffers cartItems={cartItems} subtotal={subtotal} customerId={currentUser?.id} applying={applying} onApply={applyCode}/>}
                  {cartItems.map((item,index)=><CartLine key={[item.id,item.variantId,index].join('-')} item={item} onEdit={()=>setEditIndex(index)}/>)}
                  {cartItems.length > 1 && <button type="button" onClick={()=>{if(window.confirm('Remove all items from your cart?')) clearCart();}}
                    className="inline-flex items-center gap-2 p-2 text-sm text-slate-500 hover:text-rose-700"><Trash2 size={15}/> Clear cart</button>}
                </div>
                <aside className="min-w-0 rounded-2xl bg-[#f5f6fb] p-4 sm:p-6 space-y-3 lg:sticky lg:top-24">
                  <h2 className="text-lg font-bold text-slate-900">Order summary</h2>
                  <div className="space-y-3 border-b border-slate-200 pb-4 text-sm text-slate-600 tabular-nums">
                    <div className="flex justify-between"><span>Subtotal ({totalItems} {totalItems === 1 ? 'item' : 'items'})</span><strong>{money(subtotal)}</strong></div>
                    {discount > 0 && <div className="flex justify-between text-emerald-700"><span>Coupon discount</span><strong>-{money(discount)}</strong></div>}
                    <div className="flex justify-between"><span>Estimated shipping</span><strong>{shippingCharge ? money(shippingCharge) : 'Free'}</strong></div>
                  </div>
                  {validOffer ? <div className="flex items-center gap-2 bg-emerald-50 p-3 rounded-lg text-sm text-emerald-800">
                    <Check size={16}/><strong className="flex-1 break-all">{validOffer.coupon.code} applied</strong>
                    <button type="button" className="underline text-xs" onClick={()=>{setOffer(null);setCode('');}}>Remove</button>
                  </div> : <details className="group">
                    <summary className="flex cursor-pointer items-center gap-2 py-2 text-sm font-semibold text-[#1a175a]"><TicketPercent size={17}/> Apply coupon<ChevronRight size={17} className="ml-auto group-open:rotate-90"/></summary>
                    <form className="mt-2" onSubmit={event=>{event.preventDefault();applyCode(code);}}>
                    <label htmlFor="cart-coupon" className="sr-only">Coupon code</label>
                    <div className="flex gap-2">
                      <input id="cart-coupon" className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-base focus:ring-2 focus:ring-indigo-200"
                        disabled={applying} placeholder="Enter code" value={code} onChange={e=>{setCode(e.target.value.toUpperCase());setCouponError('');}}/>
                      <button type="submit" className="bg-indigo-50 text-[#1a175a] font-semibold rounded-lg border border-indigo-200 px-4 text-sm disabled:opacity-50" disabled={applying || !code.trim()}>{applying ? 'Checking...' : 'Apply'}</button>
                    </div>
                  </form></details>}
                  {couponError && <p role="alert" className="text-xs text-rose-700 mt-2">{couponError}</p>}
                  <div className="flex items-center justify-between font-bold text-[#1a175a]" aria-live="polite">
                    <span>Estimated total</span><span className="text-xl">{total}</span>
                  </div>
                  <p className="text-xs text-slate-500">Shipping and GST confirmed at checkout.</p>
                  {cartItems.some(item=>item.embroidery) && <p className="text-xs text-amber-900 bg-amber-50 rounded-lg p-3">Embroidered orders require online payment and cannot be cancelled.</p>}
                  <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:static lg:border-0 lg:bg-transparent lg:p-0">
                  {cartWarning && <p role="alert" className="text-sm text-red-800">{cartWarning}</p>}
                  <div className="flex items-center gap-4">
                  <div className="shrink-0 lg:hidden"><p className="text-xs text-slate-500">Estimated total</p><strong className="text-[#1a175a]">{total}</strong></div>
                  <button type="button" disabled={checkingCart || applying} onClick={handleProceedCheckout}
                    className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#1a175a] hover:bg-[#141247] p-4 text-white font-bold text-sm disabled:opacity-60">
                    {checkingCart ? 'Checking availability...' : 'Checkout'}<ArrowRight size={18}/>
                  </button>
                  </div>
                  </div>
                </aside>
              </div>
            </div>
          )}

        </div>
      </section>

      {/* Embroidery studio for the cart line being edited */}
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
    </Layout>
  );
};

export default CartPage;
