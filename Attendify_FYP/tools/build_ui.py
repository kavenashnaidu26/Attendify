#!/usr/bin/env python3
"""Generate the static pages of the Smart Attendance UI.

One shell (sidebar, topbar, guards, scripts) + one body per screen, so
every page stays structurally identical. Run from the repo root:

    python tools/build_ui.py
"""
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STATIC = os.path.join(ROOT, "backend", "src", "main", "resources", "static")

# --------------------------------------------------------------------------
# shell
# --------------------------------------------------------------------------
SHELL = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="theme-color" content="#0f172a" />
  <meta name="description" content="{description}" />
  <title>{title}</title>
  <link rel="icon" type="image/svg+xml" href="{root}assets/img/favicon.svg" />
  <link rel="stylesheet" href="{root}assets/css/base.css" />
  <link rel="stylesheet" href="{root}assets/css/components.css" />
  <link rel="stylesheet" href="{root}assets/css/layout.css" />
  <link rel="stylesheet" href="{root}assets/css/pages.css" />
</head>
<body data-role="{role}" data-page="{page}" data-root="{root}">
<div class="app">
  <aside class="sidebar">
    <div class="sidebar-brand"><span class="logo" aria-hidden="true">{brand_icon}</span> Smart Attendance</div>
    <nav>
{nav}
    </nav>
    <div class="sidebar-footer">
      <span id="sidebar-user-name">Guest</span><br />
      <a href="#" data-logout>{logout_icon}<span>Sign out</span></a>
    </div>
  </aside>

  <div class="sidebar-overlay"></div>

  <div class="main">
    <header class="topbar">
      <div style="display:flex; align-items:center; gap:12px;">
        <button class="menu-btn" aria-label="Open navigation" aria-expanded="false">{menu_icon}</button>
        <h1>{heading}</h1>
      </div>
      <div class="user">
        <span id="topbar-user-name">Guest</span>
        <span class="badge badge-info" id="topbar-user-role"></span>
        <div class="avatar" id="topbar-user-initials" aria-hidden="true">–</div>
      </div>
    </header>

    <div class="page page-grid">
{body}
    </div>
  </div>
</div>

<nav class="bottom-nav" aria-label="Primary">
  <ul>
{bottom}
  </ul>
</nav>

