/**
 * controllers/authController.js
 * -----------------------------
 * Handles resident registration, login, logout, current session user lookup,
 * and CSRF token issuance.
 */

const bcrypt = require('bcryptjs');
const { query } = require('../config/db');
const { ensureCsrfToken, rotateCsrfToken } = require('../middleware/csrf');
const { validateRegistration, validateLogin } = require('../utils/validators');

const BCRYPT_ROUNDS = 12;

// Precomputed dummy hash used to keep login timing consistent if email is not found
const DUMMY_HASH = '$2a$12$C6UzMDM.H6dfI/f/IKxGhu6N3x0rT6rV5Z7b3eW5J8u3G1p3s4W8a';

function toPublicUser(row) {
  return {
    id: row.id,
    full_name: row.full_name,
    email: row.email,
    phone: row.phone,
    address: row.address,
    role: row.role,
    created_at: row.created_at,
  };
}

/**
 * Wraps callback-style req.session.regenerate in a Promise.
 */
function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => (err ? reject(err) : resolve()));
  });
}

/**
 * GET /api/auth/csrf
 */
function getCsrf(req, res) {
  const csrfToken = ensureCsrfToken(req);
  return res.json({ csrfToken });
}

/**
 * POST /api/auth/register
 * Always assigns role = 'resident' regardless of client input.
 */
async function register(req, res, next) {
  try {
    const { valid, errors, data } = validateRegistration(req.body);
    if (!valid) {
      return res.status(400).json({ error: errors[0], errors });
    }

    const existing = await query(
      'SELECT id FROM users WHERE LOWER(email) = LOWER($1)',
      [data.email]
    );
    if (existing.rowCount > 0) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);

    // Role is hardcoded to 'resident' so no caller can self-assign admin privileges
    const inserted = await query(
      `INSERT INTO users (full_name, email, phone, address, password_hash, role)
       VALUES ($1, $2, $3, $4, $5, 'resident')
       RETURNING id, full_name, email, phone, address, role, created_at`,
      [data.full_name, data.email, data.phone, data.address, passwordHash]
    );

    const user = toPublicUser(inserted.rows[0]);

    // Regenerate session ID on authentication to prevent session fixation
    await regenerateSession(req);
    req.session.user = {
      id: user.id,
      full_name: user.full_name,
      email: user.email,
      role: user.role,
    };
    const csrfToken = rotateCsrfToken(req);

    return res.status(201).json({
      message: 'Registration successful.',
      user,
      csrfToken,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/auth/login
 */
async function login(req, res, next) {
  try {
    const { valid, errors, data } = validateLogin(req.body);
    if (!valid) {
      return res.status(400).json({ error: errors[0], errors });
    }

    const result = await query(
      `SELECT id, full_name, email, phone, address, password_hash, role, created_at
       FROM users
       WHERE LOWER(email) = LOWER($1)`,
      [data.email]
    );

    const userRow = result.rows[0];
    const hashToCompare = userRow ? userRow.password_hash : DUMMY_HASH;
    const passwordMatches = await bcrypt.compare(data.password, hashToCompare);

    if (!userRow || !passwordMatches) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const user = toPublicUser(userRow);

    await regenerateSession(req);
    req.session.user = {
      id: user.id,
      full_name: user.full_name,
      email: user.email,
      role: user.role,
    };
    const csrfToken = rotateCsrfToken(req);

    return res.json({
      message: 'Login successful.',
      user,
      csrfToken,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/auth/logout
 */
function logout(req, res, next) {
  if (!req.session) {
    return res.json({ message: 'Logged out.' });
  }

  return req.session.destroy((err) => {
    if (err) {
      return next(err);
    }
    res.clearCookie('ccrs.sid');
    return res.json({ message: 'Logged out successfully.' });
  });
}

/**
 * GET /api/auth/me
 */
async function getMe(req, res, next) {
  try {
    const csrfToken = ensureCsrfToken(req);

    if (!req.session || !req.session.user) {
      return res.json({
        authenticated: false,
        user: null,
        csrfToken,
      });
    }

    const result = await query(
      `SELECT id, full_name, email, phone, address, role, created_at
       FROM users
       WHERE id = $1`,
      [req.session.user.id]
    );

    if (result.rowCount === 0) {
      return res.json({
        authenticated: false,
        user: null,
        csrfToken,
      });
    }

    return res.json({
      authenticated: true,
      user: toPublicUser(result.rows[0]),
      csrfToken,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getCsrf,
  register,
  login,
  logout,
  getMe,
};
