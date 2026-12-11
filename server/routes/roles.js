const router = require('express').Router();
const Role = require('../models/Role');
const User = require('../models/User');
const wrap = require('../utils/asyncHandler');
const { protect, requireRole } = require('../middleware/auth');
const { PERMISSIONS, ALL_KEYS } = require('../config/permissions');
const { logAudit } = require('../utils/audit');

// Only the Super Admin designs roles.
router.use(protect, requireRole('superadmin'));

router.get('/permissions', (req, res) => res.json(PERMISSIONS));

router.get(
  '/',
  wrap(async (req, res) => {
    const roles = await Role.find().sort({ name: 1 }).lean();
    const withCounts = await Promise.all(
      roles.map(async (r) => ({ ...r, staffCount: await User.countDocuments({ staffRole: r._id }) }))
    );
    res.json(withCounts);
  })
);

router.post(
  '/',
  wrap(async (req, res) => {
    const { name, description, permissions } = req.body;
    if (!name || !String(name).trim()) return res.status(400).json({ message: 'Role name is required' });
    const clean = (permissions || []).filter((p) => ALL_KEYS.includes(p));
    const role = await Role.create({ name: String(name).trim(), description, permissions: clean });
    await logAudit(req, 'role.create', role.name, `Permissions: ${clean.join(', ') || 'none'}`);
    res.status(201).json(role);
  })
);

router.put(
  '/:id',
  wrap(async (req, res) => {
    const role = await Role.findById(req.params.id);
    if (!role) return res.status(404).json({ message: 'Role not found' });
    const { name, description, permissions } = req.body;
    if (name !== undefined) role.name = String(name).trim();
    if (description !== undefined) role.description = description;
    if (permissions !== undefined) role.permissions = permissions.filter((p) => ALL_KEYS.includes(p));
    await role.save();
    await logAudit(req, 'role.update', role.name, `Permissions: ${role.permissions.join(', ') || 'none'}`);
    res.json(role);
  })
);

router.delete(
  '/:id',
  wrap(async (req, res) => {
    const role = await Role.findById(req.params.id);
    if (!role) return res.status(404).json({ message: 'Role not found' });
    // Staff holding this role fall back to "no role" (no access).
    await User.updateMany({ staffRole: role._id }, { staffRole: null });
    await role.deleteOne();
    await logAudit(req, 'role.delete', role.name);
    res.json({ message: 'Role deleted' });
  })
);

module.exports = router;
