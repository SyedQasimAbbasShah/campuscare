/* views/admin.js - admin pages: users, departments, categories, reports, settings */

/* =====================================================================
   USERS (students / staff / admins)
   ===================================================================== */
async function renderAdminUsers(el, activeRole = '') {
  const meta = await getMeta();
  const query = activeRole ? '?role=' + activeRole : '';
  const { users } = await api('GET', '/admin/users' + query);
  const tabs = [['', 'All'], ['student', 'Students'], ['staff', 'Staff'], ['admin', 'Admins']];

  el.innerHTML = `
    <div class="page-head"><h1>Manage Users</h1>
      <button class="btn btn-primary" id="addUser">+ Add Staff / Admin</button></div>
    <div class="tabs">${tabs.map(([role, label]) =>
      `<button class="tab ${role === activeRole ? 'active' : ''}" data-role="${role}">${label}</button>`).join('')}</div>
    <div class="card"><div class="table-wrap"><table>
      <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Details</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>
        ${users.map((u) => `
          <tr>
            <td><strong>${esc(u.name)}</strong></td>
            <td>${esc(u.email)}</td>
            <td>${roleBadge(u.role)}</td>
            <td class="small">${u.role === 'student' ? `${esc(u.registration_no)}<br>${esc(u.academic_department)}, Sem ${esc(u.semester)}`
              : u.role === 'staff' ? `${esc(u.department_name)}<br>${esc(u.designation || '')}` : '-'}</td>
            <td>${u.is_active ? '<span class="badge status-Resolved">Active</span>' : '<span class="badge priority-Urgent">Inactive</span>'}</td>
            <td><div class="actions">
              <button class="btn btn-ghost btn-sm" data-edit="${u.user_id}">Edit</button>
              <button class="btn btn-danger btn-sm" data-delete="${u.user_id}">Delete</button>
            </div></td>
          </tr>`).join('')}
      </tbody></table></div>
      ${users.length === 0 ? '<p class="empty">No users found.</p>' : ''}
    </div>`;

  const refresh = () => renderAdminUsers(el, activeRole);
  const deptOptions = (selected) => meta.departments.map((d) =>
    `<option value="${d.department_id}" ${d.department_id === selected ? 'selected' : ''}>${esc(d.department_name)}</option>`).join('');

  el.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => renderAdminUsers(el, t.dataset.role)));

  // ----- Add staff / admin -----
  el.querySelector('#addUser').addEventListener('click', () => {
    const dialog = openModal('Add account', `
      <div class="form-group"><label>Role *</label>
        <select name="role" id="newRole"><option value="staff">Staff</option><option value="admin">Admin</option></select></div>
      <div class="form-group"><label>Full name *</label><input type="text" name="name"></div>
      <div class="form-group"><label>Email *</label><input type="email" name="email"></div>
      <div class="form-group"><label>Password * (min 6)</label><input type="password" name="password"></div>
      <div class="form-group"><label>Phone</label><input type="tel" name="phone"></div>
      <div id="staffFields">
        <div class="form-group"><label>Department *</label><select name="department_id">${deptOptions()}</select></div>
        <div class="form-group"><label>Designation</label><input type="text" name="designation"></div>
      </div>`,
      async (fd) => {
        await api('POST', '/admin/users', Object.fromEntries(fd));
        toast('Account created.', 'success');
        refresh();
      }, 'Create');
    // Staff-only fields are hidden when creating an admin
    dialog.querySelector('#newRole').addEventListener('change', (e) =>
      dialog.querySelector('#staffFields').classList.toggle('hidden', e.target.value !== 'staff'));
  });

  // ----- Edit -----
  el.querySelectorAll('[data-edit]').forEach((btn) => btn.addEventListener('click', () => {
    const u = users.find((x) => x.user_id === Number(btn.dataset.edit));
    openModal('Edit ' + u.name, `
      <div class="form-group"><label>Full name *</label><input type="text" name="name" value="${esc(u.name)}"></div>
      <div class="form-group"><label>Email</label><input type="email" value="${esc(u.email)}" disabled></div>
      <div class="form-group"><label>Phone</label><input type="tel" name="phone" value="${esc(u.phone || '')}"></div>
      ${u.role === 'staff' ? `
        <div class="form-group"><label>Department *</label><select name="department_id">${deptOptions(u.department_id)}</select></div>
        <div class="form-group"><label>Designation</label><input type="text" name="designation" value="${esc(u.designation || '')}"></div>` : ''}
      <div class="form-group"><label>New password (leave empty to keep)</label><input type="password" name="new_password"></div>
      <div class="checkbox-row"><input type="checkbox" name="is_active" id="isActive" ${u.is_active ? 'checked' : ''}><label for="isActive">Account is active</label></div>`,
      async (fd) => {
        const body = Object.fromEntries(fd);
        body.is_active = fd.has('is_active'); // unchecked checkboxes are missing from FormData
        await api('PUT', '/admin/users/' + u.user_id, body);
        toast('User updated.', 'success');
        refresh();
      });
  }));

  // ----- Delete -----
  el.querySelectorAll('[data-delete]').forEach((btn) => btn.addEventListener('click', () => {
    const u = users.find((x) => x.user_id === Number(btn.dataset.delete));
    confirmBox(`Delete ${u.name}? This cannot be undone.`, async () => {
      await api('DELETE', '/admin/users/' + u.user_id);
      toast('User deleted.', 'success');
      refresh();
    });
  }));
}

