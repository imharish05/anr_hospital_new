'use strict';
const CodReceipt = require('../models/CodReceipt');
const { isCod, deliveryStage } = require('../services/cod');
const CodEvent = require('../models/CodEvent');

const crypto = require('crypto');
const axios = require('axios');
const { sequelize, Order, OrderItem, Product, ProductVariant, InventoryMovementLog, Customer, Cart, CartItem, Coupon } = require('../models');
const { Op } = require('sequelize');
const resolver = require('../services/paymentGatewayResolver');
const { sendOrderStatusNotification } = require('../services/emailService');
const { expireUnpaidOrders, EXPIRY_WINDOW_MS } = require('../services/orderExpiryService');

// Helper to check and alert administrators of low stock events
const checkAndNotifyLowStock = async (items) => {
  try {
    const variantIds = [...new Set(items.map(i => i.variantId).filter(Boolean))];
    const productIds = [...new Set(items.map(i => i.productId).filter(Boolean))];

    const [variants, products] = await Promise.all([
      variantIds.length > 0 ? ProductVariant.findAll({ where: { id: variantIds }, attributes: ['id', 'stock', 'sku'] }) : [],
      productIds.length > 0 ? Product.findAll({ where: { id: productIds }, attributes: ['id', 'stock', 'sku', 'name'] }) : []
    ]);

    const variantMap = new Map(variants.map(v => [v.id, v]));
    const productMap = new Map(products.map(p => [p.id, p]));

    for (const item of items) {
      let currentStock = 0;
      let name = item.productName || '';
      let sku = '';

      if (item.variantId) {
        const variant = variantMap.get(item.variantId);
        if (variant) {
          currentStock = variant.stock;
          sku = variant.sku;
        }
      } else {
        const product = productMap.get(item.productId);
        if (product) {
          currentStock = product.stock;
          sku = product.sku;
          if (!name) name = product.name;
        }
      }

      if (currentStock <= 10) {
        console.warn(`[InventoryAlert] LOW STOCK WARNING: SKU "${sku}" for product "${name}" has dropped to ${currentStock} units!`);
      }
    }
  } catch (err) {
    console.error('[InventoryAlert] Error verifying stock reorder alerts:', err.message);
  }
};

// ── Small shared helpers ─────────────────────────────────────────────────────
const parseTimeline = (value) => {
  let timeline = value || {};
  if (typeof timeline === 'string') {
    try { timeline = JSON.parse(timeline); } catch (e) { timeline = {}; }
  }
  return timeline && typeof timeline === 'object' ? { ...timeline } : {};
};

const isCodOrder = (order) => /cod|cash on delivery/i.test(String(order?.paymentMethod || ''));
const toPaise = (rupees) => Math.round(parseFloat(rupees || 0) * 100);

// A signed-in customer may only touch their own order; a guest only the order of their browser session.
const canAccessOrder = (req, order) => {
  if (req.admin) return true;
  if (order.customerId) return Boolean(req.customer && Number(req.customer.id) === Number(order.customerId));
  const sessionId = req.cookies?.sessionId || req.headers['x-session-id'];
  return Boolean(order.sessionId && sessionId && order.sessionId === sessionId);
};

const publicOrderState = (order) => ({
  id: order.id,
  orderNumber: order.orderNumber,
  status: order.status,
  paymentStatus: order.paymentStatus,
  totalAmount: parseFloat(order.totalAmount),
});

// Refund for a payment whose stock ran out before it could be confirmed.
// A failed refund is written on the order so the admin sees it (never silently dropped).
const initiateIdempotentRefund = async (orderId, paymentId, amount) => {
  let order = null;
  try {
    const existingLog = await InventoryMovementLog.findOne({ where: { orderId, type: 'REFUND_OOS' } });
    if (existingLog) {
      console.log(`[Refund] Refund already processed for Order ID ${orderId}`);
      return;
    }

    order = await Order.findByPk(orderId);
    if (!order) {
      console.error(`[Refund] Order with ID ${orderId} not found for refund`);
      return;
    }

    console.log(`[Refund] Initiating automatic refund of ${order.currency} ${amount} for Payment ID: ${paymentId}...`);
    const gateway = resolver.getGateway(order.currency);
    const refundResult = await gateway.refund(paymentId, amount);
    if (!refundResult.success) {
      throw new Error(`Refund failed on gateway: ${refundResult.status}`);
    }

    await order.update({
      status: 'REFUNDED',
      paymentStatus: 'REFUNDED',
      statusTimeline: {
        ...parseTimeline(order.statusTimeline),
        REFUNDED: new Date().toISOString(),
        refundStatus: 'COMPLETED',
        refundGatewayRef: refundResult.gatewayRef || paymentId,
        refundAmount: refundResult.amount || amount,
      },
    });

    await InventoryMovementLog.create({
      productId: 0,
      orderId,
      quantity: 0,
      type: 'REFUND_OOS',
      reason: `Automated refund of ${order.currency} ${amount} completed successfully via gateway ref: ${refundResult.gatewayRef}.`,
    });
    console.log(`[Refund] Idempotent refund logged for Order ID ${orderId}`);
  } catch (err) {
    console.error(`[Refund] Error during refund of payment ${paymentId}:`, err.message);
    if (order) {
      await order.update({
        statusTimeline: {
          ...parseTimeline(order.statusTimeline),
          refundStatus: 'PENDING_MANUAL',
          refundNote: `Automatic refund of ${order.currency || 'INR'} ${amount} failed (${err.message}). Refund payment ${paymentId} from the Razorpay dashboard.`,
        },
      }).catch((noteErr) => console.error('[Refund] Could not record the failed refund on the order:', noteErr.message));
    }
  }
};

