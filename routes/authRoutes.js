/**
 * routes/authRoutes.js
 * --------------------
 * Authentication and session endpoints mounted at /api/auth.
 */

const express = require('express');
const authController = require('../controllers/authController');
const { verifyCsrf } = require('../middleware/csrf');
const { loginLimiter, registerLimiter } = require('../middleware/rateLimit');

const router = express.Router();

router.get('/csrf', authController.getCsrf);
router.get('/me', authController.getMe);
router.post('/register', registerLimiter, verifyCsrf, authController.register);
router.post('/login', loginLimiter, verifyCsrf, authController.login);
router.post('/logout', verifyCsrf, authController.logout);

module.exports = router;
