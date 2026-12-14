'use strict';
const router = require('express').Router();
const { getAll, create, update, remove, reorder } = require('../controllers/subCategoryController');
const { verifyAdmin } = require('../middleware/auth');
const { hasPermission } = require('../middleware/rbac');

router.get('/', getAll);
router.post('/', verifyAdmin, hasPermission('add_sub_category'), create);
router.patch('/reorder', verifyAdmin, hasPermission('edit_sub_category'), reorder);
router.put('/:id', verifyAdmin, hasPermission('edit_sub_category'), update);
router.delete('/:id', verifyAdmin, hasPermission('delete_sub_category'), remove);

module.exports = router;
