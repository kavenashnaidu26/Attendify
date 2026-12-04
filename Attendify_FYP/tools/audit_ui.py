#!/usr/bin/env python3
"""Static checks for the generated attendance UI.

1. duplicate ids in every HTML file
2. ids referenced by a page script resolve on the pages that load it
   (pages.js is checked per controller, so a controller is only held to
   the ids of the page it runs on; ids that a script creates itself in
   innerHTML are ignored)
3. every href/src target exists on disk
"""
import os
import re
import sys
from collections import Counter, defaultdict

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..",
                                     "backend", "src", "main", "resources", "static"))

ID_RE = re.compile(r'\bid="([^"]+)"')
REF_RE = re.compile(r'(?:href|src)="([^"]+)"')
JS_ID_RE = re.compile(r"""(?:getElementById\(|\$\(\s*)['"]([A-Za-z0-9_-]+)['"]""")
FUNC_RE = re.compile(r"^  function ([A-Za-z0-9_]+)\s*\(", re.M)
ROUTE_RE = re.compile(r"'([a-z]+-[a-z]+)':\s*([A-Za-z0-9_]+)")

SCRIPT_FILES = {
    "ui.js": "assets/js/ui.js",
    "auth.js": "assets/js/auth.js",
    "nav.js": "assets/js/nav.js",
    "pages.js": "assets/js/pages.js",
    "login.js": "assets/js/login.js",
    "attendance.js": "assets/js/student/attendance.js",
    "session.js": "assets/js/lecturer/session.js",
}

problems = []

pages = []
for dirpath, _dirs, files in os.walk(ROOT):
    for name in files:
        if name.endswith(".html"):
            pages.append(os.path.join(dirpath, name))

page_ids = {}
for path in sorted(pages):
    html = open(path, encoding="utf-8").read()
    ids = ID_RE.findall(html)
    page_ids[path] = set(ids)
    dupes = [i for i, n in Counter(ids).items() if n > 1]
    if dupes:
        problems.append("%s: duplicate id(s) %s" % (os.path.relpath(path, ROOT), dupes))
    for ref in REF_RE.findall(html):
        if ref.startswith(("http", "#", "mailto:", "data:")):
            continue
        target = os.path.normpath(os.path.join(os.path.dirname(path), ref.split("?")[0].split("#")[0]))
        if not os.path.exists(target):
            problems.append("%s: broken link %s" % (os.path.relpath(path, ROOT), ref))

# ids that a script creates itself at runtime
dynamic_ids = set()
for rel in SCRIPT_FILES.values():
    js = open(os.path.join(ROOT, rel), encoding="utf-8").read()
    dynamic_ids.update(re.findall(r'\bid="([A-Za-z0-9_-]+)"', js))
    dynamic_ids.update(re.findall(r"\bid='([A-Za-z0-9_-]+)'", js))

# which pages load which script
loaded = defaultdict(list)
for path in sorted(pages):
    html = open(path, encoding="utf-8").read()
    for name in SCRIPT_FILES:
        if name in html:
            loaded[name].append(path)

# split pages.js into controllers
pages_js = open(os.path.join(ROOT, "assets/js/pages.js"), encoding="utf-8").read()
func_spans = {}
matches = list(FUNC_RE.finditer(pages_js))
for i, m in enumerate(matches):
    start = m.start()
    end = matches[i + 1].start() if i + 1 < len(matches) else len(pages_js)
    func_spans[m.group(1)] = pages_js[start:end]

route_map = dict(ROUTE_RE.findall(pages_js))
route_map["student-timetable"] = "studentTimetable"

# Shell ids that Auth.paint() looks up with a null guard, so they may be
# absent on a page without a shell (the landing page).
OPTIONAL = {
    "auth.js": {"topbar-user-name", "sidebar-user-name", "topbar-user-initials", "topbar-user-role"},
}


def check(script, page_path, body, optional=frozenset()):
    refs = set(JS_ID_RE.findall(body)) - dynamic_ids - set(optional)
    missing = sorted(r for r in refs if r not in page_ids[page_path])
    if missing:
        problems.append("%s <- %s: missing ids %s" % (os.path.relpath(page_path, ROOT), script, missing))


for script, owners in loaded.items():
    js = open(os.path.join(ROOT, SCRIPT_FILES[script]), encoding="utf-8").read()
    for page_path in owners:
        if script == "pages.js":
            page_key = re.search(r'data-page="([^"]+)"', open(page_path, encoding="utf-8").read())
            key = page_key.group(1) if page_key else ""
            fn = route_map.get(key)
            if fn and fn in func_spans:
                check(script + ":" + fn, page_path, func_spans[fn])
            continue
        check(script, page_path, js, OPTIONAL.get(script, frozenset()))

print("pages: %d  scripts: %d  dynamic ids: %d" % (len(pages), len(loaded), len(dynamic_ids)))
if problems:
    print("\nPROBLEMS")
    for p in problems:
        print(" -", p)
    sys.exit(1)
print("no problems found")
