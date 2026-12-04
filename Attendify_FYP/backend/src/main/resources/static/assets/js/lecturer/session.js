/* ============================================================
   Lecturer live session.
   Uses only the existing endpoints:
     GET  /api/sessions/active/{lecturerId}
     POST /api/sessions/start | /{id}/pause | /{id}/resume | /{id}/end
     GET  /api/classrooms
     GET  /api/attendance  (filtered client-side by sessionId)
   ============================================================ */
(function () {
  'use strict';

  var user = window.currentUser;
  var STORE = 'attendify_session';
  var state = { session: null, rooms: [], timer: null, poll: null };

  function $(id) { return document.getElementById(id); }

  /* ---------- persisted pointer ----------
     The API only lists ACTIVE sessions, so a paused session would be
     unreachable after a reload. Remembering its id keeps Resume usable
     without changing the backend. */
  function remember(session) {
    if (!session) { localStorage.removeItem(STORE); return; }
    localStorage.setItem(STORE, JSON.stringify({
      id: session.id, lecturerId: user.studentId, status: session.status
    }));
  }

  function recall() {
    try { return JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { return null; }
  }

  /* ---------- rendering ---------- */

  function renderStart() {
    var start = $('start-card');
    var live = $('live-card');
    if (start) start.hidden = false;
    if (live) live.hidden = true;
    var select = $('session-room');
    if (select) {
      select.innerHTML = state.rooms.length
        ? state.rooms.map(function (r) {
            return '<option value="' + r.id + '">' + UI.esc(r.roomCode) +
              (r.floorLevel ? ' · ' + UI.esc(r.floorLevel) : '') +
              ' · ' + (r.allowedRadius || 50) + ' m</option>';
          }).join('')
        : '<option value="">No classrooms registered</option>';
    }
    var hint = $('start-hint');
    if (hint) {
      hint.hidden = state.rooms.length > 0;
      hint.textContent = state.rooms.length ? '' : 'An administrator must add a classroom with GPS coordinates first.';
    }

    /* The register only has meaning while a session is running. */
    var registerCard = $('register-card');
    if (registerCard) registerCard.hidden = true;
  }

  function renderLive(session) {
    state.session = session;
    var start = $('start-card');
    var live = $('live-card');
    if (start) start.hidden = true;
    if (live) live.hidden = false;

    var room = (session.classroom && session.classroom.roomCode) || '–';
    $('live-room').textContent = room;
    $('live-id').textContent = 'Session #' + session.id;
    $('live-radius').textContent = (session.allowedRadius || 0) + ' m';
    $('live-started').textContent = UI.fmtTime(session.startTime);
    $('live-coords').textContent = Number(session.latitude).toFixed(5) + ', ' + Number(session.longitude).toFixed(5);

    var paused = String(session.status).toUpperCase() === 'PAUSED';
    $('btn-pause').hidden = paused;
    $('btn-resume').hidden = !paused;
    $('btn-end').hidden = false;

    var registerCard = $('register-card');
    if (registerCard) registerCard.hidden = false;

    var banner = $('live-banner');
    if (banner) {
      banner.hidden = false;
      banner.className = 'note ' + (paused ? 'note-warn' : 'note-ok');
      banner.innerHTML = '<span class="ni" aria-hidden="true">' + (paused ? '⏸' : '🟢') + '</span><div>' +
        (paused
          ? '<strong>Session paused.</strong>Students cannot check in until you resume.'
          : '<strong>Session is live.</strong>Students inside the geofence can check in now with Face ID or fingerprint.') +
        '</div>';
    }

    tick();
    clearInterval(state.timer);
    state.timer = setInterval(tick, 1000);
    loadRegister();
    clearInterval(state.poll);
    state.poll = setInterval(loadRegister, 6000);
  }

  function tick() {
    if (!state.session) return;
    var el = $('live-elapsed');
    if (!el) return;
    var start = new Date(state.session.startTime);
    if (isNaN(start.getTime())) { el.textContent = '–'; return; }
    el.textContent = UI.fmtMinutes((Date.now() - start.getTime()) / 60000);
  }

  function loadRegister() {
    if (!state.session) return;
    var body = $('register-body');
    UI.api('GET', '/api/attendance')
      .then(function (records) {
        var mine = (records || []).filter(function (r) {
          return String(r.sessionId) === String(state.session.id);
        });
        $('register-count').textContent = mine.length;

        if (!body) return;
        if (!mine.length) {
          body.innerHTML = UI.emptyRow(4, '⏳', 'Waiting for check-ins',
            'Records appear here as students verify their location and identity.');
          return;
        }
        body.innerHTML = mine.map(function (r) {
          return '<tr>' +
            UI.cell('Student', '<strong>' + UI.esc(r.studentName || r.studentId) + '</strong><br><span class="muted-sm">' + UI.esc(r.studentId) + '</span>') +
            UI.cell('Time', UI.esc(UI.fmtTime(r.timestamp))) +
            UI.cell('Method', UI.esc(UI.label(r.biometricType))) +
            UI.cell('Status', UI.badge(r.status)) +
            '</tr>';
        }).join('');
      })
      .catch(function (err) {
        if (body) body.innerHTML = UI.emptyRow(4, '⚠️', 'Register unavailable', err.message);
      });
  }

  /* ---------- actions ---------- */

  function start() {
    var select = $('session-room');
    var classroomId = select && select.value;
    if (!classroomId) { UI.toast('Select a classroom first', 'error'); return; }

    var btn = $('btn-start');
    UI.setBusy(btn, true, 'Starting…');
    UI.api('POST', '/api/sessions/start', { lecturerId: user.studentId, classroomId: Number(classroomId) })
      .then(function (session) {
        remember(session);
        renderLive(session);
        UI.toast('Session started in ' + ((session.classroom && session.classroom.roomCode) || 'room'), 'success');
      })
      .catch(function (err) { UI.toast(err.message, 'error'); })
      .finally(function () { UI.setBusy(btn, false); });
  }

  function act(action) {
    if (!state.session) return;
    var id = state.session.id;
    var btn = action === 'pause' ? $('btn-pause') : action === 'resume' ? $('btn-resume') : $('btn-end');

    function run() {
      UI.setBusy(btn, true, 'Working…');
      return UI.api('POST', '/api/sessions/' + id + '/' + action)
        .then(function () {
          if (action === 'end') {
            clearInterval(state.timer);
            clearInterval(state.poll);
            state.session = null;
            remember(null);
            var live = $('live-card');
            if (live) live.hidden = true;
            var startCard = $('start-card');
            if (startCard) startCard.hidden = false;
            UI.toast('Session ended', 'success');
            renderStart();
          } else {
            state.session.status = action === 'pause' ? 'PAUSED' : 'ACTIVE';
            remember(state.session);
            renderLive(state.session);
            UI.toast(action === 'pause' ? 'Session paused' : 'Session resumed', 'success');
          }
        })
        .catch(function (err) { UI.toast(err.message, 'error'); })
        .finally(function () { UI.setBusy(btn, false); });
    }

    if (action === 'end') {
      Pages.confirmAction('End this session?', 'Students will no longer be able to check in. Attendance already recorded stays in the register.')
        .then(function (ok) { if (ok) run(); });
      return;
    }
    run();
  }

  /* ---------- boot ---------- */

  function init() {
    if (!user) return;

    $('btn-start').addEventListener('click', start);
    $('btn-pause').addEventListener('click', function () { act('pause'); });
    $('btn-resume').addEventListener('click', function () { act('resume'); });
    $('btn-end').addEventListener('click', function () { act('end'); });

    Promise.all([
      UI.api('GET', '/api/classrooms').catch(function () { return []; }),
      UI.api('GET', '/api/sessions/active/' + encodeURIComponent(user.studentId)).catch(function () { return null; })
    ]).then(function (res) {
      state.rooms = res[0] || [];
      var session = res[1];

      if (session) { remember(session); renderLive(session); return; }

      renderStart();

      var stored = recall();
      if (stored && String(stored.status).toUpperCase() === 'PAUSED' && stored.lecturerId === user.studentId) {
        var card = $('start-card');
        var note = $('resume-note');
        if (card && note) {
          note.hidden = false;
          note.className = 'note note-warn';
          note.innerHTML = '<span class="ni" aria-hidden="true">⏸</span><div><strong>Session #' + stored.id +
            ' is paused.</strong>Resume it to reopen check-in.</div>' +
            '<button class="btn btn-primary btn-sm" id="btn-restore">Resume</button>';
          $('btn-restore').addEventListener('click', function () {
            UI.api('POST', '/api/sessions/' + stored.id + '/resume')
              .then(function () {
                return UI.api('GET', '/api/sessions/active/' + encodeURIComponent(user.studentId));
              })
              .then(function (s) { if (s) renderLive(s); })
              .catch(function (err) { UI.toast(err.message, 'error'); });
          });
        }
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
