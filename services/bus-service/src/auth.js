const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'expressgo-super-secret-jwt-key-2024';

function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  try {
    req.user = jwt.verify(header.slice(7), JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    next();
  };
}

function requireOwnerAccess(req, res, next) {
  if (req.user.role === 'admin') return next();
  if (req.user.role !== 'bus_owner') {
    return res.status(403).json({ error: 'Bus owner access required' });
  }
  next();
}

module.exports = { authMiddleware, requireRole, requireOwnerAccess };
