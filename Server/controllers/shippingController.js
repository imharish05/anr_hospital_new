'use strict';

const crypto = require('crypto');
const { Order, OrderItem, Product, ProductVariant, Customer } = require('../models');
const shiprocket = require('../services/ShiprocketService');
const { applyShipmentUpdate } = require('./orderController');

const NOT_CONNECTED_MESSAGE = 'Shiprocket is not connected. Add SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD to Server/.env';

// Statuses in which a parcel may be booked or marked as dispatched
const SHIPPABLE_STATUSES = ['PENDING', 'PAID', 'CONFIRMED', 'PROCESSING'];

const clean = (value) => String(value ?? '').trim();

const loadOrderForShipping = (id) =>
  Order.findOne({
    where: { id },
    include: [
      { model: Customer, as: 'customer', attributes: ['id', 'name', 'email', 'phone'], required: false },
      {
        model: OrderItem,
        as: 'items',
        required: false,
        include: [
          { model: ProductVariant, as: 'variant', attributes: ['id', 'sku'], required: false },
          { model: Product, as: 'product', attributes: ['id', 'name', 'sku', 'weight', 'length', 'breadth', 'height'], required: false },
        ],
      },
    ],
  });

const computePackageFromOrder = (order) => {
  const cfg = shiprocket.getConfig();
  const items = order?.items || order?.OrderItems || [];
  let hasProductWeights = false;
  let totalWeight = 0;
  let totalHeight = 0;
  let maxLength = cfg.length;
  let maxBreadth = cfg.breadth;

  for (const it of items) {
    const qty = Math.max(1, Number(it.quantity) || 1);
    const pw = Number(it.product?.weight);
    const ph = Number(it.product?.height);
    const pl = Number(it.product?.length);
    const pb = Number(it.product?.breadth);

    if (Number.isFinite(pw) && pw > 0) hasProductWeights = true;
    totalWeight += (Number.isFinite(pw) && pw > 0 ? pw : cfg.weightKg) * qty;
    totalHeight += (Number.isFinite(ph) && ph > 0 ? ph : cfg.height) * qty;
    if (Number.isFinite(pl) && pl > 0) maxLength = Math.max(maxLength, pl);
    if (Number.isFinite(pb) && pb > 0) maxBreadth = Math.max(maxBreadth, pb);
  }

  return {
    weight: Math.round(Math.max(0.1, totalWeight || cfg.weightKg) * 100) / 100,
    length: Math.round(maxLength * 10) / 10,
    breadth: Math.round(maxBreadth * 10) / 10,
    height: Math.round(Math.max(1, totalHeight || cfg.height) * 10) / 10,
    hasProductWeights,
  };
};

// What the admin panel and the storefront need to show about a parcel
const shipmentView = (order) => {
  const awb = order.awbCode || order.trackingNumber || '';
  return {
    orderId: order.id,
    orderNumber: order.orderNumber,
    orderStatus: order.status,
    paymentStatus: order.paymentStatus,
    provider: order.shiprocketOrderId ? 'shiprocket' : (awb ? 'manual' : null),
    shiprocketOrderId: order.shiprocketOrderId || null,
    shiprocketShipmentId: order.shiprocketShipmentId || null,
    awbCode: awb || null,
    courierName: order.courierName || null,
    trackingUrl: order.trackingUrl || (awb && order.shiprocketOrderId ? shiprocket.trackingUrlFor(awb) : null),
    labelUrl: order.labelUrl || null,
    shipmentStatus: order.shipmentStatus || null,
    shippedAt: order.shippedAt || null,
    estimatedDelivery: order.estimatedDelivery || null,
    deliveredAt: order.deliveredAt || null,
  };
};

const sendError = (res, err, fallback) => {
  const status = err?.status && err.status >= 400 && err.status < 600 ? err.status : 500;
  if (status >= 500 && !(err instanceof shiprocket.ShiprocketError)) console.error('[shipping]', err);
  res.status(status).json({
    success: false,
    ...(err?.code ? { code: err.code } : {}),
    message: err instanceof shiprocket.ShiprocketError ? err.message : fallback,
  });
};

