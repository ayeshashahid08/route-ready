const router = require('express').Router();
const { login, changePassword } = require('../controllers/auth.controller');
const { authenticateAllowPasswordChange } = require('../middlewares/auth');

router.post('/login', login);
router.post('/change-password', authenticateAllowPasswordChange, changePassword);

module.exports = router;
