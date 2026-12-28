const router = require('express').Router();
const { verifyAdmin } = require('../middleware/auth');
const { hasPermission } = require('../middleware/rbac');
const enquiries = require('../controllers/contactEnquiryController');

router.use(verifyAdmin, hasPermission('view_orders'), (req, res, next) => {
  req.bulkOrders = true;
  next();
});
router.get('/', enquiries.getContactEnquiries);
router.put('/:id', hasPermission('update_orders'), enquiries.updateContactEnquiry);
router.delete('/bulk', hasPermission('delete_contact_enquiry'), enquiries.bulkDeleteContactEnquiries);
router.delete('/:id', hasPermission('delete_contact_enquiry'), enquiries.deleteContactEnquiry);
module.exports = router;
