'use strict';
const router = require('express').Router();
const { getStockStatus, getLowStockAlerts, adjustStock } = require('../controllers/stockController');
const { optionalCustomer, verifyAdmin } = require('../middleware/auth');
const { hasPermission } = require('../middleware/rbac');

// Admin: products and variants at or below their low-stock threshold
router.get('/low-stock', verifyAdmin, hasPermission('view_stock_alerts'), getLowStockAlerts);

router.put('/products/:id', verifyAdmin, hasPermission('edit_product'), adjustStock);
router.put('/products/:id/variants/:variantId', verifyAdmin, hasPermission('edit_variant'), adjustStock);

// Storefront: live stock for one product / variant
router.get('/', optionalCustomer, getStockStatus);

module.exports = router;
