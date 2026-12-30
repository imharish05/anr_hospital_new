'use strict';
const router = require('express').Router();
const { getAll, create, update, remove, validate } = require('../controllers/couponController');
const { verifyAdmin, optionalCustomer, softAdmin } = require('../middleware/auth');
const { hasPermission, adminHasPermission } = require('../middleware/rbac');
const { couponLimiter } = require('../middleware/rateLimiter');

// What a shopper may see of a coupon. Usage counters and limits stay admin-only.
const PUBLIC_COUPON_FIELDS = [
  'id', 'code', 'type', 'value', 'minOrderValue', 'maxDiscount',
  'validFrom', 'validUntil', 'description',
  'eligibleProductIds', 'sameProductOnly', 'minQuantity',
];

/**
 * GET /api/coupons serves two audiences:
 *  - the Admin coupons page (signed-in admin with view_coupons): the full, paginated list
 *  - the storefront offers strip (anyone): only coupons that are active and valid right
 *    now, with public fields only. Pagination/search are admin features, so they are
 *    dropped for everyone else — otherwise ?page=1 returned inactive codes and usage
 *    counts to the public.
 */
const publicCouponView = (req, res, next) => {
  if (adminHasPermission(req.admin, 'view_coupons')) return next();

  const { page, limit, search, ...publicQuery } = req.query || {};
  // Express 5 exposes req.query through a getter, so shadow it for this request
  Object.defineProperty(req, 'query', { value: publicQuery, writable: true, configurable: true, enumerable: true });

  const sendJson = res.json.bind(res);
  res.json = (body) => {
    if (!body || !Array.isArray(body.coupons)) return sendJson(body);
    const now = Date.now();
    const coupons = body.coupons
      .map((c) => (c && typeof c.toJSON === 'function' ? c.toJSON() : c))
      .filter((c) => {
        if (!c || c.isActive === false) return false;
        const from = c.validFrom ? new Date(c.validFrom).getTime() : -Infinity;
        const until = c.validUntil ? new Date(c.validUntil).getTime() : Infinity;
        return from <= now && now <= until;
      })
      .map((c) => {
        const out = { isActive: true };
        PUBLIC_COUPON_FIELDS.forEach((key) => { out[key] = c[key]; });
        return out;
      });
    return sendJson({ success: body.success !== false, coupons });
  };
  next();
};

router.get('/', softAdmin, optionalCustomer, publicCouponView, getAll);
router.post('/', verifyAdmin, hasPermission('add_coupon'), create);
router.put('/:id', verifyAdmin, hasPermission('edit_coupon'), update);
router.delete('/:id', verifyAdmin, hasPermission('delete_coupon'), remove);
router.post('/validate', couponLimiter, optionalCustomer, validate);

module.exports = router;
