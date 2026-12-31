const { couponBase, couponReason, couponDiscount, couponUsageWhere } = require('../services/couponRules');
'use strict';
const { sequelize, Order, OrderItem, Product, ProductVariant, Customer, Coupon, Cart, CartItem, InventoryMovementLog, SiteSetting, Category, SubCategory } = require('../models');
const { Op } = require('sequelize');
const { v4: uuidv4 } = require('uuid');
const { sendOrderStatusNotification } = require('../services/emailService');
const { toAbsoluteUrl } = require('../utils/imageUrl');
const { validatePhoneNumber } = require('../utils/phoneValidation');
const { expireUnpaidOrders } = require('../services/orderExpiryService');
const shiprocket = require('../services/ShiprocketService');

// ── Shared order rules (one definition, used by lists, counts, stats and updates) ──
const COD_METHODS = ['COD', 'Cash on Delivery', 'Cash on Delivery (COD)'];
const NEW_ORDER_STATUSES = ['PENDING', 'PENDING_PAYMENT', 'PAID', 'PAYMENT_RECEIVED_STOCK_FAILED'];
const ADMIN_SETTABLE_STATUSES = ['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED', 'REFUNDED'];
const TERMINAL_STATUSES = ['CANCELLED', 'REFUNDED'];
const PAYMENT_STATUSES = ['UNPAID', 'PAID', 'PARTIAL', 'REFUNDED'];

const { isCod: isCodMethod, paymentError, deliveryStage, requireValue } = require('../services/cod');
const CodEvent = require('../models/CodEvent');

// A "real" order: paid, placed as COD, or already moved into fulfilment.
// Abandoned online checkouts (PENDING_PAYMENT + UNPAID) are left out.
const validOrderConditions = () => [
  { paymentStatus: { [Op.in]: ['PAID', 'REFUNDED', 'PARTIALLY_REFUNDED'] } },
  { paymentMethod: { [Op.in]: COD_METHODS } },
  { paymentMethod: { [Op.like]: '%COD%' } },
  { status: { [Op.in]: ['PAID', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'OUT_FOR_DELIVERY', 'REFUNDED', 'CANCELLED'] } },
];

// Refunded, cancelled, expired and stock-failed orders never count as revenue.
const revenueCondition = () => ({
  [Op.and]: [
    { status: { [Op.notIn]: ['REFUNDED', 'CANCELLED', 'EXPIRED', 'PAYMENT_RECEIVED_STOCK_FAILED'] } },
    { paymentStatus: 'PAID' },
  ],
});

// ── Server-side pricing ──────────────────────────────────────────────────────
const DEFAULT_EMBROIDERY_PRICES = { namePrice: 199, logoPrice: 100, bundlePrice: 299, bottomPrice: 199, fullBundlePrice: 598 };

const parseJsonDeep = (value) => {
  let out = value;
  while (typeof out === 'string') {
    try { const parsed = JSON.parse(out); if (parsed === out) break; out = parsed; } catch (e) { break; }
  }
  return out;
};

const { hasCustomization, customerCancelUntil } = require('../services/orderPolicy');

const loadEmbroideryPrices = async (transaction) => {
  let saved = {};
  try {
    const setting = await SiteSetting.findOne({ where: { key: 'embroidery' }, transaction });
    const parsed = setting ? parseJsonDeep(setting.value) : null;
    if (parsed && typeof parsed === 'object') saved = parsed;
  } catch (e) {
    saved = {};
  }
  const pick = (key) => Number(saved[key]) || DEFAULT_EMBROIDERY_PRICES[key];
  return {
    namePrice: pick('namePrice'),
    logoPrice: pick('logoPrice'),
    bundlePrice: pick('bundlePrice'),
    bottomPrice: pick('bottomPrice'),
    fullBundlePrice: Number(saved.fullBundlePrice) || (pick('bundlePrice') + pick('bottomPrice')),
  };
};

// Mirrors the storefront embroidery studio so the customer is charged exactly what
// was shown, but worked out here from the saved Admin prices, never from the request.
const embroideryCharge = (rawEmbroidery, prices) => {
  const emb = parseJsonDeep(rawEmbroidery);
  if (!emb || typeof emb !== 'object') return 0;
  if (emb.scope === 'bundle') return prices.bundlePrice;
  if (emb.scope === 'bottom') return prices.bottomPrice;
  const hasIcon = Boolean(emb.enableIcon && (emb.selectedIconId || emb.customLogoUrl));
  const hasBottom = Boolean(emb.enableBottom && String(emb.bottomText || '').trim());
  if ((emb.isFullBundle || emb.packageType === 'full_bundle') && hasIcon && hasBottom) {
    return prices.fullBundlePrice;
  }
  let total = hasIcon ? prices.bundlePrice : prices.namePrice;
  if (hasBottom) total += prices.bottomPrice;
  return total;
};

const roundMoney = (value) => Math.round(Number(value || 0) * 100) / 100;

// A cancelled / refunded order must not stay booked with the courier. Best effort, after
// the order itself is saved: a Shiprocket hiccup never blocks the cancellation.
const cancelCourierBooking = (order) => {
  if (!order || !order.shiprocketOrderId) return;
  let shiprocket;
  try { shiprocket = require('../services/ShiprocketService'); } catch (e) { return; }
  if (!shiprocket.isConfigured()) return;
  shiprocket.cancelOrder(order.shiprocketOrderId)
    .then(() => Order.update({ shipmentStatus: 'CANCELLED' }, { where: { id: order.id } }))
    .catch((err) => {
      console.error(`[orderController] Could not cancel Shiprocket order ${order.shiprocketOrderId}:`, err.message);
      return Order.update({ shipmentStatus: 'CANCEL_FAILED' }, { where: { id: order.id } });
    })
    .catch(() => {});
};

const orderItemInclude = {
  model: OrderItem,
  as: 'items',
  required: false,
  include: [
    {
      model: ProductVariant,
      as: 'variant',
      attributes: ['id', 'sku', 'image', 'attributes', 'gstRate'],
      required: false
    },
    {
      model: Product,
      as: 'product',
      attributes: ['id', 'name', 'sku', 'images', 'defaultProductImage', 'slug', 'categoryId', 'gstRate', 'gstType'],
      required: false,
      include: [
        { model: Category, as: 'category', attributes: ['id', 'name'], required: false },
        { model: SubCategory, as: 'subcategory', attributes: ['id', 'name'], required: false },
        { model: ProductVariant, as: 'variants', attributes: ['id', 'sku', 'image', 'attributes', 'gstRate'], required: false }
      ]
    }
  ]
};

