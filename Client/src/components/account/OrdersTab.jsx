import OrderInvoice, { printOrderInvoice } from '../OrderInvoice';
import { formatAddressLines } from '../../utils/orderAddress';
import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Package,
  AlertCircle,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  XCircle,
  Download,
  Check,
  MapPin,
  FileText,
  CreditCard,
  Truck,
  Lock,
  Sparkles,
  MessageSquare,
} from 'lucide-react';
import { OrderCardSkeleton } from '../SkeletonLoaders';
import { formatColorLabel } from '../../context/CartContext';
import { EmbroiderySummary } from '../embroidery/EmbroiderySummary';
import {
  needsOnlinePayment,
  paymentLabel,
  trackingNumberOf,
} from '../../services/paymentShippingApi';

const ORDER_STEPS = [
  { id: 'PLACED', label: 'Order Placed' },
  { id: 'CONFIRMED', label: 'Confirmed' },
  { id: 'PROCESSING', label: 'Packing' },
  { id: 'SHIPPED', label: 'Dispatched' },
  { id: 'OUT_FOR_DELIVERY', label: 'Out for Delivery' },
  { id: 'DELIVERED', label: 'Delivered' },
];

function OrderTimeline({ stepIdx }) {
  const viewport = React.useRef(null);

  React.useLayoutEffect(() => {
    const el = viewport.current;
    const centerStep = () => {
      const stepWidth = el.scrollWidth / ORDER_STEPS.length;
      el.scrollLeft = stepWidth * (stepIdx + 0.5) - el.clientWidth / 2;
    };
    centerStep();
    const observer = new ResizeObserver(centerStep);
    observer.observe(el);
    return () => observer.disconnect();
  }, [stepIdx]);

  return (
    <div ref={viewport} role="region" aria-label="Order progress" tabIndex={0}
      className="overflow-x-auto overscroll-x-contain py-2">
      <ol className="flex min-w-[42rem]">
        {ORDER_STEPS.map((step, i) => (
          <li key={step.id} aria-current={stepIdx === i ? 'step' : undefined}
            className="relative flex min-w-0 flex-1 flex-col items-center text-center">
            {i < ORDER_STEPS.length - 1 && (
              <span aria-hidden="true" className={`absolute left-1/2 top-4 h-0.5 w-full -translate-y-1/2 ${i < stepIdx ? 'bg-[#1A175A]' : 'bg-slate-200'}`} />
            )}
            <span className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full border-2 ${i <= stepIdx ? 'border-[#1A175A] bg-[#1A175A] text-white' : 'border-slate-200 bg-white'}`}>
              {i <= stepIdx ? <Check className="h-4 w-4" /> : <span className="h-2 w-2 rounded-full bg-slate-200" />}
            </span>
            <span className={`mt-2 whitespace-nowrap text-xs font-bold ${i <= stepIdx ? 'text-[#1A175A]' : 'text-slate-500'}`}>
              {step.label}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

const getStepIndex = (status) => {
  switch (String(status || '').toUpperCase()) {
    case 'PENDING':
    case 'PLACED':
    case 'PENDING_PAYMENT':
    case 'PAID':
      return 0;
    case 'CONFIRMED':
      return 1;
    case 'PROCESSING':
    case 'PACKED':
      return 2;
    case 'SHIPPED':
      return 3;
    case 'OUT_FOR_DELIVERY':
      return 4;
    case 'DELIVERED':
      return 5;
    default:
      return 0;
  }
};

const formatShortDate = (val) => {
  if (!val) return '';
  return new Date(val).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

const formatLongDateTime = (val) => {
  if (!val) return '';
  const d = new Date(val);
  const datePart = d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const timePart = d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${datePart} at ${timePart}`;
};

const formatCompactDateTime = (val) => {
  if (!val) return '';
  const d = new Date(val);
  const datePart = d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const timePart = d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${datePart}, ${timePart}`;
};

const formatVariantText = (it) => {
  if (it.selectedVariant && typeof it.selectedVariant === 'object') {
    return Object.entries(it.selectedVariant)
      .map(([k, v]) => `${k}: ${typeof v === 'object' && v !== null ? formatColorLabel(v, '') : v}`)
      .join(' • ');
  }
  return [
    it.color && `Color: ${formatColorLabel(it.color, '')}`,
    it.size && `Size: ${it.size}`,
  ]
    .filter(Boolean)
    .join(' • ');
};

const getStatusBadge = (ord) => {
  const statusKey = String(ord.status || 'CONFIRMED').toUpperCase();
  const awaitingPayment = needsOnlinePayment(ord);
  const isClosed = ['CANCELLED', 'REFUNDED', 'EXPIRED', 'PAYMENT_RECEIVED_STOCK_FAILED'].includes(statusKey);

  if (isClosed) {
    const label = {
      CANCELLED: 'Cancelled',
      REFUNDED: 'Refunded',
      EXPIRED: 'Expired',
      PAYMENT_RECEIVED_STOCK_FAILED: 'Refund in Progress',
    }[statusKey] || 'Closed';
    return {
      label,
      cls: 'bg-rose-50 text-rose-700 border border-rose-200',
    };
  }
  if (awaitingPayment) {
    return {
      label: 'Payment Pending',
      cls: 'bg-amber-50 text-amber-700 border border-amber-200',
    };
  }
  if (statusKey === 'PAID' || ord.paymentStatus === 'PAID') {
    const label = {
      CONFIRMED: 'Confirmed',
      PROCESSING: 'Packing',
      PACKED: 'Packing',
      SHIPPED: 'Dispatched',
      OUT_FOR_DELIVERY: 'Out for Delivery',
      DELIVERED: 'Delivered',
    }[statusKey] || 'Order Placed';
    return {
      label,
      cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    };
  }
  const label = {
    CONFIRMED: 'Confirmed',
    PROCESSING: 'Packing',
    PACKED: 'Packing',
    SHIPPED: 'Dispatched',
    OUT_FOR_DELIVERY: 'Out for Delivery',
    DELIVERED: 'Delivered',
  }[statusKey] || statusKey.replace(/_/g, ' ');
  return {
    label,
    cls: 'bg-blue-50 text-blue-700 border border-blue-200',
  };
};

const OrdersTab = ({
  user,
  orders,
  loadingOrders,
  ordersError,
  loadOrders,
  isEligibleForCancellation,
  setCancelModalOrder,
  handleCompletePayment,
  payingOrderId,
  payNotices,
}) => {
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const ORDERS_PER_PAGE = 6;
  const [ordersPage, setOrdersPage] = useState(1);

  const totalOrderPages = Math.max(1, Math.ceil(orders.length / ORDERS_PER_PAGE));

  useEffect(() => {
    if (ordersPage > totalOrderPages) {
      setOrdersPage(totalOrderPages);
    }
  }, [ordersPage, totalOrderPages]);

  const paginatedOrders = orders.slice(
    (ordersPage - 1) * ORDERS_PER_PAGE,
    ordersPage * ORDERS_PER_PAGE
  );

  const selectedOrder = selectedOrderId
    ? orders.find((o) => String(o.id) === String(selectedOrderId)) || null
    : null;

  if (loadingOrders) {
    return (
      <div className="space-y-4">
        {[1, 2].map((i) => (
          <OrderCardSkeleton key={i} />
        ))}
      </div>
    );
  }

  if (ordersError) {
    return (
      <div className="bg-white rounded-2xl p-8 text-center max-w-md mx-auto border border-red-200">
        <AlertCircle className="w-10 h-10 text-red-500 mx-auto mb-3" />
        <h3 className="text-base font-bold text-slate-900">Unable to load orders</h3>
        <p className="text-xs text-slate-600 mt-1">{ordersError}</p>
        <button
          type="button"
          onClick={loadOrders}
          className="mt-4 inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#1A175A] text-white text-xs font-bold hover:bg-blue-900"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry Orders
        </button>
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="bg-white rounded-2xl p-12 text-center border border-slate-200/90 shadow-xs">
        <Package className="w-12 h-12 text-slate-300 mx-auto mb-3" />
        <h3 className="text-base font-bold text-slate-800">No Orders Placed Yet</h3>
        <p className="text-xs text-slate-500 mt-1">Order your first clinical scrub suit or consultation coat.</p>
        <Link to="/" className="mt-4 inline-block px-5 py-2.5 rounded-xl bg-[#1A175A] text-white text-xs font-bold">
          Start Shopping
        </Link>
      </div>
    );
  }

  // DETAIL VIEW
  if (selectedOrder) {
    const ord = selectedOrder;
    const orderRef = ord.orderNumber || ord.id;
    const badge = getStatusBadge(ord);
    const statusKey = String(ord.status || 'CONFIRMED').toUpperCase();
    const awaitingPayment = needsOnlinePayment(ord);
    const isClosedOrder = ['CANCELLED', 'REFUNDED', 'EXPIRED', 'PAYMENT_RECEIVED_STOCK_FAILED'].includes(statusKey);
    const canCancel = isEligibleForCancellation(ord);
    const stepIdx = getStepIndex(ord.status);
    const payNotice = payNotices[ord.id];
    const trackingNumber = trackingNumberOf(ord);

    const shipping = formatAddressLines(ord.shippingAddress, user);
    const billing = ord.billingAddress ? formatAddressLines(ord.billingAddress, user) : shipping;
    const billingIsSame = JSON.stringify(billing) === JSON.stringify(shipping);

    const items = Array.isArray(ord.items) ? ord.items : [];
    const totalQty = items.reduce((sum, it) => sum + Number(it.quantity || 1), 0);
    const subtotal = Number(ord.subtotal || 0);
    const shippingFee = Number(ord.shippingAmount || 0);
    const discount = Number(ord.discountAmount || ord.couponDiscount || 0);
    const totalAmount = Number(ord.totalAmount || 0);

    const txId = ord.razorpay_payment_id || ord.paymentGatewayRef || '—';
    const isPaid = ord.paymentStatus === 'PAID';
    const isRefunded = ord.paymentStatus === 'REFUNDED';
    const request = ord.statusTimeline?.cancellation;
    const approved = request?.state === 'APPROVED';
    const declined = request?.state === 'REJECTED';
    const refundDone = isRefunded || ord.statusTimeline?.refundStatus === 'COMPLETED';

    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setSelectedOrderId(null)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#1A175A] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Orders
        </button>

        <OrderInvoice order={ord} user={user} />
        {/* Header Card */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-lg sm:text-xl font-black text-[#1A175A]">
                Order {orderRef}
              </h2>
              <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${badge.cls}`}>
                {badge.label}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Placed on {formatLongDateTime(ord.createdAt)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {awaitingPayment && (
              <button
                type="button"
                onClick={() => handleCompletePayment(ord)}
                disabled={Boolean(payingOrderId)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1A175A] hover:bg-[#141247] text-white text-xs font-bold transition-colors disabled:opacity-60"
              >
                <Lock className="w-3.5 h-3.5 text-blue-200" />
                {payingOrderId === ord.id ? 'Opening payment…' : 'Complete Payment'}
              </button>
            )}

            {canCancel && (
              <button
                type="button"
                onClick={() => setCancelModalOrder(ord)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50/80 hover:bg-rose-100 text-rose-600 text-[11px] font-bold uppercase tracking-wider border border-rose-200 transition-colors"
              >
                <XCircle className="w-3.5 h-3.5" />
                Request cancellation
              </button>
            )}

            <button
              type="button"
              onClick={printOrderInvoice}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold uppercase tracking-wider border border-slate-200 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Download Invoice
            </button>
          </div>
        </div>

        {request && <section aria-label="Cancellation details" className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h3 className="font-bold text-[#1a175a]">{approved ? 'Cancellation approved' : declined ? 'Cancellation declined' : 'Cancellation under review'}</h3>
              {request.reviewedAt && <p className="mt-1 text-xs text-slate-500">{formatLongDateTime(request.reviewedAt)}</p>}
              {!(approved && (refundDone || isPaid)) && <p className="mt-1 text-sm text-slate-600">{approved
                ? 'No payment was collected.' : declined ? 'Your order remains active.' : 'We will update this order once your request is reviewed.'}</p>}
            </div>
            {approved && (refundDone || isPaid) && <div className="text-sm sm:text-right">
              <span className={refundDone ? 'text-emerald-700' : 'text-amber-700'}>{refundDone ? 'Refund processed' : 'Refund pending'}</span>
              <strong className="block mt-1 text-base">{ord.currency || 'INR'} {Number(ord.statusTimeline.refundAmount ?? totalAmount).toLocaleString('en-IN')}</strong>
            </div>}
          </div>
          <dl className="mt-4 grid gap-3 border-t border-slate-100 pt-3 text-sm sm:grid-cols-2">
            <div><dt className="text-xs text-slate-500">Your reason</dt><dd className="mt-1 break-words">{request.reason}</dd></div>
            {request.remarks && <div><dt className="text-xs text-slate-500">Message from ANR</dt><dd className="mt-1 break-words">{request.remarks}</dd></div>}
          </dl>
        </section>}
        {(payNotice || awaitingPayment) && (
          <div
            role={payNotice ? 'alert' : undefined}
            className={`p-4 rounded-2xl border text-xs font-semibold flex items-start gap-2.5 ${
              payNotice?.tone === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : payNotice?.tone === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-blue-50 border-blue-200 text-blue-900'
            }`}
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="leading-relaxed">
              {payNotice?.text ||
                'This order is saved but not paid yet. Complete the payment to confirm it; unpaid orders are released after 15 minutes.'}
            </span>
          </div>
        )}

        {/* Order Tracking Stepper */}
        {!isClosedOrder && !awaitingPayment ? (
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#1A175A]">
                <Truck className="w-4 h-4 text-blue-600" />
                <span>Order Tracking</span>
              </div>
              <div className="flex items-center gap-2">
                <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${badge.cls}`}>
                  {badge.label}
                </span>
              </div>
            </div>

            <OrderTimeline stepIdx={stepIdx} />

            {trackingNumber && (
              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <div>
                  <span className="font-semibold text-slate-800">{ord.courierName || 'Courier'}:</span>{' '}
                  <span className="font-mono font-bold text-[#1A175A]">{trackingNumber}</span>
                </div>
                {ord.trackingUrl && (
                  <a
                    href={ord.trackingUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-blue-600 font-bold hover:underline"
                  >
                    Track Shipment →
                  </a>
                )}
              </div>
            )}
          </div>
        ) : isClosedOrder && !approved ? (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>
              {statusKey === 'EXPIRED'
                ? 'This order was not paid in time and has expired. Nothing was charged.'
                : statusKey === 'REFUNDED' && isRefunded
                ? 'This order was refunded. The amount returns to the account you paid from within 5 to 7 working days.'
                : ord.statusTimeline?.refundStatus === 'PENDING_MANUAL'
                ? 'Order cancelled. Your refund is awaiting review.'
                : isPaid || isRefunded
                ? 'This order was cancelled before dispatch. Your refund is being sent back to the account you paid from.'
                : 'This order was cancelled before dispatch. Nothing was charged.'}
            </span>
          </div>
        ) : null}

        {/* Shipping & Billing Address Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#1A175A]">
              <MapPin className="w-4 h-4 text-blue-600" />
              <span>Shipping Address</span>
            </div>
            <div className="text-xs text-slate-600 space-y-1.5 leading-relaxed">
              <div className="font-bold text-slate-900 text-sm">{shipping.name}</div>
              <div>{shipping.line}</div>
              {shipping.phone && (
                <div className="pt-1">
                  <span className="text-slate-400">Phone:</span>{' '}
                  <span className="font-medium text-slate-800">{shipping.phone}</span>
                </div>
              )}
              {shipping.email && (
                <div>
                  <span className="text-slate-400">Email:</span>{' '}
                  <span className="font-medium text-slate-800">{shipping.email}</span>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#1A175A]">
                <FileText className="w-4 h-4 text-blue-600" />
                <span>Billing Address</span>
              </div>
              {billingIsSame && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  ✓ Same as Shipping
                </span>
              )}
            </div>
            <div className="text-xs text-slate-600 space-y-1.5 leading-relaxed">
              <div className="font-bold text-slate-900 text-sm">{billing.name}</div>
              <div>{billing.line}</div>
              {billing.phone && (
                <div className="pt-1">
                  <span className="text-slate-400">Phone:</span>{' '}
                  <span className="font-medium text-slate-800">{billing.phone}</span>
                </div>
              )}
              {billing.email && (
                <div>
                  <span className="text-slate-400">Email:</span>{' '}
                  <span className="font-medium text-slate-800">{billing.email}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Payment Details Card */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#1A175A]">
            <CreditCard className="w-4 h-4 text-blue-600" />
            <span>Payment Details</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-1">
            <div>
              <div className="text-[11px] text-slate-400 font-medium">Payment Method</div>
              <div className="text-xs font-bold text-slate-900 mt-1">{paymentLabel(ord)}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400 font-medium">Payment Status</div>
              <div className="mt-1">
                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                    isPaid
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : isRefunded
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                  }`}
                >
                  • {ord.paymentStatus || 'UNPAID'}
                </span>
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400 font-medium">Payment Transaction ID</div>
              <div className="text-xs font-mono font-semibold text-slate-800 mt-1 break-all">{txId}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400 font-medium">Payment Date</div>
              <div className="text-xs font-semibold text-slate-800 mt-1">
                {formatCompactDateTime(ord.createdAt)}
              </div>
            </div>
          </div>
        </div>

        {/* Ordered Items Card */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-3.5">
          <h3 className="text-sm font-bold text-[#1A175A]">
            Ordered Items ({totalQty})
          </h3>

          <div className="divide-y divide-slate-100">
            {items.map((it, idx) => {
              const itemName = it.name || it.productName || 'Medical Uniform';
              const qty = Number(it.quantity || 1);
              const unitPrice = Number(it.unitPrice ?? it.price ?? 0);
              const lineTotal = Number(it.totalPrice ?? unitPrice * qty);
              const variantMeta = formatVariantText(it);
              const thumb = it.displayImage || it.variantImage || it.image || it.productImage || '';

              return (
                <div key={idx} className="py-3.5 first:pt-1 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <div className="w-14 h-14 rounded-xl border border-slate-200/80 bg-[#F7F9FE] overflow-hidden shrink-0 flex items-center justify-center">
                      {thumb ? (
                        <img src={thumb} alt={itemName} className="w-full h-full object-cover" />
                      ) : (
                        <Package className="w-5 h-5 text-slate-300" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">{itemName}</div>
                      {variantMeta && (
                        <div className="text-[11px] text-slate-500 mt-0.5">{variantMeta}</div>
                      )}
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Qty: {qty} × ₹{unitPrice.toLocaleString('en-IN')}
                      </div>
                      {it.embroidery && (
                        <EmbroiderySummary
                          embroidery={it.embroidery}
                          price={it.embroideryPrice}
                          className="mt-2.5 max-w-md"
                        />
                      )}
                    </div>
                  </div>

                  <div className="text-xs sm:text-sm font-bold text-slate-900 shrink-0">
                    ₹{lineTotal.toLocaleString('en-IN')}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-2 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-semibold text-slate-900">₹{subtotal.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Shipping Fee</span>
              <span className={`font-semibold ${shippingFee > 0 ? 'text-slate-900' : 'text-emerald-600'}`}>
                {shippingFee > 0 ? `₹${shippingFee.toLocaleString('en-IN')}` : 'FREE'}
              </span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Discount</span>
                <span className="font-semibold">-₹{discount.toLocaleString('en-IN')}</span>
              </div>
            )}
            <div className="pt-2 border-t border-slate-100 flex items-baseline justify-between">
              <span className="text-sm font-bold text-slate-900">Total Value</span>
              <div className="text-right">
                <div className="text-base font-black text-[#1A175A]">
                  ₹{totalAmount.toLocaleString('en-IN')}
                </div>
                <div className="text-[10px] text-slate-400">(Includes GST)</div>
              </div>
            </div>
          </div>
        </div>

        {/* Support Banner */}
        <div className="bg-white rounded-2xl border border-slate-200/90 px-5 py-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-600">
            Need help with this order? Contact our ANR clinical support team.
          </div>
          <Link
            to="/contact"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 hover:border-[#1A175A] text-xs font-bold text-[#1A175A] transition-colors shrink-0"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Support Chat
          </Link>
        </div>
      </div>
    );
  }

  // LIST VIEW
  const paidOrdersCount = orders.filter((o) => o.paymentStatus === 'PAID').length;
  const totalSpent = orders.reduce(
    (sum, o) => (['CANCELLED', 'REFUNDED', 'EXPIRED'].includes(String(o.status || '').toUpperCase()) ? sum : sum + Number(o.totalAmount || 0)),
    0
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div className="lg:col-span-8 space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg sm:text-xl font-black text-[#1A175A]">My Orders</h2>
          
        </div>

        <div className="space-y-3.5">
        {paginatedOrders.map((ord) => {
          const orderRef = ord.orderNumber || ord.id;
          const badge = getStatusBadge(ord);
          const items = Array.isArray(ord.items) ? ord.items : [];
          const firstItem = items[0];
          const totalQty = items.reduce((sum, it) => sum + Number(it.quantity || 1), 0);
          const firstThumb =
            firstItem?.displayImage ||
            firstItem?.variantImage ||
            firstItem?.image ||
            firstItem?.productImage ||
            '';
          const firstVariant = firstItem ? formatVariantText(firstItem) : '';

          return (
            <div
              key={ord.id}
              onClick={() => {
                setSelectedOrderId(ord.id);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedOrderId(ord.id);
                }
              }}
              className="bg-white rounded-2xl border border-slate-200/90 hover:border-[#1A175A]/40 hover:shadow-md transition-all cursor-pointer p-4 sm:p-5 shadow-xs"
            >
              {ord.statusTimeline?.cancellation && <p className="text-xs font-semibold text-indigo-800 mb-2">Cancellation {ord.statusTimeline.cancellation.state.toLowerCase()}</p>}
              {/* Top Row */}
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm sm:text-base font-black text-[#1A175A]">
                      Order {orderRef}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-600 uppercase">
                      {ord.currency || 'INR'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {formatShortDate(ord.createdAt)}
                  </div>
                </div>

                <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full shrink-0 ${badge.cls}`}>
                  {badge.label}
                </span>
              </div>

              {/* Middle Item Preview */}
              {firstItem && (
                <div className="border-y border-slate-100 py-3 my-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-xl border border-slate-200/80 bg-[#F7F9FE] overflow-hidden shrink-0 flex items-center justify-center">
                      {firstThumb ? (
                        <img
                          src={firstThumb}
                          alt={firstItem.name || firstItem.productName || 'Garment'}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Package className="w-5 h-5 text-slate-300" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                        {firstItem.name || firstItem.productName || 'Medical Uniform'}
                      </div>
                      {firstVariant && (
                        <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                          {firstVariant}
                        </div>
                      )}
                    </div>
                  </div>
                  {items.length > 1 && (
                    <span className="text-[11px] font-semibold text-slate-400 shrink-0">
                      +{items.length - 1} more
                    </span>
                  )}
                </div>
              )}

              {/* Bottom Row */}
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 font-medium">
                  {totalQty} {totalQty === 1 ? 'item' : 'items'}
                </span>
                <div className="inline-flex items-center gap-1 text-sm font-black text-[#1A175A]">
                  <span>₹{Number(ord.totalAmount || 0).toLocaleString('en-IN')}</span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </div>
              </div>
            </div>
          );
        })}
        </div>

        {totalOrderPages > 1 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
            <span className="text-xs text-slate-500 font-medium">
              Showing{' '}
              <span className="font-bold text-slate-800">{(ordersPage - 1) * ORDERS_PER_PAGE + 1}</span>
              –
              <span className="font-bold text-slate-800">{Math.min(ordersPage * ORDERS_PER_PAGE, orders.length)}</span>
              {' '}of <span className="font-bold text-slate-800">{orders.length}</span> orders
            </span>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={ordersPage === 1}
                onClick={() => {
                  setOrdersPage((p) => Math.max(1, p - 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:border-[#1A175A] hover:text-[#1A175A] disabled:opacity-40 disabled:pointer-events-none inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>

              {Array.from({ length: totalOrderPages }, (_, i) => i + 1).map((pNum) => (
                <button
                  key={pNum}
                  type="button"
                  onClick={() => {
                    setOrdersPage(pNum);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`w-8 h-8 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    ordersPage === pNum
                      ? 'bg-[#1A175A] text-white shadow-xs'
                      : 'bg-white border border-slate-200 text-slate-700 hover:border-[#1A175A] hover:text-[#1A175A]'
                  }`}
                >
                  {pNum}
                </button>
              ))}

              <button
                type="button"
                disabled={ordersPage >= totalOrderPages}
                onClick={() => {
                  setOrdersPage((p) => Math.min(totalOrderPages, p + 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:border-[#1A175A] hover:text-[#1A175A] disabled:opacity-40 disabled:pointer-events-none inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Right Summary & Support Column */}
      <div className="lg:col-span-4 space-y-4 lg:sticky lg:top-24">
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-3.5">
          <div className="flex items-center gap-2 text-sm font-bold text-[#1A175A]">
            <Package className="w-4 h-4 text-blue-600" />
            <span>Orders Overview</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-[#F7F9FE] border border-slate-200/80 p-3">
              <div className="text-[11px] text-slate-500 font-medium">Total Orders</div>
              <div className="text-lg font-black text-[#1A175A] mt-0.5">{orders.length}</div>
            </div>
            <div className="rounded-xl bg-[#F7F9FE] border border-slate-200/80 p-3">
              <div className="text-[11px] text-slate-500 font-medium">Paid Orders</div>
              <div className="text-lg font-black text-emerald-700 mt-0.5">{paidOrdersCount}</div>
            </div>
          </div>
          <div className="rounded-xl bg-[#EEF1FB]/60 border border-blue-200/60 px-3.5 py-2.5 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700">Total Order Value</span>
            <span className="font-black text-[#1A175A]">₹{totalSpent.toLocaleString('en-IN')}</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-2.5">
          <h3 className="text-sm font-bold text-[#1A175A]">Need GST Invoice or Help?</h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Open any order to download its GST receipt, view shipment tracking, or cancel orders without custom embroidery within 24 hours and before dispatch.
          </p>
          <div className="pt-1 flex flex-wrap gap-2">
            <Link
              to="/contact"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:border-[#1A175A] text-xs font-bold text-[#1A175A] transition-colors"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Support Desk
            </Link>
            <Link
              to="/products"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1A175A] hover:bg-[#141247] text-xs font-bold text-white transition-colors"
            >
              Shop More
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OrdersTab;
