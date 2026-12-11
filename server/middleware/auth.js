const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { ALL_KEYS } = require('../config/permissions');

// Super admin: everything. Staff: only what their assigned role grants (no role = nothing).
// Students: nothing.
function permissionsOf(user) {
  if (!user) return [];
  if (user.role === 'superadmin') return ALL_KEYS;
  if (user.role === 'staff' && user.staffRole && Array.isArray(user.staffRole.permissions)) {
    return user.staffRole.permissions;
  }
  return [];
}

function signToken(user) {
  return jwt.sign({ id: user._id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

function publicUser(u) {
  return {
    id: u._id,
    name: u.name,
    email: u.email,
    role: u.role,
    phone: u.phone,
    school: u.school,
    board: u.board,
    grade: u.grade,
    staffRole: u.staffRole && u.staffRole.name ? { id: u.staffRole._id, name: u.staffRole.name } : null,
    permissions: permissionsOf(u),
  };
}

async function protect(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ message: 'Please log in to continue' });

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).populate('staffRole');
    if (!user || !user.active) {
      return res.status(401).json({ message: 'Account not found or deactivated' });
    }
    req.user = user;
    req.permissions = permissionsOf(user);
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Session expired, please log in again' });
  }
}

const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user.role)
    ? next()
    : res.status(403).json({ message: 'You do not have access to this area' });

// Passes if the user is super admin or holds ANY of the listed permissions.
const requirePerm = (...perms) => (req, res, next) =>
  req.user.role === 'superadmin' || perms.some((p) => req.permissions.includes(p))
    ? next()
    : res.status(403).json({ message: 'Your role does not allow this action' });

const hasPerm = (req, ...perms) =>
  req.user.role === 'superadmin' || perms.some((p) => req.permissions.includes(p));

module.exports = { protect, requireRole, requirePerm, hasPerm, signToken, publicUser, permissionsOf };
