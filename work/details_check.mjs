// node work/details_check.mjs [http://127.0.0.1:8137/] : small things that were once wrong and should stay right (needs a Chrome on CDP port 9333).
// The splash when he falls or dives in, no boot above the water, gulls with their feet on rock, fruit at its real size on its twig, the vase through the year.
import { chromium } from 'playwright';
const BASE = (process.argv[2] || 'http://127.0.0.1:8137/').replace(/\/?$/, '/');
const b = await chromium.connectOverCDP('http://127.0.0.1:9333'), c = await b.newContext({ viewport: { width: 960, height: 540 } }), page = await c.newPage(), errs = [];
page.on('pageerror', (e) => errs.push(e.message));
await page.goto(BASE + '?debugapp&play&frames=2&fixed=0.033&noprewarm&hour=15', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready === true && window.__still === true, null, { timeout: 90000 });
const r = await page.evaluate(async () => {
  const a = window.__app, p = a.player, T = a.THREE, out = [], say = (n, ok, i = '') => out.push([!!ok, n, i]), v = new T.Vector3(); window.__noRender = true; a.mode = 'play';
  const step = (n, f) => { for (let i = 0; i < n; i++) { window.__frame(); f?.(i); } }, y = (o) => v.setFromMatrixPosition(o.matrixWorld).y;
  // off the end of the jetty, from a height
  const D = a.village.dockEnd; let hits = []; const was = a.splash.at.bind(a.splash); a.splash.at = (...q) => { hits.push(q); return was(...q); };
  p.placeAt(new T.Vector3(D.x, D.y, D.z), Math.PI); step(5); p.pos.set(D.x, 4, D.z - 8); p.vy = 0; step(70); say('falling into deep water throws up a splash', hits.length && p.swimming, hits.map((q) => q.slice(0, 4).map((n) => +n.toFixed(2)).join(' ')).join(' | '));
  const B = a.rig.rt.bones; let foot = -9, head = 9; step(120, () => { foot = Math.max(foot, y(B.ankleL), y(B.ankleR)); head = Math.min(head, y(B.head)); }); say('afloat, no boot breaks the surface and his head stays out', foot < 0.1 && head > 0, `ankle at most ${foot.toFixed(2)}, head at least ${head.toFixed(2)}`);
  // dive
  hits = []; p.swimming = false; p.placeAt(new T.Vector3(D.x, D.y, D.z + 0.6), Math.PI); step(8); const d = a.activities.candidates().find((o) => /^Dive/.test(o.text)); d?.run?.() ?? d?.go?.(); step(150); say('the dive: one splash going in, a small one coming up, and he swims on', hits.length === 2 && hits[1][3] < hits[0][3] && p.swimming, `${hits.length} splashes, ${hits.map((q) => q[3].toFixed(2)).join(' then ')}`);
  // a dive cut short by being put somewhere else must not leave him swimming on dry land
  p.swimming = false; p.placeAt(new T.Vector3(D.x, D.y, D.z + 0.6), Math.PI); step(8); const d2 = a.activities.candidates().find((o) => /^Dive/.test(o.text)); d2?.run?.() ?? d2?.go?.(); let n2 = 0; while (!p.under && n2++ < 120) step(1); const was2 = p.under; a.activities.active = null; p.locked = false; p.placeAt(new T.Vector3(-30, a.terrain.height(-30, 104), 104), 0); step(60);
  say('a dive cut short leaves him standing, not swimming', was2 && !p.under && !p.swimming && !/swim/.test(a.rig.name || '') && y(B.head) - p.pos.y > 1.4, `head ${(y(B.head) - p.pos.y).toFixed(2)} m over his feet`);
  // gulls
  const ray = new T.Raycaster(), dn = new T.Vector3(0, -1, 0), gap = a.shore.gulls.filter((g) => g.userData.stand).map((g) => { ray.set(g.position, dn); return Math.min(...a.shore.stacks.map((s) => ray.intersectObject(s.mesh, false)[0]?.distance ?? 9)); });
  say('every standing gull has rock under its feet', gap.length >= 6 && gap.every((q) => Math.abs(q - 0.185) < 0.02), gap.map((q) => q.toFixed(2)).join(' '));
  // fruit
  a.orchard.fruitMesh.geometry.computeBoundingBox(); const fw = a.orchard.fruitMesh.geometry.boundingBox, far = Math.max(...a.orchard.trees.flatMap((t) => t.fruits.map((f) => Math.min(...t.obj.tips.map((q) => q.p.clone().applyMatrix4(t.obj.group.matrixWorld).distanceTo(f.hang))))));
  say('fruit is fruit-sized and hangs close to a twig', fw.max.x - fw.min.x < 0.17 && far < 0.55, `${((fw.max.x - fw.min.x) * 100).toFixed(0)} cm across, at most ${far.toFixed(2)} m from a twig`);
  // the vase in each season, changed while he is out
  const seen = []; p.placeAt(new T.Vector3(-30, a.terrain.height(-30, 104), 104), 0); for (const s of [0, 1, 2, 3]) { Object.assign(a.env, { season: s, seasonBlend: s, snowCover: s === 3 ? 1 : 0 }); a.env.update(0); a.env.snowCover = s === 3 ? 1 : 0; step(60); seen.push(a.treehouse.vase.map((o) => +o.visible).join('')); }
  say('the vase holds what is in season', seen.join() === '1000,0100,0010,0001', seen.join(' '));
  // a rowing boat draws a low wake: once it piled up into a hill of water that bent every reflection
  Object.assign(a.env, { season: 1, seasonBlend: 1, snowCover: 0 }); const bt = a.boats.list[1]; p.placeAt(new T.Vector3(bt.x, 1, bt.z), 0); step(5); a.boats.board(bt); step(80); Object.assign(bt, { x: 60, z: -166, yaw: -1.5, v: 2 }); const key = (t) => dispatchEvent(new KeyboardEvent(t, { key: 'w', code: 'KeyW', bubbles: true })); key('keydown'); step(200); key('keyup');
  const R = a.lake.rip, N = 384, px = new Uint16Array(N * N * 4); a.renderer.readRenderTargetPixels(R.a, 0, 0, N, N, px); let hi = 0; for (let i = 0; i < px.length; i += 4) hi = Math.max(hi, Math.abs(T.DataUtils.fromHalfFloat(px[i])));
  say('a rowing boat leaves a wake, and a low one', bt.v > 1.5 && hi > 0.02 && hi < 0.13, `${(hi * 100).toFixed(0)} cm at ${bt.v.toFixed(1)} m/s`);
  window.__noRender = false; return out;
});
for (const [ok, n, i] of r) console.log(ok ? 'ok  ' : 'FAIL', n, i ? ` — ${i}` : ''); console.log(errs.length ? 'FAIL errors ' + errs.join(' | ') : 'ok   no errors'); console.log(`${r.filter((q) => q[0]).length} of ${r.length}`);
await c.close(); process.exit(0);