const formatOrder = (order, req) => {
  if (!order) return order;
  const json = typeof order.toJSON === 'function' ? order.toJSON() : { ...order };
  if (typeof json.statusTimeline === 'string') json.statusTimeline = JSON.parse(json.statusTimeline);
  json.customerCancelUntil = json.status === 'PENDING_PAYMENT' ? null : customerCancelUntil(json);
  if (Array.isArray(json.items)) {
    json.items = json.items.map(item => {
      // Resolve proper GST rate and type for item
      item.gstRate = item.gstRate || item.variant?.gstRate || item.product?.gstRate || (json.taxRate !== undefined && json.taxRate !== null ? `${json.taxRate}%` : '0%');
      item.gstType = item.gstType || item.product?.gstType || 'inclusive';

      // Prioritize variant-specific image
      let variantImg = item.variant?.image || item.variantImage || null;

      // Fallback: If variant not directly attached but product has variants, match by variantId or selectedVariant
      if (!variantImg && item.product?.variants && Array.isArray(item.product.variants)) {
        const found = item.product.variants.find(v => {
          if (item.variantId && v.id === item.variantId) return true;
          if (v.image && item.selectedVariant && typeof item.selectedVariant === 'object') {
            try {
              const sv = typeof v.attributes === 'string' ? JSON.parse(v.attributes) : v.attributes;
              return JSON.stringify(sv) === JSON.stringify(item.selectedVariant);
            } catch (e) {
              return false;
            }
          }
          return false;
        });
        if (found?.image) variantImg = found.image;
        if (!item.gstRate && found?.gstRate) item.gstRate = found.gstRate;
      }

      // Default product fallback image
      const productImg = item.productImage || item.image || item.product?.defaultProductImage || (Array.isArray(item.product?.images) ? item.product.images[0] : null);

      const resolvedDisplayImg = variantImg || productImg || '';

      if (item.variant?.image) item.variant.image = toAbsoluteUrl(item.variant.image, req);
      if (item.variantImage) item.variantImage = toAbsoluteUrl(item.variantImage, req);
      if (item.productImage) item.productImage = toAbsoluteUrl(item.productImage, req);
      if (item.image) item.image = toAbsoluteUrl(item.image, req);

      item.displayImage = toAbsoluteUrl(resolvedDisplayImg, req);

      if (variantImg) {
        item.variantImage = toAbsoluteUrl(variantImg, req);
        item.image = toAbsoluteUrl(variantImg, req);
        item.productImage = toAbsoluteUrl(variantImg, req);
      }

      // Format & normalize custom embroidery details
      let emb = item.embroidery;
      if (!emb && item.selectedVariant) {
        let sv = item.selectedVariant;
        while (typeof sv === 'string') {
          try { const p = JSON.parse(sv); if (p === sv) break; sv = p; } catch (e) { break; }
        }
        if (sv && typeof sv === 'object') {
          emb = sv.customEmbroidery || sv.embroidery || null;
        }
      }
      while (typeof emb === 'string') {
        try {
          const parsed = JSON.parse(emb);
          if (parsed === emb) break;
          emb = parsed;
        } catch (e) {
          break;
        }
      }
      if (emb && typeof emb === 'object') {
        if (emb.logoUrl) {
          emb.logoUrl = toAbsoluteUrl(emb.logoUrl, req);
        }
        item.embroidery = emb;
      }

      return item;
    });
  }

  return json;
};

