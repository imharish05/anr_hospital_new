import CodAction from '../components/CodAction';
import { useCallback, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, MapPin, CreditCard, Package, Phone, Mail, Copy, Printer, Check, AlertTriangle, RefreshCw, XCircle, ChevronRight, Truck
} from 'lucide-react';
import currencyJs from 'currency.js';
import toast from 'react-hot-toast';
import AdminLayout from '../components/AdminLayout';
import Loader from '../components/Loader';
import OrderEmbroideryDetails from '../components/OrderEmbroideryDetails';
import OrderShipmentPanel from '../components/OrderShipmentPanel';
import { describeEmbroidery } from '../utils/embroideryCatalog';
import { updateOrderStatus } from '../redux/slices/ordersSlice';
import { getImageUrl } from '../utils/imageUrl';
import { getPlaceholderSvg } from '../utils/placeholder';
import { printInvoice } from '../utils/invoiceGenerator';
import { checkPermission } from '../utils/rbac';
import api from '../services/api';

const fmt = (v, currency = 'INR') => {
  const isAed = String(currency).toUpperCase() === 'AED';
  const sym = isAed ? 'AED\u00A0' : (currency === 'USD' ? '$' : (currency === 'EUR' ? '€' : (currency === 'GBP' ? '£' : '₹')));
  return currencyJs(v || 0, { symbol: sym, precision: isAed ? 2 : 0 }).format();
};

const SETTABLE_STATUSES = ['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED', 'REFUNDED'];

const STATUS_LABELS = {
  PENDING: 'New Orders',
  PENDING_PAYMENT: 'Pending Payment',
  PAID: 'Paid',
  CONFIRMED: 'Confirmed',
  PROCESSING: 'Packing',
  SHIPPED: 'Dispatched',
  OUT_FOR_DELIVERY: 'Out for Delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
  REFUNDED: 'Refunded',
  PAYMENT_RECEIVED_STOCK_FAILED: 'Paid · Stock Failed',
  EXPIRED: 'Expired',
};

const STATUS_COLORS = {
  PENDING_PAYMENT: 'bg-orange-50 text-orange-700 border-orange-200',
  PAID: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PENDING: 'bg-orange-50 text-orange-700 border-orange-200',
  CONFIRMED: 'bg-blue-50 text-blue-700 border-blue-200',
  PROCESSING: 'bg-purple-50 text-purple-700 border-purple-200',
  SHIPPED: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  OUT_FOR_DELIVERY: 'bg-orange-50 text-orange-700 border-orange-200',
  DELIVERED: 'bg-green-50 text-green-700 border-green-200',
  REFUNDED: 'bg-purple-50 text-purple-700 border-purple-200',
  CANCELLED: 'bg-red-50 text-red-700 border-red-200',
  PAYMENT_RECEIVED_STOCK_FAILED: 'bg-rose-50 text-rose-700 border-rose-200',
};

