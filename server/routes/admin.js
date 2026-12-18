// Admin-only routes: users, departments, categories, reports, settings.
const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../db');
const { withTransaction } = require('../db');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();
// Every route in this file needs a logged-in ADMIN.
// (A student calling /api/admin/users gets 403 Forbidden.)
router.use(requireAuth, requireRole('admin'));

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// Builds an Error that the central handler turns into a clean JSON response.
function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

// =====================================================================
// USERS (students, staff, admins)
// =====================================================================

// GET /api/admin/users?role=student|staff|admin&q=text
router.get('/users', asyncHandler(async (req, res) => {
  const params = [];
  const conditions = [];
  if (['student', 'staff', 'admin'].includes(req.query.role)) {
    params.push(req.query.role); conditions.push(`u.role = $${params.length}`);
  }
  if (req.query.q && req.query.q.trim()) {
    params.push(`%${req.query.q.trim()}%`);
    conditions.push(`(u.name ILIKE $${params.length} OR u.email ILIKE $${params.length})`);
  }
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

  const result = await pool.query(
    `SELECT u.user_id, u.name, u.email, u.role, u.phone, u.is_active, u.created_at,
            s.registration_no, s.department AS academic_department, s.semester,
            st.staff_id, st.department_id, st.designation, d.department_name
     FROM users u
     LEFT JOIN students s ON s.user_id = u.user_id
     LEFT JOIN staff st ON st.user_id = u.user_id
     LEFT JOIN departments d ON d.department_id = st.department_id
     ${where} ORDER BY u.role, u.name`, params);
  res.json({ users: result.rows });
}));

// POST /api/admin/users  -> create a staff or admin account
router.post('/users', asyncHandler(async (req, res) => {
  const { name, email, password, role, phone, department_id, designation } = req.body;
  const deptId = parseId(department_id);

  const errors = [];
  if (!name || name.trim().length < 2) errors.push('Name must be at least 2 characters.');
  if (!email || !EMAIL_PATTERN.test(email)) errors.push('Enter a valid email address.');
  if (!password || password.length < 6) errors.push('Password must be at least 6 characters.');
  if (!['staff', 'admin'].includes(role)) errors.push('Role must be staff or admin.');
  if (role === 'staff' && !deptId) errors.push('Choose a department for staff.');
  if (errors.length) throw httpError(400, errors.join(' '));

  const hash = await bcrypt.hash(password, 10);
  await withTransaction(async (client) => {
    const u = await client.query(
      `INSERT INTO users (name, email, password, role, phone) VALUES ($1, $2, $3, $4, $5) RETURNING user_id`,
      [name.trim(), email.trim().toLowerCase(), hash, role, phone ? phone.trim() : null]);
    if (role === 'staff') {
      await client.query('INSERT INTO staff (user_id, department_id, designation) VALUES ($1, $2, $3)',
        [u.rows[0].user_id, deptId, designation ? designation.trim() : null]);
    }
  });
  res.status(201).json({ message: 'Account created.' });
}));

// PUT /api/admin/users/:id  -> edit name/phone, activate/deactivate, staff department, new password
router.put('/users/:id', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const { name, phone, is_active, department_id, designation, new_password } = req.body;
  if (!id) throw httpError(404, 'User not found.');
  if (!name || name.trim().length < 2) throw httpError(400, 'Name must be at least 2 characters.');
  if (new_password && new_password.length < 6) throw httpError(400, 'New password must be at least 6 characters.');
  if (id === req.user.id && is_active === false) throw httpError(400, 'You cannot deactivate your own account.');

  const found = await pool.query('SELECT role FROM users WHERE user_id = $1', [id]);
  if (!found.rows[0]) throw httpError(404, 'User not found.');

  await withTransaction(async (client) => {
    await client.query('UPDATE users SET name = $1, phone = $2, is_active = $3 WHERE user_id = $4',
      [name.trim(), phone ? phone.trim() : null, is_active !== false, id]);
    if (new_password) {
      await client.query('UPDATE users SET password = $1 WHERE user_id = $2',
        [await bcrypt.hash(new_password, 10), id]);
    }
    if (found.rows[0].role === 'staff') {
      if (!parseId(department_id)) throw httpError(400, 'Choose a department for staff.');
      await client.query('UPDATE staff SET department_id = $1, designation = $2 WHERE user_id = $3',
        [Number(department_id), designation ? designation.trim() : null, id]);
    }
  });
  res.json({ message: 'User updated.' });
}));

