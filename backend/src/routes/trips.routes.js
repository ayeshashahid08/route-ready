const router = require('express').Router();
const captain = require('../controllers/captain.controller');
const { authenticate, requireRole } = require('../middlewares/auth');

// Mounted at /api, so the paths match the contract: /api/trips/:id and /api/trip-stops/:id
router.patch('/trips/:tripId', authenticate, requireRole('captain'), captain.setTripStatus);
router.patch('/trip-stops/:stopId', authenticate, requireRole('captain'), captain.setStopStatus);

module.exports = router;
