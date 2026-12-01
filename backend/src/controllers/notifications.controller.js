const { z } = require('zod');
const pool = require('../db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const parse = require('../utils/validate');
const { isoTimestamp } = require('../utils/time');

exports.list = asyncHandler(async (req, res) => {
  const { limit } = parse(z.object({ limit: z.coerce.number().int().min(1).max(100).default(50) }), req.query);
  const [items] = await pool.query(
    `SELECT notification_id, message, plan_id, is_read, created_at FROM notifications
     WHERE user_id = ? ORDER BY created_at DESC, notification_id DESC LIMIT ?`,
    [req.user.id, limit]
  );
  const [[{ n }]] = await pool.query(
    'SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND NOT is_read',
    [req.user.id]
  );
  res.json({
    unreadCount: n,
    items: items.map((i) => ({
      id: i.notification_id,
      message: i.message,
      planId: i.plan_id,
      isRead: Boolean(i.is_read),
      createdAt: isoTimestamp(i.created_at),
    })),
  });
});

exports.markRead = asyncHandler(async (req, res) => {
  const { id } = parse(z.object({ id: z.coerce.number().int().positive() }), req.params);
  const [r] = await pool.query('UPDATE notifications SET is_read = TRUE WHERE notification_id = ? AND user_id = ?', [
    id, req.user.id,
  ]);
  if (!r.affectedRows) throw new ApiError(404, 'NOT_FOUND', 'Message not found');
  res.json({ ok: true });
});

exports.markAllRead = asyncHandler(async (req, res) => {
  await pool.query('UPDATE notifications SET is_read = TRUE WHERE user_id = ? AND NOT is_read', [req.user.id]);
  res.json({ ok: true });
});
