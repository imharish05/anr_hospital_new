'use strict';
const { CustomerAddress, Customer } = require('../models');
const { validatePhoneNumber } = require('../utils/phoneValidation');

const parseJsonObject = (value) => {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
};

/**
 * Checks the fields that were sent. Returns { message } for the first problem, or
 * { values } with trimmed strings (phone in +91XXXXXXXXXX form) ready to store.
 */
const cleanAddressFields = (body, { partial = false } = {}) => {
  const limits = { label: 40, name: 120, address: 255, addressLine2: 255, landmark: 120, city: 100, state: 100, country: 100 };
  const required = ['name', 'phone', 'address', 'city', 'state', 'pincode'];
  const values = {};

  for (const key of Object.keys(limits)) {
    if (body[key] === undefined || body[key] === null) continue;
    const clean = String(body[key]).trim().replace(/\s+/g, ' ');
    if (clean.length > limits[key]) return { message: `${key} must be ${limits[key]} characters or fewer.` };
    if (/[<>]/.test(clean)) return { message: `${key} contains characters that are not allowed.` };
    values[key] = clean;
  }

  if (body.phone !== undefined && body.phone !== null) {
    const phoneCheck = validatePhoneNumber(body.phone);
    if (!phoneCheck.isValid) return { message: phoneCheck.message };
    values.phone = phoneCheck.formatted;
  }

  if (body.pincode !== undefined && body.pincode !== null) {
    const pin = String(body.pincode).trim();
    if (!/^[1-9][0-9]{5}$/.test(pin)) return { message: 'Pincode must be a 6-digit Indian PIN code.' };
    values.pincode = pin;
  }

  if (body.email !== undefined && body.email !== null) {
    const mail = String(body.email).trim();
    if (mail && !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(mail)) {
      return { message: 'Please enter a valid email address.' };
    }
    values.email = mail;
  }

  for (const key of required) {
    const sent = values[key];
    if ((!partial && !sent) || (partial && sent !== undefined && !sent)) {
      return { message: 'Name, phone, address, city, state, and pincode are required.' };
    }
  }

  return { values };
};

// Keeps Customer.address (a JSON snapshot of the default delivery address) in step,
// merging so the hospital and GST details stored alongside it are not lost.
const syncDefaultSnapshot = async (customerId, row) => {
  try {
    const customer = await Customer.findByPk(customerId, { attributes: ['id', 'address'] });
    if (!customer) return;
    await customer.update({
      address: {
        ...parseJsonObject(customer.address),
        fullName: row.name,
        phone: row.phone,
        email: row.email,
        address: row.address,
        city: row.city,
        state: row.state,
        pincode: row.pincode,
        country: row.country
      }
    });
  } catch (custErr) {
    console.error('Non-critical: Failed to update Customer.address snapshot:', custErr.message);
  }
};

/**
 * List all saved addresses for the authenticated customer
 * GET /customers/addresses
 */
