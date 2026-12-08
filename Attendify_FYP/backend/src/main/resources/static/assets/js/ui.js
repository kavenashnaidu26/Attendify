
/* ============================================================
   Shared helpers: DOM, escaping, formatting, badges, tables,
   toasts and the fetch wrapper for the Spring Boot API.
   Exposed as window.UI — every page script uses it.
   ============================================================ */

window.UI = (function () {
  'use strict';

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.from((root || document).querySelectorAll(sel)); }

  function esc(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function initials(name) {
    var parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '–';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  // Malaysia timezone
  var MALAYSIA_TIMEZONE = 'Asia/Kuala_Lumpur';

  // Interpret timezone-less Java LocalDateTime values as Malaysia time.
  function asDate(value) {
    if (!value) return null;

    var dateValue = value;

    if (typeof value === 'string') {
      dateValue = value.trim();

      // Add Malaysia UTC+8 offset when the timestamp has no timezone.
      var hasTimezone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(dateValue);

      if (!hasTimezone) {
        dateValue += '+08:00';
      }
    }

    var d = new Date(dateValue);

    return isNaN(d.getTime()) ? null : d;
  }

  function fmtDate(value) {
    var d = asDate(value);

    return d ? d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: MALAYSIA_TIMEZONE
    }) : '–';
  }

  function fmtTime(value) {
    var d = asDate(value);

    return d ? d.toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: MALAYSIA_TIMEZONE
    }) : '–';
  }

  function fmtDateTime(value) {
    var d = asDate(value);

    if (!d) return '–';

    return fmtDate(d) + ' · ' + fmtTime(d);
  }

  function fmtDistance(metres) {
    if (metres === null || metres === undefined || metres === '') return '–';
    var n = Number(metres);
    if (isNaN(n)) return '–';
    return (Math.round(n * 10) / 10) + ' m';
  }

  function fmtMinutes(total) {
    var n = Math.max(0, Math.round(Number(total) || 0));
    var h = Math.floor(n / 60);
    var m = n % 60;
    return h > 0 ? h + 'h ' + m + 'm' : m + 'm';
  }

  var BADGES = {
    PRESENT: 'badge-present',
    LATE: 'badge-late',
    ABSENT: 'badge-absent',
    ACTIVE: 'badge-present',
    PAUSED: 'badge-late',
    ENDED: 'badge-info',
    STUDENT: 'badge-info',
    LECTURER: 'badge-present',
    ADMIN: 'badge-late',
    FACE_ID: 'badge-info',
    FINGERPRINT: 'badge-info'
  };

  function badgeClass(value) {
    return BADGES[String(value || '').toUpperCase()] || 'badge-info';
  }

  /* ---------- inline icons ---------- */

  var ICON_PATHS = {
    ok: '<circle cx="12" cy="12" r="9"/><path d="M8 12.4l2.6 2.6L16 9.5"/>',
    warn: '<path d="M12 4.2 3.4 19.4h17.2L12 4.2z"/><path d="M12 10v4.4M12 17.2v.2"/>',
    error: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.6v.2"/>'
  };

  function icon(name, size) {
    var d = ICON_PATHS[name] || ICON_PATHS.info;
    var s = size || 18;

    return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" ' +
      'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ' +
      'aria-hidden="true">' + d + '</svg>';
  }

  function badge(value, label) {
    var text = label || value || '–';
    return '<span class="badge ' + badgeClass(value) + '">' + esc(text) + '</span>';
  }

  var LABELS = {
    FACE_ID: 'Face ID',
    FINGERPRINT: 'Fingerprint',
    PRESENT: 'Present',
    LATE: 'Late',
    ABSENT: 'Absent'
  };

  function label(value) {
    var key = String(value || '').toUpperCase();

    if (LABELS[key]) return LABELS[key];

    var text = String(value || '').replace(/_/g, ' ').toLowerCase();

    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function cell(labelText, html) {
    return '<td data-label="' + esc(labelText) + '"><span class="cell-v">' + html + '</span></td>';
  }

  function emptyRow(colspan, icon, title, text) {
    return '<tr class="empty-row"><td colspan="' + colspan + '">' +
      '<div class="empty"><div class="empty-icon">' + icon + '</div>' +
      '<strong>' + esc(title) + '</strong>' + esc(text || '') + '</div></td></tr>';
  }

  var toastEl = null;
  var toastTimer = null;

  function toast(message, type) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    }

    toastEl.textContent = message;
    toastEl.className = 'toast toast-' + (type || 'info') + ' show';

    clearTimeout(toastTimer);

    toastTimer = setTimeout(function () {
      toastEl.className = 'toast';
    }, 3200);
  }

  function setBusy(button, busy, busyText) {
    if (!button) return;

    if (busy) {
      button.dataset.label = button.dataset.label || button.innerHTML;
      button.innerHTML = busyText || 'Working…';
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
    } else {
      if (button.dataset.label) button.innerHTML = button.dataset.label;
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
  }

  function openDialog(dialog) {
    if (!dialog) return;

    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }

  function closeDialog(dialog) {
    if (!dialog) return;

    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  /* ---------- API wrapper ---------- */

  function api(method, path, body) {
    var options = {
      method: method,
      headers: { 'Accept': 'application/json' }
    };

    if (body !== undefined) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }

    return fetch(path, options).then(function (res) {
      return res.text().then(function (text) {
        var data = null;

        if (text) {
          try {
            data = JSON.parse(text);
          } catch (e) {
            data = text;
          }
        }

        if (res.ok) return data;

        var msg = (data && data.message) ||
          (typeof data === 'string' && data) ||
          ('Request failed (' + res.status + ')');

        var err = new Error(msg);
        err.status = res.status;
        err.data = data;

        throw err;
      });
    });
  }

  return {
    $: $, $$: $$, esc: esc, initials: initials,
    fmtDate: fmtDate, fmtTime: fmtTime, fmtDateTime: fmtDateTime,
    fmtDistance: fmtDistance, fmtMinutes: fmtMinutes,
    badge: badge, badgeClass: badgeClass, label: label,
    cell: cell, emptyRow: emptyRow,
    toast: toast, setBusy: setBusy,
    openDialog: openDialog, closeDialog: closeDialog,
    api: api, icon: icon
  };

})();
