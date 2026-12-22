import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Layout from '../components/Layout';
import Breadcrumbs from '../components/Breadcrumbs';
import abstractBg from '../assets/abstract-bg.jpg';
import { useCart } from '../context/CartContext';
import {
  payForOrder,
  PAYMENT_OUTCOME,
  fetchOrderTrackingApi,
} from '../services/paymentShippingApi';
import { fetchCustomerOrders, requestOrderCancellation } from '../services/api';
import { fetchProfileApi, toStoredUser } from '../services/authApi';
import ProfileTab from '../components/account/ProfileTab';
import AddressesTab from '../components/account/AddressesTab';
import OrdersTab from '../components/account/OrdersTab';
import {
  User,
  Package,
  LogOut,
  MapPin,
  X,
  Mail,
  Phone,
} from 'lucide-react';

const AccountPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { currentUser, loginUser, logoutUser } = useCart();

  const user = useMemo(() => {
    if (currentUser) return currentUser;
    try {
      return JSON.parse(localStorage.getItem('anr_user') || 'null');
    } catch {
      return null;
    }
  }, [currentUser]);

  const requestedTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState(() =>
    ['profile', 'addresses', 'orders'].includes(requestedTab) ? requestedTab : 'profile'
  ); // 'profile' | 'addresses' | 'orders'

  useEffect(() => {
    if (['profile', 'addresses', 'orders'].includes(requestedTab)) {
      setActiveTab(requestedTab);
    } else if (!requestedTab) {
      setActiveTab('profile');
    }
  }, [requestedTab]);
  const [orders, setOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [ordersError, setOrdersError] = useState('');

  // Cancellation modal state
  const [cancelModalOrder, setCancelModalOrder] = useState(null);
  const [cancelReason, setCancelReason] = useState('Ordered wrong size or colour');
  const [cancelSubmitting, setCancelSubmitting] = useState(false);
  const [cancelFeedback, setCancelFeedback] = useState({ success: '', error: '' });

  // Orders tab: finishing an unpaid online order, and live courier updates
  const [payingOrderId, setPayingOrderId] = useState(null);
  const [payNotices, setPayNotices] = useState({}); // { [orderId]: { tone, text } }
  const [trackingOpen, setTrackingOpen] = useState({}); // { [orderId]: true }
  const [trackingData, setTrackingData] = useState({}); // { [orderId]: { loading, error, activities, shipment } }

  const handleCompletePayment = async (ord) => {
    if (payingOrderId) return;
    setPayingOrderId(ord.id);
    setPayNotices((prev) => ({ ...prev, [ord.id]: null }));
    try {
      const result = await payForOrder({
        orderId: ord.id,
        prefill: {
          name: ord.shippingAddress?.name || user?.name,
          email: ord.shippingAddress?.email || user?.email,
          contact: ord.shippingAddress?.phone || user?.phone,
        },
      });
      if (result.status === PAYMENT_OUTCOME.PAID) {
        setOrders((prev) => prev.map((o) => (o.id === ord.id ? { ...o, status: 'PAID', paymentStatus: 'PAID' } : o)));
        setPayNotices((prev) => ({ ...prev, [ord.id]: { tone: 'success', text: 'Payment received. Your order is confirmed.' } }));
      } else if (result.expired) {
        setOrders((prev) => prev.map((o) => (o.id === ord.id ? { ...o, status: 'EXPIRED' } : o)));
        setPayNotices((prev) => ({ ...prev, [ord.id]: { tone: 'error', text: result.message } }));
      } else {
        setPayNotices((prev) => ({
          ...prev,
          [ord.id]: { tone: result.status === PAYMENT_OUTCOME.DISMISSED ? 'info' : 'error', text: result.message },
        }));
      }
    } finally {
      setPayingOrderId(null);
    }
  };

  const toggleTracking = async (ord) => {
    const willOpen = !trackingOpen[ord.id];
    setTrackingOpen((prev) => ({ ...prev, [ord.id]: willOpen }));
    if (!willOpen || trackingData[ord.id]?.activities) return;
    setTrackingData((prev) => ({ ...prev, [ord.id]: { loading: true } }));
    try {
      const res = await fetchOrderTrackingApi(ord.id);
      setTrackingData((prev) => ({
        ...prev,
        [ord.id]: { loading: false, activities: Array.isArray(res?.activities) ? res.activities : [], shipment: res?.shipment || null },
      }));
    } catch (err) {
      setTrackingData((prev) => ({
        ...prev,
        [ord.id]: { loading: false, error: err?.message || 'Courier updates are not available right now.' },
      }));
    }
  };

  const loadOrders = useCallback(async () => {
    setLoadingOrders(true);
    setOrdersError('');
    try {
      const res = await fetchCustomerOrders();
      setOrders(Array.isArray(res) ? res : []);
    } catch (err) {
      setOrdersError(err?.message || 'Unable to load your orders right now.');
      setOrders([]);
    } finally {
      setLoadingOrders(false);
    }
  }, []);

  useEffect(() => {
    if (!user) {
      navigate('/login?redirect=/account');
      return;
    }
    loadOrders();
  }, [user, navigate, loadOrders]);

  // Refresh the stored profile from the server, so the name, phone and hospital shown
  // here (and prefilled at checkout) are the saved ones. An expired session signs out.
  const [profileLoading, setProfileLoading] = useState(true);
  const hasUser = Boolean(user);
  useEffect(() => {
    if (!hasUser) return undefined;
    let alive = true;
    fetchProfileApi()
      .then((customer) => {
        if (alive && customer) loginUser(toStoredUser(customer));
      })
      .catch((err) => {
        if (alive && err?.status === 401) {
          logoutUser();
          navigate('/login?redirect=/account');
        }
      })
      .finally(() => {
        if (alive) setProfileLoading(false);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasUser]);

  const handleLogout = () => {
    logoutUser();
    navigate('/login');
  };

  const isEligibleForCancellation = (order) => {
    const s = (order.status || '').toUpperCase();
    // Before dispatch only (same list the server accepts)
    return ['PENDING', 'PENDING_PAYMENT', 'PAID', 'CONFIRMED', 'PROCESSING'].includes(s);
  };

  const handleConfirmCancel = async () => {
    if (!cancelModalOrder) return;
    setCancelSubmitting(true);
    setCancelFeedback({ success: '', error: '' });

    try {
      const res = await requestOrderCancellation(cancelModalOrder.id, cancelReason);
      const orderRef = cancelModalOrder.orderNumber || cancelModalOrder.id;
      setCancelFeedback({
        success: res?.message || `Order #${orderRef} cancelled prior to dispatch.`,
        error: ''
      });
      setOrders(prev => prev.map(o => o.id === cancelModalOrder.id ? { ...o, status: 'CANCELLED' } : o));
      setTimeout(() => {
        setCancelModalOrder(null);
        setCancelFeedback({ success: '', error: '' });
      }, 2200);
    } catch (err) {
      setCancelFeedback({
        success: '',
        error: err?.message || 'Unable to cancel this order right now. Please contact support or try again.'
      });
    } finally {
      setCancelSubmitting(false);
    }
  };

  if (!user) return null;

  return (
    <Layout>
      <Breadcrumbs items={[{ label: 'My Account' }]} />

      <section
        className="flex-1 py-5 sm:py-6 bg-[#FAF9F6] font-sans"
        style={{
          backgroundImage: `linear-gradient(rgba(250, 249, 246, 0.25), rgba(250, 249, 246, 0.25)), url(${abstractBg})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundAttachment: 'fixed',
        }}
      >
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col lg:flex-row gap-5 items-start">

            {/* Left Sidebar: Profile Summary + Vertical Account Navigation */}
            <aside className="w-full lg:w-72 xl:w-80 shrink-0 space-y-4 lg:sticky lg:top-24">
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                <div className="relative bg-gradient-to-br from-[#0F0D3D] via-[#1A175A] to-[#2563EB] px-5 py-6 text-white overflow-hidden">
                  {/* Mild abstract background pattern & soft glows */}
                  <div className="pointer-events-none absolute inset-0" aria-hidden="true">
                    <span className="absolute -top-10 -right-10 w-32 h-32 rounded-full bg-[#28B8B5]/25 blur-2xl" />
                    <span className="absolute -bottom-12 -left-8 w-28 h-28 rounded-full bg-sky-400/20 blur-2xl" />
                    <svg className="absolute inset-0 h-full w-full opacity-25" viewBox="0 0 320 130" preserveAspectRatio="none">
                      <defs>
                        <pattern id="account-dots" width="18" height="18" patternUnits="userSpaceOnUse">
                          <circle cx="2" cy="2" r="1" fill="#FFFFFF" fillOpacity="0.35" />
                        </pattern>
                      </defs>
                      <rect width="100%" height="100%" fill="url(#account-dots)" />
                      <path d="M0 98 Q 95 62 185 92 T 320 74 L 320 130 L 0 130 Z" fill="#FFFFFF" fillOpacity="0.1" />
                      <circle cx="275" cy="26" r="34" fill="none" stroke="#5EEAD4" strokeOpacity="0.35" strokeWidth="1.25" />
                      <circle cx="275" cy="26" r="52" fill="none" stroke="#FFFFFF" strokeOpacity="0.16" strokeWidth="1" />
                    </svg>
                  </div>

                  <div className="relative flex items-center gap-4">
                    <div className="w-14 h-14 shrink-0 rounded-2xl bg-white/15 backdrop-blur-xs ring-2 ring-white/30 text-white font-black text-xl flex items-center justify-center shadow-inner">
                      {user.name?.[0]?.toUpperCase() || 'A'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-blue-200 leading-none">Welcome back,</p>
                      <h1 className="text-lg font-extrabold text-white truncate mt-1.5 tracking-tight">
                        {user.name || 'My Account'}
                      </h1>
                    </div>
                  </div>
                </div>

                {(user.email || user.contact || user.phone) && (
                  <div className="px-5 py-4 space-y-2.5 bg-white text-[13px] text-slate-600">
                    {(user.email || user.contact) && (
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-7 h-7 rounded-lg bg-[#EEF1FB] text-[#1A175A] flex items-center justify-center shrink-0">
                          <Mail className="w-3.5 h-3.5" />
                        </span>
                        <span className="truncate font-medium text-slate-700">
                          {user.email || user.contact}
                        </span>
                      </div>
                    )}
                    {user.phone && (
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-7 h-7 rounded-lg bg-[#EEF1FB] text-[#1A175A] flex items-center justify-center shrink-0">
                          <Phone className="w-3.5 h-3.5" />
                        </span>
                        <span className="truncate font-medium text-slate-700">
                          {user.phone}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <nav
                aria-label="Account navigation"
                className="bg-white rounded-2xl border border-slate-200/90 p-2.5 shadow-xs flex lg:flex-col gap-1.5 overflow-x-auto scrollbar-none"
              >
                {[
                  { id: 'profile', label: 'Profile & Tax Info', icon: User },
                  { id: 'addresses', label: 'Saved Addresses', icon: MapPin },
                  { id: 'orders', label: 'My Orders', icon: Package, badge: orders.length },
                ].map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className={`shrink-0 lg:w-full flex items-center justify-between gap-2.5 px-3.5 py-3 rounded-xl text-[13px] font-bold transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#1A175A] text-white shadow-xs'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-[#1A175A]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                        <span>{item.label}</span>
                      </span>
                      {typeof item.badge === 'number' && (
                        <span
                          className={`min-w-[22px] h-[22px] px-1.5 rounded-full text-[11px] font-bold inline-flex items-center justify-center ${
                            isActive ? 'bg-white/20 text-white' : 'bg-[#EEF1FB] text-[#1A175A]'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}

                <div className="hidden lg:block my-1 border-t border-slate-100" />

                <button
                  type="button"
                  onClick={handleLogout}
                  className="shrink-0 lg:w-full flex items-center gap-2.5 px-3.5 py-3 rounded-xl text-[13px] font-bold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </nav>
            </aside>

            {/* Right Main Content Panel */}
            <div className="flex-1 w-full min-w-0 space-y-4">

          {/* TAB 1: ORDERS & TRACKING */}
          {activeTab === 'orders' && (
            <OrdersTab
              user={user}
              orders={orders}
              loadingOrders={loadingOrders}
              ordersError={ordersError}
              loadOrders={loadOrders}
              isEligibleForCancellation={isEligibleForCancellation}
              setCancelModalOrder={setCancelModalOrder}
              handleCompletePayment={handleCompletePayment}
              payingOrderId={payingOrderId}
              payNotices={payNotices}
              trackingOpen={trackingOpen}
              trackingData={trackingData}
              toggleOrderTracking={toggleTracking}
            />
          )}

          {/* TAB 2: ADDRESSES */}
          {activeTab === 'addresses' && <AddressesTab user={user} />}

          {/* TAB 3: PROFILE */}
          {activeTab === 'profile' && (
            <ProfileTab
              user={user}
              loading={profileLoading}
              onSaved={(customer) => loginUser(toStoredUser(customer))}
            />
          )}

          </div>
          </div>
        </div>
      </section>

      {/* Pre-Shipment Order Cancellation Modal (Proposal Page 10) */}
      {cancelModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs font-sans">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Request Pre-Shipment Cancellation
                </h3>
                <p className="text-xs text-slate-500">Order #{cancelModalOrder.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setCancelModalOrder(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {cancelFeedback.success && (
              <div className="p-4 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-semibold">
                {cancelFeedback.success}
              </div>
            )}

            {cancelFeedback.error && (
              <div className="p-4 rounded-xl bg-rose-50 text-rose-700 text-xs font-semibold">
                {cancelFeedback.error}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Reason for Cancellation
                </label>
                <select
                  value={cancelReason}
                  onChange={e => setCancelReason(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl"
                >
                  <option value="Ordered wrong size or colour">Ordered wrong size or colour</option>
                  <option value="Typo in custom doctor embroidery name">Typo in custom doctor embroidery name</option>
                  <option value="Delayed clinical procurement schedule">Delayed clinical procurement schedule</option>
                  <option value="Duplicate order placed">Duplicate order placed</option>
                  <option value="Other healthcare requirement change">Other healthcare requirement change</option>
                </select>
              </div>

              {/* Refund breakdown */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                <div className="flex justify-between text-slate-600">
                  <span>Order Total:</span>
                  <span className="font-bold text-slate-900">₹{cancelModalOrder.totalAmount?.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Cancellation Deduction:</span>
                  <span className="font-bold text-emerald-600">₹0 (Full Refund Prior to Dispatch)</span>
                </div>
                <div className="flex justify-between text-base font-black text-[#1A175A] pt-1.5 border-t border-slate-200">
                  <span>Eligible Refund Amount:</span>
                  <span>₹{cancelModalOrder.totalAmount?.toLocaleString()}</span>
                </div>
              </div>

              {/* Hospital Hygiene Policy Notice */}
              <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-[11px] text-[#1A175A] leading-relaxed">
                ⚠️ <strong>Hospital Hygiene Notice:</strong> In accordance with biomedical apparel regulations, orders cannot be returned or cancelled once dispatched from our Bangalore facility. Cancellations are only honored while the order is in production before courier handover.
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setCancelModalOrder(null)}
                className="flex-1 py-3 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
              >
                Keep Order
              </button>

              <button
                type="button"
                disabled={cancelSubmitting}
                onClick={handleConfirmCancel}
                className="flex-1 py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-md disabled:opacity-60"
              >
                {cancelSubmitting ? 'Cancelling…' : 'Confirm Cancellation'}
              </button>
            </div>

          </div>
        </div>
      )}

    </Layout>
  );
};

export default AccountPage;