/* =====================================================================
   DEPARTMENTS
   ===================================================================== */
async function renderAdminDepartments(el) {
  const { departments } = await api('GET', '/admin/departments');

  el.innerHTML = `
    <div class="page-head"><h1>Departments</h1><button class="btn btn-primary" id="addDept">+ Add Department</button></div>
    <div class="card"><div class="table-wrap"><table>
      <thead><tr><th>Name</th><th>Description</th><th>Staff</th><th>Complaints</th><th>Actions</th></tr></thead>
      <tbody>${departments.map((d) => `
        <tr><td><strong>${esc(d.department_name)}</strong></td><td>${esc(d.description || '')}</td>
          <td>${d.staff_count}</td><td>${d.complaint_count}</td>
          <td><div class="actions">
            <button class="btn btn-ghost btn-sm" data-edit="${d.department_id}">Edit</button>
            <button class="btn btn-danger btn-sm" data-delete="${d.department_id}">Delete</button></div></td></tr>`).join('')}
      </tbody></table></div></div>`;

  const refresh = () => { metaCache = null; renderAdminDepartments(el); }; // reset cached dropdowns
  const fields = (d = {}) => `
    <div class="form-group"><label>Name *</label><input type="text" name="department_name" value="${esc(d.department_name || '')}"></div>
    <div class="form-group"><label>Description</label><textarea name="description" style="min-height:80px">${esc(d.description || '')}</textarea></div>`;

  el.querySelector('#addDept').addEventListener('click', () =>
    openModal('Add department', fields(), async (fd) => {
      await api('POST', '/admin/departments', Object.fromEntries(fd));
      toast('Department created.', 'success'); refresh();
    }, 'Create'));

  el.querySelectorAll('[data-edit]').forEach((btn) => btn.addEventListener('click', () => {
    const d = departments.find((x) => x.department_id === Number(btn.dataset.edit));
    openModal('Edit department', fields(d), async (fd) => {
      await api('PUT', '/admin/departments/' + d.department_id, Object.fromEntries(fd));
      toast('Department updated.', 'success'); refresh();
    });
  }));

  el.querySelectorAll('[data-delete]').forEach((btn) => btn.addEventListener('click', () => {
    const d = departments.find((x) => x.department_id === Number(btn.dataset.delete));
    confirmBox(`Delete the ${d.department_name} department?`, async () => {
      await api('DELETE', '/admin/departments/' + d.department_id);
      toast('Department deleted.', 'success'); refresh();
    });
  }));
}

/* =====================================================================
   CATEGORIES
   ===================================================================== */
