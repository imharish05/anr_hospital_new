import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import Breadcrumbs from '../components/Breadcrumbs';
import { useCart } from '../context/CartContext';
import { EmbroiderySummary } from '../components/embroidery/EmbroiderySummary';
import { CustomEmbroideryModal } from '../components/embroidery/CustomEmbroideryModal';
import { calcEmbroideryPrice } from '../components/embroidery/embroideryCatalog';
import { useEmbroiderySettings } from '../services/embroideryApi';
import { getShippingCharge, SHIPPING_FEE } from '../utils/shipping';
import {
  ShoppingBag,
  Trash2,
  Plus,
  Minus,
  ArrowRight,
  ShieldCheck,
  Building2,
  Truck,
  Check,
  ChevronLeft,
} from 'lucide-react';
import { sizedImage } from '../services/api';
import { AnimatedText, ScrollReveal } from '../components/MotionPrimitives';
import abstractBg from '../assets/abstract-bg.jpg';
/**
 * R4 Safety: Guards against React 19 "Objects are not valid as a React child"
 * if color is an object with {name, hex, image} or an un-sanitized legacy item.
 */
const formatColor = (color) => {
  if (!color) return 'Standard Navy';
  if (typeof color === 'object' && color !== null) {
    return color.name || color.hex || 'Standard Navy';
  }
  return String(color);
};

