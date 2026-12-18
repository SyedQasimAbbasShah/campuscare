// Helpers for creating in-system notifications.
// "db" can be the pool or a transaction client (both have .query).

async function notifyUser(db, userId, message, complaintId = null) {
  await db.query(
    'INSERT INTO notifications (user_id, complaint_id, message) VALUES ($1, $2, $3)',
    [userId, complaintId, message]
  );
}

// Notify every admin, plus all staff of one department (if given).
async function notifyAdminsAndDepartment(db, departmentId, message, complaintId) {
  const result = await db.query(
    `SELECT user_id FROM users WHERE role = 'admin' AND is_active
     UNION
     SELECT s.user_id FROM staff s JOIN users u ON u.user_id = s.user_id
     WHERE s.department_id = $1 AND u.is_active`,
    [departmentId]
  );
  for (const row of result.rows) {
    await notifyUser(db, row.user_id, message, complaintId);
  }
}

module.exports = { notifyUser, notifyAdminsAndDepartment };
