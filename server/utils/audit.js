const AuditLog = require('../models/AuditLog');

async function logAudit(req, action, target = '', details = '') {
  try {
    if (!req?.user) return;
    await AuditLog.create({
      actor: req.user._id,
      actorName: req.user.name || req.user.email || 'Admin',
      actorRole: req.user.role || 'staff',
      action: String(action).slice(0, 80),
      target: String(target).slice(0, 160),
      details: String(details).slice(0, 400),
    });
  } catch (err) {
    console.error('Audit log error:', err.message);
  }
}

module.exports = { logAudit };