/**
 * Records a confirmed Razorpay payment on an order. Safe to call any number of times
 * for the same payment (browser callback, webhook, retries): stock is deducted once,
 * the coupon is counted once and the confirmation mail goes out once.
 * @returns {Promise<{http: number, body: object}>}
 */
const processConfirmedPayment = async ({ orderQuery, gatewayPaymentId, gatewayMethod, signature, paidPaise, source = 'checkout' }) => {
  const transaction = await sequelize.transaction();
  try {
    await sequelize.query('SET SESSION innodb_lock_wait_timeout = 5', { transaction });

    const order = await Order.findOne({
      where: orderQuery,
      include: [{ model: OrderItem, as: 'items' }],
      lock: transaction.LOCK.UPDATE,
      transaction,
    });

    if (!order) {
      await transaction.rollback();
      return { http: 404, body: { success: false, message: 'Order associated with payment not found' } };
    }

    const timeline = parseTimeline(order.statusTimeline);
    // A later webhook can fill in the method without repeating fulfillment.
    if (order.razorpay_payment_id && order.razorpay_payment_id === gatewayPaymentId && ['PAID', 'REFUNDED'].includes(order.paymentStatus)) {
      if (gatewayMethod && !timeline.gatewayMethod) {
        await order.update({ statusTimeline: { ...timeline, gatewayMethod } }, { transaction });
        await transaction.commit();
      } else {
        await transaction.rollback();
      }
      return { http: 200, body: { success: true, status: order.status, paymentStatus: order.paymentStatus, alreadyProcessed: true, order: publicOrderState(order), message: 'Payment already processed previously (no-op)' } };
    }

    // 2. The order is already settled by another payment: keep it as it is and tell the admin
    if (['PAID', 'REFUNDED'].includes(order.paymentStatus)) {
      const settledTimeline = parseTimeline(order.statusTimeline);
      const extras = Array.isArray(settledTimeline.extraPaymentIds) ? settledTimeline.extraPaymentIds : [];
      if (gatewayPaymentId && !extras.includes(gatewayPaymentId)) {
        await order.update({
          statusTimeline: {
            ...settledTimeline,
            extraPaymentIds: [...extras, gatewayPaymentId],
            refundStatus: 'PENDING_MANUAL',
            refundNote: `A second payment (${gatewayPaymentId}) arrived for this order after it was already settled. Refund that payment from the Razorpay dashboard.`,
          },
        }, { transaction });
        await transaction.commit();
        console.warn(`[payment] Extra payment ${gatewayPaymentId} received for settled order ${order.orderNumber}`);
      } else {
        await transaction.rollback();
      }
      return { http: 200, body: { success: true, status: order.status, paymentStatus: order.paymentStatus, alreadyProcessed: true, order: publicOrderState(order), message: 'Order is already paid' } };
    }

    // 3. The same Razorpay payment must never settle two different orders
    if (gatewayPaymentId) {
      const duplicatePayment = await Order.findOne({
        where: { razorpay_payment_id: gatewayPaymentId, id: { [Op.ne]: order.id } },
        transaction,
      });
      if (duplicatePayment) {
        await transaction.rollback();
        return { http: 409, body: { success: false, message: 'This payment is already linked to another order.' } };
      }
    }

    // 4. Razorpay must have collected exactly what the order costs
    const expectedPaise = toPaise(order.totalAmount);
    if (Number.isFinite(paidPaise) && paidPaise > 0 && paidPaise !== expectedPaise) {
      await order.update({
        isFraudFlagged: true,
        statusTimeline: {
          ...parseTimeline(order.statusTimeline),
          paymentMismatchNote: `Payment ${gatewayPaymentId} was for Rs ${paidPaise / 100} but the order total is Rs ${expectedPaise / 100}. Not confirmed automatically.`,
        },
      }, { transaction });
      await transaction.commit();
      console.error(`[payment] Amount mismatch on order ${order.orderNumber}: paid ${paidPaise} paise, expected ${expectedPaise} paise`);
      return { http: 409, body: { success: false, code: 'AMOUNT_MISMATCH', message: 'The amount paid does not match the order total. Our team will contact you.' } };
    }

    const nowIso = new Date().toISOString();
    if (gatewayMethod) timeline.gatewayMethod = gatewayMethod;

    // 5. Money arrived for an order the customer had already cancelled: keep it cancelled, flag the refund
    if (order.status === 'CANCELLED') {
      await order.update({
        paymentStatus: 'PAID',
        razorpay_payment_id: gatewayPaymentId,
        razorpay_signature: signature || null,
        paymentGatewayRef: order.paymentGatewayRef || gatewayPaymentId,
        statusTimeline: {
          ...timeline,
          PAID: nowIso,
          refundStatus: 'PENDING_MANUAL',
          refundNote: `Payment ${gatewayPaymentId} arrived after this order was cancelled. Move the order to Refunded to send the money back.`,
        },
      }, { transaction });
      await transaction.commit();
      return { http: 200, body: { success: false, status: 'CANCELLED', paymentStatus: 'PAID', code: 'ORDER_CANCELLED', order: { ...publicOrderState(order), paymentStatus: 'PAID' }, message: 'This order was cancelled before the payment arrived. The amount will be refunded.' } };
    }

    // 6. Lock stock rows in a fixed order (prevents deadlocks) and check availability
    const sortedItems = [...order.items].sort((a, b) => {
      if (a.productId !== b.productId) return a.productId - b.productId;
      return (a.variantId || 0) - (b.variantId || 0);
    });

    const lockedStock = {};
    let isInventoryValid = true;

    if (!order.inventoryProcessed) {
      for (const item of sortedItems) {
        if (item.variantId) {
          const variant = await ProductVariant.findOne({ where: { id: item.variantId }, lock: transaction.LOCK.UPDATE, transaction });
          if (!variant || variant.stock < item.quantity) isInventoryValid = false;
          lockedStock[`v_${item.variantId}`] = variant;
        } else {
          const product = await Product.findOne({ where: { id: item.productId }, lock: transaction.LOCK.UPDATE, transaction });
          if (!product || product.stock < item.quantity) isInventoryValid = false;
          lockedStock[`p_${item.productId}`] = product;
        }
      }
    }

    if (!isInventoryValid) {
      // Sold out between checkout and payment: keep the payment on record and refund it
      await order.update({
        status: 'PAYMENT_RECEIVED_STOCK_FAILED',
        paymentStatus: 'PAID',
        razorpay_payment_id: gatewayPaymentId,
        razorpay_signature: signature || null,
        paymentGatewayRef: order.paymentGatewayRef || gatewayPaymentId,
        inventoryProcessed: false,
        statusTimeline: { ...timeline, PAID: nowIso, PAYMENT_RECEIVED_STOCK_FAILED: nowIso },
      }, { transaction });
      await transaction.commit();

      initiateIdempotentRefund(order.id, gatewayPaymentId, parseFloat(order.totalAmount)).catch(console.error);

      return {
        http: 200,
        body: {
          success: false,
          status: 'PAYMENT_RECEIVED_STOCK_FAILED',
          code: 'STOCK_FAILED',
          order: { ...publicOrderState(order), status: 'PAYMENT_RECEIVED_STOCK_FAILED', paymentStatus: 'PAID' },
          message: 'One or more items sold out while you were paying. Your payment is being refunded in full.',
        },
      };
    }

    // 7. Deduct stock exactly once
    if (!order.inventoryProcessed) {
      for (const item of sortedItems) {
        if (item.variantId && lockedStock[`v_${item.variantId}`]) {
          await lockedStock[`v_${item.variantId}`].decrement('stock', { by: item.quantity, transaction });
          const parentProduct = await Product.findOne({ where: { id: item.productId }, lock: transaction.LOCK.UPDATE, transaction });
          if (parentProduct) await parentProduct.decrement('stock', { by: item.quantity, transaction });
        } else if (lockedStock[`p_${item.productId}`]) {
          await lockedStock[`p_${item.productId}`].decrement('stock', { by: item.quantity, transaction });
        }

        await InventoryMovementLog.create({
          productId: item.productId,
          variantId: item.variantId || null,
          orderId: order.id,
          quantity: -item.quantity,
          type: 'ORDER_DEDUCTION',
          reason: `razorpay payment confirmation (${source}): ${gatewayPaymentId}`,
        }, { transaction });
      }
    }

    const paidTimeline = {
      ...timeline,
      PAID: nowIso,
      CONFIRMED: timeline.CONFIRMED || nowIso,
      PENDING: timeline.PENDING || (order.createdAt ? new Date(order.createdAt).toISOString() : nowIso),
    };
    delete paidTimeline.lastPaymentError;
    delete paidTimeline.lastPaymentFailedAt;

    await order.update({
      status: 'PAID',
      paymentStatus: 'PAID',
      razorpay_payment_id: gatewayPaymentId,
      razorpay_signature: signature || null,
      paymentGatewayRef: order.paymentGatewayRef || gatewayPaymentId,
      inventoryProcessed: true,
      statusTimeline: paidTimeline,
    }, { transaction });

    // Clear the server-side cart (a Buy Now order never touched it)
    const isBuyNowOrder = Boolean(order.notes && order.notes.includes('[BUY_NOW]'));
    const cartWhere = (!isBuyNowOrder && order.customerId) ? { customerId: order.customerId } : ((!isBuyNowOrder && order.sessionId) ? { sessionId: order.sessionId } : null);
    if (cartWhere) {
      const userCart = await Cart.findOne({ where: cartWhere, transaction });
      if (userCart) await CartItem.destroy({ where: { cartId: userCart.id }, transaction });
    }

    // A coupon is counted as used once the payment is confirmed (COD orders are counted at placement)
    if (order.couponId) {
      await Coupon.increment('usageCount', { by: 1, where: { id: order.couponId }, transaction });
    }

    await transaction.commit();

    // Post-commit side effects must never undo a confirmed payment
    checkAndNotifyLowStock(sortedItems).catch(console.error);
    Order.findByPk(order.id, {
      include: [
        { model: OrderItem, as: 'items' },
        { model: Customer, as: 'customer', attributes: ['id', 'name', 'email'] },
      ],
    }).then((fullOrder) => {
      if (fullOrder) {
        sendOrderStatusNotification(fullOrder, 'PAID').catch((err) => console.error('[paymentController] Error sending order paid email:', err.message));
      }
    }).catch((err) => console.error('[paymentController] Error fetching full order for email notification:', err.message));

    return { http: 200, body: { success: true, status: 'PAID', paymentStatus: 'PAID', order: { ...publicOrderState(order), status: 'PAID', paymentStatus: 'PAID' } } };
  } catch (err) {
    if (transaction && !transaction.finished) {
      try { await transaction.rollback(); } catch (rbErr) { console.error('[processConfirmedPayment] Rollback error:', rbErr.message); }
    }
    console.error('[processConfirmedPayment] Error:', err);
    if (transaction && transaction.finished === 'commit') {
      return { http: 200, body: { success: true, status: 'PAID', paymentStatus: 'PAID' } };
    }
    return { http: 500, body: { success: false, message: 'We could not record your payment just now. If money was deducted it is safe; please retry in a moment.' } };
  }
};