const STEPPER_STAGES = [
  { key: 'CONFIRMED', label: 'Confirmed', match: ['CONFIRMED'] },
  { key: 'PROCESSING', label: 'Packing', match: ['PROCESSING'] },
  { key: 'SHIPPED', label: 'Dispatched', match: ['SHIPPED'] },
  { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery', match: ['OUT_FOR_DELIVERY'] },
  { key: 'DELIVERED', label: 'Delivered', match: ['DELIVERED'] },
];

const getNextStageAction = (status) => {
  switch (status) {
    case 'PENDING':
    case 'PENDING_PAYMENT':
    case 'PAID':
      return {
        nextStatus: 'CONFIRMED',
        label: 'Confirm Order',
        cls: 'bg-[#1a175a] hover:bg-[#141247] text-white',
      };
    case 'CONFIRMED':
      return {
        nextStatus: 'PROCESSING',
        label: 'Pack Order',
        cls: 'bg-purple-700 hover:bg-purple-800 text-white',
      };
    case 'PROCESSING':
      return {
        nextStatus: 'SHIPPED',
        label: 'Mark Dispatched',
        cls: 'bg-emerald-700 hover:bg-emerald-800 text-white',
      };
    case 'SHIPPED':
      return {
        nextStatus: 'OUT_FOR_DELIVERY',
        label: 'Out for Delivery',
        cls: 'bg-sky-700 hover:bg-sky-800 text-white',
      };
    case 'OUT_FOR_DELIVERY':
      return {
        nextStatus: 'DELIVERED',
        label: 'Delivered',
        cls: 'bg-emerald-600 hover:bg-emerald-700 text-white',
      };
    default:
      return null;
  }
};

const statusOptionsFor = (order) => {
  if (!order) return [];
  if (order.status === 'REFUNDED') return [];
  if (order.status === 'DELIVERED' && /cod|cash on delivery/i.test(order.paymentMethod || '')) {
    return order.paymentStatus === 'PAID' ? ['REFUNDED'] : [];
  }
  if (order.status === 'CANCELLED') return order.paymentStatus === 'PAID' ? ['REFUNDED'] : [];
  return SETTABLE_STATUSES.filter((s) => s !== 'REFUNDED' || order.paymentStatus === 'PAID');
};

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
  if (typeof parsed === 'string' && parsed !== '{}' && parsed !== '[]') return { variant: parsed };
  return null;
};

