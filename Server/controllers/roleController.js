'use strict';
const { Role, AdminUser } = require('../models');
const { isSuperRole, isSuperAdminRole, isReservedSuperRoleName, parsePermissions } = require('../middleware/rbac');

// Only a super admin may hand out (or take over) super-admin access.
const grantsSuperAccess = (name, permissions) =>
  isSuperRole({ name, permissions }) || isReservedSuperRoleName(name);

const DEFAULT_MODULES = [
  { key: 'products', name: 'Products & Catalog' },
  { key: 'orders', name: 'Orders & Shipping' },
  { key: 'customers', name: 'Customers & CRM' },
  { key: 'coupons', name: 'Coupons & Marketing' },
  { key: 'inventory', name: 'Inventory & Stock' },
  { key: 'reports', name: 'Reports & Analytics' },
  { key: 'settings', name: 'Settings & Security' }
];

const createFullCrudPermissions = () => {
  const perm = {};
  DEFAULT_MODULES.forEach(mod => {
    perm[mod.key] = { create: true, read: true, update: true, delete: true };
  });
  return perm;
};

/**
 * GET /api/roles - Fetch all roles and permissions
 */
const getAllRoles = async (req, res) => {
  try {
    let roles = await Role.findAll({ order: [['id', 'ASC']] });

    // Seed default roles if table is empty
    if (roles.length === 0) {
      const fullCrud = createFullCrudPermissions();
      const defaultRoles = [
        { name: 'Super Admin', permissions: fullCrud },
      ];
      roles = await Role.bulkCreate(defaultRoles);
    }

    res.json({ success: true, roles, modules: DEFAULT_MODULES });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/roles/:id - Fetch single role by ID
 */
const getRoleById = async (req, res) => {
  try {
    const role = await Role.findByPk(req.params.id);
    if (!role) {
      return res.status(404).json({ success: false, message: 'Role not found' });
    }
    res.json({ success: true, role });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/roles - Create custom role
 */
const createRole = async (req, res) => {
  try {
    const { name, permissions } = req.body;
    const trimmedName = name ? name.trim() : '';

    if (!trimmedName) {
      return res.status(400).json({ success: false, message: 'Role name is required' });
    }

    // Case-insensitive uniqueness check
    const existing = await Role.findOne({
      where: Role.sequelize.where(
        Role.sequelize.fn('LOWER', Role.sequelize.col('name')),
        trimmedName.toLowerCase()
      )
    }).catch(() => null);

    if (existing) {
      return res.status(400).json({ success: false, message: `Role "${trimmedName}" already exists` });
    }

    const formattedPermissions = (typeof permissions === 'object' && permissions !== null)
      ? permissions
      : {};

    if (grantsSuperAccess(trimmedName, formattedPermissions) && !isSuperAdminRole(req.admin)) {
      return res.status(403).json({ success: false, message: 'Only a super admin can create a role with full access' });
    }

    const role = await Role.create({
      name: trimmedName,
      permissions: formattedPermissions
    });

    res.status(201).json({ success: true, role, message: 'Role created successfully' });
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError' || err.name === 'SequelizeValidationError') {
      const errMsg = err.errors && err.errors[0] ? err.errors[0].message : 'Role name must be unique';
      return res.status(400).json({ success: false, message: errMsg });
    }
    res.status(500).json({ success: false, message: err.message || 'Failed to create role' });
  }
};

/**
 * PUT /api/roles/:id - Update role permissions
 */
const updateRole = async (req, res) => {
  try {
    const role = await Role.findByPk(req.params.id);
    if (!role) {
      return res.status(404).json({ success: false, message: 'Role not found' });
    }

    const { name, permissions } = req.body;
    const updateData = {};

    const callerIsSuper = isSuperAdminRole(req.admin);
    const roleIsSuper = isSuperRole(role);
    const nextName = name && name.trim() ? name.trim() : role.name;
    const nextPermissions = permissions !== undefined ? parsePermissions(permissions) : role.permissions;
    const nextIsSuper = isSuperRole({ name: nextName, permissions: nextPermissions });

    if (!callerIsSuper && (roleIsSuper || grantsSuperAccess(nextName, nextPermissions))) {
      return res.status(403).json({ success: false, message: 'Only a super admin can change a full-access role' });
    }

    // Removing full access from a role must not leave the panel without any super admin
    if (roleIsSuper && !nextIsSuper) {
      const otherSuperAdmins = (await AdminUser.findAll({
        where: { isActive: true },
        include: [{ model: Role, as: 'role' }],
      })).filter((u) => u.roleId !== role.id && isSuperRole(u.role)).length;
      if (otherSuperAdmins === 0) {
        return res.status(400).json({
          success: false,
          message: 'This is the only full-access role in use. Give another active admin full access before changing it.',
        });
      }
    }

    if (name && name.trim()) {
      const trimmedName = name.trim();
      const existing = await Role.findOne({
        where: {
          [Role.sequelize.Sequelize.Op.and]: [
            Role.sequelize.where(
              Role.sequelize.fn('LOWER', Role.sequelize.col('name')),
              trimmedName.toLowerCase()
            ),
            { id: { [Role.sequelize.Sequelize.Op.ne]: req.params.id } }
          ]
        }
      }).catch(() => null);

      if (existing) {
        return res.status(400).json({ success: false, message: `Another role named "${trimmedName}" already exists` });
      }
      updateData.name = trimmedName;
    }

    if (permissions !== undefined) {
      updateData.permissions = (typeof permissions === 'object' && permissions !== null && !Array.isArray(permissions))
        ? permissions
        : parsePermissions(permissions);
    }

    await role.update(updateData);

    res.json({ success: true, role, message: 'Role updated successfully' });
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError' || err.name === 'SequelizeValidationError') {
      const errMsg = err.errors && err.errors[0] ? err.errors[0].message : 'Role name must be unique';
      return res.status(400).json({ success: false, message: errMsg });
    }
    res.status(500).json({ success: false, message: err.message || 'Failed to update role' });
  }
};

/**
 * DELETE /api/roles/:id - Delete an unused custom role.
 * Never deletes admin users: a role that is still assigned has to be emptied first.
 */
const deleteRole = async (req, res) => {
  try {
    const role = await Role.findByPk(req.params.id);
    if (!role) {
      return res.status(404).json({ success: false, message: 'Role not found' });
    }

    if (isSuperRole(role) || isReservedSuperRoleName(role.name)) {
      return res.status(403).json({ success: false, message: `"${role.name}" is a full-access system role and cannot be deleted` });
    }

    if (req.admin && Number(req.admin.roleId) === Number(role.id)) {
      return res.status(403).json({ success: false, message: 'You cannot delete the role assigned to your own account' });
    }

    const assignedUsers = await AdminUser.count({ where: { roleId: role.id } });
    if (assignedUsers > 0) {
      return res.status(409).json({
        success: false,
        message: `Role "${role.name}" is assigned to ${assignedUsers} admin user(s). Move them to another role first.`,
        assignedUsers,
      });
    }

    await role.destroy();
    res.json({
      success: true,
      message: `Role "${role.name}" deleted successfully`
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/roles/modules - Fetch system module definitions
 */
const getModules = async (req, res) => {
  res.json({ success: true, modules: DEFAULT_MODULES });
};

module.exports = {
  getAllRoles,
  getRoleById,
  createRole,
  updateRole,
  deleteRole,
  getModules,
  DEFAULT_MODULES,
};
