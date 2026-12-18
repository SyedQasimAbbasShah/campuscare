/* =====================================================================
   common.js - helpers shared by every page
   (API calls, login storage, escaping, badges, toasts, modal)
   ===================================================================== */

// ---------- Login storage (token + user kept in the browser) ----------
const Auth = {
  save(token, user) {
    localStorage.setItem('cc_token', token);
    localStorage.setItem('cc_user', JSON.stringify(user));
  },
  token() { return localStorage.getItem('cc_token'); },
  user() {
    try { return JSON.parse(localStorage.getItem('cc_user')); } catch (e) { return null; }
  },
  clear() {
    localStorage.removeItem('cc_token');
    localStorage.removeItem('cc_user');
  },
  logout() {
    Auth.clear();
    location.href = '/login.html';
  }
};

// ---------- Talking to the server ----------
// Usage: const data = await api('GET', '/complaints');
//        await api('POST', '/complaints', formDataOrObject);
// Throws an Error whose message comes from the server, so callers can show it.
async function api(method, url, body) {
  const options = { method, headers: {} };
  const token = Auth.token();
  if (token) options.headers.Authorization = 'Bearer ' + token;

  if (body instanceof FormData) {
    options.body = body; // the browser sets the multipart header itself
  } else if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch('/api' + url, options);
  } catch (e) {
    throw new Error('Cannot reach the server. Is it running?');
  }

  let data = {};
  try { data = await response.json(); } catch (e) { /* empty body */ }

  // Expired / invalid token on a normal request -> back to login
  if (response.status === 401 && token && !url.startsWith('/auth/login')) {
    Auth.logout();
  }
  if (!response.ok) throw new Error(data.message || 'Something went wrong.');
  return data;
}

// Downloads a protected file (e.g. complaint evidence stored in PostgreSQL) and returns a
// temporary browser URL for it. <img> tags cannot send the login token, so we use fetch().
async function fetchFileUrl(apiPath) {
  const response = await fetch('/api' + apiPath, { headers: { Authorization: 'Bearer ' + Auth.token() } });
  if (!response.ok) throw new Error('Could not load the file.');
  return URL.createObjectURL(await response.blob());
}

// ---------- Safe HTML ----------
// ALWAYS wrap user-provided text in esc() before putting it in innerHTML (stops XSS).
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));
}

// ---------- Formatting ----------
function fmtDate(value) {
  if (!value) return '-';
  return new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}
function fmtDateTime(value) {
  if (!value) return '-';
  return new Date(value).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function statusBadge(status) {
  return `<span class="badge status-${esc(status).replace(/ /g, '-')}">${esc(status)}</span>`;
}
function priorityBadge(priority) {
  return `<span class="badge priority-${esc(priority)}">${esc(priority)}</span>`;
}
function roleBadge(role) {
  return `<span class="badge role-${esc(role)}">${esc(role)}</span>`;
}
function starsText(rating) {
  return '★'.repeat(rating) + '☆'.repeat(5 - rating);
}
// Waits until the user stops typing before running fn (used for live search)
function debounce(fn, delay = 300) {
  let timer;
  return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), delay); };
}

// ---------- Toast message (small popup bottom-right) ----------
function toast(message, type = '') {
  let box = document.querySelector('.toast-box');
  if (!box) {
    box = document.createElement('div');
    box.className = 'toast-box';
    document.body.appendChild(box);
  }
  const item = document.createElement('div');
  item.className = 'toast ' + type;
  item.textContent = message;
  box.appendChild(item);
  setTimeout(() => item.remove(), 3500);
}

// ---------- Modal dialog ----------
// openModal('Title', '<form fields html>', async (formData) => { ...save... })
// If onSubmit throws, the error message is shown inside the dialog.
function openModal(title, bodyHtml, onSubmit, submitLabel = 'Save') {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal';
  dialog.innerHTML = `
    <form>
      <div class="modal-head"><h2>${esc(title)}</h2>
        <button type="button" class="btn btn-ghost btn-sm" data-close>✕</button></div>
      <div class="modal-body">
        <div class="alert alert-error hidden" data-error></div>
        ${bodyHtml}
      </div>
      <div class="modal-foot">
        <button type="button" class="btn btn-ghost" data-close>Cancel</button>
        <button type="submit" class="btn btn-primary">${esc(submitLabel)}</button>
      </div>
    </form>`;
  document.body.appendChild(dialog);

  const form = dialog.querySelector('form');
  const errorBox = dialog.querySelector('[data-error]');
  dialog.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => dialog.close()));
  dialog.addEventListener('close', () => dialog.remove());

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorBox.classList.add('hidden');
    const submitBtn = form.querySelector('[type="submit"]');
    submitBtn.disabled = true;
    try {
      await onSubmit(new FormData(form), form);
      dialog.close();
    } catch (err) {
      errorBox.textContent = err.message;
      errorBox.classList.remove('hidden');
    } finally {
      submitBtn.disabled = false;
    }
  });

  dialog.showModal();
  return dialog;
}

// Simple yes/no confirmation using the same modal
function confirmBox(message, onYes) {
  openModal('Please confirm', `<p>${esc(message)}</p>`, onYes, 'Yes, continue');
}