// DELETE /api/admin/users/:id
router.delete('/users/:id', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) throw httpError(404, 'User not found.');
  if (id === req.user.id) throw httpError(400, 'You cannot delete your own account.');
  try {
    const result = await pool.query('DELETE FROM users WHERE user_id = $1', [id]);
    if (result.rowCount === 0) throw httpError(404, 'User not found.');
  } catch (err) {
    // 23503 = foreign key violation (the student still has complaints)
    if (err.code === '23503') throw httpError(409, 'This user has related records. Deactivate the account instead.');
    throw err;
  }
  res.json({ message: 'User deleted.' });
}));

// =====================================================================
// DEPARTMENTS
// =====================================================================
router.get('/departments', asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT d.department_id, d.department_name, d.description,
            (SELECT COUNT(*)::int FROM staff s WHERE s.department_id = d.department_id) AS staff_count,
            (SELECT COUNT(*)::int FROM complaints c WHERE c.department_id = d.department_id) AS complaint_count
     FROM departments d ORDER BY d.department_name`);
  res.json({ departments: result.rows });
}));

router.post('/departments', asyncHandler(async (req, res) => {
  const { department_name, description } = req.body;
  if (!department_name || !department_name.trim()) throw httpError(400, 'Department name is required.');
  await pool.query('INSERT INTO departments (department_name, description) VALUES ($1, $2)',
    [department_name.trim(), description ? description.trim() : null]);
  res.status(201).json({ message: 'Department created.' });
}));

router.put('/departments/:id', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const { department_name, description } = req.body;
  if (!id) throw httpError(404, 'Department not found.');
  if (!department_name || !department_name.trim()) throw httpError(400, 'Department name is required.');
  const result = await pool.query(
    'UPDATE departments SET department_name = $1, description = $2 WHERE department_id = $3',
    [department_name.trim(), description ? description.trim() : null, id]);
  if (result.rowCount === 0) throw httpError(404, 'Department not found.');
  res.json({ message: 'Department updated.' });
}));

router.delete('/departments/:id', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) throw httpError(404, 'Department not found.');
  try {
    const result = await pool.query('DELETE FROM departments WHERE department_id = $1', [id]);
    if (result.rowCount === 0) throw httpError(404, 'Department not found.');
  } catch (err) {
    if (err.code === '23503') throw httpError(409, 'This department still has staff or complaints and cannot be deleted.');
    throw err;
  }
  res.json({ message: 'Department deleted.' });
}));

// =====================================================================
// CATEGORIES
// =====================================================================
router.get('/categories', asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT c.category_id, c.category_name, c.description, c.default_department_id,
            d.department_name AS default_department_name,
            (SELECT COUNT(*)::int FROM complaints x WHERE x.category_id = c.category_id) AS complaint_count
     FROM categories c LEFT JOIN departments d ON d.department_id = c.default_department_id
     ORDER BY c.category_name`);
  res.json({ categories: result.rows });
}));

router.post('/categories', asyncHandler(async (req, res) => {
  const { category_name, description, default_department_id } = req.body;
  if (!category_name || !category_name.trim()) throw httpError(400, 'Category name is required.');
  await pool.query(
    'INSERT INTO categories (category_name, description, default_department_id) VALUES ($1, $2, $3)',
    [category_name.trim(), description ? description.trim() : null, parseId(default_department_id)]);
  res.status(201).json({ message: 'Category created.' });
}));

router.put('/categories/:id', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const { category_name, description, default_department_id } = req.body;
  if (!id) throw httpError(404, 'Category not found.');
  if (!category_name || !category_name.trim()) throw httpError(400, 'Category name is required.');
  const result = await pool.query(
    `UPDATE categories SET category_name = $1, description = $2, default_department_id = $3
     WHERE category_id = $4`,
    [category_name.trim(), description ? description.trim() : null, parseId(default_department_id), id]);
  if (result.rowCount === 0) throw httpError(404, 'Category not found.');
  res.json({ message: 'Category updated.' });
}));

