const jwt = require('jsonwebtoken');
const ApiError = require('../utils/ApiError');
const users = require('../models/userModel');

// Builds a middleware that checks the "Authorization: Bearer <token>" header.
// It runs BEFORE the route function and either attaches req.user or stops with an error.
function build(allowWhenMustChangePassword) {
  return async (req, res, next) => {
    try {
      const [scheme, token] = (req.headers.authorization || '').split(' ');
      if (scheme !== 'Bearer' || !token) {
        throw new ApiError(401, 'UNAUTHENTICATED', 'Login required');
      }

      let payload;
      try {
        payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
      } catch {
        throw new ApiError(401, 'UNAUTHENTICATED', 'Invalid or expired token');
      }

      // The token only says WHO. We reload the user from the database on every request,
      // so a deactivated user or a role change takes effect immediately.
      const user = await users.findById(payload.sub);
      if (!user || !user.is_active) {
        throw new ApiError(401, 'UNAUTHENTICATED', 'Account not available');
      }

      const mustChange = Boolean(user.must_change_password);
      if (mustChange && !allowWhenMustChangePassword) {
        throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'You must change your password first');
      }

      req.user = {
        id: user.user_id,
        roles: await users.getRoles(user.user_id),
        mustChangePassword: mustChange,
        row: user,
      };
      next();
    } catch (err) {
      next(err);
    }
  };
}

// Normal protected routes: blocked while the password is still the default one.
const authenticate = build(false);
// Only for login-adjacent routes (GET /me, change-password).
const authenticateAllowPasswordChange = build(true);

// Usage: router.post('/x', authenticate, requireRole('head'), handler)
// A head who also drives has both roles, so either role in the list is enough.
function requireRole(...allowed) {
  return (req, res, next) => {
    if (!req.user.roles.some((r) => allowed.includes(r))) {
      return next(new ApiError(403, 'FORBIDDEN', 'You do not have permission for this'));
    }
    next();
  };
}

module.exports = { authenticate, authenticateAllowPasswordChange, requireRole };