// Looks at Razorpay itself: used when the browser never told us the outcome
// (closed tab, UPI app switch) so a paid order is never left waiting.
const reconcileWithGateway = async (order) => {
  if (!order.razorpay_order_id) return null;
  const gateway = resolver.getGateway('INR');
  const gatewayOrder = await gateway.fetchOrder(order.razorpay_order_id);
  if (!gatewayOrder || gatewayOrder.status !== 'paid') return null;
  const payment = await gateway.fetchCapturedPayment(order.razorpay_order_id);
  if (!payment) return null;
  return processConfirmedPayment({
    orderQuery: { id: order.id },
    gatewayPaymentId: payment.id,
    gatewayMethod: payment.method,
    signature: null,
    paidPaise: Number(payment.amount),
    source: 'reconcile',
  });
};

// Start (or resume) the online payment of an order. Calling it again for the same
// unpaid order re-opens the SAME Razorpay order instead of creating a second one.
const initiatePayment = async (req, res) => {
  try {
    const { orderId } = req.body || {};
    if (!orderId) {
      return res.status(400).json({ success: false, message: 'orderId is required' });
    }

    let order = await Order.findOne({
      where: { id: orderId },
      include: [{ model: Customer, as: 'customer', attributes: ['id', 'name', 'email', 'phone'], required: false }],
    });
    if (!order || !canAccessOrder(req, order)) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    if (order.status === 'PENDING_PAYMENT' && order.paymentStatus !== 'PAID' && (Date.now() - new Date(order.createdAt).getTime()) >= EXPIRY_WINDOW_MS) {
      await expireUnpaidOrders({ force: true });
      order = await Order.findOne({
        where: { id: orderId },
        include: [{ model: Customer, as: 'customer', attributes: ['id', 'name', 'email', 'phone'], required: false }],
      });
    }

    if (isCodOrder(order)) {
      return res.status(400).json({ success: false, code: 'COD_ORDER', message: 'This is a Cash on Delivery order. Nothing needs to be paid online.' });
    }
    if (order.paymentStatus === 'PAID' || order.status === 'PAID') {
      return res.json({ success: true, alreadyPaid: true, order: publicOrderState(order), message: 'This order is already paid.' });
    }
    if (order.status === 'EXPIRED') {
      return res.status(410).json({ success: false, code: 'ORDER_EXPIRED', message: 'This order expired because the payment was not completed in time. Please place it again from your cart.' });
    }
    if (order.status !== 'PENDING_PAYMENT') {
      return res.status(400).json({ success: false, code: 'NOT_PAYABLE', message: `This order is ${String(order.status).toLowerCase().replace(/_/g, ' ')} and cannot be paid for.` });
    }

    const gateway = resolver.getGateway('INR');
    const amountPaise = toPaise(order.totalAmount);
    let razorpayOrderId = null;

    if (order.razorpay_order_id) {
      const existing = await gateway.fetchOrder(order.razorpay_order_id);
      if (existing && existing.status === 'paid') {
        // Paid already (the browser never reported back): settle it now instead of charging twice
        const settled = await reconcileWithGateway(order);
        if (settled && settled.body?.success) {
          return res.json({ success: true, alreadyPaid: true, order: settled.body.order, message: 'Your payment was already received.' });
        }
      } else if (existing && Number(existing.amount) === amountPaise && ['created', 'attempted'].includes(existing.status)) {
        razorpayOrderId = existing.id;
      }
    }

    if (!razorpayOrderId) {
      const gatewayOrder = await gateway.createOrder({
        amount: parseFloat(order.totalAmount),
        currency: 'INR',
        receipt: order.orderNumber,
        orderId: order.id,
      });
      razorpayOrderId = gatewayOrder.gatewayRef;
      await order.update({ razorpay_order_id: razorpayOrderId, paymentGatewayRef: razorpayOrderId });
      console.log(`[initiatePayment] Razorpay order ${razorpayOrderId} created for ${order.orderNumber} (${amountPaise} paise)`);
    }

    const shippingAddr = (() => {
      let addr = order.shippingAddress;
      if (typeof addr === 'string') { try { addr = JSON.parse(addr); } catch (e) { addr = {}; } }
      return addr || {};
    })();

    res.json({
      success: true,
      gateway: 'razorpay',
      key: process.env.RAZORPAY_KEY_ID?.trim(),
      amount: amountPaise,
      currency: 'INR',
      name: process.env.STORE_NAME || 'ANR Hospital Garments',
      description: `Payment for Order ${order.orderNumber}`,
      order_id: razorpayOrderId,
      orderId: order.id,
      orderNumber: order.orderNumber,
      prefill: {
        name: shippingAddr.name || order.customer?.name || '',
        email: shippingAddr.email || order.customer?.email || '',
        contact: String(shippingAddr.phone || order.customer?.phone || '').replace(/[^\d+]/g, ''),
      },
    });
  } catch (err) {
    console.error('[initiatePayment] Error:', err.message);
    res.status(err.status || 500).json({
      success: false,
      ...(err.code ? { code: err.code } : {}),
      message: err.status ? err.message : 'We could not start the online payment. Please try again in a moment.',
    });
  }
};

