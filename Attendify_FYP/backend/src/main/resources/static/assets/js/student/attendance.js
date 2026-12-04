/* ============================================================
   Student check-in.
   Two server calls, exactly the two the backend exposes:
     1. POST /api/attendance/verify-location   (geofence)
     2. POST /api/attendance/verify-biometric  (identity + record)
   A run id guards every await, so cancelling a scan can never
   record attendance afterwards.
   ============================================================ */
(function () {
  'use strict';

  var user = window.currentUser;
  var state = {
    runId: 0,
    step: 1,
    coords: null,
    simulated: false,
    location: null,      // response of verify-location
    method: 'FACE_ID',
    busy: false
  };

  var els = {};

  function $(id) { return document.getElementById(id); }

  function cache() {
    els.steps = Array.prototype.slice.call(document.querySelectorAll('.stepper li'));
    els.locationBtn = $('btn-locate');
    els.locateNote = $('locate-note');
    els.distance = $('loc-distance');
    els.room = $('loc-room');
    els.radius = $('loc-radius');
    els.identityCard = $('identity-card');
    els.scanner = $('scanner');
    els.scanStatus = $('scan-status');
    els.verifyBtn = $('btn-verify');
    els.cancelBtn = $('btn-cancel');
    els.resultCard = $('result-card');
    els.resultRoom = $('result-room');
    els.resultStatus = $('result-status');
    els.resultMethod = $('result-method');
    els.resultTime = $('result-time');
    els.simulateFail = $('simulate-fail');
    els.locationSource = $('location-source');
  }

  function setStep(n, stateName) {
    state.step = n;
    if (!els.steps) return;
    els.steps.forEach(function (li, index) {
      var number = index + 1;
      li.dataset.state = number < n ? 'done' : (number === n ? (stateName || 'active') : '');
      if (number < n) li.dataset.state = 'done';
    });
  }

  function failStep(n) {
    if (!els.steps) return;
    var li = els.steps[n - 1];
    if (li) li.dataset.state = 'error';
  }

  function note(html, kind) {
    if (!els.locateNote) return;
    if (!html) { els.locateNote.hidden = true; els.locateNote.innerHTML = ''; return; }
    els.locateNote.hidden = false;
    els.locateNote.className = 'note note-' + (kind || 'info');
    els.locateNote.innerHTML = '<span class="ni" aria-hidden="true">' +
      UI.icon(kind === 'error' ? 'error' : kind === 'ok' ? 'ok' : kind === 'warn' ? 'warn' : 'info') +
      '</span><div>' + html + '</div>';
  }

  /* ---------- location ---------- */

  function getPosition() {
    return new Promise(function (resolve) {
      if (!navigator.geolocation) { resolve(null); return; }
      navigator.geolocation.getCurrentPosition(
        function (pos) {
          resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, simulated: false });
        },
        function () { resolve(null); },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
      );
    });
  }

  /* Classroom coordinates are used only when the browser refuses GPS
     (file:// pages and desktop browsers often do). The UI says so. */
  function fallbackPosition() {
    return UI.api('GET', '/api/classrooms').then(function (rooms) {
      if (!rooms || !rooms.length) throw new Error('No classroom coordinates available for a simulated position.');
      var room = rooms[0];
      return {
        latitude: Number(room.latitude) + 0.000012,
        longitude: Number(room.longitude) + 0.000012,
        simulated: true,
        roomCode: room.roomCode
      };
    });
  }

  function locate(run) {
    var btn = els.locationBtn;
    UI.setBusy(btn, true, 'Locating…');
    note('<strong>Getting your position…</strong>Allow the location prompt if your browser shows one.', 'info');

    return getPosition()
      .then(function (pos) {
        if (pos) return pos;
        return fallbackPosition().then(function (fallback) {
          note('<strong>Location simulated from ' + UI.esc(fallback.roomCode) + '</strong>' +
            'Your browser did not provide a GPS fix, so the demo uses the classroom position. ' +
            'On a phone, allow location access for a real reading.', 'warn');
          return fallback;
        });
      })
      .then(function (pos) {
        if (run !== state.runId) return null;
        state.coords = pos;
        state.simulated = !!pos.simulated;
        if (els.locationSource) {
          els.locationSource.textContent = state.simulated ? 'Simulated position' : 'Browser GPS';
        }
        return UI.api('POST', '/api/attendance/verify-location', {
          studentId: user.studentId,
          latitude: pos.latitude,
          longitude: pos.longitude
        });
      })
      .then(function (res) {
        if (!res || run !== state.runId) return;
        state.location = res;

        if (els.room) els.room.textContent = res.roomCode || '–';
        if (els.distance) els.distance.textContent = UI.fmtDistance(res.distanceMeters);
        if (els.radius) els.radius.textContent = (res.allowedRadius || 0) + ' m';

        setStep(2);
        if (els.identityCard) {
          els.identityCard.hidden = false;
          els.identityCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        if (!state.simulated) {
          note('<strong>Inside the geofence.</strong>You are ' + UI.esc(UI.fmtDistance(res.distanceMeters)) +
            ' from ' + UI.esc(res.roomCode) + '. Continue with identity verification.', 'ok');
        } else {
          note('<strong>Location accepted (simulated).</strong>You are ' +
            UI.esc(UI.fmtDistance(res.distanceMeters)) + ' from ' + UI.esc(res.roomCode) + '.', 'warn');
        }
      })
      .catch(function (err) {
        if (run !== state.runId) return;
        failStep(1);
        note('<strong>Check-in not possible.</strong>' + UI.esc(err.message), 'error');
        if (els.identityCard) els.identityCard.hidden = true;
        els.scanStatus.textContent = '';
      })
      .finally(function () {
        UI.setBusy(btn, false);
      });
  }

  /* ---------- identity ---------- */

  function chooseMethod(button) {
    state.method = button.dataset.method;
    UI.$$('.method-card').forEach(function (card) {
      card.setAttribute('aria-pressed', card === button ? 'true' : 'false');
    });
    /* the scanner mirrors the chosen method through a CSS toggle, so the
       SVG icons stay crisp instead of swapping text glyphs */
    if (els.scanner) els.scanner.dataset.method = state.method;
    if (els.scanStatus) els.scanStatus.textContent = state.method === 'FACE_ID'
      ? 'Face ID selected. Press Verify to scan.'
      : 'Fingerprint selected. Press Verify to scan.';
  }

  function scan(run) {
    return new Promise(function (resolve) { setTimeout(resolve, 1400); })
      .then(function () {
        if (run !== state.runId) return null;
        return UI.api('POST', '/api/attendance/verify-biometric', {
          studentId: user.studentId,
          biometricType: state.method,
          fingerprintId: state.method === 'FINGERPRINT' ? scannedFingerprintId() : null,
          latitude: state.coords.latitude,
          longitude: state.coords.longitude
        });
      });
  }

  /* The demo has no real sensor, so the "scan" returns the template the
     server already holds for this student — unless the lecturer ticks
     "simulate a failed scan", which is how the rejection path is shown. */
  function scannedFingerprintId() {
    if (els.simulateFail && els.simulateFail.checked) return 'FP-WRONG-SCAN';
    return (state.location && state.location.fingerprintId) || '';
  }

  function verify() {
    if (state.busy) return;
    if (!state.coords) { UI.toast('Check your location first', 'error'); return; }

    state.busy = true;
    var run = ++state.runId;

    if (els.scanner) { els.scanner.dataset.busy = 'true'; els.scanner.dataset.state = ''; }
    if (els.scanStatus) els.scanStatus.textContent = 'Scanning… hold still.';
    if (els.verifyBtn) els.verifyBtn.disabled = true;
    if (els.cancelBtn) els.cancelBtn.hidden = false;

    scan(run)
      .then(function (res) {
        if (!res || run !== state.runId) return;
        if (els.scanner) { els.scanner.dataset.busy = 'false'; els.scanner.dataset.state = 'ok'; }
        if (els.scanStatus) els.scanStatus.textContent = res.message || 'Verified.';

        setStep(3, 'done');
        if (els.identityCard) els.identityCard.hidden = true;
        if (els.resultCard) els.resultCard.hidden = false;

        var record = res.record || {};
        if (els.resultRoom) els.resultRoom.textContent = res.roomCode || '–';
        if (els.resultStatus) els.resultStatus.innerHTML = UI.badge(record.status || 'PRESENT');
        if (els.resultMethod) els.resultMethod.textContent = UI.label(res.biometricType);
        if (els.resultTime) els.resultTime.textContent = UI.fmtDateTime(record.timestamp);
        if (els.resultCard) els.resultCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

        UI.toast(res.message || 'Attendance recorded', 'success');
      })
      .catch(function (err) {
        if (run !== state.runId) return;
        if (els.scanner) { els.scanner.dataset.busy = 'false'; els.scanner.dataset.state = 'error'; }
        if (els.scanStatus) els.scanStatus.textContent = err.message;
        UI.toast(err.message, 'error');
        /* A mismatch keeps the student on step 2 with a retry;
           a duplicate or closed session is terminal. */
        if (err.status !== 401) {
          failStep(2);
          if (/already recorded|not active|outside/i.test(err.message)) {
            if (els.identityCard) els.identityCard.hidden = true;
            note('<strong>Attendance not recorded.</strong>' + UI.esc(err.message), 'error');
          }
        }
      })
      .finally(function () {
        state.busy = false;
        if (els.verifyBtn) els.verifyBtn.disabled = false;
        if (els.cancelBtn) els.cancelBtn.hidden = true;
      });
  }

  function cancel() {
    state.runId++;                       // invalidates the pending scan
    state.busy = false;
    if (els.scanner) { els.scanner.dataset.busy = 'false'; els.scanner.dataset.state = ''; }
    if (els.scanStatus) els.scanStatus.textContent = 'Scan cancelled. Nothing was recorded.';
    if (els.cancelBtn) els.cancelBtn.hidden = true;
    if (els.verifyBtn) els.verifyBtn.disabled = false;
    UI.toast('Scan cancelled', 'info');
  }

  function reset() {
    state.runId++;
    state.coords = null;
    state.location = null;
    state.simulated = false;
    state.busy = false;

    if (els.resultCard) els.resultCard.hidden = true;
    if (els.identityCard) els.identityCard.hidden = true;
    if (els.scanner) { els.scanner.dataset.busy = 'false'; els.scanner.dataset.state = ''; }
    if (els.scanStatus) els.scanStatus.textContent = '';
    if (els.room) els.room.textContent = '–';
    if (els.distance) els.distance.textContent = '–';
    if (els.radius) els.radius.textContent = '–';
    if (els.cancelBtn) els.cancelBtn.hidden = true;
    setStep(1);
    note('', 'info');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function init() {
    if (!user) return;
    cache();
    setStep(1);

    if (els.locationBtn) els.locationBtn.addEventListener('click', function () { locate(++state.runId); });
    UI.$$('.method-card').forEach(function (card) {
      card.addEventListener('click', function () { chooseMethod(card); });
    });
    if (els.verifyBtn) els.verifyBtn.addEventListener('click', verify);
    if (els.cancelBtn) els.cancelBtn.addEventListener('click', cancel);

    var again = document.getElementById('btn-again');
    if (again) again.addEventListener('click', reset);

    var firstMethod = document.querySelector('.method-card');
    if (firstMethod) chooseMethod(firstMethod);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
