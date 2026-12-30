// node work/isle_check.mjs [http://127.0.0.1:8137/] : the islet and the lake underfoot (needs a Chrome on CDP port 9333).
// Over the bridge and back, along both rails, the seat, a swim under the arch, the shut lake in winter, the half-shut one.
import { chromium } from 'playwright';
const BASE = (process.argv[2] || 'http://127.0.0.1:8137/').replace(/\/?$/, '/');
const b = await chromium.connectOverCDP('http://127.0.0.1:9333'), c = await b.newContext({ viewport: { width: 960, height: 540 } }), page = await c.newPage(), errs = [];
page.on('pageerror', (e) => errs.push(e.message));
await page.goto(BASE + '?debugapp&play&frames=2&fixed=0.033&noprewarm&hour=15', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready === true && window.__still === true, null, { timeout: 90000 });
const r = await page.evaluate(async () => {
  const a = window.__app, p = a.player, out = [], say = (n, ok, i = '') => out.push([!!ok, n, i]); const { ISLE } = await import('/src/world/layout.js'); const B = ISLE.bridge;
  window.__noRender = true; a.mode = 'play'; const step = (n, go) => { for (let i = 0; i < n; i++) { p.auto = go?.(i) ?? null; window.__frame(); } p.auto = null; };
  const put = (x, z, y) => { p.pos.set(x, y ?? Math.max(a.terrain.height(x, z), a.colliders.surfaceHeight(x, z, 60, 0.4).y), z); p.vy = 0; p.air = false; step(3); };
  const to = (x, z, sp = 2.5) => () => { const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz) || 1; return d < 0.3 ? null : { dx: dx / d, dz: dz / d, speed: sp }; };
  // over the bridge
  put(B.x, B.z0 + 3); let top = -9, low = 9, dive = 0; step(330, (i) => { const q = p.pos; if (q.z < B.z0 && q.z > B.z1) { top = Math.max(top, q.y); low = Math.min(low, q.y); } if (p.swimming) dive++; return to(ISLE.x - 1.5, ISLE.z)(); });
  say('he walks over the bridge to the islet', Math.hypot(p.pos.x - ISLE.x + 1.5, p.pos.z - ISLE.z) < 1 && !dive, `crown of the arch ${top.toFixed(2)} m, lowest ${low.toFixed(2)} m`);
  step(330, to(B.x, B.z0 + 3)); say('and back', Math.abs(p.pos.z - B.z0 - 3) < 0.6);
  // into both rails, hard
  for (const s of [-1, 1]) { put(B.x, (B.z0 + B.z1) / 2); step(90, () => ({ dx: s, dz: 0.25, speed: 5 })); say(`the ${s < 0 ? 'west' : 'east'} rail holds`, Math.abs(p.pos.x - B.x) < B.w / 2 + 0.05 && p.pos.y > 1.2, `${(p.pos.x - B.x).toFixed(2)} m from the middle`); }
  // the seat
  put(ISLE.x - 0.4, ISLE.z + 0.9); let pr = null; for (const [x, z] of [[-0.4, 0.9], [0, 0.6], [-0.8, 0.8], [0.5, 0.8], [0, -0.8], [-1, 0], [1, 0], [0, 1.4]]) { put(ISLE.x + x, ISLE.z + z); pr = a.activities.available?.()?.find?.((o) => /water/i.test(o.text)) || (/by the water/i.test(document.getElementById('prompt-text').textContent) ? { go: null } : null); if (pr) break; }
  say('the log offers a seat', pr, document.getElementById('prompt-text').textContent); if (pr) { for (const t of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(t, { key: 'e', code: 'KeyE', bubbles: true })); step(150); say('he sits by the water', a.activities.active, `${a.activities.active?.kind}, ${Math.hypot(p.pos.x - ISLE.x, p.pos.z - ISLE.z).toFixed(1)} m from the middle`); for (const t of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(t, { key: 'e', code: 'KeyE', bubbles: true })); step(90); }
  // under the arch, swimming
  const zm = (B.z0 + B.z1) / 2; put(B.x + 7, zm, -0.6); step(20); const swim0 = p.swimming || p.swim; let hi = -9; step(260, () => { if (Math.abs(p.pos.x - B.x) < 1) hi = Math.max(hi, p.pos.y); return to(B.x - 7, zm, 1.6)(); });
  say('he swims under the arch', p.pos.x < B.x - 5 && hi < 0.4, `x ${(p.pos.x - B.x).toFixed(1)}, highest ${hi.toFixed(2)}, swimming ${!!swim0}`);
  // winter: the lake carries him
  a.env.season = a.env.seasonBlend = 3; a.env.update(0); a.lake.iceStarted = undefined; step(2); put(10, -165, 0.1); step(60); step(120, () => ({ dx: 1, dz: 0, speed: 2.5 }));
  say('in winter he walks on the lake', !p.swimming && p.pos.y > -0.15 && p.pos.y < 0.3, `y ${p.pos.y.toFixed(2)}`);
  // spring: it opens
  a.env.season = a.env.seasonBlend = 0; a.env.update(0); a.lake.iceStarted = undefined; step(2); put(10, -165, 0.1); step(60); say('and in spring he swims in it', p.pos.y < -0.2, `y ${p.pos.y.toFixed(2)}`);
  window.__noRender = false; return out;
});
for (const [ok, n, i] of r) console.log(ok ? 'ok  ' : 'FAIL', n, i ? ` — ${i}` : ''); console.log(errs.length ? 'errors ' + errs.join(' | ') : 'ok   no errors'); console.log(`${r.filter((q) => q[0]).length} of ${r.length}`);
await c.close(); process.exit(0);
