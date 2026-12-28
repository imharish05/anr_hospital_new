import OrderInvoice, { printOrderInvoice } from '../components/OrderInvoice';
import React, { useState, useEffect } from 'react';
import { useParams, useLocation, Link } from 'react-router-dom';
import Layout from '../components/Layout';
import Breadcrumbs from '../components/Breadcrumbs';
import { fetchCustomerOrderById, getImageUrl } from '../services/api';
import { formatColorLabel } from '../context/CartContext';
import {
  payForOrder,
  PAYMENT_OUTCOME,
  needsOnlinePayment,
  paymentLabel,
  trackingNumberOf,
} from '../services/paymentShippingApi';
import {
  Package,
  Printer,
  ShieldCheck,
  AlertCircle,
  Copy,
  Check,
  MapPin,
  Phone,
  User,
  ShoppingBag,
  Clock,
  Truck,
  Lock,
  XCircle
} from 'lucide-react';

const parseJsonObj = (val) => {
  if (!val) return null;
  let parsed = val;
  for (let i = 0; i < 5; i++) {
    if (typeof parsed === 'string') {
      const trimmed = parsed.trim();
      if (
        (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
        (trimmed.startsWith('[') && trimmed.endsWith(']')) ||
        (trimmed.startsWith('"') && trimmed.endsWith('"'))
      ) {
        try {
          const next = JSON.parse(parsed);
          if (next === parsed) break;
          parsed = next;
        } catch {
          break;
        }
      } else {
        break;
      }
    } else {
      break;
    }
  }
  if (Array.isArray(parsed) && parsed.length > 0) parsed = parsed[0];
  if (typeof parsed === 'object' && parsed !== null) return parsed;
  return null;
};

const getPlaceholderSvg = (name = 'Medical Apparel') => {
  const initial = (name || 'M').charAt(0).toUpperCase();
  return `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="120" viewBox="0 0 100 120" fill="%23f8fafc"><rect width="100" height="120" fill="%23f8fafc"/><path d="M30 20 L50 35 L70 20 L85 35 L75 100 L25 100 L15 35 Z" fill="%23e2e8f0" stroke="%23cbd5e1" stroke-width="2"/><text x="50" y="70" font-family="sans-serif" font-size="22" font-weight="bold" fill="%2364748b" text-anchor="middle">${initial}</text></svg>`;
};

const formatDate = (dateString) => {
  if (!dateString) return new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  try {
    return new Date(dateString).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  } catch {
    return dateString;
  }
};

const normalizeDisplayOrder = (raw, fallbackId) => {
  if (!raw) return null;

  const rawShippingAddr = parseJsonObj(raw.shippingAddress) || raw.shippingAddress;
  const rawBillingAddr = parseJsonObj(raw.billingAddress) || raw.billingAddress;

  const items = Array.isArray(raw.items)
    ? raw.items.map((it) => {
        const sv = parseJsonObj(it.selectedVariant) || {};

        let emb = parseJsonObj(it.embroidery) || parseJsonObj(sv?.customEmbroidery) || parseJsonObj(sv?.embroidery) || null;
        if (emb && typeof emb === 'object') {
          emb = {
            doctorName: emb.doctorName || emb.name || '',
            designation: emb.designation || emb.dept || emb.department || '',
            threadColor: emb.threadColor || emb.color || 'Clinical White',
            placement: emb.placement || 'Right Chest',
            hasLogo: Boolean(emb.hasLogo || emb.logoUrl || emb.logoFileName),
            logoUrl: emb.logoUrl || '',
            logoFileName: emb.logoFileName || '',
            price: Number(emb.price || 0),
          };
        } else {
          emb = null;
        }

        const size = it.size || sv.Size || sv.size || '';
        const color = formatColorLabel(it.color || sv.Color || sv.color || '', '');
        const pocket = it.pocket || sv.Pocket || sv.pocket || '';

        const EXCLUDE_KEYS = new Set(['id', 'sku', 'variantId', 'productId', 'stock', 'price', 'mrp', 'customEmbroidery', 'embroidery', 'Size', 'size', 'Color', 'color', 'Pocket', 'pocket']);
        const extraVariantEntries = sv && typeof sv === 'object'
          ? Object.entries(sv).filter(([k, v]) => !EXCLUDE_KEYS.has(k) && v !== undefined && v !== null && v !== '')
          : [];

        const unitPrice = Number(it.unitPrice ?? it.price ?? 0);
        const qty = Number(it.quantity) || 1;
        const lineTotal = Number(it.totalPrice ?? (unitPrice * qty));

        const image = it.displayImage || it.productImage || it.image || it.variantImage || (it.product && (it.product.defaultProductImage || it.product.images?.[0])) || '';

        return {
          id: it.id || it.productId || Math.random(),
          name: it.productName || it.name || 'Medical Apparel',
          sku: it.sku || it.product?.sku || '',
          image: image ? getImageUrl(image) : '',
          quantity: qty,
          unitPrice,
          totalPrice: lineTotal,
          size,
          color,
          pocket,
          extraVariants: extraVariantEntries,
          embroidery: emb,
        };
      })
    : [];

  const customerName = raw.customerName || (typeof rawShippingAddr === 'object' && (rawShippingAddr?.fullName || rawShippingAddr?.name || `${rawShippingAddr?.firstName || ''} ${rawShippingAddr?.lastName || ''}`.trim())) || raw.customer?.name || '';
  const customerPhone = raw.customerPhone || (typeof rawShippingAddr === 'object' && (rawShippingAddr?.phone || rawShippingAddr?.mobile)) || raw.customer?.phone || '';
  const customerEmail = raw.customerEmail || (typeof rawShippingAddr === 'object' && rawShippingAddr?.email) || raw.customer?.email || '';

  return {
    orderId: raw.orderNumber || raw.orderId || raw.id || fallbackId,
    invoiceOrder: raw,
    numericId: raw.id,
    customerName,
    customerPhone,
    customerEmail,
    shippingAddress: rawShippingAddr,
    billingAddress: rawBillingAddr,
    subtotal: Number(raw.subtotal ?? 0),
    discountAmount: Number(raw.discountAmount ?? 0),
    shippingAmount: Number(raw.shippingAmount ?? 0),
    totalAmount: Number(raw.totalAmount ?? 0),
    paymentMethod: raw.paymentMethod || '',
    paymentStatus: raw.paymentStatus || '',
    razorpayPaymentId: raw.razorpayPaymentId || '',
    status: raw.status || 'CONFIRMED',
    createdAt: raw.createdAt || '',
    awbCode: raw.awbCode || '',
    trackingNumber: raw.trackingNumber || '',
    courierName: raw.courierName || '',
    trackingUrl: raw.trackingUrl || '',
    shipmentStatus: raw.shipmentStatus || '',
    estimatedDelivery: raw.estimatedDelivery || '',
    items,
  };
};

const OrderSuccessPage = () => {
  const { orderId } = useParams();
  const location = useLocation();

  const initialOrder = normalizeDisplayOrder(location.state?.order, orderId);
  const [order, setOrder] = useState(initialOrder);
  const [loading, setLoading] = useState(!initialOrder && Boolean(orderId));
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [paying, setPaying] = useState(false);
  const [payNotice, setPayNotice] = useState(null);

  const handleCompletePayment = async () => {
    if (paying || !order?.numericId) return;
    setPaying(true);
    setPayNotice(null);
    try {
      const result = await payForOrder({
        orderId: order.numericId,
        prefill: { name: order.customerName, email: order.customerEmail, contact: order.customerPhone },
      });
      if (result.status === PAYMENT_OUTCOME.PAID) {
        setOrder((prev) => (prev ? { ...prev, paymentStatus: 'PAID', status: 'PAID' } : prev));
        setPayNotice(null);
      } else if (result.expired) {
        setOrder((prev) => (prev ? { ...prev, status: 'EXPIRED' } : prev));
        setPayNotice({ tone: 'error', text: result.message });
      } else {
        setPayNotice({ tone: result.status === PAYMENT_OUTCOME.DISMISSED ? 'info' : 'error', text: result.message });
      }
    } finally {
      setPaying(false);
    }
  };

  useEffect(() => {
    if (!orderId) return;
    let isMounted = true;
    fetchCustomerOrderById(orderId)
      .then((fetched) => {
        if (!isMounted) return;
        if (fetched) {
          setOrder(normalizeDisplayOrder(fetched, orderId));
        } else if (!initialOrder) {
          setError('We could not find an order matching that reference ID.');
        }
      })
      .catch((err) => {
        if (isMounted && !initialOrder) {
          setError(err?.message || 'Unable to verify order details right now.');
        }
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, [orderId]);



  const handleCopyId = () => {
    if (!order?.orderId) return;
    try {
      navigator.clipboard.writeText(String(order.orderId));
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {}
  };

  const isCod = String(order?.paymentMethod || '').toUpperCase().includes('COD');
  const orderStatus = String(order?.status || '').toUpperCase();
  const awaitingPayment = needsOnlinePayment(order);
  const isPaid = String(order?.paymentStatus || '').toUpperCase() === 'PAID';
  const isClosed = ['CANCELLED', 'EXPIRED', 'REFUNDED', 'PAYMENT_RECEIVED_STOCK_FAILED'].includes(orderStatus);
  const trackingNumber = trackingNumberOf(order);

  const headline = awaitingPayment
    ? {
        tone: 'pending',
        badge: 'Payment Pending',
        title: 'Your order is saved. Payment is still pending',
        text: 'We have kept your items aside for a short while. Complete the payment to confirm this order; unpaid orders are released automatically after 15 minutes.',
      }
    : orderStatus === 'EXPIRED'
      ? {
          tone: 'closed',
          badge: 'Order Expired',
          title: 'This order was not paid in time',
          text: 'Nothing was charged. Your items may still be in your cart, so you can place the order again.',
        }
      : orderStatus === 'CANCELLED'
        ? {
            tone: 'closed',
            badge: 'Order Cancelled',
            title: 'This order was cancelled',
            text: isPaid || String(order?.paymentStatus || '').toUpperCase() === 'REFUNDED'
              ? 'Your refund is being sent back to the account you paid from.'
              : 'Nothing was charged for this order.',
          }
        : orderStatus === 'REFUNDED' || orderStatus === 'PAYMENT_RECEIVED_STOCK_FAILED'
          ? {
              tone: 'closed',
              badge: 'Refund In Progress',
              title: 'This order is being refunded',
              text: 'The amount you paid is being returned to the same account. Banks usually take 5 to 7 working days.',
            }
          : {
              tone: 'confirmed',
              badge: 'Order Confirmed',
              title: 'Thank You for Your Order',
              text: 'We have received your order and are preparing it with care.',
            };

  const itemsSubtotal = (order?.items || []).reduce((sum, it) => sum + (it.unitPrice * it.quantity), 0);
  const embroideryTotal = (order?.items || []).reduce((sum, it) => sum + (Number(it.embroidery?.price || 0) * it.quantity), 0);

  return (
    <Layout>
      <div className="no-print">
        <Breadcrumbs items={[{ label: !order ? 'Order' : headline.tone === 'confirmed' ? 'Order Confirmed' : headline.badge }]} />
      </div>

      <section className="bg-[#F7F9FE] font-sans">
        {loading ? (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
            <div className="bg-white rounded-2xl p-8 sm:p-14 border border-slate-200/90 shadow-sm space-y-6">
              <div className="w-16 h-16 rounded-full skeleton-bone mx-auto" />
              <div className="h-7 w-1/2 skeleton-bone rounded mx-auto" />
              <div className="h-4 w-1/3 skeleton-bone-soft rounded mx-auto" />
              <div className="h-44 rounded-2xl skeleton-bone-soft mt-6" />
            </div>
          </div>
        ) : !order ? (
          <div className="max-w-xl mx-auto px-4 py-12">
            <div className="bg-white rounded-2xl p-8 sm:p-12 border border-slate-200/90 shadow-sm text-center space-y-4">
              <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
              <h1 className="text-2xl font-black text-slate-900">Order Details Unavailable</h1>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                {error || 'We could not load this order summary. Check your recent orders in My Account.'}
              </p>
              <div className="flex justify-center gap-3 pt-4">
                <Link
                  to="/account"
                  className="px-5 py-2.5 rounded-xl bg-[#1A175A] text-white text-xs font-bold hover:bg-[#141247] transition-colors"
                >
                  View My Orders
                </Link>
                <Link
                  to="/"
                  className="px-5 py-2.5 rounded-xl bg-slate-100 text-slate-800 text-xs font-bold hover:bg-slate-200 transition-colors"
                >
                  Continue Shopping
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* 1. Clean Top Confirmation Header with Abstract Graphics */}
            <div className="relative overflow-hidden bg-gradient-to-br from-[#F4F6FC] via-[#FFFFFF] to-[#EEF7F7] border-b border-slate-200/80 pt-8 pb-9 sm:pt-10 sm:pb-11 text-center">
              <div className="pointer-events-none absolute inset-0" aria-hidden="true">
                <span className="absolute -top-24 left-1/4 w-96 h-96 rounded-full bg-[#28B8B5]/15 blur-3xl" />
                <span className="absolute -bottom-24 right-1/4 w-96 h-96 rounded-full bg-[#1A175A]/10 blur-3xl" />
                <svg className="absolute inset-0 h-full w-full opacity-40" viewBox="0 0 1200 320" preserveAspectRatio="none">
                  <defs>
                    <pattern id="thankyou-dots" width="28" height="28" patternUnits="userSpaceOnUse">
                      <circle cx="2" cy="2" r="1.1" fill="#1A175A" fillOpacity="0.12" />
                    </pattern>
                  </defs>
                  <rect width="100%" height="100%" fill="url(#thankyou-dots)" />
                  <path d="M0 260 Q 300 200 620 250 T 1200 215 L 1200 320 L 0 320 Z" fill="#1A175A" fillOpacity="0.03" />
                  <circle cx="140" cy="80" r="85" fill="none" stroke="#28B8B5" strokeOpacity="0.22" strokeWidth="1.5" />
                  <circle cx="140" cy="80" r="125" fill="none" stroke="#1A175A" strokeOpacity="0.08" strokeWidth="1" />
                  <circle cx="1060" cy="210" r="95" fill="none" stroke="#1A175A" strokeOpacity="0.1" strokeWidth="1.5" />
                  <circle cx="1060" cy="210" r="140" fill="none" stroke="#28B8B5" strokeOpacity="0.18" strokeWidth="1" />
                </svg>
              </div>
              <div className="max-w-5xl mx-auto px-4 sm:px-6 relative z-10">
                <div className={`w-16 h-16 sm:w-18 sm:h-18 rounded-full flex items-center justify-center mx-auto mb-4 shadow-lg ${
                  headline.tone === 'confirmed'
                    ? 'bg-[#1A175A] text-sky-300 border-2 border-sky-300/40'
                    : headline.tone === 'pending'
                      ? 'bg-[#1A175A] text-amber-300 border-2 border-amber-300/40'
                      : 'bg-rose-600 text-white border-2 border-rose-200'
                }`}>
                  {headline.tone === 'confirmed' ? (
                    <Check className="w-10 h-10 stroke-[2.5]" />
                  ) : headline.tone === 'pending' ? (
                    <Clock className="w-10 h-10" />
                  ) : (
                    <XCircle className="w-10 h-10" />
                  )}
                </div>

                <div className="mb-2">
                  <span className={`inline-flex items-center gap-1.5 text-[11px] uppercase font-bold tracking-[0.2em] px-3 py-1 rounded-full border ${
                    headline.tone === 'confirmed'
                      ? 'bg-[#EEF1FB] border-blue-200/70 text-[#1A175A]'
                      : headline.tone === 'pending'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-rose-50 text-rose-700 border-rose-200'
                  }`}>
                    {headline.tone === 'confirmed' ? 'ORDER SUCCESSFULLY PLACED' : headline.badge}
                  </span>
                </div>

                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-slate-900 tracking-tight">
                  {headline.title}
                </h1>
                <p className="text-sm sm:text-base text-slate-600 max-w-2xl mx-auto mt-2.5 leading-relaxed">
                  {headline.tone === 'confirmed' ? (
                    <>
                      We have received your order and are preparing it with care.
                      {order.customerEmail ? (
                        <> Your order confirmation has been sent to <strong className="text-slate-800">{order.customerEmail}</strong>.</>
                      ) : null}
                    </>
                  ) : headline.text}
                </p>

                {awaitingPayment && (
                  <div className="no-print pt-3 max-w-md mx-auto space-y-2.5">
                    {payNotice && (
                      <div
                        role="alert"
                        className={`p-3 rounded-xl border text-xs font-semibold text-left flex items-start gap-2 ${
                          payNotice.tone === 'error' ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-blue-50 border-blue-200 text-blue-900'
                        }`}
                      >
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{payNotice.text}</span>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={handleCompletePayment}
                      disabled={paying}
                      className="w-full min-h-[44px] px-5 rounded-xl bg-[#1A175A] hover:bg-[#141247] text-white font-bold text-xs shadow-md flex items-center justify-center gap-2 transition-colors disabled:opacity-70"
                    >
                      <Lock className="w-3.5 h-3.5 text-sky-300" />
                      <span>
                        {paying
                          ? 'Opening secure payment…'
                          : `Complete Payment • ₹${Number(order.totalAmount || 0).toLocaleString('en-IN')}`}
                      </span>
                    </button>
                  </div>
                )}

                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 text-sm">
                  <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-slate-200 text-sm text-slate-600 shadow-2xs">
                    <span className="text-slate-400">Order ID:</span>
                    <strong className="font-mono font-bold text-[#1A175A]">#{order.orderId}</strong>
                    <button
                      type="button"
                      onClick={handleCopyId}
                      className="p-0.5 text-slate-400 hover:text-[#1A175A] transition-colors cursor-pointer"
                      title="Copy Order ID"
                    >
                      {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </span>

                  <span className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider border ${
                    isPaid
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-blue-50 text-[#1A175A] border-blue-200'
                  }`}>
                    <span className={`w-2 h-2 rounded-full ${isPaid ? 'bg-emerald-500' : 'bg-[#1A175A]'}`} />
                    {paymentLabel(order)}
                  </span>

                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white border border-slate-200 text-xs sm:text-sm text-slate-500 shadow-2xs">
                    <Clock className="w-4 h-4 text-slate-400" />
                    {formatDate(order.createdAt)}
                  </span>

                  <OrderInvoice order={{ ...order.invoiceOrder, orderNumber: order.orderId, paymentStatus: order.paymentStatus }} />
                  <button
                    type="button"
                    onClick={printOrderInvoice}
                    className="no-print inline-flex items-center justify-center w-9 h-9 rounded-full bg-white border border-slate-200 text-slate-500 hover:text-[#1A175A] hover:border-[#1A175A]/40 transition-colors cursor-pointer shadow-2xs"
                    title="Print invoice" aria-label="Print invoice"
                  >
                    <Printer className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* 2. Main Body */}
            <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-8">
              {!isClosed && (
                <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 mb-6 shadow-xs space-y-4">
                  <div className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-full bg-[#EEF1FB] text-[#1A175A] flex items-center justify-center shrink-0">
                      <Clock className="w-4 h-4" />
                    </span>
                    <div>
                      <h2 className="text-base sm:text-lg font-bold text-slate-900">Fulfillment &amp; Delivery Journey</h2>
                      <p className="text-xs sm:text-sm text-slate-500">Real-time status updates directly from our manufacturing &amp; logistics desk</p>
                    </div>
                  </div>

                  {(() => {
                    const steps = [
                      { label: 'Order Placed', sub: 'Order received' },
                      { label: 'Confirmed', sub: 'Verified & Accepted' },
                      { label: 'Packing', sub: 'Quality Checked' },
                      { label: 'Dispatched', sub: 'In Transit' },
                      { label: 'Out for Delivery', sub: 'On the Way' },
                      { label: 'Delivered', sub: 'At Your Clinic' },
                    ];
                    const activeStep = orderStatus === 'DELIVERED'
                      ? 5
                      : orderStatus === 'OUT_FOR_DELIVERY'
                        ? 4
                        : orderStatus === 'SHIPPED'
                          ? 3
                          : orderStatus === 'PROCESSING' || orderStatus === 'PACKED'
                            ? 2
                            : orderStatus === 'CONFIRMED'
                              ? 1
                              : 0;
                    const fillPercent = Math.min(100, Math.max(0, (activeStep / (steps.length - 1)) * 100));
                    return (
                      <div className="relative grid grid-cols-3 sm:grid-cols-6 gap-4 pt-2">
                        <div aria-hidden="true" className="hidden sm:block absolute top-6 left-[8%] right-[8%] h-[2px] bg-slate-200 overflow-hidden rounded-full">
                          <div
                            className="h-full bg-[#1A175A] transition-all duration-500"
                            style={{ width: `${fillPercent}%` }}
                          />
                        </div>
                        {steps.map((st, idx) => {
                          const done = idx <= activeStep;
                          return (
                            <div key={st.label} className="relative z-10 flex flex-col items-center text-center">
                              <span className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold border-2 transition-colors ${
                                done
                                  ? 'bg-[#1A175A] border-[#1A175A] text-white'
                                  : 'bg-white border-slate-200 text-slate-400'
                              }`}>
                                {idx === 0 || idx < activeStep ? <Check className="w-4 h-4" /> : idx + 1}
                              </span>
                              <span className={`mt-2 text-xs font-bold ${done ? 'text-[#1A175A]' : 'text-slate-400'}`}>
                                {st.label}
                              </span>
                              <span className="text-[11px] text-slate-400 hidden sm:block">{st.sub}</span>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-7 space-y-5">
                  <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
                      <div className="flex items-center gap-2.5">
                        <ShoppingBag className="w-5 h-5 text-[#1A175A]" />
                        <h2 className="text-base sm:text-lg font-bold text-slate-900">Purchased Items</h2>
                      </div>
                      <span className="text-xs font-bold text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
                        {order.items?.length || 0} {(order.items?.length || 0) === 1 ? 'item' : 'items'}
                      </span>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {(order.items || []).map((item, idx) => {
                        const imgUrl = item.image ? getImageUrl(item.image) : getPlaceholderSvg(item.name);
                        return (
                          <div key={item.id || idx} className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                            <div className="flex items-center gap-3.5 min-w-0">
                              <div className="relative shrink-0">
                                <img
                                  src={imgUrl}
                                  alt={item.name}
                                  loading="lazy"
                                  decoding="async"
                                  onError={(e) => { e.currentTarget.src = getPlaceholderSvg(item.name); }}
                                  className="w-14 h-16 rounded-xl object-cover bg-slate-50 border border-slate-200/80"
                                />
                                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#1A175A] text-white text-[10px] font-bold flex items-center justify-center">
                                  {item.quantity}
                                </span>
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm sm:text-base font-bold text-slate-900 truncate">{item.name}</p>
                                <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-slate-500">
                                  {item.size && <span className="bg-slate-100 px-2 py-0.5 rounded">Size: {item.size}</span>}
                                  {item.color && <span className="bg-slate-100 px-2 py-0.5 rounded">{formatColorLabel(item.color)}</span>}
                                  <span>Qty: {item.quantity}</span>
                                </div>
                                {item.embroidery && (
                                  <p className="text-xs text-[#1A175A] font-semibold mt-1">
                                    Custom Embroidery {Number(item.embroidery.price || 0) > 0 ? `(+₹${item.embroidery.price})` : ''}
                                  </p>
                                )}
                              </div>
                            </div>
                            <div className="text-base font-black text-slate-900 shrink-0">
                              ₹{Number(item.totalPrice || 0).toLocaleString('en-IN')}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-3.5">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
                      <div className="flex items-center gap-2.5">
                        <MapPin className="w-5 h-5 text-[#1A175A]" />
                        <h2 className="text-base sm:text-lg font-bold text-slate-900">Delivery Destination</h2>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-0.5 rounded-full">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Verified Address
                      </span>
                    </div>

                    <div className="space-y-2 text-sm text-slate-600">
                      <p className="text-base font-bold text-slate-900">{order.customerName || 'Verified Customer'}</p>
                      {order.shippingAddress && typeof order.shippingAddress === 'object' ? (
                        <p className="leading-relaxed">
                          {[
                            order.shippingAddress.hospitalName,
                            order.shippingAddress.addressLine || order.shippingAddress.addressLine1,
                            order.shippingAddress.city,
                            order.shippingAddress.state,
                            order.shippingAddress.pincode || order.shippingAddress.postalCode,
                          ].filter(Boolean).join(', ')}
                        </p>
                      ) : (
                        <p>Direct Healthcare Clinic Delivery</p>
                      )}
                      <div className="flex flex-wrap items-center gap-4 pt-1 text-xs sm:text-sm text-slate-500">
                        {order.customerPhone && (
                          <span className="inline-flex items-center gap-1.5"><Phone className="w-3.5 h-3.5" /> {order.customerPhone}</span>
                        )}
                        {order.customerEmail && (
                          <span className="inline-flex items-center gap-1.5"><User className="w-3.5 h-3.5" /> {order.customerEmail}</span>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#F7F9FE] border border-slate-200/70 p-3.5 flex items-start gap-2.5 text-xs sm:text-sm text-slate-600">
                      <Truck className="w-4 h-4 text-[#1A175A] shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-slate-800">
                          {order.courierName || 'Standard Insured Courier'}:
                        </strong>{' '}
                        {trackingNumber
                          ? `Tracking #${trackingNumber}`
                          : 'Delivered in hygienic packaging with real-time shipment tracking.'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-24">
                  <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-sm space-y-4 overflow-hidden">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
                      <div className="flex items-center gap-2.5">
                        <Package className="w-5 h-5 text-[#1A175A]" />
                        <h2 className="text-base sm:text-lg font-bold text-slate-900">Order Summary</h2>
                      </div>
                      <span className="text-xs font-mono font-bold text-slate-400">
                        RECEIPT #{order.orderId}
                      </span>
                    </div>

                    <div className="space-y-3 text-sm">
                      <div className="flex justify-between text-slate-600">
                        <span>Subtotal</span>
                        <span className="font-semibold text-slate-900">₹{itemsSubtotal.toLocaleString('en-IN')}</span>
                      </div>
                      {embroideryTotal > 0 && (
                        <div className="flex justify-between text-slate-600">
                          <span>Custom Embroidery</span>
                          <span className="font-semibold text-slate-900">+₹{embroideryTotal.toLocaleString('en-IN')}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-slate-600">
                        <span>Delivery &amp; Handling</span>
                        <span className="font-bold text-emerald-700">
                          {Number(order.shippingAmount || 0) > 0 ? `₹${Number(order.shippingAmount).toLocaleString('en-IN')}` : 'FREE'}
                        </span>
                      </div>

                      {(() => {
                        const hasExclusiveItem = Array.isArray(order.items) && order.items.some(
                          (it) => String(it.gstType || it.product?.gstType || 'inclusive').toLowerCase() === 'exclusive'
                        );
                        const taxAmt = Number(order.taxAmount || 0);
                        return hasExclusiveItem && taxAmt > 0 ? (
                          <div className="flex justify-between text-slate-600">
                            <span>GST</span>
                            <span className="font-semibold text-slate-900">+₹{taxAmt.toLocaleString('en-IN')}</span>
                          </div>
                        ) : null;
                      })()}

                      <div className="flex items-baseline justify-between pt-3.5 border-t border-slate-100">
                        <div>
                          <p className="text-sm font-black text-slate-900 uppercase">Total {isPaid ? 'Paid' : 'Amount'}</p>
                          <p className="text-xs text-slate-400">Includes GST</p>
                        </div>
                        <span className="text-2xl font-black text-[#1A175A]">
                          ₹{Number(order.totalAmount || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>

                    <div className="-mx-5 -mb-5 sm:-mx-6 sm:-mb-6 mt-4 p-5 border-t border-slate-100 bg-slate-50/70 rounded-b-2xl space-y-2.5 text-sm">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Payment Mode</span>
                        <span className="font-semibold text-slate-800">
                          {isCod ? 'Cash on Delivery (COD)' : 'Razorpay Secure Online'}
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500">Payment Status</span>
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase ${
                          isPaid ? 'bg-emerald-50 text-emerald-700' : 'bg-blue-50 text-[#1A175A]'
                        }`}>
                          {paymentLabel(order)}
                        </span>
                      </div>
                      {order.razorpayPaymentId && (
                        <div className="flex justify-between">
                          <span className="text-slate-500">Transaction ID</span>
                          <span className="font-mono text-xs text-slate-700">{order.razorpayPaymentId}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <Link
                    to="/products"
                    className="no-print w-full py-3.5 px-6 rounded-xl bg-[#1A175A] hover:bg-[#141247] text-white font-bold text-sm uppercase tracking-wider shadow-md flex items-center justify-center gap-2 transition-all"
                  >
                    <span>Continue Shopping</span>
                    <span>→</span>
                  </Link>

                  <Link
                    to="/account"
                    className="no-print block text-center text-sm font-bold text-[#1A175A] hover:underline py-1"
                  >
                    View All Orders →
                  </Link>
                </div>
              </div>
            </div>
          </>
        )}
      </section>
    </Layout>
  );
};

export default OrderSuccessPage;
