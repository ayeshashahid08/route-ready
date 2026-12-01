const router = require('express').Router();
const { parseMapsLink } = require('../controllers/profile.controller');
const { authenticate } = require('../middlewares/auth');

router.post('/parse-maps-link', authenticate, parseMapsLink);

module.exports = router;
