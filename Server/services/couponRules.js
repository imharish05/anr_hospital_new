'use strict';
const { Op } = require('sequelize');

// Shared by the storefront coupon preview, mobile previews and final order pricing,
// so a coupon is worth the same everywhere.

// Store time. Coupon dates are picked as calendar days in the admin panel and must
// start / end on the Indian calendar day, not at midnight UTC (05:30 IST).
const IST_OFFSET_MS = 330 * 60 * 1000;
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Turns an admin date input into a stored timestamp.
 * 'YYYY-MM-DD' becomes the start (or, with `endOfDay`, the last millisecond) of that
 * day in IST. Anything else (ISO timestamp, Date) is taken as the exact moment.
 * Returns null when the value is not a date.
 */
const couponDate = (value, endOfDay = false) => {
  if (value === undefined || value === null || value === '') return null;
  const match = typeof value === 'string' ? DATE_ONLY.exec(value.trim()) : null;
  if (match) {
    const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
    const utc = endOfDay ? Date.UTC(y, m - 1, d, 23, 59, 59, 999) : Date.UTC(y, m - 1, d, 0, 0, 0, 0);
    return new Date(utc - IST_OFFSET_MS);
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

/** Start of the current calendar day in IST, as a Date. */
const startOfTodayIST = (now = new Date()) => {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - IST_OFFSET_MS);
};

const couponReason = (coupon, subtotal, used = 0, now = new Date()) => {
  if (!coupon || !coupon.isActive) return 'Coupon is unavailable';
  const from = new Date(coupon.validFrom).getTime(), until = new Date(coupon.validUntil).getTime();
  if (!Number.isFinite(from) || !Number.isFinite(until) || from > until) return 'Coupon is unavailable';
  if (from > now.getTime()) return 'Coupon is not active yet';
  if (until < now.getTime()) return 'Coupon has expired';
  if (!['PERCENT', 'FLAT', 'FREE_SHIPPING'].includes(coupon.type) || !Number.isFinite(Number(coupon.value)) || Number(coupon.value) < 0) return 'Coupon is unavailable';
  if (subtotal !== undefined && subtotal < Number(coupon.minOrderValue || 0)) return `Minimum order value is ${Number(coupon.minOrderValue || 0)}`;
  if (Number(coupon.usageLimit) > 0 && used >= Number(coupon.usageLimit)) return 'Coupon redemption limit reached for this customer';
  return null;
};

// A blank, zero or negative "max discount" means the coupon has no cap.
const discountCap = (coupon) => {
  const cap = Number(coupon.maxDiscount);
  return Number.isFinite(cap) && cap > 0 ? cap : Infinity;
};

const couponDiscount = (coupon, subtotal) => {
  const base = Math.max(0, Number(subtotal) || 0);
  let discount = 0;
  if (coupon.type === 'PERCENT') discount = Math.min(base * Number(coupon.value) / 100, discountCap(coupon));
  if (coupon.type === 'FLAT') discount = Number(coupon.value);
  if (!Number.isFinite(discount)) discount = 0;
  return Math.round(Math.max(0, Math.min(discount, base)) * 100) / 100;
};

// Orders that count as a redemption for the per-customer limit: paid online, or
// placed as COD, and not cancelled / expired. Abandoned unpaid checkouts do not count.
const couponUsageWhere = (customerId, couponId) => {
  const where = {
    customerId,
    status: { [Op.notIn]: ['CANCELLED', 'EXPIRED'] },
    [Op.or]: [
      { paymentStatus: 'PAID' },
      { paymentMethod: { [Op.like]: '%COD%' } },
      { paymentMethod: { [Op.like]: '%Cash on Delivery%' } },
    ],
  };
  if (couponId !== undefined) where.couponId = couponId;
  return where;
};

// Group variants by their parent product. Final checkout supplies server-priced lines.
function couponBase(coupon, subtotal, items) {
  const selected = coupon.eligibleProductIds;
  if (selected != null && !Array.isArray(selected)) return {amount:0, productIds:[]};
  if (!selected && !coupon.sameProductOnly) return { amount: subtotal, productIds: null };
  const groups = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    const id = Number(item?.productId);
    const quantity = Number(item?.quantity);
    const price = Number(item?.price);
    if (!Number.isSafeInteger(id) || id < 1 || !Number.isSafeInteger(quantity) || quantity < 1 || !Number.isFinite(price) || price < 0) continue;
    if (selected && !selected.includes(id)) continue;
    const group = groups.get(id) || { quantity: 0, amount: 0 };
    group.quantity += quantity;
    group.amount += price * quantity;
    groups.set(id, group);
  }
  const eligible = [...groups].filter(([, group]) => group.quantity >= coupon.minQuantity);
  return {
    productIds: eligible.map(([id]) => id),
    amount: Math.min(subtotal, eligible.reduce((sum, [, group]) => sum + group.amount, 0)),
  };
}

module.exports = { couponBase, couponReason, couponDiscount, couponDate, startOfTodayIST, couponUsageWhere };
