const router = require('express').Router();
const plans = require('../controllers/plans.controller');
const { authenticate, requireRole } = require('../middlewares/auth');

router.use(authenticate, requireRole('head'));
router.get('/', plans.listPlans);
router.post('/generate', plans.generate);
router.get('/:planId', plans.getPlan);
router.post('/:planId/move-student', plans.moveStudent);
router.post('/:planId/swap-captain', plans.swapCaptain);
router.post('/:planId/publish', plans.publish);

module.exports = router;
