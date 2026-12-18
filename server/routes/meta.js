// Small routes used by many pages: public settings, dropdown data, smart classification.
const express = require('express');
const pool = require('../db');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth } = require('../middleware/auth');
const { classify } = require('../utils/classifier');

const router = express.Router();

// GET /api/public/settings  (no login needed - used by the register page and footer)
router.get('/public/settings', asyncHandler(async (req, res) => {
  const result = await pool.query('SELECT key, value FROM settings');
  const settings = {};
  result.rows.forEach((row) => { settings[row.key] = row.value; });
  res.json({
    site_name: settings.site_name || 'CampusCare',
    allow_registration: settings.allow_registration !== 'false',
    contact_email: settings.contact_email || ''
  });
}));

// GET /api/public/stats  -> live numbers for the home page (no login needed)
router.get('/public/stats', asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT (SELECT COUNT(*)::int FROM complaints) AS total,
            (SELECT COUNT(*)::int FROM complaints WHERE status IN ('Resolved', 'Closed')) AS resolved,
            (SELECT COUNT(*)::int FROM departments) AS departments,
            (SELECT COUNT(*)::int FROM users WHERE role = 'student') AS students`);
  res.json(result.rows[0]);
}));

// GET /api/meta  -> categories and departments for dropdowns
router.get('/meta', requireAuth, asyncHandler(async (req, res) => {
  const categories = await pool.query(
    'SELECT category_id, category_name, default_department_id FROM categories ORDER BY category_name');
  const departments = await pool.query(
    'SELECT department_id, department_name FROM departments ORDER BY department_name');
  res.json({
    categories: categories.rows,
    departments: departments.rows,
    statuses: ['Submitted', 'Under Review', 'Assigned', 'In Progress', 'Resolved', 'Closed'],
    priorities: ['Low', 'Medium', 'High', 'Urgent']
  });
}));

// POST /api/classify  -> smart category / department / priority suggestion
router.post('/classify', requireAuth, asyncHandler(async (req, res) => {
  const { title = '', description = '' } = req.body;
  if (`${title} ${description}`.trim().length < 5) {
    return res.status(400).json({ message: 'Write a short description first.' });
  }

  const suggestion = classify(title, description);

  // Look up the category and its default department in the database
  const result = await pool.query(
    `SELECT c.category_id, c.category_name, d.department_id, d.department_name
     FROM categories c
     LEFT JOIN departments d ON d.department_id = c.default_department_id
     WHERE c.category_name = $1`,
    [suggestion.category]
  );
  const row = result.rows[0] || {};
  res.json({
    category_id: row.category_id || null,
    category: row.category_name || suggestion.category,
    department_id: row.department_id || null,
    department: row.department_name || 'Administration',
    priority: suggestion.priority,
    matched: suggestion.matched
  });
}));

module.exports = router;
