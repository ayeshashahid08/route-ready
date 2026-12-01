const router = require('express').Router();
const { eligibleCaptains } = require('../controllers/plans.controller');
const { authenticate, requireRole } = require('../middlewares/auth');

router.get('/eligible', authenticate, requireRole('head'), eligibleCaptains);

module.exports = router;
