/**
 * Evaluate an expression inside a page, with the session seeded.
 *
 *   node tools/probe.mjs <path> "<expression>" [role]
 *
 * Prints console errors first, then the expression result. The sign-in
 * session lives in localStorage under "attendify_user" (see assets/js/auth.js).
 */
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';

const BASE = 'http://localhost:8081';
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const SESSION_KEY = 'attendify_user';

const pagePath = process.argv[2] || 'index.html';
const expression = process.argv[3] || 'document.title';
const role = process.argv[4] || '';

const ACCOUNTS = {
  student: { studentId: 'STU001', name: 'Lee Zheng Shen', role: 'STUDENT', fingerprintId: 'FP-STU001-VERIFIED', fingerprintRegistered: true },
  lecturer: { studentId: 'LEC001', name: 'Dr. Tan Wei Ming', role: 'LECTURER', fingerprintId: 'FP-LEC001-VERIFIED', fingerprintRegistered: true },
  admin: { studentId: 'ADM001', name: 'System Admin', role: 'ADMIN', fingerprintId: 'FP-ADM001-VERIFIED', fingerprintRegistered: true }
};

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
  const userDataDir = path.join(tmpdir(), 'dsh-probe-' + Date.now());
  const chrome = spawn(CHROME, [
    '--headless=new', '--remote-debugging-port=9334', '--user-data-dir=' + userDataDir,
    '--no-first-run', '--no-default-browser-check', '--disable-gpu', 'about:blank'
  ], { stdio: 'ignore' });

  let target;
  for (let i = 0; i < 80; i++) {
    try {
      const res = await fetch('http://127.0.0.1:9334/json/version');
      const info = await res.json();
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
  const errors = [];
  ws.onmessage = ev => {
    const msg = JSON.parse(ev.data);
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      errors.push((d.exception && d.exception.description) || d.text);
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      errors.push(msg.params.args.map(a => a.value || a.description).join(' '));
    }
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
  const attached = await send('Target.attachToTarget', { targetId, flatten: true });
  const sid = attached.sessionId;

  await send('Page.enable', {}, sid);
  await send('Runtime.enable', {}, sid);

  await send('Page.navigate', { url: BASE + '/index.html' }, sid);
  await sleep(700);
  const seed = role
    ? `localStorage.setItem(${JSON.stringify(SESSION_KEY)}, ${JSON.stringify(JSON.stringify(ACCOUNTS[role]))}); 'ok'`
    : `localStorage.clear(); 'ok'`;
  await send('Runtime.evaluate', { expression: seed }, sid);

  await send('Page.navigate', { url: BASE + '/' + pagePath }, sid);
  await sleep(2200);

  const result = await send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true
  }, sid);

  console.log('URL:', BASE + '/' + pagePath);
  if (errors.length) {
    console.log('--- console errors ---');
    errors.forEach(e => console.log(e));
  } else {
    console.log('--- no console errors ---');
  }
  console.log('--- result ---');
  console.log(JSON.stringify(result.result.value, null, 2));

  ws.close();
  chrome.kill();
}

main().catch(err => { console.error(err); process.exit(1); });