<script src="{root}assets/js/ui.js"></script>
<script src="{root}assets/js/auth.js"></script>
{pre}<script src="{root}assets/js/nav.js"></script>
<script src="{root}assets/js/pages.js"></script>
{extra}</body>
</html>
"""

CONFIRM_DIALOG = """
      <dialog class="modal" id="confirm-dialog" aria-labelledby="confirm-title">
        <div class="modal-head">
          <h2 id="confirm-title">Are you sure?</h2>
          <button class="icon-btn" type="button" data-confirm="no" aria-label="Close">✕</button>
        </div>
        <div class="modal-body">
          <p id="confirm-text" class="hint"></p>
        </div>
        <div class="modal-foot">
          <button class="btn btn-outline" type="button" data-confirm="no">Cancel</button>
          <button class="btn btn-danger" type="button" data-confirm="yes">Confirm</button>
        </div>
      </dialog>"""

# --------------------------------------------------------------------------
# icon set — one stroke family, 24×24, currentColor (emoji looked different
# on every operating system and read as decoration rather than UI)
# --------------------------------------------------------------------------
def icon(path, size=20):
    return ('<svg viewBox="0 0 24 24" width="%d" height="%d" fill="none" stroke="currentColor" '
            'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">%s</svg>'
            % (size, size, path))


ICONS = {
    "home": icon('<path d="M3 10.6 12 3l9 7.6"/><path d="M5.5 9.6V20a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9.6"/>'
                 '<path d="M9.8 21v-6h4.4v6"/>'),
    "calendar": icon('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/>'),
    "check": icon('<circle cx="12" cy="12" r="9"/><path d="M8 12.4l2.6 2.6L16 9.5"/>'),
    "chart": icon('<path d="M4 20v-6M10 20V8M16 20v-9M22 20H2"/>'),
    "session": icon('<circle cx="12" cy="12" r="2.4"/><path d="M6.8 6.8a7.4 7.4 0 0 0 0 10.4M17.2 6.8a7.4 7.4 0 0 1 0 10.4"/>'
                    '<path d="M4 4a11 11 0 0 0 0 16M20 4a11 11 0 0 1 0 16"/>'),
    "users": icon('<circle cx="9.2" cy="8" r="3.4"/><path d="M3 20c0-3.4 2.8-5.2 6.2-5.2S15.4 16.6 15.4 20"/>'
                  '<path d="M16.2 5.6a3.2 3.2 0 0 1 0 6"/><path d="M17.6 14.5c2 .6 3.4 2.3 3.4 5.5"/>'),
    "pin": icon('<path d="M12 21s7-6.3 7-11a7 7 0 1 0-14 0c0 4.7 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/>'),
    "logout": icon('<path d="M10 21H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5"/><path d="M15 8l4 4-4 4M19 12H9"/>'),
    "menu": icon('<path d="M4 7h16M4 12h16M4 17h16"/>'),
    "face": icon('<circle cx="12" cy="12" r="7.2"/><path d="M4 8.6V5.4A1.4 1.4 0 0 1 5.4 4h3.2"/>'
                  '<path d="M15.4 4h3.2A1.4 1.4 0 0 1 20 5.4v3.2"/><path d="M20 15.4v3.2a1.4 1.4 0 0 1-1.4 1.4h-3.2"/>'
                  '<path d="M8.6 20H5.4A1.4 1.4 0 0 1 4 18.6v-3.2"/><path d="M9.6 10.2v.6M14.4 10.2v.6"/>'
                  '<path d="M9.4 14.2a3.4 3.4 0 0 0 5.2 0"/>'),
    "finger": icon('<path d="M12 3.6a6.4 6.4 0 0 0-6.4 6.4v3.4"/><path d="M18.4 12.6V10A6.4 6.4 0 0 0 15 4.2"/>'
                    '<path d="M9 20.4a7.7 7.7 0 0 1-1-3.6v-4.4"/><path d="M15 20.4V12a3 3 0 0 0-6 0v3.6"/>'
                    '<path d="M12 20.4v-4.8"/>'),
    "cap": icon('<path d="M2 9.2 12 4l10 5.2-10 5.2-10-5.2z"/><path d="M6 11.4V17c0 1.6 2.7 2.9 6 2.9s6-1.3 6-2.9v-5.6"/>'),
}

NAV = {
    "student": [
        ("dashboard.html", "home", "Dashboard"),
        ("timetable.html", "calendar", "My Timetable"),
        ("attendance.html", "check", "Check-in"),
        ("history.html", "chart", "My Attendance"),
    ],
    "lecturer": [
        ("dashboard.html", "home", "Dashboard"),
        ("schedule.html", "calendar", "Teaching Schedule"),
        ("session.html", "session", "Live Session"),
        ("reports.html", "chart", "Reports"),
    ],
    "admin": [
        ("dashboard.html", "home", "Dashboard"),
        ("users.html", "users", "Users"),
        ("geofence.html", "pin", "Geofences"),
    ],
}

BOTTOM = {
    "student": [("dashboard.html", "home", "Home"), ("timetable.html", "calendar", "Timetable"),
                ("attendance.html", "check", "Check-in"), ("history.html", "chart", "History")],
    "lecturer": [("dashboard.html", "home", "Home"), ("schedule.html", "calendar", "Schedule"),
                 ("session.html", "session", "Session"), ("reports.html", "chart", "Reports")],
    "admin": [("dashboard.html", "home", "Home"), ("users.html", "users", "Users"),
              ("geofence.html", "pin", "Rooms")],
}

BRAND_ICON = ICONS["cap"]


def nav_links(items, prefix=""):
    """Sidebar / bottom-nav links with an inline icon."""
    out = []
    for href, name, label in items:
        out.append('      <a href="%s%s">%s<span>%s</span></a>' % (prefix, href, ICONS[name], label))
    return "\n".join(out)

# --------------------------------------------------------------------------
# shared body fragments
# --------------------------------------------------------------------------
def stat(label, value_id, initial="–", small=""):
    return ('        <div class="stat"><div class="stat-label">%s</div>'
            '<div class="stat-value" id="%s">%s</div>%s</div>'
            % (label, value_id, initial, small))


def page_head(title, text, actions=""):
    return ('      <div class="page-head">\n'
            '        <div><p>%s</p></div>\n%s'
            '      </div>' % (text, actions))


# --------------------------------------------------------------------------
# pages
# --------------------------------------------------------------------------
PAGES = []


def page(role, name, title, heading, description, body, extra="", dialogs="", pre=""):
    PAGES.append({
        "role": role, "name": name, "title": title, "heading": heading,
        "description": description, "body": body, "extra": extra + dialogs, "pre": pre,
    })


# ---------------- student ----------------
page(
    "student", "student/dashboard.html", "Dashboard — Smart Attendance", "Dashboard",
    "Your attendance summary, today's classes and recent check-ins.",
    """      <div class="stat-grid">
