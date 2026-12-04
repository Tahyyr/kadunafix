/**
 * middleware/csrf.js
 * ------------------
 * Synchronizer Token Pattern for Cross-Site Request Forgery (CSRF) protection.
 * Stores a cryptographically random token in the PostgreSQL-backed session
 * and verifies it on state-changing HTTP requests using constant-time comparison.
 */

const crypto = require('crypto');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Ensures the current session has a CSRF token and returns it.
 */
function ensureCsrfToken(req) {
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  }
  return req.session.csrfToken;
}

/**
 * Generates a fresh CSRF token (used after login/register session regeneration).
 */
function rotateCsrfToken(req) {
  req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  return req.session.csrfToken;
}

/**
 * Middleware that validates X-CSRF-Token (or _csrf body field) on unsafe methods.
 */
function verifyCsrf(req, res, next) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const sessionToken = req.session && req.session.csrfToken;
  const submittedToken =
    req.get('X-CSRF-Token') || (req.body && typeof req.body._csrf === 'string' ? req.body._csrf : '');

  if (!sessionToken || !submittedToken) {
    return res.status(403).json({
      error: 'Missing CSRF token. Refresh the page or fetch a new token from /api/auth/csrf.',
    });
  }

  const sessionBuf = Buffer.from(sessionToken, 'utf8');
  const submittedBuf = Buffer.from(submittedToken, 'utf8');

  if (sessionBuf.length !== submittedBuf.length || !crypto.timingSafeEqual(sessionBuf, submittedBuf)) {
    return res.status(403).json({
      error: 'Invalid CSRF token.',
    });
  }

  return next();
}

module.exports = {
  ensureCsrfToken,
  rotateCsrfToken,
  verifyCsrf,
};
