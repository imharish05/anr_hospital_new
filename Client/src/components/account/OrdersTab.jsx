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
  ChevronDown,
} from 'lucide-react';
import { OrderCardSkeleton } from '../SkeletonLoaders';
import { formatColorLabel } from '../../context/CartContext';
import {
  needsOnlinePayment,
  paymentLabel,
  trackingNumberOf,
} from '../../services/paymentShippingApi';

const ORDER_STEPS = [
  { id: 'CONFIRMED', label: 'Confirmed' },
  { id: 'PROCESSING', label: 'Packing' },
  { id: 'SHIPPED', label: 'Dispatched' },
  { id: 'OUT_FOR_DELIVERY', label: 'Out for Delivery' },
  { id: 'DELIVERED', label: 'Delivered' },
];

const getStepIndex = (status) => {
  switch (String(status || '').toUpperCase()) {
    case 'PENDING':
    case 'PLACED':
    case 'PENDING_PAYMENT':
    case 'PAID':
    case 'CONFIRMED':
      return 0;
    case 'PROCESSING':
    case 'PACKED':
      return 1;
    case 'SHIPPED':
      return 2;
    case 'OUT_FOR_DELIVERY':
      return 3;
    case 'DELIVERED':
      return 4;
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

const formatAddressLines = (addr, fallbackUser) => {
  if (!addr || typeof addr !== 'object') {
    return {
      name: fallbackUser?.name || 'Customer',
      line: 'Address details unavailable',
      phone: fallbackUser?.phone || '',
      email: fallbackUser?.email || '',
    };
  }
  const name = addr.fullName || addr.name || fallbackUser?.name || 'Customer';
  const parts = [
    addr.addressLine1 || addr.street || addr.address,
    addr.addressLine2 || addr.apartment,
    addr.city,
    addr.state,
    addr.pincode || addr.postalCode || addr.zip,
    addr.country || 'India',
  ].filter(Boolean);
  return {
    name,
    line: parts.join(', '),
    phone: addr.phone || addr.mobile || fallbackUser?.phone || '',
    email: addr.email || fallbackUser?.email || '',
  };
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

const openPrintableInvoice = (ord, user) => {
  const orderRef = ord.orderNumber || ord.id;
  const ship = formatAddressLines(ord.shippingAddress, user);
  const items = Array.isArray(ord.items) ? ord.items : [];
  const subtotal = Number(ord.subtotal || 0);
  const shipping = Number(ord.shippingAmount || 0);
  const discount = Number(ord.discountAmount || 0) + Number(ord.couponDiscount || 0);
  const total = Number(ord.totalAmount || 0);

  const rowsHtml = items
    .map((it) => {
      const name = it.name || it.productName || 'Medical Uniform';
      const variant = formatVariantText(it);
      const qty = Number(it.quantity || 1);
      const unit = Number(it.unitPrice ?? it.price ?? 0);
      const lineTotal = Number(it.totalPrice ?? unit * qty);
      return `
        <tr>
          <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;">
            <div style="font-weight:700;color:#0f172a;">${name}</div>
            ${variant ? `<div style="font-size:11px;color:#64748b;margin-top:2px;">${variant}</div>` : ''}
          </td>
          <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;text-align:center;">${qty}</td>
          <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;text-align:right;">₹${unit.toLocaleString('en-IN')}</td>
          <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;">₹${lineTotal.toLocaleString('en-IN')}</td>
        </tr>
      `;
    })
    .join('');

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Invoice - Order #${orderRef}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 32px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #1A175A; padding-bottom: 16px; margin-bottom: 24px; }
    .brand { font-size: 20px; font-weight: 900; color: #1A175A; }
    .meta { text-align: right; font-size: 12px; color: #475569; }
    table { width: 100%; border-collapse: collapse; margin-top: 20px; font-size: 13px; }
    th { text-align: left; padding: 10px 8px; background: #f8fafc; border-bottom: 1px solid #cbd5e1; font-size: 11px; text-transform: uppercase; color: #475569; }
    .totals { margin-top: 20px; margin-left: auto; width: 280px; font-size: 13px; }
    .totals-row { display: flex; justify-content: space-between; padding: 5px 0; color: #475569; }
    .totals-final { display: flex; justify-content: space-between; padding: 10px 0; margin-top: 6px; border-top: 2px solid #0f172a; font-weight: 900; font-size: 15px; color: #1A175A; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">ANR HOSPITAL GARMENTS</div>
      <div style="font-size:12px;color:#475569;margin-top:4px;">Banashankari, Bangalore, Karnataka</div>
    </div>
    <div class="meta">
      <div style="font-weight:800;font-size:14px;color:#0f172a;">TAX INVOICE / RECEIPT</div>
      <div>Order #${orderRef}</div>
      <div>Date: ${formatShortDate(ord.createdAt)}</div>
      <div>Status: ${ord.paymentStatus || ord.status}</div>
    </div>
  </div>
  <div style="font-size:12px;margin-bottom:20px;">
    <div style="font-weight:700;text-transform:uppercase;color:#64748b;margin-bottom:4px;">Billed & Shipped To</div>
    <div style="font-weight:700;font-size:14px;">${ship.name}</div>
    <div>${ship.line}</div>
    ${ship.phone ? `<div>Phone: ${ship.phone}</div>` : ''}
    ${ship.email ? `<div>Email: ${ship.email}</div>` : ''}
  </div>
  <table>
    <thead>
      <tr>
        <th>Item Description</th>
        <th style="text-align:center;">Qty</th>
        <th style="text-align:right;">Unit Price</th>
        <th style="text-align:right;">Amount</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="totals">
    <div class="totals-row"><span>Subtotal</span><span>₹${subtotal.toLocaleString('en-IN')}</span></div>
    <div class="totals-row"><span>Shipping Fee</span><span>${shipping > 0 ? `₹${shipping.toLocaleString('en-IN')}` : 'FREE'}</span></div>
    ${discount > 0 ? `<div class="totals-row"><span>Discount</span><span>-₹${discount.toLocaleString('en-IN')}</span></div>` : ''}
    <div class="totals-final"><span>Total Value (Incl. GST)</span><span>₹${total.toLocaleString('en-IN')}</span></div>
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=840,height=900');
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
  }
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
      PROCESSING: 'Packing',
      PACKED: 'Packing',
      SHIPPED: 'Dispatched',
      OUT_FOR_DELIVERY: 'Out for Delivery',
      DELIVERED: 'Delivered',
    }[statusKey] || 'Paid';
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
  trackingOpen,
  trackingData,
  toggleOrderTracking,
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
    const tracking = trackingData[ord.id];

    const shipping = formatAddressLines(ord.shippingAddress, user);
    const billingIsSame =
      !ord.billingAddress ||
      JSON.stringify(ord.billingAddress) === JSON.stringify(ord.shippingAddress);
    const billing = billingIsSame ? shipping : formatAddressLines(ord.billingAddress, user);

    const items = Array.isArray(ord.items) ? ord.items : [];
    const totalQty = items.reduce((sum, it) => sum + Number(it.quantity || 1), 0);
    const subtotal = Number(ord.subtotal || 0);
    const shippingFee = Number(ord.shippingAmount || 0);
    const discount = Number(ord.discountAmount || 0) + Number(ord.couponDiscount || 0);
    const totalAmount = Number(ord.totalAmount || 0);

    const txId = ord.razorpay_payment_id || ord.paymentGatewayRef || '—';
    const isPaid = ord.paymentStatus === 'PAID';
    const isRefunded = ord.paymentStatus === 'REFUNDED';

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
                Cancel Order
              </button>
            )}

            <button
              type="button"
              onClick={() => openPrintableInvoice(ord, user)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold uppercase tracking-wider border border-slate-200 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Download Invoice
            </button>
          </div>
        </div>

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
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#1A175A]">
                <Truck className="w-4 h-4 text-blue-600" />
                <span>Order Tracking</span>
              </div>
              <div className="flex items-center gap-2">
                <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${badge.cls}`}>
                  {badge.label}
                </span>
                {trackingNumber && (
                  <button
                    type="button"
                    onClick={() => toggleOrderTracking(ord)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EEF1FB] hover:bg-blue-100 text-[#1A175A] text-[11px] font-bold transition-colors"
                  >
                    Live Updates
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${trackingOpen[ord.id] ? 'rotate-180' : ''}`}
                    />
                  </button>
                )}
              </div>
            </div>

            <div className="relative pt-2 pb-1">
              {/* Connector Track */}
              <div className="hidden sm:block absolute top-6 left-[10%] right-[10%] h-0.5 bg-slate-200">
                <div
                  className="h-full bg-[#1A175A] transition-all duration-300"
                  style={{ width: `${(stepIdx / (ORDER_STEPS.length - 1)) * 100}%` }}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 relative">
                {ORDER_STEPS.map((stg, i) => {
                  const done = stepIdx >= i;
                  const current = stepIdx === i;
                  return (
                    <div key={stg.id} className="flex flex-col items-center text-center">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center border-2 transition-all z-10 ${
                          done
                            ? 'bg-[#1A175A] border-[#1A175A] text-white shadow-xs'
                            : 'bg-white border-slate-200 text-slate-300'
                        }`}
                      >
                        {done ? (
                          <Check className="w-4 h-4" />
                        ) : (
                          <span className="w-2 h-2 rounded-full bg-slate-200" />
                        )}
                      </div>
                      <div
                        className={`text-xs font-bold mt-2 ${
                          current || done ? 'text-[#1A175A]' : 'text-slate-400'
                        }`}
                      >
                        {stg.label}
                      </div>
                      {i === 0 && (
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {formatCompactDateTime(ord.createdAt)}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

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

            {trackingOpen[ord.id] && trackingNumber && (
              <div className="pt-3 border-t border-slate-100 text-xs">
                {tracking?.loading ? (
                  <p className="text-slate-500 py-1">Loading live courier events…</p>
                ) : tracking?.error ? (
                  <p className="text-rose-600 py-1">{tracking.error}</p>
                ) : tracking?.activities?.length > 0 ? (
                  <ul className="space-y-2.5">
                    {tracking.activities.map((ev, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <span className="w-2 h-2 rounded-full bg-[#1A175A] mt-1.5 shrink-0" />
                        <div>
                          <div className="font-semibold text-slate-800">{ev.activity}</div>
                          <div className="text-[11px] text-slate-500">
                            {[ev.location, ev.date].filter(Boolean).join(' • ')}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-slate-500 py-1">Courier has picked up the parcel. Live scan events will appear shortly.</p>
                )}
              </div>
            )}
          </div>
        ) : isClosedOrder ? (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>
              {statusKey === 'EXPIRED'
                ? 'This order was not paid in time and has expired. Nothing was charged.'
                : statusKey === 'REFUNDED' && isRefunded
                ? 'This order was refunded. The amount returns to the account you paid from within 5 to 7 working days.'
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
                <div key={idx} className="py-3.5 first:pt-1 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-14 h-14 rounded-xl border border-slate-200/80 bg-[#F7F9FE] overflow-hidden shrink-0 flex items-center justify-center">
                      {thumb ? (
                        <img src={thumb} alt={itemName} className="w-full h-full object-cover" />
                      ) : (
                        <Package className="w-5 h-5 text-slate-300" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">{itemName}</div>
                      {variantMeta && (
                        <div className="text-[11px] text-slate-500 mt-0.5">{variantMeta}</div>
                      )}
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Qty: {qty} × ₹{unitPrice.toLocaleString('en-IN')}
                      </div>
                      {it.embroidery && (
                        <div className="text-[10px] text-[#1A175A] bg-[#EEF1FB] rounded px-2 py-0.5 mt-1 inline-flex items-center gap-1 font-semibold">
                          <Sparkles className="w-2.5 h-2.5 text-blue-700" />
                          <span>Custom Tajima Embroidery: {it.embroidery.doctorName || 'Included'}</span>
                        </div>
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
          <span className="text-xs font-semibold text-slate-500">
            Click an order to view tracking &amp; invoice
          </span>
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
      <div className="lg:col-span-4 space-y-4">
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
            Open any order to download its GST receipt, track live Shiprocket updates, or request pre-dispatch cancellation.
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
