// Online payment (Razorpay) and shipment tracking helpers shared by checkout,
// the order-success page and the account orders list.
import { getAuthHeaders, initiatePaymentApi, verifyPaymentApi } from './api';

// Same API base rule as services/api.js
const RAW_ENV_BASE = import.meta.env.VITE_API_BASE_URL || '';
const API_BASE_URL = (
  !RAW_ENV_BASE || RAW_ENV_BASE.includes('anr-garments-api.onrender.com')
    ? 'https://anr-garments-api-n0gf.onrender.com/api'
    : RAW_ENV_BASE
).replace(/\/$/, '');

const request = async (path, options = {}) => {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    cache: 'no-store',
    ...options,
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders(), ...(options.headers || {}) },
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok || (data && data.success === false)) {
    const err = new Error(data?.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data?.code;
    err.data = data;
    throw err;
  }
  return data;
};

/** Asks the server whether an order is paid. Also settles a payment the browser never reported. */
export const checkPaymentStatusApi = (orderId) =>
  request('/payments/status', { method: 'POST', body: JSON.stringify({ orderId }) });

/** Courier, tracking number and (when available) live courier scans for one of the customer's orders. */
export const fetchOrderTrackingApi = (orderId) =>
  request(`/shipping/my/${encodeURIComponent(orderId)}/track`);

/* -------------------------------------------------------------------------- */
/* Razorpay Checkout                                                           */
/* -------------------------------------------------------------------------- */
const RAZORPAY_SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js';
let scriptPromise = null;

export const loadRazorpayScript = () => {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = RAZORPAY_SCRIPT;
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => {
      script.remove();
      resolve(false);
    };
    document.body.appendChild(script);
  }).then((ok) => {
    // A failed load must be retryable on the next click
    if (!ok) scriptPromise = null;
    return ok;
  });

  return scriptPromise;
};

/**
 * Outcome of one attempt to pay for an order.
 *   paid       the order is paid (now, or it already was)
 *   dismissed  the customer closed the Razorpay window; the order is still waiting
 *   failed     the bank / UPI app declined; the same order can be paid again
 *   unavailable Razorpay could not be opened (script blocked, gateway down, order not payable)
 *   refunding  money was taken but the order could not be confirmed (sold out / cancelled)
 */
export const PAYMENT_OUTCOME = {
  PAID: 'paid',
  DISMISSED: 'dismissed',
  FAILED: 'failed',
  UNAVAILABLE: 'unavailable',
  REFUNDING: 'refunding',
};

const outcome = (status, message, extra = {}) => ({ status, message, ...extra });

// One payment window at a time, however often the button is pressed
let paymentInFlight = null;

/**
 * Opens Razorpay Checkout for an existing order and resolves with what happened.
 * It never rejects, and calling it again for the same unpaid order re-opens the
 * SAME order: no duplicate orders, no double charge.
 *
 * @param {object} params
 * @param {number|string} params.orderId
 * @param {{name?: string, email?: string, contact?: string}} [params.prefill]
 */
export const payForOrder = ({ orderId, prefill = {} }) => {
  if (paymentInFlight) return paymentInFlight;
  paymentInFlight = runPayment({ orderId, prefill }).finally(() => {
    paymentInFlight = null;
  });
  return paymentInFlight;
};

