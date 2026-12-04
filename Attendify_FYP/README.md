# Attendify (Attendify) — DPT3054N Final Year Project

A web-based attendance system that only records a student once **all three** facts agree:

1. **An active session exists** — the lecturer opened it for a physical classroom.
2. **The device is inside the room's geofence** — the server recomputes the Haversine
   distance from the session coordinates and rejects anything outside the radius.
3. **The person matches the account** — Face ID or fingerprint is checked against the
   registered template before the record is written.

There is deliberately **no QR code and no shareable attendance code**: a code can be
photographed and forwarded, so the check-in is tied to presence plus identity instead.

## Stack

| Layer | Technology |
|---|---|
| Server | Java 21 · Spring Boot · Spring Data JPA |
| Database | H2 (file mode, `backend/data/attendifydb`) |
| Client | Static HTML5 / CSS3 / vanilla JavaScript, no framework, no build step |
| Tooling | Python 3 (`tools/`) for page generation, audits and screenshots |

## Run it

```bash
npm run dev
```

then open <http://localhost:8081/>.

On Windows the script runs `.\backend\mvnw.cmd -f backend/pom.xml spring-boot:run`;
the Maven wrapper downloads everything it needs, so only a JDK 21 install is required.

### Demo accounts

| Role | ID | Password |
|---|---|---|
| Student | `STU001` | `1234` |
| Student | `STU002` | `1234` |
| Lecturer | `LEC001` | `1234` |
| Admin | `ADM001` | `1234` |
| Student (pending) | `S20230518` | `Campus2026` |

`S20230518` is a self-registered account that has **not** been approved yet: signing
in with it shows *"Your account is awaiting administrator approval."* until an
administrator presses **Approve** on the Users page. It exists so the approval step
can be demonstrated without typing a registration first.

The database is seeded on first start; delete `backend/data/` to reset it to the
original demo state.

## Creating an account (sign-up)

The landing page has two tabs: **Sign in** and **Create account**.

1. **Create account** → choose *Student* or *Lecturer*. Administrator accounts cannot
   be self-registered; the backend only accepts `STUDENT` or `LECTURER` on this route.
2. Fill in the fields for that role — students give a student ID (`S20230518`),
   programme, year and intake; lecturers give a lecturer ID (`LEC002`) plus department
   and office. Name, email, password and password confirmation are shared.
3. The account is stored with `status = PENDING` and the page shows a confirmation
   panel. Nothing is signed in yet.
4. Signing in before approval is refused with **HTTP 403** and the message
   *"Your account is awaiting administrator approval."*
5. As **ADM001** → **Users** → the account shows a **Pending** badge and an
   **Approve** button (there is also a **Pending** filter). Pressing **Approve** calls
   `POST /api/users/{id}/approve`, flips the row to **Active**, and the account can
   sign in normally.

Validation is enforced on both sides — the page checks the format for a fast message,
the server re-checks it because the page can be bypassed:

| Rule | Where |
|---|---|
| ID is 3–20 letters, digits or dashes | `login.js` + `AuthController.signup` |
| Email must look like an address | `login.js` + `AuthController.signup` |
| Password ≥ 8 characters with a letter and a number | `login.js` + `AuthController.signup` |
| ID and email must be unused → 400 with the offending `field` | `AuthController.signup` |
| New accounts start `PENDING`; only an admin can approve | `AuthController.signup` / `.approve` |

Endpoints added for this feature:

```
POST /api/auth/signup              201 PENDING  |  400 {message, field}
POST /api/users/{studentId}/approve 200 ACTIVE  |  404 User not found.
GET  /api/users                     now returns email and status too
POST /api/auth/login                403 {status:"PENDING"} while unapproved
```

## Automatic attendance (timetable-driven sessions)

The lecturer no longer has to press **Start session** for a scheduled class. A scheduler
runs every 30 seconds, reads the timetable, and does two things:

- when a class on today's timetable starts, it opens an attendance session for that
  lecturer and room, inheriting the room's coordinates and geofence radius;
- when the class reaches its end time, it closes that session.

Students check in exactly as before — geofence first, then Face ID or fingerprint — so
the verification path is unchanged; only the moment the session becomes open is
automatic. Sessions opened by hand from **Live Session** still work and are unaffected.

| Piece | File |
|---|---|
| Timetable entry (subject, code, lecturer, room, day, start, end, enabled) | `models/ClassSchedule.java` |
| Queries the scheduler needs | `repositories/ClassScheduleRepository.java` |
| The 30-second job | `service/AutomaticAttendanceScheduler.java` |
| Link from a session back to the entry that opened it | `AttendanceSession.classSchedule` (nullable) |

The scheduler is enabled by `@EnableScheduling` on `BackendApplication`, which also seeds
three timetable entries:

