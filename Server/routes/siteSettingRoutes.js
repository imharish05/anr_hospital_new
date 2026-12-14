'use strict';
const router = require('express').Router();
const {
  getSetting,
  updateSetting,
  subscribeNewsletter,
  addEmbroideryIcon,
  updateEmbroideryIcon,
  deleteEmbroideryIcon,
  uploadSocialIcon,
} = require('../controllers/siteSettingController');
const { verifyAdmin, optionalCustomer } = require('../middleware/auth');
const { hasPermission } = require('../middleware/rbac');
const upload = require('../middleware/upload');
const { publicFormLimiter } = require('../middleware/rateLimiter');

router.post('/newsletter-subscribe', publicFormLimiter, optionalCustomer, subscribeNewsletter);
// Embroidery icon library (the list itself is read through GET /embroidery_icons)
router.post('/embroidery-icons', verifyAdmin, hasPermission('edit_site_settings'), upload.single('icon'), addEmbroideryIcon);
router.patch('/embroidery-icons/:id', verifyAdmin, hasPermission('edit_site_settings'), updateEmbroideryIcon);
router.delete('/embroidery-icons/:id', verifyAdmin, hasPermission('edit_site_settings'), deleteEmbroideryIcon);

router.post('/social-links/upload-icon', verifyAdmin, hasPermission('edit_site_settings'), upload.single('icon'), uploadSocialIcon);

router.get('/:key', getSetting);
router.post('/:key', verifyAdmin, hasPermission('edit_site_settings'), upload.any(), updateSetting);
router.put('/:key', verifyAdmin, hasPermission('edit_site_settings'), upload.any(), updateSetting);

module.exports = router;