// Called by the browser with what Razorpay Checkout returned after a successful payment
const verifyPayment = async (req, res) => {
  try {
    const { orderId, razorpayPaymentId, razorpayOrderId, razorpaySignature } = req.body || {};
    if (!orderId) {
      return res.status(400).json({ success: false, message: 'orderId is required for payment verification' });
    }

    const order = await Order.findOne({ where: { id: orderId } });
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    if (!razorpayPaymentId || !razorpayOrderId || !razorpaySignature) {
      return res.status(400).json({ success: false, message: 'razorpayPaymentId, razorpayOrderId, and razorpaySignature are all required' });
    }

    const gateway = resolver.getGateway('INR');
    if (!gateway.isConfigured()) {
      return res.status(503).json({ success: false, code: 'PAYMENT_GATEWAY_NOT_CONFIGURED', message: 'Online payments are not configured on the server.' });
    }

    // The signature proves Razorpay took a payment for THIS Razorpay order id...
    if (!gateway.verifyPaymentSignature(razorpayOrderId, razorpayPaymentId, razorpaySignature)) {
      return res.status(400).json({ success: false, code: 'INVALID_SIGNATURE', message: 'Payment verification failed. Your order has not been marked as paid.' });
    }

    // ...and this ties that Razorpay order to our order
    if (order.razorpay_order_id !== razorpayOrderId) {
      const gatewayOrder = await gateway.fetchOrder(razorpayOrderId);
      const belongsHere = gatewayOrder && (gatewayOrder.receipt === order.orderNumber || String(gatewayOrder.notes?.orderId || '') === String(order.id));
      if (!belongsHere) {
        return res.status(400).json({ success: false, code: 'ORDER_MISMATCH', message: 'This payment does not belong to this order.' });
      }
    }

    const payment = await Promise.race([
      gateway.fetchPayment(razorpayPaymentId).catch(() => null),
      new Promise(resolve => setTimeout(resolve, 1500, null)),
    ]);
    const result = await processConfirmedPayment({
      gatewayMethod: payment?.raw?.method,
      orderQuery: { id: order.id },
      gatewayPaymentId: razorpayPaymentId,
      signature: razorpaySignature,
      paidPaise: NaN,
      source: 'checkout',
    });
    return res.status(result.http).json(result.body);
  } catch (err) {
    console.error('[verifyPayment] Error:', err.message);
    res.status(500).json({ success: false, message: 'We could not verify the payment just now. Please check your order in a minute before paying again.' });
  }
};

