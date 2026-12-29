'use strict';
const router = require('express').Router();
const { uploadEmbroideryLogo, getAll, getOne, getMyOrders, getMyOrderById, trackOrder, placeOrder, cancelMyOrder, updateStatus, getDashboardStats, getStatusCounts } = require('../controllers/orderController');
const upload = require('../middleware/upload');
const { verifyCustomer, verifyAdmin, optionalCustomer } = require('../middleware/auth');
const { hasPermission } = require('../middleware/rbac');
const { orderLimiter } = require('../middleware/rateLimiter');

router.get('/stats', verifyAdmin, hasPermission('view_orders'), getDashboardStats);
router.get('/status-counts', verifyAdmin, hasPermission('view_orders'), getStatusCounts);
router.get('/track/:identifier', orderLimiter, optionalCustomer, trackOrder);
router.get('/my', verifyCustomer, getMyOrders);
router.get('/my/:id', verifyCustomer, getMyOrderById);
router.post('/my/:id/cancel', orderLimiter, verifyCustomer, cancelMyOrder);
router.post('/:id/cancel', orderLimiter, verifyCustomer, cancelMyOrder);
router.post('/upload-embroidery-logo', upload.single('logo'), uploadEmbroideryLogo);
router.post('/', orderLimiter, optionalCustomer, placeOrder); // allow optional guest order placement
router.get('/', verifyAdmin, hasPermission('view_orders'), getAll);
router.get('/:id', verifyAdmin, hasPermission('view_orders'), getOne);
router.post('/:id/cancellation', verifyAdmin, hasPermission('update_orders'), cancelMyOrder);
router.patch('/:id/status', verifyAdmin, hasPermission('update_orders'), updateStatus);
router.put('/:id/status', verifyAdmin, hasPermission('update_orders'), updateStatus);

const { record } = require('../controllers/codController');
router.post('/:id/cod/collect', verifyAdmin, hasPermission('update_orders'), record('collect'));
router.post('/:id/cod/history', verifyAdmin, hasPermission('update_orders'), hasPermission('view_payments'), record('history'));
router.post('/:id/cod/delivery', verifyAdmin, hasPermission('update_orders'), hasPermission('view_payments'), record('delivery'));

module.exports = router;
