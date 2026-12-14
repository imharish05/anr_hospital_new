'use strict';
const router = require('express').Router();
const { getStockStatus, getLowStockAlerts } = require('../controllers/stockController');
const { optionalCustomer, verifyAdmin } = require('../middleware/auth');
const { hasPermission } = require('../middleware/rbac');

// Admin: products and variants at or below their low-stock threshold
router.get('/low-stock', verifyAdmin, hasPermission('view_stock_alerts'), getLowStockAlerts);

// Storefront: live stock for one product / variant
router.get('/', optionalCustomer, getStockStatus);

module.exports = router;
