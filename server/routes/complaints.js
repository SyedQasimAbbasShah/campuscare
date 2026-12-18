// Complaint routes: create, list/filter, details, status update, assignment, feedback, stats.
const express = require('express');
const pool = require('../db');
const { withTransaction } = require('../db');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth, requireRole } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { looksLikeAllowedFile } = upload;
const path = require('path');
const { notifyUser, notifyAdminsAndDepartment } = require('../utils/notify');

const router = express.Router();
router.use(requireAuth); // every complaint route needs a logged-in user

const STATUSES = ['Submitted', 'Under Review', 'Assigned', 'In Progress', 'Resolved', 'Closed'];
const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];
const STAFF_STATUSES = ['Under Review', 'In Progress', 'Resolved']; // what staff may set

// One SELECT used by the list and the details routes (joins the names we need to display).
const COMPLAINT_SELECT = `
  SELECT c.complaint_id, c.complaint_code, c.title, c.description, c.location,
         c.priority, c.status, c.created_at, c.updated_at,
         (c.evidence_data IS NOT NULL) AS has_evidence, c.evidence_type, c.evidence_name,
         c.student_id, c.category_id, c.department_id, c.assigned_staff_id,
         cat.category_name, d.department_name,
         su.name AS student_name, s.registration_no,
         au.name AS assigned_staff_name
  FROM complaints c
  JOIN students s    ON s.student_id = c.student_id
  JOIN users su      ON su.user_id = s.user_id
  JOIN categories cat ON cat.category_id = c.category_id
  LEFT JOIN departments d ON d.department_id = c.department_id
  LEFT JOIN staff st ON st.staff_id = c.assigned_staff_id
  LEFT JOIN users au ON au.user_id = st.user_id`;

// ROLE-BASED VISIBILITY
// student -> only own complaints, staff -> own department, admin -> everything.
// Pushes the needed value into "params" and returns a list of WHERE conditions.
function scopeConditions(user, params) {
  if (user.role === 'student') {
    params.push(user.studentId);
    return [`c.student_id = $${params.length}`];
  }
  if (user.role === 'staff') {
    params.push(user.departmentId);
    return [`c.department_id = $${params.length}`];
  }
  return [];
}

// Can this user open this complaint row?
function canView(user, complaint) {
  if (user.role === 'admin') return true;
  if (user.role === 'student') return complaint.student_id === user.studentId;
  return complaint.department_id === user.departmentId; // staff
}

// Reads :id safely; returns null when it is not a whole number.
function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// Adds a row to complaint_history (call inside a transaction)
async function addHistory(client, complaintId, status, remarks, userId) {
  await client.query(
    'INSERT INTO complaint_history (complaint_id, status, remarks, updated_by) VALUES ($1, $2, $3, $4)',
    [complaintId, status, remarks, userId]
  );
}

// ---------------------------------------------------------------------
// POST /api/complaints  (student) - create a complaint, with optional evidence file
// ---------------------------------------------------------------------
router.post('/', requireRole('student'), upload.single('evidence'), asyncHandler(async (req, res) => {
  const { title, description, location, priority, category_id } = req.body;

  const errors = [];
  if (!title || title.trim().length < 5 || title.trim().length > 150) errors.push('Title must be 5-150 characters.');
  if (!description || description.trim().length < 10) errors.push('Description must be at least 10 characters.');
  if (!location || !location.trim()) errors.push('Location is required.');
  if (!PRIORITIES.includes(priority)) errors.push('Choose a valid priority.');
  if (!parseId(category_id)) errors.push('Choose a category.');
  if (errors.length) return res.status(400).json({ message: errors.join(' ') });

  // The department is taken from the category's default department
  const cat = await pool.query(
    'SELECT category_id, default_department_id FROM categories WHERE category_id = $1', [Number(category_id)]);
  if (!cat.rows[0]) return res.status(400).json({ message: 'That category does not exist.' });
  const departmentId = cat.rows[0].default_department_id;

  // Check the real content of the uploaded file (not only what the browser claims)
  if (req.file && !looksLikeAllowedFile(req.file.buffer)) {
    return res.status(400).json({ message: 'The file is not a valid image or PDF.' });
  }

  const complaint = await withTransaction(async (client) => {
    const inserted = await client.query(
      `INSERT INTO complaints (student_id, category_id, department_id, title, description,
                               location, priority, evidence_data, evidence_type, evidence_name)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING complaint_id`,
      [req.user.studentId, cat.rows[0].category_id, departmentId, title.trim(), description.trim(),
       location.trim(), priority,
       req.file ? req.file.buffer : null,
       req.file ? req.file.mimetype : null,
       req.file ? path.basename(req.file.originalname).slice(0, 255) : null]
    );
    const id = inserted.rows[0].complaint_id;

    // Unique complaint ID, e.g. CMP-2026-00125
    const code = `CMP-${new Date().getFullYear()}-${String(id).padStart(5, '0')}`;
    await client.query('UPDATE complaints SET complaint_code = $1 WHERE complaint_id = $2', [code, id]);

    await addHistory(client, id, 'Submitted', 'Complaint submitted', req.user.id);
    await notifyUser(client, req.user.id, `Your complaint ${code} was submitted successfully.`, id);
    await notifyAdminsAndDepartment(client, departmentId,
      `New complaint ${code} (${priority}) was submitted: ${title.trim()}`, id);
    return { complaint_id: id, complaint_code: code };
  });

  res.status(201).json({ message: 'Complaint submitted.', ...complaint });
}));

