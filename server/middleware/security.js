// Small dependency-free security helpers for this teaching project.
// Rate limits are process-local; use a shared store when horizontally scaling.
function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), display-capture=(self)');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  }
  next();
}

function rateLimit({ windowMs = 60000, limit = 30 } = {}) {
  const hits = new Map();
  return (req, res, next) => {
    const key = String(req.ip || req.socket?.remoteAddress || 'unknown');
    const now = Date.now();
    const previous = hits.get(key);
    const entry = !previous || now - previous.start >= windowMs ? { start: now, count: 0 } : previous;
    entry.count += 1;
    hits.set(key, entry);
    if (hits.size > 10000) {
      for (const [ip, item] of hits) if (now - item.start >= windowMs) hits.delete(ip);
    }
    res.setHeader('RateLimit-Limit', String(limit));
    res.setHeader('RateLimit-Remaining', String(Math.max(0, limit - entry.count)));
    if (entry.count > limit) return res.status(429).json({ message: 'Too many requests. Please try again shortly.' });
    next();
  };
}

function sanitiseObject(value) {
  if (!value || typeof value !== 'object') return;
  for (const key of Object.keys(value)) {
    if (key.startsWith('$') || key.includes('.')) delete value[key];
    else sanitiseObject(value[key]);
  }
}

function mongoSanitize(req, res, next) {
  sanitiseObject(req.body);
  sanitiseObject(req.params);
  sanitiseObject(req.query);
  next();
}

module.exports = { securityHeaders, rateLimit, mongoSanitize };
