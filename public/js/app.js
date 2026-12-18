/* =====================================================================
   app.js - the app shell: sidebar menu, top bar and the hash router.
   Every "view" (js/views/*.js) is a function: render(container, params).
   ===================================================================== */

const user = Auth.user();

// Not logged in -> go to the login page
if (!Auth.token() || !user) {
  location.href = '/login.html';
}

const viewEl = document.getElementById('view');

// ---------- Sidebar menu (different for each role) ----------
const MENUS = {
  student: [
    ['#/dashboard', '🏠', 'Dashboard'],
    ['#/complaints/new', '➕', 'Submit Complaint'],
    ['#/complaints', '📋', 'My Complaints'],
    ['#/notifications', '🔔', 'Notifications'],
    ['#/profile', '👤', 'My Profile']
  ],
  staff: [
    ['#/dashboard', '🏠', 'Dashboard'],
    ['#/complaints', '📋', 'Assigned Complaints'],
    ['#/notifications', '🔔', 'Notifications'],
    ['#/profile', '👤', 'Profile']
  ],
  admin: [
    ['#/dashboard', '🏠', 'Dashboard'],
    ['#/complaints', '📋', 'Complaints'],
    ['#/admin/users', '👥', 'Users'],
    ['#/admin/departments', '🏢', 'Departments'],
    ['#/admin/categories', '🏷️', 'Categories'],
    ['#/admin/reports', '📊', 'Reports'],
    ['#/admin/settings', '⚙️', 'Settings'],
    ['#/notifications', '🔔', 'Notifications'],
    ['#/profile', '👤', 'Profile']
  ]
};

function buildSidebar() {
  document.getElementById('sideNav').innerHTML = MENUS[user.role]
    .map(([href, icon, label]) => `<a href="${href}" data-href="${href}">${icon} ${esc(label)}</a>`)
    .join('');
  document.getElementById('userName').textContent = user.name;
  document.getElementById('userRole').textContent = user.role;
  document.getElementById('userAvatar').textContent = user.name.charAt(0).toUpperCase();
}

// Highlights the menu item that matches the current page
function highlightMenu(path) {
  document.querySelectorAll('#sideNav a').forEach((a) => {
    const target = a.dataset.href.slice(1); // remove "#"
    // "/complaints" must not stay highlighted on "/complaints/new"
    const active = path === target || (target !== '/complaints' && target !== '/dashboard' && path.startsWith(target + '/'));
    a.classList.toggle('active', active);
  });
}

// ---------- Routes ----------
// pattern -> { title, roles allowed, render function }
const ROUTES = [
  { pattern: /^\/dashboard$/,          title: 'Dashboard',        roles: ['student', 'staff', 'admin'], render: (el) => renderDashboard(el) },
  { pattern: /^\/complaints$/,         title: 'Complaints',       roles: ['student', 'staff', 'admin'], render: (el) => renderComplaintList(el) },
  { pattern: /^\/complaints\/new$/,    title: 'Submit Complaint', roles: ['student'],                   render: (el) => renderSubmitComplaint(el) },
  { pattern: /^\/complaints\/(\d+)$/,  title: 'Complaint Details', roles: ['student', 'staff', 'admin'], render: (el, m) => renderComplaintDetails(el, Number(m[1])) },
  { pattern: /^\/notifications$/,      title: 'Notifications',    roles: ['student', 'staff', 'admin'], render: (el) => renderNotifications(el) },
  { pattern: /^\/profile$/,            title: 'My Profile',       roles: ['student', 'staff', 'admin'], render: (el) => renderProfile(el) },
  { pattern: /^\/admin\/users$/,       title: 'Manage Users',     roles: ['admin'], render: (el) => renderAdminUsers(el) },
  { pattern: /^\/admin\/departments$/, title: 'Departments',      roles: ['admin'], render: (el) => renderAdminDepartments(el) },
  { pattern: /^\/admin\/categories$/,  title: 'Categories',       roles: ['admin'], render: (el) => renderAdminCategories(el) },
  { pattern: /^\/admin\/reports$/,     title: 'Reports & Statistics', roles: ['admin'], render: (el) => renderAdminReports(el) },
  { pattern: /^\/admin\/settings$/,    title: 'Settings',         roles: ['admin'], render: (el) => renderAdminSettings(el) }
];

async function route() {
  const path = location.hash.slice(1) || '/dashboard';
  closeSidebar();

  for (const r of ROUTES) {
    const match = path.match(r.pattern);
    if (!match) continue;

    // Role guard: e.g. a student typing #/admin/users sees this message
    // (the server also blocks the API calls, so this is only for a nice screen)
    if (!r.roles.includes(user.role)) {
      viewEl.innerHTML = '<div class="card empty"><h2>Access denied</h2><p>You do not have permission to open this page.</p></div>';
      return;
    }
    document.getElementById('pageTitle').textContent = r.title;
    document.title = r.title + ' - CampusCare';
    highlightMenu(path);
    viewEl.innerHTML = '<div class="spinner">Loading...</div>';
    try {
      await r.render(viewEl, match);
    } catch (err) {
      viewEl.innerHTML = `<div class="alert alert-error">${esc(err.message)}</div>`;
    }
    window.scrollTo(0, 0);
    refreshBell();
    return;
  }
  viewEl.innerHTML = '<div class="card empty"><h2>Page not found</h2><a href="#/dashboard">Go to dashboard</a></div>';
}

// ---------- Notification bell ----------
async function refreshBell() {
  try {
    const data = await api('GET', '/notifications');
    const badge = document.getElementById('bellBadge');
    badge.textContent = data.unread;
    badge.classList.toggle('hidden', data.unread === 0);
  } catch (e) { /* ignore: the bell is not critical */ }
}

// ---------- Mobile sidebar ----------
function closeSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('overlay').classList.remove('show');
}
document.getElementById('menuBtn').addEventListener('click', () => {
  document.getElementById('sidebar').classList.toggle('open');
  document.getElementById('overlay').classList.toggle('show');
});
document.getElementById('overlay').addEventListener('click', closeSidebar);
document.getElementById('logoutBtn').addEventListener('click', () => Auth.logout());

// ---------- Start ----------
buildSidebar();
window.addEventListener('hashchange', route);
route();
setInterval(refreshBell, 60000); // check for new notifications every minute

// Keep the stored user fresh (e.g. name changed on another device)
api('GET', '/auth/me').then((d) => Auth.save(Auth.token(), d.user)).catch(() => {});