async function renderAdminCategories(el) {
  const meta = await getMeta();
  const { categories } = await api('GET', '/admin/categories');

  el.innerHTML = `
    <div class="page-head"><h1>Complaint Categories</h1><button class="btn btn-primary" id="addCat">+ Add Category</button></div>
    <div class="card"><div class="table-wrap"><table>
      <thead><tr><th>Name</th><th>Description</th><th>Default department</th><th>Complaints</th><th>Actions</th></tr></thead>
      <tbody>${categories.map((c) => `
        <tr><td><strong>${esc(c.category_name)}</strong></td><td>${esc(c.description || '')}</td>
          <td>${esc(c.default_department_name || '-')}</td><td>${c.complaint_count}</td>
          <td><div class="actions">
            <button class="btn btn-ghost btn-sm" data-edit="${c.category_id}">Edit</button>
            <button class="btn btn-danger btn-sm" data-delete="${c.category_id}">Delete</button></div></td></tr>`).join('')}
      </tbody></table></div></div>`;

  const refresh = () => { metaCache = null; renderAdminCategories(el); };
  const fields = (c = {}) => `
    <div class="form-group"><label>Name *</label><input type="text" name="category_name" value="${esc(c.category_name || '')}"></div>
    <div class="form-group"><label>Description</label><textarea name="description" style="min-height:80px">${esc(c.description || '')}</textarea></div>
    <div class="form-group"><label>Default department</label><select name="default_department_id">
      <option value="">None</option>${meta.departments.map((d) =>
        `<option value="${d.department_id}" ${d.department_id === c.default_department_id ? 'selected' : ''}>${esc(d.department_name)}</option>`).join('')}
    </select></div>`;

  el.querySelector('#addCat').addEventListener('click', () =>
    openModal('Add category', fields(), async (fd) => {
      await api('POST', '/admin/categories', Object.fromEntries(fd));
      toast('Category created.', 'success'); refresh();
    }, 'Create'));

  el.querySelectorAll('[data-edit]').forEach((btn) => btn.addEventListener('click', () => {
    const c = categories.find((x) => x.category_id === Number(btn.dataset.edit));
    openModal('Edit category', fields(c), async (fd) => {
      await api('PUT', '/admin/categories/' + c.category_id, Object.fromEntries(fd));
      toast('Category updated.', 'success'); refresh();
    });
  }));

  el.querySelectorAll('[data-delete]').forEach((btn) => btn.addEventListener('click', () => {
    const c = categories.find((x) => x.category_id === Number(btn.dataset.delete));
    confirmBox(`Delete the "${c.category_name}" category?`, async () => {
      await api('DELETE', '/admin/categories/' + c.category_id);
      toast('Category deleted.', 'success'); refresh();
    });
  }));
}

/* =====================================================================
   REPORTS / STATISTICS
   ===================================================================== */
async function renderAdminReports(el) {
  const r = await api('GET', '/admin/reports');
  const t = r.totals;
  const rate = t.total ? Math.round((t.resolved / t.total) * 100) : 0;

  el.innerHTML = `
    <div class="page-head"><h1>Reports &amp; Statistics</h1>
      <button class="btn btn-outline" onclick="window.print()">🖨️ Print</button></div>
    <div class="stat-grid">
      ${statCard(t.total, 'Total complaints')}
      ${statCard(rate + '%', 'Resolution rate', 'ok')}
      ${statCard(t.high_priority, 'Open high priority', 'bad')}
      ${statCard(r.rating.total ? r.rating.average + ' ★' : '-', 'Average rating', 'warn')}
    </div>
    <div class="grid-2">
      <div class="card"><h2>By status</h2>${barChart(r.byStatus)}</div>
      <div class="card"><h2>By category (most common first)</h2>${barChart(r.byCategory)}</div>
      <div class="card"><h2>By department (most active first)</h2>${barChart(r.byDepartment, 'teal')}</div>
      <div class="card"><h2>Monthly trend (last 6 months)</h2>${barChart(r.monthly, 'amber')}</div>
    </div>`;
}

/* =====================================================================
   SETTINGS
   ===================================================================== */
async function renderAdminSettings(el) {
  const { settings } = await api('GET', '/admin/settings');

  el.innerHTML = `
    <div class="page-head"><h1>System Settings</h1></div>
    <div class="card" style="max-width:620px">
      <form id="settingsForm" novalidate>
        <div class="form-group"><label>Site name *</label>
          <input type="text" name="site_name" value="${esc(settings.site_name || '')}"></div>
        <div class="form-group"><label>Contact email</label>
          <input type="email" name="contact_email" value="${esc(settings.contact_email || '')}"></div>
        <div class="checkbox-row form-group">
          <input type="checkbox" name="allow_registration" id="allowReg" ${settings.allow_registration !== 'false' ? 'checked' : ''}>
          <label for="allowReg">Allow new students to register</label></div>
        <button class="btn btn-primary" type="submit">Save settings</button>
      </form>
    </div>`;

  el.querySelector('#settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const res = await api('PUT', '/admin/settings', {
        site_name: fd.get('site_name'),
        contact_email: fd.get('contact_email'),
        allow_registration: fd.has('allow_registration')
      });
      toast(res.message, 'success');
    } catch (err) { toast(err.message, 'error'); }
  });
}
