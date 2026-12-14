'use strict';
const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { AdminUser, Role } = require('../models');
const { verifyAdmin } = require('../middleware/auth');
const { hasPermission, isSuperRole, isSuperAdminRole } = require('../middleware/rbac');

const EMAIL_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const isValidEmail = (email) => typeof email === 'string' && EMAIL_RE.test(email.trim());

// Active super admins other than `excludeId`. The panel must always keep at least one.
const countOtherActiveSuperAdmins = async (excludeId) => {
  const users = await AdminUser.findAll({
    where: { isActive: true },
    include: [{ model: Role, as: 'role' }],
  });
  return users.filter((u) => u.id !== excludeId && isSuperRole(u.role)).length;
};

// GET /api/admin-users - Fetch all admin/staff users with their associated Role
router.get('/', verifyAdmin, hasPermission('view_admin_users'), async (req, res) => {
  try {
    const users = await AdminUser.findAll({
      attributes: { exclude: ['password'] },
      include: [
        {
          model: Role,
          as: 'role',
          attributes: ['id', 'name', 'permissions']
        }
      ],
      order: [['id', 'ASC']]
    });

    res.json({ success: true, users });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/admin-users - Create new admin/staff user
router.post('/', verifyAdmin, hasPermission('manage_admin_users'), async (req, res) => {
  try {
    const { name, email, password, roleId, isActive } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'User name is required' });
    }
    if (!email || !String(email).trim()) {
      return res.status(400).json({ success: false, message: 'User email is required' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid email address' });
    }
    if (typeof password !== 'string' || password.trim().length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    }
    if (!roleId) {
      return res.status(400).json({ success: false, message: 'Role selection is required' });
    }

    const roleExists = await Role.findByPk(roleId);
    if (!roleExists) {
      return res.status(400).json({ success: false, message: 'Selected role does not exist' });
    }
    if (isSuperRole(roleExists) && !isSuperAdminRole(req.admin)) {
      return res.status(403).json({ success: false, message: 'Only a super admin can assign a full-access role' });
    }

    const existing = await AdminUser.findOne({ where: { email: email.trim().toLowerCase() } });
    if (existing) {
      return res.status(400).json({ success: false, message: 'An admin account with this email already exists' });
    }

    const hashedPassword = await bcrypt.hash(password.trim(), 10);
    const newUser = await AdminUser.create({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password: hashedPassword,
      roleId: Number(roleId),
      isActive: isActive !== undefined ? Boolean(isActive) : true,
    });

    const userWithRole = await AdminUser.findByPk(newUser.id, {
      attributes: { exclude: ['password'] },
      include: [{ model: Role, as: 'role', attributes: ['id', 'name', 'permissions'] }]
    });

    res.status(201).json({
      success: true,
      user: userWithRole,
      message: `Staff user "${name}" created successfully`
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/admin-users/:id - Update admin/staff user
router.put('/:id', verifyAdmin, hasPermission('manage_admin_users'), async (req, res) => {
  try {
    const user = await AdminUser.findByPk(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Staff user not found' });
    }

    const { name, email, password, roleId, isActive } = req.body;

    const isSelf = Boolean(req.admin && Number(req.admin.id) === Number(user.id));
    const wantsDeactivate = isActive !== undefined && !Boolean(isActive) && user.isActive;
    const wantsRoleChange = Boolean(roleId) && Number(roleId) !== Number(user.roleId);

    // Validate everything before changing anything, so a rejected request changes nothing
    if (email !== undefined && email !== null && String(email).trim() && !isValidEmail(email)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid email address' });
    }
    if (password !== undefined && password !== null && String(password) !== '') {
      if (typeof password !== 'string' || password.trim().length < 6) {
        return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
      }
    }

    if (isSelf && wantsDeactivate) {
      return res.status(400).json({ success: false, message: 'You cannot deactivate your own logged-in account' });
    }
    if (isSelf && wantsRoleChange) {
      return res.status(400).json({ success: false, message: 'You cannot change the role of your own logged-in account' });
    }

    let nextRole = null;
    if (wantsRoleChange) {
      nextRole = await Role.findByPk(roleId);
      if (!nextRole) {
        return res.status(400).json({ success: false, message: 'Selected role does not exist' });
      }
    }

    const currentRole = await Role.findByPk(user.roleId);
    const targetIsSuper = isSuperRole(currentRole);
    const callerIsSuper = isSuperAdminRole(req.admin);

    // Full-access accounts can only be managed, or created by promotion, by a super admin
    if (!callerIsSuper && (targetIsSuper || (nextRole && isSuperRole(nextRole)))) {
      return res.status(403).json({ success: false, message: 'Only a super admin can manage full-access accounts' });
    }

    const losesSuper = targetIsSuper && user.isActive &&
      (wantsDeactivate || (nextRole && !isSuperRole(nextRole)));
    if (losesSuper && (await countOtherActiveSuperAdmins(user.id)) === 0) {
      return res.status(400).json({
        success: false,
        message: 'This is the last active super admin. Give another active account full access first.',
      });
    }

    if (email && email.trim().toLowerCase() !== user.email) {
      const existing = await AdminUser.findOne({ where: { email: email.trim().toLowerCase() } });
      if (existing) {
        return res.status(400).json({ success: false, message: 'An admin account with this email already exists' });
      }
      user.email = email.trim().toLowerCase();
    }

    if (name && name.trim()) {
      user.name = name.trim();
    }

    if (nextRole) {
      user.roleId = Number(roleId);
    }

    if (isActive !== undefined) {
      user.isActive = Boolean(isActive);
    }

    if (typeof password === 'string' && password.trim().length >= 6) {
      user.password = await bcrypt.hash(password.trim(), 10);
    }

    await user.save();

    const updatedUser = await AdminUser.findByPk(user.id, {
      attributes: { exclude: ['password'] },
      include: [{ model: Role, as: 'role', attributes: ['id', 'name', 'permissions'] }]
    });

    res.json({
      success: true,
      user: updatedUser,
      message: `Staff user "${updatedUser.name}" updated successfully`
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/admin-users/:id - Delete staff user
router.delete('/:id', verifyAdmin, hasPermission('manage_admin_users'), async (req, res) => {
  try {
    const targetId = Number(req.params.id);
    const user = await AdminUser.findByPk(targetId);

    if (!user) {
      return res.status(404).json({ success: false, message: 'Staff user not found' });
    }

    if (req.admin && req.admin.id === targetId) {
      return res.status(400).json({ success: false, message: 'You cannot delete your own logged-in account' });
    }

    const adminCount = await AdminUser.count();
    if (adminCount <= 1) {
      return res.status(400).json({ success: false, message: 'Cannot delete the only remaining admin user' });
    }

    const targetRole = await Role.findByPk(user.roleId);
    if (isSuperRole(targetRole)) {
      if (!isSuperAdminRole(req.admin)) {
        return res.status(403).json({ success: false, message: 'Only a super admin can manage full-access accounts' });
      }
      if (user.isActive && (await countOtherActiveSuperAdmins(user.id)) === 0) {
        return res.status(400).json({
          success: false,
          message: 'This is the last active super admin and cannot be deleted.',
        });
      }
    }

    await user.destroy();
    res.json({ success: true, message: `Staff user "${user.name}" deleted successfully` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