// Lets the storefront ask "did my payment go through?" after the Razorpay window closed
const getPaymentStatus = async (req, res) => {
  try {
    const orderId = req.body?.orderId || req.params?.orderId;
    if (!orderId) return res.status(400).json({ success: false, message: 'orderId is required' });

    let order = await Order.findOne({ where: { id: orderId } });
    if (!order || !canAccessOrder(req, order)) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    if (order.status === 'PENDING_PAYMENT' && order.paymentStatus !== 'PAID' && (Date.now() - new Date(order.createdAt).getTime()) >= EXPIRY_WINDOW_MS) {
      await expireUnpaidOrders({ force: true });
      order = await Order.findOne({ where: { id: orderId } });
    }

    if (order.paymentStatus !== 'PAID' && ['PENDING_PAYMENT', 'EXPIRED'].includes(order.status) && order.razorpay_order_id) {
      try {
        const settled = await reconcileWithGateway(order);
        if (settled) order = await Order.findOne({ where: { id: orderId } });
      } catch (reconcileErr) {
        console.warn('[getPaymentStatus] Reconcile skipped:', reconcileErr.message);
      }
    }

    const timeline = parseTimeline(order.statusTimeline);
    res.json({
      success: true,
      order: publicOrderState(order),
      paid: order.paymentStatus === 'PAID',
      canRetry: order.status === 'PENDING_PAYMENT' && order.paymentStatus !== 'PAID' && !isCodOrder(order),
      lastPaymentError: timeline.lastPaymentError || null,
    });
  } catch (err) {
    console.error('[getPaymentStatus] Error:', err.message);
    res.status(500).json({ success: false, message: 'Could not check the payment status right now.' });
  }
};

