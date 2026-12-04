/**
 * Drive the create-account form through headless Chrome and screenshot the
 * result, so the sign-up path is verified in the browser and not only by curl.
 *
 *   node tools/signup-shot.mjs <outDir>
 *
 * It removes any previous "S20230518" account first (via the API) so the run
 * can be repeated, then fills the form, submits it and captures the panel.
 */
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const BASE = 'http://localhost:8081';
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const outDir = path.resolve(process.argv[2] || 'shots');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const ACCOUNT = {
  role: 'STUDENT',
  name: 'Nurul Izzah Binti Rahman',
  email: 'nurul.izzah@student.kdu.edu.my',
  studentId: 'S20230518',
  password: 'Campus2026',
  programme: 'BSc (Hons) Computer Science',
  yearOfStudy: '1',
  intake: 'Jan 2025',
  phone: '+60 12-345 6789'
};

async function main() {
  await mkdir(outDir, { recursive: true });

  /* start from a clean slate */
  await fetch(BASE + '/api/users/' + ACCOUNT.studentId, { method: 'DELETE' }).catch(() => {});

  const chrome = spawn(CHROME, [
    '--headless=new', '--remote-debugging-port=9335',
    '--user-data-dir=' + path.join(tmpdir(), 'dsh-signup-' + Date.now()),
    '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars', 'about:blank'
  ], { stdio: 'ignore' });

  let target;
  for (let i = 0; i < 80; i++) {
    try {
      const info = await (await fetch('http://127.0.0.1:9335/json/version')).json();
      target = info.webSocketDebuggerUrl;
      if (target) break;
    } catch (e) { /* wait */ }
    await sleep(250);
  }
  if (!target) throw new Error('Chrome did not start');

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
  const send = (method, params, sessionId) => new Promise((resolve, reject) => {
    const msgId = ++id;
    pending.set(msgId, { resolve, reject });
    ws.send(JSON.stringify({ id: msgId, sessionId, method, params: params || {} }));
  });

  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId: sid } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Page.enable', {}, sid);
  await send('Runtime.enable', {}, sid);
  await send('Emulation.setDeviceMetricsOverride',
    { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false }, sid);

  await send('Page.navigate', { url: BASE + '/index.html' }, sid);
  await sleep(700);
  await send('Runtime.evaluate', { expression: "localStorage.clear(); 'ok'" }, sid);
  await send('Page.navigate', { url: BASE + '/index.html?tab=signup' }, sid);
  await sleep(1400);

  const fill = `(function () {
    var set = function (id, value) {
      var el = document.getElementById(id);
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    set('su-name', ${JSON.stringify(ACCOUNT.name)});
    set('su-email', ${JSON.stringify(ACCOUNT.email)});
    set('su-id', ${JSON.stringify(ACCOUNT.studentId)});
    set('su-programme', ${JSON.stringify(ACCOUNT.programme)});
    set('su-year', ${JSON.stringify(ACCOUNT.yearOfStudy)});
    set('su-intake', ${JSON.stringify(ACCOUNT.intake)});
    set('su-phone', ${JSON.stringify(ACCOUNT.phone)});
    set('su-password', ${JSON.stringify(ACCOUNT.password)});
    set('su-confirm', ${JSON.stringify(ACCOUNT.password)});
    document.getElementById('signup-submit').click();
    return 'submitted';
  })()`;
  await send('Runtime.evaluate', { expression: fill }, sid);
  await sleep(2500);

  const state = await send('Runtime.evaluate', {
    expression: `({
      successVisible: !document.getElementById('signup-success').hidden,
      formVisible: !document.getElementById('signup-form').hidden,
      alert: (document.getElementById('signup-error').textContent || '').trim(),
      summary: document.getElementById('success-summary').innerText
    })`,
    returnByValue: true
  }, sid);

  console.log('state:', JSON.stringify(state.result.value, null, 2));

  /* scroll to the top of the success panel before capturing it */
  await send('Runtime.evaluate', {
    expression: "document.getElementById('signup-success').scrollIntoView({block:'center'}); 'ok'"
  }, sid);
  await sleep(500);

  const shot = await send('Page.captureScreenshot', { format: 'png' }, sid);
  await writeFile(path.join(outDir, 'desktop-signup-success.png'), Buffer.from(shot.data, 'base64'));
  console.log('shot desktop-signup-success');

  ws.close();
  chrome.kill();
}

main().catch(err => { console.error(err); process.exit(1); });