| Day | Class | Room | Time |
|---|---|---|---|
| Monday | DOP1253N Fundamentals of Programming | LAB-2-01 | 08:00–10:00 |
| Tuesday | DSM2293N Database Management | DK-1 | 11:00–13:00 |
| Wednesday | DOS1524N System Administration | LAB-2-01 | 14:00–16:00 |

Two safeguards worth mentioning in the viva: one session is created per timetable entry
per day (`findFirstByClassSchedule_IdAndStartTimeBetween`), and the job only touches
sessions that came from the timetable (`findByStatusAndClassScheduleIsNotNull`), so a
session a lecturer started by hand is never closed by the timer.

**Demonstrating it outside those hours.** Automatic attendance follows the timetable, so
outside Monday 08:00, Tuesday 11:00 or Wednesday 14:00 nothing opens. To show it at any
time, edit the seed in `BackendApplication.java` — change the day to
`LocalDate.now().getDayOfWeek()` and the times to a window that contains now — then delete
`backend/data/` and restart; the session appears within 30 seconds.

## A five-minute demonstration

1. Sign in as **LEC001**, open **Live Session**, pick `LAB-2-01` and press
   **Start session**. The page switches to the live card and the register starts polling.
2. In a second browser (or private window) sign in as **STU001**, open **Check-in**,
   press **Check my location** and then **Verify and record** with either Face ID or
   fingerprint. The record appears in the lecturer's register within six seconds.
3. Press **Verify and record** again: the server answers
   *"You have already recorded attendance for this session."* — the duplicate guard is
   in the database, not the page.
4. Tick **Demo: simulate a failed scan** to show the fingerprint mismatch path (HTTP 401).
5. As **ADM001**, open **Users** and press **Approve** on the pending `S20230518`
   account, then sign in with it in another window to show the approval working.
   **Geofences** changes a room radius; **Users** also edits and deletes accounts.

## Project layout

```
backend/src/main/java/com/attendify/backend/
  controller/AuthController.java          sign-in + account CRUD + fingerprint registration
  controller/AttendanceController.java    verify-location, verify-biometric, history
  controller/AttendanceSessionController.java start / pause / resume / end / active
  controller/ClassroomController.java     CRUD for rooms and their geofences
  service/GeofenceService.java            Haversine distance and radius check
  service/AutomaticAttendanceScheduler.java  opens/closes sessions from the timetable
  models/ClassSchedule.java               timetable entry used by the scheduler
  repositories/ClassScheduleRepository.java
  models/  repositories/                  JPA entities and Spring Data repositories
backend/src/main/resources/static/
  index.html                      landing page with sign-in and sign-up tabs
  student/  lecturer/  admin/     one HTML file per screen
  assets/css/                     base, components, layout, pages
  assets/js/                      ui, auth, nav, pages + per-screen scripts
tools/
  build_ui.py                     regenerates the eleven app pages from one shell
  audit_ui.py                     duplicate ids, broken links, missing ids per page
  shots.mjs                       headless-Chrome screenshots (desktop + mobile)
  flow.mjs                        drives the whole check-in flow and screenshots it
```

## Security notes for the report

| Control | Where |
|---|---|
| Passwords are never returned by any endpoint | `AuthController` |
| Role check on every page load, and again on the server | `assets/js/auth.js` + `X-Role`-free session model |
| Geofence recomputed server-side from the session row | `GeofenceService` |
| Biometric template compared server-side | `AttendanceController` |
| One record per student per session, enforced by the database | `AttendanceRecordRepository.existsByStudentIdAndSessionId` |
| Administrative CRUD rejects unknown roles | `AuthController` |
| Self-registration cannot choose ADMIN; it starts PENDING | `AuthController.signup` |
| Unapproved accounts are refused after the password check | `AuthController.login` |

Known prototype limits, worth stating in the report: the browser's Geolocation API can
be spoofed by a rooted device, so the location check is a deterrent rather than a
guarantee; the biometric step is simulated on the client and compared on the server;
and there is no timetable/allocation table yet — a session is created per room.

## Front-end notes

* The eleven app pages are generated from `tools/build_ui.py`; edit the generator and
  re-run `python tools/build_ui.py` rather than editing the HTML by hand, otherwise the
  next regeneration overwrites your change.
* `python tools/audit_ui.py` checks that every id a page script looks up exists on the
  pages that load it.
* `node tools/signup-shot.mjs shots` drives the create-account form in headless Chrome,
  screenshots the confirmation panel and leaves a PENDING account behind.
* `node tools/shots.mjs shots desktop` and `node tools/shots.mjs shots mobile` capture
  every screen for the report appendix; `node tools/flow.mjs shots/flow` captures the
  check-in flow including the duplicate and mismatch branches.
* Spring serves the classpath copy, so after changing `src/main/resources/static` either
  restart the server or mirror the folder into `backend/target/classes/static`.