// ---------------------------------------------------------------------
// GET /api/complaints/stats/summary - counters + recent complaints for the dashboards
// (declared BEFORE "/:id" so "stats" is not mistaken for an id)
// ---------------------------------------------------------------------
router.get('/stats/summary', asyncHandler(async (req, res) => {
  const params = [];
  const conditions = scopeConditions(req.user, params);
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

  const counts = await pool.query(
    `SELECT COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE c.status IN ('Submitted', 'Under Review', 'Assigned'))::int AS pending,
            COUNT(*) FILTER (WHERE c.status = 'In Progress')::int AS in_progress,
            COUNT(*) FILTER (WHERE c.status IN ('Resolved', 'Closed'))::int AS resolved
     FROM complaints c ${where}`, params);

  const recent = await pool.query(
    `${COMPLAINT_SELECT} ${where} ORDER BY c.created_at DESC LIMIT 5`, params);

  res.json({ counts: counts.rows[0], recent: recent.rows });
}));

// ---------------------------------------------------------------------
// GET /api/complaints - list with search + filters
// Query params: status, category, department, priority, date_from, date_to,
//               student, q, group (active|handled), mine (staff only)
// ---------------------------------------------------------------------
router.get('/', asyncHandler(async (req, res) => {
  const params = [];
  const conditions = scopeConditions(req.user, params);
  const q = req.query;

  // Each filter adds one condition + one parameter ($1, $2, ...). Values are never
  // pasted into the SQL text, which prevents SQL injection.
  if (q.status && STATUSES.includes(q.status)) {
    params.push(q.status); conditions.push(`c.status = $${params.length}`);
  }
  if (parseId(q.category)) {
    params.push(Number(q.category)); conditions.push(`c.category_id = $${params.length}`);
  }
  if (parseId(q.department)) {
    params.push(Number(q.department)); conditions.push(`c.department_id = $${params.length}`);
  }
  if (q.priority && PRIORITIES.includes(q.priority)) {
    params.push(q.priority); conditions.push(`c.priority = $${params.length}`);
  }
  if (q.date_from) {
    params.push(q.date_from); conditions.push(`c.created_at >= $${params.length}::date`);
  }
  if (q.date_to) {
    params.push(q.date_to); conditions.push(`c.created_at < ($${params.length}::date + 1)`);
  }
  if (q.student && q.student.trim()) {
    params.push(`%${q.student.trim()}%`);
    conditions.push(`(su.name ILIKE $${params.length} OR s.registration_no ILIKE $${params.length})`);
  }
  if (q.q && q.q.trim()) {
    params.push(`%${q.q.trim()}%`);
    conditions.push(`(c.title ILIKE $${params.length} OR c.complaint_code ILIKE $${params.length})`);
  }
  if (q.group === 'active') conditions.push(`c.status NOT IN ('Resolved', 'Closed')`);
  if (q.group === 'handled') conditions.push(`c.status IN ('Resolved', 'Closed')`);
  if (q.mine && req.user.role === 'staff') {
    params.push(req.user.staffId); conditions.push(`c.assigned_staff_id = $${params.length}`);
  }

  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const result = await pool.query(`${COMPLAINT_SELECT} ${where} ORDER BY c.created_at DESC`, params);
  res.json({ complaints: result.rows });
}));