/* -------------------------------------------------------------------------- */
/* Admin: connection state                                                     */
/* -------------------------------------------------------------------------- */
const getStatus = async (req, res) => {
  const cfg = shiprocket.getConfig();
  const missing = shiprocket.missingSettings();
  const configured = shiprocket.isConfigured();
  const body = {
    success: true,
    configured,
    ready: configured && missing.length === 0,
    connected: null,
    missing,
    pickupLocation: cfg.pickupLocation || null,
    webhookProtected: Boolean(cfg.webhookToken),
    defaults: { weightKgPerGarment: cfg.weightKg, length: cfg.length, breadth: cfg.breadth, height: cfg.height },
    message: configured
      ? (missing.length ? `Shiprocket login is set, but ${missing.join(', ')} is missing in Server/.env` : 'Shiprocket is connected.')
      : NOT_CONNECTED_MESSAGE,
  };

  // ?verify=1 really signs in, so a wrong password shows up here instead of on the first shipment
  if (configured && String(req.query.verify || '') === '1') {
    try {
      await shiprocket.login(true);
      body.connected = true;
      try {
        body.pickupLocations = await shiprocket.listPickupLocations();
        if (cfg.pickupLocation && body.pickupLocations.length && !body.pickupLocations.some((p) => p.name === cfg.pickupLocation)) {
          body.ready = false;
          body.message = `Signed in to Shiprocket, but the pickup location "${cfg.pickupLocation}" does not exist in that account. Available: ${body.pickupLocations.map((p) => p.name).join(', ')}.`;
        }
      } catch (listErr) {
        body.pickupLocations = [];
      }
    } catch (err) {
      body.connected = false;
      body.ready = false;
      body.message = err.message;
    }
  }

  res.json(body);
};

const getShipment = async (req, res) => {
  try {
    const order = await loadOrderForShipping(req.params.id);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    res.json({
      success: true,
      shipment: shipmentView(order),
      packageDefaults: computePackageFromOrder(order),
    });
  } catch (err) {
    sendError(res, err, 'Could not load the shipment details.');
  }
};

