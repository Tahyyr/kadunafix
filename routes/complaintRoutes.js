/**
 * routes/complaintRoutes.js
 * -------------------------
 * Resident complaint routes mounted at /api/complaints.
 * All routes require authentication; queries are scoped to req.session.user.id.
 */

const express = require('express');
const complaintController = require('../controllers/complaintController');
const { requireAuth } = require('../middleware/auth');
const { verifyCsrf } = require('../middleware/csrf');
const { handlePhotoUpload } = require('../middleware/upload');

const router = express.Router();

router.use(requireAuth);

router.get('/', complaintController.listMyComplaints);
router.get('/:id', complaintController.getMyComplaintById);
router.get('/:id/photo', complaintController.getComplaintPhoto);
router.post('/', verifyCsrf, handlePhotoUpload, complaintController.createComplaint);
router.put('/:id', verifyCsrf, handlePhotoUpload, complaintController.updateMyComplaint);
router.patch('/:id/withdraw', verifyCsrf, complaintController.withdrawMyComplaint);
router.delete('/:id', verifyCsrf, complaintController.deleteMyComplaint);

module.exports = router;
