const router = require('express').Router();
const { getMe } = require('../controllers/me.controller');
const profile = require('../controllers/profile.controller');
const student = require('../controllers/student.controller');
const captain = require('../controllers/captain.controller');
const inbox = require('../controllers/notifications.controller');
const { authenticate, authenticateAllowPasswordChange, requireRole } = require('../middlewares/auth');

// GET /me works before the first password change (the frontend needs it to know
// that a change is required). Everything else needs the password changed first.
router.get('/', authenticateAllowPasswordChange, getMe);

router.use(authenticate);
router.put('/location', profile.updateLocation);

router.get('/captain-documents', requireRole('captain'), profile.getCaptainDocuments);
router.put('/captain-documents', requireRole('captain'), profile.saveCaptainDocuments);

router.get('/schedule', requireRole('student'), student.getSchedule);
router.put('/schedule', requireRole('student'), student.saveSchedule);
router.get('/rides', requireRole('student'), student.getRides);
router.post('/ride-exceptions', requireRole('student'), student.createRideException);

router.get('/trips', requireRole('captain'), captain.getTrips);

router.get('/notifications', inbox.list);
router.post('/notifications/read-all', inbox.markAllRead);
router.post('/notifications/:id/read', inbox.markRead);

module.exports = router;
