const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const parse = require('../utils/validate');
const users = require('../models/userModel');

// When the phone number does not exist we still run one bcrypt comparison against this,
// so "unknown phone" and "wrong password" take about the same time and look identical.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

const loginSchema = z.object({
  phone: z.string().trim().min(1, 'Phone is required'),
  password: z.string().min(1, 'Password is required'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  // bcrypt only uses the first 72 bytes, so longer passwords are rejected, not silently cut.
  newPassword: z.string().min(8, 'Must be at least 8 characters').max(72, 'Must be at most 72 characters'),
});

exports.login = asyncHandler(async (req, res) => {
  const { phone, password } = parse(loginSchema, req.body);

  const user = await users.findByPhone(phone);
  const passwordOk = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
  if (!user || !passwordOk || !user.is_active) {
    // One message for every failure, so attackers cannot discover which phones exist.
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid phone or password');
  }

  const token = jwt.sign({}, process.env.JWT_SECRET, {
    subject: String(user.user_id),
    expiresIn: process.env.JWT_EXPIRES_IN || '8h',
    algorithm: 'HS256',
  });

  res.json({
    token,
    mustChangePassword: Boolean(user.must_change_password),
    user: { id: user.user_id, fullName: user.full_name, roles: await users.getRoles(user.user_id) },
  });
});

exports.changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = parse(changePasswordSchema, req.body);

  if (!(await bcrypt.compare(currentPassword, req.user.row.password_hash))) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Current password is incorrect');
  }
  if (currentPassword === newPassword) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'New password must be different from the old one');
  }

  await users.setPassword(req.user.id, await bcrypt.hash(newPassword, 10));
  res.json({ ok: true });
});