const getAll = async (req, res) => {
  try {
    await expireUnpaidOrders();
    const { page = 1, limit = 20, status, customerId, search } = req.query;
    const { Op } = require('sequelize');

    const where = {};
    const conditions = [];
    const term = String(search || '').trim();

    const validOrderList = validOrderConditions();

    if (status) {
      if (status === 'CANCELLATION_REQUESTS') {
        conditions.push({ 'statusTimeline.cancellation.state': 'PENDING' });
      } else if (status === 'PENDING' || status === 'New Orders') {
        conditions.push({ [Op.or]: validOrderList });
        conditions.push({ status: { [Op.in]: NEW_ORDER_STATUSES } });
      } else {
        where.status = status;
      }
    } else if (!term) {
      // A search looks through every order, so support can also find an abandoned checkout
      conditions.push({ [Op.or]: validOrderList });
    }

    if (customerId) where.customerId = customerId;
    if (term) {
      const like = { [Op.like]: `%${term}%` };
      const matchedCustomers = await Customer.findAll({
        where: { [Op.or]: [{ name: like }, { email: like }, { phone: like }] },
        attributes: ['id'],
        limit: 500,
        raw: true,
      });
      const searchOr = [
        { orderNumber: like },
        { id: like },
        // Guest orders carry the buyer's name and phone only in the shipping address
        sequelize.where(sequelize.cast(sequelize.col('Order.shippingAddress'), 'CHAR'), like),
      ];
      if (matchedCustomers.length > 0) {
        searchOr.push({ customerId: { [Op.in]: matchedCustomers.map(c => c.id) } });
      }
      conditions.push({ [Op.or]: searchOr });
    }
    if (conditions.length > 0) where[Op.and] = conditions;

    const p = Math.max(1, parseInt(page, 10) || 1);
    const l = Math.max(1, parseInt(limit, 10) || 20);

    const { count, rows } = await Order.findAndCountAll({
      where,
      distinct: true,
      limit: l,
      offset: (p - 1) * l,
      order: [['createdAt', 'DESC'],['id','DESC']],
      include: [
        { model: Customer, as: 'customer', attributes: ['id', 'name', 'email', 'phone'], required: false },
        orderItemInclude,
      ],
    });
    const formattedOrders = rows.map(o => formatOrder(o, req));
    res.json({ success: true, orders: formattedOrders, total: count, page: p, limit: l, totalPages: Math.ceil(count / l) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const getMyOrders = async (req, res) => {
  try {
    await expireUnpaidOrders();
    const { Op } = require('sequelize');

    const orders = await Order.findAll({
      where: {
        customerId: req.customer.id,
        [Op.or]: [
          { paymentStatus: 'PAID' },
          { paymentMethod: 'Cash on Delivery (COD)' },
          { paymentMethod: 'COD' },
          // PENDING_PAYMENT stays visible so the customer can finish paying for it
          // (it turns EXPIRED, and disappears from this list, after 15 minutes)
          { status: { [Op.in]: ['PENDING_PAYMENT', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'REFUNDED', 'CANCELLED'] } }
        ]
      },
      order: [['createdAt', 'DESC']],
      include: [
        orderItemInclude,
      ],
    });
    const formattedOrders = orders.map(o => formatOrder(o, req));
    res.json({ success: true, orders: formattedOrders });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const getMyOrderById = async (req, res) => {
  try {
    await expireUnpaidOrders();
    const order = await Order.findOne({
      where: { id: req.params.id, customerId: req.customer.id },
      include: [
        orderItemInclude,
        { model: Coupon, as: 'coupon' },
      ],
    });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    res.json({ success: true, order: formatOrder(order, req) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const getOne = async (req, res) => {
  try {
    const order = await Order.findOne({
      where: { id: req.params.id },
      include: [
        { model: Customer, as: 'customer', attributes: ['id', 'name', 'email', 'phone'] },
        orderItemInclude,
        { model: Coupon, as: 'coupon' },
      ],
    });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    res.json({ success: true, order: formatOrder(order, req) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const trackOrder = async (req, res) => {
  try {
    const { identifier } = req.params;
    const isNum = !isNaN(identifier) && !isNaN(parseInt(identifier, 10)) && String(parseInt(identifier, 10)) === String(identifier).trim();

    const whereClause = isNum
      ? { [Op.or]: [{ id: parseInt(identifier, 10) }, { orderNumber: identifier }] }
      : { orderNumber: identifier };

    const order = await Order.findOne({
      where: whereClause,
      include: [
        { model: Customer, as: 'customer', attributes: ['id', 'name', 'email', 'phone'] },
        orderItemInclude,
        { model: Coupon, as: 'coupon' },
      ],
    });

    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

    // IDOR Protection: Verify ownership or access credentials
    const reqSessionId = req.cookies?.sessionId || req.headers['x-session-id'];
    const isCustomerOwner = req.customer && order.customerId && req.customer.id === order.customerId;
    const isGuestSessionOwner = order.sessionId && reqSessionId && order.sessionId === reqSessionId;
    const isAdmin = Boolean(req.admin);

    if (isNum) {
      if (!isCustomerOwner && !isGuestSessionOwner && !isAdmin) {
        return res.status(404).json({ success: false, message: 'Order not found' });
      }
    } else {
      if (order.customerId && !isCustomerOwner && !isGuestSessionOwner && !isAdmin) {
        const qEmail = (req.query.email || '').trim().toLowerCase();
        const qPhone = (req.query.phone || '').trim().replace(/[^0-9]/g, '');
        const orderPhone = (order.shippingAddress?.phone || '').replace(/[^0-9]/g, '');
        const orderEmail = (order.customer?.email || order.billingAddress?.email || '').trim().toLowerCase();

        const matchesContact = (qEmail && qEmail === orderEmail) || (qPhone && orderPhone && orderPhone.endsWith(qPhone.slice(-10)));
        if (!matchesContact) {
          return res.status(404).json({ success: false, message: 'Order not found' });
        }
      }
    }

    res.json({ success: true, order: formatOrder(order, req) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const placeOrder = async (req, res) => {
  console.log('[placeOrder] --- Place Order Triggered ---');
  console.log('[placeOrder] Customer authenticated:', req.customer ? `Yes (ID: ${req.customer.id})` : 'No (Guest)');
  console.log('[placeOrder] Header x-session-id:', req.headers['x-session-id']);
  await expireUnpaidOrders();
  const transaction = await sequelize.transaction();
  try {
    // 1. Force session lock wait timeout to protect against locking bottlenecks
    await sequelize.query('SET SESSION innodb_lock_wait_timeout = 5', { transaction });

    const { shippingAddress, billingAddress, paymentMethod, couponCode, isBuyNow, buyNowItem } = req.body;

    // An order that cannot be delivered or called about is no use to anyone, and the
    // courier booking would refuse it later. Reject it before any stock is touched.
    const addr = shippingAddress && typeof shippingAddress === 'object' ? shippingAddress : null;
    const addrPhone = String(addr?.phone || '').replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
    const addrPincode = String(addr?.pincode || addr?.zip || addr?.postalCode || '').trim();
    let addressProblem = '';
    if (!addr || !String(addr.name || '').trim()) addressProblem = 'Please enter the name for delivery.';
    else if (!/^[6-9]\d{9}$/.test(addrPhone)) addressProblem = 'Please enter a valid 10-digit mobile number.';
    else if (!String(addr.line1 || addr.address || addr.addressLine || addr.street || '').trim()) addressProblem = 'Please enter the delivery address.';
    else if (!String(addr.city || '').trim() || !String(addr.state || '').trim()) addressProblem = 'Please enter the city and state.';
    else if (!/^[1-9]\d{5}$/.test(addrPincode)) addressProblem = 'Please enter a valid 6-digit PIN code.';
    if (addressProblem) {
      await transaction.rollback();
      return res.status(400).json({ success: false, message: addressProblem });
    }

    const isCod = isCodMethod(paymentMethod);
    const embroideryPrices = await loadEmbroideryPrices(transaction);

    // 2. Fetch server-side cart or process isolated Buy Now item
    let cart = null;
    let itemsToLock = [];

    if (isBuyNow && buyNowItem && buyNowItem.productId) {
      const p = await Product.findOne({ where: { id: buyNowItem.productId, isActive: true }, transaction });
      if (!p) {
        await transaction.rollback();
        return res.status(404).json({ success: false, message: 'Selected product is no longer available' });
      }
      let v = null;
      if (buyNowItem.variantId) {
        v = await ProductVariant.findOne({ where: { id: buyNowItem.variantId, productId: p.id }, transaction });
        if (!v) {
          await transaction.rollback();
          return res.status(404).json({ success: false, message: 'Selected product variant is no longer available' });
        }
      }
      const itemPrice = v && Number(v.price) > 0 ? parseFloat(v.price) : parseFloat(p.price);
      // The unit price is always worked out here (catalogue price + embroidery add-on).
      // A price sent by the browser is never trusted.
      const resolvedBuyNowPrice = roundMoney(itemPrice + embroideryCharge(buyNowItem.embroidery, embroideryPrices));
      itemsToLock = [{
        productId: p.id,
        variantId: v ? v.id : null,
        quantity: Math.max(1, parseInt(buyNowItem.quantity, 10) || 1),
        price: resolvedBuyNowPrice,
        name: p.name,
        image: v?.image || p.defaultProductImage || (Array.isArray(p.images) ? p.images[0] : '') || '',
        selectedVariant: v?.attributes || buyNowItem.selectedVariant || {},
        embroidery: buyNowItem.embroidery || null
      }];
    } else {
      let cartWhere = {};
      if (req.customer && req.customer.id) {
        cartWhere = { customerId: req.customer.id };
      } else {
        const sessionId = req.cookies?.sessionId || req.headers['x-session-id'];
        if (!sessionId) {
          await transaction.rollback();
          return res.status(400).json({ success: false, message: 'Cart session is missing' });
        }
        cartWhere = { sessionId };
      }

      cart = await Cart.findOne({
        where: cartWhere,
        include: [{
          model: CartItem,
          as: 'items',
          include: [
            { model: Product, as: 'product' },
            { model: ProductVariant, as: 'variant', required: false }
          ]
        }],
        transaction
      });

      if (!cart || !cart.items || cart.items.length === 0) {
        await transaction.rollback();
        return res.status(400).json({ success: false, message: 'Cart is empty' });
      }

      itemsToLock = cart.items.map((item, idx) => {
        let matchingReqItem = null;
        if (Array.isArray(req.body.items)) {
          if (req.body.items[idx] && Number(req.body.items[idx].productId || req.body.items[idx].id) === Number(item.productId)) {
            matchingReqItem = req.body.items[idx];
          } else {
            matchingReqItem = req.body.items.find(ri => Number(ri.productId || ri.id) === Number(item.productId));
          }
        }
        const resolvedEmbroidery = item.embroidery || matchingReqItem?.embroidery || null;
        // Current catalogue price (variant price when it has one, else the product price)
        // plus the embroidery add-on. Prices sent by the browser are ignored.
        const variantPrice = item.variantId && Number(item.variant?.price) > 0 ? parseFloat(item.variant.price) : null;
        const productPrice = Number(item.product?.price) > 0 ? parseFloat(item.product.price) : null;
        const basePrice = variantPrice ?? productPrice ?? parseFloat(item.priceAtAdd);
        const resolvedPrice = roundMoney(basePrice + embroideryCharge(resolvedEmbroidery, embroideryPrices));

        return {
          productId: item.productId,
          variantId: item.variantId || null,
          quantity: item.quantity,
          price: resolvedPrice,
          name: item.product?.name || 'Product',
          image: item.variant?.image || item.variantImage || item.image || item.product?.defaultProductImage || item.product?.images?.[0] || '',
          selectedVariant: item.selectedVariant || {},
          embroidery: resolvedEmbroidery
        };
      });
    }

    const requestedItems = Array.isArray(req.body.items) ? req.body.items : [];
    if (isCod && (itemsToLock.some(hasCustomization) || requestedItems.some(hasCustomization))) {
      await transaction.rollback();
      return res.status(400).json({ success: false, message: 'Customized embroidery orders require online payment.' });
    }

    itemsToLock.sort((a, b) => {
      if (a.productId !== b.productId) return a.productId - b.productId;
      return (a.variantId || 0) - (b.variantId || 0);
    });

    // 4. Lock products/variants inside transaction
    const outOfStockItems = [];
    const lockedStock = {};
    const requestedStock = new Map();

    for (const item of itemsToLock) {
      let currentStock = 0;
      if (item.variantId) {
        const variant = await ProductVariant.findOne({
          where: { id: item.variantId },
          lock: transaction.LOCK.UPDATE,
          transaction
        });
        if (!variant) {
          await transaction.rollback();
          return res.status(404).json({ success: false, message: `Product variant ${item.variantId} not found` });
        }
        currentStock = variant.stock;
        lockedStock[`v_${item.variantId}`] = variant;
        if (variant.image) {
          item.image = variant.image;
        }
        // If cart item didn't carry variant attributes, fill from the locked variant record
        if (!item.selectedVariant || Object.keys(item.selectedVariant).length === 0) {
          item.selectedVariant = variant.attributes || {};
        }
      } else {
        const product = await Product.findOne({
          where: { id: item.productId },
          lock: transaction.LOCK.UPDATE,
          transaction
        });
        if (!product) {
          await transaction.rollback();
          return res.status(404).json({ success: false, message: `Product ${item.productId} not found` });
        }
        currentStock = product.stock;
        lockedStock[`p_${item.productId}`] = product;
      }

      const key = item.variantId ? 'v' + item.variantId : 'p' + item.productId;
      const required = (requestedStock.get(key) || 0) + Number(item.quantity);
      requestedStock.set(key, required);
      if (currentStock < required) {
        outOfStockItems.push({
          productId: item.productId,
          productName: item.name,
          availableStock: currentStock,
          requestedQty: required
        });
      }
    }

    // 5. If stock validation fails, rollback and return CHECKOUT_STOCK_CHANGED
    if (outOfStockItems.length > 0) {
      await transaction.rollback();
      return res.status(409).json({
        success: false,
        code: 'CHECKOUT_STOCK_CHANGED',
        items: outOfStockItems
      });
    }

    // 6. Calculate amounts
    let subtotal = itemsToLock.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    let discountAmount = 0;
    let base = { amount: subtotal, productIds: null };
    let couponId = null;
    let couponFreeShipping = false;

    if (couponCode) {
      const coupon = await Coupon.findOne({ where: { code: String(couponCode).trim().toUpperCase(), isActive: true }, transaction });
      if (coupon && itemsToLock.reduce((n, i) => n + Number(i.quantity), 0) >= (coupon.minQuantity || 1) && !couponReason(coupon, subtotal)) {
        // Check per-person redemption limit
        const customerId = req.customer?.id || req.user?.id || req.user?.customerId || null;
        let limitExceeded = false;
        if (coupon.usageLimit !== null && coupon.usageLimit !== undefined && Number(coupon.usageLimit) > 0 && customerId) {
          // Only real redemptions count: abandoned online checkouts do not use up the coupon
          const priorUsageCount = await Order.count({
            where: couponUsageWhere(customerId, coupon.id),
            transaction
          });
          if (priorUsageCount >= Number(coupon.usageLimit)) limitExceeded = true;
        }

        base = couponBase(coupon, subtotal, itemsToLock);
        if (!limitExceeded && base.productIds?.length !== 0) {
          couponId = coupon.id;
          discountAmount = couponDiscount(coupon, base.amount);
          couponFreeShipping = coupon.type === 'FREE_SHIPPING';
          // COD orders are final at placement. Online orders are counted when the
          // payment is confirmed (paymentController), not for every unpaid attempt.
          if (isCod) await coupon.increment('usageCount', { transaction });
        }
      }
    }

    if (couponCode && !couponId) {
      await transaction.rollback();
      return res.status(400).json({ success: false, message: 'Coupon no longer applies. Review your cart or remove the code.' });
    }

    // Live Shiprocket courier rate calculation (defaults to lowest-rate courier, falls back to ₹99)
    let shippingAmount = subtotal > 0 ? 99 : 0;
    let selectedCourierName = null;
    const deliveryPin = String(shippingAddress?.pincode || '').replace(/\D/g, '');
    if (subtotal > 0 && /^\d{6}$/.test(deliveryPin) && shiprocket.isConfigured()) {
      try {
        const productIds = [...new Set(itemsToLock.map((i) => i.productId).filter(Boolean))];
        const shippingProducts = productIds.length > 0
          ? await Product.findAll({
              where: { id: productIds },
              attributes: ['id', 'weight'],
              transaction,
            })
          : [];
        const weightMap = new Map(shippingProducts.map((p) => [p.id, Number(p.weight)]));
        const fallbackUnitWeight = shiprocket.getConfig().weightKg || 0.4;
        const totalWeight = itemsToLock.reduce((sum, item) => {
          const qty = Number(item.quantity) || 1;
          const pw = weightMap.get(item.productId);
          const unitWeight = Number.isFinite(pw) && pw > 0 ? pw : fallbackUnitWeight;
          return sum + unitWeight * qty;
        }, 0);
        const weight = Math.round(Math.max(0.1, totalWeight || fallbackUnitWeight) * 100) / 100;
        const svc = await shiprocket.checkServiceability({ deliveryPincode: deliveryPin, cod: isCod, weight });
        const couriers = Array.isArray(svc?.couriers)
          ? [...svc.couriers].sort((a, b) => (Number(a.rate) || 9999) - (Number(b.rate) || 9999))
          : [];
        if (couriers.length > 0) {
          const requestedId = req.body?.selectedCourierId;
          const chosen = requestedId
            ? (couriers.find((c) => String(c.id) === String(requestedId)) || couriers[0])
            : couriers[0];
          const rateNum = Number(chosen?.rate);
          if (Number.isFinite(rateNum) && rateNum > 0) {
            shippingAmount = Math.round(rateNum);
            selectedCourierName = chosen.name || null;
          }
        }
      } catch (svcErr) {
        // Fallback to standard ₹99 if Shiprocket rate lookup fails transiently
      }
    }
    const totalDiscount = discountAmount;
    const taxableSubtotal = Math.max(0, subtotal - totalDiscount);

    // Calculate tax per item using configured product / variant gstRate and gstType
    let taxAmount = 0;
    let exclusiveTaxAmount = 0;
    let weightedTaxSum = 0;
    for (const item of itemsToLock) {
      const itemLineTotal = item.price * item.quantity;
      const eligible = !base.productIds || base.productIds.includes(Number(item.productId));
      const itemDiscount = eligible && base.amount > 0 ? (totalDiscount * itemLineTotal) / base.amount : 0;
      const itemTaxable = Math.max(0, itemLineTotal - itemDiscount);

      const variantRec = item.variantId ? lockedStock[`v_${item.variantId}`] : null;
      const productRec = lockedStock[`p_${item.productId}`];
      const rawGst = variantRec?.gstRate ?? productRec?.gstRate ?? '0%';
      const parsedRate = parseFloat(String(rawGst).replace(/[^0-9.]/g, ''));
      const itemGstRate = !isNaN(parsedRate) ? parsedRate : 0;
      const isExclusive = String(productRec?.gstType || 'inclusive').toLowerCase() === 'exclusive';

      const itemTax = isExclusive
        ? Math.round((itemTaxable * itemGstRate) / 100)
        : Math.round((itemTaxable * itemGstRate) / (100 + itemGstRate));
      taxAmount += itemTax;
      if (isExclusive) exclusiveTaxAmount += itemTax;
      weightedTaxSum += itemGstRate * itemLineTotal;
    }

    const taxRate = subtotal > 0 ? Math.round((weightedTaxSum / subtotal) * 10) / 10 : 0;
    const totalAmount = Math.round(taxableSubtotal + shippingAmount + exclusiveTaxAmount);
    const paymentConfig = await SiteSetting.findOne({ where: { key: 'payment' }, transaction });
    const problem = paymentError(parseJsonDeep(paymentConfig?.value) || {}, isCod, totalAmount);
    if (problem) {
      await transaction.rollback();
      return res.status(400).json({ success: false, message: problem });
    }
    const resolvedPaymentMethod = isCod ? 'Cash on Delivery (COD)' : 'Razorpay Secure Online';

    // 7. Create Order record (INR only)
    const order = await Order.create({
      orderNumber: `ANR${uuidv4().replace(/-/g, '').slice(0, 8).toUpperCase()}`,
      customerId: req.customer ? req.customer.id : null,
      sessionId: req.customer ? null : (cart ? cart.sessionId : (req.cookies?.sessionId || req.headers['x-session-id'])),
      couponId,
      status: isCod ? 'CONFIRMED' : 'PENDING_PAYMENT',
      paymentStatus: 'UNPAID',
      paymentMethod: resolvedPaymentMethod,
      subtotal,
      discountAmount,
      couponDiscount: discountAmount,
      shippingAmount,
      ...(selectedCourierName ? { courierName: selectedCourierName } : {}),
      taxAmount,
      taxRate,
      totalAmount,
      currency: 'INR',
      shippingAddress,
      billingAddress: billingAddress || shippingAddress,
      notes: (isBuyNow ? '[BUY_NOW] ' : '') + (req.body.notes || ''),
      inventoryProcessed: isCod,
      statusTimeline: isCod
        ? { PENDING: new Date().toISOString(), CONFIRMED: new Date().toISOString() }
        : { PENDING_PAYMENT: new Date().toISOString(), PENDING: new Date().toISOString() }
    }, { transaction });

    // 8. Snap order items
    const orderItemsPayload = itemsToLock.map(item => {
      const variantRec = item.variantId ? lockedStock[`v_${item.variantId}`] : null;
      const productRec = lockedStock[`p_${item.productId}`];
      const unitPrice = item.price;
      const totalPrice = Math.round((unitPrice * item.quantity) * 100) / 100;
      const itemGst = item.gstRate || variantRec?.gstRate || productRec?.gstRate || '0%';
      return {
        orderId: order.id,
        productId: item.productId,
        variantId: item.variantId,
        productName: item.name,
        productImage: item.image,
        quantity: item.quantity,
        unitPrice,
        totalPrice,
        gstRate: itemGst,
        embroidery: (() => {
          let e = item.embroidery;
          while (typeof e === 'string') {
            try { const p = JSON.parse(e); if (p === e) break; e = p; } catch (err) { break; }
          }
          return (e && typeof e === 'object') ? e : null;
        })(),
        selectedVariant: (() => {
          let sv = item.selectedVariant;
          if (typeof sv === 'string') {
            try { sv = JSON.parse(sv); } catch (e) { sv = null; }
          }
          const baseSv = (sv && typeof sv === 'object' && Object.keys(sv).length > 0) ? sv : {};
          if (item.embroidery) {
            return {
              ...baseSv,
              customEmbroidery: item.embroidery
            };
          }
          return Object.keys(baseSv).length > 0 ? baseSv : null;
        })()
      };
    });

    for (const snapItem of orderItemsPayload) {
      await OrderItem.create(snapItem, { transaction });
    }

    // 9. Process stock deduction immediately upon order placement ONLY for COD orders.
    // Online orders (Razorpay) process stock deduction upon payment confirmation in paymentController.
    if (isCod) {
      for (const item of itemsToLock) {
        if (item.variantId) {
          const varObj = lockedStock[`v_${item.variantId}`];
          if (varObj) {
            await varObj.decrement('stock', { by: item.quantity, transaction });
          }
          const parentProduct = await Product.findOne({
            where: { id: item.productId },
            lock: transaction.LOCK.UPDATE,
            transaction
          });
          if (parentProduct) {
            await parentProduct.decrement('stock', { by: item.quantity, transaction });
          }
        } else {
          const prodObj = lockedStock[`p_${item.productId}`];
          if (prodObj) {
            await prodObj.decrement('stock', { by: item.quantity, transaction });
          }
        }

        // Log movement
        await InventoryMovementLog.create({
          productId: item.productId,
          variantId: item.variantId || null,
          orderId: order.id,
          quantity: -item.quantity,
          type: 'ORDER_DEDUCTION',
          reason: `COD Order placement: ${order.orderNumber}`
        }, { transaction });
      }

      await order.update({ inventoryProcessed: true }, { transaction });

      // Clear server-side cart items for COD orders (unless Buy Now)
      if (!isBuyNow && cart) {
        await CartItem.destroy({ where: { cartId: cart.id }, transaction });
      }
    }

    await transaction.commit();



    // Send email notification for new order (only for COD orders; online payment orders receive confirmation email after payment completes)
    if (isCod) {
      Order.findByPk(order.id, {
        include: [
          { model: OrderItem, as: 'items' },
          { model: Customer, as: 'customer', attributes: ['id', 'name', 'email'] }
        ]
      }).then(fullOrder => {
        if (fullOrder) {
          sendOrderStatusNotification(fullOrder, 'CONFIRMED').catch(err => console.error('[orderController] Error sending placeOrder notification email:', err.message));
        }
      }).catch(err => console.error('[orderController] Error fetching full order for email notification:', err.message));
    }

    res.status(201).json({
      success: true,
      order: {
        ...order.toJSON(),
        items: orderItemsPayload
      }
    });
  } catch (err) {
    if (transaction && !transaction.finished) {
      try { await transaction.rollback(); } catch (rbErr) {}
    }
    res.status(500).json({ success: false, message: err.message });
  }
};

// PAID = paid online and not yet picked up by the team: cancelling it refunds the payment


/**
 * Shared helper: restocks order line items inside an active DB transaction.
 */
const restockOrderItems = async (order, reason, transaction, verifiedReturn = false) => {
  const sortedItems = [...(order.items || [])].sort((a, b) => {
    if (a.productId !== b.productId) return a.productId - b.productId;
    return (a.variantId || 0) - (b.variantId || 0);
  });

  for (const item of sortedItems) {
    if (item.variantId) {
      const variant = await ProductVariant.findOne({
        where: { id: item.variantId },
        lock: transaction.LOCK.UPDATE,
        transaction
      });
      if (verifiedReturn) requireValue(variant && Number(variant.productId) === Number(item.productId), 'Cannot restore missing or changed variant.');
      if (variant) {
        await variant.increment('stock', { by: item.quantity, transaction });
      }
    }

    const product = await Product.findOne({
      where: { id: item.productId },
      lock: transaction.LOCK.UPDATE,
      transaction
    });
    if (verifiedReturn) requireValue(product, 'Cannot restore missing product.');
    if (product) {
      await product.increment('stock', { by: item.quantity, transaction });
    }

    await InventoryMovementLog.create({
      productId: item.productId,
      variantId: item.variantId || null,
      orderId: order.id,
      quantity: item.quantity,
      type: verifiedReturn ? 'RETURN_RESTOCK' : 'ORDER_CANCEL_RESTOCK',
      reason,
    }, { transaction });
  }

  order.inventoryProcessed = false;
  return sortedItems;
};

/**
 * Shared helper: gives back the coupon redemption a cancelled / refunded order had used.
 * Only orders that were counted in the first place (COD, or paid online) are released.
 */
const releaseCouponUsage = async (order, transaction) => {
  if (!order.couponId) return;
  const wasCounted = isCodMethod(order.paymentMethod) || ['PAID', 'REFUNDED'].includes(order.paymentStatus);
  if (!wasCounted) return;
  await Coupon.decrement('usageCount', {
    by: 1,
    where: { id: order.couponId, usageCount: { [Op.gt]: 0 } },
    transaction,
  });
};

/**
 * Customer self-service pre-shipment cancellation.
 */
const cancelMyOrder = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    await sequelize.query('SET SESSION innodb_lock_wait_timeout = 5', { transaction });

    const { id } = req.params;
    const review = Boolean(req.admin);
    let reason = (req.body?.reason && String(req.body.reason).trim()) || 'Customer requested pre-shipment cancellation';

    const order = await Order.findOne({
      where: review ? { id } : { id, customerId: req.customer.id },
      include: [{ model: OrderItem, as: 'items' }],
      lock: transaction.LOCK.UPDATE,
      transaction,
    });

    if (!order) {
      await transaction.rollback();
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const history = typeof order.statusTimeline === 'string' ? JSON.parse(order.statusTimeline) : { ...order.statusTimeline };
    const request = history.cancellation;
    if (!review && (!customerCancelUntil(order) || order.status === 'PENDING_PAYMENT')) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        message: 'Only orders without embroidery can be cancelled within 24 hours and before dispatch.',
      });
    }

    if (!review) {
      const cancellation = { state: 'PENDING', reason: reason.slice(0, 500), requestedAt: new Date().toISOString() };
      await order.update({ statusTimeline: { ...history, cancellation } }, { transaction });
      await transaction.commit();
      return res.json({ success: true, cancellation, message: 'Cancellation requested. Awaiting approval.' });
    }
    const { decision } = req.body;
    const remarks = String(req.body.remarks || '').trim().slice(0, 500);
    if (request?.state !== 'PENDING' || !['APPROVED', 'REJECTED'].includes(decision) ||
        (decision === 'REJECTED' && !remarks)) {
      await transaction.rollback();
      return res.status(409).json({ message: 'Check the pending request and provide a reason for rejection.' });
    }
    history.cancellation = { ...request, state: decision, remarks, reviewedBy: req.admin.id, reviewedAt: new Date().toISOString() };
    if (decision === 'REJECTED') {
      await order.update({ statusTimeline: { ...history } }, { transaction });
      await transaction.commit();
      Customer.findByPk(order.customerId).then(customer=>{
        if (customer?.email) return require('../services/emailService').sendCancellationDecision(customer.email,order.orderNumber,remarks);
      }).catch(err=>console.error('Cancellation notification failed',err.message));
      return res.json({ success: true, message: 'Cancellation declined.' });
    }
    const snapshot = { ...order.toJSON(), statusTimeline: { ...history, cancellation: null } };
    if (!customerCancelUntil(snapshot, Date.parse(request.requestedAt))) {
      await transaction.rollback();
      return res.status(409).json({ message: 'Order is no longer eligible for cancellation.' });
    }
    reason = request.reason;
    const wasProcessed = order.inventoryProcessed === true;
    if (wasProcessed) {
      await restockOrderItems(order, `Customer pre-shipment cancellation: ${reason}`, transaction);
    }
    await releaseCouponUsage(order, transaction);

    let currentTimeline = order.statusTimeline || {};
    if (typeof currentTimeline === 'string') {
      try { currentTimeline = JSON.parse(currentTimeline); } catch (e) { currentTimeline = {}; }
    }

    const updatedTimeline = {
      ...currentTimeline,
      cancellation: history.cancellation,
      CANCELLED: new Date().toISOString(),
      cancellationReason: reason,
    };

    let resolvedPaymentStatus = order.paymentStatus;
    const isPaidOnline = order.paymentStatus === 'PAID';
    const paymentId = order.razorpay_payment_id || order.razorpay_order_id || order.paymentGatewayRef;
    const refundAmount = parseFloat(order.totalAmount || 0);

    if (isPaidOnline) updatedTimeline.refundStatus = 'PENDING_MANUAL';
    if (isPaidOnline && !isCodMethod(order.paymentMethod) && paymentId && refundAmount > 0) {
      try {
        const gatewayResolver = require('../services/paymentGatewayResolver');
        const gateway = gatewayResolver.getGateway(order.currency || 'INR');
        const refundResult = await gateway.refund(paymentId, refundAmount);
        if (refundResult.success) {
          resolvedPaymentStatus = 'REFUNDED';
          updatedTimeline.refundStatus = 'COMPLETED';
          updatedTimeline.refundGatewayRef = refundResult.gatewayRef || paymentId;
          updatedTimeline.refundAmount = refundResult.amount || refundAmount;
        } else {
          updatedTimeline.refundStatus = 'PENDING_MANUAL';
        }
      } catch (refundErr) {
        console.error('[cancelMyOrder] Gateway refund error:', refundErr.message);
        updatedTimeline.refundStatus = 'PENDING_MANUAL';
      }
    }

    await order.update({
      status: 'CANCELLED',
      paymentStatus: resolvedPaymentStatus,
      inventoryProcessed: order.inventoryProcessed,
      statusTimeline: updatedTimeline,
    }, { transaction });

    await transaction.commit();

    cancelCourierBooking(order);

    Order.findByPk(order.id, {
      include: [
        { model: OrderItem, as: 'items' },
        { model: Customer, as: 'customer', attributes: ['id', 'name', 'email'] },
      ],
    }).then((fullOrder) => {
      if (fullOrder) {
        sendOrderStatusNotification(fullOrder, 'CANCELLED').catch((err) =>
          console.error('[orderController] Error sending cancel email:', err.message)
        );
      }
    }).catch(console.error);

    res.json({
      success: true,
      order,
      message: 'Order cancelled prior to dispatch successfully.',
    });
  } catch (err) {
    if (transaction && !transaction.finished) {
      try { await transaction.rollback(); } catch (rbErr) {}
    }
    res.status(500).json({ success: false, message: err.message });
  }
};

// Admin status update: handles restocking when order is cancelled or refunded
const updateStatus = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    await sequelize.query('SET SESSION innodb_lock_wait_timeout = 5', { transaction });
    const status = String(req.body?.status || '').trim().toUpperCase();
    const paymentStatus = PAYMENT_STATUSES.includes(String(req.body?.paymentStatus || '').toUpperCase())
      ? String(req.body.paymentStatus).toUpperCase()
      : null;

    if (!ADMIN_SETTABLE_STATUSES.includes(status)) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        message: `Invalid order status. Allowed: ${ADMIN_SETTABLE_STATUSES.join(', ')}`,
      });
    }

    const order = await Order.findOne({
      where: { id: req.params.id },
      include: [{ model: OrderItem, as: 'items' }],
      lock: transaction.LOCK.UPDATE,
      transaction
    });

    if (!order) {
      await transaction.rollback();
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const history = typeof order.statusTimeline === 'string' ? JSON.parse(order.statusTimeline) : order.statusTimeline;
    if (history?.cancellation?.state === 'PENDING') {
      await transaction.rollback();
      return res.status(409).json({ message: 'Review the cancellation request first.' });
    }
    const previousStatus = order.status;
    const previousProcessed = order.inventoryProcessed;
    const isCodOrder = isCodMethod(order.paymentMethod);
    if (isCodOrder && (deliveryStage(order) === 'RTO' ||
        (['SHIPPED','OUT_FOR_DELIVERY'].includes(previousStatus) &&
         ![previousStatus, 'DELIVERED', ...(previousStatus === 'SHIPPED' ? ['OUT_FOR_DELIVERY'] : [])].includes(status)))) {
      await transaction.rollback();
      return res.status(409).json({ success:false, message:'Manage failed deliveries and returns under Payments → Cash on delivery.' });
    }
    if (isCodOrder && status === 'REFUNDED') {
      const reference = typeof req.body.refundReference === 'string' ? req.body.refundReference.trim() : '';
      if (previousStatus !== 'DELIVERED' || order.paymentStatus !== 'PAID' || !reference || reference.length > 100 ||
          req.body.manualRefund !== true || Number(req.body.amount) !== Number(order.totalAmount)) {
        await transaction.rollback();
        return res.status(409).json({ success:false, message:'Confirm the completed COD refund and reference in Payments.' });
      }
      await CodEvent.create({ orderId:order.id, action:'refund', actor:(req.admin.name || req.admin.email || 'Admin') + ' (#' + req.admin.id + ')',
        details:{ reference, amount:order.totalAmount } }, { transaction });
    }
    if (isCodOrder && ((previousStatus === 'DELIVERED' && !['DELIVERED', 'REFUNDED'].includes(status)) ||
        (status === 'REFUNDED' && order.paymentStatus !== 'PAID'))) {
      await transaction.rollback();
      return res.status(400).json({ success: false, message: 'Delivered COD orders can only be refunded after collection.' });
    }

    // A cancelled order whose online payment was never returned (the automatic refund
    // failed, or the money arrived after the cancellation) may still move to Refunded.
    const isRefundOfCancelledPaidOrder = previousStatus === 'CANCELLED' && status === 'REFUNDED' && order.paymentStatus === 'PAID';

    // Cancelled and refunded orders are closed: their stock is already back on the shelf,
    // so they must not slide back into packing / dispatch.
    if (TERMINAL_STATUSES.includes(previousStatus) && status !== previousStatus && !isRefundOfCancelledPaidOrder) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        message: `This order is already ${previousStatus.toLowerCase()} and cannot be moved to another status.`,
      });
    }

    if (status === 'CANCELLED' && previousStatus !== 'CANCELLED') {
      if (previousStatus === 'DELIVERED') {
        await transaction.rollback();
        return res.status(400).json({ success: false, message: 'A delivered order cannot be cancelled. Use Refunded instead.' });
      }
      if (order.paymentStatus === 'PAID' && !isCodOrder) {
        await transaction.rollback();
        return res.status(400).json({ success: false, message: 'This order was paid online. Use Refunded so the payment is returned to the customer.' });
      }
    }

    // Put stock back when an order is cancelled or refunded after its stock was deducted
    const isRestockRequired = TERMINAL_STATUSES.includes(status) &&
      !(isCodOrder && status === 'REFUNDED') &&
      previousStatus !== status &&
      previousProcessed === true;

    if (isRestockRequired) {
      await restockOrderItems(
        order,
        `Order ${status.toLowerCase()}. Previous status: ${previousStatus}`,
        transaction
      );
    }

    // Free the coupon redemption this order had used up (once: a cancelled order already gave it back)
    if (TERMINAL_STATUSES.includes(status) && previousStatus !== status && !TERMINAL_STATUSES.includes(previousStatus)) {
      await releaseCouponUsage(order, transaction);
    }

    let currentTimeline = order.statusTimeline || {};
    if (typeof currentTimeline === 'string') {
      try { currentTimeline = JSON.parse(currentTimeline); } catch (e) { currentTimeline = {}; }
    }
    const updatedTimeline = {
      ...currentTimeline,
      [status]: new Date().toISOString()
    };
    if (!updatedTimeline.PENDING) {
      updatedTimeline.PENDING = order.createdAt ? new Date(order.createdAt).toISOString() : new Date().toISOString();
    }

    const isCancelOrRefund = status === 'REFUNDED';
    const isPaidOnline = order.paymentStatus === 'PAID';
    const paymentId = order.razorpay_payment_id || order.razorpay_order_id || order.paymentGatewayRef;
    const refundAmount = parseFloat(order.totalAmount || 0);

    // Only the locked collection endpoint can mark a COD payment paid.
    let resolvedPaymentStatus = isCodOrder ? order.paymentStatus : (paymentStatus || order.paymentStatus);

    // Returning the money. The order only becomes Refunded when the refund really happened:
    // a gateway failure is sent back to the admin instead of being recorded as done.
    const manualRefund = req.body?.manualRefund === true || req.body?.manualRefund === 'true';
    if (isCancelOrRefund && isPaidOnline && order.paymentStatus !== 'REFUNDED') {
      const adminName = req.admin?.name || req.admin?.email || 'admin';
      if (isCodOrder || !paymentId) {
        // Cash was collected at the door: there is no gateway payment to reverse
        resolvedPaymentStatus = 'REFUNDED';
        updatedTimeline.refundStatus = 'MANUAL';
        updatedTimeline.refundAmount = refundAmount;
        updatedTimeline.refundNote = isCodOrder ? 'Full COD refund confirmed.' : `Manual refund recorded by ${adminName}.`;
      } else if (manualRefund) {
        resolvedPaymentStatus = 'REFUNDED';
        updatedTimeline.refundStatus = 'MANUAL';
        updatedTimeline.refundAmount = refundAmount;
        updatedTimeline.refundNote = `Marked as refunded by ${adminName} after refunding ${order.currency || 'INR'} ${refundAmount} outside this panel (Razorpay dashboard / bank transfer).`;
      } else {
        let refundResult = null;
        try {
          const gatewayResolver = require('../services/paymentGatewayResolver');
          const gateway = gatewayResolver.getGateway(order.currency || 'INR');
          refundResult = await gateway.refund(paymentId, refundAmount);
        } catch (refundErr) {
          console.error('[updateStatus] Error executing payment refund:', refundErr.message);
          refundResult = { success: false, status: refundErr.message };
        }

        if (!refundResult || !refundResult.success) {
          await transaction.rollback();
          const reason = String(refundResult?.status || 'the payment gateway did not accept the refund').replace(/[.\s]+$/, '');
          return res.status(502).json({
            success: false,
            code: 'REFUND_FAILED',
            canMarkManually: true,
            message: `Razorpay could not refund this payment: ${reason}. Nothing was changed on the order. Refund it from the Razorpay dashboard, then mark the order as refunded manually.`,
          });
        }

        resolvedPaymentStatus = 'REFUNDED';
        if (refundResult.gatewayPaymentId && !order.razorpay_payment_id) {
          order.razorpay_payment_id = refundResult.gatewayPaymentId;
        }
        updatedTimeline.refundStatus = 'COMPLETED';
        updatedTimeline.refundGatewayRef = refundResult.gatewayRef || paymentId;
        updatedTimeline.refundAmount = refundResult.amount || refundAmount;
        updatedTimeline.refundNote = `100% full refund of ₹${refundAmount} processed successfully via Razorpay (Ref: ${refundResult.gatewayRef || paymentId}).`;

        await InventoryMovementLog.create({
          productId: 0,
          orderId: order.id,
          quantity: 0,
          type: 'REFUND_OOS',
          reason: `Automated 100% full refund of ${order.currency || 'INR'} ${refundAmount} on status transition to ${status} (Gateway Ref: ${refundResult.gatewayRef || paymentId}).`
        }, { transaction });
      }
    }

// Loyalty points removed

    const orderUpdatePayload = {
      status,
      paymentStatus: resolvedPaymentStatus,
      inventoryProcessed: order.inventoryProcessed,
      statusTimeline: updatedTimeline
    };
    if (status === 'DELIVERED' && !order.deliveredAt) {
      orderUpdatePayload.deliveredAt = new Date();
    }

    await order.update(orderUpdatePayload, { transaction });

    await transaction.commit();

    if (TERMINAL_STATUSES.includes(status) && !(isCodOrder && status === 'REFUNDED')) cancelCourierBooking(order);

    // Fetch full order with items and customer details for email notification
    Order.findByPk(order.id, {
      include: [
        { model: OrderItem, as: 'items' },
        { model: Customer, as: 'customer', attributes: ['id', 'name', 'email'] }
      ]
    }).then(fullOrder => {
      if (fullOrder) {
        sendOrderStatusNotification(fullOrder, status).catch(err => console.error('[orderController] Error sending status email:', err.message));
      }
    }).catch(console.error);

    res.json({ success: true, order });
  } catch (err) {
    if (transaction && !transaction.finished) {
      try { await transaction.rollback(); } catch (rbErr) {}
    }
    res.status(500).json({ success: false, message: err.message });
  }
};

const getDashboardStats = async (req, res) => {
  try {
    const today = new Date(); today.setHours(0,0,0,0);
    const thisMonth = new Date(today.getFullYear(), today.getMonth(), 1);

    // Same definition of a real order as the Orders page tabs (getStatusCounts)
    const validOrderWhere = { [Op.or]: validOrderConditions() };

    const [totalOrders, todayOrders, monthOrders, totalCustomers, pendingOrders, deliveredOrders] = await Promise.all([
      Order.count({ where: validOrderWhere }),
      Order.count({ where: { ...validOrderWhere, createdAt: { [Op.gte]: today } } }),
      Order.count({ where: { ...validOrderWhere, createdAt: { [Op.gte]: thisMonth } } }),
      Customer.count(),
      // Matches the "New Orders" tab on the Orders page
      Order.count({ where: { [Op.and]: [validOrderWhere, { status: { [Op.in]: NEW_ORDER_STATUSES } }] } }),
      Order.count({ where: { status: 'DELIVERED' } }),
    ]);

    const stages = await Order.findAll({ attributes:['status',[sequelize.fn('COUNT',sequelize.col('id')),'count']],group:['status'],raw:true });
    const summary = Object.fromEntries(stages.map(row=>[row.status,Number(row.count)]));
    summary.REFUNDS = await Order.count({where:{paymentStatus:'REFUNDED'}});
    summary.CANCELLATION_REQUESTS = await Order.count({where:{'statusTimeline.cancellation.state':'PENDING'}});
    summary.BULK_ENQUIRIES = await require('../models').ContactEnquiry.count({where:require('../services/enquiryScope').scope(true)});
    const totalRevenueINR = parseFloat(await Order.sum('totalAmount', { where: revenueCondition() })) || 0;

    const payload = {
      success: true,
      stats: {
        totalOrders,
        todayOrders,
        monthOrders,
        totalCustomers,
        pendingOrders,
        deliveredOrders, summary,
        totalRevenue: Math.round(totalRevenueINR)
      },
    };

    // Optional ?from=YYYY-MM-DD&to=YYYY-MM-DD&tzOffset=<minutes ahead of UTC>
    // Returns revenue per calendar day (in the caller's timezone) for charts and reports,
    // using the same revenue rule as the total above and with no row cap.
    const dayPattern = /^(\d{4})-(\d{2})-(\d{2})$/;
    const fromMatch = dayPattern.exec(String(req.query.from || ''));
    const toMatch = dayPattern.exec(String(req.query.to || ''));
    if (fromMatch && toMatch) {
      const rawOffset = Number(req.query.tzOffset);
      const offsetMin = Number.isFinite(rawOffset) ? Math.max(-720, Math.min(840, rawOffset)) : 330;
      const offsetMs = offsetMin * 60000;
      const dayStart = (m) => new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 0, 0, 0, 0) - offsetMs);
      const dayEnd = (m) => new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 23, 59, 59, 999) - offsetMs);

      const rangeOrders = await Order.findAll({
        where: {
          [Op.and]: [
            revenueCondition(),
            { createdAt: { [Op.gte]: dayStart(fromMatch), [Op.lte]: dayEnd(toMatch) } },
          ],
        },
        attributes: ['createdAt', 'totalAmount'],
        raw: true,
      });

      const byDay = {};
      let rangeRevenue = 0;
      rangeOrders.forEach((o) => {
        const key = new Date(new Date(o.createdAt).getTime() + offsetMs).toISOString().slice(0, 10);
        const amount = parseFloat(o.totalAmount) || 0;
        if (!byDay[key]) byDay[key] = { date: key, revenue: 0, orders: 0 };
        byDay[key].revenue += amount;
        byDay[key].orders += 1;
        rangeRevenue += amount;
      });

      payload.daily = Object.values(byDay)
        .map((d) => ({ ...d, revenue: roundMoney(d.revenue) }))
        .sort((a, b) => a.date.localeCompare(b.date));
      payload.range = {
        from: fromMatch[0],
        to: toMatch[0],
        revenue: roundMoney(rangeRevenue),
        orders: rangeOrders.length,
      };
    }

    res.json(payload);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const getStatusCounts = async (req, res) => {
  try {
    const validOrderCondition = { [Op.or]: validOrderConditions() };

    const orderCounts = await Order.findAll({
      where: validOrderCondition,
      attributes: ['status', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
      group: ['status'],
      raw: true
    });

    const counts = {
      ALL: 0,
      PENDING: 0,
      CONFIRMED: 0,
      PROCESSING: 0,
      SHIPPED: 0,
      OUT_FOR_DELIVERY: 0,
      DELIVERED: 0,
      CANCELLED: 0,
      REFUNDED: 0
    };

    let totalValidOrders = 0;

    orderCounts.forEach(row => {
      const c = parseInt(row.count, 10) || 0;
      totalValidOrders += c;
      const st = row.status;
      if (NEW_ORDER_STATUSES.includes(st)) {
        counts.PENDING += c;
      } else if (Object.prototype.hasOwnProperty.call(counts, st)) {
        counts[st] += c;
      }
    });

    counts.ALL = totalValidOrders;
    counts.CANCELLATION_REQUESTS = await Order.count({where:{'statusTimeline.cancellation.state':'PENDING'}});

    res.json({ success: true, counts });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};


const uploadEmbroideryLogo = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No logo file provided' });
    }
    // This endpoint is open to shoppers, so the browser's own limits cannot be trusted
    const logoTooBig = req.file.size > 5 * 1024 * 1024;
    const logoWrongType = !/^image\/(png|jpe?g|webp)$/i.test(String(req.file.mimetype || ''));
    if (logoTooBig || logoWrongType) {
      require('fs').promises.unlink(req.file.path).catch(() => {});
      return res.status(400).json({
        success: false,
        message: logoTooBig ? 'Logo must be 5 MB or smaller.' : 'Logo must be a PNG, JPG or WEBP image.',
      });
    }
    const relativePath = `/uploads/embroidery/${req.file.filename}`;
    const absoluteUrl = toAbsoluteUrl(relativePath, req);
    return res.json({
      success: true,
      url: relativePath,
      absoluteUrl,
      fileName: req.file.originalname,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

// ── Shipment-driven updates (Shiprocket API, courier webhook, manual tracking entry) ──
const FULFILMENT_RANK = { PENDING: 0, PAID: 1, CONFIRMED: 1, PROCESSING: 2, SHIPPED: 3, OUT_FOR_DELIVERY: 4, DELIVERED: 5 };
const SHIPMENT_FIELDS = ['shiprocketOrderId', 'shiprocketShipmentId', 'awbCode', 'courierName', 'trackingNumber', 'trackingUrl', 'labelUrl', 'shipmentStatus', 'shippedAt', 'estimatedDelivery'];

/**
 * Saves shipment details on an order and, when `status` is given, moves the order
 * FORWARD to it (SHIPPED → OUT_FOR_DELIVERY → DELIVERED). It never moves an order
 * backwards and never touches a cancelled, refunded, expired or unpaid online order.
 * A delivered Cash on Delivery order becomes PAID, exactly like the manual status change.
 *
 * @returns {Promise<{order: object|null, statusChanged: boolean, blockedReason: string|null}>}
 */
const applyShipmentUpdate = async (orderId, { status = null, fields = {}, timelineNote = null, notify = true } = {}) => {
  const transaction = await sequelize.transaction();
  try {
    const order = await Order.findOne({ where: { id: orderId }, lock: transaction.LOCK.UPDATE, transaction });
    if (!order) {
      await transaction.rollback();
      return { order: null, statusChanged: false, blockedReason: 'Order not found' };
    }

    const payload = {};
    for (const key of SHIPMENT_FIELDS) {
      if (fields[key] !== undefined) payload[key] = fields[key];
    }

    const current = order.status;
    if (deliveryStage(order) === 'RTO' || order.shipmentStatus === 'RETURN_VERIFIED') {
      delete payload.shipmentStatus;
      if (deliveryStage(order) === 'RTO') status = null;
    }
    const isClosed = [...TERMINAL_STATUSES, 'EXPIRED', 'PAYMENT_RECEIVED_STOCK_FAILED'].includes(current);
    const isUnpaidOnline = current === 'PENDING_PAYMENT';
    let statusChanged = false;
    let blockedReason = null;

    let timeline = order.statusTimeline || {};
    if (typeof timeline === 'string') {
      try { timeline = JSON.parse(timeline); } catch (e) { timeline = {}; }
    }
    timeline = { ...timeline };

    if (status) {
      if (isClosed) {
        blockedReason = `Order is ${String(current).toLowerCase().replace(/_/g, ' ')}`;
      } else if (isUnpaidOnline) {
        blockedReason = 'Order is still waiting for its online payment';
      } else if (FULFILMENT_RANK[status] === undefined) {
        blockedReason = `Unsupported shipment status ${status}`;
      } else if ((FULFILMENT_RANK[current] ?? 0) < FULFILMENT_RANK[status]) {
        const nowIso = new Date().toISOString();
        payload.status = status;
        timeline[status] = nowIso;
        // Fill the steps a courier scan skipped so the storefront timeline has no gaps
        if (FULFILMENT_RANK[status] >= FULFILMENT_RANK.SHIPPED && !timeline.SHIPPED) timeline.SHIPPED = nowIso;
        if (status === 'DELIVERED') {
          if (!order.deliveredAt) payload.deliveredAt = new Date();
        }
        if (FULFILMENT_RANK[status] >= FULFILMENT_RANK.SHIPPED && !order.shippedAt && payload.shippedAt === undefined) {
          payload.shippedAt = new Date();
        }
        statusChanged = true;
      }
    }

    if (timelineNote) timeline.shipmentNote = timelineNote;
    if (payload.awbCode) timeline.awbCode = payload.awbCode;
    if (payload.courierName) timeline.courierName = payload.courierName;
    payload.statusTimeline = timeline;

    await order.update(payload, { transaction });
    await transaction.commit();

    if (statusChanged && notify) {
      Order.findByPk(order.id, {
        include: [
          { model: OrderItem, as: 'items' },
          { model: Customer, as: 'customer', attributes: ['id', 'name', 'email'] }
        ]
      }).then((fullOrder) => {
        if (fullOrder) {
          sendOrderStatusNotification(fullOrder, payload.status).catch((err) => console.error('[orderController] Error sending shipment status email:', err.message));
        }
      }).catch(console.error);
    }

    return { order, statusChanged, blockedReason };
  } catch (err) {
    if (transaction && !transaction.finished) {
      try { await transaction.rollback(); } catch (rbErr) {}
    }
    throw err;
  }
};

module.exports = { restockOrderItems, releaseCouponUsage, uploadEmbroideryLogo, getAll, getOne, getMyOrders, getMyOrderById, trackOrder, placeOrder, cancelMyOrder, updateStatus, getDashboardStats, getStatusCounts, applyShipmentUpdate, formatOrder, orderItemInclude };

