/**
 * middleware/auth.js
 * ------------------
 * Session authentication and role-based access control (RBAC) guards.
 */

/**
 * Ensures the caller has an active authenticated session stored in PostgreSQL.
 */
function requireAuth(req, res, next) {
  if (!req.session || !req.session.user || !req.session.user.id) {
    return res.status(401).json({
      error: 'Authentication required. Please log in.',
    });
  }
  return next();
}

/**
 * Restricts route access to users with one of the allowed roles (e.g., 'resident' or 'admin').
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.session || !req.session.user) {
      return res.status(401).json({
        error: 'Authentication required. Please log in.',
      });
    }

    if (!allowedRoles.includes(req.session.user.role)) {
      return res.status(403).json({
        error: 'Access denied. You do not have permission for this action.',
      });
    }

    return next();
  };
}

module.exports = {
  requireAuth,
  requireRole,
};
