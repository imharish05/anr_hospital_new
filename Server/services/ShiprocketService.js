'use strict';

/**
 * Shiprocket v1 "external" API client.
 * Paths and payloads follow the official collection at https://apidocs.shiprocket.in
 *
 * Everything is driven by environment variables (see Server/.env.example). When
 * SHIPROCKET_EMAIL / SHIPROCKET_PASSWORD are missing the service reports itself as
 * "not configured" and the admin panel falls back to manual tracking entry.
 */

const axios = require('axios');

const DEFAULT_BASE_URL = 'https://apiv2.shiprocket.in/v1/external';
// Shiprocket tokens are valid for 10 days; refresh a day early
const TOKEN_LIFETIME_MS = 9 * 24 * 60 * 60 * 1000;

class ShiprocketError extends Error {
  constructor(message, { status = 502, code = 'SHIPROCKET_ERROR', details = null } = {}) {
    super(message);
    this.name = 'ShiprocketError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const clean = (value) => String(value ?? '').trim();
const digits = (value) => clean(value).replace(/\D/g, '');
const positive = (value, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

const parseJson = (value) => {
  let out = value;
  while (typeof out === 'string') {
    try {
      const parsed = JSON.parse(out);
      if (parsed === out) break;
      out = parsed;
    } catch (e) {
      break;
    }
  }
  return out && typeof out === 'object' ? out : {};
};

// "yyyy-mm-dd hh:mm" in India time, the format the create-order API documents
const formatOrderDate = (date) => {
  const d = new Date(date || Date.now());
  const ist = new Date(d.getTime() + 5.5 * 60 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${ist.getUTCFullYear()}-${pad(ist.getUTCMonth() + 1)}-${pad(ist.getUTCDate())} ${pad(ist.getUTCHours())}:${pad(ist.getUTCMinutes())}`;
};

const splitName = (fullName) => {
  const parts = clean(fullName).split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { first: 'Customer', last: '' };
  return { first: parts[0], last: parts.slice(1).join(' ') };
};

// Shiprocket wants a 10-digit Indian mobile number
const tenDigitPhone = (value) => {
  const d = digits(value);
  return d.length > 10 ? d.slice(-10) : d;
};

class ShiprocketService {
  constructor() {
    this.http = axios.create({ timeout: 20000 });
    this.token = null;
    this.tokenExpiresAt = 0;
    this.loginPromise = null;
  }

  /* ----------------------------- configuration ----------------------------- */
  getConfig() {
    return {
      baseUrl: clean(process.env.SHIPROCKET_API_BASE) || DEFAULT_BASE_URL,
      email: clean(process.env.SHIPROCKET_EMAIL),
      password: clean(process.env.SHIPROCKET_PASSWORD),
      pickupLocation: clean(process.env.SHIPROCKET_PICKUP_LOCATION),
      pickupPincode: digits(process.env.SHIPROCKET_PICKUP_PINCODE),
      channelId: clean(process.env.SHIPROCKET_CHANNEL_ID),
      // Per garment; multiplied by the number of units in the order
      weightKg: positive(process.env.SHIPROCKET_DEFAULT_WEIGHT_KG, 0.4),
      length: positive(process.env.SHIPROCKET_DEFAULT_LENGTH, 30),
      breadth: positive(process.env.SHIPROCKET_DEFAULT_BREADTH, 25),
      height: positive(process.env.SHIPROCKET_DEFAULT_HEIGHT, 5),
      trackingUrlTemplate: clean(process.env.SHIPROCKET_TRACKING_URL_TEMPLATE) || 'https://shiprocket.co/tracking/{awb}',
      webhookToken: clean(process.env.SHIPROCKET_WEBHOOK_TOKEN),
    };
  }

  /** Names of the settings that still have to be filled in before shipments can be created. */
  missingSettings() {
    const cfg = this.getConfig();
    const missing = [];
    if (!cfg.email) missing.push('SHIPROCKET_EMAIL');
    if (!cfg.password) missing.push('SHIPROCKET_PASSWORD');
    if (!cfg.pickupLocation) missing.push('SHIPROCKET_PICKUP_LOCATION');
    return missing;
  }

  isConfigured() {
    const cfg = this.getConfig();
    return Boolean(cfg.email && cfg.password);
  }

  trackingUrlFor(awb) {
    const code = clean(awb);
    if (!code) return '';
    return this.getConfig().trackingUrlTemplate.replace('{awb}', encodeURIComponent(code));
  }

  /* --------------------------------- auth --------------------------------- */
  async login(force = false) {
    if (!force && this.token && Date.now() < this.tokenExpiresAt) return this.token;
    if (this.loginPromise) return this.loginPromise;

    const cfg = this.getConfig();
    if (!cfg.email || !cfg.password) {
      throw new ShiprocketError('Shiprocket is not connected. Add SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD to Server/.env', {
        status: 503,
        code: 'SHIPROCKET_NOT_CONFIGURED',
      });
    }

    this.loginPromise = (async () => {
      try {
        const res = await this.http.request({
          method: 'POST',
          url: `${cfg.baseUrl}/auth/login`,
          data: { email: cfg.email, password: cfg.password },
          headers: { 'Content-Type': 'application/json' },
        });
        const token = res?.data?.token;
        if (!token) {
          throw new ShiprocketError('Shiprocket did not return a login token. Check the API user email and password.', {
            status: 503,
            code: 'SHIPROCKET_AUTH_FAILED',
          });
        }
        this.token = token;
        this.tokenExpiresAt = Date.now() + TOKEN_LIFETIME_MS;
        return token;
      } catch (err) {
        if (err instanceof ShiprocketError) throw err;
        this.token = null;
        this.tokenExpiresAt = 0;
        const status = err?.response?.status;
        const apiMessage = err?.response?.data?.message;
        console.error('[Shiprocket] login failed:', {
          status: status || null,
          code: err?.code || null,
          message: apiMessage || err?.message || 'Unknown error',
        });
        throw new ShiprocketError(
          status === 401 || status === 403 || status === 400
            ? `Shiprocket rejected the login${apiMessage ? `: ${apiMessage}` : ''}. Check SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD (use the API user, not the panel login).`
            : status === 429
              ? 'Shiprocket rate limit reached. Please wait a minute and try again.'
              : 'Could not reach Shiprocket to sign in. Please try again in a moment.',
          { status: 503, code: status ? 'SHIPROCKET_AUTH_FAILED' : 'SHIPROCKET_UNREACHABLE' }
        );
      } finally {
        this.loginPromise = null;
      }
    })();

    return this.loginPromise;
  }

  /** One authenticated call. A 401 means the token expired: sign in again and retry once. */
  async request(method, path, { data, params } = {}, isRetry = false) {
    const cfg = this.getConfig();
    const token = await this.login();
    try {
      const res = await this.http.request({
        method,
        url: /^https?:\/\//.test(path) ? path : `${cfg.baseUrl}${path}`,
        data,
        params,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      });
      return res?.data;
    } catch (err) {
      const status = err?.response?.status;
      if (status === 401 && !isRetry) {
        this.token = null;
        this.tokenExpiresAt = 0;
        return this.request(method, path, { data, params }, true);
      }
      if (err instanceof ShiprocketError) throw err;
      const body = err?.response?.data;
      const fieldErrors = body?.errors && typeof body.errors === 'object'
        ? Object.values(body.errors).flat().filter(Boolean).join(' ')
        : '';
      const apiMessage = [body?.message, fieldErrors].filter(Boolean).join(' ').trim();
      throw new ShiprocketError(
        apiMessage ? `Shiprocket: ${apiMessage}` : (status ? `Shiprocket returned an error (${status}).` : 'Could not reach Shiprocket. Please try again in a moment.'),
        { status: status && status < 500 ? 400 : 502, code: status ? 'SHIPROCKET_API_ERROR' : 'SHIPROCKET_UNREACHABLE', details: body || null }
      );
    }
  }

  /* --------------------------------- orders -------------------------------- */
  /**
   * Maps one of our orders (with `items`, optionally `customer`) to the body of
   * POST /orders/create/adhoc.
   */
  buildOrderPayload(order, overrides = {}) {
    const cfg = this.getConfig();
    const shipping = parseJson(order.shippingAddress);
    const billingRaw = parseJson(order.billingAddress);
    const billing = Object.keys(billingRaw).length ? billingRaw : shipping;

    const addressOf = (addr) => ({
      name: splitName(addr.name || addr.fullName || order.customer?.name),
      line1: clean(addr.addressLine1 || addr.addressLine || addr.address || addr.line1),
      line2: clean(addr.addressLine2 || addr.hospitalName || addr.landmark || ''),
      city: clean(addr.city).slice(0, 30),
      state: clean(addr.state),
      pincode: digits(addr.pincode || addr.postalCode || addr.zip),
      country: clean(addr.country) || 'India',
      email: clean(addr.email || order.customer?.email),
      phone: tenDigitPhone(addr.phone || order.customer?.phone),
    });

    const ship = addressOf(shipping);
    const bill = addressOf(billing);
    // The billing block is mandatory for Shiprocket; fall back to the delivery details field by field
    for (const key of ['line1', 'city', 'state', 'pincode', 'phone', 'email']) {
      if (!bill[key]) bill[key] = ship[key];
    }

    const problems = [];
    if (!ship.line1) problems.push('delivery address');
    if (!ship.city) problems.push('city');
    if (!ship.state) problems.push('state');
    if (!/^\d{6}$/.test(ship.pincode)) problems.push('6-digit pincode');
    if (!/^\d{10}$/.test(ship.phone)) problems.push('10-digit phone number');
    if (!cfg.pickupLocation) problems.push('SHIPROCKET_PICKUP_LOCATION (server setting)');
    if (problems.length) {
      throw new ShiprocketError(`This order cannot be sent to Shiprocket yet. Missing or invalid: ${problems.join(', ')}.`, {
        status: 400,
        code: 'SHIPROCKET_ORDER_INCOMPLETE',
      });
    }

    const items = (order.items || []).map((item, idx) => {
      const variantSku = item.variant?.sku;
      const productSku = item.product?.sku;
      const gst = parseFloat(String(item.gstRate || '').replace(/[^0-9.]/g, ''));
      return {
        name: clean(item.productName || item.product?.name || `Item ${idx + 1}`).slice(0, 190),
        sku: clean(variantSku || productSku || `ITEM-${item.productId || idx + 1}${item.variantId ? `-${item.variantId}` : ''}`).slice(0, 50),
        units: Math.max(1, parseInt(item.quantity, 10) || 1),
        selling_price: Number(item.unitPrice) || 0,
        ...(Number.isFinite(gst) && gst > 0 ? { tax: gst } : {}),
      };
    });
    if (items.length === 0) {
      throw new ShiprocketError('This order has no items to ship.', { status: 400, code: 'SHIPROCKET_ORDER_INCOMPLETE' });
    }

    const totalUnits = items.reduce((sum, it) => sum + it.units, 0);
    const isCod = /cod|cash on delivery/i.test(String(order.paymentMethod || ''));
    const sameAddress = JSON.stringify(ship) === JSON.stringify(bill);

    const rawItems = order.items || order.OrderItems || [];
    const totalWeight = rawItems.reduce((sum, it) => {
      const qty = Math.max(1, Number(it.quantity) || 1);
      const w = positive(it.product?.weight, cfg.weightKg);
      return sum + w * qty;
    }, 0);
    const totalHeight = rawItems.reduce((sum, it) => {
      const qty = Math.max(1, Number(it.quantity) || 1);
      const h = positive(it.product?.height, cfg.height);
      return sum + h * qty;
    }, 0);
    const maxLength = rawItems.reduce((max, it) => Math.max(max, positive(it.product?.length, cfg.length)), cfg.length);
    const maxBreadth = rawItems.reduce((max, it) => Math.max(max, positive(it.product?.breadth, cfg.breadth)), cfg.breadth);

    const payload = {
      order_id: clean(order.orderNumber).slice(0, 50),
      order_date: formatOrderDate(order.createdAt),
      pickup_location: cfg.pickupLocation,
      ...(cfg.channelId ? { channel_id: cfg.channelId } : {}),
      comment: clean(order.notes).replace(/\[BUY_NOW\]\s*/g, '').slice(0, 190),
      billing_customer_name: bill.name.first,
      billing_last_name: bill.name.last,
      billing_address: bill.line1,
      billing_address_2: bill.line2,
      billing_city: bill.city,
      billing_pincode: bill.pincode,
      billing_state: bill.state,
      billing_country: bill.country,
      billing_email: bill.email,
      billing_phone: bill.phone,
      shipping_is_billing: sameAddress,
      ...(sameAddress ? {} : {
        shipping_customer_name: ship.name.first,
        shipping_last_name: ship.name.last,
        shipping_address: ship.line1,
        shipping_address_2: ship.line2,
        shipping_city: ship.city,
        shipping_pincode: ship.pincode,
        shipping_country: ship.country,
        shipping_state: ship.state,
        shipping_email: ship.email,
        shipping_phone: ship.phone,
      }),
      order_items: items,
      payment_method: isCod ? 'COD' : 'Prepaid',
      // The API does not add anything up itself: sub_total is what the courier collects
      // on a COD parcel, so it is our final order total (items - discount + delivery).
      sub_total: Number(order.totalAmount) || 0,
      length: positive(overrides.length, maxLength),
      breadth: positive(overrides.breadth, maxBreadth),
      height: positive(overrides.height, Math.round(totalHeight * 10) / 10),
      weight: positive(overrides.weight, Math.round(totalWeight * 100) / 100),
    };

    const gstin = clean(billing.gstin);
    if (gstin) payload.customer_gstin = gstin;
    return payload;
  }

  /** POST /orders/create/adhoc → { order_id, shipment_id, status, awb_code, courier_name } */
  async createOrder(order, overrides = {}) {
    const payload = this.buildOrderPayload(order, overrides);
    const data = await this.request('POST', '/orders/create/adhoc', { data: payload });
    if (!data?.order_id || !data?.shipment_id) {
      throw new ShiprocketError(`Shiprocket did not create the order${data?.message ? `: ${data.message}` : '.'}`, { status: 400, details: data });
    }
    return data;
  }

  /** POST /courier/assign/awb → normalised { awbCode, courierName, courierCompanyId } */
  async assignAwb(shipmentId, courierId) {
    const data = await this.request('POST', '/courier/assign/awb', {
      data: { shipment_id: shipmentId, ...(courierId ? { courier_id: courierId } : {}) },
    });
    const info = data?.response?.data || {};
    if (!data?.awb_assign_status || !info.awb_code) {
      const reason = info.awb_assign_error || data?.message || data?.response?.data?.message || 'No courier could be assigned (check wallet balance and pincode serviceability in Shiprocket).';
      throw new ShiprocketError(`Shiprocket could not assign a courier: ${reason}`, { status: 400, code: 'SHIPROCKET_AWB_FAILED', details: data });
    }
    return {
      awbCode: String(info.awb_code),
      courierName: info.courier_name || '',
      courierCompanyId: info.courier_company_id || null,
      pickupScheduledDate: info.pickup_scheduled_date || null,
      raw: data,
    };
  }

  /** POST /courier/generate/pickup */
  async requestPickup(shipmentId) {
    const data = await this.request('POST', '/courier/generate/pickup', { data: { shipment_id: [shipmentId] } });
    return {
      scheduled: Boolean(data?.pickup_status),
      scheduledDate: data?.response?.pickup_scheduled_date || null,
      message: data?.response?.data || '',
      raw: data,
    };
  }

  /** POST /courier/generate/label → label PDF URL */
  async generateLabel(shipmentId) {
    const data = await this.request('POST', '/courier/generate/label', { data: { shipment_id: [shipmentId] } });
    if (!data?.label_url) {
      throw new ShiprocketError(`Shiprocket did not return a label${data?.response ? `: ${data.response}` : '.'}`, { status: 400, details: data });
    }
    return { labelUrl: data.label_url, raw: data };
  }

  /* -------------------------------- tracking ------------------------------- */
  normaliseTracking(data) {
    const tracking = data?.tracking_data || {};
    const shipment = Array.isArray(tracking.shipment_track) ? tracking.shipment_track[0] || {} : {};
    const activities = Array.isArray(tracking.shipment_track_activities) ? tracking.shipment_track_activities : [];
    return {
      found: Boolean(tracking.track_status),
      statusId: tracking.shipment_status ?? null,
      currentStatus: shipment.current_status || (activities[0] && activities[0]['sr-status-label']) || '',
      awbCode: shipment.awb_code || '',
      courierName: shipment.courier_name || '',
      estimatedDelivery: shipment.edd || tracking.etd || null,
      deliveredDate: shipment.delivered_date || null,
      trackUrl: tracking.track_url || '',
      activities: activities.map((a) => ({
        date: a.date || '',
        activity: a.activity || '',
        location: a.location || '',
        label: a['sr-status-label'] && a['sr-status-label'] !== 'NA' ? a['sr-status-label'] : '',
      })),
    };
  }

  /** GET /courier/track/awb/{awb_code} */
  async trackByAwb(awb) {
    const data = await this.request('GET', `/courier/track/awb/${encodeURIComponent(clean(awb))}`);
    return this.normaliseTracking(data);
  }

  /** GET /courier/track/shipment/{shipment_id} */
  async trackByShipment(shipmentId) {
    const data = await this.request('GET', `/courier/track/shipment/${encodeURIComponent(clean(shipmentId))}`);
    return this.normaliseTracking(data);
  }

  /* ------------------------------ cancellations ---------------------------- */
  /** POST /orders/cancel (Shiprocket order ids) */
  async cancelOrder(shiprocketOrderId) {
    await this.request('POST', '/orders/cancel', { data: { ids: [Number(shiprocketOrderId) || shiprocketOrderId] } });
    return { cancelled: true };
  }

  /** POST /orders/cancel/shipment/awbs (only before "Out for Pickup") */
  async cancelShipment(awb) {
    await this.request('POST', '/orders/cancel/shipment/awbs', { data: { awbs: [clean(awb)] } });
    return { cancelled: true };
  }

  /** GET /open/postcode/details → state, district, and city/locality options for a 6-digit Indian pincode */
  async getPostcodeDetails(deliveryPincode) {
    const to = digits(deliveryPincode);
    if (!/^\d{6}$/.test(to)) {
      throw new ShiprocketError('Enter a valid 6-digit pincode.', { status: 400, code: 'INVALID_PINCODE' });
    }
    const data = await this.request('GET', '/open/postcode/details', {
      params: { postcode: to },
    });
    const details = data?.postcode_details || {};
    const state = clean(details.state);
    const district = clean(details.city);
    const rawLocalities = Array.isArray(details.locality) ? details.locality : [];
    const cities = Array.from(
      new Set([district, ...rawLocalities.map((loc) => clean(loc))].filter(Boolean))
    );
    return {
      pincode: to,
      state,
      district,
      city: district || cities[0] || '',
      cities,
      districts: district ? [district] : [],
      stateCode: clean(details.state_code),
      country: clean(details.country) || 'India',
    };
  }

  /* ----------------------------- serviceability ---------------------------- */
  /** GET /courier/serviceability/ → couriers that deliver to a pincode */
  async checkServiceability({ deliveryPincode, pickupPincode, cod = false, weight }) {
    const cfg = this.getConfig();
    const from = digits(pickupPincode) || cfg.pickupPincode;
    const to = digits(deliveryPincode);
    if (!/^\d{6}$/.test(to)) throw new ShiprocketError('Enter a valid 6-digit delivery pincode.', { status: 400, code: 'INVALID_PINCODE' });
    if (!/^\d{6}$/.test(from)) {
      throw new ShiprocketError('Set SHIPROCKET_PICKUP_PINCODE in Server/.env to check serviceability.', { status: 400, code: 'SHIPROCKET_PICKUP_PINCODE_MISSING' });
    }
    const data = await this.request('GET', '/courier/serviceability/', {
      params: { pickup_postcode: from, delivery_postcode: to, cod: cod ? 1 : 0, weight: positive(weight, cfg.weightKg) },
    });
    const couriers = data?.data?.available_courier_companies || [];
    return {
      serviceable: couriers.length > 0,
      couriers: couriers.map((c) => ({
        id: c.courier_company_id,
        name: c.courier_name,
        rate: Number(c.rate) || 0,
        cod: Boolean(c.cod),
        estimatedDays: c.estimated_delivery_days || '',
        etd: c.etd || '',
      })),
    };
  }

  /** GET /settings/company/pickup → pickup location nicknames registered in the Shiprocket account */
  async listPickupLocations() {
    const data = await this.request('GET', '/settings/company/pickup');
    const list = data?.data?.shipping_address || [];
    return list.map((loc) => ({ name: loc.pickup_location, city: loc.city, pincode: loc.pin_code, primary: Boolean(loc.is_primary_location) }));
  }

  /* --------------------------- status translation -------------------------- */
  /**
   * Turns a Shiprocket status (label and/or id from tracking or a webhook) into one of
   * our order statuses, or null when the event does not move the order.
   */
  mapStatus(label, statusId) {
    const text = clean(label).toUpperCase().replace(/[_-]+/g, ' ');
    const id = Number(statusId);

    if (/RTO|RETURN|UNDELIVERED|LOST|DAMAGED|DESTROYED|DISPOSED/.test(text)) return null;
    if (/CANCEL/.test(text)) return null;
    if (text === 'DELIVERED' || id === 7) return 'DELIVERED';
    if (/OUT FOR DELIVERY/.test(text) || id === 17) return 'OUT_FOR_DELIVERY';
    if (/IN TRANSIT|SHIPPED|PICKED UP|REACHED|DISPATCHED/.test(text) || id === 6 || id === 18 || id === 42) return 'SHIPPED';
    return null;
  }
}

const service = new ShiprocketService();
service.ShiprocketError = ShiprocketError;
service.ShiprocketService = ShiprocketService;

module.exports = service;