// Razorpay server-to-server webhook. Mounted with a RAW body parser (see app.js) because
// the signature covers the exact bytes Razorpay sent.
const handleRazorpayWebhook = async (req, res) => {
  try {
    if (!process.env.RAZORPAY_WEBHOOK_SECRET?.trim()) {
      console.error('[razorpayWebhook] RAZORPAY_WEBHOOK_SECRET is not set: webhook rejected');
      return res.status(503).json({ success: false, message: 'Webhook secret is not configured on the server' });
    }

    const rawBody = Buffer.isBuffer(req.body) ? req.body : (typeof req.body === 'string' ? req.body : null);
    if (!rawBody) {
      console.error('[razorpayWebhook] Raw body unavailable: the webhook route must be mounted before express.json()');
      return res.status(500).json({ success: false, message: 'Webhook body could not be read' });
    }

    const signature = req.headers['x-razorpay-signature'] || '';
    const gateway = resolver.getGateway('INR');
    if (!(await gateway.verifySignature(rawBody, signature))) {
      return res.status(400).json({ success: false, message: 'Razorpay webhook signature verification failed' });
    }

    let event;
    try {
      event = JSON.parse(rawBody.toString('utf8'));
    } catch (parseErr) {
      return res.status(400).json({ success: false, message: 'Webhook body is not valid JSON' });
    }

    const type = String(event?.event || '');
    const payment = event?.payload?.payment?.entity || null;
    const gatewayOrderEntity = event?.payload?.order?.entity || null;

    // Find our order: by Razorpay order id first, then by what we wrote into the order notes / receipt
    const findOrder = async () => {
      const razorpayOrderId = payment?.order_id || gatewayOrderEntity?.id;
      if (razorpayOrderId) {
        const byRef = await Order.findOne({ where: { razorpay_order_id: razorpayOrderId } });
        if (byRef) return byRef;
      }
      const noteOrderId = payment?.notes?.orderId || gatewayOrderEntity?.notes?.orderId;
      if (noteOrderId && /^\d+$/.test(String(noteOrderId))) {
        const byNote = await Order.findByPk(Number(noteOrderId));
        if (byNote) return byNote;
      }
      const receipt = gatewayOrderEntity?.receipt || payment?.notes?.orderNumber;
      if (receipt) return Order.findOne({ where: { orderNumber: String(receipt) } });
      return null;
    };

    if (type === 'payment.captured' || type === 'order.paid') {
      if (!payment || payment.status !== 'captured') {
        return res.json({ success: true, message: 'Payment not captured yet, ignored' });
      }
      const order = await findOrder();
      if (!order) {
        console.warn(`[razorpayWebhook] ${type}: no order found for payment ${payment.id}`);
        return res.json({ success: true, message: 'No matching order, ignored' });
      }
      const result = await processConfirmedPayment({
        orderQuery: { id: order.id },
        gatewayPaymentId: payment.id,
        gatewayMethod: payment.method,
        signature: null,
        paidPaise: Number(payment.amount),
        source: 'webhook',
      });
      // A 5xx makes Razorpay retry later; everything else is final and acknowledged
      return res.status(result.http >= 500 ? 500 : 200).json({ success: result.http < 500, status: result.body?.status || null });
    }

    if (type === 'payment.failed') {
      const order = await findOrder();
      if (order && order.status === 'PENDING_PAYMENT' && order.paymentStatus !== 'PAID') {
        await order.update({
          statusTimeline: {
            ...parseTimeline(order.statusTimeline),
            lastPaymentError: payment?.error_description || 'The payment attempt failed.',
            lastPaymentFailedAt: new Date().toISOString(),
          },
        });
      }
      return res.json({ success: true, message: 'Failure recorded' });
    }

    if (type === 'refund.processed') {
      const refund = event?.payload?.refund?.entity || null;
      const paymentId = refund?.payment_id || payment?.id;
      const order = paymentId ? await Order.findOne({ where: { razorpay_payment_id: paymentId } }) : null;
      if (order && order.paymentStatus !== 'REFUNDED') {
        const refundTimeline = parseTimeline(order.statusTimeline);
        refundTimeline.refundStatus = 'COMPLETED';
        refundTimeline.refundGatewayRef = refund?.id || paymentId;
        if (refund?.amount) refundTimeline.refundAmount = refund.amount / 100;
        await order.update({ paymentStatus: 'REFUNDED', statusTimeline: refundTimeline });
      }
      return res.json({ success: true, message: 'Refund recorded' });
    }

    return res.json({ success: true, message: `Event ${type || 'unknown'} ignored` });
  } catch (err) {
    console.error('[razorpayWebhook] Error:', err.message);
    res.status(500).json({ success: false, message: 'Webhook processing failed' });
  }
};

