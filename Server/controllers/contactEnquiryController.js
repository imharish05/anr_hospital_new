'use strict';

const { ContactEnquiry } = require('../models');
const { Op } = require('sequelize');
const { scope, contactStatuses, bulkStatuses } = require('../services/enquiryScope');
const {
  sendContactEnquiryAdminNotification,
  sendContactEnquiryCustomerAcknowledgment,
  sendTestNotificationEmail,
} = require('../services/emailService');
const { validatePhoneNumber } = require('../utils/phoneValidation');

/**
 * Submit Contact Enquiry (Public Storefront)
 */
exports.submitContactEnquiry = async (req, res) => {
  try {
    const { name, email, phone, subject, message } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Full name is required' });
    }
    const cleanName = name.trim();
    if (cleanName.length < 2 || cleanName.length > 80 || !/^[A-Za-z][A-Za-z\s./,'&()-]{1,79}$/.test(cleanName)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid contact name (letters only, 2–80 characters).' });
    }
    if (/(.)\1{3,}/i.test(cleanName)) {
      return res.status(400).json({ success: false, message: 'Please enter a genuine contact name.' });
    }
    if (!email || !email.trim()) {
      return res.status(400).json({ success: false, message: 'Email address is required' });
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(cleanEmail)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid email address' });
    }
    if (!message || !message.trim() || message.trim().length < 10) {
      return res.status(400).json({ success: false, message: 'Message must be at least 10 characters' });
    }

    let formattedPhone = null;
    if (phone && String(phone).trim()) {
      const phoneVal = validatePhoneNumber(phone, { required: false });
      if (!phoneVal.isValid) {
        return res.status(400).json({ success: false, message: phoneVal.message });
      }
      formattedPhone = phoneVal.formatted;
    }

    let referenceFile = null;
    let referenceType = null;
    if (req.body.reference) {
      if (!message.startsWith('[BULK INSTITUTIONAL ENQUIRY]') || typeof req.body.reference !== 'string' || req.body.reference.length > 2800000) {
        return res.status(400).json({message:'Invalid bulk reference file.'});
      }
      referenceFile = Buffer.from(req.body.reference, 'base64');
      const prefix = referenceFile.subarray(0,8).toString('hex');
      referenceType = prefix === '89504e470d0a1a0a' ? 'png' : prefix.startsWith('ffd8ff') ? 'jpg' : prefix.startsWith('255044462d') ? 'pdf' : null;
      if (!referenceType || referenceFile.length > 2097152) return res.status(400).json({message:'Attach a PNG, JPEG or PDF up to 2 MB.'});
    }
    let savedMessage = message.trim();
    if (req.body.catalogSelection && savedMessage.startsWith('[BULK INSTITUTIONAL ENQUIRY]')) {
      const selection = await require('../services/bulkCatalog').quote(req.body.catalogSelection);
      if (!selection) return res.status(400).json({ success:false, message:'This product selection has changed. Please select the product again.' });
      const items = selection.items;
      if (items) {
        const total = items.reduce((sum,item) => sum + item.quantity, 0);
        savedMessage = savedMessage.replace(/^Estimated Units:.*$/m, 'Estimated Units: '+total+' pcs')
          .replace(/^Embroidery Required:.*$/m, 'Embroidery Required: '+(items.some(i=>i.embroidery) ? 'Yes' : 'No'));
      }
      savedMessage = savedMessage.replace(/^Apparel Category:.*$/m, () => selection.message);
    }
    const enquiry = await ContactEnquiry.create({
      referenceFile, referenceType,
      name: cleanName,
      email: cleanEmail,
      phone: formattedPhone,
      subject: subject ? subject.trim() : 'General Inquiry',
      message: savedMessage,
      status: 'PENDING',
    });

    const enquiryObj = enquiry.get ? enquiry.get({ plain: true }) : enquiry;

    delete enquiryObj.referenceFile;
    // Concurrently trigger admin notification and customer auto-reply in background
    Promise.allSettled([
      sendContactEnquiryAdminNotification(enquiryObj),
      sendContactEnquiryCustomerAcknowledgment(enquiryObj)
    ]).then(results => {
      const [adminRes, custRes] = results;
      if (adminRes.status === 'fulfilled') {
        console.log(`✅ [ContactEnquiry #${enquiry.id}] Admin notification email sent successfully.`);
      } else {
        console.error(`❌ [ContactEnquiry #${enquiry.id}] Admin notification email failed:`, adminRes.reason?.message || adminRes.reason);
      }
      if (custRes.status === 'fulfilled') {
        console.log(`✅ [ContactEnquiry #${enquiry.id}] Customer auto-reply sent successfully to ${enquiry.email}.`);
      } else {
        console.error(`❌ [ContactEnquiry #${enquiry.id}] Customer auto-reply failed:`, custRes.reason?.message || custRes.reason);
      }
    });

    res.status(201).json({
      success: true,
      message: 'Thank you! Your message has been sent successfully.',
      data: enquiryObj
    });
  } catch (error) {
    console.error('Error in submitContactEnquiry:', error);
    res.status(500).json({ success: false, message: 'Failed to submit enquiry', error: error.message });
  }
};