%s
%s
%s
%s
      </div>

      <div class="card">
        <div class="card-title">
          <span>Today's classes <span class="muted-sm" id="today-count">–</span></span>
          <span class="muted-sm" id="today-date">–</span>
        </div>
        <div class="table-scroll">
          <table class="table">
            <thead><tr><th>Class</th><th>Room</th><th>Time</th><th>Lecturer</th></tr></thead>
            <tbody id="today-classes-body"></tbody>
          </table>
        </div>
        <div style="margin-top:16px;">
          <a class="btn btn-primary" href="attendance.html">Start check-in</a>
        </div>
      </div>

      <div class="card">
        <div class="card-title">
          <span>Recent check-ins</span>
          <a class="muted-sm" href="history.html">View all</a>
        </div>
        <div class="table-scroll">
          <table class="table">
            <thead><tr><th>Date</th><th>Room</th><th>Method</th><th>Status</th></tr></thead>
            <tbody id="recent-body"></tbody>
          </table>
        </div>
      </div>""" % (stat("Present", "stat-present"), stat("Late", "stat-late"),
                  stat("Absent", "stat-absent"), stat("Attendance", "stat-percent")),
    pre='<script src="../assets/js/student/timetable-data.js"></script>\n',
)

page(
    "student", "student/timetable.html", "My Timetable — Smart Attendance", "My Timetable",
    "Your weekly classes with the room used for geofence verification.",
    """      <div class="page-head">
        <div><p>Classes are read from your timetable. The room shown is the one the
        lecturer must start the session in, so the geofence matches.</p></div>
      </div>

      <div class="card">
        <div class="card-title"><span>Week view</span><span class="muted-sm" id="tt-count">–</span></div>
        <div class="tt-wrap">
          <table class="tt" id="tt-grid">
            <thead>
              <tr><th>Time</th><th>Monday</th><th>Tuesday</th><th>Wednesday</th><th>Thursday</th><th>Friday</th></tr>
            </thead>
            <tbody id="tt-body"></tbody>
          </table>
        </div>
      </div>""",
    pre='<script src="../assets/js/student/timetable-data.js"></script>\n',
)

page(
    "student", "student/attendance.html", "Check-in — Smart Attendance", "Check-in",
    "Verify your location and identity to record attendance.",
    """      <ol class="stepper" aria-label="Check-in progress">
        <li data-state="active"><span class="sn">1</span><span class="st">Location</span><span class="sd">Inside the geofence</span></li>
        <li><span class="sn">2</span><span class="st">Identity</span><span class="sd">Face ID or fingerprint</span></li>
        <li><span class="sn">3</span><span class="st">Recorded</span><span class="sd">Saved on the server</span></li>
      </ol>

      <div class="card">
        <div class="card-title"><span>Step 1 · Your location</span><span class="muted-sm" id="location-source">Not checked</span></div>
        <p class="hint" style="margin-bottom:14px;">
          Your position is compared with the room the lecturer opened. Nothing is recorded until
          both checks pass.
        </p>
        <div class="note" id="locate-note" hidden></div>
        <div style="margin:14px 0 18px;">
          <button class="btn btn-primary" id="btn-locate">Check my location</button>
        </div>
        <div class="list-row"><span>Room</span><span class="list-value" id="loc-room">–</span></div>
        <div class="list-row"><span>Distance from room</span><span class="list-value" id="loc-distance">–</span></div>
        <div class="list-row"><span>Allowed radius</span><span class="list-value" id="loc-radius">–</span></div>
      </div>

      <div class="card" id="identity-card" hidden>
        <div class="card-title"><span>Step 2 · Verify your identity</span></div>
        <div class="method-grid">
          <button class="method-card" type="button" data-method="FACE_ID" aria-pressed="true">
            <span class="mi" aria-hidden="true">__ICON_FACE__</span>
            <span class="mt">Face ID</span>
            <span class="md">Camera-based match</span>
          </button>
          <button class="method-card" type="button" data-method="FINGERPRINT" aria-pressed="false">
            <span class="mi" aria-hidden="true">__ICON_FINGER__</span>
            <span class="mt">Fingerprint</span>
            <span class="md">Sensor-based match</span>
          </button>
        </div>

        <div class="scanner" id="scanner" data-busy="false" style="margin-top:18px;">
          <div class="scanner-ring" aria-hidden="true"></div>
          <div class="scanner-core" id="scanner-core" aria-hidden="true">
            <span class="ic-face">__ICON_FACE__</span><span class="ic-finger">__ICON_FINGER__</span>
          </div>
        </div>
        <p class="scan-status" id="scan-status" role="status" aria-live="polite"></p>

        <label class="hint" style="display:flex; align-items:center; gap:8px; justify-content:center; margin:10px 0 14px;">
          <input type="checkbox" id="simulate-fail" /> Demo: simulate a failed scan
        </label>

        <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap;">
          <button class="btn btn-primary" id="btn-verify">Verify and record</button>
          <button class="btn btn-outline" id="btn-cancel" hidden>Cancel</button>
        </div>
      </div>

      <div class="card" id="result-card" hidden>
        <div class="success-panel">
          <div class="ok-mark" aria-hidden="true">✓</div>
          <h3>Attendance recorded</h3>
          <p class="hint">Your record is stored on the server with the room, method and distance.</p>
        </div>
        <div class="list-row"><span>Room</span><span class="list-value" id="result-room">–</span></div>
        <div class="list-row"><span>Status</span><span class="list-value" id="result-status">–</span></div>
        <div class="list-row"><span>Method</span><span class="list-value" id="result-method">–</span></div>
        <div class="list-row"><span>Recorded at</span><span class="list-value" id="result-time">–</span></div>
        <div style="display:flex; gap:10px; margin-top:16px; flex-wrap:wrap;">
          <a class="btn btn-primary" href="history.html">View my attendance</a>
          <button class="btn btn-outline" id="btn-again">Record another</button>
        </div>
      </div>""",
    extra='<script src="../assets/js/student/timetable-data.js"></script>\n'
          '<script src="../assets/js/student/attendance.js"></script>\n',
)

page(
    "student", "student/history.html", "My Attendance — Smart Attendance", "My Attendance",
    "Every check-in you have recorded, with method and distance.",
    """      <div class="stat-grid">
