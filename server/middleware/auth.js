// Authentication + authorization middleware.
const jwt = require('jsonwebtoken');
const pool = require('../db');
const asyncHandler = require('../utils/asyncHandler');

// 1. requireAuth: checks the "Authorization: Bearer <token>" header.
//    On success it sets req.user with the logged-in user's details.
const requireAuth = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'Please log in first.' });

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    return res.status(401).json({ message: 'Your session has expired. Please log in again.' });
  }

  // Load the user fresh from the database (so a deactivated account is blocked at once)
  const result = await pool.query(
    `SELECT u.user_id, u.name, u.email, u.role, u.is_active,
            s.student_id, st.staff_id, st.department_id
     FROM users u
     LEFT JOIN students s ON s.user_id = u.user_id
     LEFT JOIN staff st ON st.user_id = u.user_id
     WHERE u.user_id = $1`,
    [payload.id]
  );
  const row = result.rows[0];
  if (!row || !row.is_active) {
    return res.status(401).json({ message: 'This account is not available.' });
  }

  req.user = {
    id: row.user_id,
    name: row.name,
    email: row.email,
    role: row.role,
    studentId: row.student_id,
    staffId: row.staff_id,
    departmentId: row.department_id
  };
  next();
});

// 2. requireRole('admin', 'staff'): only lets these roles through.
function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'You do not have permission to do this.' });
    }
    next();
  };
}

module.exports = { requireAuth, requireRole };