/**
 * Trigger test notification email to verify SMTP and recipient delivery (Admin)
 */
exports.sendTestEmail = async (req, res) => {
  try {
    const { targetEmail } = req.body;
    const info = await sendTestNotificationEmail(targetEmail);
    res.json({
      success: true,
      message: `Test email sent successfully! Message ID: ${info?.messageId || 'OK'}`,
      recipient: targetEmail || 'All configured admin recipients'
    });
  } catch (error) {
    console.error('Error in sendTestEmail:', error);
    res.status(500).json({ success: false, message: 'Failed to send test email', error: error.message });
  }
};

/**
 * Get paginated list of contact enquiries with search & status filter (Admin)
 */
exports.getContactEnquiries = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit, 10) || 20));
    const offset = (page - 1) * limit;

    const { search, status } = req.query;

    const group = scope(req.bulkOrders);
    const where = { [Op.and]: [group] };

    if (search && search.trim()) {
      const q = search.trim();
      where[Op.or] = [
        { name: { [Op.like]: `%${q}%` } },
        { email: { [Op.like]: `%${q}%` } },
        { subject: { [Op.like]: `%${q}%` } },
        { message: { [Op.like]: `%${q}%` } },
        { phone: { [Op.like]: `%${q}%` } },
      ];
    }

    if (status && status !== 'ALL') {
      where.status = status;
    }

    const { count, rows } = await ContactEnquiry.findAndCountAll({
      where,
      limit,
      offset,
      order: [['createdAt', 'DESC']],
    });

    // Calculate Summary Stats
    const totalEnquiries = await ContactEnquiry.count({ where: group });
    const pendingCount = await ContactEnquiry.count({ where: { ...group, status: 'PENDING' } });
    const inProgressCount = await ContactEnquiry.count({ where: { ...group, status: 'IN_PROGRESS' } });
    const resolvedCount = await ContactEnquiry.count({ where: { ...group, status: 'RESOLVED' } });

    res.json({
      success: true,
      enquiries: rows,
      total: count,
      page,
      limit,
      totalPages: Math.ceil(count / limit),
      stats: {
        totalEnquiries,
        pendingCount,
        inProgressCount,
        resolvedCount
      }
    });
  } catch (error) {
    console.error('Error in getContactEnquiries:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch contact enquiries', error: error.message });
  }
};

/**
 * Get single enquiry details (Admin)
 */
exports.getContactEnquiryById = async (req, res) => {
  try {
    const { id } = req.params;
    const enquiry = await ContactEnquiry.findOne({ where: { id, ...scope(req.bulkOrders) } });

    if (!enquiry) {
      return res.status(404).json({ success: false, message: 'Enquiry not found' });
    }

    res.json({ success: true, enquiry });
  } catch (error) {
    console.error('Error in getContactEnquiryById:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch enquiry details', error: error.message });
  }
};

/**
 * Update enquiry status & admin notes (Admin)
 */
exports.updateContactEnquiry = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, adminNotes } = req.body;

    const enquiry = await ContactEnquiry.findOne({ where: { id, ...scope(req.bulkOrders) } });
    if (!enquiry) {
      return res.status(404).json({ success: false, message: 'Enquiry not found' });
    }

    const allowed = req.bulkOrders ? bulkStatuses : contactStatuses;
    if (status !== undefined && !allowed.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status' });
    }
    if (status) {
      enquiry.status = status;
    }

    if (adminNotes !== undefined) {
      enquiry.adminNotes = adminNotes;
    }

    await enquiry.save();

    res.json({
      success: true,
      message: 'Enquiry updated successfully',
      enquiry
    });
  } catch (error) {
    console.error('Error in updateContactEnquiry:', error);
    res.status(500).json({ success: false, message: 'Failed to update enquiry', error: error.message });
  }
};

/**
 * Delete single enquiry (Admin)
 */
exports.deleteContactEnquiry = async (req, res) => {
  try {
    const { id } = req.params;
    const enquiry = await ContactEnquiry.findOne({ where: { id, ...scope(req.bulkOrders) } });

    if (!enquiry) {
      return res.status(404).json({ success: false, message: 'Enquiry not found' });
    }

    await enquiry.destroy();
    res.json({ success: true, message: 'Enquiry deleted successfully' });
  } catch (error) {
    console.error('Error in deleteContactEnquiry:', error);
    res.status(500).json({ success: false, message: 'Failed to delete enquiry', error: error.message });
  }
};

/**
 * Bulk delete enquiries (Admin)
 */
exports.bulkDeleteContactEnquiries = async (req, res) => {
  try {
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, message: 'No enquiry IDs provided' });
    }

    const deletedCount = await ContactEnquiry.destroy({
      where: { ...scope(req.bulkOrders), id: { [Op.in]: ids } }
    });

    res.json({
      success: true,
      message: `Successfully deleted ${deletedCount} enquiries`
    });
  } catch (error) {
    console.error('Error in bulkDeleteContactEnquiries:', error);
    res.status(500).json({ success: false, message: 'Failed to bulk delete enquiries', error: error.message });
  }
};
