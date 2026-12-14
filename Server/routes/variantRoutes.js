'use strict';
const router = require('express').Router();
const { getAll, getByProduct, add, update, remove } = require('../controllers/variantController');
const { verifyAdmin } = require('../middleware/auth');
const { hasPermission } = require('../middleware/rbac');
const upload = require('../middleware/upload');

router.get('/', getAll);
router.get('/product/:productId', getByProduct);
router.post('/add', verifyAdmin, hasPermission('add_variant'), upload.any(), add);
router.put('/update/:id', verifyAdmin, hasPermission('edit_variant'), upload.any(), update);
router.delete('/:id', verifyAdmin, hasPermission('delete_variant'), remove);

module.exports = router;
