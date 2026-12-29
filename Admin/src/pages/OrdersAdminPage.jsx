import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Eye, Printer } from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import { PaginationTop, PaginationBottom } from '../components/Pagination';
import { fetchAdminOrders, updateOrderStatus } from '../redux/slices/ordersSlice';
import currencyJs from 'currency.js';
import { toast } from 'react-hot-toast';
import { checkPermission } from '../utils/rbac';
import { printInvoice } from '../utils/invoiceGenerator';
import api from '../services/api';

const fmt = (v, currency = 'INR') => {
  const isAed = String(currency).toUpperCase() === 'AED';
  const sym = isAed ? 'AED\u00A0' : (currency === 'USD' ? '$' : (currency === 'EUR' ? '€' : (currency === 'GBP' ? '£' : '₹')));
  return currencyJs(v || 0, { symbol: sym, precision: isAed ? 2 : 0 }).format();
};

const STATUS_TABS = ['All', 'CANCELLATION_REQUESTS', 'PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'];
// What an admin can move an order to from the table
const SETTABLE_STATUSES = ['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED', 'REFUNDED'];

const parseTimeline = (value) => {
  if (!value) return {};
  if (typeof value === 'string') {
    try { return JSON.parse(value) || {}; } catch (e) { return {}; }
  }
  return value;
};

// Money was received but has not gone back to the customer yet
const isRefundPending = (order) =>
  (order.status === 'CANCELLED' && order.paymentStatus === 'PAID') ||
  (order.status === 'PAYMENT_RECEIVED_STOCK_FAILED' && order.paymentStatus === 'PAID') ||
  parseTimeline(order.statusTimeline).refundStatus === 'PENDING_MANUAL';

