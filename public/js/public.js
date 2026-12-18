/* public.js - shared header + footer for the public pages (home, about, contact, login, register).
   Each page only needs <div id="siteHeader"></div> and <div id="siteFooter"></div>. */
(function () {
  const page = location.pathname.split('/').pop() || 'index.html';
  const link = (href, text) =>
    `<a href="${href}" class="${page === href ? 'active' : ''}">${text}</a>`;

  const loggedIn = Auth.token() && Auth.user();
  const authLinks = loggedIn
    ? '<a class="btn btn-primary btn-sm" href="/app.html#/dashboard">Go to Dashboard</a>'
    : '<a class="btn btn-ghost btn-sm" href="/login.html">Login</a><a class="btn btn-primary btn-sm" href="/register.html">Register</a>';

  document.getElementById('siteHeader').innerHTML = `
    <header class="site-header"><div class="inner">
      <a class="brand" href="/index.html"><span class="logo-mark"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 3v6c0 4.5-3.2 8.2-8 9-4.8-.8-8-4.5-8-9V6l8-3z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg></span> Campus<span>Care</span></a>
      <nav class="site-nav">
        ${link('index.html', 'Home')}${link('about.html', 'About')}${link('contact.html', 'Contact')}
        ${authLinks}
      </nav>
    </div></header>`;

  document.getElementById('siteFooter').innerHTML = `
    <footer class="site-footer"><div class="container">
      <p>&copy; ${new Date().getFullYear()} CampusCare - Smart University Complaint &amp; Service Management System</p>
      <p><a href="/about.html">About</a> &middot; <a href="/contact.html">Contact</a> &middot; <a href="/login.html">Login</a></p>
    </div></footer>`;
})();
