const router = require('express').Router();
const { listShifts } = require('../controllers/shifts.controller');
const { authenticate } = require('../middlewares/auth');

router.get('/', authenticate, listShifts);

module.exports = router;
