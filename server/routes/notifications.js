// In-system notifications for the logged-in user.
const express = require('express');
const pool = require('../db');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

// GET /api/notifications  -> latest 50 + unread count
router.get('/', asyncHandler(async (req, res) => {
  const list = await pool.query(
    `SELECT notification_id, complaint_id, message, is_read, created_at
     FROM notifications WHERE user_id = $1 ORDER BY created_at DESC, notification_id DESC LIMIT 50`,
    [req.user.id]
  );
  const unread = await pool.query(
    'SELECT COUNT(*)::int AS count FROM notifications WHERE user_id = $1 AND NOT is_read',
    [req.user.id]
  );
  res.json({ notifications: list.rows, unread: unread.rows[0].count });
}));

// PUT /api/notifications/read-all   (must be declared before "/:id/read")
router.put('/read-all', asyncHandler(async (req, res) => {
  await pool.query('UPDATE notifications SET is_read = TRUE WHERE user_id = $1', [req.user.id]);
  res.json({ message: 'All notifications marked as read.' });
}));

// PUT /api/notifications/:id/read
router.put('/:id/read', asyncHandler(async (req, res) => {
  await pool.query(
    'UPDATE notifications SET is_read = TRUE WHERE notification_id = $1 AND user_id = $2',
    [Number(req.params.id) || 0, req.user.id]
  );
  res.json({ message: 'Marked as read.' });
}));

module.exports = router;
