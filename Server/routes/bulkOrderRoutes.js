const router = require('express').Router();
const { verifyAdmin } = require('../middleware/auth');
const { hasPermission } = require('../middleware/rbac');
const enquiries = require('../controllers/contactEnquiryController');

router.use(verifyAdmin, hasPermission('view_orders'), (req, res, next) => {
  req.bulkOrders = true;
  next();
});
router.get('/:id/reference', async (req,res,next) => {
  try {
    const { ContactEnquiry } = require('../models');
    const { scope } = require('../services/enquiryScope');
    const entry = await ContactEnquiry.unscoped().findOne({ where: {id:req.params.id, ...scope(true)}, attributes:['id','referenceFile','referenceType'] });
    if (!entry?.referenceFile) return res.sendStatus(404);
    res.attachment('reference-' + entry.id + '.' + entry.referenceType).type('application/octet-stream').send(entry.referenceFile);
  } catch (error) { next(error); }
});
router.get('/', enquiries.getContactEnquiries);
router.put('/:id', hasPermission('update_orders'), enquiries.updateContactEnquiry);
router.delete('/bulk', hasPermission('delete_contact_enquiry'), enquiries.bulkDeleteContactEnquiries);
router.delete('/:id', hasPermission('delete_contact_enquiry'), enquiries.deleteContactEnquiry);
module.exports = router;