router.delete('/categories/:id', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) throw httpError(404, 'Category not found.');
  try {
    const result = await pool.query('DELETE FROM categories WHERE category_id = $1', [id]);
    if (result.rowCount === 0) throw httpError(404, 'Category not found.');
  } catch (err) {
    if (err.code === '23503') throw httpError(409, 'Complaints use this category, so it cannot be deleted.');
    throw err;
  }
  res.json({ message: 'Category deleted.' });
}));

// =====================================================================
// REPORTS / STATISTICS (dashboard + reports page)
// =====================================================================
router.get('/reports', asyncHandler(async (req, res) => {
  const users = await pool.query(
    `SELECT COUNT(*)::int AS total_users,
            COUNT(*) FILTER (WHERE role = 'student')::int AS students,
            COUNT(*) FILTER (WHERE role = 'staff')::int AS staff
     FROM users`);

  const totals = await pool.query(
    `SELECT COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE status IN ('Submitted', 'Under Review', 'Assigned'))::int AS pending,
            COUNT(*) FILTER (WHERE status = 'In Progress')::int AS in_progress,
            COUNT(*) FILTER (WHERE status IN ('Resolved', 'Closed'))::int AS resolved,
            COUNT(*) FILTER (WHERE priority IN ('High', 'Urgent')
                             AND status NOT IN ('Resolved', 'Closed'))::int AS high_priority
     FROM complaints`);

  const byStatus = await pool.query(
    'SELECT status AS label, COUNT(*)::int AS count FROM complaints GROUP BY status');

  const byCategory = await pool.query(
    `SELECT cat.category_name AS label, COUNT(*)::int AS count
     FROM complaints c JOIN categories cat ON cat.category_id = c.category_id
     GROUP BY cat.category_name ORDER BY count DESC`);

  const byDepartment = await pool.query(
    `SELECT COALESCE(d.department_name, 'Unassigned') AS label, COUNT(*)::int AS count
     FROM complaints c LEFT JOIN departments d ON d.department_id = c.department_id
     GROUP BY d.department_name ORDER BY count DESC`);

  // Last 6 months including this one
  const monthly = await pool.query(
    `SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS label, COUNT(*)::int AS count
     FROM complaints
     WHERE created_at >= date_trunc('month', NOW()) - INTERVAL '5 months'
     GROUP BY 1 ORDER BY 1`);

  const rating = await pool.query(
    'SELECT ROUND(AVG(rating), 1)::float AS average, COUNT(*)::int AS total FROM feedback');

  res.json({
    users: users.rows[0],
    totals: totals.rows[0],
    byStatus: byStatus.rows,
    byCategory: byCategory.rows,
    byDepartment: byDepartment.rows,
    monthly: monthly.rows,
    rating: rating.rows[0]
  });
}));

// =====================================================================
// SETTINGS
// =====================================================================
router.get('/settings', asyncHandler(async (req, res) => {
  const result = await pool.query('SELECT key, value FROM settings');
  const settings = {};
  result.rows.forEach((row) => { settings[row.key] = row.value; });
  res.json({ settings });
}));

router.put('/settings', asyncHandler(async (req, res) => {
  const { site_name, contact_email, allow_registration } = req.body;
  if (!site_name || !site_name.trim()) throw httpError(400, 'Site name is required.');
  if (contact_email && !EMAIL_PATTERN.test(contact_email)) throw httpError(400, 'Enter a valid contact email.');

  const values = {
    site_name: site_name.trim(),
    contact_email: contact_email ? contact_email.trim() : '',
    allow_registration: allow_registration === false ? 'false' : 'true'
  };
  // "Upsert": insert the setting, or update it if the key already exists
  for (const [key, value] of Object.entries(values)) {
    await pool.query(
      'INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value',
      [key, value]);
  }
  res.json({ message: 'Settings saved.' });
}));

module.exports = router;
