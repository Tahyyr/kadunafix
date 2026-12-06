/**
 * server.js
 * ---------
 * Express application entry point.
 * Wires security headers (Helmet), PostgreSQL-backed sessions, CSRF token
 * generation, static frontend serving, health check, and error handling.
 */

const path = require('path');
const express = require('express');
const session = require('express-session');
const pgSession = require('connect-pg-simple')(session);
const helmet = require('helmet');
require('dotenv').config();

const { pool, testConnection } = require('./config/db');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const authRoutes = require('./routes/authRoutes');
const complaintRoutes = require('./routes/complaintRoutes');
const adminRoutes = require('./routes/adminRoutes');
const publicRoutes = require('./routes/publicRoutes');

const isProduction = process.env.NODE_ENV === 'production';
const sessionSecret = process.env.SESSION_SECRET || '';

if (!sessionSecret || sessionSecret === 'change_this_to_a_long_random_secret_key') {
  if (isProduction) {
    console.error('FATAL: SESSION_SECRET must be set to a strong random value in production.');
    process.exit(1);
  } else {
    console.warn('Warning: Using weak or missing SESSION_SECRET in development.');
  }
}

const app = express();

// Trust Render's reverse proxy so secure cookies and rate limiting work properly
app.set('trust proxy', 1);

// 1. Security HTTP headers (allowing Bootstrap 5 & Icons from jsDelivr CDN)
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", 'https://cdn.jsdelivr.net'],
        styleSrc: ["'self'", 'https://cdn.jsdelivr.net'],
        fontSrc: ["'self'", 'https://cdn.jsdelivr.net'],
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
  })
);

// 2. Request body parsers with safe size limits
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));

// 3. Session storage in PostgreSQL (user_sessions table)
const PgStore = pgSession;
app.use(
  session({
    store: new PgStore({
      pool,
      tableName: 'user_sessions',
      createTableIfMissing: false,
    }),
    name: 'ccrs.sid',
    secret: sessionSecret || 'dev-fallback-secret-do-not-use-in-prod',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true, // Prevents client-side JS from reading the session cookie
      sameSite: 'lax', // Mitigates CSRF on cross-site requests
      secure: isProduction, // Requires HTTPS in production (Render)
      maxAge: 24 * 60 * 60 * 1000, // 24 hours
    },
  })
);

// 4. Static frontend files
app.use(express.static(path.join(__dirname, 'public')));

// 5. Health check endpoint (useful locally and on Render)
app.get('/api/health', async (_req, res, next) => {
  try {
    const info = await testConnection();
    return res.json({
      status: 'ok',
      database: 'connected',
      dbName: info.db_name,
    });
  } catch (err) {
    return next(err);
  }
});

// 6. API routes
app.use('/api/auth', authRoutes);
app.use('/api/complaints', complaintRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/public', publicRoutes);

// 7. 404 & centralized error handlers
app.use(notFoundHandler);
app.use(errorHandler);

const PORT = Number(process.env.PORT) || 3000;

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Community Complaint Reporting System running on http://localhost:${PORT}`);
  });
}

module.exports = app;