/* -------------------------------------------------------------------------- */
/* Admin: create a Shiprocket shipment                                         */
/* -------------------------------------------------------------------------- */
const createShipment = async (req, res) => {
  try {
    if (!shiprocket.isConfigured()) {
      return res.status(503).json({ success: false, code: 'SHIPROCKET_NOT_CONFIGURED', message: NOT_CONNECTED_MESSAGE });
    }

    let order = await loadOrderForShipping(req.params.id);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

    if (order.awbCode && order.shiprocketShipmentId) {
      return res.status(409).json({ success: false, code: 'SHIPMENT_EXISTS', message: `This order already has a shipment (AWB ${order.awbCode}).`, shipment: shipmentView(order) });
    }
    if (pendingCancellation(order)) return res.status(409).json({message:'Review the cancellation request first.'});
    if (!SHIPPABLE_STATUSES.includes(order.status)) {
      const reason = order.status === 'PENDING_PAYMENT'
        ? 'This order is still waiting for its online payment.'
        : `This order is ${String(order.status).toLowerCase().replace(/_/g, ' ')}.`;
      return res.status(400).json({ success: false, code: 'NOT_SHIPPABLE', message: `${reason} A shipment can be created for confirmed, paid or packing orders only.` });
    }

    const overrides = {
      weight: req.body?.weight,
      length: req.body?.length,
      breadth: req.body?.breadth,
      height: req.body?.height,
    };

    // Step 1: the order in Shiprocket (skipped when an earlier attempt already created it)
    if (!order.shiprocketOrderId || !order.shiprocketShipmentId) {
      const created = await shiprocket.createOrder(order, overrides);
      await applyShipmentUpdate(order.id, {
        fields: {
          shiprocketOrderId: String(created.order_id),
          shiprocketShipmentId: String(created.shipment_id),
          shipmentStatus: created.status || 'NEW',
          ...(created.awb_code ? { awbCode: String(created.awb_code), trackingNumber: String(created.awb_code), courierName: created.courier_name || null } : {}),
        },
      });
      order = await loadOrderForShipping(order.id);
    }

    if (req.body?.orderOnly === true || req.body?.orderOnly === 'true') {
      const fresh = await Order.findByPk(order.id);
      return res.json({
        success: true,
        message: 'Order created in Shiprocket. Click Ship & Assign to assign courier & AWB.',
        shipment: shipmentView(fresh),
        order: fresh,
      });
    }

    // Step 2: courier + AWB. Use explicit courierId if given, otherwise match customer's chosen courierName if available.
    let targetCourierId = req.body?.courierId;
    if (!targetCourierId && !order.awbCode && order.courierName) {
      try {
        const shipAddr = typeof order.shippingAddress === 'string'
          ? JSON.parse(order.shippingAddress || '{}')
          : (order.shippingAddress || {});
        const pin = String(shipAddr.pincode || shipAddr.postalCode || '').replace(/\D/g, '');
        if (/^\d{6}$/.test(pin)) {
          const pkg = computePackageFromOrder(order);
          const isCodOrder = /cod|cash on delivery/i.test(String(order.paymentMethod || ''));
          const svc = await shiprocket.checkServiceability({
            deliveryPincode: pin,
            cod: isCodOrder,
            weight: Number(overrides.weight) > 0 ? Number(overrides.weight) : pkg.weight,
          });
          const wanted = String(order.courierName).trim().toLowerCase();
          const matched = (svc.couriers || []).find((c) => String(c.name || '').trim().toLowerCase() === wanted);
          if (matched?.id) targetCourierId = matched.id;
        }
      } catch {
        // Fallback to Shiprocket's default courier assignment
      }
    }

    let awb;
    try {
      awb = order.awbCode
        ? { awbCode: order.awbCode, courierName: order.courierName || '' }
        : await shiprocket.assignAwb(order.shiprocketShipmentId, targetCourierId);
    } catch (awbErr) {
      await applyShipmentUpdate(order.id, { fields: { shipmentStatus: 'AWB_PENDING' } });
      const fresh = await Order.findByPk(order.id);
      return res.status(awbErr.status || 502).json({
        success: false,
        code: awbErr.code || 'SHIPROCKET_AWB_FAILED',
        message: `${awbErr.message} The order is saved in Shiprocket (ID ${order.shiprocketOrderId}); fix the issue there and press Create shipment again.`,
        shipment: shipmentView(fresh),
      });
    }

    // Step 3 + 4: pickup and label are conveniences; the parcel is booked even if they fail
    const warnings = [];
    let labelUrl = order.labelUrl || null;
    let pickup = null;
    try {
      pickup = await shiprocket.requestPickup(order.shiprocketShipmentId);
      if (!pickup.scheduled) warnings.push('Pickup was not confirmed by the courier. Request it from the Shiprocket panel.');
    } catch (pickupErr) {
      warnings.push(`Pickup request failed: ${pickupErr.message}`);
    }
    try {
      labelUrl = (await shiprocket.generateLabel(order.shiprocketShipmentId)).labelUrl;
    } catch (labelErr) {
      warnings.push(`Label not generated yet: ${labelErr.message}`);
    }

    const result = await applyShipmentUpdate(order.id, {
      status: 'SHIPPED',
      fields: {
        awbCode: awb.awbCode,
        trackingNumber: awb.awbCode,
        courierName: awb.courierName || order.courierName || null,
        trackingUrl: shiprocket.trackingUrlFor(awb.awbCode),
        labelUrl,
        shipmentStatus: pickup?.scheduled ? 'PICKUP SCHEDULED' : 'AWB ASSIGNED',
        shippedAt: new Date(),
      },
      timelineNote: `Shipped with ${awb.courierName || 'courier'} · AWB ${awb.awbCode}`,
    });

    const fresh = await Order.findByPk(order.id);
    res.json({
      success: true,
      message: `Shipment created${awb.courierName ? ` with ${awb.courierName}` : ''}. AWB ${awb.awbCode}.`,
      warnings,
      statusChanged: result.statusChanged,
      shipment: shipmentView(fresh),
      order: fresh,
    });
  } catch (err) {
    sendError(res, err, 'Could not create the shipment. Please try again.');
  }
};

