/* views/complaints.js - complaint list (with filters), submit form and details page */

// Dropdown data (categories, departments...) is loaded once and reused
let metaCache = null;
async function getMeta() {
  if (!metaCache) metaCache = await api('GET', '/meta');
  return metaCache;
}
const optionList = (items, valueKey, labelKey, placeholder) =>
  `<option value="">${esc(placeholder)}</option>` +
  items.map((i) => `<option value="${i[valueKey]}">${esc(i[labelKey])}</option>`).join('');

/* =====================================================================
   LIST + SEARCH & FILTERS
   ===================================================================== */
async function renderComplaintList(el) {
  const meta = await getMeta();
  const isAdmin = user.role === 'admin';
  const isStaff = user.role === 'staff';
  const isStudent = user.role === 'student';
  const heading = isStudent ? 'My Complaints' : isStaff ? 'Assigned Complaints' : 'All Complaints';

  el.innerHTML = `
    <div class="page-head"><h1>${heading}</h1>
      ${isStudent ? '<a class="btn btn-primary" href="#/complaints/new">+ New Complaint</a>' : ''}</div>

    <div class="card">
      <form id="filters" class="filters">
        <div class="form-group"><label>Search</label><input type="text" name="q" placeholder="Title or ID"></div>
        ${!isStudent ? '<div class="form-group"><label>Student</label><input type="text" name="student" placeholder="Name or reg. no"></div>' : ''}
        <div class="form-group"><label>Status</label>
          <select name="status">${optionList(meta.statuses.map((s) => ({ v: s, l: s })), 'v', 'l', 'All')}</select></div>
        <div class="form-group"><label>Priority</label>
          <select name="priority">${optionList(meta.priorities.map((s) => ({ v: s, l: s })), 'v', 'l', 'All')}</select></div>
        <div class="form-group"><label>Category</label>
          <select name="category">${optionList(meta.categories, 'category_id', 'category_name', 'All')}</select></div>
        ${isAdmin ? `<div class="form-group"><label>Department</label>
          <select name="department">${optionList(meta.departments, 'department_id', 'department_name', 'All')}</select></div>` : ''}
        <div class="form-group"><label>From</label><input type="date" name="date_from"></div>
        <div class="form-group"><label>To</label><input type="date" name="date_to"></div>
        ${isStaff ? `<div class="form-group"><label>Show</label>
          <select name="group"><option value="">All</option><option value="active">Active</option>
          <option value="handled">Previously handled</option></select></div>
          <div class="form-group checkbox-row"><input type="checkbox" name="mine" id="mine"><label for="mine">Assigned to me</label></div>` : ''}
        <div class="form-group"><button type="reset" class="btn btn-ghost btn-block">Clear</button></div>
      </form>
    </div>

    <div class="card" id="listBox"><div class="spinner">Loading...</div></div>`;

  const form = el.querySelector('#filters');
  const listBox = el.querySelector('#listBox');

  async function load() {
    // Turn the form into ?status=...&priority=... (empty fields are skipped)
    const params = new URLSearchParams();
    new FormData(form).forEach((value, key) => { if (value) params.append(key, value); });
    try {
      const data = await api('GET', '/complaints?' + params.toString());
      listBox.innerHTML = `<p class="muted small">${data.complaints.length} complaint(s)</p>` +
        complaintsTable(data.complaints, !isStudent);
    } catch (err) {
      listBox.innerHTML = `<div class="alert alert-error">${esc(err.message)}</div>`;
    }
  }

  form.addEventListener('input', debounce(load, 300));   // search while typing
  form.addEventListener('reset', () => setTimeout(load)); // after the fields are cleared
  load();
}

/* =====================================================================
   SUBMIT COMPLAINT (student)  + smart classification
   ===================================================================== */
