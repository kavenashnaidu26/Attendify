/* ============================================================
   Session + role guard.
   The signed-in user is stored under the same localStorage key the
   old build used ('attendify_user') so nothing else breaks, but the
   page itself is now guarded: a visitor without a session is sent to
   the sign-in page and a role mismatch is sent to that role's home.
   ============================================================ */
window.Auth = (function () {
  'use strict';

  var KEY = 'attendify_user';

  var HOME = {
    STUDENT: 'student/dashboard.html',
    LECTURER: 'lecturer/dashboard.html',
    ADMIN: 'admin/dashboard.html'
  };

  function read() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || !data.role || !data.studentId) return null;
      return data;
    } catch (e) {
      return null;
    }
  }

  function save(user) {
    localStorage.setItem(KEY, JSON.stringify(user));
  }

  function clear() {
    localStorage.removeItem(KEY);
  }

  function homeFor(role) {
    return HOME[String(role || '').toUpperCase()] || '../index.html';
  }

  /* Depth of the current page inside the static root: page scripts are
     loaded from student/, lecturer/ or admin/, so links back to the
     landing page need one "..". */
  function root() {
    var depth = document.body.dataset.root;
    return depth === undefined ? '' : depth;
  }

  function requireRole(role) {
    var wanted = String(role || '').toUpperCase();
    var user = read();

    if (!user) {
      var next = encodeURIComponent(location.pathname.split('/').slice(-2).join('/'));
      location.replace(root() + 'index.html?next=' + next);
      return null;
    }

    if (wanted && String(user.role).toUpperCase() !== wanted) {
      location.replace(root() + homeFor(user.role));
      return null;
    }

    return user;
  }

  function logout() {
    clear();
    location.replace(root() + 'index.html');
  }

  /* Fills the shell (topbar name, avatar initials, sidebar name) and
     wires every [data-logout] control. */
  function paint(user) {
    if (!user) return;
    ['topbar-user-name', 'sidebar-user-name'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.textContent = user.name || user.studentId;
    });
    var initials = document.getElementById('topbar-user-initials');
    if (initials) initials.textContent = window.UI ? UI.initials(user.name || user.studentId) : '–';
    var roleEl = document.getElementById('topbar-user-role');
    if (roleEl) roleEl.textContent = UI.label(user.role);
  }

  function wireLogout() {
    document.addEventListener('click', function (event) {
      var trigger = event.target.closest('[data-logout]');
      if (!trigger) return;
      event.preventDefault();
      logout();
    });
  }

  return {
    KEY: KEY, read: read, save: save, clear: clear,
    homeFor: homeFor, requireRole: requireRole, logout: logout,
    paint: paint, wireLogout: wireLogout
  };
})();
