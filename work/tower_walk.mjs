// node work/tower_walk.mjs [base-url] [outdir] — walks the lighthouse tower in the screenshot Chrome (CDP :9333),
// stepping frames: from the keeper's passage in through the doorway, up the spiral stair to the watch room, the
// ladder into the lantern, out of the lantern door onto the gallery, the telescope onto a ship (by day and by
// night), back in, down the ladder and all the way down the stair and out. Checks heights, that he never falls or
// leaves the tower, frame times, and that the telescope's ship is in the middle of the view; saves screenshots.
import { chromium } from 'playwright';
import fs from 'node:fs';
const BASE = (process.argv[2] || 'http://127.0.0.1:8137/').replace(/\/?$/, '/');
const OUT = process.argv[3] || '/tmp/claude-1000/s/075046878036/scratchpad/walk';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }), page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message + ' @ ' + (e.stack || '').split('\n')[1]?.trim()));
page.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.location()?.url || '')) errs.push('console: ' + m.text().slice(0, 200) + ' [' + (m.location()?.url || '') + ']'); });
page.on('requestfailed', (r) => errs.push('failed: ' + r.url()));
page.on('response', (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) errs.push(`http ${r.status()}: ${r.url()}`); });
const results = [];
const check = (name, pass, info = '') => { results.push({ name, pass }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`); };
await page.goto(BASE + '?debugapp&play&frames=2&fixed=0.033&noprewarm&hour=11', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready === true && window.__still === true, null, { timeout: 180000 });
const gpu = await page.evaluate(() => { const gl = window.__app.renderer.getContext(); const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; });
console.log('renderer:', gpu);
await page.evaluate(() => {
  const a = window.__app, lh = a.lighthouse;
  window.__step = (n) => { for (let i = 0; i < n; i++) window.__frame(); };
  window.__tp = (v, yaw) => { const p = a.player; p.pos.set(v.x, v.y, v.z); p.vel?.set?.(0, 0); p.vy = 0; p.swimming = false; p.surface = null; if (yaw != null) p.yaw = yaw; a.cam.target.set(v.x, v.y + 1.55, v.z); };
  window.__tl = () => { const t = lh.towerLocal(a.player.pos); return { u: t.u, r: t.r, h: t.h, y: a.player.pos.y, surf: a.player.surface, shaft: lh.inShaft(a.player.pos), lantern: lh.inLantern(a.player.pos), gallery: lh.onGallery(a.player.pos) }; };
  // walk toward a point given in the tower's frame (angle deg, radius) at his own height
  window.__toward = (u, r, speed = 1.85) => {
    const p = a.player.pos, R = u * Math.PI / 180, w = lh.W(r * Math.cos(R), 0, 3.2 + r * Math.sin(R));
    const dx = w.x - p.x, dz = w.z - p.z, d = Math.hypot(dx, dz) || 1;
    a.player.auto = { dx: dx / d, dz: dz / d, speed };
    return d;
  };
  // round the stair: dir -1 up (the angle falls), +1 down; keeps to radius r
  window.__spiral = async (dir, until, maxFrames, r = 0.92) => {
    const log = []; let maxDrop = 0, prevY = a.player.pos.y, i = 0, frameMs = [];
    for (; i < maxFrames; i++) {
      const t = __tl();
      if (until(t)) break;
      __toward(t.u + dir * 28, r);
      const t0 = performance.now(); window.__frame(); frameMs.push(performance.now() - t0);
      const y = a.player.pos.y; maxDrop = Math.max(maxDrop, prevY - y); prevY = y;
      if (i % 30 === 0) log.push([+t.u.toFixed(0), +t.r.toFixed(2), +t.h.toFixed(2)]);
      if (i % 40 === 0) await new Promise((res) => setTimeout(res, 2));
    }
    a.player.auto = null;
    frameMs.sort((x, y) => x - y);
    return { frames: i, end: __tl(), maxDrop, log, med: frameMs[frameMs.length >> 1], p95: frameMs[Math.floor(frameMs.length * 0.95)] };
  };
  window.__walkTo = async (u, r, maxFrames = 400, tol = 0.12) => {
    let i = 0;
    for (; i < maxFrames; i++) { if (__toward(u, r) < tol) break; window.__frame(); if (i % 40 === 0) await new Promise((res) => setTimeout(res, 2)); }
    a.player.auto = null; window.__step(3);
    return { frames: i, at: __tl() };
  };
  window.__prompt = (text) => { const c = a.activities.candidates().find((c) => c.text === text); if (!c) return { missing: true, have: a.activities.candidates().map((c) => c.text) }; c.go(); return { ok: true }; };
  window.__runTimers = async (frames) => { for (let i = 0; i < frames; i++) { window.__frame(); if (i % 5 === 0) await new Promise((res) => setTimeout(res, 20)); } };
  // until he's free again (a fade's timers run in real time)
  window.__untilFree = async (maxMs = 4000) => { const t0 = performance.now(); while ((a.player.locked || a.activities.active) && performance.now() - t0 < maxMs) { window.__frame(); await new Promise((res) => setTimeout(res, 25)); } return !a.player.locked && !a.activities.active; };
});
const shot = async (name) => { await page.evaluate(() => window.__step(2)); await page.screenshot({ path: `${OUT}/${name}.png` }); };

// 1. from the passage, in through the doorway
await page.evaluate(() => { const a = window.__app, S = a.lighthouse.spots; __tp(a.lighthouse.W(0, 0.465, -0.6), a.lighthouse.yaw); __step(5); });
let r = await page.evaluate(async () => { const w = await __walkTo(-90, 1.05, 300); return w; });
check('in through the doorway', r.at.shaft && Math.abs(r.at.h - 0.45) < 0.05, `u ${r.at.u.toFixed(0)}°, r ${r.at.r.toFixed(2)}, h ${r.at.h.toFixed(2)}, ${r.frames} frames`);
const hint = await page.evaluate(() => document.getElementById('toast')?.textContent || '');
check('the tower greets him', /seventy-one/i.test(hint), hint.slice(0, 80));
await page.evaluate(() => __step(30)); await shot('01_ground_floor');
// 2. up the stair
r = await page.evaluate(async () => __spiral(-1, (t) => t.h > 12.78 + 0.45 - 0.03, 3000));
check('up the stair to the watch room', r.end.h > 13.18 && r.end.h < 13.3, `h ${r.end.h.toFixed(2)} after ${r.frames} frames (${(r.frames * 0.033).toFixed(0)} s), u ${r.end.u.toFixed(0)}`);
check('never fell on the way up', r.maxDrop < 0.25, `largest drop in a frame ${r.maxDrop.toFixed(3)} m`);
console.log('   climb log', JSON.stringify(r.log.filter((_, i) => i % 3 === 0)));
console.log(`   frame cost while climbing: median ${r.med.toFixed(1)} ms, p95 ${r.p95.toFixed(1)} ms`);
// a look back from mid-stair (teleport to tread 35) and the watch room
await shot('03_watch_room');
await page.evaluate(() => { const lh = window.__app.lighthouse, u = -119 - 22.5 * 35, R = u * Math.PI / 180; __tp(lh.W(0.9 * Math.cos(R), 0.45 + 0.18 * 36, 3.2 + 0.9 * Math.sin(R))); __step(40); });
await shot('02_mid_stair');
// does the balustrade hold? walk the landing toward the drop
await page.evaluate(() => { const lh = window.__app.lighthouse, R = 20 * Math.PI / 180; __tp(lh.W(0.9 * Math.cos(R), 13.23, 3.2 + 0.9 * Math.sin(R))); __step(5); });
r = await page.evaluate(async () => { await __walkTo(-60, 0.9, 120); return __tl(); });
check('the balustrade keeps him on the landing', r.h > 13.18, `h ${r.h.toFixed(2)}, u ${r.u.toFixed(0)}`);
// 3. the ladder
await page.evaluate(() => { const S = window.__app.lighthouse.spots; __tp(S.ladderFoot, S.ladderFootYaw); __step(5); });
r = await page.evaluate(async () => { const p = __prompt('Climb the ladder to the lantern'); await __runTimers(30); await __untilFree(25000); return { p, at: __tl(), locked: window.__app.player.locked }; });
check('the ladder up into the lantern', r.p.ok && r.at.lantern && Math.abs(r.at.h - 15.95) < 0.05 && !r.locked, JSON.stringify(r.p.missing ? r.p.have : r.at));
await page.evaluate(() => __step(40)); await shot('04_lantern');
// 4. out of the lantern door onto the gallery
r = await page.evaluate(async () => { await __walkTo(-90, 1.0, 200, 0.1); await __walkTo(-90, 2.15, 200, 0.1); return __tl(); });
check('out through the lantern door onto the gallery', r.gallery && r.r > 1.95 && Math.abs(r.h - 15.95) < 0.05, `r ${r.r.toFixed(2)}, u ${r.u.toFixed(0)}`);
// round the gallery to the telescope (the way round that's open)
r = await page.evaluate(async () => {
  const lh = window.__app.lighthouse, T = lh.telescope, tl = lh.towerLocal(T.stand);
  const u0 = __tl().u, du = ((tl.u - u0 + 540) % 360) - 180, n = Math.ceil(Math.abs(du) / 10);
  for (let k = 1; k <= n; k++) await __walkTo(u0 + (du * k) / n, 2.15, 80, 0.15);
  await __walkTo(tl.u, tl.r, 100, 0.1);
  return { at: __tl(), d: Math.hypot(window.__app.player.pos.x - T.stand.x, window.__app.player.pos.z - T.stand.z) };
});
check('round the gallery to the telescope', r.d < 0.5, `${r.d.toFixed(2)} m from its stand`);
// 5. the telescope, by day
const scope = async (label) => {
  const res = await page.evaluate(async () => {
    const a = window.__app, p = __prompt('Look through the telescope');
    await __runTimers(120);
    const act = a.activities.active?.kind, s = a.ships.inView(a.lighthouse.telescope.pivot)[0];
    const v = s ? a.ships.aim(s, s.pos.clone()) : null, c = a.camera;
    c.updateMatrixWorld(); const ndc = v ? v.clone().project(c) : null;
    return { p, act, fov: c.fov, ship: s?.kind, dist: s ? Math.hypot(s.pos.x - c.position.x, s.pos.z - c.position.z) : null, ndc: ndc ? [ndc.x, ndc.y, ndc.z] : null, toast: document.getElementById('toast')?.textContent };
  });
  check(`telescope (${label}): a ship in the middle of the glass`, res.act === 'telescope' && res.ndc && Math.abs(res.ndc[0]) < 0.25 && Math.abs(res.ndc[1]) < 0.3 && res.ndc[2] < 1,
    `${res.ship} at ${res.dist?.toFixed(0)} m, fov ${res.fov?.toFixed(1)}, ndc ${res.ndc?.map((x) => x.toFixed(2))} — “${(res.toast || '').slice(0, 90)}”`);
  await page.waitForTimeout(900); await shot(`05_scope_${label}`);
  const n = await page.evaluate(async () => { const a = window.__app; a.input.pressed.add('d'); await __runTimers(60); return { s: document.getElementById('toast')?.textContent }; });
  console.log('   next ship:', (n.s || '').slice(0, 100));
  await shot(`06_scope_${label}_next`);
  return page.evaluate(async () => { const a = window.__app; a.input.pressed.add('e'); await __runTimers(40); return { active: a.activities.active?.kind ?? null, locked: a.player.locked }; });
};
r = await scope('day');
check('stepping back from the telescope', !r.active && !r.locked);
// the gallery view of the sea with ships (wide)
await page.evaluate(() => { const a = window.__app, T = a.lighthouse.telescope; a.cam.setShot({ pos: T.eye.clone().setY(T.eye.y + 0.5), look: a.ships.list[0].pos.clone(), fov: 50 }); __step(60); });
await shot('07_gallery_sea_day');
await page.evaluate(() => { window.__app.cam.clearShot(); __step(30); });
// 6. by night
await page.evaluate(() => { const a = window.__app; a.env.skipTo(22.5); __step(60); });
r = await scope('night');
// 7. back in and down
r = await page.evaluate(async () => {
  const lh = window.__app.lighthouse, u0 = __tl().u, du = ((-90 - u0 + 540) % 360) - 180, n = Math.ceil(Math.abs(du) / 10);
  for (let k = 1; k <= n; k++) await __walkTo(u0 + (du * k) / n, 2.15, 80, 0.15);
  await __walkTo(-90, 1.0, 200, 0.1); await __walkTo(-20, 1.0, 200, 0.12);
  const p = __prompt('Climb down the ladder'); await __runTimers(30); const free = await __untilFree(25000);
  return { p, at: __tl(), free };
});
check('down the ladder to the watch room', r.p.ok && r.free && Math.abs(r.at.h - 13.23) < 0.05, JSON.stringify(r.p.missing ? r.p.have : { h: r.at.h.toFixed(2), u: r.at.u.toFixed(0) }));
await page.evaluate(() => __step(30)); await shot('08_watch_room_night');
r = await page.evaluate(async () => { await __walkTo(100, 0.92, 200, 0.15); return __spiral(1, (t) => t.h < 0.5 && t.u > -100 && t.u < -80, 3500); });
check('down the stair to the ground floor', Math.abs(r.end.h - 0.45) < 0.06, `h ${r.end.h.toFixed(2)} after ${r.frames} frames, u ${r.end.u.toFixed(0)}`);
check('never fell on the way down', r.maxDrop < 0.3, `largest drop in a frame ${r.maxDrop.toFixed(3)} m`);
r = await page.evaluate(async () => { await __walkTo(-90, 2.6, 300, 0.15); await __walkTo(-90, 4.0, 200, 0.15); return { tl: __tl(), house: window.__app.lighthouse.inHouse(window.__app.player.pos) }; });
check('out through the doorway into the passage', r.house && !r.tl.shaft, `r ${r.tl.r.toFixed(2)}, h ${r.tl.h.toFixed(2)}`);
await page.evaluate(() => { const a = window.__app; a.env.skipTo(15); __step(30); });
const fin = await page.evaluate(() => { const a = window.__app, p = a.player.pos; return [p.x, p.y, p.z, a.camera.position.x, a.camera.position.y].every(Number.isFinite); });
check('everything finite at the end', fin);
check('no errors', errs.length === 0, errs.join(' | '));
const bad = results.filter((x) => !x.pass).length;
console.log(`\n${results.length - bad}/${results.length} passed`);
await ctx.close();
process.exit(bad ? 1 : 0);
