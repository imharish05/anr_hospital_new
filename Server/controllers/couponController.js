'use strict';
const { Coupon, Order } = require('../models');
const { Op } = require('sequelize');

const { couponBase, couponDiscount, couponDate, startOfTodayIST, couponUsageWhere } = require('../services/couponRules');

const normalizeCode = (code = '') => String(code).trim().toUpperCase();

const COUPON_TYPES = ['PERCENT', 'FLAT', 'FREE_SHIPPING'];
const isBlank = (v) => v === '' || v === null || v === undefined;

/**
 * Cleans and checks the fields an admin can set on a coupon.
 * `current` is the stored coupon on update (null on create), so a partial update
 * (for example only toggling isActive) is still checked against the saved values.
 * Returns { error } or { values } with only the fields that were sent.
 */
const sanitizeCoupon = (input, current = null) => {
  const values = {};
  const has = (key) => Object.prototype.hasOwnProperty.call(input, key);

  if (has('code') || !current) {
    const code = normalizeCode(input.code);
    if (!code) return { error: 'Coupon code is required' };
    if (code.length > 30) return { error: 'Coupon code can be at most 30 characters' };
    if (!/^[A-Z0-9_-]+$/.test(code)) return { error: 'Coupon code can contain only letters, numbers, - and _' };
    values.code = code;
  }

  if (has('type') || !current) {
    const type = String(input.type || '').toUpperCase();
    if (!COUPON_TYPES.includes(type)) return { error: 'Coupon type must be PERCENT, FLAT or FREE_SHIPPING' };
    values.type = type;
  }
  const type = values.type || current?.type;

  if (has('value') || !current || has('type')) {
    const rawValue = has('value') ? input.value : current?.value;
    const value = type === 'FREE_SHIPPING' && isBlank(rawValue) ? 0 : Number(rawValue);
    if (isBlank(rawValue) && type !== 'FREE_SHIPPING') return { error: 'Coupon value is required' };
    if (!Number.isFinite(value)) return { error: 'Coupon value must be a number' };
    if (type === 'FREE_SHIPPING') {
      if (value < 0) return { error: 'Coupon value cannot be negative' };
    } else if (value <= 0) {
      return { error: 'Coupon value must be greater than 0' };
    }
    if (type === 'PERCENT' && value > 100) return { error: 'A percentage coupon cannot be more than 100%' };
    values.value = value;
  }

  if (has('sameProductOnly')) values.sameProductOnly = input.sameProductOnly === true;
  if (has('minQuantity')) {
    values.minQuantity = Number(input.minQuantity);
    if (!Number.isInteger(values.minQuantity) || values.minQuantity < 1 || values.minQuantity > 100000) return {error:'Enter a valid minimum quantity.'};
  }
  if (has('minOrderValue')) {
    const min = isBlank(input.minOrderValue) ? 0 : Number(input.minOrderValue);
    if (!Number.isFinite(min) || min < 0) return { error: 'Minimum order value cannot be negative' };
    values.minOrderValue = min;
  }

  if (has('maxDiscount') || has('type')) {
    // Blank or 0 means "no cap". A flat coupon has no cap either.
    const rawMax = has('maxDiscount') ? input.maxDiscount : current?.maxDiscount;
    if (isBlank(rawMax) || type !== 'PERCENT') {
      values.maxDiscount = null;
    } else {
      const max = Number(rawMax);
      if (!Number.isFinite(max) || max < 0) return { error: 'Max discount cannot be negative' };
      values.maxDiscount = max > 0 ? max : null;
    }
  }

  if (has('usageLimit')) {
    if (isBlank(input.usageLimit) || Number(input.usageLimit) === 0) {
      values.usageLimit = null;
    } else {
      const limit = Number(input.usageLimit);
      if (!Number.isInteger(limit) || limit < 1) return { error: 'Per person limit must be a whole number of 1 or more (leave blank for unlimited)' };
      values.usageLimit = limit;
    }
  }

  if (has('isActive')) values.isActive = input.isActive === true || input.isActive === 'true' || input.isActive === 1;
  if (has('description')) values.description = isBlank(input.description) ? null : String(input.description).slice(0, 200);

  // Dates: a calendar day picked in the admin runs from 00:00 to 23:59:59 IST
  const rawUntil = !isBlank(input.validUntil) ? input.validUntil : input.validTo;
  if (!isBlank(input.validFrom)) {
    const from = couponDate(input.validFrom, false);
    if (!from) return { error: 'Valid From is not a valid date' };
    values.validFrom = from;
  }
  if (!isBlank(rawUntil)) {
    const until = couponDate(rawUntil, true);
    if (!until) return { error: 'Valid Until is not a valid date' };
    if (until < startOfTodayIST()) return { error: 'Valid Until date cannot be in the past' };
    values.validUntil = until;
  }
  if (!current) {
    if (!values.validFrom) values.validFrom = new Date();
    if (!values.validUntil) values.validUntil = new Date(values.validFrom.getTime() + 30 * 86400000);
  }

  // Always compare against what will actually be stored after this save
  const finalFrom = values.validFrom || (current ? new Date(current.validFrom) : null);
  const finalUntil = values.validUntil || (current ? new Date(current.validUntil) : null);
  if ((values.validFrom || values.validUntil) && finalFrom && finalUntil && finalUntil < finalFrom) {
    return { error: 'Valid Until date cannot be earlier than Valid From date' };
  }

  const selected = has('eligibleProductIds') ? input.eligibleProductIds : current?.eligibleProductIds;
  if (selected != null) {
    if (!Array.isArray(selected) || selected.some(id => !Number.isSafeInteger(id) || id < 1)) {
      return {error:'Choose products from the catalogue.'};
    }
    if (!selected.length && (values.isActive ?? current?.isActive ?? true)) {
      return {error:'Edit the coupon and select products before activating it.'};
    }
    values.sameProductOnly = true;
  }
  if (has('eligibleProductIds')) values.eligibleProductIds = selected == null ? null : [...new Set(selected)];
  return { values };
};

