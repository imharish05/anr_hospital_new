'use strict';
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { signAccessToken, signRefreshToken, verifyAccessToken, verifyRefreshToken } = require('../config/jwt');
const { Customer, AdminUser, Role, SiteSetting } = require('../models');
const { isSuperRole, isSuperAdminRole, parsePermissions } = require('../middleware/rbac');
const { v4: uuidv4 } = require('uuid');
const { validatePhoneNumber } = require('../utils/phoneValidation');
const {
  sendLoginOtpEmail,
  sendOtpEmail,
  sendFraudOtpEmail,
  sendWelcomeEmail,
  sendPasswordChangedEmail,
} = require('../services/emailService');


const validateEmail = (email) => {
  if (!email) return { isValid: false, message: 'Email address is required' };
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  if (!emailRegex.test(email.trim())) {
    return { isValid: false, message: 'Please enter a valid email address' };
  }
  return { isValid: true };
};

const validatePassword = (password) => {
  if (!password) return { isValid: false, message: 'Password is required' };
  if (password.length < 6) {
    return { isValid: false, message: 'Password must be at least 6 characters long' };
  }
  return { isValid: true };
};

// ── Customer Auth ─────────────────────────────────────────────────────────────
const register = async (req, res) => {
  try {
    const { name, email, password, phone } = req.body || {};
    if (!name || !email || !password || !phone) return res.status(400).json({ success: false, message: 'Name, email, password, and phone number are required' });

    const emailValidation = validateEmail(email);
    if (!emailValidation.isValid) {
      return res.status(400).json({ success: false, message: emailValidation.message });
    }

    const passwordValidation = validatePassword(password);
    if (!passwordValidation.isValid) {
      return res.status(400).json({ success: false, message: passwordValidation.message });
    }

    const phoneValidation = validatePhoneNumber(phone);
    if (!phoneValidation.isValid) {
      return res.status(400).json({ success: false, message: phoneValidation.message });
    }

    const exists = await Customer.findOne({ where: { email } });
    if (exists) return res.status(409).json({ success: false, message: 'Email already registered' });

    const hashed = await bcrypt.hash(password, 12);
    const referralCode = uuidv4().slice(0, 8).toUpperCase();
    const customer = await Customer.create({
      name,
      email,
      password: hashed,
      phone: phoneValidation.formatted,
      referralCode
    });

    const token = signAccessToken({ id: customer.id, type: 'CUSTOMER' });
    const refreshToken = signRefreshToken({ id: customer.id, type: 'CUSTOMER' });

    sendWelcomeEmail(customer.email, customer.name).catch(err =>
      console.error('[authController] Failed to send welcome email:', err.message)
    );

    res.status(201).json({ success: true, token, refreshToken });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const login = async (req, res) => {
  try {
    const { email, password } = req.body || {};
    const customer = await Customer.findOne({ where: { email } });
    if (!customer || !await bcrypt.compare(password, customer.password))
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    if (!customer.isActive) return res.status(403).json({ success: false, message: 'Account suspended' });

    const token = signAccessToken({ id: customer.id, type: 'CUSTOMER' });
    const refreshToken = signRefreshToken({ id: customer.id, type: 'CUSTOMER' });
    res.json({ success: true, token, refreshToken });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── Customer profile helpers ─────────────────────────────────────────────────
// Customer.address is a JSON column; MariaDB hands it back as a string.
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

// The one shape every customer-facing auth response returns. Tax details
// live inside the address JSON, next to the default delivery address snapshot.
const buildCustomerPayload = (customer) => {
  const extra = parseJsonObject(customer.address);
  return {
    id: customer.id,
    name: customer.name,
    email: customer.email,
    phone: customer.phone || '',
    gstin: extra.gstin || '',
    legalEntityName: extra.legalEntityName || '',
    address: extra,
  };
};

const NAME_MAX = 120;
const LEGAL_NAME_MAX = 150;
const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/;

const validateCustomerName = (name) => {
  const clean = String(name || '').trim().replace(/\s+/g, ' ');
  if (clean.length < 2) return { isValid: false, message: 'Please enter your full name' };
  if (clean.length > NAME_MAX) return { isValid: false, message: `Name must be ${NAME_MAX} characters or fewer` };
  if (/[<>]/.test(clean)) return { isValid: false, message: 'Name contains characters that are not allowed' };
  return { isValid: true, value: clean };
};

const generateOtp = () => {
  const otp = crypto.randomInt(100000, 999999).toString();
  return { otp, hashedOtp: crypto.createHash('sha256').update(otp).digest('hex') };
};

// ── Email OTP Login Store & Handlers ─────────────────────────────────────────
const loginOtpStore = new Map(); // cleanEmail -> { hashedOtp, expiry, customerId, attempts }
const signupOtpStore = new Map(); // cleanEmail -> { hashedOtp, expiry, attempts, pending: { name, email, phone, hospital } }

/**
 * Email OTP Login - Step 1:
 * Sends a 6-digit code to an EXISTING customer. An unknown email gets a 404 that
 * points to account creation; accounts are only ever created by the signup flow below.
 */
const sendLoginOtp = async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!email) {
      return res.status(400).json({ success: false, message: 'Please enter your email address' });
    }

    const emailValidation = validateEmail(email);
    if (!emailValidation.isValid) {
      return res.status(400).json({ success: false, message: emailValidation.message });
    }

    const cleanEmail = email.trim().toLowerCase();

    const customer = await Customer.findOne({ where: { email: cleanEmail } });
    if (!customer) {
      return res.status(404).json({
        success: false,
        code: 'ACCOUNT_NOT_FOUND',
        message: 'No account found for this email. Create an account to continue.'
      });
    }

    if (!customer.isActive) {
      return res.status(403).json({ success: false, message: 'Account is suspended. Please contact ANR support.' });
    }

    const { otp, hashedOtp } = generateOtp();
    const expiry = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    loginOtpStore.set(cleanEmail, {
      hashedOtp,
      expiry,
      customerId: customer.id,
      attempts: 0
    });

    // Send email using configured Nodemailer
    try {
      await sendLoginOtpEmail(cleanEmail, customer.name || 'Healthcare Professional', otp);
    } catch (emailErr) {
      console.error('[sendLoginOtp] Nodemailer error:', emailErr.message);
      loginOtpStore.delete(cleanEmail);
      return res.status(503).json({
        success: false,
        message: 'We could not send the verification email right now. Please check the address and try again in a minute.'
      });
    }

    return res.json({
      success: true,
      message: `Verification code sent to ${cleanEmail}`
    });
  } catch (err) {
    console.error('[sendLoginOtp] Server error:', err.message);
    return res.status(500).json({ success: false, message: err.message || 'Server error occurred' });
  }
};

/**
 * Account creation - Step 1:
 * Validates the details, refuses an email that already has an account, and emails a
 * 6-digit code. Nothing is written to the database yet: the details wait in memory
 * until the code is verified.
 */
const sendSignupOtp = async (req, res) => {
  try {
    const { name, email, phone } = req.body || {};

    const nameValidation = validateCustomerName(name);
    if (!nameValidation.isValid) {
      return res.status(400).json({ success: false, field: 'name', message: nameValidation.message });
    }

    const emailValidation = validateEmail(String(email || ''));
    if (!emailValidation.isValid) {
      return res.status(400).json({ success: false, field: 'email', message: emailValidation.message });
    }

    const phoneValidation = validatePhoneNumber(phone);
    if (!phoneValidation.isValid) {
      return res.status(400).json({ success: false, field: 'phone', message: phoneValidation.message });
    }

    const cleanEmail = String(email).trim().toLowerCase();

    const exists = await Customer.findOne({ where: { email: cleanEmail }, attributes: ['id'] });
    if (exists) {
      return res.status(409).json({
        success: false,
        code: 'EMAIL_EXISTS',
        field: 'email',
        message: 'An account already exists for this email. Sign in instead.'
      });
    }

    const { otp, hashedOtp } = generateOtp();
    signupOtpStore.set(cleanEmail, {
      hashedOtp,
      expiry: new Date(Date.now() + 10 * 60 * 1000),
      attempts: 0,
      pending: {
        name: nameValidation.value,
        email: cleanEmail,
        phone: phoneValidation.formatted,
      }
    });

    try {
      await sendLoginOtpEmail(cleanEmail, nameValidation.value, otp);
    } catch (emailErr) {
      console.error('[sendSignupOtp] Nodemailer error:', emailErr.message);
      signupOtpStore.delete(cleanEmail);
      return res.status(503).json({
        success: false,
        message: 'We could not send the verification email right now. Please check the address and try again in a minute.'
      });
    }

    return res.json({ success: true, message: `Verification code sent to ${cleanEmail}` });
  } catch (err) {
    console.error('[sendSignupOtp] Server error:', err.message);
    return res.status(500).json({ success: false, message: 'Could not start account creation. Please try again.' });
  }
};

/**
 * Account creation - Step 2:
 * Checks the emailed code and only then creates the customer and signs them in.
 */
const verifySignupOtp = async (req, res) => {
  try {
    const { email, otp } = req.body || {};
    if (!email || !otp) {
      return res.status(400).json({ success: false, message: 'Email and 6-digit verification code are required' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const cleanOtp = String(otp).trim();

    const entry = signupOtpStore.get(cleanEmail);
    if (!entry) {
      return res.status(400).json({
        success: false,
        message: 'No active verification code found for this email. Please request a new code.'
      });
    }

    if (new Date() > new Date(entry.expiry)) {
      signupOtpStore.delete(cleanEmail);
      return res.status(400).json({
        success: false,
        message: 'Verification code has expired. Please request a new code.'
      });
    }

    entry.attempts = (entry.attempts || 0) + 1;
    if (entry.attempts > 5) {
      signupOtpStore.delete(cleanEmail);
      return res.status(400).json({
        success: false,
        message: 'Too many incorrect attempts. Please request a new verification code.'
      });
    }

    const inputHash = crypto.createHash('sha256').update(cleanOtp).digest('hex');
    if (inputHash !== entry.hashedOtp) {
      return res.status(400).json({
        success: false,
        message: 'Incorrect verification code. Please check your email and try again.'
      });
    }

    signupOtpStore.delete(cleanEmail);
    const { name, phone } = entry.pending;

    // Someone may have registered this email while the code was in the inbox
    const exists = await Customer.findOne({ where: { email: cleanEmail }, attributes: ['id'] });
    if (exists) {
      return res.status(409).json({
        success: false,
        code: 'EMAIL_EXISTS',
        message: 'An account already exists for this email. Sign in instead.'
      });
    }

    // Sign-in is by emailed code, so the password column only needs an unguessable value
    const hashed = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12);
    let customer;
    try {
      customer = await Customer.create({
        name,
        email: cleanEmail,
        password: hashed,
        phone,
        address: {},
        referralCode: uuidv4().slice(0, 8).toUpperCase(),
        isActive: true
      });
    } catch (createErr) {
      if (createErr.name === 'SequelizeUniqueConstraintError') {
        return res.status(409).json({
          success: false,
          code: 'EMAIL_EXISTS',
          message: 'An account already exists for this email. Sign in instead.'
        });
      }
      throw createErr;
    }

    sendWelcomeEmail(customer.email, customer.name).catch((mailErr) =>
      console.error('[verifySignupOtp] Failed to send welcome email:', mailErr.message)
    );

    return res.status(201).json({
      success: true,
      message: 'Account created successfully',
      token: signAccessToken({ id: customer.id, type: 'CUSTOMER' }),
      refreshToken: signRefreshToken({ id: customer.id, type: 'CUSTOMER' }),
      customer: buildCustomerPayload(customer)
    });
  } catch (err) {
    console.error('[verifySignupOtp] Server error:', err.message);
    return res.status(500).json({ success: false, message: 'Could not create the account. Please try again.' });
  }
};

/**
 * Fast Email OTP Login - Step 2:
 * Verifies submitted 6-digit OTP against loginOtpStore, issues JWT tokens, returns session.
 */
const verifyLoginOtp = async (req, res) => {
  try {
    const { email, otp } = req.body || {};
    if (!email || !otp) {
      return res.status(400).json({ success: false, message: 'Email and 6-digit verification code are required' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanOtp = String(otp).trim();

    const entry = loginOtpStore.get(cleanEmail);
    if (!entry) {
      return res.status(400).json({
        success: false,
        message: 'No active verification code found for this email. Please request a new code.'
      });
    }

    if (new Date() > new Date(entry.expiry)) {
      loginOtpStore.delete(cleanEmail);
      return res.status(400).json({
        success: false,
        message: 'Verification code has expired. Please request a new code.'
      });
    }

    entry.attempts = (entry.attempts || 0) + 1;
    if (entry.attempts > 5) {
      loginOtpStore.delete(cleanEmail);
      return res.status(400).json({
        success: false,
        message: 'Too many incorrect attempts. Please request a new verification code.'
      });
    }

    const inputHash = crypto.createHash('sha256').update(cleanOtp).digest('hex');
    if (inputHash !== entry.hashedOtp) {
      return res.status(400).json({
        success: false,
        message: 'Incorrect verification code. Please check your email and try again.'
      });
    }

    // OTP is valid - clear one-time token
    loginOtpStore.delete(cleanEmail);

    const customer = await Customer.findByPk(entry.customerId, {
      attributes: { exclude: ['password'] }
    });

    if (!customer || !customer.isActive) {
      return res.status(403).json({ success: false, message: 'Account is inactive or not found.' });
    }

    const token = signAccessToken({ id: customer.id, type: 'CUSTOMER' });
    const refreshToken = signRefreshToken({ id: customer.id, type: 'CUSTOMER' });

    return res.json({
      success: true,
      message: 'Signed in successfully',
      token,
      refreshToken,
      customer: buildCustomerPayload(customer)
    });
  } catch (err) {
    console.error('[verifyLoginOtp] Server error:', err.message);
    return res.status(500).json({ success: false, message: err.message || 'Server error occurred' });
  }
};

const getProfile = async (req, res) => {
  res.json({ success: true, customer: buildCustomerPayload(req.customer) });
};

/**
 * Updates only the fields that were sent. GSTIN and legal entity name are
 * merged into the address JSON so the saved delivery address snapshot is kept.
 */
const updateProfile = async (req, res) => {
  try {
    const { name, phone, gstin, legalEntityName, address, whatsappOptIn } = req.body || {};
    const changes = {};

    if (name !== undefined) {
      const nameValidation = validateCustomerName(name);
      if (!nameValidation.isValid) {
        return res.status(400).json({ success: false, field: 'name', message: nameValidation.message });
      }
      changes.name = nameValidation.value;
    }

    if (phone !== undefined) {
      if (phone && String(phone).trim()) {
        const phoneValidation = validatePhoneNumber(phone);
        if (!phoneValidation.isValid) {
          return res.status(400).json({ success: false, field: 'phone', message: phoneValidation.message });
        }
        changes.phone = phoneValidation.formatted;
      } else {
        changes.phone = null;
      }
    }

    const extra = { ...parseJsonObject(req.customer.address) };
    let extraChanged = false;

    if (address !== undefined && address && typeof address === 'object' && !Array.isArray(address)) {
      Object.assign(extra, address);
      extraChanged = true;
    }

    if (gstin !== undefined) {
      const cleanGstin = String(gstin || '').trim().toUpperCase();
      if (cleanGstin && !GSTIN_REGEX.test(cleanGstin)) {
        return res.status(400).json({
          success: false,
          field: 'gstin',
          message: 'GSTIN must be 15 characters, for example 29ABCDE1234F1Z5'
        });
      }
      extra.gstin = cleanGstin;
      extraChanged = true;
    }

    if (legalEntityName !== undefined) {
      const cleanLegal = String(legalEntityName || '').trim().replace(/\s+/g, ' ');
      if (cleanLegal.length > LEGAL_NAME_MAX || /[<>]/.test(cleanLegal)) {
        return res.status(400).json({
          success: false,
          field: 'legalEntityName',
          message: `Registered name must be ${LEGAL_NAME_MAX} characters or fewer`
        });
      }
      extra.legalEntityName = cleanLegal;
      extraChanged = true;
    }

    if (extraChanged) changes.address = extra;
    if (whatsappOptIn !== undefined) changes.whatsappOptIn = Boolean(whatsappOptIn);

    if (Object.keys(changes).length > 0) {
      await req.customer.update(changes);
    }
    res.json({ success: true, message: 'Profile updated', customer: buildCustomerPayload(req.customer) });
  } catch (err) {
    console.error('[updateProfile] Server error:', err.message);
    res.status(500).json({ success: false, message: 'Could not save your profile. Please try again.' });
  }
};

// ── Admin Auth ────────────────────────────────────────────────────────────────

// What the Admin UI receives about the signed-in admin. Super-admin status comes
// from the same role rule the API enforces (middleware/rbac isSuperRole), so the
// pages the UI shows always match what the server will allow.
const buildAdminPayload = (admin) => {
  const role = admin.role;
  const roleName = role?.name || '';
  // verifyAdmin treats an account whose role row is missing as super admin; mirror it
  const isSuper = role ? isSuperRole(role) : true;
  return {
    id: admin.id,
    name: admin.name,
    email: admin.email,
    role: roleName || (isSuper ? 'Super Admin' : 'Staff User'),
    permissions: isSuper ? { all: true } : parsePermissions(role?.permissions),
  };
};

const adminLogin = async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required' });
    }

    const admin = await AdminUser.findOne({ where: { email: email.trim() }, include: [{ association: 'role' }] });
    if (!admin || !await bcrypt.compare(password, admin.password))
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    if (!admin.isActive) return res.status(403).json({ success: false, message: 'Account suspended' });

    await admin.update({ lastLogin: new Date() });
    const token = signAccessToken({ id: admin.id, type: 'ADMIN' });
    const refreshToken = signRefreshToken({ id: admin.id, type: 'ADMIN' });

    res.json({ success: true, token, refreshToken, admin: buildAdminPayload(admin) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const refresh = async (req, res) => {
  try {
    const { refreshToken } = req.body || {};
    if (!refreshToken) {
      return res.status(400).json({ success: false, message: 'Refresh token is required' });
    }

    const decoded = verifyRefreshToken(refreshToken);

    // A refresh token is only as good as the account behind it: a deleted or
    // suspended account must not be able to mint new access tokens.
    let type = decoded.type;
    let account = null;
    if (type === 'ADMIN') {
      account = await AdminUser.findByPk(decoded.id, { attributes: ['id', 'isActive'] });
    } else if (type === 'CUSTOMER') {
      account = await Customer.findByPk(decoded.id, { attributes: ['id', 'isActive'] });
    } else {
      // Legacy tokens without a type: customer first, then admin (same order as /auth/me)
      account = await Customer.findByPk(decoded.id, { attributes: ['id', 'isActive'] });
      if (!account || !account.isActive) {
        account = await AdminUser.findByPk(decoded.id, { attributes: ['id', 'isActive'] });
      }
      type = undefined;
    }
    if (!account || !account.isActive) {
      return res.status(401).json({ success: false, message: 'Account not found or inactive' });
    }

    const newAccessToken = signAccessToken(type ? { id: decoded.id, type } : { id: decoded.id });
    return res.json({ success: true, token: newAccessToken });
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Invalid or expired refresh token' });
  }
};

const getRefreshToken = async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'No access token provided' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = verifyAccessToken(token);
    const newRefreshToken = signRefreshToken({ id: decoded.id, type: decoded.type });
    return res.json({ success: true, refreshToken: newRefreshToken });
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Invalid or expired access token' });
  }
};

const getMe = async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'No token provided' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = verifyAccessToken(token);

    // If token explicitly identified as ADMIN
    if (decoded.type === 'ADMIN') {
      const admin = await AdminUser.findByPk(decoded.id, {
        include: [{ association: 'role' }],
        attributes: { exclude: ['password'] }
      });
      if (admin && admin.isActive) {
        return res.json({ success: true, admin: buildAdminPayload(admin) });
      }
      return res.status(401).json({ success: false, message: 'Admin user not found or inactive' });
    }

    // If token explicitly identified as CUSTOMER
    if (decoded.type === 'CUSTOMER') {
      const customer = await Customer.findByPk(decoded.id, {
        attributes: { exclude: ['password'] }
      });
      if (customer && customer.isActive) {
        return res.json({ success: true, customer });
      }
      return res.status(401).json({ success: false, message: 'Customer not found or inactive' });
    }

    // Legacy tokens without type property: Check Customer first, then AdminUser
    const customer = await Customer.findByPk(decoded.id, {
      attributes: { exclude: ['password'] }
    });
    if (customer && customer.isActive) {
      return res.json({ success: true, customer });
    }

    const admin = await AdminUser.findByPk(decoded.id, {
      include: [{ association: 'role' }],
      attributes: { exclude: ['password'] }
    });
    if (admin && admin.isActive) {
      return res.json({ success: true, admin: buildAdminPayload(admin) });
    }

    return res.status(401).json({ success: false, message: 'User not found or inactive' });
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Invalid or expired token' });
  }
};

const adminRegister = async (req, res) => {
  try {
    // This endpoint always creates a full-access (ADMIN role) account
    if (!isSuperAdminRole(req.admin)) {
      return res.status(403).json({ success: false, message: 'Only a super admin can register another full-access admin' });
    }

    const { name, email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required' });
    }

    const emailValidation = validateEmail(email);
    if (!emailValidation.isValid) {
      return res.status(400).json({ success: false, message: emailValidation.message });
    }

    const passwordValidation = validatePassword(password);
    if (!passwordValidation.isValid) {
      return res.status(400).json({ success: false, message: passwordValidation.message });
    }

    let [role] = await Role.findOrCreate({
      where: { name: 'ADMIN' },
      defaults: { permissions: { all: true } }
    });

    const hashed = await bcrypt.hash(password, 12);
    const cleanEmail = email.trim().toLowerCase();
    const adminName = name || cleanEmail.split('@')[0] || 'Admin User';

    // Never touch an existing account here: resetting its password or role is done
    // from Admin Users, by someone allowed to manage admin users.
    let admin = await AdminUser.findOne({ where: { email: cleanEmail } });
    if (admin) {
      return res.status(409).json({ success: false, message: 'An admin account with this email already exists' });
    }

    admin = await AdminUser.create({
      name: adminName,
      email: cleanEmail,
      password: hashed,
      roleId: role.id,
      isActive: true
    });

    return res.status(201).json({
      success: true,
      message: 'Admin registered successfully',
      admin: { id: admin.id, name: admin.name, email: admin.email }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

// ── Forgot / Reset Password (OTP flow) ───────────────────────────────────────

// ── Checkout Fraud Verification OTP ──────────────────────────────────────────
const checkoutOtpStore = new Map(); // targetEmail -> { hashedOtp, expiry }

const sendCheckoutOtp = async (req, res) => {
  try {
    const { email, name } = req.body || {};
    const targetEmail = (email || req.customer?.email || '').trim().toLowerCase();
    if (!targetEmail) return res.status(400).json({ success: false, message: 'Email address is required' });

    const emailValidation = validateEmail(targetEmail);
    if (!emailValidation.isValid) {
      return res.status(400).json({ success: false, message: emailValidation.message });
    }

    const otp = crypto.randomInt(100000, 999999).toString();
    const hashedOtp = crypto.createHash('sha256').update(otp).digest('hex');
    const expiry = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    // Store in-memory for all checkouts (both guest and registered users)
    checkoutOtpStore.set(targetEmail, { hashedOtp, expiry });

    let emailSent = true;
    try {
      await sendFraudOtpEmail(targetEmail, name || req.customer?.name || 'Customer', otp);
    } catch (emailErr) {
      emailSent = false;
      console.warn(`[Checkout OTP] Email delivery failed (${emailErr.message}).`);
    }

    return res.json({
      success: true,
      message: emailSent
        ? `Verification OTP sent to ${targetEmail}`
        : `Verification code sent to ${targetEmail}. Please check your spam folder or contact support if not received.`
    });
  } catch (err) {
    console.error('[sendCheckoutOtp] Error:', err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
};

const verifyCheckoutOtp = async (req, res) => {
  try {
    const { email, otp } = req.body || {};
    const targetEmail = (email || req.customer?.email || '').trim().toLowerCase();
    if (!targetEmail || !otp) {
      return res.status(400).json({ success: false, message: 'Email and 6-digit verification code are required' });
    }

    const inputHash = crypto.createHash('sha256').update(otp.toString().trim()).digest('hex');
    let isValid = false;

    // Check in-memory store
    const memEntry = checkoutOtpStore.get(targetEmail);
    if (memEntry) {
      if (new Date() > new Date(memEntry.expiry)) {
        checkoutOtpStore.delete(targetEmail);
        return res.status(400).json({ success: false, message: 'Verification code has expired. Please resend.' });
      }
      if (memEntry.hashedOtp === inputHash) {
        isValid = true;
        checkoutOtpStore.delete(targetEmail);
      }
    }

    if (!isValid) {
      return res.status(400).json({ success: false, message: 'Incorrect or expired 6-digit verification code. Please try again.' });
    }

    return res.json({ success: true, message: 'Security verification successful' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

const { signResetToken, verifyResetToken } = require('../config/jwt');

/**
 * Step 1 — Customer submits their email.
 * Generates a 6-digit OTP, stores a SHA-256 hash of it in the DB (10 min expiry),
 * and sends the plain OTP to the customer's email via Gmail.
 */
const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!email) return res.status(400).json({ success: false, message: 'Email address is required' });

    const emailValidation = validateEmail(email);
    if (!emailValidation.isValid) {
      return res.status(400).json({ success: false, message: emailValidation.message });
    }

    const customer = await Customer.findOne({ where: { email: email.trim().toLowerCase() } });

    // Always respond with success to prevent email enumeration
    if (!customer) {
      return res.json({ success: true, message: 'If that email is registered, an OTP has been sent.' });
    }

    // Generate a cryptographically secure 6-digit OTP
    const otp = crypto.randomInt(100000, 999999).toString();

    // Store only the hash — never the plain OTP
    const hashedOtp = crypto.createHash('sha256').update(otp).digest('hex');
    const expiry = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    await customer.update({
      passwordResetToken: hashedOtp,
      passwordResetExpiry: expiry,
    });

    try {
      await sendOtpEmail(customer.email, customer.name, otp);
    } catch (emailErr) {
      console.error('OTP email failed:', emailErr.message);
      // Clear the token so the user can retry cleanly
      await customer.update({ passwordResetToken: null, passwordResetExpiry: null });
      return res.status(500).json({ success: false, message: 'Failed to send OTP email. Please try again.' });
    }

    return res.json({ success: true, message: 'If that email is registered, an OTP has been sent.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Step 2 — Customer submits the 6-digit OTP.
 * Validates the OTP hash and expiry. On success, clears the OTP (one-time use)
 * and returns a short-lived resetToken JWT (10 min) the frontend uses for step 3.
 */
const verifyOtp = async (req, res) => {
  try {
    const { email, otp } = req.body || {};
    if (!email || !otp) {
      return res.status(400).json({ success: false, message: 'Email and OTP are required' });
    }

    const customer = await Customer.findOne({ where: { email: email.trim().toLowerCase() } });

    if (!customer || !customer.passwordResetToken || !customer.passwordResetExpiry) {
      return res.status(400).json({ success: false, message: 'OTP not found or already used. Please request a new one.' });
    }

    // Check expiry first
    if (new Date() > new Date(customer.passwordResetExpiry)) {
      await customer.update({ passwordResetToken: null, passwordResetExpiry: null });
      return res.status(400).json({ success: false, message: 'OTP has expired. Please request a new one.' });
    }

    // Verify the OTP hash
    const hashedOtp = crypto.createHash('sha256').update(otp.toString().trim()).digest('hex');
    if (hashedOtp !== customer.passwordResetToken) {
      return res.status(400).json({ success: false, message: 'Incorrect OTP. Please try again.' });
    }

    // OTP correct — clear it (one-time use)
    await customer.update({ passwordResetToken: null, passwordResetExpiry: null });

    // Issue a short-lived reset token so step 3 can proceed
    const resetToken = signResetToken({ id: customer.id });

    return res.json({ success: true, resetToken });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Step 3 — Customer submits their new password.
 * Verifies the resetToken JWT from step 2 and updates the password.
 */
const resetPassword = async (req, res) => {
  try {
    const { resetToken, password } = req.body || {};
    if (!resetToken || !password) {
      return res.status(400).json({ success: false, message: 'Reset token and new password are required' });
    }

    const passwordValidation = validatePassword(password);
    if (!passwordValidation.isValid) {
      return res.status(400).json({ success: false, message: passwordValidation.message });
    }

    // Verify the OTP-issued reset token
    let decoded;
    try {
      decoded = verifyResetToken(resetToken);
    } catch {
      return res.status(400).json({ success: false, message: 'Your session has expired. Please start the reset process again.' });
    }

    const customer = await Customer.findByPk(decoded.id);
    if (!customer || !customer.isActive) {
      return res.status(400).json({ success: false, message: 'Account not found.' });
    }

    const hashed = await bcrypt.hash(password, 12);
    await customer.update({ password: hashed });

    sendPasswordChangedEmail(customer.email, customer.name).catch(err =>
      console.error('[authController] Failed to send password reset confirmation email:', err.message)
    );

    return res.json({ success: true, message: 'Password reset successfully. You can now sign in.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Customer changes password while logged in.
 * Requires: { currentPassword, newPassword }
 */
const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: 'Current password and new password are required' });
    }

    const passwordValidation = validatePassword(newPassword);
    if (!passwordValidation.isValid) {
      return res.status(400).json({ success: false, message: passwordValidation.message });
    }

    const customer = await Customer.findByPk(req.customer.id);
    if (!customer) {
      return res.status(404).json({ success: false, message: 'Customer not found' });
    }

    const isMatch = await bcrypt.compare(currentPassword, customer.password);
    if (!isMatch) {
      return res.status(400).json({ success: false, message: 'Current password is incorrect' });
    }

    const hashed = await bcrypt.hash(newPassword, 12);
    await customer.update({ password: hashed });

    sendPasswordChangedEmail(customer.email, customer.name).catch(err =>
      console.error('[authController] Failed to send password changed alert:', err.message)
    );

    return res.json({ success: true, message: 'Password updated successfully' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = {
  register, login, sendLoginOtp, verifyLoginOtp, sendSignupOtp, verifySignupOtp, getProfile, updateProfile, changePassword,
  adminLogin, adminRegister,
  refresh, getRefreshToken, getMe,
  forgotPassword, verifyOtp, resetPassword,
  sendCheckoutOtp, verifyCheckoutOtp,
};
