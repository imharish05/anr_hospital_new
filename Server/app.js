'use strict';
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const morgan = require('morgan');
const helmet = require('helmet');

const app = express();

// Trust reverse proxy (Nginx, Webuzo, Cloudflare) for accurate HTTPS detection
// Trust configured proxy hop count rather than permissive boolean `true`
// so req.ip & express-rate-limit remain safe against X-Forwarded-For spoofing.
const trustProxyValue =
  process.env.TRUST_PROXY === 'false'
    ? false
    : (Number(process.env.TRUST_PROXY) || 1);
app.set('trust proxy', trustProxyValue);

// ── Security & Logging ────────────────────────────────────────────────────────
app.use(helmet({ crossOriginResourcePolicy: false, contentSecurityPolicy: false }));
app.use(morgan('dev'));

// ── Compression ───────────────────────────────────────────────────────────────
// JSON from the product and order APIs shrinks roughly 8-10x with gzip.
// Images are already compressed, so they are skipped.
try {
  const compression = require('compression');
  app.use(compression({
    threshold: 1024,
    filter: (req, res) => !req.path.startsWith('/uploads') && compression.filter(req, res),
  }));
} catch (err) {
  console.warn('[app] compression is not installed; responses are sent uncompressed.');
}

// ── CORS ─────────────────────────────────────────────────────────────────────
const parseOrigins = (str) =>
  (str || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

const allowedOrigins = [
  ...parseOrigins(process.env.CLIENT_URL),
  ...parseOrigins(process.env.ADMIN_URL),
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:3000',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174',
  'http://127.0.0.1:3000',
].filter(Boolean);

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    const isAllowed = allowedOrigins.includes(origin) ||
      process.env.NODE_ENV !== 'production';

    if (isAllowed) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    }
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept, Origin, x-session-id');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  next();
});

// ── Body Parsing ──────────────────────────────────────────────────────────────
// Razorpay signs the raw webhook bytes, so this one path must skip JSON parsing
app.use('/api/payments/webhook/razorpay', express.raw({ type: '*/*', limit: '1mb' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ── Static Uploads ─────────────────────────────────────────────────────────────
// setHeaders overrides Content-Type based on real file bytes, not extension —
// see middleware/imageContentType.js for why this matters for 360 frames.
const { fixImageContentType } = require('./middleware/imageContentType');
const { createImageResizer } = require('./middleware/imageResize');
// ?w=<width> returns a cached thumbnail; anything else falls through to the original
app.use('/uploads', createImageResizer(path.join(__dirname, 'uploads')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), {
  // Uploaded files get a fresh random name each time, so they are safe to cache
  maxAge: '7d',
  dotfiles: 'ignore',
  setHeaders: fixImageContentType,
}));

const { generalApiLimiter } = require('./middleware/rateLimiter');

// ── API Routes ────────────────────────────────────────────────────────────────
app.use('/api', generalApiLimiter);
app.use('/api/auth',       require('./routes/authRoutes'));
try {
  app.use('/mob-api', require('./mob-api'));
  app.use('/api/mob', require('./mob-api'));
} catch (e) {
  // Mobile API unmounted if directory not present
}
app.use('/api/products',   require('./routes/productRoutes'));
app.use('/api/variants',   require('./routes/variantRoutes'));
app.use('/api/categories', require('./routes/categoryRoutes'));
app.use('/api/subcategories', require('./routes/subCategoryRoutes'));
app.use('/api/orders',     require('./routes/orderRoutes'));
app.use('/api/cart',       require('./routes/cartRoutes'));
app.use('/api/stock-status', require('./routes/stockRoutes'));
app.use('/api/payments',     require('./routes/paymentRoutes'));
app.use('/api/shipping',     require('./routes/shippingRoutes'));

app.use('/api/banners',    require('./routes/bannerRoutes'));
app.use('/api/colors',     require('./routes/colorRoutes'));
app.use('/api/customers',  require('./routes/customerRoutes'));
app.use('/api/marketing-messages', require('./routes/marketingMessageRoutes'));
app.use('/api/search',      require('./routes/searchRoutes'));
app.use('/api/coupons',     require('./routes/couponRoutes'));
app.use('/api/site-settings', require('./routes/siteSettingRoutes'));
app.use('/api/settings', require('./routes/siteSettingRoutes'));
app.use('/api/reviews',       require('./routes/reviewRoutes'));
app.get('/api/admin/pending-counts', require('./middleware/auth').verifyAdmin, require('./controllers/pendingCounts'));
app.use('/api/bulk-orders', require('./routes/bulkOrderRoutes'));
app.use('/api/contact-enquiries', require('./routes/contactEnquiryRoutes'));
app.use('/api/roles',             require('./routes/roleRoutes'));
app.use('/api/admin-users',       require('./routes/adminUserRoutes'));

// ── Health Check & Root Route ────────────────────────────────────────────────
app.get('/', (req, res) => res.status(200).json({ status: 'ok', service: 'ANR Hospital Garments API', uptime: process.uptime() }));
app.get('/api/health', (req, res) => res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() }));
app.get('/health', (req, res) => res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() }));

// ── 404 Handler ───────────────────────────────────────────────────────────────
app.use((req, res) => res.status(404).json({ success: false, message: 'Route not found' }));

// ── Global Error Handler ──────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error(err.stack);
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ success: false, message: 'Uploaded file is too large. Maximum file size allowed is 10MB.' });
  }
  if (err.name === 'MulterError') {
    return res.status(400).json({ success: false, message: `Upload error: ${err.message}` });
  }
  res.status(500).json({ success: false, message: err.message || 'Internal server error' });
});

module.exports = app;