%s
%s
%s
%s
      </div>

      <div class="card">
        <div class="card-title"><span>Attendance rate</span><span class="muted-sm" id="record-count">–</span></div>
        <div class="meter"><span id="attendance-meter" style="width:0%%"></span></div>
        <p class="hint">Present and late records count towards the rate; absent records do not.</p>
      </div>

      <div class="card">
        <div class="card-title"><span>All records</span></div>
        <div class="table-scroll">
          <table class="table">
            <thead>
              <tr><th>Date</th><th>Time</th><th>Room</th><th>Method</th><th>Distance</th><th>Status</th></tr>
            </thead>
            <tbody id="records-body"></tbody>
          </table>
        </div>
      </div>""" % (stat("Present", "stat-present"), stat("Late", "stat-late"),
                  stat("Absent", "stat-absent"), stat("Attendance", "stat-percent")),
    extra='<script src="../assets/js/student/timetable-data.js"></script>\n',
)

# ---------------- lecturer ----------------
page(
    "lecturer", "lecturer/dashboard.html", "Dashboard — Smart Attendance", "Dashboard",
    "Your courses, the live session and the latest check-ins.",
    """      <div class="stat-grid">
%s
%s
%s
%s
      </div>

      <div class="card" id="active-session-card" hidden>
        <div class="card-title"><span>Attendance session</span><span id="session-badge"><span class="badge badge-info">–</span></span></div>
        <div class="list-row"><span>Classroom</span><span class="list-value" id="active-room">–</span></div>
        <div class="list-row"><span>Allowed radius</span><span class="list-value" id="active-radius">–</span></div>
        <div style="margin-top:14px;">
          <a class="btn btn-primary" id="active-session-link" href="session.html">Open live session</a>
        </div>
      </div>

      <div class="card">
        <div class="card-title"><span>Today's classes</span><span class="muted-sm">Timetable</span></div>
        <div class="table-scroll">
          <table class="table">
            <thead><tr><th>Class</th><th>Room</th><th>Time</th></tr></thead>
            <tbody id="today-classes-body"></tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-title"><span>Latest check-ins</span><a class="muted-sm" href="reports.html">Reports</a></div>
        <div class="table-scroll">
          <table class="table">
            <thead><tr><th>Student</th><th>Room</th><th>Time</th><th>Status</th></tr></thead>
            <tbody id="recent-body"></tbody>
          </table>
        </div>
      </div>""" % (stat("Session", "stat-active"), stat("Classrooms", "stat-rooms"),
                  stat("Students", "stat-students"), stat("Records", "stat-records")),
    extra='<script src="../assets/js/student/timetable-data.js"></script>\n',
)

page(
    "lecturer", "lecturer/schedule.html", "Teaching Schedule — Smart Attendance", "Teaching Schedule",
    "The weekly classes and the rooms that host them.",
    """      <div class="page-head">
        <div><p>Start a session from the Live Session page once you are in the room.
        The room coordinates become the geofence for that session.</p></div>
      </div>

      <div class="card">
        <div class="card-title"><span>Weekly classes</span><span class="muted-sm" id="schedule-count">–</span></div>
        <div class="table-scroll">
          <table class="table">
            <thead><tr><th>Day</th><th>Class</th><th>Room</th><th>Time</th></tr></thead>
            <tbody id="schedule-body"></tbody>
          </table>
        </div>
        <div style="margin-top:16px;">
          <a class="btn btn-primary" href="session.html">Open live session</a>
        </div>
      </div>""",
    extra='<script src="../assets/js/student/timetable-data.js"></script>\n',
)

page(
    "lecturer", "lecturer/session.html", "Live Session — Smart Attendance", "Live Session",
    "Start a session, watch the register fill and close attendance.",
    """      <div class="card" id="start-card" hidden>
        <div class="card-title"><span>Start an attendance session</span></div>
        <p class="hint" style="margin-bottom:14px;">
          The session inherits the classroom coordinates and radius, so students must be in that
          room to check in.
        </p>
        <div class="note note-warn" id="resume-note" hidden></div>
        <div class="field">
          <label for="session-room">Classroom</label>
          <select class="select" id="session-room"></select>
          <p class="field-error" id="start-hint" hidden></p>
        </div>
        <button class="btn btn-primary" id="btn-start">Start session</button>
      </div>

      <div class="card" id="live-card" hidden>
        <div class="session-hero">
          <div>
            <div class="sh-code" id="live-id">Session</div>
            <div class="sh-title" id="live-room">–</div>
          </div>
          <div style="text-align:right;">
            <div class="clock" id="live-elapsed">0m</div>
            <div class="muted-sm">elapsed</div>
          </div>
        </div>

        <div class="note" id="live-banner" hidden></div>

        <div class="list-row"><span>Allowed radius</span><span class="list-value" id="live-radius">–</span></div>
        <div class="list-row"><span>Started</span><span class="list-value" id="live-started">–</span></div>
        <div class="list-row"><span>Coordinates</span><span class="list-value" id="live-coords">–</span></div>

        <div style="display:flex; gap:10px; margin-top:16px; flex-wrap:wrap;">
          <button class="btn btn-outline" id="btn-pause">Pause</button>
          <button class="btn btn-primary" id="btn-resume" hidden>Resume</button>
          <button class="btn btn-danger" id="btn-end">End session</button>
        </div>
      </div>

      <div class="card" id="register-card" hidden>
        <div class="card-title"><span>Live register</span><span class="badge badge-info" id="register-count">0</span></div>
        <div class="table-scroll">
          <table class="table">
            <thead><tr><th>Student</th><th>Time</th><th>Method</th><th>Status</th></tr></thead>
            <tbody id="register-body"></tbody>
          </table>
        </div>
      </div>""",
    extra='<script src="../assets/js/lecturer/session.js"></script>\n',
)

page(
    "lecturer", "lecturer/reports.html", "Reports — Smart Attendance", "Reports",
    "Attendance totals per room, computed from the stored records.",
    """      <div class="stat-grid">
