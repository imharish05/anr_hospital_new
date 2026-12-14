'use strict';

const router = require('express').Router();
const {
  getStatus,
  getShipment,
  createShipment,
  refreshTracking,
  getLabel,
  cancelShipment,
  saveManualTracking,
  checkServiceability,
  checkPublicServiceability,
  getPublicPostcodeDetails,
  handleTrackingWebhook,
  trackMyOrder,
} = require('../controllers/shippingController');
const { verifyAdmin, verifyCustomer } = require('../middleware/auth');
const { hasPermission } = require('../middleware/rbac');

// Courier status pushes from Shiprocket (Settings → API → Webhooks). Protected by the
// x-api-key header, which must equal SHIPROCKET_WEBHOOK_TOKEN. Shiprocket rejects webhook
// URLs containing "shiprocket", "kartrocket", "sr" or "kr", hence this neutral path.
router.post('/webhook/tracking', handleTrackingWebhook);
router.get('/public/serviceability', checkPublicServiceability);
router.get('/public/postcode', getPublicPostcodeDetails);

// Customer: tracking for one of their own orders
router.get('/my/:id/track', verifyCustomer, trackMyOrder);

// Admin
router.get('/status', verifyAdmin, hasPermission('view_orders'), getStatus);
router.get('/serviceability', verifyAdmin, hasPermission('view_orders'), checkServiceability);
router.get('/orders/:id', verifyAdmin, hasPermission('view_orders'), getShipment);
router.get('/orders/:id/label', verifyAdmin, hasPermission('view_orders'), getLabel);
router.post('/orders/:id/create', verifyAdmin, hasPermission('update_orders'), createShipment);
router.post('/orders/:id/refresh', verifyAdmin, hasPermission('update_orders'), refreshTracking);
router.post('/orders/:id/cancel', verifyAdmin, hasPermission('update_orders'), cancelShipment);
router.put('/orders/:id/manual', verifyAdmin, hasPermission('update_orders'), saveManualTracking);

module.exports = router;
