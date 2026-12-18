// Authentication routes: register, login, current user, profile, password.
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../db');
const { withTransaction } = require('../db');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Creates the login token (valid for 8 hours).
function makeToken(user) {
  return jwt.sign({ id: user.user_id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '8h' });
}

// Loads a user's full profile (works for every role).
async function getProfile(userId) {
  const result = await pool.query(
    `SELECT u.user_id AS id, u.name, u.email, u.role, u.phone, u.created_at,
            s.registration_no, s.department AS academic_department, s.semester,
            st.designation, st.department_id, d.department_name
     FROM users u
     LEFT JOIN students s ON s.user_id = u.user_id
     LEFT JOIN staff st ON st.user_id = u.user_id
     LEFT JOIN departments d ON d.department_id = st.department_id
     WHERE u.user_id = $1`,
    [userId]
  );
  return result.rows[0];
}

// POST /api/auth/register  -> only students can self-register
router.post('/register', asyncHandler(async (req, res) => {
  const setting = await pool.query("SELECT value FROM settings WHERE key = 'allow_registration'");
  if (setting.rows[0] && setting.rows[0].value === 'false') {
    return res.status(403).json({ message: 'Registration is currently closed by the administrator.' });
  }

  const { name, email, password, registration_no, department, semester, phone } = req.body;
  const sem = Number(semester);

  // Server-side validation (never trust the browser alone)
  const errors = [];
  if (!name || name.trim().length < 2) errors.push('Name must be at least 2 characters.');
  if (!email || !EMAIL_PATTERN.test(email)) errors.push('Enter a valid email address.');
  if (!password || password.length < 6) errors.push('Password must be at least 6 characters.');
  if (!registration_no || !registration_no.trim()) errors.push('Registration number is required.');
  if (!department || !department.trim()) errors.push('Department is required.');
  if (!Number.isInteger(sem) || sem < 1 || sem > 8) errors.push('Semester must be between 1 and 8.');
  if (errors.length) return res.status(400).json({ message: errors.join(' ') });

  const hash = await bcrypt.hash(password, 10);

  // Two inserts that must succeed together -> transaction
  const user = await withTransaction(async (client) => {
    const u = await client.query(
      `INSERT INTO users (name, email, password, role, phone)
       VALUES ($1, $2, $3, 'student', $4) RETURNING user_id, role`,
      [name.trim(), email.trim().toLowerCase(), hash, phone ? phone.trim() : null]
    );
    await client.query(
      'INSERT INTO students (user_id, registration_no, department, semester) VALUES ($1, $2, $3, $4)',
      [u.rows[0].user_id, registration_no.trim().toUpperCase(), department.trim(), sem]
    );
    return u.rows[0];
  });

  const profile = await getProfile(user.user_id);
  res.status(201).json({ token: makeToken(user), user: profile });
}));

// POST /api/auth/login
router.post('/login', asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required.' });
  }

  const result = await pool.query('SELECT * FROM users WHERE email = $1', [email.trim().toLowerCase()]);
  const user = result.rows[0];

  // Same message for "no such user" and "wrong password" so attackers learn nothing
  const passwordOk = user && (await bcrypt.compare(password, user.password));
  if (!passwordOk) return res.status(401).json({ message: 'Incorrect email or password.' });
  if (!user.is_active) return res.status(403).json({ message: 'This account has been deactivated.' });

  res.json({ token: makeToken(user), user: await getProfile(user.user_id) });
}));

// GET /api/auth/me
router.get('/me', requireAuth, asyncHandler(async (req, res) => {
  res.json({ user: await getProfile(req.user.id) });
}));

// PUT /api/auth/profile  -> update own details
router.put('/profile', requireAuth, asyncHandler(async (req, res) => {
  const { name, phone, academic_department, semester, designation } = req.body;
  if (!name || name.trim().length < 2) {
    return res.status(400).json({ message: 'Name must be at least 2 characters.' });
  }

  await withTransaction(async (client) => {
    await client.query('UPDATE users SET name = $1, phone = $2 WHERE user_id = $3',
      [name.trim(), phone ? phone.trim() : null, req.user.id]);

    if (req.user.role === 'student') {
      const sem = Number(semester);
      if (!academic_department || !Number.isInteger(sem) || sem < 1 || sem > 8) {
        const err = new Error('Department and a semester between 1 and 8 are required.');
        err.status = 400;
        throw err;
      }
      await client.query('UPDATE students SET department = $1, semester = $2 WHERE user_id = $3',
        [academic_department.trim(), sem, req.user.id]);
    }
    if (req.user.role === 'staff') {
      await client.query('UPDATE staff SET designation = $1 WHERE user_id = $2',
        [designation ? designation.trim() : null, req.user.id]);
    }
  });

  res.json({ message: 'Profile updated.', user: await getProfile(req.user.id) });
}));

// PUT /api/auth/password
router.put('/password', requireAuth, asyncHandler(async (req, res) => {
  const { current_password, new_password } = req.body;
  if (!current_password || !new_password || new_password.length < 6) {
    return res.status(400).json({ message: 'Enter your current password and a new one (6+ characters).' });
  }
  const result = await pool.query('SELECT password FROM users WHERE user_id = $1', [req.user.id]);
  if (!(await bcrypt.compare(current_password, result.rows[0].password))) {
    return res.status(400).json({ message: 'Current password is incorrect.' });
  }
  const hash = await bcrypt.hash(new_password, 10);
  await pool.query('UPDATE users SET password = $1 WHERE user_id = $2', [hash, req.user.id]);
  res.json({ message: 'Password changed successfully.' });
}));

module.exports = router;