%s
%s
%s
%s
      </div>

      <div class="card">
        <div class="card-title"><span>Attendance by room</span><span class="muted-sm">All sessions</span></div>
        <div class="table-scroll">
          <table class="table">
            <thead><tr><th>Room</th><th>Sessions</th><th>Records</th><th>Present</th></tr></thead>
            <tbody id="reports-body"></tbody>
          </table>
        </div>
      </div>""" % (stat("Records", "stat-records"), stat("Students", "stat-students"),
                  stat("Rooms", "stat-rooms"), stat("Latest", "stat-last")),
)

# ---------------- admin ----------------
page(
    "admin", "admin/dashboard.html", "Admin Dashboard — Smart Attendance", "Admin Dashboard",
    "Accounts, biometric coverage and system activity at a glance.",
    """      <div class="stat-grid">
%s
%s
%s
%s
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-title"><span>System health</span></div>
          <ul id="system-health-list" style="list-style:none;"></ul>
        </div>
        <div class="card">
          <div class="card-title"><span>Recent activity</span><a class="muted-sm" href="users.html">Users</a></div>
          <ul id="recent-activity-list" style="list-style:none;"></ul>
        </div>
      </div>""" % (stat("Accounts", "stat-total-users"), stat("Students", "stat-students"),
                  stat("Lecturers", "stat-lecturers"), stat("Classrooms", "stat-rooms")),
)

page(
    "admin", "admin/users.html", "Users — Smart Attendance", "Users",
    "Create, edit and remove accounts, and register biometric templates.",
    """      <div class="card">
        <div class="toolbar">
          <input class="input search" id="user-search" type="search" placeholder="Search by name or ID" aria-label="Search users" />
          <button class="btn btn-sm btn-primary" data-role-filter="ALL" aria-pressed="true">All</button>
          <button class="btn btn-sm btn-outline" data-role-filter="STUDENT" aria-pressed="false">Students</button>
          <button class="btn btn-sm btn-outline" data-role-filter="LECTURER" aria-pressed="false">Lecturers</button>
          <button class="btn btn-sm btn-outline" data-role-filter="ADMIN" aria-pressed="false">Admins</button>
          <span class="spacer"></span>
          <span class="muted-sm" id="user-count">–</span>
          <button class="btn btn-primary" id="add-user-btn">Add account</button>
        </div>
      </div>

      <div class="card">
        <div class="table-scroll">
          <table class="table">
            <thead><tr><th>ID</th><th>Name</th><th>Role</th><th>Biometric</th><th>Actions</th></tr></thead>
            <tbody id="users-body"></tbody>
          </table>
        </div>
      </div>

      <dialog class="modal" id="user-dialog" aria-labelledby="user-dialog-title">
        <div class="modal-head">
          <h2 id="user-dialog-title">Add account</h2>
          <button class="icon-btn" type="button" id="user-close" aria-label="Close">✕</button>
        </div>
        <div class="modal-body">
          <form id="user-form" onsubmit="return false;">
            <div class="form-grid">
              <div class="field">
                <label for="u-id">Account ID <span class="req">*</span></label>
                <input class="input" id="u-id" placeholder="STU005" autocomplete="off" />
                <p class="hint">Used to sign in instead of an email.</p>
              </div>
              <div class="field">
                <label for="u-role">Role <span class="req">*</span></label>
                <select class="select" id="u-role">
                  <option value="STUDENT">Student</option>
                  <option value="LECTURER">Lecturer</option>
                  <option value="ADMIN">Administrator</option>
                </select>
              </div>
            </div>
            <div class="field">
              <label for="u-name">Full name <span class="req">*</span></label>
              <input class="input" id="u-name" placeholder="Aisyah binti Rahman" autocomplete="off" />
            </div>
            <div class="field">
              <label for="u-password">Password</label>
              <input class="input" id="u-password" type="password" placeholder="1234" autocomplete="new-password" />
              <p class="hint">Leave blank to use the default password <strong>1234</strong>.</p>
            </div>
            <div class="field" id="u-fingerprint-row" hidden>
              <label>Biometric template</label>
              <div class="list-row" style="padding-top:0;">
                <span id="u-fingerprint" class="muted-sm">Not registered</span>
                <button class="btn btn-outline btn-sm" type="button" id="u-register-fingerprint">Register fingerprint</button>
              </div>
            </div>
          </form>
        </div>
        <div class="modal-foot">
          <button class="btn btn-outline" type="button" id="user-cancel">Cancel</button>
          <button class="btn btn-primary" type="button" id="user-save">Save account</button>
        </div>
      </dialog>""",
    dialogs=CONFIRM_DIALOG,
)

page(
    "admin", "admin/geofence.html", "Geofences — Smart Attendance", "Geofences",
    "Classroom coordinates and the radius used for location verification.",
    """      <div class="page-head">
        <div><p>Each classroom stores the point a session inherits. Students must be within the
        radius of that point to check in.</p></div>
        <div style="display:flex; gap:10px; align-items:center;">
          <span class="muted-sm" id="room-count">–</span>
          <button class="btn btn-primary" id="add-room-btn">Add classroom</button>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-title"><span>Map preview</span><span class="muted-sm">Schematic</span></div>
          <div class="map" id="map" role="img" aria-label="Schematic map of registered classrooms"></div>
          <p class="hint" style="margin-top:10px;">Positions are scaled to fit the registered rooms, so the
          map shows relative layout rather than true geography.</p>
        </div>

        <div class="card">
          <div class="card-title"><span>Classrooms</span></div>
          <div class="table-scroll">
            <table class="table">
              <thead><tr><th>Room</th><th>Floor</th><th>Radius</th><th>Coordinates</th><th>Actions</th></tr></thead>
              <tbody id="rooms-body"></tbody>
            </table>
          </div>
        </div>
      </div>

      <dialog class="modal" id="room-dialog" aria-labelledby="room-dialog-title">
        <div class="modal-head">
          <h2 id="room-dialog-title">Add classroom</h2>
          <button class="icon-btn" type="button" id="room-close" aria-label="Close">✕</button>
        </div>
        <div class="modal-body">
          <div class="form-grid">
            <div class="field">
              <label for="r-code">Room code <span class="req">*</span></label>
              <input class="input" id="r-code" placeholder="LAB-2-01" autocomplete="off" />
            </div>
            <div class="field">
              <label for="r-floor">Floor / level</label>
              <input class="input" id="r-floor" placeholder="Level 2" autocomplete="off" />
            </div>
          </div>
          <div class="form-grid">
            <div class="field">
              <label for="r-lat">Latitude <span class="req">*</span></label>
              <input class="input" id="r-lat" inputmode="decimal" placeholder="3.0570" />
            </div>
            <div class="field">
              <label for="r-lon">Longitude <span class="req">*</span></label>
              <input class="input" id="r-lon" inputmode="decimal" placeholder="101.5860" />
            </div>
          </div>
          <div class="field">
            <label for="r-radius">Allowed radius (metres)</label>
            <input class="input" id="r-radius" type="number" min="5" max="500" value="50" />
            <p class="hint">Between 5 and 500 m. A tighter radius rejects more distant check-ins.</p>
          </div>
        </div>
        <div class="modal-foot">
          <button class="btn btn-outline" type="button" id="room-cancel">Cancel</button>
          <button class="btn btn-primary" type="button" id="room-save">Save classroom</button>
        </div>
      </dialog>""",
    dialogs=CONFIRM_DIALOG,
)


# --------------------------------------------------------------------------
# landing page (not part of the shell)
# --------------------------------------------------------------------------
INDEX = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="theme-color" content="#0f172a" />
  <meta name="description" content="Smart Attendance records verified student attendance using classroom geofencing and biometric identity checks for students, lecturers and administrators." />
  <title>Smart Attendance — Geofence and biometric attendance</title>
  <link rel="icon" type="image/svg+xml" href="assets/img/favicon.svg" />
  <link rel="stylesheet" href="assets/css/base.css" />
  <link rel="stylesheet" href="assets/css/components.css" />
  <link rel="stylesheet" href="assets/css/layout.css" />
  <link rel="stylesheet" href="assets/css/pages.css" />
</head>
<body>
<div class="auth-page">
  <aside class="auth-aside">
    <div class="auth-brand">
      <span class="logo" aria-hidden="true">🎓</span>
      Smart Attendance
    </div>
    <h2>Attendance that proves presence, not just a click.</h2>
    <p class="lead">
      Students check in from their own device. The system confirms they are inside the room's
      geofence, confirms the face or fingerprint on the device, and stores the record on the server.
    </p>

    <ul class="feature-list">
      <li>
        <span class="fi" aria-hidden="true">__FI_PIN__</span>
        <div><strong>Geofence verification</strong>
        <span class="d">The check-in is rejected unless you are within the classroom radius.</span></div>
      </li>
      <li>
        <span class="fi" aria-hidden="true">__FI_LOCK__</span>
        <div><strong>Biometric verification</strong>
        <span class="d">Face ID or fingerprint must match the registered template.</span></div>
      </li>
      <li>
        <span class="fi" aria-hidden="true">__FI_DB__</span>
        <div><strong>Server-side records</strong>
        <span class="d">Duplicate and out-of-range attempts are blocked by the backend, not the page.</span></div>
      </li>
      <li>
        <span class="fi" aria-hidden="true">__FI_USERS__</span>
        <div><strong>Three roles</strong>
        <span class="d">Students check in, lecturers watch live registers, administrators manage accounts and rooms.</span></div>
      </li>
    </ul>

    <div class="auth-side-foot">
      DPT3054N Final Year Project · School of Engineering, Computing and Built Environment
    </div>
  </aside>

  <main class="auth-main">
    <div class="auth-card">
      <h1>Sign in</h1>
      <p class="auth-sub">Use the account ID issued by the department.</p>

      <form id="login-form" novalidate>
        <div class="note note-error" id="login-error" hidden></div>

        <div class="field">
          <label for="login-id">Account ID <span class="req">*</span></label>
          <input class="input" id="login-id" name="studentId" autocomplete="username"
                 placeholder="STU001" required />
          <p class="field-error" id="login-id-error"></p>
        </div>

        <div class="field">
          <label for="login-password">Password <span class="req">*</span></label>
          <input class="input" id="login-password" name="password" type="password"
                 autocomplete="current-password" placeholder="••••" required />
          <p class="field-error" id="login-password-error"></p>
        </div>

        <button class="btn btn-primary btn-block" id="login-submit" type="submit">Sign in</button>
      </form>

      <div class="note note-info" style="margin-top:18px;">
        <div>
          <strong>Demo accounts</strong>
          Students, lecturers and the administrator sign in with the same password.
          <div class="demo-chips">
            <button type="button" data-fill="STU001">Student · STU001</button>
            <button type="button" data-fill="LEC001">Lecturer · LEC001</button>
            <button type="button" data-fill="ADM001">Admin · ADM001</button>
          </div>
          <p class="hint" style="margin-top:8px;">Password for all demo accounts: <strong>1234</strong></p>
        </div>
      </div>

      <p class="hint" style="margin-top:16px; text-align:center;">
        New accounts are created by the administrator. There is no public sign-up.
      </p>
    </div>
  </main>
</div>

<script src="assets/js/ui.js"></script>
<script src="assets/js/auth.js"></script>
<script src="assets/js/login.js"></script>
</body>
</html>
"""