/* -------------------------------------------------------------------------- */
/* Admin: refresh tracking from Shiprocket                                     */
/* -------------------------------------------------------------------------- */
const refreshTracking = async (req, res) => {
  try {
    const order = await Order.findByPk(req.params.id);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    if (!order.shiprocketShipmentId && !order.awbCode) {
      return res.status(400).json({ success: false, code: 'NO_SHIPMENT', message: 'This order has no shipment to track yet.' });
    }
    if (!order.shiprocketOrderId) {
      return res.json({ success: true, tracking: null, shipment: shipmentView(order), message: 'This parcel was booked outside Shiprocket. Use the courier tracking link.' });
    }
    if (!shiprocket.isConfigured()) {
      return res.status(503).json({ success: false, code: 'SHIPROCKET_NOT_CONFIGURED', message: NOT_CONNECTED_MESSAGE });
    }

    const tracking = order.awbCode
      ? await shiprocket.trackByAwb(order.awbCode)
      : await shiprocket.trackByShipment(order.shiprocketShipmentId);

    const mapped = tracking.found ? shiprocket.mapStatus(tracking.currentStatus, tracking.statusId) : null;
    await applyShipmentUpdate(order.id, {
      status: mapped,
      fields: {
        ...(tracking.currentStatus ? { shipmentStatus: tracking.currentStatus } : {}),
        ...(tracking.courierName && !order.courierName ? { courierName: tracking.courierName } : {}),
        ...(tracking.awbCode && !order.awbCode ? { awbCode: tracking.awbCode, trackingNumber: tracking.awbCode } : {}),
      },
    });

    const fresh = await Order.findByPk(order.id);
    res.json({ success: true, tracking, shipment: shipmentView(fresh), order: fresh });
  } catch (err) {
    sendError(res, err, 'Could not refresh the tracking details.');
  }
};

/* -------------------------------------------------------------------------- */
/* Admin: label                                                                */
/* -------------------------------------------------------------------------- */
const getLabel = async (req, res) => {
  try {
    const order = await Order.findByPk(req.params.id);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    if (!order.shiprocketShipmentId || !order.awbCode) {
      return res.status(400).json({ success: false, code: 'NO_SHIPMENT', message: 'Create the shipment first; the label is available once a courier is assigned.' });
    }
    if (order.labelUrl && String(req.query.refresh || '') !== '1') {
      return res.json({ success: true, labelUrl: order.labelUrl });
    }
    if (!shiprocket.isConfigured()) {
      return res.status(503).json({ success: false, code: 'SHIPROCKET_NOT_CONFIGURED', message: NOT_CONNECTED_MESSAGE });
    }
    const { labelUrl } = await shiprocket.generateLabel(order.shiprocketShipmentId);
    await applyShipmentUpdate(order.id, { fields: { labelUrl } });
    res.json({ success: true, labelUrl });
  } catch (err) {
    sendError(res, err, 'Could not generate the shipping label.');
  }
};

