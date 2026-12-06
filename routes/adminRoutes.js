/**
 * routes/adminRoutes.js
 * ---------------------
 * Administrator routes mounted at /api/admin.
 * Protected by requireAuth + requireRole('admin').
 */

const express = require('express');
const adminController = require('../controllers/adminController');
const { requireAuth, requireRole } = require('../middleware/auth');
const { verifyCsrf } = require('../middleware/csrf');
const { handlePhotoUpload } = require('../middleware/upload');

const router = express.Router();

router.use(requireAuth, requireRole('admin'));

router.get('/stats', adminController.getStats);
router.get('/complaints', adminController.listAllComplaints);
router.get('/complaints/:id', adminController.getComplaintById);
router.put('/complaints/:id', verifyCsrf, handlePhotoUpload, adminController.updateComplaint);
router.patch('/complaints/:id/status', verifyCsrf, adminController.updateComplaintStatus);
router.delete('/complaints/:id', verifyCsrf, adminController.deleteComplaint);
router.get('/contacts', adminController.listContactMessages);
router.patch('/contacts/:id/read', verifyCsrf, adminController.markContactRead);

module.exports = router;