// Which statuses the dropdown offers for an order in its current state
const statusOptionsFor = (order) => {
  if (order.statusTimeline?.cancellation?.state === 'PENDING') return [];
  if (order.status === 'REFUNDED') return [];
  if (order.status === 'DELIVERED' && /cod|cash on delivery/i.test(order.paymentMethod || '')) {
    return order.paymentStatus === 'PAID' ? ['REFUNDED'] : [];
  }
  // A cancelled order that was paid online can only move on to Refunded
  if (order.status === 'CANCELLED') return order.paymentStatus === 'PAID' ? ['REFUNDED'] : [];
  // Refunded makes sense only once money has been received
  return SETTABLE_STATUSES.filter((s) => s !== 'REFUNDED' || order.paymentStatus === 'PAID');
};
const STATUS_LABELS = {
  CANCELLATION_REQUESTS: 'Cancellation requests',
  All: 'All',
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
const STATUS_TEXT_LABELS = {
  PENDING: 'New Order',
  PENDING_PAYMENT: 'Pending Payment',
  PAID: 'New Order',
  CONFIRMED: 'Confirmed',
  PROCESSING: 'Packing',
  SHIPPED: 'Dispatched',
  OUT_FOR_DELIVERY: 'Out for Delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
  REFUNDED: 'Refunded',
  PAYMENT_RECEIVED_STOCK_FAILED: 'Stock Failed',
  EXPIRED: 'Expired',
};
const STATUS_COLORS = {
  PENDING: 'bg-orange-50 text-orange-700 font-semibold border border-orange-200',
  PENDING_PAYMENT: 'bg-orange-50 text-orange-700 font-semibold border border-orange-200',
  PAID: 'bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200',
  CONFIRMED: 'bg-blue-50 text-blue-700 font-semibold border border-blue-200',
  PROCESSING: 'bg-amber-50 text-amber-700 font-semibold border border-amber-200',
  SHIPPED: 'bg-purple-50 text-purple-700 font-semibold border border-purple-200',
  OUT_FOR_DELIVERY: 'bg-sky-50 text-sky-700 font-semibold border border-sky-200',
  DELIVERED: 'bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200',
  CANCELLED: 'bg-red-50 text-red-700 font-semibold border border-red-200',
  REFUNDED: 'bg-gray-100 text-gray-600 font-semibold border border-gray-200',
  PAYMENT_RECEIVED_STOCK_FAILED: 'bg-red-50 text-red-700 font-semibold border border-red-200',
  EXPIRED: 'bg-neutral-100 text-neutral-600 font-semibold border border-neutral-200',
};
const PAY_COLORS = { PAID: 'bg-green-50 text-green-700', UNPAID: 'bg-orange-50 text-orange-700', REFUNDED: 'bg-gray-100 text-gray-500' };

const OrdersAdminPage = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { items: orders, loading, total, totalPages } = useSelector(s => s.orders);
  const { admin } = useSelector(s => s.auth);
  const canUpdateOrder = checkPermission(admin, 'update_orders');

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [orderCounts, setOrderCounts] = useState({});

  const statusFromUrl = searchParams.get('status');
  const activeStatus = statusFromUrl || 'All';

  const loadStatusCounts = async () => {
    try {
      const res = await api.get('/orders/status-counts');
      if (res.data?.success) {
        setOrderCounts(res.data.counts || {});
      }
    } catch (err) {
      console.error('Failed to load status counts:', err);
    }
  };

  useEffect(() => {
    loadStatusCounts();
    const interval = setInterval(loadStatusCounts, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    dispatch(fetchAdminOrders({
      page,
      limit,
      search: search || undefined,
      status: activeStatus === 'All' ? undefined : activeStatus
    }));
  }, [dispatch, page, limit, search, activeStatus]);

  useEffect(() => {
    const handleStatusChanged = () => {
      loadStatusCounts();
      dispatch(fetchAdminOrders({
        page,
        limit,
        search: search || undefined,
        status: activeStatus === 'All' ? undefined : activeStatus
      }));
    };
    window.addEventListener('adminOrderStatusChanged', handleStatusChanged);
    return () => {
      window.removeEventListener('adminOrderStatusChanged', handleStatusChanged);
    };
  }, [activeStatus, search, page, limit, dispatch]);

  const handleTabClick = (s) => {
    setPage(1);
    if (s === 'All') {
      setSearchParams({});
    } else {
      setSearchParams({ status: s });
    }
  };

  const handleStatusUpdate = async (id, status, options = {}) => {
    if (status === 'CANCELLED') {
      const ok = window.confirm('Cancel this order? Its items go back into stock and the order cannot be reopened.');
      if (!ok) return;
    }
    if (status === 'REFUNDED' && !options.manualRefund) {
      const ok = window.confirm('Refund this order?\n\nAn online payment is sent back to the customer through Razorpay straight away. The order is closed and its items go back into stock. This cannot be undone.');
      if (!ok) return;
    }
    try {
      await dispatch(updateOrderStatus({ id, status, manualRefund: options.manualRefund })).unwrap();
      toast.success(`Order status updated to ${STATUS_LABELS[status] || status}`);
    } catch (err) {
      const failure = updateOrderStatus.lastError;
      if (failure?.code === 'REFUND_FAILED' && failure.canMarkManually) {
        // Razorpay refused: nothing was changed. Only an explicit second step records it as refunded.
        const markManually = window.confirm(`${failure.message}\n\nPress OK ONLY if you have already returned the money to the customer yourself (Razorpay dashboard or bank transfer). The order will then be marked as refunded.`);
        if (markManually) {
          handleStatusUpdate(id, status, { manualRefund: true });
          return;
        }
        toast.error('Refund not done. The order was left unchanged.');
        return;
      }
      toast.error(err || 'Failed to update order status');
    }
  };

  const filtered = ['All','CANCELLATION_REQUESTS'].includes(activeStatus)
    ? orders 
    : (activeStatus === 'PENDING' 
        ? orders.filter(o => o.status === 'PENDING' || o.status === 'PENDING_PAYMENT' || o.status === 'PAID' || o.status === 'PAYMENT_RECEIVED_STOCK_FAILED') 
        : orders.filter(o => o.status === activeStatus));

  const orderHeaders = ['Order', 'Customer', 'Items', 'Amount', 'Payment', 'Status', 'Date', 'Actions'];

  return (
    <AdminLayout title="Orders">
      {/* Status tabs */}
      <div className="flex gap-2 mb-6 overflow-x-auto pb-1 scrollbar-hide" role="tablist">
        {STATUS_TABS.map(s => {
          const countKey = s === 'All' ? 'ALL' : s;
          const count = orderCounts[countKey];
          return (
            <button
              key={s}
              onClick={() => handleTabClick(s)}
              role="tab" aria-selected={activeStatus === s}
              id={`orders-tab-${s}`}
              className={`flex-shrink-0 px-3.5 py-2 text-xs font-medium rounded-lg transition-all flex items-center gap-2 ${
                activeStatus === s ? 'bg-[#1a175a] text-white shadow-sm font-semibold' : 'bg-white text-brand-grey hover:bg-brand-light'
              }`}
            >
              <span>{STATUS_LABELS[s] || s}</span>
              {count !== undefined && (
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                  activeStatus === s 
                    ? 'bg-white/20 text-white' 
                    : (count > 0 ? 'bg-blue-100 text-[#1a175a]' : 'bg-neutral-100 text-neutral-500')
                }`}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="bg-white rounded-xl shadow-sm overflow-hidden">
        <PaginationTop
          search={search}
          onSearchChange={(s) => { setSearch(s); setPage(1); }}
          searchPlaceholder="Search order..."
          currentPage={page}
          totalItems={total || 0}
          limit={limit}
          onLimitChange={(l) => { setLimit(l); setPage(1); }}
        />
        <div className="overflow-x-auto">
          <table className="w-full text-sm" aria-label="Orders table">
            <thead>
              <tr className="bg-brand-light/40 text-left">
                {orderHeaders.map(h => (
                  <th key={h} className="px-4 py-3 text-xs font-semibold text-brand-grey uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [...Array(8)].map((_, i) => (
                  <tr key={i} className="border-b border-brand-light">
                    {[...Array(orderHeaders.length)].map((_, j) => <td key={j} className="px-4 py-3"><div className="skeleton h-4 w-16" /></td>)}
                  </tr>
                ))
              ) : filtered.map(order => {
                const hasCustomEmbroidery = order.items && order.items.some(it => {
                  let emb = it.embroidery;
                  if (!emb && it.selectedVariant) {
                    if (typeof it.selectedVariant === 'string') {
                      try { emb = JSON.parse(it.selectedVariant)?.customEmbroidery; } catch (e) {}
                    } else if (typeof it.selectedVariant === 'object') {
                      emb = it.selectedVariant.customEmbroidery;
                    }
                  }
                  if (typeof emb === 'string') {
                    try { emb = JSON.parse(emb); } catch (e) {}
                  }
                  return emb && (emb.doctorName || emb.designation || emb.hasLogo || emb.logoUrl);
                });

                return (
                <tr key={order.id} className="border-b border-brand-light hover:bg-brand-light/20 transition-colors">
                  <td className="px-4 py-3">
                    <Link
                      to={`/order/${order.id}`}
                      className="font-mono text-xs font-semibold text-[#1a175a] hover:underline hover:text-blue-700 transition-colors"
                      title={`View Order ${order.orderNumber}`}
                    >
                      {order.orderNumber}
                      {order.statusTimeline?.cancellation?.state === 'PENDING' && <span className="block text-xs text-amber-700">Review cancellation</span>}
                    </Link>
                    {order.isFraudFlagged && <AlertTriangle size={12} className="inline ml-1 text-red-500" title="Fraud flagged" />}
                    {isRefundPending(order) && (
                      <span className="block mt-1 text-[10px] bg-red-50 text-red-700 font-bold px-1.5 py-0.5 rounded border border-red-200 w-fit whitespace-nowrap">
                        Refund pending
                      </span>
                    )}
                    {(order.awbCode || order.trackingNumber) && (
                      <span className="block mt-1 text-[10px] text-neutral-600 w-fit whitespace-nowrap" title="Courier and tracking number">
                        {order.courierName ? `${order.courierName} · ` : ''}
                        <span className="font-mono font-semibold text-[#1a175a]">{order.awbCode || order.trackingNumber}</span>
                      </span>
                    )}
                    {hasCustomEmbroidery && (
                      <span className="block mt-1 text-[10px] bg-blue-50 text-[#1a175a] font-bold px-1.5 py-0.5 rounded border border-blue-200 w-fit whitespace-nowrap">
                        ✂️ Custom Embroidery
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium">{order.customer?.name || 'Customer'}</p>
                    <p className="text-xs text-brand-grey">{order.customer?.email}</p>
                  </td>
                  <td className="px-4 py-3 text-center font-medium">
                    {order.items && order.items.length > 0
                      ? order.items.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0)
                      : 1}
                  </td>
                  <td className="px-4 py-3 font-semibold">{fmt(order.totalAmount)}</td>
                  <td className="px-4 py-3"><span className={`text-xs px-2 py-0.5 rounded-full ${PAY_COLORS[order.paymentStatus] || 'bg-gray-100'}`}>{order.paymentStatus}</span>
                  </td>
                  <td className="px-4 py-3">
                    {(() => {
                      const normalizedStatus = order.status === 'PAID' ? 'PENDING' : order.status;
                      const label = STATUS_TEXT_LABELS[order.status] || STATUS_LABELS[order.status] || order.status || 'Unknown';
                      const badgeCls = STATUS_COLORS[normalizedStatus] || 'bg-neutral-100 text-neutral-700 font-semibold border border-neutral-200';
                      return <span className={`inline-block text-xs px-2.5 py-0.5 rounded-full whitespace-nowrap ${badgeCls}`}>{label}</span>;
                    })()}
                  </td>
                  <td className="px-4 py-3 text-brand-grey text-xs">{new Date(order.createdAt).toLocaleDateString('en-IN')}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => navigate(`/order/${order.id}`)}
                        className="p-1.5 bg-[#1a175a]/10 hover:bg-[#1a175a] hover:text-white text-[#1a175a] rounded-lg transition-all flex items-center gap-1 text-xs font-semibold border border-[#1a175a]/20 shadow-2xs"
                        title="View Order Details"
                        id={`view-order-${order.id}`}
                      >
                        <Eye size={14} /> Details
                      </button>
                      {/* <button
                        onClick={() => {
                          toast.success(`Opening Tax Invoice for Order ${order.orderNumber}...`);
                          printInvoice(order);
                        }}
                        className="p-1.5 bg-neutral-100 hover:bg-neutral-900 hover:text-white text-neutral-700 rounded-lg transition-all flex items-center gap-1 text-xs font-medium border border-neutral-200"
                        title="Print GST Tax Invoice"
                        id={`print-order-${order.id}`}
                      >
                        <Printer size={14} /> Invoice
                      </button> */}
                    </div>
                  </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!loading && filtered.length === 0 && (
            <div className="py-12 text-center text-brand-grey">No orders found for this status.</div>
          )}
        </div>
        <PaginationBottom
          currentPage={page}
          totalPages={totalPages || 1}
          totalItems={total || 0}
          onPageChange={(p) => setPage(p)}
        />
      </div>

    </AdminLayout>
  );
};

export default OrdersAdminPage;

