/**
 * middleware/rateLimit.js
 * -----------------------
 * Rate limiting for sensitive authentication endpoints to protect against
 * brute-force password guessing and automated account spam.
 */

const rateLimit = require('express-rate-limit');

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // Max 10 login attempts per IP per 15 minutes
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many login attempts from this IP. Please try again after 15 minutes.',
  },
});

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10, // Max 10 registration attempts per IP per hour
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many registration attempts from this IP. Please try again later.',
  },
});

const trackLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many tracking lookups. Please try again in 15 minutes.',
  },
});

const contactLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many contact messages sent from this IP. Please try again later.',
  },
});

module.exports = {
  loginLimiter,
  registerLimiter,
  trackLimiter,
  contactLimiter,
};