// GET Admin revenue grouped by currency and gateway
const getPaymentSummary = async (req, res) => {
  try {
    const summary = await Order.findAll({
      where: { paymentStatus: 'PAID' },
      attributes: [
        'currency',
        [sequelize.fn('SUM', sequelize.col('totalAmount')), 'totalRevenue'],
        [sequelize.fn('COUNT', sequelize.col('id')), 'transactionCount']
      ],
      group: ['currency'],
      raw: true
    });

    const refundedSummary = await Order.findAll({
      where: { status: 'REFUNDED' },
      attributes: [
        'currency',
        [sequelize.fn('SUM', sequelize.col('totalAmount')), 'totalRefunded']
      ],
      group: ['currency'],
      raw: true
    });

    // Fetch details of recent transactions (including paid and refunded transactions)
    const { search } = req.query;
    const paymentWhere = {
      [Op.or]: [
        { paymentMethod: { [Op.like]: '%COD%' } },
        { paymentMethod: { [Op.like]: '%Cash on Delivery%' } },
        { paymentStatus: { [Op.in]: ['PAID', 'REFUNDED', 'PARTIALLY_REFUNDED', 'FAILED'] } },
        { status: { [Op.in]: ['PAID', 'REFUNDED', 'PAYMENT_RECEIVED_STOCK_FAILED'] } }
      ]
    };

    if (search && search.trim()) {
      const q = search.trim();
      paymentWhere[Op.and] = [
        {
          [Op.or]: [
            { orderNumber: { [Op.like]: `%${q}%` } },
            { id: { [Op.like]: `%${q}%` } },
            { paymentGatewayRef: { [Op.like]: `%${q}%` } },
            { razorpay_payment_id: { [Op.like]: `%${q}%` } }
          ]
        }
      ];
    }

    const recentPayments = await Order.findAll({
      where: paymentWhere,
      order: [['createdAt', 'DESC']],
      attributes: ['id','orderNumber','totalAmount','currency','paymentMethod','razorpay_payment_id',
        'paymentGatewayRef','paymentStatus','status','createdAt','courierName','awbCode','shipmentStatus','inventoryProcessed','deliveredAt','statusTimeline'],
      include: [
        { model: Customer, as: 'customer', attributes: ['id', 'name', 'email'] }
      ]
    });

    const orderIds = recentPayments.filter(p => isCod(p.paymentMethod)).map(p => p.id);
    const receipts = new Map((await CodReceipt.findAll({ attributes:["orderId","amount","collectedAt","collectedBy"], where:{orderId:orderIds}, raw:true })).map(r => [r.orderId,r]));
    const events = new Map();
    for (const event of await CodEvent.findAll({ where:{orderId:orderIds, action:['collect','refund','fail','retry','return','verify']}, order:[['id','ASC']], raw:true })) {
      const history = events.get(event.orderId) || {};
      const key = ['collect','refund'].includes(event.action) ? event.action : 'delivery';
      history[key] = { ...parseTimeline(event.details), action:event.action, actor:event.actor, recordedAt:event.createdAt };
      events.set(event.orderId,history);
    }
    res.json({
      success: true,
      summary: summary.map(item => ({
        currency: item.currency,
        totalRevenue: parseFloat(item.totalRevenue || 0),
        transactionCount: parseInt(item.transactionCount || 0),
        gateway: 'All'
      })),
      refundedSummary: refundedSummary.map(item => ({
        currency: item.currency,
        totalRefunded: parseFloat(item.totalRefunded || 0)
      })),
      payments: recentPayments.map(p => ({
        id: p.id,
        orderNo: p.orderNumber,
        amount: parseFloat(p.totalAmount),
        currency: p.currency,
        method: p.paymentMethod,
        gatewayMethod: parseTimeline(p.statusTimeline).gatewayMethod || null,
        cod: isCod(p.paymentMethod),
        receipt: receipts.get(p.id) || null,
        events:events.get(p.id) || {},
        deliveryStage:deliveryStage(p), courierName:p.courierName, awb:p.awbCode,
        inventoryProcessed:p.inventoryProcessed, deliveredAt:p.deliveredAt || parseTimeline(p.statusTimeline).DELIVERED || null,
        ref: p.razorpay_payment_id || p.paymentGatewayRef || 'N/A',
        status: p.paymentStatus || p.status,
        paymentStatus: p.paymentStatus,
        orderStatus: p.status,
        customerName: p.customer?.name || 'Guest / Customer',
        customerEmail: p.customer?.email || 'N/A',
        date: p.createdAt
      }))
    });
  } catch (err) {
    console.error('[getPaymentSummary] Error:', err.message);
    res.status(500).json({ success: false, message: err.message });
  }
};

