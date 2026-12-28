import { useCallback, useEffect, useState } from 'react';
import {
  Truck,
  ExternalLink,
  Download,
  RefreshCw,
  XCircle,
  PackageCheck,
  PlugZap,
  Loader2,
  ChevronDown,
  Check,
  Copy,
  Scale,
  Search,
  Pencil,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useSelector } from 'react-redux';
import api from '../services/api';
import { checkPermission } from '../utils/rbac';

// Order statuses in which a parcel can be booked or marked as dispatched
const SHIPPABLE = ['PENDING', 'PAID', 'CONFIRMED', 'PROCESSING'];

const errorText = (err, fallback) => err?.response?.data?.message || err?.message || fallback;

const notifyOrderChanged = (id, status) => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('adminOrderStatusChanged', { detail: { id, status } }));
  }
};

const fmtDateTime = (value) => {
  if (!value) return '';
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const extractPincode = (order) => {
  let addr = order?.shippingAddress || order?.billingAddress || {};
  if (typeof addr === 'string') {
    try {
      addr = JSON.parse(addr);
    } catch {
      addr = {};
    }
  }
  const pin = String(addr?.pincode || addr?.postalCode || '').replace(/\D/g, '');
  return /^\d{6}$/.test(pin) ? pin : '';
};

const Row = ({ label, children }) => (
  <div className="flex flex-col sm:flex-row sm:items-baseline gap-0.5 sm:gap-3 py-1.5">
    <dt className="sm:w-32 shrink-0 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">{label}</dt>
    <dd className="text-sm text-neutral-900 break-words min-w-0">{children}</dd>
  </div>
);

const inputClass =
  'w-full h-10 px-3 rounded-lg border border-neutral-300 bg-white text-sm text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#1a175a]/30 focus:border-[#1a175a]';
const primaryBtn =
  'inline-flex min-h-[40px] items-center justify-center gap-2 px-4 rounded-lg bg-[#1a175a] hover:bg-[#141247] text-white text-xs font-bold transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer';
const ghostBtn =
  'inline-flex min-h-[40px] items-center justify-center gap-2 px-4 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-800 text-xs font-semibold transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer';

/**
 * Shipment block of the order details page: auto-fills product weights & dimensions,
 * fetches available Shiprocket couriers, books & assigns AWB, generates labels,
 * tracks live scans, or saves manual tracking.
 */
const OrderShipmentPanel = ({ order, onOrderChange }) => {
  const { admin } = useSelector((s) => s.auth);
  const canUpdate = checkPermission(admin, 'update_orders');

  const [connection, setConnection] = useState(null);
  const [shipment, setShipment] = useState(null);
  const [packageDefaults, setPackageDefaults] = useState(null);
  const [orderStatus, setOrderStatus] = useState(order?.status);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(''); // create | refresh | label | cancel | manual | couriers
  const [error, setError] = useState('');
  const [warnings, setWarnings] = useState([]);
  const [tracking, setTracking] = useState(null);
  const [showManual, setShowManual] = useState(false);
  const [editingSpecs, setEditingSpecs] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null); // 'create' | 'cancel' | null

  // Package & courier selection
  const [pkg, setPkg] = useState({ weight: '', length: '', breadth: '', height: '' });
  const [couriers, setCouriers] = useState([]);
  const [selectedCourierId, setSelectedCourierId] = useState('');
  const [manual, setManual] = useState({ courierName: '', trackingNumber: '', trackingUrl: '' });

  const orderId = order?.id;
  const deliveryPincode = extractPincode(order);
  const isCod = /cod|cash on delivery/i.test(String(order?.paymentMethod || ''));
  const customerCourier = shipment?.courierName || order?.courierName || '';
  const selectedCourierObj = couriers.find((c) => String(c.id) === String(selectedCourierId));

  const load = useCallback(async () => {
    if (!orderId) return;
    setLoading(true);
    try {
      const [statusRes, shipmentRes] = await Promise.all([
        api.get('/shipping/status').catch(() => null),
        api.get(`/shipping/orders/${orderId}`).catch(() => null),
      ]);
      setConnection(statusRes?.data || { configured: false, ready: false, message: 'Could not check the Shiprocket connection.' });
      if (shipmentRes?.data?.shipment) {
        setShipment(shipmentRes.data.shipment);
        setOrderStatus(shipmentRes.data.shipment.orderStatus);
      }
      if (shipmentRes?.data?.packageDefaults) {
        const d = shipmentRes.data.packageDefaults;
        setPackageDefaults(d);
        setPkg({
          weight: d.weight ? String(d.weight) : '',
          length: d.length ? String(d.length) : '',
          breadth: d.breadth ? String(d.breadth) : '',
          height: d.height ? String(d.height) : '',
        });
      }
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setOrderStatus(order?.status);
  }, [order?.status]);

  useEffect(() => {
    if (!confirmAction) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !busy) setConfirmAction(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmAction, busy]);

  const applyResult = (data) => {
    if (data?.shipment) {
      setShipment(data.shipment);
      setOrderStatus(data.shipment.orderStatus);
    }
    if (data?.order) {
      onOrderChange?.(data.order);
      notifyOrderChanged(data.order.id, data.order.status);
    }
  };

  const run = async (name, fn) => {
    if (busy) return;
    setBusy(name);
    setError('');
    setWarnings([]);
    try {
      await fn();
    } catch (err) {
      const data = err?.response?.data;
      if (data?.shipment) setShipment(data.shipment);
      setError(errorText(err, 'Something went wrong. Please try again.'));
    } finally {
      setBusy('');
    }
  };

  const handleCheckCouriers = () => {
    if (!deliveryPincode) {
      toast.error('Order has no valid 6-digit delivery pincode.');
      return;
    }
    run('couriers', async () => {
      const w = Number(pkg.weight) > 0 ? Number(pkg.weight) : (packageDefaults?.weight || 0.4);
      const res = await api.get('/shipping/serviceability', {
        params: { pincode: deliveryPincode, weight: w, cod: isCod ? 1 : 0 },
      });
      const list = Array.isArray(res.data?.couriers) ? res.data.couriers : [];
      setCouriers(list);
      if (list.length === 0) {
        toast.error('No Shiprocket couriers available for this pincode.');
      } else {
        setSelectedCourierId(String(list[0].id || ''));
        toast.success(`Found ${list.length} courier${list.length > 1 ? 's' : ''} for ${deliveryPincode}`);
      }
    });
  };

  const handleCreate = () => {
    setConfirmAction('create');
  };

  const executeCreate = () => {
    const orderOnly = !shipment?.shiprocketOrderId;
    setConfirmAction(null);
    run('create', async () => {
      const body = {};
      if (Number(pkg.weight) > 0) body.weight = Number(pkg.weight);
      if (Number(pkg.length) > 0) body.length = Number(pkg.length);
      if (Number(pkg.breadth) > 0) body.breadth = Number(pkg.breadth);
      if (Number(pkg.height) > 0) body.height = Number(pkg.height);
      if (selectedCourierId) body.courierId = Number(selectedCourierId) || selectedCourierId;
      if (orderOnly) body.orderOnly = true;
      const res = await api.post(`/shipping/orders/${orderId}/create`, body);
      applyResult(res.data);
      setWarnings(Array.isArray(res.data?.warnings) ? res.data.warnings : []);
      toast.success(
        res.data?.message ||
          (orderOnly ? 'Order created in Shiprocket' : 'Shipment created & AWB assigned')
      );
    });
  };

  const handleRefresh = () =>
    run('refresh', async () => {
      const res = await api.post(`/shipping/orders/${orderId}/refresh`);
      applyResult(res.data);
      setTracking(res.data?.tracking || null);
      toast.success(res.data?.message || 'Live tracking updated');
    });

  const handleLabel = (refresh = false) =>
    run('label', async () => {
      const res = await api.get(`/shipping/orders/${orderId}/label`, {
        params: refresh ? { refresh: 1 } : undefined,
      });
      const url = res.data?.labelUrl;
      if (!url) throw new Error('The label is not ready yet. Try again in a minute.');
      setShipment((prev) => (prev ? { ...prev, labelUrl: url } : prev));
      window.open(url, '_blank', 'noopener,noreferrer');
      toast.success('Shipping label ready');
    });

  const handleCancel = () => {
    setConfirmAction('cancel');
  };

  const executeCancel = () => {
    setConfirmAction(null);
    run('cancel', async () => {
      const res = await api.post(`/shipping/orders/${orderId}/cancel`);
      applyResult(res.data);
      setTracking(null);
      toast.success(res.data?.message || 'Shipment cancelled');
    });
  };

  const handleManualSave = (e) => {
    e.preventDefault();
    run('manual', async () => {
      const res = await api.put(`/shipping/orders/${orderId}/manual`, { ...manual, markShipped: true });
      applyResult(res.data);
      setShowManual(false);
      toast.success(res.data?.message || 'Tracking saved');
    });
  };

  const handleCopyAwb = async () => {
    if (!shipment?.awbCode) return;
    try {
      await navigator.clipboard.writeText(shipment.awbCode);
      toast.success('AWB copied');
    } catch {
      // Ignore clipboard errors
    }
  };

  if (!order) return null;

  const hasShipment = Boolean(shipment?.awbCode);
  const canCancelShipment = hasShipment &&
    !['OUT_FOR_DELIVERY', 'DELIVERED'].includes(orderStatus ?? order?.status);
  const viaShiprocket = shipment?.provider === 'shiprocket';
  const awbPending = Boolean(shipment?.shiprocketOrderId) && !shipment?.awbCode;
  const shippable = SHIPPABLE.includes(orderStatus);
  const closed = ['CANCELLED', 'REFUNDED', 'EXPIRED', 'PAYMENT_RECEIVED_STOCK_FAILED'].includes(orderStatus);
  const waitingForPayment = orderStatus === 'PENDING_PAYMENT';
  const connected = Boolean(connection?.ready);

  const steps = [
    { label: 'Order Created', done: Boolean(shipment?.shiprocketOrderId || hasShipment) },
    { label: 'Courier & AWB', done: hasShipment },
    { label: 'Label Generated', done: Boolean(shipment?.labelUrl) },
    { label: 'Live Tracking', done: Boolean(hasShipment && (shipment?.trackingUrl || tracking?.found)) },
  ];

  return (
    <section className="bg-white p-5 sm:p-6 rounded-xl border border-neutral-200 shadow-sm space-y-5" aria-label="Shipment" id="order-shipment-panel">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Truck size={18} className="text-[#1a175a]" />
          <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-700">
            Shiprocket Fulfillment &amp; Tracking
          </h4>
        </div>
        {!loading && (
          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full border ${
              connected ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-neutral-100 text-neutral-600 border-neutral-200'
            }`}
          >
            <PlugZap size={12} />
            {connected ? 'Shiprocket connected' : 'Shiprocket not connected'}
          </span>
        )}
      </div>

      {/* 4-Step Shiprocket Progress */}
      {!loading && !closed && !waitingForPayment && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          {steps.map((st, idx) => (
            <div
              key={st.label}
              className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                st.done
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-800'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-500'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                  st.done ? 'bg-emerald-600 text-white' : 'bg-neutral-200 text-neutral-600'
                }`}
              >
                {st.done ? <Check size={11} /> : idx + 1}
              </span>
              <span className="leading-tight">{st.label}</span>
            </div>
          ))}
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-neutral-500 py-2">
          <Loader2 size={14} className="animate-spin" /> Loading shipment details…
        </div>
      ) : (
        <div className="space-y-3">
          {error && (
            <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-800">
              {error}
            </div>
          )}
          {warnings.length > 0 && (
            <ul className="p-3 rounded-lg bg-orange-50 border border-orange-200 text-xs text-orange-900 space-y-1 list-disc list-inside">
              {warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}

          {/* Active Shipment View */}
          {hasShipment && (
            <>
              <dl className="divide-y divide-neutral-100 rounded-lg border border-neutral-100 px-3 bg-neutral-50/50">
                <Row label="Courier">{shipment.courierName || 'Not recorded'}</Row>
                <Row label={viaShiprocket ? 'AWB Code' : 'Tracking no.'}>
                  <span className="inline-flex items-center gap-2">
                    <span className="font-mono font-bold text-[#1a175a]">{shipment.awbCode}</span>
                    <button
                      type="button"
                      onClick={handleCopyAwb}
                      title="Copy AWB"
                      className="p-1 rounded hover:bg-neutral-200/70 text-neutral-500 hover:text-neutral-800 cursor-pointer"
                    >
                      <Copy size={13} />
                    </button>
                  </span>
                </Row>
                {shipment.shipmentStatus && (
                  <Row label="Courier status">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#EEF1FB] text-[#1a175a]">
                      {shipment.shipmentStatus}
                    </span>
                  </Row>
                )}
                {shipment.shippedAt && <Row label="Dispatched">{fmtDateTime(shipment.shippedAt)}</Row>}
                {shipment.estimatedDelivery && <Row label="Expected">{fmtDateTime(shipment.estimatedDelivery)}</Row>}
                {viaShiprocket && <Row label="Shiprocket ID">{shipment.shiprocketOrderId}</Row>}
              </dl>

              <div className="flex flex-wrap gap-2 pt-1">
                {shipment.trackingUrl && (
                  <a href={shipment.trackingUrl} target="_blank" rel="noopener noreferrer" className={primaryBtn}>
                    <ExternalLink size={14} /> Track Shipment
                  </a>
                )}
                {viaShiprocket && (
                  <button type="button" onClick={() => handleLabel(false)} disabled={Boolean(busy)} className={ghostBtn}>
                    {busy === 'label' ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                    {shipment.labelUrl ? 'Download Label' : 'Generate Label'}
                  </button>
                )}
                {viaShiprocket && shipment.labelUrl && (
                  <button type="button" onClick={() => handleLabel(true)} disabled={Boolean(busy)} className={ghostBtn} title="Regenerate shipping label">
                    <RefreshCw size={13} /> Regenerate Label
                  </button>
                )}
                {viaShiprocket && canUpdate && (
                  <button type="button" onClick={handleRefresh} disabled={Boolean(busy)} className={ghostBtn}>
                    {busy === 'refresh' ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Refresh Tracking
                  </button>
                )}
                {canUpdate && canCancelShipment && (
                  <button
                    type="button"
                    onClick={handleCancel}
                    disabled={Boolean(busy)}
                    className={`${ghostBtn} !text-red-700 !border-red-200 hover:!bg-red-50`}
                  >
                    {busy === 'cancel' ? <Loader2 size={14} className="animate-spin" /> : <XCircle size={14} />} Cancel Shipment
                  </button>
                )}
              </div>

              {tracking?.activities?.length > 0 && (
                <div className="mt-2 rounded-lg border border-neutral-200 bg-neutral-50/50 p-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 mb-2">
                    Live Tracking Scans
                  </p>
                  <ol className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                    {tracking.activities.map((act, i) => (
                      <li key={`${act.date}-${i}`} className="flex gap-2.5 text-xs">
                        <span className={`mt-1 w-2 h-2 rounded-full shrink-0 ${i === 0 ? 'bg-emerald-500' : 'bg-neutral-300'}`} />
                        <span className="min-w-0">
                          <span className="block font-semibold text-neutral-900">{act.activity || act.label}</span>
                          <span className="block text-neutral-500">{[act.location, act.date].filter(Boolean).join(' · ')}</span>
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              {tracking && !tracking.found && (
                <p className="text-xs text-neutral-500">The courier has not posted any scans for this AWB yet.</p>
              )}
            </>
          )}

          {/* No parcel yet */}
          {!hasShipment && (
            <>
              {closed ? (
                <p className="text-xs text-neutral-600">This order is closed, so no shipment can be created for it.</p>
              ) : waitingForPayment ? (
                <p className="text-xs text-neutral-600">
                  Waiting for the customer&apos;s online payment. A shipment can be created once the order is paid.
                </p>
              ) : !shippable ? (
                <p className="text-xs text-neutral-600">
                  This order is already marked as {String(orderStatus || '').toLowerCase().replace(/_/g, ' ')} without tracking details.
                  You can still add the courier and tracking number below.
                </p>
              ) : (
                <p className="text-xs text-neutral-600">
                  Product weights &amp; dimensions are pre-loaded below. Check available couriers or create the Shiprocket shipment directly.
                </p>
              )}

              {awbPending && (
                <p className="p-3 rounded-lg bg-orange-50 border border-orange-200 text-xs text-orange-900">
                  This order is already in Shiprocket (ID {shipment.shiprocketOrderId}) with no courier AWB assigned yet. Pick a courier below and click Ship &amp; Assign.
                </p>
              )}

              {!connected && !closed && (
                <p className="p-3 rounded-lg bg-neutral-50 border border-neutral-200 text-xs text-neutral-700">
                  {connection?.message || 'Shiprocket is not connected. Add SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD to Server/.env'}
                  <span className="block mt-1 text-neutral-500">
                    Until then, book the courier yourself and enter the tracking number below.
                  </span>
                </p>
              )}

              {canUpdate && !closed && !waitingForPayment && (
                <div className="space-y-3">
                  {connected && shippable && (
                    <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-3.5 space-y-3">
                      {/* Compact Read-Only Summary (Product weight + Customer chosen courier) */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="space-y-1 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-neutral-700">
                              <Truck size={13} className="text-[#1a175a]" />
                              Courier:
                            </span>
                            <span className="font-bold text-[#1a175a]">
                              {selectedCourierObj
                                ? `${selectedCourierObj.name} (₹${Math.round(Number(selectedCourierObj.rate) || 0)})`
                                : customerCourier || 'Auto-select lowest rate'}
                            </span>
                            {!selectedCourierObj && customerCourier && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-[#1a175a] border border-blue-200">
                                Customer selected
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-neutral-600">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-neutral-700">
                              <Scale size={13} className="text-[#1a175a]" />
                              Package:
                            </span>
                            <span>
                              {pkg.weight || packageDefaults?.weight || 0.4} kg · {pkg.length || packageDefaults?.length || 30} × {pkg.breadth || packageDefaults?.breadth || 25} × {pkg.height || packageDefaults?.height || 5} cm
                            </span>
                            <span className="text-[10px] text-neutral-500">
                              ({packageDefaults?.hasProductWeights ? 'From product data' : 'Default estimate'})
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setEditingSpecs((v) => !v)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-100 text-xs font-semibold text-neutral-700 transition-colors cursor-pointer"
                        >
                          <Pencil size={12} />
                          {editingSpecs ? 'Done' : 'Edit'}
                        </button>
                      </div>

                      {/* Optional Edit Panel for Weight, Dimensions & Courier Override */}
                      {editingSpecs && (
                        <div className="pt-3 border-t border-neutral-200/80 space-y-3">
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                            <label className="block">
                              <span className="block text-[10px] font-semibold uppercase tracking-wider text-neutral-500 mb-1">
                                Weight (kg)
                              </span>
                              <input
                                type="number"
                                inputMode="decimal"
                                min="0.1"
                                step="0.05"
                                value={pkg.weight}
                                onChange={(e) => setPkg((p) => ({ ...p, weight: e.target.value }))}
                                className={inputClass}
                                id="shipment-weight"
                              />
                            </label>
                            <label className="block">
                              <span className="block text-[10px] font-semibold uppercase tracking-wider text-neutral-500 mb-1">
                                Length (cm)
                              </span>
                              <input
                                type="number"
                                inputMode="decimal"
                                min="1"
                                step="0.5"
                                value={pkg.length}
                                onChange={(e) => setPkg((p) => ({ ...p, length: e.target.value }))}
                                className={inputClass}
                              />
                            </label>
                            <label className="block">
                              <span className="block text-[10px] font-semibold uppercase tracking-wider text-neutral-500 mb-1">
                                Breadth (cm)
                              </span>
                              <input
                                type="number"
                                inputMode="decimal"
                                min="1"
                                step="0.5"
                                value={pkg.breadth}
                                onChange={(e) => setPkg((p) => ({ ...p, breadth: e.target.value }))}
                                className={inputClass}
                              />
                            </label>
                            <label className="block">
                              <span className="block text-[10px] font-semibold uppercase tracking-wider text-neutral-500 mb-1">
                                Height (cm)
                              </span>
                              <input
                                type="number"
                                inputMode="decimal"
                                min="1"
                                step="0.5"
                                value={pkg.height}
                                onChange={(e) => setPkg((p) => ({ ...p, height: e.target.value }))}
                                className={inputClass}
                              />
                            </label>
                          </div>

                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                                {couriers.length > 0
                                  ? `Select Courier Partner (${couriers.length} available for ${deliveryPincode})`
                                  : 'Courier Partner'}
                              </span>
                              <button
                                type="button"
                                onClick={handleCheckCouriers}
                                disabled={Boolean(busy) || !deliveryPincode}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-100 text-xs font-semibold text-neutral-700 transition-colors disabled:opacity-60 cursor-pointer"
                                id="btn-check-couriers"
                              >
                                {busy === 'couriers' ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />}
                                {couriers.length > 0 ? 'Refresh Couriers' : 'Load Available Couriers'}
                              </button>
                            </div>

                            {couriers.length > 0 && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" id="shipment-courier-list">
                                {couriers.map((c, idx) => {
                                  const isSelected = String(selectedCourierId) === String(c.id);
                                  const rate = Math.round(Number(c.rate) || 0);
                                  return (
                                    <button
                                      key={c.id || `${c.name}-${idx}`}
                                      type="button"
                                      onClick={() => setSelectedCourierId(String(c.id))}
                                      className={`flex items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                                        isSelected
                                          ? 'bg-[#1a175a] text-white border-[#1a175a] shadow-sm'
                                          : 'bg-white text-neutral-800 border-neutral-200 hover:border-[#1a175a]/50 hover:bg-neutral-50'
                                      }`}
                                    >
                                      <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-1.5">
                                          <span className="text-xs font-bold truncate">{c.name}</span>
                                          {idx === 0 && (
                                            <span
                                              className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                                                isSelected
                                                  ? 'bg-emerald-400/20 text-emerald-200'
                                                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                              }`}
                                            >
                                              Lowest
                                            </span>
                                          )}
                                        </div>
                                        {c.estimatedDays && (
                                          <p className={`text-[11px] mt-0.5 ${isSelected ? 'text-blue-200' : 'text-neutral-500'}`}>
                                            Est. {c.estimatedDays} days{c.etd ? ` (${c.etd})` : ''}
                                          </p>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-2 shrink-0">
                                        <span className="text-xs font-extrabold">₹{rate}</span>
                                        {isSelected && <Check size={14} className="text-emerald-300" />}
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2 pt-1">
                        <button type="button" onClick={handleCreate} disabled={Boolean(busy)} className={primaryBtn} id="btn-create-shipment">
                          {busy === 'create' ? <Loader2 size={14} className="animate-spin" /> : <PackageCheck size={14} />}
                          {busy === 'create'
                            ? (!shipment?.shiprocketOrderId ? 'Creating Order…' : 'Shipping & Assigning…')
                            : !shipment?.shiprocketOrderId
                              ? 'Create Order'
                              : 'Ship & Assign'}
                        </button>
                      </div>
                    </div>
                  )}

                  <div>
                    <button
                      type="button"
                      onClick={() => setShowManual((v) => !v)}
                      aria-expanded={showManual}
                      className={ghostBtn}
                      id="btn-manual-tracking"
                    >
                      Enter tracking manually
                      <ChevronDown size={14} className={`transition-transform ${showManual ? 'rotate-180' : ''}`} />
                    </button>
                  </div>
                </div>
              )}

              {showManual && canUpdate && (
                <form onSubmit={handleManualSave} className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-neutral-100">
                  <label className="block">
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-500 mb-1">Courier name *</span>
                    <input
                      required
                      value={manual.courierName}
                      onChange={(e) => setManual((m) => ({ ...m, courierName: e.target.value }))}
                      placeholder="e.g. DTDC, Delhivery"
                      className={inputClass}
                      id="manual-courier"
                    />
                  </label>
                  <label className="block">
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-500 mb-1">Tracking number *</span>
                    <input
                      required
                      value={manual.trackingNumber}
                      onChange={(e) => setManual((m) => ({ ...m, trackingNumber: e.target.value }))}
                      placeholder="AWB / consignment number"
                      className={inputClass}
                      id="manual-tracking-number"
                    />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-500 mb-1">Tracking link (optional)</span>
                    <input
                      type="url"
                      value={manual.trackingUrl}
                      onChange={(e) => setManual((m) => ({ ...m, trackingUrl: e.target.value }))}
                      placeholder="https://…"
                      className={inputClass}
                      id="manual-tracking-url"
                    />
                  </label>
                  <div className="sm:col-span-2 flex flex-wrap gap-2">
                    <button type="submit" disabled={Boolean(busy)} className={primaryBtn} id="btn-save-manual-tracking">
                      {busy === 'manual' ? <Loader2 size={14} className="animate-spin" /> : <PackageCheck size={14} />}
                      Save and mark dispatched
                    </button>
                    <button type="button" onClick={() => setShowManual(false)} className={ghostBtn}>
                      Close
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      )}

      {/* Confirmation Modal for Create / Cancel Shipment */}
      {confirmAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="shipment-confirm-title"
          onClick={() => !busy && setConfirmAction(null)}
          className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-neutral-950/55"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-neutral-200 overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-100 bg-neutral-50/70">
              <div className="flex items-center gap-2.5">
                <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  confirmAction === 'cancel' ? 'bg-red-50 text-red-600' : 'bg-[#EEF1FB] text-[#1a175a]'
                }`}>
                  {confirmAction === 'cancel' ? <XCircle size={18} /> : <PackageCheck size={18} />}
                </span>
                <div>
                  <h3 id="shipment-confirm-title" className="text-sm font-bold text-neutral-900">
                    {confirmAction === 'cancel' ? 'Cancel Shiprocket Shipment?' : 'Confirm Shiprocket Shipment'}
                  </h3>
                  <p className="text-xs text-neutral-500">Order #{order.orderNumber}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                disabled={Boolean(busy)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 hover:bg-neutral-200/60 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {confirmAction === 'create' ? (
                <>
                  <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-neutral-500 font-medium">Courier</span>
                      <span className="font-bold text-[#1a175a]">
                        {selectedCourierObj
                          ? `${selectedCourierObj.name} (₹${Math.round(Number(selectedCourierObj.rate) || 0)})`
                          : customerCourier || 'Auto-select lowest rate'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-neutral-500 font-medium">Package Weight</span>
                      <span className="font-semibold text-neutral-800">
                        {pkg.weight || packageDefaults?.weight || 0.4} kg
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-neutral-500 font-medium">Dimensions</span>
                      <span className="font-semibold text-neutral-800">
                        {pkg.length || packageDefaults?.length || 30} × {pkg.breadth || packageDefaults?.breadth || 25} × {pkg.height || packageDefaults?.height || 5} cm
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-neutral-600 leading-relaxed">
                    Shiprocket will assign an AWB, request courier pickup, generate the shipping label, and mark this order as <strong>Dispatched</strong>.
                  </p>
                </>
              ) : (
                <p className="text-xs text-neutral-600 leading-relaxed">
                  The courier booking and AWB for order <strong>#{order.orderNumber}</strong> will be cancelled in Shiprocket, and the order will return to <strong>Packing</strong>. The customer&apos;s order itself will not be cancelled.
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  disabled={Boolean(busy)}
                  className={ghostBtn}
                >
                  Keep
                </button>
                <button
                  type="button"
                  onClick={confirmAction === 'cancel' ? executeCancel : executeCreate}
                  disabled={Boolean(busy)}
                  className={confirmAction === 'cancel'
                    ? 'inline-flex min-h-[40px] items-center justify-center gap-2 px-4 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer'
                    : primaryBtn}
                >
                  {confirmAction === 'cancel' ? 'Yes, Cancel Shipment' : 'Confirm & Create Label'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default OrderShipmentPanel;