const renderAddress = (rawAddr) => {
  const addr = parseJsonObj(rawAddr);
  if (!addr) return <p className="text-neutral-400 text-xs italic">No address details recorded</p>;
  if (addr.plainText) {
    return <p className="text-neutral-700 text-xs leading-relaxed">{addr.plainText}</p>;
  }

  const name = addr.fullName || addr.name || `${addr.firstName || ''} ${addr.lastName || ''}`.trim();
  const phone = addr.phone || addr.mobile || '';
  const email = addr.email || '';
  const line1 = addr.flatHouse || addr.addressLine1 || addr.line1 || '';
  const line2 = addr.areaStreet || addr.addressLine2 || addr.line2 || '';
  const landmark = addr.landmark || '';
  const city = addr.city || '';
  const state = addr.state || '';
  const pincode = addr.pincode || addr.postalCode || '';
  const country = addr.country || '';

  return (
    <div className="text-xs space-y-1">
      {name && <p className="font-semibold text-neutral-900">{name}</p>}
      <p className="text-neutral-600 leading-relaxed">
        {line1}{line2 ? `, ${line2}` : ''}{landmark ? ` (near ${landmark})` : ''}{city ? `, ${city}` : ''}{state ? `, ${state}` : ''} {pincode}
        {country ? `, ${country}` : ''}
      </p>
      {(phone || email) && (
        <div className="text-neutral-600 text-[11px] pt-1.5 border-t border-neutral-100 mt-2 space-y-0.5">
          {phone && (
            <p className="flex items-center gap-1">
              <Phone size={11} className="text-[#1a175a] shrink-0" />
              <span className="font-medium text-neutral-800">Phone:</span>
              <span>{phone}</span>
            </p>
          )}
          {email && (
            <p className="flex items-center gap-1 break-all">
              <Mail size={11} className="text-[#1a175a] shrink-0" />
              <span className="font-medium text-neutral-800">Email:</span>
              <span>{email}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
};

const OrderDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { admin } = useSelector((s) => s.auth);
  const canUpdateOrder = checkPermission(admin, 'update_orders');

  const [remarks, setRemarks] = useState('');
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const loadOrder = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/orders/${id}`);
      const fetched = res.data?.order || res.data?.data || res.data;
      if (!fetched || !fetched.id) {
        toast.error('Order not found');
        navigate('/orders', { replace: true });
        return;
      }
      setOrder(fetched);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load order details');
      navigate('/orders', { replace: true });
    } finally {
      setLoading(false);
    }
  }, [id, navigate]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  const handleStatusUpdate = async (nextStatus, options = {}) => {
    if (!order) return;
    if (nextStatus === 'CANCELLED') {
      const ok = window.confirm('Cancel this order? Its items go back into stock and the order cannot be reopened.');
      if (!ok) return;
    }
    if (nextStatus === 'REFUNDED' && !options.manualRefund) {
      const ok = window.confirm('Refund this order?\n\nAn online payment is sent back to the customer through Razorpay straight away. The order is closed and its items go back into stock. This cannot be undone.');
      if (!ok) return;
    }
    setUpdatingStatus(true);
    try {
      const updated = await dispatch(updateOrderStatus({ id: order.id, status: nextStatus, manualRefund: options.manualRefund })).unwrap();
      toast.success(`Order status updated to ${STATUS_LABELS[nextStatus] || nextStatus}`);
      setOrder((prev) => ({
        ...prev,
        ...(updated || {}),
        status: updated?.status || nextStatus,
        paymentStatus: updated?.paymentStatus || prev.paymentStatus,
        statusTimeline: updated?.statusTimeline || prev.statusTimeline,
      }));
    } catch (err) {
      const failure = updateOrderStatus.lastError;
      if (failure?.code === 'REFUND_FAILED' && failure.canMarkManually) {
        const markManually = window.confirm(`${failure.message}\n\nPress OK ONLY if you have already returned the money to the customer yourself (Razorpay dashboard or bank transfer). The order will then be marked as refunded.`);
        if (markManually) {
          setUpdatingStatus(false);
          handleStatusUpdate(nextStatus, { manualRefund: true });
          return;
        }
        toast.error('Refund not done. The order was left unchanged.');
        return;
      }
      toast.error(err || 'Failed to update order status');
    } finally {
      setUpdatingStatus(false);
    }
  };

  if (loading) {
    return (
      <AdminLayout title="Order Details">
        <div className="py-20 flex justify-center"><Loader /></div>
      </AdminLayout>
    );
  }

  if (!order) return null;

  const currency = order.currency || 'INR';
  const shippingObj = parseJsonObj(order.shippingAddress) || {};
  const billingObj = parseJsonObj(order.billingAddress) || {};
  const timeline = parseJsonObj(order.statusTimeline) || {};

  const customerName = order.customer?.name || billingObj.fullName || billingObj.name || shippingObj.fullName || shippingObj.name || 'Guest / Customer';
  const customerEmail = order.customer?.email || billingObj.email || shippingObj.email || '';
  const customerPhone = order.customer?.phone || billingObj.phone || shippingObj.phone || '';

  const totalUnits = (order.items || []).reduce((sum, item) => sum + (Number(item.quantity) || 1), 0);
  const currentStageIdx = STEPPER_STAGES.findIndex((s) => s.match.includes(order.status));
  const isClosedNegative = ['CANCELLED', 'REFUNDED', 'EXPIRED', 'PAYMENT_RECEIVED_STOCK_FAILED'].includes(order.status);
  const cod = /\bcod\b|cash on delivery/i.test(order.paymentMethod || '');
  const canCollect = cod && canUpdateOrder && order.status === 'DELIVERED' && order.paymentStatus === 'UNPAID';
  const returning = cod && /RTO|RETURN TO ORIGIN|RETURNED/i.test(order.shipmentStatus || '');
  const cancellation = timeline.cancellation;
  const pending = cancellation?.state === 'PENDING';
  async function review(decision) {
    if (updatingStatus || !window.confirm(decision === 'APPROVED' ? 'Cancel this order and release stock? Paid online orders will be submitted for refund.' : 'Decline cancellation?')) return;
    setUpdatingStatus(true);
    try {
      const { data } = await api.post('/orders/' + id + '/cancellation', { decision, remarks });
      toast.success(data.message);
      await loadOrder();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to save decision');
    } finally { setUpdatingStatus(false); }
  }
  const nextAction = !pending && canUpdateOrder && !isClosedNegative && !returning ? getNextStageAction(order.status) : null;
  const canCancelOrder = !pending && canUpdateOrder && ['PENDING', 'PENDING_PAYMENT', 'PAID', 'CONFIRMED', 'PROCESSING'].includes(order.status);
  const showShiprocketPanel =
    ['PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(order.status) ||
    Boolean(order.awbCode || order.trackingNumber || order.shiprocketOrderId);

  const handlePrintInvoice = () => {
    toast.success(`Opening Tax Invoice for Order ${order.orderNumber}...`);
    printInvoice(order);
  };

  return (
    <AdminLayout title={`Order ${order.orderNumber}`}>
      <div className="space-y-6">
        {cancellation && <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 text-sm">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="font-bold text-base">Cancellation request</h2>
            <span className="rounded-full bg-indigo-50 text-indigo-900 text-xs capitalize px-3 py-1">{cancellation.state.toLowerCase()}</span>
          </div>
          <dl className="grid gap-4 sm:grid-cols-2 border-t pt-3">
            <div><dt className="text-xs text-slate-500">Customer reason</dt><dd className="break-words mt-1">{cancellation.reason}</dd></div>
            {cancellation.remarks && <div><dt className="text-xs text-slate-500">Your message</dt><dd className="break-words mt-1">{cancellation.remarks}</dd></div>}
            {timeline.refundStatus && <div><dt className="text-xs text-slate-500">Refund</dt><dd className="capitalize mt-1">{timeline.refundStatus.replaceAll('_',' ').toLowerCase()}</dd></div>}
          </dl>
          {pending && canUpdateOrder && <>
            <input className="w-full rounded-lg border p-2 bg-white" maxLength={500} value={remarks} onChange={e=>setRemarks(e.target.value)} placeholder="Customer message (required to decline)" />
            <div className="flex justify-end flex-wrap gap-2">
              <button disabled={updatingStatus} className="rounded-lg bg-[#1a175a] px-4 py-2 text-white" onClick={()=>review('APPROVED')}>Approve cancellation</button>
              <button disabled={updatingStatus || !remarks.trim()} className="rounded-lg border bg-white px-4 py-2 disabled:opacity-50" onClick={()=>review('REJECTED')}>Decline</button>
            </div>
          </>}
        </section>}
        {/* Top Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <button
              type="button"
              onClick={() => navigate('/orders')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-grey hover:text-[#1a175a] transition-colors mb-1.5"
            >
              <ArrowLeft size={14} /> Back to Orders
            </button>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-playfair text-2xl font-bold text-brand-text">Order {order.orderNumber}</h2>
              <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border uppercase tracking-wider ${STATUS_COLORS[order.status] || 'bg-neutral-100 text-neutral-700 border-neutral-200'}`}>
                {STATUS_LABELS[order.status] || (order.status ? order.status.replace(/_/g, ' ') : 'PENDING')}
              </span>
              {order.isFraudFlagged && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
                  <AlertTriangle size={12} /> Fraud Flagged
                </span>
              )}
            </div>
            <p className="text-xs text-brand-grey mt-0.5">
              Placed on {new Date(order.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {canCancelOrder && (
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => handleStatusUpdate('CANCELLED')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-red-50 text-red-600 border border-red-200 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50"
              >
                <XCircle size={14} /> Cancel Order
              </button>
            )}
            {/* <button
              type="button"
              onClick={handlePrintInvoice}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#1a175a] hover:bg-[#141247] text-white rounded-lg text-xs font-bold transition-colors shadow-2xs"
            >
              <Printer size={14} /> Print GST Invoice
            </button> */}
            <button
              type="button"
              onClick={() => navigate('/orders')}
              className="px-4 py-2 bg-white hover:bg-neutral-50 text-neutral-700 border border-neutral-300 rounded-lg text-xs font-semibold transition-colors"
            >
              Back
            </button>
          </div>
        </div>

        {/* Fulfillment Status Stepper */}
        <section className="bg-white rounded-xl border border-brand-light p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-2.5">
              <Package size={16} className="text-[#1a175a]" />
              <h3 className="text-sm font-semibold text-brand-text">Fulfillment Status</h3>
              <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border uppercase tracking-wider ${STATUS_COLORS[order.status] || 'bg-neutral-100 text-neutral-700 border-neutral-200'}`}>
                {STATUS_LABELS[order.status] || order.status}
              </span>
            </div>
            <CodAction order={order} onSaved={() => setOrder(prev => ({ ...prev, paymentStatus: 'PAID' }))} />
            {nextAction && (
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => handleStatusUpdate(nextAction.nextStatus)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-colors shadow-2xs cursor-pointer disabled:opacity-50 ${nextAction.cls}`}
              >
                {updatingStatus ? <RefreshCw size={13} className="animate-spin" /> : null}
                <span>{nextAction.label}</span>
                <ChevronRight size={14} />
              </button>
            )}
          </div>

          {isClosedNegative ? (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 font-medium">
              This order is marked as <strong>{STATUS_LABELS[order.status] || order.status}</strong>. Fulfillment is closed.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 relative">
              {/* Connecting track & active progress line (desktop/tablet) */}
              <div
                aria-hidden="true"
                className="hidden sm:block absolute top-4 left-[10%] right-[10%] h-[2px] bg-neutral-200 z-0"
              >
                <div
                  className="h-full bg-emerald-600 transition-all duration-300"
                  style={{
                    width: `${currentStageIdx >= 0 ? Math.max(0, Math.min(100, (currentStageIdx / Math.max(1, STEPPER_STAGES.length - 1)) * 100)) : 0}%`,
                  }}
                />
              </div>
              {STEPPER_STAGES.map((stage, idx) => {
                const isDone = currentStageIdx >= idx;
                const isCurrent = currentStageIdx === idx;
                const ts = timeline[stage.key] || timeline[stage.key.toLowerCase()];
                const NodeTag = canUpdateOrder ? 'button' : 'div';
                return (
                  <NodeTag
                    key={stage.key}
                    {...(canUpdateOrder ? {
                      type: 'button',
                      disabled: updatingStatus || returning || (cod && idx <= currentStageIdx),
                      onClick: () => handleStatusUpdate(stage.key),
                      title: `Click to set status to ${stage.label}`,
                    } : {})}
                    className={`flex flex-col items-center text-center relative z-10 ${canUpdateOrder ? 'cursor-pointer group disabled:opacity-60' : ''}`}
                  >
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold border-2 transition-colors ${
                        isDone
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : isCurrent
                          ? 'bg-white border-[#1a175a] text-[#1a175a]'
                          : 'bg-white border-neutral-200 text-neutral-400 group-hover:border-[#1a175a]/50'
                      }`}
                    >
                      {isDone ? <Check size={14} /> : idx + 1}
                    </div>
                    <p className={`mt-2 text-xs font-semibold ${isDone ? 'text-brand-text' : 'text-neutral-400 group-hover:text-neutral-700'}`}>
                      {stage.label}
                    </p>
                    <p className="text-[10px] text-neutral-400 mt-0.5">
                      {ts ? new Date(ts).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : (isDone ? 'Completed' : 'Upcoming')}
                    </p>
                  </NodeTag>
                );
              })}
            </div>
          )}
        </section>

        {/* Main 2-Column Content */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN (8/12) */}
          <div className="lg:col-span-8 space-y-6">
            {/* Purchased Items */}
            <section className="bg-white rounded-xl border border-brand-light shadow-2xs overflow-hidden">
              <div className="px-5 py-4 border-b border-neutral-100 flex items-center justify-between">
                <h3 className="font-playfair font-semibold text-base text-brand-text flex items-center gap-2">
                  <Package size={16} className="text-[#1a175a]" />
                  Purchased Items ({order.items?.length || 0})
                </h3>
                <span className="text-xs font-semibold text-brand-grey">{totalUnits} Total Units</span>
              </div>
              <div className="p-4 space-y-3 bg-slate-50/60">
                {(order.items || []).map((item, idx) => {
                  const variantObj = parseJsonObj(item.selectedVariant);
                  const EXCLUDE_KEYS = new Set(['id', 'sku', 'variantId', 'productId', 'stock', 'price', 'mrp', 'customEmbroidery', 'embroidery']);
                  const variantEntries = variantObj
                    ? Object.entries(variantObj).filter(([k, v]) => !EXCLUDE_KEYS.has(k) && v !== undefined && v !== null && v !== '')
                    : [];
                  const embInfo = describeEmbroidery(item.embroidery || variantObj?.customEmbroidery || variantObj?.embroidery);
                  const hasEmbroidery = Boolean(embInfo);
                  const embTotal = hasEmbroidery && embInfo.price > 0 ? embInfo.price * (Number(item.quantity) || 1) : 0;

                  return (
                    <div
                      key={item.id || idx}
                      className={`rounded-2xl border p-4 space-y-3 transition-all ${
                        hasEmbroidery
                          ? 'border-[#1a175a]/30 bg-white shadow-sm ring-1 ring-[#1a175a]/5'
                          : 'border-neutral-200/80 bg-white shadow-2xs'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3.5">
                        <div className="flex items-start gap-3.5 min-w-0 flex-1">
                          <img
                            src={getImageUrl(item.productImage || item.image) || getPlaceholderSvg(item.productName || item.name || 'Product')}
                            alt={item.productName || item.name}
                            className="w-14 h-16 object-cover rounded-xl border border-neutral-200 shrink-0"
                            onError={(e) => { e.target.onerror = null; e.target.src = getPlaceholderSvg(item.productName || item.name || 'Product'); }}
                          />
                          <div className="flex-1 min-w-0">
                            <p className="font-bold text-neutral-900 text-sm leading-snug">{item.productName || item.name || 'Product'}</p>
                            {item.sku && <p className="text-[11px] text-neutral-400 font-mono mt-0.5">SKU: {item.sku}</p>}
                            {variantEntries.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5 mt-1.5">
                                {variantEntries.map(([k, v]) => (
                                  <span key={k} className="text-[11px] bg-neutral-100 text-neutral-700 px-2 py-0.5 rounded font-medium border border-neutral-200">
                                    <span className="capitalize text-neutral-400">{k}:</span> {v}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-[11px] text-neutral-400 italic block mt-1">Standard Variant</span>
                            )}
                            {hasEmbroidery && (
                              <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-[#1a175a]/8 px-2.5 py-0.5 text-[10px] font-bold text-[#1a175a]">
                                With Custom Embroidery
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-1 shrink-0 pt-3 sm:pt-0 border-t sm:border-t-0 border-neutral-100">
                          <div className="flex items-center gap-3 whitespace-nowrap">
                            <span className="text-xs font-medium text-neutral-500 tabular-nums">
                              Qty <strong className="text-neutral-800">{item.quantity}</strong> × {fmt(item.unitPrice || item.price, currency)}
                            </span>
                            <span className="text-base font-black text-[#1a175a] tabular-nums">
                              {fmt(item.totalPrice || (item.quantity * (item.unitPrice || item.price)), currency)}
                            </span>
                          </div>
                          {embTotal > 0 && (
                            <p className="text-[11px] font-medium text-neutral-400 tabular-nums">
                              incl. {fmt(embTotal, currency)} embroidery
                            </p>
                          )}
                        </div>
                      </div>

                      <OrderEmbroideryDetails embroidery={item.embroidery} fallback={variantObj} />
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Delivery & Billing Addresses */}
            <section className="bg-white rounded-xl border border-brand-light p-5 shadow-2xs space-y-4">
              <h3 className="font-playfair font-semibold text-base text-brand-text">Delivery &amp; Billing Addresses</h3>
              <div className="grid md:grid-cols-2 gap-4">
                <div className="bg-neutral-50/60 p-4 rounded-lg border border-neutral-200 flex items-start gap-3">
                  <MapPin size={18} className="text-[#1a175a] mt-0.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-2">Shipping Address</h4>
                    {renderAddress(order.shippingAddress)}
                  </div>
                </div>
                <div className="bg-neutral-50/60 p-4 rounded-lg border border-neutral-200 flex items-start gap-3">
                  <CreditCard size={18} className="text-[#1a175a] mt-0.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-2">Billing Address</h4>
                    {renderAddress(order.billingAddress || order.shippingAddress)}
                  </div>
                </div>
              </div>
            </section>

            {/* Logistics / Shipment Panel (shown once Packing is reached/completed or shipment exists) */}
            {!pending && showShiprocketPanel && (
              <OrderShipmentPanel order={order} onOrderChange={(updated) => setOrder((prev) => ({ ...prev, ...updated }))} />
            )}
          </div>

          {/* RIGHT SIDEBAR COLUMN (4/12) */}
          <div className="lg:col-span-4 space-y-6">
            {/* Customer Details */}
            <section className="bg-white rounded-xl border border-brand-light p-5 shadow-2xs space-y-3">
              <div className="border-b border-neutral-100 pb-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#1a175a]">Customer Details</h3>
                <p className="text-[11px] text-neutral-500 mt-0.5">Contact and profile information</p>
              </div>
              <div className="space-y-3 text-xs">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block">Full Name</span>
                  <p className="font-bold text-neutral-900 text-sm mt-0.5">{customerName}</p>
                </div>
                {customerEmail && (
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block">Email Address</span>
                    <p className="flex items-center gap-1.5 text-neutral-700 mt-0.5 break-all">
                      <Mail size={12} className="text-[#1a175a] shrink-0" />
                      {customerEmail}
                    </p>
                  </div>
                )}
                {customerPhone && (
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block">Phone Number</span>
                    <p className="flex items-center gap-1.5 text-neutral-700 mt-0.5">
                      <Phone size={12} className="text-[#1a175a] shrink-0" />
                      {customerPhone}
                    </p>
                  </div>
                )}
              </div>
            </section>

            {/* Payment & Fulfillment */}
            <section className="bg-white rounded-xl border border-brand-light p-5 shadow-2xs space-y-3.5">
              <div className="border-b border-neutral-100 pb-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#1a175a]">Payment &amp; Fulfillment</h3>
                <p className="text-[11px] text-neutral-500 mt-0.5">Transaction reference and workflow</p>
              </div>
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-neutral-500 font-medium">Payment Status</span>
                  <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-md uppercase tracking-wide ${
                    order.paymentStatus === 'PAID' ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' :
                    order.paymentStatus === 'REFUNDED' ? 'bg-purple-100 text-purple-800 border border-purple-200' :
                    'bg-orange-100 text-orange-800 border border-orange-200'
                  }`}>
                    {order.paymentStatus || 'UNPAID'}
                  </span>
                </div>
                {cod && checkPermission(admin,'view_payments') && <button type="button"
                  className="mt-3 block text-xs font-semibold text-indigo-900 underline"
                  onClick={() => navigate('/payments?codOrder=' + encodeURIComponent(order.orderNumber))}>
                  Manage COD payment and returns
                </button>}
                <div className="flex items-center justify-between">
                  <span className="text-neutral-500 font-medium">Payment Method</span>
                  <span className="font-semibold text-neutral-900">{order.paymentMethod || 'Online Payment'}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block mb-1">Transaction Ref ID</span>
                  {(order.razorpay_payment_id || order.paymentGatewayRef) ? (
                    <div className="flex items-center gap-1.5">
                      <span className="flex-1 truncate text-xs font-mono font-semibold text-neutral-900 bg-neutral-50 border border-neutral-200 px-2.5 py-1.5 rounded-md select-all">
                        {order.razorpay_payment_id || order.paymentGatewayRef}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(order.razorpay_payment_id || order.paymentGatewayRef);
                          toast.success('Transaction Ref ID copied!');
                        }}
                        className="p-1.5 text-neutral-500 hover:text-[#1a175a] border border-neutral-200 rounded-md hover:bg-neutral-50"
                        title="Copy Transaction Ref ID"
                      >
                        <Copy size={13} />
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs text-neutral-400 italic">N/A</span>
                  )}
                </div>
              </div>
            </section>

            {/* Financial Summary */}
            <section className="bg-white rounded-xl border border-brand-light p-5 shadow-2xs space-y-3">
              <div className="border-b border-neutral-100 pb-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#1a175a]">Financial Summary</h3>
                <p className="text-[11px] text-neutral-500 font-mono mt-0.5">Invoice: INV-{order.orderNumber}</p>
              </div>
              <div className="space-y-2 text-xs text-neutral-600">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="font-medium text-neutral-900">{fmt(order.subtotal || order.totalAmount, currency)}</span>
                </div>
                {(() => {
                  const totalDisc = Number(order.discountAmount || 0);
                  const couponDisc = Number(order.couponDiscount || 0);
                  const resolvedCoupon = couponDisc > 0 ? couponDisc : totalDisc;
                  return resolvedCoupon > 0 ? (
                    <div className="flex justify-between text-emerald-600 font-medium">
                      <span>Coupon Discount{order.coupon?.code ? ` (${order.coupon.code})` : ''}</span>
                      <span>-{fmt(resolvedCoupon, currency)}</span>
                    </div>
                  ) : null;
                })()}
                <div className="flex justify-between">
                  <span>Shipping Fee</span>
                  <span className="font-medium text-neutral-900">{Number(order.shippingAmount) === 0 ? 'FREE' : fmt(order.shippingAmount, currency)}</span>
                </div>
                {Number(order.taxAmount) > 0 && (
                  <div className="flex justify-between">
                    <span>{Number(order.taxRate) > 0 ? `GST Tax (${Number(order.taxRate)}% Included)` : 'GST Tax (Included)'}</span>
                    <span className="font-medium text-neutral-900">{fmt(order.taxAmount, currency)}</span>
                  </div>
                )}
                <div className="flex justify-between items-center pt-3 border-t border-neutral-200 text-neutral-900 font-bold text-sm">
                  <span>Total Order Value</span>
                  <span className="text-[#1a175a] text-base">{fmt(order.totalAmount, currency)}</span>
                </div>
              </div>
            </section>
          </div>
        </div>

        {/* Bottom Footer */}
        <div className={canCollect
          ? 'sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-light bg-white p-3 shadow-[0_-4px_18px_rgba(26,23,90,0.10)] sm:px-5'
          : 'flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-brand-light'}>
          {canCollect ? <div className="flex items-center gap-2 text-xs text-neutral-600 sm:flex-col sm:items-start sm:gap-0.5">
            <span>Amount to collect</span>
            <strong className="text-base text-[#1a175a]">{fmt(order.totalAmount, currency)}</strong>
          </div> : <button
            type="button"
            onClick={() => navigate('/orders')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-grey hover:text-[#1a175a] transition-colors"
          >
            <ArrowLeft size={14} /> Back to Orders
          </button>}
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            {canCollect && <CodAction prominent order={order} onSaved={() => setOrder(prev => ({ ...prev, paymentStatus: 'PAID' }))} />}
            {nextAction && (
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => handleStatusUpdate(nextAction.nextStatus)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-colors shadow-2xs cursor-pointer disabled:opacity-50 ${nextAction.cls}`}
              >
                {updatingStatus ? <RefreshCw size={13} className="animate-spin" /> : null}
                <span>{nextAction.label}</span>
                <ChevronRight size={14} />
              </button>
            )}
            {/* <button
              type="button"
              onClick={handlePrintInvoice}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#1a175a] hover:bg-[#141247] text-white rounded-lg text-xs font-bold transition-colors shadow-2xs"
            >
              <Printer size={14} /> Print GST Invoice
            </button> */}
            <button
              type="button"
              onClick={() => navigate('/orders')}
              className="h-10 px-4 bg-white hover:bg-neutral-50 text-neutral-700 border border-neutral-300 rounded-lg text-xs font-semibold transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
};

export default OrderDetailPage;
