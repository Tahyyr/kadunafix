/**
 * routes/publicRoutes.js
 * ----------------------
 * Public routes mounted at /api/public.
 */

const express = require('express');
const publicController = require('../controllers/publicController');
const { verifyCsrf } = require('../middleware/csrf');
const { trackLimiter, contactLimiter } = require('../middleware/rateLimit');

const router = express.Router();

router.get('/track/:code', trackLimiter, publicController.trackByCode);
router.get('/reports', publicController.listPublicReports);
router.post('/contact', contactLimiter, verifyCsrf, publicController.submitContactMessage);

module.exports = router;
