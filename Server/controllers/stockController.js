'use strict';
const { sequelize, SiteSetting, Product, ProductVariant, Cart, CartItem } = require('../models');
const { Op } = require('sequelize');

const getStockStatus = async (req, res) => {
  try {
    const productId = parseInt(req.query.productId, 10);
    const variantId = req.query.variantId ? parseInt(req.query.variantId, 10) : null;

    if (!productId || isNaN(productId)) {
      return res.status(400).json({ success: false, message: 'Valid productId is required' });
    }

    // 1. Determine Cart Owner (customer id or guest session token)
    let cartWhere = {};
    if (req.customer && req.customer.id) {
      cartWhere = { customerId: req.customer.id };
    } else {
      const sessionId = req.cookies?.sessionId || req.headers['x-session-id'];
      if (sessionId) {
        cartWhere = { sessionId };
      } else {
        // No session exists yet, cartQty is 0
        cartWhere = null;
      }
    }

    // 2. Fetch server-derived cart quantity for this specific product / variant
    let cartQty = 0;
    if (cartWhere) {
      const cart = await Cart.findOne({
        where: cartWhere,
        include: [{
          model: CartItem,
          as: 'items',
          where: { productId, ...(variantId && { variantId }) }
        }]
      });
      if (cart && cart.items && cart.items.length > 0) {
        cartQty = cart.items.reduce((n,i)=>n+Number(i.quantity),0);
      }
    }

    // 3. Fetch current physical stock
    let stock = 0;
    let threshold = DEFAULT_LOW_STOCK_THRESHOLD;
    if (variantId) {
      const variant = await ProductVariant.findByPk(variantId);
      if (variant && Number(variant.productId) === Number(productId)) {
        stock = variant.stock;
        threshold = variant.lowStockThreshold ?? threshold;
      }
    } else {
      const product = await Product.findByPk(productId);
      if (product) {
        stock = product.stock;
        threshold = product.lowStockThreshold ?? threshold;
      }
    }

    // 4. Calculate available stock and status flags
    const availableStock = Math.max(0, stock - cartQty);
    let stockStatus = 'IN_STOCK';
    let stockLabel = 'In Stock';
    let canAddToCart = true;
    let canBuyNow = true;

    if (stock <= 0) {
      stockStatus = 'OUT_OF_STOCK';
      stockLabel = 'Out of Stock';
      canAddToCart = false;
      canBuyNow = false;
    } else if (availableStock <= 0) {
      stockStatus = 'MAX_IN_CART';
      stockLabel = `Already in cart (${cartQty}/${stock})`;
      canAddToCart = false;
      canBuyNow = false;
    } else if (stock <= threshold && stock <= 5) {
      stockStatus = 'LOW_STOCK';
      stockLabel = `Only ${stock} left`;
    } else if (stock <= threshold) {
      stockStatus = 'LOW_STOCK';
      stockLabel = 'Low Stock';
    }

    res.json({
      success: true,
      productId,
      variantId,
      stock,
      cartQty,
      availableStock,
      stockStatus,
      stockLabel,
      canAddToCart,
      canBuyNow
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const DEFAULT_LOW_STOCK_THRESHOLD = 10;

const variantLabel = (attributes) => {
  let attrs = attributes;
  if (typeof attrs === 'string') {
    try { attrs = JSON.parse(attrs); } catch (e) { attrs = null; }
  }
  if (!attrs || typeof attrs !== 'object') return '';
  return Object.entries(attrs)
    .filter(([, value]) => value !== null && value !== undefined && value !== '' && typeof value !== 'object')
    .map(([key, value]) => `${key}: ${value}`)
    .join(' · ');
};

/**
 * GET /api/stock-status/low-stock  (admin)
 * Active sellable items below the global reorder level or at their danger limit:
 *  - each variant of an active product
 *  - each active product that has no variants (its own stock is what is sold)
 */
const getLowStockAlerts = async (req, res) => {
  try {
    const setting = await SiteSetting.findByPk('inventory');
    const configured = Number(JSON.parse(setting?.value || '{}')?.globalLowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD);
    const reorderLevel = Number.isInteger(configured) && configured >= 0 ? configured : DEFAULT_LOW_STOCK_THRESHOLD;
    const needsAlert = (table) => ({
      [Op.or]: [
        { stock: { [Op.lt]: reorderLevel } },
        sequelize.where(sequelize.col(`${table}.stock`), Op.lte,
          sequelize.fn('COALESCE', sequelize.col(`${table}.lowStockThreshold`),
            ...(table === 'ProductVariant' ? [sequelize.col('product.lowStockThreshold')] : []),
            DEFAULT_LOW_STOCK_THRESHOLD))
      ]
    });

    const [variants, products] = await Promise.all([
      ProductVariant.findAll({
        where: needsAlert('ProductVariant'),
        attributes: ['id', 'productId', 'sku', 'stock', 'lowStockThreshold', 'attributes'],
        include: [{ model: Product, as: 'product', attributes: ['id', 'name', 'lowStockThreshold'], where: { isActive: true }, required: true }],
      }),
      Product.findAll({
        where: { [Op.and]: [{ isActive: true }, needsAlert('Product')] },
        attributes: ['id', 'name', 'sku', 'stock', 'lowStockThreshold'],
        include: [{ model: ProductVariant, as: 'variants', attributes: ['id'], required: false }],
      }),
    ]);

    const alerts = [
      ...variants.map((v) => ({
        id: `variant-${v.id}`,
        productId: v.productId,
        variantId: v.id,
        name: v.product?.name || 'Product',
        sku: v.sku || '',
        variant: variantLabel(v.attributes),
        stock: Number(v.stock) || 0,
        threshold: v.lowStockThreshold ?? v.product?.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD,
      })),
      ...products
        .filter((p) => !p.variants || p.variants.length === 0)
        .map((p) => ({
          id: `product-${p.id}`,
          productId: p.id,
          variantId: null,
          name: p.name,
          sku: p.sku || '',
          variant: '',
          stock: Number(p.stock) || 0,
          threshold: p.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD,
        })),
    ].map(item => ({
      ...item, reorderLevel, reorder: item.stock < reorderLevel, danger: item.stock <= item.threshold
    })).sort((a, b) => Number(b.danger) - Number(a.danger) || a.stock - b.stock || String(a.name).localeCompare(String(b.name)));

    const limit = Math.min(500, Math.max(1, parseInt(req.query.limit, 10) || 100));
    res.json({
      success: true,
      total: alerts.length,
      reorderCount: alerts.filter(a => a.reorder).length,
      dangerCount: alerts.filter(a => a.danger).length,
      outOfStock: alerts.filter((a) => a.stock <= 0).length,
      alerts: req.query.all === 'true' ? alerts : alerts.slice(0, limit),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const adjustStock = async (req, res) => {
  const { stock, previous, threshold, previousThreshold } = req.body || {};
  const editingLimit = threshold !== undefined || previousThreshold !== undefined;
  const values = editingLimit ? [stock, previous, threshold, previousThreshold] : [stock, previous];
  if (!values.every(n=>Number.isInteger(n) && n >= 0 && n <= 2147483647)) {
    return res.status(400).json({message:'Enter a non-negative whole number.'});
  }
  try {
    const result = await sequelize.transaction(async transaction => {
      const lock = transaction.LOCK.UPDATE;
      const product = await Product.findByPk(req.params.id, {transaction, lock});
      if (!product) return {status:404, message:'Product no longer exists.'};
      const variants = await ProductVariant.findAll({where:{productId:product.id},transaction,lock,order:[['id','ASC']]});
      const variantId = req.params.variantId;
      const row = variantId ? variants.find(v=>String(v.id) === variantId) : (!variants.length && product);
      if (!row || Number(row.stock) !== previous) {
        return {status:409,message:'Stock changed since you opened this page. Refresh and check the new quantity.'};
      }
      const currentLimit = row.lowStockThreshold ?? product.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD;
      if (editingLimit && currentLimit !== previousThreshold) {
        return {status:409,message:'Low stock limit changed. Refresh and check the new limit.'};
      }
      const changes = {};
      if (editingLimit && threshold !== currentLimit) changes.lowStockThreshold = threshold;
      if (stock !== previous) changes.stock = stock;
      if (Object.keys(changes).length) await row.update(changes,{transaction});
      if (stock !== previous) {
        if (variantId) {
          const total = variants.reduce((sum,v)=>sum+Number(v.stock),0);
          await product.update({stock:total},{transaction});
        }
        await require('../models').InventoryMovementLog.create({
          productId:product.id, variantId:variantId ? row.id : null, adminUserId:req.admin.id,
          type:'MANUAL_ADJUSTMENT', quantity:stock-previous, reason:'Stock tab edit '+previous+' to '+stock,
        }, {transaction});
      }
      return {success:true,stock};
    });
    return res.status(result.status || 200).json(result);
  } catch (err) {
    console.error('Stock update failed',err.message);
    return res.status(500).json({message:'Could not save stock. Refresh and try again.'});
  }
};

module.exports = { getStockStatus, getLowStockAlerts, adjustStock };