const CartPage = () => {
  const navigate = useNavigate();
  const {
    cartItems,
    removeFromCart,
    updateQuantity,
    clearCart,
    updateEmbroidery,
    repriceEmbroidery,
    totalItems,
    subtotal,
    currentUser
  } = useCart();
  const shippingCharge = getShippingCharge(subtotal);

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
  const handleProceedCheckout = () => {
    const loggedIn = currentUser || localStorage.getItem('anr_user');
    if (loggedIn) {
      navigate('/checkout');
    } else {
      navigate('/login?redirect=/checkout');
    }
  };

  return (
    <Layout>
      {/* 1. Breadcrumbs Navigation */}
      <Breadcrumbs items={[{ label: 'Shopping Cart' }]} />

      <section
        className="relative overflow-x-clip py-8 sm:py-12 min-h-[78vh] bg-[#F2F6FC]"
        style={{
          backgroundImage: `linear-gradient(rgba(247, 249, 255, 0.30), rgba(232, 240, 252, 0.30)), url(${abstractBg})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundAttachment: 'fixed',
        }}
      >
        {/* Abstract Background Waves & Radial Glows (zero blur cost) */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div
            className="absolute -top-28 -left-24 w-96 h-96 rounded-full"
            style={{ background: 'radial-gradient(circle, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0) 70%)' }}
          />
          <div
            className="absolute -bottom-32 -right-24 w-[28rem] h-[28rem] rounded-full"
            style={{ background: 'radial-gradient(circle, rgba(191,219,254,0.45) 0%, rgba(191,219,254,0) 70%)' }}
          />
          <svg
            className="hidden lg:block absolute top-0 right-0 w-[340px] h-[340px] text-[#1A175A]/[0.04]"
            viewBox="0 0 340 340"
            fill="none"
          >
            <circle cx="260" cy="80" r="140" stroke="currentColor" strokeWidth="32" />
            <circle cx="260" cy="80" r="85" stroke="currentColor" strokeWidth="1.5" strokeDasharray="6 6" />
          </svg>
          <div
            className="hidden lg:block absolute bottom-12 left-10 h-24 w-32 opacity-20"
            style={{
              backgroundImage: 'radial-gradient(#1A175A 1.5px, transparent 1.5px)',
              backgroundSize: '12px 12px',
            }}
          />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

          {/* 2. Empty State View */}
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
              <div className="pt-6 border-t border-slate-100 flex items-center justify-center gap-4 text-[11px] text-slate-400 font-medium">
                <span className="flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5 text-emerald-600" /> Pan-India Dispatch (₹{SHIPPING_FEE} flat)
                </span>
                <span>•</span>
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#1A175A]" /> Autoclave Safe Quality
                </span>
              </div>
            </ScrollReveal>
          ) : (
            /* 3. Populated State View (Responsive 2-Column Layout) */
            <div>
              {/* Page Title & Quick Actions Header */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
                <div>
                  <span className="text-xs uppercase font-extrabold tracking-widest text-[#1A175A]">
                    Healthcare Order Summary
                  </span>
                  <AnimatedText
                    as="h1"
                    mode="words"
                    immediate
                    className="text-2xl sm:text-4xl font-black text-slate-900 mt-1 block"
                  >
                    {`Shopping Cart (${totalItems} ${totalItems === 1 ? 'item' : 'items'})`}
                  </AnimatedText>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={clearCart}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100 hover:border-rose-300 text-xs font-semibold text-rose-600 transition-colors cursor-pointer"
                    title="Remove all items from cart"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear Cart</span>
                  </button>
                  <Link
                    to="/products"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#1A175A]/20 bg-white hover:bg-[#1A175A] hover:text-white hover:border-[#1A175A] text-xs font-bold text-[#1A175A] shadow-2xs transition-colors"
                  >
                    <span>Continue Shopping</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>

              {/* 2-Column Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

                {/* Left Column (8 cols): Cart Items List */}
                <div className="lg:col-span-8 space-y-5">
                  <ScrollReveal staggerChildren staggerMs={45} immediate triggerKey={cartItems.length} className="space-y-4">
                  {cartItems.map((item, index) => (
                    <div
                      key={`${item.id}-${typeof item.color === 'object' ? item.color?.name : item.color}-${item.size}-${item.pocket || ''}-${index}`}
                      className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs hover:shadow-md transition-shadow flex flex-col sm:flex-row gap-4 sm:gap-5"
                    >
                      {/* Product Thumbnail */}
                      <Link
                        to={`/product/${item.slug || item.id}`}
                        className="w-full sm:w-28 h-32 sm:h-32 rounded-xl bg-slate-100 overflow-hidden flex-shrink-0 group block"
                      >
                        <img
                          src={sizedImage(item.image, 320)}
                          alt={item.name}
                          loading="lazy"
                          decoding="async"
                          onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </Link>

                      {/* Product Details & Controls */}
                      <div className="flex-1 flex flex-col justify-between space-y-3">
                        <div>
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <Link
                                to={`/product/${item.slug || item.id}`}
                                className="text-sm sm:text-base font-bold text-slate-900 hover:text-[#1A175A] transition-colors line-clamp-1"
                              >
                                {item.name}
                              </Link>
                              <div className="text-xs text-slate-500 font-medium mt-0.5">
                                ₹{Number(item.price || 0).toLocaleString()} per unit
                              </div>
                            </div>

                            {/* Remove Item Button */}
                            <button
                              type="button"
                              onClick={() => removeFromCart(item.id, item.color, item.size, item.embroidery, item.pocket)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
                              title="Remove item from cart"
                              aria-label="Remove item"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          {/* Attribute Badges: Safe Color & Size & Pocket */}
                          <div className="flex flex-wrap items-center gap-2 mt-2">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700">
                              Color: <strong className="ml-1 text-slate-900">{formatColor(item.color)}</strong>
                            </span>
                            <span className="inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700">
                              Size: <strong className="ml-1 text-slate-900">{item.size}</strong>
                            </span>
                            {item.pocket && (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700">
                                Pocket: <strong className="ml-1 text-slate-900">{item.pocket}</strong>
                              </span>
                            )}
                          </div>

                          {item.embroidery && (
                            <EmbroiderySummary
                              embroidery={item.embroidery}
                              className="mt-3 max-w-md"
                              onEdit={() => setEditIndex(index)}
                              onRemove={() => updateEmbroidery(item.id, item.color, item.size, item.embroidery, item.pocket, null)}
                            />
                          )}
                        </div>

                        {/* Bottom Row: Quantity Stepper & Line Subtotal */}
                        <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                          {/* Quantity Stepper */}
                          <div className="flex items-center border border-slate-200 rounded-xl bg-slate-50 p-0.5 shadow-2xs">
                            <button
                              type="button"
                              onClick={() => updateQuantity(item.id, item.color, item.size, -1, item.embroidery, item.pocket)}
                              className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-600 hover:bg-white hover:text-slate-900 transition-colors"
                              aria-label="Decrease quantity"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-10 text-center text-xs font-bold text-slate-900">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateQuantity(item.id, item.color, item.size, 1, item.embroidery, item.pocket)}
                              className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-600 hover:bg-white hover:text-slate-900 transition-colors"
                              aria-label="Increase quantity"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* Line Subtotal */}
                          <div className="text-right">
                            <span className="text-xs text-slate-400 block font-medium">Subtotal</span>
                            <span className="text-base sm:text-lg font-black text-[#1A175A]">
                              ₹{(item.price * item.quantity).toLocaleString()}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                  </ScrollReveal>

                  {/* Left Column Bottom Helper Buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <Link
                      to="/products"
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#1A175A]/20 bg-white hover:border-[#1A175A] hover:bg-[#1A175A]/5 text-xs font-bold text-[#1A175A] shadow-2xs transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>Add More</span>
                    </Link>
                    <button
                      type="button"
                      onClick={clearCart}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 hover:border-rose-300 text-xs font-semibold text-rose-600 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Empty Entire Cart</span>
                    </button>
                  </div>
                </div>

                {/* Right Column (4 cols): Order Summary Card */}
                <aside className="lg:col-span-4 lg:sticky lg:top-28 self-start space-y-6">
                  <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
                    {/* Header */}
                    <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                      <h3 className="text-base font-black text-slate-900">
                        Order Summary
                      </h3>
                      <span className="text-xs font-semibold text-slate-400">
                        {totalItems} garments
                      </span>
                    </div>

                    {/* Breakdown Lines */}
                    <div className="space-y-3 text-xs text-slate-600">
                      <div className="flex justify-between">
                        <span>Garments Subtotal</span>
                        <span className="font-bold text-slate-900">₹{subtotal.toLocaleString()}</span>
                      </div>

                      <div className="flex justify-between">
                        <span>Shipping</span>
                        <span className="font-bold text-slate-900">₹{shippingCharge.toLocaleString()}</span>
                      </div>

                      <div className="flex justify-between">
                        <span>GST </span>
                        <span className="font-semibold text-slate-500">Included</span>
                      </div>

                      <div className="flex justify-between items-baseline pt-4 border-t border-slate-200">
                        <span className="text-sm font-bold text-slate-800">Total Payable</span>
                        <span className="text-2xl font-black text-[#1A175A]">
                          ₹{(subtotal + shippingCharge).toLocaleString()}
                        </span>
                      </div>
                    </div>

                    {/* Institutional B2B Tax Notice */}
                    <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 text-[11px] text-slate-600 space-y-1.5">
                      <div className="flex items-center gap-1.5 font-bold text-slate-800">
                        <Building2 className="w-3.5 h-3.5 text-[#1A175A]" />
                        <span>Institutional Tax Invoice</span>
                      </div>
                      <p className="leading-relaxed">
                        Official B2B GST tax invoice with your hospital/clinic GSTIN will be generated at checkout for Input Tax Credit (ITC).
                      </p>
                    </div>

                    {cartItems.some(item => item.embroidery) && (
                      <p className="mb-3 text-sm text-slate-700">Custom-embroidered items cannot be returned. This order requires online payment and cannot be cancelled.</p>
                    )}
                    {/* Primary CTA: Checkout */}
                    <button
                      type="button"
                      onClick={handleProceedCheckout}
                      className="w-full py-3.5 px-6 rounded-xl bg-[#1A175A] hover:bg-[#141247] text-white font-extrabold text-sm shadow-lg shadow-[#1A175A]/20 flex items-center justify-center gap-2 transition-[transform,background-color,box-shadow] duration-300 hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer"
                    >
                      <span>Proceed to Checkout</span>
                      <ArrowRight className="w-4 h-4 text-blue-200" />
                    </button>

                    {/* Secondary CTA: Continue Browsing */}
                    <Link
                      to="/products"
                      className="w-full py-3 px-4 rounded-xl border border-[#1A175A]/20 bg-slate-50/70 hover:bg-[#1A175A]/5 hover:border-[#1A175A]/40 text-[#1A175A] font-bold text-xs flex items-center justify-center gap-2 transition-colors text-center"
                    >
                      <span>Continue Browsing Catalog</span>
                    </Link>

                    {/* Hospital Trust Assurances */}
                    <div className="pt-4 border-t border-slate-100 space-y-2.5 text-[11px] text-slate-500">
                      <div className="flex items-center gap-2">
                        <Truck className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                        <span>Direct Bangalore express hospital dispatch</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-[#1A175A] flex-shrink-0" />
                        <span>Autoclave & clinical sterilization tested textiles</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                        <span>100% verified medical apparel standards</span>
                      </div>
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
