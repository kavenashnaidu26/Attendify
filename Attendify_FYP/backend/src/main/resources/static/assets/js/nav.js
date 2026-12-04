/* ============================================================
   App shell: role guard, sidebar drawer, active link, identity.
   Page behaviour lives in pages.js (and in student/attendance.js
   and lecturer/session.js for the two interactive screens).
   ============================================================ */
(function () {
  'use strict';

  var body = document.body;
  var role = (body.dataset.role || '').toUpperCase();

  /* ---- 1. Guard the page before anything renders ---- */
  var user = role ? Auth.requireRole(role) : Auth.read();
  if (role && !user) return;             // a redirect is already in flight

  Auth.wireLogout();
  if (user) Auth.paint(user);

  /* ---- 2. Sidebar drawer (tablet + phone) ---- */
  var sidebar = document.querySelector('.sidebar');
  var overlay = document.querySelector('.sidebar-overlay');
  var menuBtn = document.querySelector('.menu-btn');

  function closeDrawer() {
    if (sidebar) sidebar.classList.remove('open');
    if (overlay) overlay.classList.remove('show');
    if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
  }

  function toggleDrawer() {
    if (!sidebar) return;
    var open = sidebar.classList.toggle('open');
    if (overlay) overlay.classList.toggle('show', open);
    if (menuBtn) menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  if (menuBtn) {
    menuBtn.addEventListener('click', toggleDrawer);
    menuBtn.setAttribute('aria-expanded', 'false');
    menuBtn.setAttribute('aria-controls', 'app-sidebar');
  }
  if (overlay) overlay.addEventListener('click', closeDrawer);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeDrawer();
  });
  if (sidebar) {
    sidebar.id = 'app-sidebar';
    sidebar.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', closeDrawer);
    });
  }

  /* ---- 3. Mark the current page in the sidebar and bottom nav ---- */
  var here = location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.sidebar nav a, .bottom-nav a').forEach(function (link) {
    var target = link.getAttribute('href') || '';
    var file = target.split('/').pop();
    var active = file === here;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
  });

  /* ---- 4. Let page controllers know who is signed in ---- */
  window.currentUser = user;
})();
