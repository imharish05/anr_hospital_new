'use strict';
const router = require('express').Router();
const {
  getAll,
  getById,
  create,
  update,
  remove,
  reorder,
  seed,
} = require('../controllers/colorController');
const { verifyAdmin } = require('../middleware/auth');
const { hasPermission } = require('../middleware/rbac');
const upload = require('../middleware/upload');

// Public route for Client (returns active colors sorted by sortOrder)
// Supports ?all=true for Admin
router.get('/', getAll);
router.post('/seed', verifyAdmin, hasPermission('add_banner'), seed);
router.get('/:id', getById);

// Protected Admin CRUD routes
router.post('/', verifyAdmin, hasPermission('add_banner'), upload.single('image'), create);
router.patch('/reorder', verifyAdmin, hasPermission('add_banner'), reorder);
router.put('/:id', verifyAdmin, hasPermission('add_banner'), upload.single('image'), update);
router.delete('/:id', verifyAdmin, hasPermission('delete_banner'), remove);

module.exports = router;
