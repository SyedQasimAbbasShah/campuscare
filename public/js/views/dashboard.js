/* views/dashboard.js - dashboards for student, staff and admin + the chart helper */

// Draws a horizontal bar chart using plain HTML/CSS (no chart library).
// items = [{ label: 'IT', count: 5 }, ...]
function barChart(items, colorClass = '') {
  if (!items || items.length === 0) return '<p class="empty">No data yet.</p>';
  const max = Math.max(...items.map((i) => i.count), 1);
  return items.map((i) => `
    <div class="bar-row">
      <span class="name" title="${esc(i.label)}">${esc(i.label)}</span>
      <div class="bar-track"><div class="bar-fill ${colorClass}" style="width:${(i.count / max) * 100}%"></div></div>
      <span class="num">${i.count}</span>
    </div>`).join('');
}

// A small table of complaints (used on dashboards and in the list view)
function complaintsTable(rows, showStudent) {
  if (rows.length === 0) return '<p class="empty">No complaints found.</p>';
  return `
    <div class="table-wrap"><table>
      <thead><tr>
        <th>ID</th><th>Title</th>${showStudent ? '<th>Student</th>' : ''}
        <th>Category</th><th>Department</th><th>Priority</th><th>Status</th><th>Date</th>
      </tr></thead>
      <tbody>
        ${rows.map((c) => `
          <tr class="clickable" onclick="location.hash='#/complaints/${c.complaint_id}'">
            <td><strong>${esc(c.complaint_code)}</strong></td>
            <td>${esc(c.title)}</td>
            ${showStudent ? `<td>${esc(c.student_name)}<br><span class="muted small">${esc(c.registration_no)}</span></td>` : ''}
            <td>${esc(c.category_name)}</td>
            <td>${esc(c.department_name || '-')}</td>
            <td>${priorityBadge(c.priority)}</td>
            <td>${statusBadge(c.status)}</td>
            <td>${fmtDate(c.created_at)}</td>
          </tr>`).join('')}
      </tbody>
    </table></div>`;
}

function statCard(value, label, cls = '') {
  return `<div class="stat-card ${cls}"><div class="value">${value}</div><div class="label">${esc(label)}</div></div>`;
}

async function renderDashboard(el) {
  if (user.role === 'admin') return renderAdminDashboard(el);

  // Student and staff dashboards share the same layout
  const data = await api('GET', '/complaints/stats/summary');
  const c = data.counts;
  const isStudent = user.role === 'student';

  el.innerHTML = `
    <div class="page-head">
      <div><h1>Hello, ${esc(user.name.split(' ')[0])} 👋</h1>
        <p class="muted">${isStudent ? 'Here is an overview of your complaints.'
          : 'Complaints routed to your department.'}</p></div>
      ${isStudent ? '<a class="btn btn-primary" href="#/complaints/new">+ New Complaint</a>' : ''}
    </div>
    <div class="stat-grid">
      ${statCard(c.total, 'Total complaints')}
      ${statCard(c.pending, 'Pending', 'warn')}
      ${statCard(c.in_progress, 'In progress', 'info')}
      ${statCard(c.resolved, 'Resolved / closed', 'ok')}
    </div>
    <div class="card">
      <div class="card-title"><h2>Recent complaints</h2><a href="#/complaints">View all</a></div>
      ${complaintsTable(data.recent, !isStudent)}
    </div>`;
}

async function renderAdminDashboard(el) {
  // Two requests at the same time
  const [report, summary] = await Promise.all([
    api('GET', '/admin/reports'),
    api('GET', '/complaints/stats/summary')
  ]);
  const t = report.totals;

  el.innerHTML = `
    <div class="page-head"><div><h1>Admin Dashboard</h1>
      <p class="muted">System-wide statistics and activity.</p></div></div>

    <div class="stat-grid">
      ${statCard(report.users.total_users, 'Total users')}
      ${statCard(t.total, 'Total complaints')}
      ${statCard(t.pending, 'Pending', 'warn')}
      ${statCard(t.in_progress, 'In progress', 'info')}
      ${statCard(t.resolved, 'Resolved / closed', 'ok')}
      ${statCard(t.high_priority, 'Open high priority', 'bad')}
    </div>

    <div class="grid-2">
      <div class="card"><h2>Complaints by category</h2>${barChart(report.byCategory)}</div>
      <div class="card"><h2>Complaints by department</h2>${barChart(report.byDepartment, 'teal')}</div>
    </div>
    <div class="grid-2">
      <div class="card"><h2>Monthly trend</h2>${barChart(report.monthly, 'amber')}</div>
      <div class="card"><h2>Service quality</h2>
        ${report.rating.total
          ? `<p style="font-size:2.2rem;margin:.3rem 0" class="stars-static">${starsText(Math.round(report.rating.average))}</p>
             <p><strong>${report.rating.average}</strong> / 5 average from ${report.rating.total} feedback(s)</p>`
          : '<p class="empty">No feedback yet.</p>'}
      </div>
    </div>

    <div class="card">
      <div class="card-title"><h2>Latest complaints</h2><a href="#/complaints">Manage all</a></div>
      ${complaintsTable(summary.recent, true)}
    </div>`;
}
