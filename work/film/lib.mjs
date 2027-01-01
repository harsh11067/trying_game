// Opens the page for filming (its own tab, its own size) and films shots: every frame drawn, one after another, straight into ffmpeg.
import { chromium } from '/home/hash/game/node_modules/playwright/index.mjs';
import fs from 'node:fs'; import http from 'node:http'; import { spawn } from 'node:child_process';
export const FF = '/home/hash/.local/ffmpeg7/ffmpeg-7.0.2-amd64-static/ffmpeg', FPS = 30, HERE = new URL('.', import.meta.url).pathname, BASE = process.env.BASE || 'http://127.0.0.1:8137/';
export async function open({ w = 1920, h = 1080, pr = 1, port = 8139 } = {}) {
  const b = await chromium.connectOverCDP('http://127.0.0.1:9333'), ctx = b.contexts()[0]; for (const p of ctx.pages()) if (/debugapp/.test(p.url())) await p.close().catch(() => {});      // one world at a time in the card's memory
  const page = await ctx.newPage(); await page.setViewportSize({ width: w, height: h }); const said = new Set(); page.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 300), (e.stack || '').split('\n').slice(1, 3).join(' '))); page.on('console', (m) => { const k = m.text().slice(0, 140); if (said.has(k) || /X3577|X4000|X3595|powerPreference|404|AudioContext/.test(k) || !(['error', 'warning'].includes(m.type()) || /^(no candidate|film:)/.test(k))) return; said.add(k); console.log(m.type(), m.text().slice(0, 400)); });
  await page.goto(`${BASE}?debugapp&play&film&frames=2&fixed=${(1 / FPS).toFixed(6)}&noprewarm&hour=17&pr=${pr}`, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__ready === true && window.__still === true, null, { timeout: 170000 }); await page.waitForFunction(() => !window.__app.rig || window.__app.rig.hasClips, null, { timeout: 60000 }).catch(() => {});
  await page.evaluate(fs.readFileSync(HERE + 'page.js', 'utf8'));
  const waits = new Map(), srv = http.createServer((q, r) => { r.setHeader('Access-Control-Allow-Origin', '*'); r.setHeader('Access-Control-Allow-Headers', '*'); if (q.method !== 'POST') return r.end(); const c = []; q.on('data', (d) => c.push(d)); q.on('end', () => { r.end('ok'); waits.get(q.url)?.(Buffer.concat(c)); waits.delete(q.url); }); }); await new Promise((ok) => srv.listen(port, '127.0.0.1', ok));
  const P = { page, b, srv, w, h, pr, port, waits, close: async () => { srv.close(); await page.close(); } };
  return P;
}
const src = (f) => (f ? f.toString() : 'null');
// set a shot up: its sky, its actors, and a second or two for everything to settle
export const ready = (P, s, v) => P.page.evaluate(async ({ s, v }) => {
  const K = window.K; K.time = null; K.ts = 0; K.v = v; K.S = {}; K.reset(); K.see(true); const f = (x) => (0, eval)('(' + x + ')'); K.cur = { setup: f(s.setup), cam: f(s.cam), tick: f(s.tick), dur: s.dur };
  if (s.sky) K.sky(...s.sky); window.__noRender = true; if (K.cur.cam) { try { K.cur.cam(K, 0, 0); } catch (e) {} window.__frame(); } window.__noRender = false; A.debugCam = false; await K.cur.setup?.(K); K.hold();
  for (const r of [A.treehouse, A.factory, A.khata, A.lighthouse]) if (r) r.insideW = 0; if (K.cur.cam) K.cur.cam(K, 0, 0); for (const r of [A.treehouse, A.factory, A.khata, A.lighthouse]) if (r?.isInside) r.insideW = r.isInside(A.camera.position) ? 1 : 0; A.shadeEye = 0; A.film.hasPrev = false; window.__log.ev = []; window.__log.env = []; K.n = 0;
}, { s: { sky: s.sky, dur: s.dur, setup: src(s.setup), cam: src(s.cam), tick: src(s.tick) }, v });
// one frame: camera, world, picture. Returns when drawn; the jpeg follows on its own
const DRAW = async ({ n, N, name, port, q, pic }) => {
  const K = window.K, c = K.cur, t = n / 30, u = N > 1 ? n / (N - 1) : 0; K.time = t; K.hold(); c.tick?.(K, u, t); if (c.cam) c.cam(K, u, t); if (!pic) window.__noRender = true; window.__frame(); window.__noRender = false; if (n % 3 === 0) K.hear();
  if (!pic) return 0; const cv = document.querySelector('canvas'); const b = new Promise((ok) => cv.toBlob(ok, 'image/jpeg', q)); window.__sent = (window.__sent || []).filter((x) => !x.done); const job = { done: false }; job.p = b.then((bl) => fetch(`http://127.0.0.1:${port}/${name}/${n}`, { method: 'POST', body: bl })).then(() => { job.done = true; }); window.__sent.push(job); if (window.__sent.length > 4) await window.__sent[0].p; return 1;
};
const warm = (P, k = 3) => P.page.evaluate(async (k) => { const K = window.K; A.sky.map?.flush?.(); for (let i = 0; i < k; i++) { K.hold(); if (K.cur.cam) K.cur.cam(K, 0, 0); window.__frame(); await new Promise((r) => setTimeout(r, 30)); } window.__log.ev = []; window.__log.env = []; }, k);
// stills at chosen moments: frames between them are run but not drawn
export async function stills(P, s, v, at, file) {
  await ready(P, s, v); await warm(P, 8); const N = Math.round(s.dur * FPS), want = at.map((u) => Math.min(N - 1, Math.round(u * (N - 1)))); let n = 0; for (const [i, m] of want.entries()) {
    const buf = new Promise((ok) => P.waits.set(`/${s.name}/${m}`, ok)); await P.page.evaluate(async ({ n, m, N, name, port, D }) => { const f = (0, eval)('(' + D + ')'); for (let k = n; k < m - 2; k++) { await f({ n: k, N, name, port, q: 0.95, pic: false }); } for (let k = Math.max(n, m - 2); k < m; k++) { const K = window.K; K.time = k / 30; K.hold(); K.cur.tick?.(K, k / (N - 1), k / 30); K.cur.cam?.(K, k / (N - 1), k / 30); window.__frame(); await new Promise((r) => setTimeout(r, 15)); } await f({ n: m, N, name, port, q: 0.95, pic: true }); }, { n, m, N, name: s.name, port: P.port, D: DRAW.toString() }); n = m + 1; fs.writeFileSync(file(i), await buf);
  }
}
export async function shoot(P, s, v, out, size = `${P.w}:${P.h}`) {
  await ready(P, s, v); await warm(P, 24); const N = Math.round(s.dur * FPS), enc = spawn(FF, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(FPS), '-i', '-', '-vf', `scale=${size}:flags=lanczos:in_range=full:out_range=tv,format=yuv420p`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '10', '-r', String(FPS), '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', out + '.part.mp4'], { stdio: ['pipe', 'inherit', 'inherit'] }), done = new Promise((ok) => enc.on('close', ok));
  const bufs = Array.from({ length: N }, (_, n) => new Promise((ok) => P.waits.set(`/${s.name}/${n}`, ok))), t0 = Date.now(); const feed = (async () => { for (let n = 0; n < N; n++) { const b = await bufs[n]; bufs[n] = null; if (!enc.stdin.write(b)) await new Promise((r) => enc.stdin.once('drain', r)); } enc.stdin.end(); })();
  for (let n = 0; n < N; n += 15) await P.page.evaluate(async ({ n, m, N, name, port, D }) => { const f = (0, eval)('(' + D + ')'); for (let k = n; k < m; k++) await f({ n: k, N, name, port, q: 0.96, pic: true }); await Promise.all(window.__sent.map((x) => x.p)); }, { n, m: Math.min(N, n + 15), N, name: s.name, port: P.port, D: DRAW.toString() });
  await feed; await done; fs.renameSync(out + '.part.mp4', out + '.mp4'); fs.writeFileSync(out + '.json', JSON.stringify({ dur: s.dur, log: await P.page.evaluate(() => window.__log) })); console.log(s.name, N, 'frames', ((Date.now() - t0) / 1000).toFixed(0) + ' s');
}
