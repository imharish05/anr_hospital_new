'use strict';

const router = require('express').Router();
const {
  detectGeoLocation,
  initiatePayment,
  handleRazorpayWebhook,
  getPaymentSummary,
  verifyPayment,
  getPaymentStatus
} = require('../controllers/paymentController');
const { optionalCustomer, verifyAdmin } = require('../middleware/auth');
const { hasPermission } = require('../middleware/rbac');
const { paymentLimiter } = require('../middleware/rateLimiter');

// Public geo-detection endpoint
router.get('/geo-detect', detectGeoLocation);

// Client checkout endpoints (handles INR/Razorpay)
router.post('/initiate', paymentLimiter, optionalCustomer, initiatePayment);
router.post('/verify', paymentLimiter, optionalCustomer, verifyPayment);
// "Did my payment go through?" — also settles a payment the browser never reported back
router.post('/status', paymentLimiter, optionalCustomer, getPaymentStatus);

// Webhook endpoint for Razorpay.
// app.js mounts express.raw() on this exact path BEFORE express.json(), so the handler
// receives the untouched bytes that Razorpay signed with RAZORPAY_WEBHOOK_SECRET.
router.post('/webhook/razorpay', handleRazorpayWebhook);

// Admin dashboard reporting endpoints
router.get('/admin/summary', verifyAdmin, hasPermission('view_payments'), getPaymentSummary);

module.exports = router;