const sendCouponError = (res, err) => {
  if (err && err.name === 'SequelizeUniqueConstraintError') {
    return res.status(409).json({ success: false, message: 'Coupon code already exists' });
  }
  return res.status(500).json({ success: false, message: err.message });
};

const isUsable = (coupon, subtotal) => {
  const now = new Date();
  if (!coupon || !coupon.isActive) return 'Coupon is inactive';
  if (new Date(coupon.validFrom) > now) return 'Coupon is not active yet';
  if (new Date(coupon.validUntil) < now) return 'Coupon has expired';
  if (subtotal < Number(coupon.minOrderValue || 0)) return `Minimum order value is ₹${coupon.minOrderValue}`;
  return null;
};

const getAll = async (req, res) => {
  try {
    const { page, limit, search } = req.query;
    const where = {};
    if (search) where.code = { [Op.like]: `%${search}%` };

    if (page !== undefined || limit !== undefined) {
      const p = Math.max(1, parseInt(page || 1, 10));
      const l = Math.max(1, parseInt(limit || 10, 10));

      const { count, rows } = await Coupon.findAndCountAll({
        where,
        order: [['createdAt', 'DESC']],
        limit: l,
        offset: (p - 1) * l
      });

      return res.json({
        success: true,
        coupons: rows,
        total: count,
        page: p,
        limit: l,
        totalPages: Math.ceil(count / l)
      });
    }

    // For storefront requests without pagination, only return active coupons
    where.isActive = true;
    let coupons = await Coupon.findAll({ where, order: [['createdAt', 'DESC']] });

    // Seed defaults only if the table is completely empty (count is 0)
    const totalCouponCount = await Coupon.count();
    if (totalCouponCount === 0) {
      try {
        coupons = await Coupon.bulkCreate([
          { code: 'WELCOME10', type: 'PERCENT', value: 10, minOrderValue: 499, maxDiscount: 500, isActive: true, validFrom: new Date(), validUntil: new Date(Date.now() + 365 * 86400000) },
          { code: 'FESTIVE20', type: 'PERCENT', value: 20, minOrderValue: 999, maxDiscount: 1000, isActive: true, validFrom: new Date(), validUntil: new Date(Date.now() + 365 * 86400000) },
          { code: 'TWINA100', type: 'FLAT', value: 100, minOrderValue: 799, maxDiscount: 100, isActive: true, validFrom: new Date(), validUntil: new Date(Date.now() + 365 * 86400000) },
          { code: 'LUXURY500', type: 'FLAT', value: 500, minOrderValue: 2999, maxDiscount: 500, isActive: true, validFrom: new Date(), validUntil: new Date(Date.now() + 365 * 86400000) },
        ]);
      } catch (e) {
        console.warn('Coupon fallback creation skipped:', e.message);
      }
    }

    // If customer is authenticated or customerId is passed, filter out coupons where user has reached per-person usage limit
    const customerId = req.customer?.id || req.user?.id || req.query.customerId;
    if (customerId) {
      const userOrders = await Order.findAll({
        where: couponUsageWhere(customerId),
        attributes: ['couponId']
      });

      const usageMap = {};
      userOrders.forEach(o => {
        if (o.couponId) usageMap[o.couponId] = (usageMap[o.couponId] || 0) + 1;
      });

      coupons = coupons.filter(c => {
        if (c.usageLimit !== null && c.usageLimit !== undefined && Number(c.usageLimit) > 0) {
          const used = usageMap[c.id] || 0;
          return used < Number(c.usageLimit);
        }
        return true;
      });
    }

    res.json({ success: true, coupons });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const create = async (req, res) => {
  try {
    const { error, values } = sanitizeCoupon(req.body || {});
    if (error) return res.status(400).json({ success: false, message: error });

    const duplicate = await Coupon.findOne({ where: { code: values.code } });
    if (duplicate) return res.status(409).json({ success: false, message: 'Coupon code already exists' });

    const coupon = await Coupon.create(values);
    res.status(201).json({ success: true, coupon });
  } catch (err) {
    sendCouponError(res, err);
  }
};

const update = async (req, res) => {
  try {
    const coupon = await Coupon.findByPk(req.params.id);
    if (!coupon) return res.status(404).json({ success: false, message: 'Coupon not found' });
    const { error, values } = sanitizeCoupon(req.body || {}, coupon);
    if (error) return res.status(400).json({ success: false, message: error });

    if (values.code && values.code !== coupon.code) {
      const duplicate = await Coupon.findOne({ where: { code: values.code, id: { [Op.ne]: coupon.id } } });
      if (duplicate) return res.status(409).json({ success: false, message: 'Coupon code already exists' });
    }

    await coupon.update(values);
    res.json({ success: true, coupon });
  } catch (err) {
    sendCouponError(res, err);
  }
};

const remove = async (req, res) => {
  try {
    const coupon = await Coupon.findByPk(req.params.id);
    if (!coupon) return res.status(404).json({ success: false, message: 'Coupon not found' });
    await coupon.destroy();
    res.json({ success: true, message: 'Coupon deleted successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const validate = async (req, res) => {
  try {
    const subtotal = Number(req.body.subtotal || req.body.cartSubtotal || 0);
    const code = normalizeCode(req.body.code);
    const coupon = await Coupon.findOne({ where: { code } });

    if (!coupon) {
      return res.status(404).json({ success: false, valid: false, message: 'Invalid coupon code' });
    }

    const quantity = Number(req.body.quantity ?? 1);
    const reason = isUsable(coupon, subtotal);
    if (!Number.isSafeInteger(quantity) || quantity < (coupon.minQuantity || 1)) {
      return res.status(400).json({success:false, valid:false, message:'Minimum items required: ' + (coupon.minQuantity || 1)});
    }
    if (reason) return res.status(400).json({ success: false, valid: false, message: reason });

    // Per-person redemption check
    const customerId = req.customer?.id || req.user?.id || req.body.customerId;
    if (coupon.usageLimit !== null && coupon.usageLimit !== undefined && Number(coupon.usageLimit) > 0) {
      if (customerId) {
        const existingUsage = await Order.count({
          where: couponUsageWhere(customerId, coupon.id)
        });
        if (existingUsage >= Number(coupon.usageLimit)) {
          const maxLimit = Number(coupon.usageLimit);
          const limitMsg = maxLimit === 1
            ? `Coupon '${coupon.code}' has already been redeemed on a previous order.`
            : `Coupon '${coupon.code}' has reached its limit of ${maxLimit} redemptions per customer.`;
          return res.status(400).json({
            success: false,
            valid: false,
            message: limitMsg
          });
        }
      }
    }

    // Same calculation the order itself uses, so the preview always matches the charge
    const base = couponBase(coupon, subtotal, req.body.items);
    if (base.productIds?.length === 0) {
      return res.status(400).json({success:false, valid:false, message:'Add at least '+coupon.minQuantity+' of the same eligible product.'});
    }
    const discountAmount = couponDiscount(coupon, base.amount);
    res.json({ success: true, valid: true, coupon, discountAmount, discountBase: base.amount, discountedProducts: base.productIds, freeShipping: coupon.type === 'FREE_SHIPPING' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { getAll, create, update, remove, validate };