/* -------------------------------------------------------------------------- */
/* Admin: cancel the courier booking (the order itself is not cancelled)        */
/* -------------------------------------------------------------------------- */
const cancelShipment = async (req, res) => {
  try {
    const order = await Order.findByPk(req.params.id);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    if (require('../services/cod').deliveryStage(order)) {
      return res.status(409).json({ success:false, message:'Manage COD delivery exceptions from Payments.' });
    }
    if (!order.shiprocketOrderId && !order.awbCode) {
      return res.status(400).json({ success: false, code: 'NO_SHIPMENT', message: 'This order has no shipment to cancel.' });
    }
    if (['OUT_FOR_DELIVERY', 'DELIVERED'].includes(order.status)) {
      return res.status(400).json({ success: false, message: 'This parcel is already with the customer or out for delivery and can no longer be cancelled.' });
    }

    if (order.shiprocketOrderId) {
      if (!shiprocket.isConfigured()) {
        return res.status(503).json({ success: false, code: 'SHIPROCKET_NOT_CONFIGURED', message: NOT_CONNECTED_MESSAGE });
      }
      if (order.awbCode) await shiprocket.cancelShipment(order.awbCode);
      await shiprocket.cancelOrder(order.shiprocketOrderId);
    }

    // The booking is gone: clear it so a new shipment can be created. A dispatched order
    // goes back to Packing; cancelled / refunded orders keep their status.
    const patch = {
      shiprocketOrderId: null,
      shiprocketShipmentId: null,
      awbCode: null,
      trackingNumber: null,
      trackingUrl: null,
      labelUrl: null,
      courierName: null,
      shipmentStatus: 'CANCELLED',
      shippedAt: null,
    };
    let timeline = order.statusTimeline || {};
    if (typeof timeline === 'string') {
      try { timeline = JSON.parse(timeline); } catch (e) { timeline = {}; }
    }
    timeline = { ...timeline, shipmentNote: `Shipment cancelled by ${req.admin?.name || req.admin?.email || 'admin'}` };
    delete timeline.awbCode;
    delete timeline.courierName;
    if (order.status === 'SHIPPED') {
      patch.status = 'PROCESSING';
      delete timeline.SHIPPED;
      timeline.PROCESSING = new Date().toISOString();
    }
    await order.update({ ...patch, statusTimeline: timeline });

    res.json({ success: true, message: 'Shipment cancelled. The order is back in Packing and can be shipped again.', shipment: shipmentView(order), order });
  } catch (err) {
    sendError(res, err, 'Could not cancel the shipment.');
  }
};

/* -------------------------------------------------------------------------- */
/* Admin: tracking typed in by hand (courier booked outside Shiprocket)         */
/* -------------------------------------------------------------------------- */
const saveManualTracking = async (req, res) => {
  try {
    const courierName = clean(req.body?.courierName).slice(0, 120);
    const trackingNumber = clean(req.body?.trackingNumber || req.body?.awbCode).slice(0, 80);
    const trackingUrl = clean(req.body?.trackingUrl).slice(0, 500);
    const markShipped = req.body?.markShipped !== false && req.body?.markShipped !== 'false';

    if (!courierName || !trackingNumber) {
      return res.status(400).json({ success: false, message: 'Enter the courier name and the tracking number.' });
    }
    if (trackingUrl && !/^https?:\/\//i.test(trackingUrl)) {
      return res.status(400).json({ success: false, message: 'The tracking link must start with http:// or https://' });
    }

    const order = await Order.findByPk(req.params.id);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    if (order.shiprocketOrderId && order.awbCode) {
      return res.status(409).json({ success: false, code: 'SHIPMENT_EXISTS', message: 'This order already has a Shiprocket shipment. Cancel it before entering tracking by hand.' });
    }
    // Tracking can also be added to an order that was already moved to Dispatched by hand;
    // only closed and unpaid orders are refused. The status itself never moves backwards.
    if (pendingCancellation(order)) return res.status(409).json({message:'Review the cancellation request first.'});
    if (['CANCELLED', 'REFUNDED', 'EXPIRED', 'PAYMENT_RECEIVED_STOCK_FAILED', 'PENDING_PAYMENT'].includes(order.status)) {
      return res.status(400).json({ success: false, code: 'NOT_SHIPPABLE', message: `This order is ${String(order.status).toLowerCase().replace(/_/g, ' ')} and cannot be dispatched.` });
    }

    const result = await applyShipmentUpdate(order.id, {
      status: markShipped ? 'SHIPPED' : null,
      fields: {
        courierName,
        awbCode: trackingNumber,
        trackingNumber,
        trackingUrl: trackingUrl || null,
        shipmentStatus: 'DISPATCHED',
        ...(markShipped && !order.shippedAt ? { shippedAt: new Date() } : {}),
      },
      timelineNote: `Shipped with ${courierName} · Tracking ${trackingNumber}`,
    });

    const fresh = await Order.findByPk(order.id);
    res.json({
      success: true,
      message: result.statusChanged ? 'Tracking saved and the order marked as dispatched.' : 'Tracking details saved.',
      statusChanged: result.statusChanged,
      shipment: shipmentView(fresh),
      order: fresh,
    });
  } catch (err) {
    sendError(res, err, 'Could not save the tracking details.');
  }
};

