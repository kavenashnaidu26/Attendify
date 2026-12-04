/* Drives the check-in flow end to end against the running backend and
   screenshots each step. Usage: node tools/flow.mjs <outDir> [width] [height] */
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const OUT = process.argv[2] || "shots/flow";
const W = Number(process.argv[3] || 1440);
const H = Number(process.argv[4] || 1000);
const BASE = "http://127.0.0.1:8081";
const CDP = "http://127.0.0.1:9333";

mkdirSync(OUT, { recursive: true });

const json = (p) => fetch(CDP + p).then((r) => r.json());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* Chrome is started here so the script works on its own, and so the debug
   port is free the next time it runs. */
const chrome = spawn("C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", [
  "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
  "--no-default-browser-check", "--remote-debugging-port=9333",
  "--user-data-dir=" + join(tmpdir(), "attendify-flow-" + Date.now()),
  "about:blank",
], { stdio: "ignore" });

let version = null;
for (let i = 0; i < 80; i++) {
  try { version = await json("/json/version"); break; }
  catch { await sleep(250); }
}
if (!version) { chrome.kill(); throw new Error("Chrome did not expose the debugging port"); }
const ws = new WebSocket(version.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

let id = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
  }
};

function send(method, params = {}, sessionId) {
  const mid = ++id;
  return new Promise((resolve, reject) => {
    pending.set(mid, { resolve, reject });
    ws.send(JSON.stringify({ id: mid, method, params, sessionId }));
  });
}

async function evaluate(sessionId, expression) {
  const r = await send("Runtime.evaluate",
    { expression, awaitPromise: true, returnByValue: true }, sessionId);
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails.exception));
  return r.result.value;
}

async function shot(sessionId, name) {
  await evaluate(sessionId, "window.scrollTo(0, 0)");
  await sleep(200);
  const r = await send("Page.captureScreenshot", { format: "png" }, sessionId);
  writeFileSync(join(OUT, name + ".png"), Buffer.from(r.data, "base64"));
  console.log("shot", name);
}

const { targetId } = await send("Target.createTarget", { url: "about:blank" });
const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
await send("Page.enable", {}, sessionId);
await send("Emulation.setDeviceMetricsOverride",
  { width: W, height: H, deviceScaleFactor: 1, mobile: false }, sessionId);

async function goto(url) {
  await send("Page.navigate", { url }, sessionId);
  await sleep(1200);
}

/* ---- 1. a session must be open for the geofence check to pass ---- */
await goto(BASE + "/index.html");
const start = await evaluate(sessionId, `(async () => {
  /* close whatever is still running so the flow always starts clean */
  const active = await fetch('/api/sessions/active/LEC001');
  if (active.ok) {
    const s = await active.json();
    await fetch('/api/sessions/' + s.id + '/end', {method:'POST'}).catch(()=>{});
  }
  const r = await fetch('/api/sessions/start', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({lecturerId:'LEC001', classroomId:1})
  });
  const body = await r.json().catch(()=>null);
  return {status:r.status, body};
})()`);
console.log("session start:", JSON.stringify(start));

/* ---- 2. sign in as the student and open the check-in page ---- */
await goto(BASE + "/index.html");
await evaluate(sessionId, `localStorage.setItem('attendify_user', JSON.stringify({
  studentId:'STU001', name:'Lee Zheng Shen', role:'STUDENT',
  fingerprintId:'FP-STU001-VERIFIED', fingerprintRegistered:true }))`);
await goto(BASE + "/student/attendance.html");
await shot(sessionId, "1-before-location");

await evaluate(sessionId, "document.getElementById('btn-locate').click()");
await sleep(2600);
await shot(sessionId, "2-location-verified");

await evaluate(sessionId, "document.querySelectorAll('.method-card')[1].click()");
await sleep(200);
await evaluate(sessionId, "document.getElementById('btn-verify').click()");
await sleep(2600);
await shot(sessionId, "3-recorded");

const state = await evaluate(sessionId, `({
  banner: (document.getElementById('locate-note')||{}).textContent,
  room: (document.getElementById('loc-room')||{}).textContent,
  distance: (document.getElementById('loc-distance')||{}).textContent,
  resultHidden: (document.getElementById('result-card')||{}).hidden,
  resultRoom: (document.getElementById('result-room')||{}).textContent,
  status: (document.getElementById('result-status')||{}).textContent
})`);
console.log("state:", JSON.stringify(state));

/* ---- 3. duplicate attempt, to prove the server guard is surfaced ---- */
await evaluate(sessionId, "document.getElementById('btn-again') && document.getElementById('btn-again').click()");
await sleep(400);
await evaluate(sessionId, "document.getElementById('btn-locate').click()");
await sleep(2400);
await evaluate(sessionId, "document.querySelectorAll('.method-card')[1].click()");
await sleep(150);
await evaluate(sessionId, "document.getElementById('btn-verify').click()");
await sleep(2400);
await shot(sessionId, "4-duplicate-rejected");

const dup = await evaluate(sessionId, "document.getElementById('scan-status').textContent");
console.log("duplicate message:", dup);

await send("Target.closeTarget", { targetId });
ws.close();

chrome.kill();