# --------------------------------------------------------------------------
# writer
# --------------------------------------------------------------------------
def render(pg):
    role = pg["role"]
    nav = "\n".join(
        '      <a href="%s">%s<span>%s</span></a>' % (href, ICONS[name], label)
        for href, name, label in NAV[role]
    )
    bottom = "\n".join(
        '    <li><a href="%s">%s<span>%s</span></a></li>' % (href, ICONS[name], label)
        for href, name, label in BOTTOM[role]
    )
    return SHELL.format(
        title=pg["title"], heading=pg["heading"], description=pg["description"],
        role=role.upper(),
        page=role + "-" + pg["name"].split("/")[-1].replace(".html", ""),
        root="../", brand_icon=BRAND_ICON, menu_icon=ICONS["menu"], logout_icon=ICONS["logout"],
        nav=nav, bottom=bottom, extra=pg["extra"], pre=pg.get("pre", ""),
        body=pg["body"].replace("__ICON_FACE__", ICONS["face"]).replace("__ICON_FINGER__", ICONS["finger"]),
    )


def main():
    for pg in PAGES:
        path = os.path.join(STATIC, *pg["name"].split("/"))
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8", newline="\n") as fh:
            fh.write(render(pg))
        print("wrote", os.path.relpath(path, ROOT))

    landing = (INDEX
               .replace("__FI_PIN__", ICONS["pin"])
               .replace("__FI_LOCK__", ICONS["face"])
               .replace("__FI_DB__", ICONS["chart"])
               .replace("__FI_USERS__", ICONS["users"]))
    with open(os.path.join(STATIC, "index.html"), "w", encoding="utf-8", newline="\n") as fh:
        fh.write(landing)
    print("wrote backend/src/main/resources/static/index.html")


if __name__ == "__main__":
    main()
