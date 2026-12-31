'use strict';
const router = require('express').Router();
const { getAll, getOne, create, update, remove, getFeatured, search, getPriceRange } = require('../controllers/productController');
const { verifyAdmin } = require('../middleware/auth');
const { hasPermission } = require('../middleware/rbac');
const upload = require('../middleware/upload');
const { verifyToken } = require('../config/jwt');
const { AdminUser } = require('../models');

// The product list is public. When the admin panel asks for it (admin=true with a
// valid admin token) the request is marked so hidden products are listed as well.
// Anything short of a valid, active admin simply gets the public list.
const optionalAdmin = async (req, res, next) => {
  try {
    const header = req.headers.authorization || '';
    if (req.query.admin === 'true' && header.startsWith('Bearer ')) {
      const decoded = verifyToken(header.slice(7).trim());
      if (decoded && decoded.type === 'ADMIN' && decoded.tokenUse !== 'refresh') {
        const admin = await AdminUser.findByPk(decoded.id, { attributes: ['id', 'isActive'] });
        if (admin && admin.isActive) req.admin = admin;
      }
    }
  } catch (err) {
    // Invalid or expired token: fall through as a public request
  }
  next();
};

router.get('/', optionalAdmin, getAll);
router.get('/featured', getFeatured);
router.get('/search', search);
router.get('/price-range', getPriceRange);
router.get('/bulk-options', require('../services/bulkCatalog').list);
router.get('/:slug', getOne);
router.post('/', verifyAdmin, hasPermission('add_product'), upload.any(), create);
router.put('/:id', verifyAdmin, hasPermission('edit_product'), upload.any(), update);
router.delete('/:id', verifyAdmin, hasPermission('delete_product'), remove);

module.exports = router;