/* -------------------------------------------------------------------------- */
/* Admin: can a pincode be served?                                             */
/* -------------------------------------------------------------------------- */
const checkServiceability = async (req, res) => {
  try {
    if (!shiprocket.isConfigured()) {
      return res.status(503).json({ success: false, code: 'SHIPROCKET_NOT_CONFIGURED', message: NOT_CONNECTED_MESSAGE });
    }
    const result = await shiprocket.checkServiceability({
      deliveryPincode: req.query.pincode,
      cod: ['1', 'true', 'yes'].includes(String(req.query.cod || '').toLowerCase()),
      weight: req.query.weight,
    });
    res.json({ success: true, ...result });
  } catch (err) {
    sendError(res, err, 'Could not check courier serviceability.');
  }
};

const getPublicPostcodeDetails = async (req, res) => {
  try {
    const pincode = String(req.query.pincode || '').replace(/\D/g, '');
    if (!/^\d{6}$/.test(pincode)) {
      return res.status(400).json({ success: false, message: 'Enter a valid 6-digit pincode.' });
    }
    if (!shiprocket.isConfigured()) {
      return res.status(503).json({
        success: false,
        code: 'SHIPROCKET_NOT_CONFIGURED',
        message: NOT_CONNECTED_MESSAGE,
      });
    }
    const details = await shiprocket.getPostcodeDetails(pincode);
    return res.json({
      success: true,
      ...details,
    });
  } catch (err) {
    if (err instanceof shiprocket.ShiprocketError && err.status === 400) {
      return res.status(400).json({ success: false, code: err.code, message: err.message });
    }
    sendError(res, err, 'Could not fetch address details from Shiprocket.');
  }
};

const checkPublicServiceability = async (req, res) => {
  try {
    const pincode = String(req.query.pincode || '').replace(/\D/g, '');
    if (!/^\d{6}$/.test(pincode)) {
      return res.status(400).json({ success: false, message: 'Enter a valid 6-digit pincode.' });
    }
    if (!shiprocket.isConfigured()) {
      return res.status(503).json({
        success: false,
        code: 'SHIPROCKET_NOT_CONFIGURED',
        message: NOT_CONNECTED_MESSAGE,
      });
    }
    const result = await shiprocket.checkServiceability({
      deliveryPincode: pincode,
      cod: ['1', 'true', 'yes'].includes(String(req.query.cod || '').toLowerCase()),
      weight: req.query.weight || 0.4,
    });
    const sortedCouriers = Array.isArray(result.couriers)
      ? [...result.couriers].sort((a, b) => (Number(a.rate) || 9999) - (Number(b.rate) || 9999))
      : [];
    const best = sortedCouriers[0] || null;
    return res.json({
      success: true,
      pincode,
      serviceable: Boolean(result.serviceable),
      estimatedDays: best?.estimatedDays || '',
      etd: best?.etd || '',
      courierName: best?.name || '',
      couriers: sortedCouriers,
    });
  } catch (err) {
    if (err instanceof shiprocket.ShiprocketError && err.status === 400) {
      return res.status(400).json({ success: false, code: err.code, message: err.message });
    }
    sendError(res, err, 'Could not check courier serviceability with Shiprocket.');
  }
};

/* -------------------------------------------------------------------------- */
/* Courier status push (configure in Shiprocket → Settings → API → Webhooks)    */
/* -------------------------------------------------------------------------- */
const tokensMatch = (expected, provided) => {
  const a = Buffer.from(String(expected || ''), 'utf8');
  const b = Buffer.from(String(provided || ''), 'utf8');
  return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
};

