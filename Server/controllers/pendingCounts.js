const { ContactEnquiry, Review } = require('../models');
const { adminHasPermission } = require('../middleware/rbac');
const { scope } = require('../services/enquiryScope');

module.exports = async (req, res, next) => {
  try {
    const counts = {};
    const tasks = [
      ['/bulk-orders', 'view_orders', ContactEnquiry, { ...scope(true), status: 'PENDING' }],
      ['/contact-enquiries', 'view_contact_enquiries', ContactEnquiry, { ...scope(false), status: 'PENDING' }],
      ['/reviews', 'view_reviews', Review, { isApproved: false, moderatedAt: null }]
    ];
    await Promise.all(tasks.map(async ([path, permission, model, where]) => {
      if (adminHasPermission(req.admin, permission)) counts[path] = await model.count({ where });
    }));
    res.set('Cache-Control', 'no-store').json({ counts });
  } catch (err) {
    next(err);
  }
};