// In-memory cache for IP country lookups
const ipCountryCache = new Map();

// Geolocation auto-detection & country restriction handler
const detectGeoLocation = async (req, res) => {
  try {
    const overrideGeo = req.query.geo ? String(req.query.geo).toUpperCase() : null;
    const cfCountry = req.headers['cf-ipcountry'] ? String(req.headers['cf-ipcountry']).toUpperCase() : null;
    const xCountry = req.headers['x-appengine-country'] || req.headers['x-country-code'] || req.headers['cloudfront-viewer-country'];

    let countryCode = overrideGeo || cfCountry || (xCountry ? String(xCountry).toUpperCase() : null);

    // Extract client IP (handle comma-separated proxies)
    const rawIp = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '';
    const clientIp = rawIp.split(',')[0].trim().replace(/^::ffff:/, '');

    if (!countryCode) {
      const isLocalOrPrivate = !clientIp ||
        clientIp === '127.0.0.1' ||
        clientIp === '::1' ||
        clientIp === 'localhost' ||
        clientIp.startsWith('10.') ||
        clientIp.startsWith('192.168.') ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(clientIp);

      if (isLocalOrPrivate) {
        countryCode = 'IN'; // Local development default
      } else if (ipCountryCache.has(clientIp)) {
        countryCode = ipCountryCache.get(clientIp);
      } else {
        try {
          const geoRes = await axios.get(`http://ip-api.com/json/${clientIp}?fields=countryCode`, { timeout: 1500 });
          if (geoRes.data?.countryCode) {
            countryCode = String(geoRes.data.countryCode).toUpperCase();
            ipCountryCache.set(clientIp, countryCode);
          }
        } catch {
          countryCode = 'IN';
        }
      }
    }

    if (!countryCode) {
      countryCode = 'IN';
    }

    return res.json({
      success: true,
      countryCode: 'IN',
      countryName: 'India',
      currency: 'INR',
      gateway: 'razorpay',
      isAllowed: true
    });
  } catch (err) {
    console.error('[detectGeoLocation] Error:', err.message);
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = {
  detectGeoLocation,
  initiatePayment,
  handleRazorpayWebhook,
  getPaymentSummary,
  verifyPayment,
  getPaymentStatus,
  processConfirmedPayment,
  verifyRazorpayPayment: verifyPayment, // Backward compatibility alias
};


