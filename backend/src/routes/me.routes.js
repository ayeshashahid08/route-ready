const router = require('express').Router();
const { getMe } = require('../controllers/me.controller');
const { authenticateAllowPasswordChange } = require('../middlewares/auth');

router.get('/', authenticateAllowPasswordChange, getMe);
// Batch 2 adds: PUT /location, GET and PUT /schedule, GET and PUT /captain-documents

module.exports = router;