const listAddresses = async (req, res) => {
  try {
    const customerId = req.customer.id;
    const addresses = await CustomerAddress.findAll({
      where: { customerId },
      order: [['isDefault', 'DESC'], ['createdAt', 'DESC']]
    });
    return res.json({ success: true, addresses });
  } catch (err) {
    console.error('Error fetching addresses:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Create a new saved address
 * POST /customers/addresses
 */
const createAddress = async (req, res) => {
  try {
    const customerId = req.customer.id;
    const checked = cleanAddressFields(req.body || {});
    if (checked.message) {
      return res.status(400).json({ success: false, message: checked.message });
    }
    const {
      label = 'Home',
      name,
      phone,
      email = '',
      address,
      addressLine2 = '',
      landmark = '',
      city,
      state,
      pincode,
      country = 'India'
    } = checked.values;
    const isDefault = Boolean((req.body || {}).isDefault);

    // Check count: if customer has no addresses yet, make this one default
    const existingCount = await CustomerAddress.count({ where: { customerId } });
    const shouldBeDefault = Boolean(isDefault || existingCount === 0);

    if (shouldBeDefault) {
      await CustomerAddress.update({ isDefault: false }, { where: { customerId } });
    }

    const newAddress = await CustomerAddress.create({
      customerId,
      label: (label || 'Home').trim(),
      name: name.trim(),
      phone: phone.trim(),
      email: (email || req.customer.email || '').trim(),
      address: address.trim(),
      addressLine2: (addressLine2 || '').trim(),
      landmark: (landmark || '').trim(),
      city: city.trim(),
      state: state.trim(),
      pincode: pincode.trim(),
      country: (country || 'India').trim(),
      isDefault: shouldBeDefault
    });

    // Also update Customer.address JSON snapshot if this is default
    if (shouldBeDefault) {
      await syncDefaultSnapshot(customerId, newAddress);
    }

    return res.status(201).json({
      success: true,
      message: 'Address saved successfully',
      address: newAddress
    });
  } catch (err) {
    console.error('Error creating address:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Get a single saved address by ID
 * GET /customers/addresses/:addressId
 */
const getAddress = async (req, res) => {
  try {
    const customerId = req.customer.id;
    const address = await CustomerAddress.findOne({
      where: { id: req.params.addressId, customerId }
    });
    if (!address) {
      return res.status(404).json({ success: false, message: 'Address not found' });
    }
    return res.json({ success: true, address });
  } catch (err) {
    console.error('Error fetching address:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Update a saved address
 * PUT /customers/addresses/:addressId
 */
const updateAddress = async (req, res) => {
  try {
    const customerId = req.customer.id;
    const address = await CustomerAddress.findOne({
      where: { id: req.params.addressId, customerId }
    });
    if (!address) {
      return res.status(404).json({ success: false, message: 'Address not found' });
    }

    const checked = cleanAddressFields(req.body || {}, { partial: true });
    if (checked.message) {
      return res.status(400).json({ success: false, message: checked.message });
    }
    const { isDefault } = req.body || {};
    const changes = { ...checked.values };
    if (changes.label === '') changes.label = 'Home';
    if (changes.country === '') changes.country = 'India';

    // A customer always keeps exactly one default address: it can be moved, not switched off
    if (isDefault) {
      await CustomerAddress.update({ isDefault: false }, { where: { customerId } });
      changes.isDefault = true;
    }

    await address.update(changes);
    if (address.isDefault) await syncDefaultSnapshot(customerId, address);

    return res.json({
      success: true,
      message: 'Address updated successfully',
      address
    });
  } catch (err) {
    console.error('Error updating address:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Set an address as default
 * PUT /customers/addresses/:addressId/default
 */
const setDefaultAddress = async (req, res) => {
  try {
    const customerId = req.customer.id;
    const address = await CustomerAddress.findOne({
      where: { id: req.params.addressId, customerId }
    });
    if (!address) {
      return res.status(404).json({ success: false, message: 'Address not found' });
    }

    await CustomerAddress.update({ isDefault: false }, { where: { customerId } });
    await address.update({ isDefault: true });
    await syncDefaultSnapshot(customerId, address);

    return res.json({
      success: true,
      message: 'Default address set successfully',
      address
    });
  } catch (err) {
    console.error('Error setting default address:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Delete a saved address
 * DELETE /customers/addresses/:addressId
 */
const deleteAddress = async (req, res) => {
  try {
    const customerId = req.customer.id;
    const address = await CustomerAddress.findOne({
      where: { id: req.params.addressId, customerId }
    });
    if (!address) {
      return res.status(404).json({ success: false, message: 'Address not found' });
    }

    const wasDefault = address.isDefault;
    await address.destroy();

    // If this was default, assign default to the most recent remaining address
    if (wasDefault) {
      const remaining = await CustomerAddress.findOne({
        where: { customerId },
        order: [['createdAt', 'DESC']]
      });
      if (remaining) {
        await remaining.update({ isDefault: true });
        await syncDefaultSnapshot(customerId, remaining);
      }
    }

    return res.json({ success: true, message: 'Address deleted successfully' });
  } catch (err) {
    console.error('Error deleting address:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = {
  listAddresses,
  createAddress,
  getAddress,
  updateAddress,
  setDefaultAddress,
  deleteAddress
};