async function renderSubmitComplaint(el) {
  const meta = await getMeta();

  el.innerHTML = `
    <div class="page-head"><h1>Submit a Complaint</h1></div>
    <div class="card" style="max-width:760px">
      <div id="formAlert" class="alert alert-error hidden"></div>
      <form id="complaintForm" novalidate>
        <div class="form-group"><label for="title">Title *</label>
          <input type="text" id="title" name="title" maxlength="150" placeholder="Short summary of the problem"></div>
        <div class="form-group"><label for="description">Description *</label>
          <textarea id="description" name="description" placeholder="Explain what is wrong, since when, and who is affected"></textarea></div>

        <div class="form-group">
          <button type="button" class="btn btn-outline btn-sm" id="suggestBtn">🤖 Suggest category &amp; priority</button>
        </div>
        <div id="suggestBox" class="suggest-box hidden"></div>

        <div class="form-row">
          <div class="form-group"><label for="category_id">Category *</label>
            <select id="category_id" name="category_id">${optionList(meta.categories, 'category_id', 'category_name', 'Select category')}</select></div>
          <div class="form-group"><label for="priority">Priority *</label>
            <select id="priority" name="priority">${meta.priorities.map((p) =>
              `<option ${p === 'Medium' ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
        </div>
        <div class="form-group"><label for="location">Location *</label>
          <input type="text" id="location" name="location" placeholder="e.g. Block A, Room 12"></div>
        <div class="form-group"><label for="evidence">Evidence (optional, saved in the database)</label>
          <input type="file" id="evidence" name="evidence" accept="image/*,.pdf">
          <span class="muted small">JPG, PNG, WEBP, GIF or PDF, up to 5 MB.</span></div>

        <button class="btn btn-primary" type="submit" id="submitBtn">Submit Complaint</button>
      </form>
    </div>`;

  const form = el.querySelector('#complaintForm');
  const alertBox = el.querySelector('#formAlert');
  const suggestBox = el.querySelector('#suggestBox');
  let suggestion = null;

  // ----- Smart classification: ask the server for a suggestion -----
  async function suggest(showErrors) {
    const title = form.elements.title.value.trim();
    const description = form.elements.description.value.trim();
    if (title.length + description.length < 5) {
      if (showErrors) toast('Write a title and description first.', 'error');
      return;
    }
    try {
      suggestion = await api('POST', '/classify', { title, description });
      suggestBox.innerHTML = `
        <strong>Suggestion:</strong>
        Category <b>${esc(suggestion.category)}</b> &middot;
        Department <b>${esc(suggestion.department)}</b> &middot;
        Priority ${priorityBadge(suggestion.priority)}
        <div style="margin-top:.6rem"><button type="button" class="btn btn-primary btn-sm" id="applyBtn">Apply suggestion</button></div>`;
      suggestBox.classList.remove('hidden');
      suggestBox.querySelector('#applyBtn').addEventListener('click', () => {
        if (suggestion.category_id) form.elements.category_id.value = suggestion.category_id;
        form.elements.priority.value = suggestion.priority;
        toast('Suggestion applied.', 'success');
      });
    } catch (err) {
      if (showErrors) toast(err.message, 'error');
    }
  }
  el.querySelector('#suggestBtn').addEventListener('click', () => suggest(true));
  form.elements.description.addEventListener('blur', () => { if (!suggestion) suggest(false); });

  // ----- Submit -----
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    alertBox.classList.add('hidden');

    // Client-side validation (the server checks everything again)
    const errors = [];
    if (form.elements.title.value.trim().length < 5) errors.push('Title must be at least 5 characters.');
    if (form.elements.description.value.trim().length < 10) errors.push('Description must be at least 10 characters.');
    if (!form.elements.category_id.value) errors.push('Choose a category.');
    if (!form.elements.location.value.trim()) errors.push('Location is required.');
    const file = form.elements.evidence.files[0];
    if (file && file.size > 5 * 1024 * 1024) errors.push('The file is larger than 5 MB.');
    if (file && !/^image\/|application\/pdf/.test(file.type)) errors.push('Only images or PDF files are allowed.');
    if (errors.length) {
      alertBox.textContent = errors.join(' ');
      alertBox.classList.remove('hidden');
      return;
    }

    const data = new FormData(form);
    if (!file) data.delete('evidence'); // no file chosen -> do not send an empty part

    const btn = el.querySelector('#submitBtn');
    btn.disabled = true; btn.textContent = 'Submitting...';
    try {
      const res = await api('POST', '/complaints', data);
      toast(`Complaint ${res.complaint_code} submitted.`, 'success');
      location.hash = '#/complaints/' + res.complaint_id;
    } catch (err) {
      alertBox.textContent = err.message;
      alertBox.classList.remove('hidden');
      btn.disabled = false; btn.textContent = 'Submit Complaint';
    }
  });
}

/* =====================================================================
   COMPLAINT DETAILS (+ role-specific actions)
   ===================================================================== */
async function renderComplaintDetails(el, id) {
  const { complaint: c, history, feedback } = await api('GET', '/complaints/' + id);
  const isStudent = user.role === 'student';
  const isAdmin = user.role === 'admin';
  const canUpdate = user.role === 'staff' || isAdmin;

  // ----- Evidence (image preview or PDF link) -----
  // The file itself lives in PostgreSQL; it is loaded after the page is drawn (see below).
  let evidenceHtml = '<span class="muted">No evidence attached</span>';
  if (c.has_evidence) {
    evidenceHtml = c.evidence_type === 'application/pdf'
      ? `<button class="btn btn-outline btn-sm" id="openPdf">📎 Open ${esc(c.evidence_name || 'attached PDF')}</button>`
      : '<div id="evidenceBox" class="muted">Loading image...</div>';
  }

  // ----- Status update form (staff + admin) -----
  const statuses = isAdmin
    ? ['Submitted', 'Under Review', 'Assigned', 'In Progress', 'Resolved', 'Closed']
    : ['Under Review', 'In Progress', 'Resolved'];
  const updateHtml = canUpdate ? `
    <div class="card">
      <h2>Update status</h2>
      <form id="statusForm" novalidate>
        <div class="form-row">
          <div class="form-group"><label>New status</label>
            <select name="status">${statuses.map((s) => `<option ${s === c.status ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
        </div>
        <div class="form-group"><label>Remarks <span class="muted small">(required when resolving)</span></label>
          <textarea name="remarks" style="min-height:80px"></textarea></div>
        <button class="btn btn-primary" type="submit">Update status</button>
      </form>
    </div>` : '';

  // ----- Assignment form (admin only) -----
  const assignHtml = isAdmin ? `
    <div class="card">
      <h2>Assign complaint</h2>
      <form id="assignForm" novalidate>
        <div class="form-row">
          <div class="form-group"><label>Department</label><select name="department_id" id="assignDept"></select></div>
          <div class="form-group"><label>Staff member (optional)</label><select name="staff_id" id="assignStaff"></select></div>
        </div>
        <button class="btn btn-primary" type="submit">Assign</button>
      </form>
    </div>` : '';

  // ----- Feedback (student sees a form after resolution, everyone sees the result) -----
  let feedbackHtml = '';
  if (feedback) {
    feedbackHtml = `<div class="card"><h2>Student feedback</h2>
      <p class="stars-static">${starsText(feedback.rating)}</p>
      <p>${feedback.comment ? esc(feedback.comment) : '<span class="muted">No comment</span>'}</p></div>`;
  } else if (isStudent && c.status === 'Resolved') {
    feedbackHtml = `
      <div class="card">
        <h2>How did we do?</h2>
        <p class="muted">Your complaint was resolved. Please rate the resolution.</p>
        <form id="feedbackForm" novalidate>
          <div class="stars" id="stars">${[1, 2, 3, 4, 5].map((n) =>
            `<button type="button" class="star" data-value="${n}" aria-label="${n} stars">★</button>`).join('')}</div>
          <div class="form-group" style="margin-top:.8rem"><label>Comment (optional)</label>
            <textarea name="comment" style="min-height:80px"></textarea></div>
          <button class="btn btn-primary" type="submit">Submit feedback</button>
        </form>
      </div>`;
  }

  el.innerHTML = `
    <div class="page-head">
      <div><a href="#/complaints" class="small">&larr; Back to complaints</a>
        <h1>${esc(c.title)}</h1></div>
      <div>${statusBadge(c.status)} ${priorityBadge(c.priority)}</div>
    </div>

    <div class="card">
      <div class="detail-grid">
        <div><div class="k">Complaint ID</div><div class="v">${esc(c.complaint_code)}</div></div>
        <div><div class="k">Category</div><div class="v">${esc(c.category_name)}</div></div>
        <div><div class="k">Department</div><div class="v">${esc(c.department_name || 'Not assigned')}</div></div>
        <div><div class="k">Assigned staff</div><div class="v">${esc(c.assigned_staff_name || '-')}</div></div>
        <div><div class="k">Location</div><div class="v">${esc(c.location)}</div></div>
        <div><div class="k">Submitted by</div><div class="v">${esc(c.student_name)} <span class="muted small">(${esc(c.registration_no)})</span></div></div>
        <div><div class="k">Submitted on</div><div class="v">${fmtDateTime(c.created_at)}</div></div>
        <div><div class="k">Last updated</div><div class="v">${fmtDateTime(c.updated_at)}</div></div>
      </div>
      <h3>Description</h3>
      <div class="description-box">${esc(c.description)}</div>
      <h3 style="margin-top:1rem">Evidence</h3>
      ${evidenceHtml}
    </div>

    ${updateHtml}
    ${assignHtml}
    ${feedbackHtml}

    <div class="card">
      <h2>Status history</h2>
      <ul class="timeline">
        ${history.map((h) => `
          <li><div>${statusBadge(h.status)} ${h.remarks ? '&mdash; ' + esc(h.remarks) : ''}</div>
              <div class="when">${fmtDateTime(h.updated_at)} &middot; ${esc(h.updated_by_name || 'System')}</div></li>`).join('')}
      </ul>
    </div>`;

  // ----- Wire up: evidence (loaded from the database through the API) -----
  const evidenceBox = el.querySelector('#evidenceBox');
  if (evidenceBox) {
    fetchFileUrl(`/complaints/${id}/evidence`).then((url) => {
      evidenceBox.innerHTML = `<a href="${url}" target="_blank" rel="noopener"><img class="evidence-img" src="${url}" alt="Evidence"></a>`;
    }).catch(() => { evidenceBox.textContent = 'Could not load the image.'; });
  }
  const pdfBtn = el.querySelector('#openPdf');
  if (pdfBtn) {
    pdfBtn.addEventListener('click', async () => {
      try { window.open(await fetchFileUrl(`/complaints/${id}/evidence`), '_blank'); }
      catch (err) { toast(err.message, 'error'); }
    });
  }

  // ----- Wire up: status update -----
  const statusForm = el.querySelector('#statusForm');
  if (statusForm) {
    statusForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await api('PUT', `/complaints/${id}/status`,
          { status: statusForm.elements.status.value, remarks: statusForm.elements.remarks.value });
        toast(res.message, 'success');
        renderComplaintDetails(el, id);
        refreshBell();
      } catch (err) { toast(err.message, 'error'); }
    });
  }

  // ----- Wire up: assignment (staff dropdown depends on the chosen department) -----
  const assignForm = el.querySelector('#assignForm');
  if (assignForm) {
    const meta = await getMeta();
    const staffData = await api('GET', '/admin/users?role=staff');
    const deptSelect = assignForm.querySelector('#assignDept');
    const staffSelect = assignForm.querySelector('#assignStaff');

    deptSelect.innerHTML = meta.departments.map((d) =>
      `<option value="${d.department_id}" ${d.department_id === c.department_id ? 'selected' : ''}>${esc(d.department_name)}</option>`).join('');

    function fillStaff() {
      const list = staffData.users.filter((s) => String(s.department_id) === deptSelect.value && s.is_active);
      staffSelect.innerHTML = '<option value="">Any / not specific</option>' + list.map((s) =>
        `<option value="${s.staff_id}" ${s.staff_id === c.assigned_staff_id ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
    }
    deptSelect.addEventListener('change', fillStaff);
    fillStaff();

    assignForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await api('PUT', `/complaints/${id}/assign`,
          { department_id: deptSelect.value, staff_id: staffSelect.value });
        toast(res.message, 'success');
        renderComplaintDetails(el, id);
      } catch (err) { toast(err.message, 'error'); }
    });
  }

  // ----- Wire up: star rating + feedback -----
  const feedbackForm = el.querySelector('#feedbackForm');
  if (feedbackForm) {
    let rating = 0;
    const stars = el.querySelectorAll('.star');
    stars.forEach((star) => star.addEventListener('click', () => {
      rating = Number(star.dataset.value);
      stars.forEach((s) => s.classList.toggle('on', Number(s.dataset.value) <= rating));
    }));
    feedbackForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!rating) return toast('Please choose a star rating.', 'error');
      try {
        const res = await api('POST', `/complaints/${id}/feedback`, { rating, comment: feedbackForm.elements.comment.value });
        toast(res.message, 'success');
        renderComplaintDetails(el, id);
      } catch (err) { toast(err.message, 'error'); }
    });
  }
}
