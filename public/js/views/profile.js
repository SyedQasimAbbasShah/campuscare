/* views/profile.js - view/edit own profile and change password */

async function renderProfile(el) {
  const { user: me } = await api('GET', '/auth/me');
  const isStudent = me.role === 'student';
  const isStaff = me.role === 'staff';

  el.innerHTML = `
    <div class="page-head"><h1>My Profile</h1></div>
    <div class="grid-2">
      <div class="card">
        <h2>Personal details</h2>
        <div id="profileMsg" class="alert hidden"></div>
        <form id="profileForm" novalidate>
          <div class="form-group"><label>Email (cannot be changed)</label>
            <input type="email" value="${esc(me.email)}" disabled></div>
          <div class="form-group"><label>Role</label><div>${roleBadge(me.role)}</div></div>
          <div class="form-group"><label for="pName">Full name *</label>
            <input type="text" id="pName" value="${esc(me.name)}"></div>
          <div class="form-group"><label for="pPhone">Phone</label>
            <input type="tel" id="pPhone" value="${esc(me.phone || '')}"></div>
          ${isStudent ? `
            <div class="form-group"><label>Registration no.</label>
              <input type="text" value="${esc(me.registration_no)}" disabled></div>
            <div class="form-row">
              <div class="form-group"><label for="pDept">Department *</label>
                <input type="text" id="pDept" value="${esc(me.academic_department)}"></div>
              <div class="form-group"><label for="pSem">Semester *</label>
                <select id="pSem">${[1,2,3,4,5,6,7,8].map((n) =>
                  `<option ${n === me.semester ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
            </div>` : ''}
          ${isStaff ? `
            <div class="form-group"><label>Department</label>
              <input type="text" value="${esc(me.department_name)}" disabled></div>
            <div class="form-group"><label for="pDesig">Designation</label>
              <input type="text" id="pDesig" value="${esc(me.designation || '')}"></div>` : ''}
          <button class="btn btn-primary" type="submit">Save changes</button>
        </form>
      </div>

      <div class="card">
        <h2>Change password</h2>
        <div id="pwMsg" class="alert hidden"></div>
        <form id="pwForm" novalidate>
          <div class="form-group"><label for="curPw">Current password</label><input type="password" id="curPw"></div>
          <div class="form-group"><label for="newPw">New password (min 6)</label><input type="password" id="newPw"></div>
          <div class="form-group"><label for="newPw2">Confirm new password</label><input type="password" id="newPw2"></div>
          <button class="btn btn-primary" type="submit">Change password</button>
        </form>
      </div>
    </div>`;

  // Shows a success/error message inside a box
  function say(boxId, text, ok) {
    const box = el.querySelector(boxId);
    box.textContent = text;
    box.className = 'alert ' + (ok ? 'alert-success' : 'alert-error');
  }

  el.querySelector('#profileForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = { name: el.querySelector('#pName').value, phone: el.querySelector('#pPhone').value };
    if (isStudent) {
      body.academic_department = el.querySelector('#pDept').value;
      body.semester = el.querySelector('#pSem').value;
    }
    if (isStaff) body.designation = el.querySelector('#pDesig').value;
    try {
      const res = await api('PUT', '/auth/profile', body);
      Auth.save(Auth.token(), res.user);
      document.getElementById('userName').textContent = res.user.name;
      say('#profileMsg', res.message, true);
    } catch (err) { say('#profileMsg', err.message, false); }
  });

  el.querySelector('#pwForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const newPw = el.querySelector('#newPw').value;
    if (newPw !== el.querySelector('#newPw2').value) return say('#pwMsg', 'New passwords do not match.', false);
    try {
      const res = await api('PUT', '/auth/password',
        { current_password: el.querySelector('#curPw').value, new_password: newPw });
      say('#pwMsg', res.message, true);
      e.target.reset();
    } catch (err) { say('#pwMsg', err.message, false); }
  });
}
