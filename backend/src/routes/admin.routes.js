const router = require('express').Router();
const admin = require('../controllers/admin.controller');
const { authenticate, requireRole } = require('../middlewares/auth');

// Everything here is for the head only (docs/API.md section 7).
router.use(authenticate, requireRole('head'));

router.get('/users', admin.listUsers);
router.post('/users', admin.createUser);
router.patch('/users/:id', admin.updateUser);
router.post('/users/:id/reset-password', admin.resetPassword);

router.get('/vans', admin.listVans);
router.post('/vans', admin.createVan);
router.patch('/vans/:vanId', admin.updateVan);

router.get('/captain-documents', admin.listDocuments);
router.post('/captain-documents/:captainId/verify', admin.verifyDocuments);
router.post('/captain-documents/:captainId/reject', admin.rejectDocuments);

router.get('/leaves', admin.listLeaves);
router.post('/leaves', admin.createLeave);
router.delete('/leaves/:leaveId', admin.deleteLeave);

module.exports = router;