// ---------------------------------------------------------------------
// GET /api/complaints/:id - full details with history and feedback
// ---------------------------------------------------------------------
router.get('/:id', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(404).json({ message: 'Complaint not found.' });

  const found = await pool.query(`${COMPLAINT_SELECT} WHERE c.complaint_id = $1`, [id]);
  const complaint = found.rows[0];
  if (!complaint) return res.status(404).json({ message: 'Complaint not found.' });
  if (!canView(req.user, complaint)) {
    return res.status(403).json({ message: 'You do not have access to this complaint.' });
  }

  const history = await pool.query(
    `SELECT h.history_id, h.status, h.remarks, h.updated_at, u.name AS updated_by_name, u.role AS updated_by_role
     FROM complaint_history h LEFT JOIN users u ON u.user_id = h.updated_by
     WHERE h.complaint_id = $1 ORDER BY h.updated_at, h.history_id`, [id]);
  const feedback = await pool.query(
    'SELECT rating, comment, created_at FROM feedback WHERE complaint_id = $1', [id]);

  res.json({ complaint, history: history.rows, feedback: feedback.rows[0] || null });
}));

// ---------------------------------------------------------------------
// GET /api/complaints/:id/evidence - sends the file stored in PostgreSQL
// (same access rules as the details page: owner, department staff or admin)
// ---------------------------------------------------------------------
router.get('/:id/evidence', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(404).json({ message: 'File not found.' });
  const found = await pool.query(
    `SELECT student_id, department_id, evidence_data, evidence_type, evidence_name
     FROM complaints WHERE complaint_id = $1`, [id]);
  const row = found.rows[0];
  if (!row || !row.evidence_data) return res.status(404).json({ message: 'No evidence attached.' });
  if (!canView(req.user, row)) return res.status(403).json({ message: 'You do not have access to this file.' });

  res.set('Content-Type', row.evidence_type);
  res.set('Content-Disposition', `inline; filename="${encodeURIComponent(row.evidence_name || 'evidence')}"`);
  res.set('Cache-Control', 'private, max-age=3600');
  res.send(row.evidence_data);
}));

// ---------------------------------------------------------------------
// PUT /api/complaints/:id/status  (staff, admin) - change status + add remarks
// ---------------------------------------------------------------------
router.put('/:id/status', requireRole('staff', 'admin'), asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const { status, remarks } = req.body;
  const allowed = req.user.role === 'admin' ? STATUSES : STAFF_STATUSES;

  if (!id) return res.status(404).json({ message: 'Complaint not found.' });
  if (!allowed.includes(status)) return res.status(400).json({ message: 'You cannot set that status.' });
  if (status === 'Resolved' && (!remarks || !remarks.trim())) {
    return res.status(400).json({ message: 'Please add remarks explaining how it was resolved.' });
  }

  const found = await pool.query('SELECT * FROM complaints WHERE complaint_id = $1', [id]);
  const complaint = found.rows[0];
  if (!complaint) return res.status(404).json({ message: 'Complaint not found.' });
  if (!canView(req.user, complaint)) {
    return res.status(403).json({ message: 'This complaint belongs to another department.' });
  }

  await withTransaction(async (client) => {
    await client.query('UPDATE complaints SET status = $1, updated_at = NOW() WHERE complaint_id = $2', [status, id]);
    await addHistory(client, id, status, remarks ? remarks.trim() : null, req.user.id);

    // Tell the student
    const owner = await client.query('SELECT user_id FROM students WHERE student_id = $1', [complaint.student_id]);
    let message = `Your complaint ${complaint.complaint_code} is now ${status}.`;
    if (status === 'Resolved') message = `Your complaint ${complaint.complaint_code} has been resolved. Please give feedback.`;
    await notifyUser(client, owner.rows[0].user_id, message, id);
  });

  res.json({ message: `Status updated to ${status}.` });
}));