const runPayment = async ({ orderId, prefill }) => {
  // 1. Ask the server for the Razorpay order (amount and key always come from the server)
  let init;
  try {
    init = await initiatePaymentApi(orderId);
  } catch (err) {
    if (err?.code === 'ORDER_EXPIRED') {
      return outcome(PAYMENT_OUTCOME.UNAVAILABLE, err.message, { expired: true });
    }
    return outcome(
      PAYMENT_OUTCOME.UNAVAILABLE,
      err?.message || 'Online payment is unavailable right now. Please try again in a moment.'
    );
  }

  if (init?.alreadyPaid) {
    return outcome(PAYMENT_OUTCOME.PAID, init.message || 'This order is already paid.', { order: init.order });
  }
  if (!init?.key || !init?.order_id) {
    return outcome(PAYMENT_OUTCOME.UNAVAILABLE, 'Online payment is unavailable right now. Please try again in a moment.');
  }

  // 2. Razorpay's own script
  const scriptLoaded = await loadRazorpayScript();
  if (!scriptLoaded || !window.Razorpay) {
    return outcome(
      PAYMENT_OUTCOME.UNAVAILABLE,
      'The payment window could not be loaded. Check your internet connection or ad blocker, then try again. Your order is saved.'
    );
  }

  // 3. The payment window
  return new Promise((resolve) => {
    let settled = false;
    let lastFailure = '';
    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const options = {
      key: init.key,
      amount: init.amount,
      currency: init.currency || 'INR',
      name: init.name || 'ANR Hospital Garments',
      description: init.description || `Order ${init.orderNumber || orderId}`,
      order_id: init.order_id,
      prefill: {
        name: prefill.name || init.prefill?.name || '',
        email: prefill.email || init.prefill?.email || '',
        contact: prefill.contact || init.prefill?.contact || '',
      },
      notes: { orderId: String(orderId) },
      theme: { color: '#1A175A' },
      retry: { enabled: true },
      handler: async (response) => {
        try {
          const verified = await verifyPaymentApi({
            orderId,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpayOrderId: response.razorpay_order_id,
            razorpaySignature: response.razorpay_signature,
          });
          finish(outcome(PAYMENT_OUTCOME.PAID, 'Payment received. Thank you!', { order: verified?.order }));
        } catch (verifyErr) {
          if (verifyErr?.code === 'STOCK_FAILED' || verifyErr?.code === 'ORDER_CANCELLED') {
            finish(outcome(PAYMENT_OUTCOME.REFUNDING, verifyErr.message, { order: verifyErr.data?.order }));
            return;
          }
          // The money may well have been taken: ask the server before telling the customer to pay again
          try {
            const status = await checkPaymentStatusApi(orderId);
            if (status?.paid) {
              finish(outcome(PAYMENT_OUTCOME.PAID, 'Payment received. Thank you!', { order: status.order }));
              return;
            }
          } catch {
            // fall through to the message below
          }
          finish(
            outcome(
              PAYMENT_OUTCOME.FAILED,
              'We could not confirm your payment yet. If money left your account, do not pay again: check My Orders in a few minutes or contact us.',
              { unconfirmed: true }
            )
          );
        }
      },
      modal: {
        escape: true,
        confirm_close: true,
        ondismiss: async () => {
          // Closing the window after paying by UPI / net banking still counts: ask the server
          try {
            const status = await checkPaymentStatusApi(orderId);
            if (status?.paid) {
              finish(outcome(PAYMENT_OUTCOME.PAID, 'Payment received. Thank you!', { order: status.order }));
              return;
            }
          } catch {
            // treat as not paid
          }
          finish(
            lastFailure
              ? outcome(PAYMENT_OUTCOME.FAILED, `${lastFailure} Your order is saved, so you can try again.`)
              : outcome(PAYMENT_OUTCOME.DISMISSED, 'Payment was not completed. Your order is saved, so you can finish paying whenever you are ready.')
          );
        },
      },
    };

    try {
      const rzp = new window.Razorpay(options);
      // Razorpay keeps its window open after a failed attempt so the customer can retry there;
      // remember the reason in case they close it instead.
      rzp.on('payment.failed', (failure) => {
        lastFailure = failure?.error?.description || 'The payment did not go through.';
      });
      rzp.open();
    } catch {
      finish(outcome(PAYMENT_OUTCOME.UNAVAILABLE, 'The payment window could not be opened. Please try again.'));
    }
  });
};

/* -------------------------------------------------------------------------- */
/* Small display helpers                                                       */
/* -------------------------------------------------------------------------- */
export const isCodPayment = (order) => /cod|cash/i.test(String(order?.paymentMethod || ''));

/** True for an online order that is still waiting for its payment. */
export const needsOnlinePayment = (order) =>
  Boolean(order) &&
  String(order.status || '').toUpperCase() === 'PENDING_PAYMENT' &&
  String(order.paymentStatus || '').toUpperCase() !== 'PAID' &&
  !isCodPayment(order);

export const paymentLabel = (order) => {
  if (!order) return '';
  const paid = String(order.paymentStatus || '').toUpperCase();
  if (paid === 'REFUNDED') return 'Refunded';
  if (isCodPayment(order)) return paid === 'PAID' ? 'Paid on delivery' : 'Pay on delivery';
  if (paid === 'PAID') return 'Paid online';
  return 'Payment pending';
};

/** Tracking number shown to the customer (Shiprocket AWB or one typed in by the store). */
export const trackingNumberOf = (order) => order?.awbCode || order?.trackingNumber || '';
