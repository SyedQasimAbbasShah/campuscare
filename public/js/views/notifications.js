/* views/notifications.js - list of in-system notifications */

async function renderNotifications(el) {
  const data = await api('GET', '/notifications');

  el.innerHTML = `
    <div class="page-head"><h1>Notifications</h1>
      <button class="btn btn-outline btn-sm" id="readAll" ${data.unread === 0 ? 'disabled' : ''}>Mark all as read</button></div>
    <div class="card" style="padding:0">
      ${data.notifications.length === 0 ? '<p class="empty">No notifications yet.</p>' :
        data.notifications.map((n) => `
          <div class="notif-item ${n.is_read ? '' : 'unread'}" data-id="${n.notification_id}" data-complaint="${n.complaint_id || ''}">
            <span>${esc(n.message)}</span>
            <span class="muted small" style="white-space:nowrap">${fmtDateTime(n.created_at)}</span>
          </div>`).join('')}
    </div>`;

  // Clicking a notification marks it as read and opens the complaint
  el.querySelectorAll('.notif-item').forEach((item) => {
    item.addEventListener('click', async () => {
      await api('PUT', `/notifications/${item.dataset.id}/read`);
      if (item.dataset.complaint) location.hash = '#/complaints/' + item.dataset.complaint;
      else renderNotifications(el);
    });
  });

  el.querySelector('#readAll').addEventListener('click', async () => {
    await api('PUT', '/notifications/read-all');
    renderNotifications(el);
    refreshBell();
  });
}