// ---------------------------------------------------------------------
// PUT /api/complaints/:id/assign  (admin) - choose department and (optionally) staff
// ---------------------------------------------------------------------
router.put('/:id/assign', requireRole('admin'), asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const departmentId = parseId(req.body.department_id);
  const staffId = req.body.staff_id ? parseId(req.body.staff_id) : null;
  if (!id) return res.status(404).json({ message: 'Complaint not found.' });
  if (!departmentId) return res.status(400).json({ message: 'Choose a department.' });

  const found = await pool.query('SELECT * FROM complaints WHERE complaint_id = $1', [id]);
  const complaint = found.rows[0];
  if (!complaint) return res.status(404).json({ message: 'Complaint not found.' });

  // The staff member (if any) must belong to the chosen department
  let staffUser = null;
  if (staffId) {
    const s = await pool.query(
      `SELECT st.user_id, u.name FROM staff st JOIN users u ON u.user_id = st.user_id
       WHERE st.staff_id = $1 AND st.department_id = $2`, [staffId, departmentId]);
    if (!s.rows[0]) return res.status(400).json({ message: 'That staff member is not in the chosen department.' });
    staffUser = s.rows[0];
  }
  const dept = await pool.query('SELECT department_name FROM departments WHERE department_id = $1', [departmentId]);
  if (!dept.rows[0]) return res.status(400).json({ message: 'That department does not exist.' });

  // Only move the status to "Assigned" if the complaint has not started yet
  const newStatus = ['Submitted', 'Under Review', 'Assigned'].includes(complaint.status)
    ? 'Assigned' : complaint.status;
  const remarks = `Assigned to ${dept.rows[0].department_name}` + (staffUser ? ` - ${staffUser.name}` : '');

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE complaints SET department_id = $1, assigned_staff_id = $2, status = $3, updated_at = NOW()
       WHERE complaint_id = $4`, [departmentId, staffId, newStatus, id]);
    await addHistory(client, id, newStatus, remarks, req.user.id);

    const owner = await client.query('SELECT user_id FROM students WHERE student_id = $1', [complaint.student_id]);
    await notifyUser(client, owner.rows[0].user_id,
      `Your complaint ${complaint.complaint_code} was assigned to ${dept.rows[0].department_name}.`, id);
    if (staffUser) {
      await notifyUser(client, staffUser.user_id, `Complaint ${complaint.complaint_code} was assigned to you.`, id);
    }
  });

  res.json({ message: 'Complaint assigned.' });
}));

// ---------------------------------------------------------------------
// POST /api/complaints/:id/feedback  (student) - only after the complaint is resolved
// ---------------------------------------------------------------------
router.post('/:id/feedback', requireRole('student'), asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const rating = Number(req.body.rating);
  const comment = req.body.comment ? req.body.comment.trim() : null;
  if (!id) return res.status(404).json({ message: 'Complaint not found.' });
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ message: 'Choose a rating from 1 to 5 stars.' });
  }

  const found = await pool.query('SELECT * FROM complaints WHERE complaint_id = $1', [id]);
  const complaint = found.rows[0];
  if (!complaint || complaint.student_id !== req.user.studentId) {
    return res.status(404).json({ message: 'Complaint not found.' });
  }
  if (complaint.status !== 'Resolved') {
    return res.status(400).json({ message: 'Feedback can only be given for resolved complaints.' });
  }

  await withTransaction(async (client) => {
    // UNIQUE(complaint_id) in the table stops a second feedback
    await client.query(
      'INSERT INTO feedback (complaint_id, student_id, rating, comment) VALUES ($1, $2, $3, $4)',
      [id, req.user.studentId, rating, comment]);
    // Feedback given -> the complaint is closed
    await client.query("UPDATE complaints SET status = 'Closed', updated_at = NOW() WHERE complaint_id = $1", [id]);
    await addHistory(client, id, 'Closed', 'Feedback received', req.user.id);

    if (complaint.assigned_staff_id) {
      const staff = await client.query('SELECT user_id FROM staff WHERE staff_id = $1', [complaint.assigned_staff_id]);
      await notifyUser(client, staff.rows[0].user_id,
        `You received ${rating}/5 stars on complaint ${complaint.complaint_code}.`, id);
    }
  });

  res.status(201).json({ message: 'Thank you for your feedback!' });
}));

module.exports = router;