const handleTrackingWebhook = async (req, res) => {
  // Shiprocket expects a 200 for every delivery of the event, so problems are logged, not thrown back
  try {
    const expected = shiprocket.getConfig().webhookToken;
    if (!expected) {
      console.error('[shippingWebhook] SHIPROCKET_WEBHOOK_TOKEN is not set: tracking update ignored');
      return res.status(503).json({ success: false, message: 'Webhook token is not configured on the server' });
    }
    if (!tokensMatch(expected, req.headers['x-api-key'])) {
      return res.status(401).json({ success: false, message: 'Invalid webhook token' });
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const awb = clean(body.awb);
    const srOrderId = clean(body.sr_order_id);
    const channelOrderId = clean(body.order_id);

    let order = null;
    if (awb) order = await Order.findOne({ where: { awbCode: awb } });
    if (!order && srOrderId) order = await Order.findOne({ where: { shiprocketOrderId: srOrderId } });
    if (!order && channelOrderId) {
      // Shiprocket may append its own suffix to the order id we sent ("TA1234ABCD_150876814")
      order = await Order.findOne({ where: { orderNumber: channelOrderId } })
        || await Order.findOne({ where: { orderNumber: channelOrderId.split('_')[0] } });
    }
    if (!order) {
      console.warn(`[shippingWebhook] No order for awb=${awb || '-'} sr_order_id=${srOrderId || '-'} order_id=${channelOrderId || '-'}`);
      return res.json({ success: true, message: 'No matching order' });
    }

    const label = clean(body.current_status || body.shipment_status);
    const mapped = shiprocket.mapStatus(label, body.current_status_id ?? body.shipment_status_id);
    const etd = body.etd ? new Date(String(body.etd).replace(' ', 'T')) : null;

    const result = await applyShipmentUpdate(order.id, {
      status: mapped,
      fields: {
        ...(label ? { shipmentStatus: label.slice(0, 80) } : {}),
        ...(awb && !order.awbCode ? { awbCode: awb, trackingNumber: awb, trackingUrl: shiprocket.trackingUrlFor(awb) } : {}),
        ...(body.courier_name && !order.courierName ? { courierName: clean(body.courier_name).slice(0, 120) } : {}),
        ...(etd && !Number.isNaN(etd.getTime()) ? { estimatedDelivery: etd } : {}),
      },
    });

    res.json({ success: true, orderNumber: order.orderNumber, status: mapped, applied: result.statusChanged, skipped: result.blockedReason });
  } catch (err) {
    console.error('[shippingWebhook] Error:', err.message);
    res.json({ success: false, message: 'Tracking update could not be processed' });
  }
};

/* -------------------------------------------------------------------------- */
/* Customer: tracking for one of their own orders                              */
/* -------------------------------------------------------------------------- */
const trackMyOrder = async (req, res) => {
  try {
    const order = await Order.findOne({ where: { id: req.params.id, customerId: req.customer.id } });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

    const shipment = shipmentView(order);
    // Never expose internal ids or the label to the customer
    delete shipment.shiprocketOrderId;
    delete shipment.shiprocketShipmentId;
    delete shipment.labelUrl;

    let activities = [];
    if (order.shiprocketOrderId && order.awbCode && shiprocket.isConfigured()) {
      try {
        const tracking = await shiprocket.trackByAwb(order.awbCode);
        if (tracking.found) {
          activities = tracking.activities.slice(0, 25);
          if (tracking.currentStatus) shipment.shipmentStatus = tracking.currentStatus;
          if (tracking.estimatedDelivery && !shipment.estimatedDelivery) shipment.estimatedDelivery = tracking.estimatedDelivery;
        }
      } catch (trackErr) {
        console.warn('[trackMyOrder] Live tracking unavailable:', trackErr.message);
      }
    }

    res.json({ success: true, shipment, activities });
  } catch (err) {
    sendError(res, err, 'Could not load the tracking details.');
  }
};

module.exports = {
  getStatus,
  getShipment,
  createShipment,
  refreshTracking,
  getLabel,
  cancelShipment,
  saveManualTracking,
  checkServiceability,
  checkPublicServiceability,
  getPublicPostcodeDetails,
  handleTrackingWebhook,
  trackMyOrder,
};

function pendingCancellation(order) {
  const history = typeof order.statusTimeline === 'string' ? JSON.parse(order.statusTimeline) : order.statusTimeline;
  return history?.cancellation?.state === 'PENDING';
}
