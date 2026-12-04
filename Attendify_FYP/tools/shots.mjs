/**
 * Screenshot the app through headless Chrome (CDP).
 *
 *   node tools/shots.mjs <outDir> [desktop|mobile|both]
 *
 * The signed-in pages need a session, kept in localStorage under
 * "attendify_user" (see assets/js/auth.js); the script seeds it before each
 * page load so every screenshot shows a real, populated screen.
 */
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const BASE = 'http://localhost:8081';
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const SESSION_KEY = 'attendify_user';

const outDir = path.resolve(process.argv[2] || 'shots');
const mode = process.argv[3] || 'desktop';

const PAGES = [
  { file: 'index.html', role: null, name: 'index' },
  { file: 'student/dashboard.html', role: 'student', name: 'student-dashboard' },
  { file: 'student/attendance.html', role: 'student', name: 'student-attendance' },
  { file: 'student/history.html', role: 'student', name: 'student-history' },
  { file: 'student/timetable.html', role: 'student', name: 'student-timetable' },
  { file: 'lecturer/dashboard.html', role: 'lecturer', name: 'lecturer-dashboard' },
  { file: 'lecturer/session.html', role: 'lecturer', name: 'lecturer-session' },
  { file: 'lecturer/reports.html', role: 'lecturer', name: 'lecturer-reports' },
  { file: 'lecturer/schedule.html', role: 'lecturer', name: 'lecturer-schedule' },
  { file: 'admin/dashboard.html', role: 'admin', name: 'admin-dashboard' },
  { file: 'admin/users.html', role: 'admin', name: 'admin-users' },
  { file: 'admin/geofence.html', role: 'admin', name: 'admin-geofence' }
];

const ACCOUNTS = {
  student: { studentId: 'STU001', name: 'Lee Zheng Shen', role: 'STUDENT', fingerprintId: 'FP-STU001-VERIFIED', fingerprintRegistered: true },
  lecturer: { studentId: 'LEC001', name: 'Dr. Tan Wei Ming', role: 'LECTURER', fingerprintId: 'FP-LEC001-VERIFIED', fingerprintRegistered: true },
  admin: { studentId: 'ADM001', name: 'System Admin', role: 'ADMIN', fingerprintId: 'FP-ADM001-VERIFIED', fingerprintRegistered: true }
};

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
  await mkdir(outDir, { recursive: true });

  const userDataDir = path.join(tmpdir(), 'dsh-shots-' + Date.now());
  const chrome = spawn(CHROME, [
    '--headless=new',
    '--remote-debugging-port=9333',
    '--user-data-dir=' + userDataDir,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--hide-scrollbars',
    'about:blank'
  ], { stdio: 'ignore' });

  let target;
  for (let i = 0; i < 80; i++) {
    try {
      const res = await fetch('http://127.0.0.1:9333/json/version');
      const info = await res.json();
      target = info.webSocketDebuggerUrl;
      if (target) break;
    } catch (e) { /* not up yet */ }
    await sleep(250);
  }
  if (!target) throw new Error('Chrome did not expose a debugging endpoint');

  const ws = new WebSocket(target);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

  let id = 0;
  const pending = new Map();
  ws.onmessage = ev => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
    }
  };
  const send = (method, params) => new Promise((resolve, reject) => {
    const msgId = ++id;
    pending.set(msgId, { resolve, reject });
    ws.send(JSON.stringify({ id: msgId, method, params: params || {} }));
  });

  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const sessionSend = (method, params) => new Promise((resolve, reject) => {
    const msgId = ++id;
    pending.set(msgId, { resolve, reject });
    ws.send(JSON.stringify({ id: msgId, sessionId, method, params: params || {} }));
  });

  await sessionSend('Page.enable');
  await sessionSend('Runtime.enable');

  const viewports = mode === 'both' ? ['desktop', 'mobile'] : [mode];

  for (const viewport of viewports) {
    const mobile = viewport === 'mobile';
    await sessionSend('Emulation.setDeviceMetricsOverride', {
      width: mobile ? 414 : 1440,
      height: mobile ? 896 : 1000,
      deviceScaleFactor: mobile ? 2 : 1,
      mobile
    });

    for (const page of PAGES) {
      await sessionSend('Page.navigate', { url: BASE + '/index.html' });
      await sleep(600);

      if (page.role) {
        const seed = `localStorage.setItem(${JSON.stringify(SESSION_KEY)}, ${JSON.stringify(JSON.stringify(ACCOUNTS[page.role]))}); 'ok'`;
        await sessionSend('Runtime.evaluate', { expression: seed });
        await sessionSend('Page.navigate', { url: BASE + '/' + page.file + '?shot=' + Date.now() });
        await sleep(1600);
      } else {
        /* the landing page must be captured signed out: clear the storage and
           let the page reload itself, so the cleared state is what renders */
        await sessionSend('Page.navigate', { url: BASE + '/index.html?shot=' + Date.now() });
        await sleep(900);
        await sessionSend('Runtime.evaluate', {
          expression: "localStorage.clear(); location.reload(); 'ok'"
        });
        await sleep(1800);
      }

      const shot = await sessionSend('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      const file = path.join(outDir, `${viewport}-${page.name}.png`);
      await writeFile(file, Buffer.from(shot.data, 'base64'));
      console.log('shot', `${viewport}-${page.name}`);
    }

    /* the create-account tab, captured without a session */
    /* clear the session FIRST, then load the landing page on the sign-up tab:
       signing in redirects away from index.html, so clearing after the
       navigation would leave the previous dashboard on screen. */
    await sessionSend('Page.navigate', { url: BASE + '/index.html?shot=' + Date.now() });
    await sleep(700);
    await sessionSend('Runtime.evaluate', { expression: "localStorage.clear(); 'ok'" });
    await sessionSend('Page.navigate', { url: BASE + '/index.html?tab=signup&shot=' + Date.now() });
    await sleep(1500);
    const shot = await sessionSend('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(path.join(outDir, `${viewport}-index-signup.png`), Buffer.from(shot.data, 'base64'));
    console.log('shot', `${viewport}-index-signup`);
  }

  ws.close();
  chrome.kill();
}

main().catch(err => { console.error(err); process.exit(1); });
