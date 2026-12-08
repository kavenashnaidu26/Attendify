
/* ============================================================
   Page controllers.
   One function per screen, chosen by <body data-page="...">.
   Every request goes to the same origin through UI.api, so the
   app works on localhost:8081, on another port or behind a proxy.
   ============================================================ */
window.Pages = (function () {
  'use strict';

  var user = window.currentUser;
  var MALAYSIA_TIMEZONE = 'Asia/Kuala_Lumpur';

  /* ---------------- shared helpers ---------------- */

  function classes() {
    return (typeof timetableData !== 'undefined' && Array.isArray(timetableData)) ? timetableData : [];
  }

  function todayName() {
    return new Date().toLocaleDateString('en-US', {
      weekday: 'long',
      timeZone: MALAYSIA_TIMEZONE
    });
  }

  function classesToday() {
    var day = todayName();
    return classes().filter(function (c) { return c.day === day; });
  }

  function timeRange(start, end) {
    function f(t) {
      var parts = String(t || '').split(':');
      var d = new Date();
      d.setHours(Number(parts[0] || 0), Number(parts[1] || 0), 0, 0);
      return d.toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: MALAYSIA_TIMEZONE
      });
    }
    return f(start) + ' – ' + f(end);
  }

  function fillSummary(records) {
    var present = 0, late = 0, absent = 0;
    records.forEach(function (r) {
      var s = String(r.status || '').toUpperCase();
      if (s === 'PRESENT') present++;
      else if (s === 'LATE') late++;
      else if (s === 'ABSENT') absent++;
    });
    var total = present + late + absent;
    var percent = total ? Math.round(((present + late) / total) * 100) : 0;

    setText('stat-present', present);
    setText('stat-late', late);
    setText('stat-absent', absent);
    setText('stat-percent', total ? percent + '%' : '–');
    setText('stat-records', total);
    return { present: present, late: late, absent: absent, total: total, percent: percent };
  }

  function setText(id, value) {
    var el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  function cellEmpty(tbody, colspan, icon, title, text) {
    tbody.innerHTML = UI.emptyRow(colspan, icon, title, text);
  }

  function errorRow(tbody, colspan, message) {
    tbody.innerHTML = '<tr class="empty-row"><td colspan="' + colspan + '">' +
      '<div class="empty"><div class="empty-icon">⚠️</div><strong>Could not load data</strong>' +
      UI.esc(message) + '</div></td></tr>';
  }

  /* ---------------- student dashboard ---------------- */

  function studentDashboard() {
    var tbody = document.getElementById('today-classes-body');
    var today = classesToday();

    setText('today-date', new Date().toLocaleDateString('en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: MALAYSIA_TIMEZONE
    }));
    setText('today-count', today.length);

    if (tbody) {
      if (!today.length) {
        cellEmpty(tbody, 4, '📅', 'No classes today', 'Enjoy the break — your timetable has nothing scheduled.');
      } else {
        tbody.innerHTML = today.map(function (c) {
          return '<tr>' +
            UI.cell('Class', '<strong>' + UI.esc(c.subject) + '</strong><br><span class="muted-sm">' + UI.esc(c.subjectCode) + '</span>') +
            UI.cell('Room', UI.esc(c.classroom)) +
            UI.cell('Time', UI.esc(timeRange(c.startTime, c.endTime))) +
            UI.cell('Lecturer', UI.esc(c.lecturer)) +
            '</tr>';
        }).join('');
      }
    }

    var recent = document.getElementById('recent-body');
    UI.api('GET', '/api/attendance?studentId=' + encodeURIComponent(user.studentId))
      .then(function (records) {
        fillSummary(records || []);
        setText('stat-streak', records && records.length ? UI.fmtDate(records[0].timestamp) : '–');

        if (!recent) return;
        if (!records || !records.length) {
          cellEmpty(recent, 4, '📊', 'No attendance yet', 'Check in from the Check-in page to see records here.');
          return;
        }
        recent.innerHTML = records.slice(0, 4).map(function (r) {
          return '<tr>' +
            UI.cell('Date', UI.esc(UI.fmtDate(r.timestamp))) +
            UI.cell('Room', UI.esc(r.roomCode)) +
            UI.cell('Method', UI.esc(UI.label(r.biometricType))) +
            UI.cell('Status', UI.badge(r.status)) +
            '</tr>';
        }).join('');
      })
      .catch(function (err) {
        fillSummary([]);
        if (recent) errorRow(recent, 4, err.message);
      });
  }

  /* ---------------- student history ---------------- */

  function studentHistory() {
    var tbody = document.getElementById('records-body');

    UI.api('GET', '/api/attendance?studentId=' + encodeURIComponent(user.studentId))
      .then(function (records) {
        records = records || [];
        var summary = fillSummary(records);
        setText('record-count', records.length);

        var bar = document.getElementById('attendance-meter');
        if (bar) bar.style.width = summary.percent + '%';

        if (!tbody) return;
        if (!records.length) {
          cellEmpty(tbody, 6, '📊', 'No attendance records yet',
            'Your attendance history appears here after your first check-in.');
          return;
        }
        tbody.innerHTML = records.map(function (r) {
          return '<tr>' +
            UI.cell('Date', UI.esc(UI.fmtDate(r.timestamp))) +
            UI.cell('Time', UI.esc(UI.fmtTime(r.timestamp))) +
            UI.cell('Room', UI.esc(r.roomCode)) +
            UI.cell('Method', UI.esc(UI.label(r.biometricType))) +
            UI.cell('Distance', UI.esc(UI.fmtDistance(r.distanceMeters))) +
            UI.cell('Status', UI.badge(r.status)) +
            '</tr>';
        }).join('');
      })
      .catch(function (err) {
        fillSummary([]);
        if (tbody) errorRow(tbody, 6, err.message);
      });
  }

  /* ---------------- student timetable ---------------- */

  function studentTimetable() {
    var body = document.getElementById('tt-body');
    var list = classes();
    setText('tt-count', list.length + (list.length === 1 ? ' class' : ' classes'));

    if (!body) return;
    if (!list.length) {
      body.innerHTML = '<tr><td colspan="6">' + UI.esc('No classes in the timetable yet.') + '</td></tr>';
      return;
    }

    var days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
    var slots = [
      ['08:00', '10:00'], ['10:00', '12:00'], ['12:00', '14:00'],
      ['14:00', '16:00'], ['16:00', '18:00']
    ];

    function minutesOf(hhmm) {
      var parts = String(hhmm || '00:00').split(':');
      return Number(parts[0]) * 60 + Number(parts[1] || 0);
    }

    /* A class belongs to the first two-hour band that contains its start,
       so an 11:00 class lands in the 10:00–12:00 row instead of vanishing. */
    function bandOf(hhmm) {
      var start = minutesOf(hhmm);
      for (var i = 0; i < slots.length; i++) {
        if (start >= minutesOf(slots[i][0]) && start < minutesOf(slots[i][1])) return i;
      }
      return start < minutesOf(slots[0][0]) ? 0 : slots.length - 1;
    }

    var grid = slots.map(function () { return days.map(function () { return []; }); });
    list.forEach(function (c) {
      var d = days.indexOf(c.day);
      if (d >= 0) grid[bandOf(c.startTime)][d].push(c);
    });

    var now = new Date();
    var malaysiaDate = new Date(now.toLocaleString('en-US', {
      timeZone: MALAYSIA_TIMEZONE
    }));

    var todayName = todayNameOf(now);
    var nowMinutes = malaysiaDate.getHours() * 60 + malaysiaDate.getMinutes();

    body.innerHTML = slots.map(function (slot, row) {
      var cells = days.map(function (day, col) {
        var found = grid[row][col];
        if (!found.length) return '<td class="tt-empty">·</td>';

        var live = day === todayName &&
          nowMinutes >= minutesOf(slot[0]) && nowMinutes < minutesOf(slot[1]);

        return '<td>' + found.map(function (c) {
          return '<div class="tt-slot' + (live ? ' tt-now' : '') + '">' +
            '<b>' + UI.esc(c.subjectCode) + '</b>' +
            '<span>' + UI.esc(c.subject) + '</span>' +
            '<span class="tt-room">' + UI.esc(c.classroom) + ' · ' +
            UI.esc(c.startTime) + '–' + UI.esc(c.endTime) + '</span>' +
            '</div>';
        }).join('') + '</td>';
      }).join('');

      return '<tr><th scope="row">' + UI.esc(timeRange(slot[0], slot[1])) + '</th>' + cells + '</tr>';
    }).join('');
  }

  function todayNameOf(date) {
    return date.toLocaleDateString('en-US', {
      weekday: 'long',
      timeZone: MALAYSIA_TIMEZONE
    });
  }

  /* ---------------- lecturer dashboard ---------------- */

  function lecturerDashboard() {
    var recordsBody = document.getElementById('recent-body');

    Promise.all([
      UI.api('GET', '/api/sessions/active/' + encodeURIComponent(user.studentId)).catch(function () { return null; }),
      UI.api('GET', '/api/users').catch(function () { return []; }),
      UI.api('GET', '/api/classrooms').catch(function () { return []; }),
      UI.api('GET', '/api/attendance').catch(function () { return []; })
    ]).then(function (res) {
      var session = res[0], users = res[1] || [], rooms = res[2] || [], records = res[3] || [];

      var students = users.filter(function (u) { return u.role === 'STUDENT'; });
      setText('stat-active', session ? UI.label(session.status) : 'None');
      setText('stat-rooms', rooms.length);
      setText('stat-students', students.length);
      setText('stat-records', records.length);

      var activeCard = document.getElementById('active-session-card');
      if (activeCard) {
        activeCard.hidden = false;
        setText('active-room', session ? ((session.classroom && session.classroom.roomCode) || '–') : 'No active session');
        setText('active-radius', session ? (session.allowedRadius || 0) + ' m' : '–');
        var badgeEl = document.getElementById('session-badge');
        if (badgeEl) badgeEl.innerHTML = session ? UI.badge(session.status) : '<span class="badge badge-info">Idle</span>';
        var cta = document.getElementById('active-session-link');
        if (cta) {
          cta.href = 'session.html';
          cta.textContent = session ? 'Open live session' : 'Start a session';
        }
      }

      var today = classesToday();
      var body = document.getElementById('today-classes-body');
      if (body) {
        if (!today.length) {
          cellEmpty(body, 3, '📅', 'No classes today', 'Your timetable has nothing scheduled for today.');
        } else {
          body.innerHTML = today.map(function (c) {
            return '<tr>' +
              UI.cell('Class', '<strong>' + UI.esc(c.subject) + '</strong><br><span class="muted-sm">' + UI.esc(c.subjectCode) + '</span>') +
              UI.cell('Room', UI.esc(c.classroom)) +
              UI.cell('Time', UI.esc(timeRange(c.startTime, c.endTime))) +
              '</tr>';
          }).join('');
        }
      }

      if (!recordsBody) return;
      if (!records.length) {
        cellEmpty(recordsBody, 4, '🎬', 'No attendance yet', 'Start a session and students can check in.');
        return;
      }
      recordsBody.innerHTML = records.slice(0, 5).map(function (r) {
        return '<tr>' +
          UI.cell('Student', UI.esc(r.studentName || r.studentId)) +
          UI.cell('Room', UI.esc(r.roomCode)) +
          UI.cell('Time', UI.esc(UI.fmtTime(r.timestamp))) +
          UI.cell('Status', UI.badge(r.status)) +
          '</tr>';
      }).join('');
    });
  }

  /* ---------------- teaching schedule ---------------- */

  function lecturerSchedule() {
    var body = document.getElementById('schedule-body');
    var list = classes();
    var days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

    setText('schedule-count', list.length);

    if (!body) return;
    if (!list.length) {
      cellEmpty(body, 4, '📅', 'No timetable loaded', 'Add your classes to timetable-data.js.');
      return;
    }
    body.innerHTML = list
      .slice()
      .sort(function (a, b) {
        return (days.indexOf(a.day) - days.indexOf(b.day)) || a.startTime.localeCompare(b.startTime);
      })
      .map(function (c) {
        return '<tr>' +
          UI.cell('Day', UI.esc(c.day)) +
          UI.cell('Class', '<strong>' + UI.esc(c.subject) + '</strong><br><span class="muted-sm">' + UI.esc(c.subjectCode) + '</span>') +
          UI.cell('Room', UI.esc(c.classroom)) +
          UI.cell('Time', UI.esc(timeRange(c.startTime, c.endTime))) +
          '</tr>';
      }).join('');
  }

  /* ---------------- reports ---------------- */

  function lecturerReports() {
    var body = document.getElementById('reports-body');

    UI.api('GET', '/api/attendance')
      .then(function (records) {
        records = records || [];
        var byRoom = {};
        var students = {};

        records.forEach(function (r) {
          var room = r.roomCode || 'Unknown';
          if (!byRoom[room]) byRoom[room] = { room: room, count: 0, sessions: {}, last: null, present: 0 };
          byRoom[room].count++;
          byRoom[room].sessions[r.sessionId] = true;
          if (!byRoom[room].last || new Date(r.timestamp) > new Date(byRoom[room].last)) byRoom[room].last = r.timestamp;
          if (String(r.status).toUpperCase() === 'PRESENT') byRoom[room].present++;
          if (r.studentId) students[r.studentId] = true;
        });

        var rooms = Object.keys(byRoom).map(function (k) { return byRoom[k]; })
          .sort(function (a, b) { return b.count - a.count; });

        setText('stat-records', records.length);
        setText('stat-students', Object.keys(students).length);
        setText('stat-rooms', rooms.length);
        setText('stat-last', records.length ? UI.fmtDate(records[0].timestamp) : '–');

        if (!body) return;
        if (!rooms.length) {
          cellEmpty(body, 4, '📈', 'No report data yet', 'Reports appear once sessions are running and students check in.');
          return;
        }
        body.innerHTML = rooms.map(function (row) {
          var sessionCount = Object.keys(row.sessions).length;
          var pct = row.count ? Math.round((row.present / row.count) * 100) : 0;
          return '<tr>' +
            UI.cell('Room', '<strong>' + UI.esc(row.room) + '</strong>') +
            UI.cell('Sessions', UI.esc(sessionCount)) +
            UI.cell('Records', UI.esc(row.count)) +
            UI.cell('Present', '<div class="meter"><span style="width:' + pct + '%"></span></div><span class="muted-sm">' + pct + '% · last ' + UI.esc(UI.fmtDate(row.last)) + '</span>') +
            '</tr>';
        }).join('');
      })
      .catch(function (err) {
        if (body) errorRow(body, 4, err.message);
      });
  }

  /* ---------------- admin dashboard ---------------- */

  function adminDashboard() {
    var health = document.getElementById('system-health-list');
    var activity = document.getElementById('recent-activity-list');

    Promise.all([
      UI.api('GET', '/api/users'),
      UI.api('GET', '/api/classrooms'),
      UI.api('GET', '/api/attendance')
    ]).then(function (res) {
      var users = res[0] || [], rooms = res[1] || [], records = res[2] || [];
      var students = users.filter(function (u) { return u.role === 'STUDENT'; });
      var lecturers = users.filter(function (u) { return u.role === 'LECTURER'; });
      var biometrics = users.filter(function (u) { return u.fingerprintRegistered; });

      setText('stat-total-users', users.length);
      setText('stat-students', students.length);
      setText('stat-lecturers', lecturers.length);
      setText('stat-rooms', rooms.length);

      if (health) {
        health.innerHTML = [
          row('Database', 'Connected', 'ok'),
          row('Accounts', users.length + ' total', 'ok'),
          row('Biometric templates', biometrics.length + ' of ' + users.length, biometrics.length ? 'ok' : 'warn'),
          row('Classrooms', rooms.length + ' registered', rooms.length ? 'ok' : 'warn'),
          row('Attendance records', records.length + ' stored', 'ok')
        ].join('');
      }

      if (activity) {
        if (!records.length) {
          activity.innerHTML = '<li><div class="empty"><div class="empty-icon">🕒</div>' +
            '<strong>No recent activity</strong>Check-ins will appear here.</div></li>';
        } else {
          activity.innerHTML = records.slice(0, 6).map(function (r) {
            return '<li class="list-row">' +
              '<span><strong>' + UI.esc(r.studentName || r.studentId) + '</strong><br>' +
              '<span class="muted-sm">' + UI.esc(r.roomCode) + ' · ' + UI.esc(UI.label(r.biometricType)) + '</span></span>' +
              '<span class="list-value">' + UI.esc(UI.fmtTime(r.timestamp)) + '</span></li>';
          }).join('');
        }
      }
    }).catch(function (err) {
      UI.toast(err.message, 'error');
    });

    function row(name, value, state) {
      return '<li class="list-row"><span>' + UI.esc(name) + '</span>' +
        '<span class="list-value"><span class="dot ' + (state === 'warn' ? 'dot-amber' : 'dot-green') + '"></span>' +
        UI.esc(value) + '</span></li>';
    }
  }

  /* ---------------- admin users ---------------- */

  function adminUsers() {
    var tbody = document.getElementById('users-body');
    var search = document.getElementById('user-search');
    var dialog = document.getElementById('user-dialog');
    var form = document.getElementById('user-form');
    var state = { all: [], filter: 'ALL', editing: null };

    function apply() {
      var q = (search && search.value || '').trim().toLowerCase();
      var rows = state.all.filter(function (u) {
        if (state.filter === 'PENDING') {
          if (u.status !== 'PENDING') return false;
        } else if (state.filter !== 'ALL' && u.role !== state.filter) {
          return false;
        }
        if (!q) return true;
        return (u.name || '').toLowerCase().includes(q) ||
          (u.studentId || '').toLowerCase().includes(q);
      });

      setText('user-count', rows.length + (rows.length === 1 ? ' account' : ' accounts'));

      if (!tbody) return;
      if (!rows.length) {
        cellEmpty(tbody, 6, '👥', 'No accounts match', 'Try a different search term or filter.');
        return;
      }
      tbody.innerHTML = rows.map(function (u) {
        return '<tr>' +
          UI.cell('ID', '<strong>' + UI.esc(u.studentId) + '</strong>') +
          UI.cell('Name', UI.esc(u.name)) +
          UI.cell('Role', UI.badge(u.role)) +
          UI.cell('Status', u.status === 'PENDING'
            ? '<span class="badge badge-late">Pending</span>'
            : '<span class="badge badge-present">Active</span>') +
          UI.cell('Biometric', u.fingerprintRegistered
            ? '<span class="badge badge-present">Registered</span>'
            : '<span class="badge badge-info">Not set</span>') +
          UI.cell('Actions',
            '<div style="display:flex; gap:6px; justify-content:flex-end;">' +
            (u.status === 'PENDING'
              ? '<button class="btn btn-primary btn-sm" data-approve="' + UI.esc(u.studentId) + '">Approve</button>'
              : '') +
            '<button class="btn btn-outline btn-sm" data-edit="' + UI.esc(u.studentId) + '">Edit</button>' +
            '<button class="btn btn-ghost-danger btn-sm" data-delete="' + UI.esc(u.studentId) + '">Delete</button>' +
            '</div>') +
          '</tr>';
      }).join('');
    }

    function load() {
      return UI.api('GET', '/api/users').then(function (users) {
        state.all = users || [];
        apply();
      }).catch(function (err) {
        if (tbody) errorRow(tbody, 6, err.message);
      });
    }

    function openEditor(user) {
      state.editing = user || null;
      setText('user-dialog-title', user ? 'Edit account' : 'Add account');
      document.getElementById('u-id').value = user ? user.studentId : '';
      document.getElementById('u-id').disabled = !!user;
      document.getElementById('u-name').value = user ? user.name : '';
      document.getElementById('u-role').value = user ? user.role : 'STUDENT';
      var pwd = document.getElementById('u-password');
      if (pwd) pwd.value = '';
      var fpRow = document.getElementById('u-fingerprint-row');
      if (fpRow) fpRow.hidden = !user || user.role !== 'STUDENT';
      var fp = document.getElementById('u-fingerprint');
      if (fp) fp.textContent = user ? (user.fingerprintRegistered ? 'Registered' : 'Not registered') : '–';
      UI.openDialog(dialog);
    }

    if (search) search.addEventListener('input', apply);

    UI.$$('[data-role-filter]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.filter = btn.dataset.roleFilter;
        UI.$$('[data-role-filter]').forEach(function (b) {
          b.className = 'btn btn-sm ' + (b === btn ? 'btn-primary' : 'btn-outline');
          b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
        });
        apply();
      });
    });

    var addBtn = document.getElementById('add-user-btn');
    if (addBtn) addBtn.addEventListener('click', function () { openEditor(null); });

    if (tbody) {
      tbody.addEventListener('click', function (event) {
        var approve = event.target.closest('[data-approve]');
        var edit = event.target.closest('[data-edit]');
        var del = event.target.closest('[data-delete]');
        if (approve) {
          var approveId = approve.dataset.approve;
          UI.setBusy(approve, true, 'Approving…');
          UI.api('POST', '/api/users/' + encodeURIComponent(approveId) + '/approve')
            .then(function (res) {
              UI.toast((res && res.message) || 'Account approved', 'success');
              load();
            })
            .catch(function (err) {
              UI.toast(err.message, 'error');
              UI.setBusy(approve, false);
            });
          return;
        }
        if (edit) {
          var found = state.all.filter(function (u) { return u.studentId === edit.dataset.edit; })[0];
          if (found) openEditor(found);
        }
        if (del) {
          var id = del.dataset.delete;
          confirmAction('Delete ' + id + '?', 'This removes the account permanently. Attendance records stay in the database.').then(function (ok) {
            if (!ok) return;
            UI.api('DELETE', '/api/users/' + encodeURIComponent(id))
              .then(function () { UI.toast('Account deleted', 'success'); load(); })
              .catch(function (err) { UI.toast(err.message, 'error'); });
          });
        }
      });
    }

    var saveBtn = document.getElementById('user-save');
    if (saveBtn && form) {
      saveBtn.addEventListener('click', function () {
        var id = document.getElementById('u-id').value.trim();
        var name = document.getElementById('u-name').value.trim();
        var role = document.getElementById('u-role').value;
        var password = document.getElementById('u-password').value.trim();

        if (!id || !name) {
          UI.toast('ID and name are required', 'error');
          return;
        }
        UI.setBusy(saveBtn, true, 'Saving…');

        var request = state.editing
          ? UI.api('PUT', '/api/users/' + encodeURIComponent(state.editing.studentId),
              { studentId: state.editing.studentId, name: name, role: role })
          : UI.api('POST', '/api/users', { studentId: id, name: name, role: role, password: password || '1234' });

        request.then(function () {
          UI.closeDialog(dialog);
          UI.toast(state.editing ? 'Account updated' : 'Account created', 'success');
          load();
        }).catch(function (err) {
          UI.toast(err.message, 'error');
        }).finally(function () {
          UI.setBusy(saveBtn, false);
        });
      });
    }

    var fpBtn = document.getElementById('u-register-fingerprint');
    if (fpBtn) {
      fpBtn.addEventListener('click', function () {
        if (!state.editing) return;
        UI.setBusy(fpBtn, true, 'Scanning…');
        UI.api('POST', '/api/users/' + encodeURIComponent(state.editing.studentId) + '/fingerprint', {})
          .then(function (res) {
            UI.toast((res && res.message) || 'Fingerprint registered', 'success');
            return load().then(function () {
              var found = state.all.filter(function (u) { return u.studentId === state.editing.studentId; })[0];
              if (found) { state.editing = found; document.getElementById('u-fingerprint').textContent = 'Registered'; }
            });
          })
          .catch(function (err) { UI.toast(err.message, 'error'); })
          .finally(function () { UI.setBusy(fpBtn, false); });
      });
    }

    load();
  }

  /* ---------------- geofences ---------------- */

  function adminGeofence() {
    var tbody = document.getElementById('rooms-body');
    var dialog = document.getElementById('room-dialog');
    var map = document.getElementById('map');
    var state = { rooms: [], editing: null };

    function drawMap() {
      if (!map) return;
      map.innerHTML = '';
      if (!state.rooms.length) {
        map.innerHTML = '<div class="map-legend">Add a classroom to see it on the map.</div>';
        return;
      }
      var lats = state.rooms.map(function (r) { return Number(r.latitude); });
      var lons = state.rooms.map(function (r) { return Number(r.longitude); });
      var minLat = Math.min.apply(null, lats), maxLat = Math.max.apply(null, lats);
      var minLon = Math.min.apply(null, lons), maxLon = Math.max.apply(null, lons);
      var spanLat = Math.max(maxLat - minLat, 0.0004);
      var spanLon = Math.max(maxLon - minLon, 0.0004);

      state.rooms.forEach(function (r) {
        var x = ((Number(r.longitude) - minLon) / spanLon) * 70 + 15;
        var y = ((maxLat - Number(r.latitude)) / spanLat) * 62 + 18;
        var size = Math.max(28, Math.min(90, (Number(r.allowedRadius) || 50) * 1.2));

        var zone = document.createElement('div');
        zone.className = 'zone';
        zone.style.left = x + '%';
        zone.style.top = y + '%';
        zone.style.width = size + 'px';
        zone.style.height = size + 'px';
        map.appendChild(zone);

        var pin = document.createElement('div');
        pin.className = 'pin';
        pin.style.left = x + '%';
        pin.style.top = y + '%';
        pin.innerHTML = '<span aria-hidden="true">📍</span>';
        pin.title = r.roomCode + ' · ' + (r.allowedRadius || 50) + ' m radius';
        map.appendChild(pin);
      });

      var legend = document.createElement('div');
      legend.className = 'map-legend';
      legend.textContent = state.rooms.length + ' classrooms · dashed circle = allowed radius';
      map.appendChild(legend);
    }

    function apply() {
      setText('room-count', state.rooms.length + (state.rooms.length === 1 ? ' classroom' : ' classrooms'));
      drawMap();
      if (!tbody) return;
      if (!state.rooms.length) {
        cellEmpty(tbody, 5, '📍', 'No classrooms yet', 'Add a room with its GPS position to enable geofence checks.');
        return;
      }
      tbody.innerHTML = state.rooms.map(function (r) {
        return '<tr>' +
          UI.cell('Room', '<strong class="nowrap">' + UI.esc(r.roomCode) + '</strong>') +
          UI.cell('Floor', UI.esc(r.floorLevel || '–')) +
          UI.cell('Radius', UI.esc((r.allowedRadius || 0) + ' m')) +
          UI.cell('Coordinates', '<span class="muted-sm">' + UI.esc(Number(r.latitude).toFixed(5)) + ', ' + UI.esc(Number(r.longitude).toFixed(5)) + '</span>') +
          UI.cell('Actions',
            '<div style="display:flex; gap:6px; justify-content:flex-end;">' +
            '<button class="btn btn-outline btn-sm" data-edit-room="' + r.id + '">Edit</button>' +
            '<button class="btn btn-ghost-danger btn-sm" data-delete-room="' + r.id + '">Delete</button>' +
            '</div>') +
          '</tr>';
      }).join('');
    }

    function load() {
      UI.api('GET', '/api/classrooms').then(function (rooms) {
        state.rooms = rooms || [];
        apply();
      }).catch(function (err) {
        if (tbody) errorRow(tbody, 6, err.message);
      });
    }

    function openEditor(room) {
      state.editing = room || null;
      setText('room-dialog-title', room ? 'Edit classroom' : 'Add classroom');
      document.getElementById('r-code').value = room ? room.roomCode : '';
      document.getElementById('r-floor').value = room ? (room.floorLevel || '') : '';
      document.getElementById('r-lat').value = room ? room.latitude : '';
      document.getElementById('r-lon').value = room ? room.longitude : '';
      document.getElementById('r-radius').value = room ? (room.allowedRadius || 50) : 50;
      UI.openDialog(dialog);
    }

    var addBtn = document.getElementById('add-room-btn');
    if (addBtn) addBtn.addEventListener('click', function () { openEditor(null); });

    if (tbody) {
      tbody.addEventListener('click', function (event) {
        var edit = event.target.closest('[data-edit-room]');
        var del = event.target.closest('[data-delete-room]');
        if (edit) {
          var found = state.rooms.filter(function (r) { return String(r.id) === edit.dataset.editRoom; })[0];
          if (found) openEditor(found);
        }
        if (del) {
          var id = del.dataset.deleteRoom;
          confirmAction('Delete this classroom?', 'Sessions started here will keep their coordinates, but new check-ins cannot target the room.').then(function (ok) {
            if (!ok) return;
            UI.api('DELETE', '/api/classrooms/' + id)
              .then(function () { UI.toast('Classroom deleted', 'success'); load(); })
              .catch(function (err) { UI.toast(err.message, 'error'); });
          });
        }
      });
    }

    var saveBtn = document.getElementById('room-save');
    if (saveBtn) {
      saveBtn.addEventListener('click', function () {
        var payload = {
          roomCode: document.getElementById('r-code').value.trim(),
          floorLevel: document.getElementById('r-floor').value.trim(),
          latitude: Number(document.getElementById('r-lat').value),
          longitude: Number(document.getElementById('r-lon').value),
          allowedRadius: Number(document.getElementById('r-radius').value) || 50
        };
        if (!payload.roomCode || isNaN(payload.latitude) || isNaN(payload.longitude)) {
          UI.toast('Room code and both coordinates are required', 'error');
          return;
        }
        UI.setBusy(saveBtn, true, 'Saving…');
        var request = state.editing
          ? UI.api('PUT', '/api/classrooms/' + state.editing.id, payload)
          : UI.api('POST', '/api/classrooms', payload);

        request.then(function () {
          UI.closeDialog(dialog);
          UI.toast(state.editing ? 'Classroom updated' : 'Classroom added', 'success');
          load();
        }).catch(function (err) {
          UI.toast(err.message, 'error');
        }).finally(function () {
          UI.setBusy(saveBtn, false);
        });
      });
    }

    load();
  }

  /* ---------------- confirm helper ---------------- */

  function confirmAction(title, text) {
    var dialog = document.getElementById('confirm-dialog');
    if (!dialog) return Promise.resolve(window.confirm(title));
    setText('confirm-title', title);
    setText('confirm-text', text);
    UI.openDialog(dialog);
    return new Promise(function (resolve) {
      function done(value) {
        dialog.removeEventListener('click', onClick);
        UI.closeDialog(dialog);
        resolve(value);
      }
      function onClick(event) {
        if (event.target.closest('[data-confirm="yes"]')) done(true);
        else if (event.target.closest('[data-confirm="no"]') || event.target === dialog) done(false);
      }
      dialog.addEventListener('click', onClick);
    });
  }

  /* ---------------- dispatch ---------------- */

  var ROUTES = {
    'student-dashboard': studentDashboard,
    'student-timetable': studentTimetable,
    'student-history': studentHistory,
    'lecturer-dashboard': lecturerDashboard,
    'lecturer-schedule': lecturerSchedule,
    'lecturer-reports': lecturerReports,
    'admin-dashboard': adminDashboard,
    'admin-users': adminUsers,
    'admin-geofence': adminGeofence
  };

  /* Close buttons on the dialogs: [data-close] or the Cancel pair. */
  function wireDialogs() {
    document.querySelectorAll('[data-close], #user-cancel, #user-close, #room-cancel, #room-close')
      .forEach(function (btn) {
        btn.addEventListener('click', function () {
          var dlg = btn.closest('dialog');
          if (dlg) UI.closeDialog(dlg);
        });
      });
  }

  function init() {
    var page = document.body.dataset.page;
    var fn = ROUTES[page];
    if (!fn) return;
    if (!window.currentUser) return;   // guard already redirected
    try {
      wireDialogs();
      fn();
    } catch (err) {
      UI.toast('Page failed to start: ' + err.message, 'error');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  return { init: init, confirmAction: confirmAction };
})();
