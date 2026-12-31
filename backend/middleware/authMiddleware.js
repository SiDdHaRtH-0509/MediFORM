const jwt = require('jsonwebtoken');
const User = require('../models/User');

function getJwtSecret() {
  const secret = (process.env.JWT_SECRET || '').trim();
  const isStrict = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
  if (isStrict && (!secret || secret === 'mediform_super_secret_jwt_key_2026' || secret.length < 32)) {
    throw new Error('JWT_SECRET is missing or invalid for production/staging environment.');
  }
  return secret || 'mediform_super_secret_jwt_key_2026';
}

async function verifyJwtWithRevocation(token) {
  if (!token) return { ok: false, code: 'UNAUTHORIZED', status: 401, message: 'Authentication token required.' };
  const secret = getJwtSecret();
  let decoded;
  try {
    decoded = jwt.verify(token, secret);
  } catch (err) {
    return { ok: false, code: 'FORBIDDEN', status: 403, message: 'Invalid or expired token.' };
  }

  const user = await User.findById(decoded.userId);
  if (!user) {
    return { ok: false, code: 'FORBIDDEN', status: 403, message: 'User account no longer exists.' };
  }

  if (user.accountStatus === 'DEACTIVATED') {
    return { ok: false, code: 'ACCOUNT_DEACTIVATED', status: 403, message: 'This account has been deactivated and can no longer access MediFORM.' };
  }

  const dbTokenVersion = user.tokenVersion || 0;
  const tokenVersionInJwt = decoded.tokenVersion || 0;
  if (dbTokenVersion !== tokenVersionInJwt) {
    return { ok: false, code: 'TOKEN_REVOKED', status: 403, message: 'Session invalidated due to password reset or security update. Please log in again.' };
  }

  return { ok: true, decoded, user };
}

function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  verifyJwtWithRevocation(token)
    .then((result) => {
      if (!result.ok) {
        return res.status(result.status).json({
          success: false,
          error: { code: result.code, message: result.message }
        });
      }
      req.user = result.decoded;
      req.currentUser = result.user;
      next();
    })
    .catch(() => {
      return res.status(500).json({
        success: false,
        error: { code: 'SERVER_ERROR', message: 'Database error verifying authentication session.' }
      });
    });
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.user || req.user.role !== role) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN_ROLE',
          message: `Operation restricted to ${role} role only.`
        }
      });
    }
    next();
  };
}

module.exports = {
  authenticateToken,
  requireRole,
  verifyJwtWithRevocation
};
