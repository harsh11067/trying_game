// node work/factory_check.mjs outdir [hour] [only] — one page load, then the lantern works and the ridge trail:
// the hall from the lane, inside with the machines running, the lantern bench, the trailhead, the hike, the
// lookout on the summit, the campfire and the stars. Steps the game without drawing and draws once per shot.
import { chromium } from 'playwright';
const [out = '.', hour = '17.6', only = ''] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell', env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/chromelibs/root/usr/lib/x86_64-linux-gnu' }, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +(process.env.W || 640), height: +(process.env.H || 360) } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning' || /^\[chk\]/.test(m.text())) logs.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
const t0 = Date.now();
await page.goto(`${process.env.BASE || 'http://127.0.0.1:5173'}/?debugapp&play&frames=2&fixed=0.0333&noprewarm&hour=${hour}`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__ready === true && window.__still === true, null, { timeout: 900000 });
await page.waitForFunction(() => !window.__app.rig || window.__app.rig.hasClips, null, { timeout: 300000 }).catch(() => logs.push('rig clips not ready'));
console.log('loaded in', ((Date.now() - t0) / 1000).toFixed(0), 's');

async function scene(name, setup, n) {
  if (only && !only.split(',').includes(name)) return;
  const st = await page.evaluate(([src, n]) => {
    const a = window.__app, fa = a.factory, tr = a.trail, p = a.player;
    (0, eval)(`(a, fa, tr, p) => { ${src} }`)(a, fa, tr, p);
    window.__noRender = true; for (let i = 0; i < n; i++) window.__frame(); window.__noRender = false; window.__frame();
    const f = (v) => [v.x, v.y, v.z].map((x) => +x.toFixed(2));
    return { pos: f(p.pos), floor: +fa.floorY.toFixed(2), inF: +fa.insideW.toFixed(2), spin: +fa.spin.toFixed(2), act: a.activities.active?.kind || a.activities.active?.label || null, mode: p.w.mode,
      prompt: a.activities.prompt?.text || null, hour: +a.env.hour.toFixed(2), j: { l: a.activities.journal.lanterns, s: a.activities.journal.summits }, fire: tr.fire.lit, cam: f(a.camera.position) };
  }, [setup, n]);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/${name}.png`, timeout: 600000 });
  console.log(name.padEnd(10), JSON.stringify(st));
}
// stand at a world point (y from the ground or a surface), facing a compass yaw (deg; 0 = +z/south, 180 = north)
const reset = `a.activities.active = null; p.locked = false; p.auto = null; a.rig?.stop(0); a.cam.clearShot(); a.debugCam = false; a.env.timeScale = 1;`;
const place = (x, z, faceDeg, y = null) => `${reset} p.pos.set(${x}, ${y ?? `a.terrain.height(${x}, ${z})`}, ${z}); p.yaw = ${faceDeg} * Math.PI / 180; p.vel.set(0, 0); a.cam.yaw = p.yaw + Math.PI; a.cam.target.copy(p.pos); a.cam.occl = 6;`;
const placeF = (lx, lz, faceDeg) => `${reset} p.pos.copy(fa.toWorld(${lx}, ${lz})); p.yaw = ${faceDeg} * Math.PI / 180; p.vel.set(0, 0); a.cam.yaw = p.yaw + Math.PI; a.cam.target.copy(p.pos); a.cam.occl = 6;`;
const look = (c, t, fov = 55) => `a.debugCam = true; a.camera.position.set(${c}); a.camera.lookAt(${t}); a.camera.fov = ${fov}; a.camera.updateProjectionMatrix();`;
const prompt = `a.activities.update(0, a.input); const pr = a.activities.prompt; console.log('[chk] prompt', pr?.text); pr?.go();`;

// the works from the lane, then from the yard behind; inside standing still, then with the machines running
await scene('lane', `${place(150, -45, 180)} ${look('143, 6.5, -40', '150, 4.5, -66', 50)}`, 30);
await scene('back', `${place(150, -45, 180)} ${look('168, 7, -82', '148, 4, -66', 55)}`, 2);
await scene('door', placeF(-3.0, 8.6, 180), 60);
await scene('hall', placeF(-3.0, 4.0, 160), 60);
await scene('lever', `${placeF(5.0, -1.1, 180)} ${prompt}`, 120);
await scene('running', `${placeF(0.5, 3.6, 200)}`, 200);
await scene('engine', `const c = fa.toWorld(3.6, 0.6, 2.6), t = fa.toWorld(6.8, -2.2, 1.4); a.debugCam = true; a.camera.position.copy(c); a.camera.lookAt(t);`, 30);
await scene('press', `const c = fa.toWorld(-3.2, 3.0, 2.4), t = fa.toWorld(-1.2, 0.5, 1.0); a.debugCam = true; a.camera.position.copy(c); a.camera.lookAt(t);`, 20);
await scene('racks', `const c = fa.toWorld(-2.5, 1.2, 2.2), t = fa.toWorld(-5.5, -5.0, 1.8); a.debugCam = true; a.camera.position.copy(c); a.camera.lookAt(t);`, 2);
await scene('clock', `const c = fa.toWorld(6.6, 0.4, 3.1), t = fa.toWorld(9.0, 0, 3.3); a.debugCam = true; a.camera.position.copy(c); a.camera.lookAt(t); a.camera.fov = 40; a.camera.updateProjectionMatrix();`, 2);
await scene('bench', `${placeF(1.4, -0.1, 180)} ${prompt}`, 200);
await scene('lantern', '', 300);
// the ridge trail
await scene('trailhead', `${place(214.6, -152.5, 190)} ${prompt}`, 3);
await scene('hike1', '', 600);
await scene('hike2', '', 1500);
await scene('summit', `${place(45.1, -319.3, 180)}`, 40);
await scene('pavilion', `${place(45.1, -317, 180)} ${look('40, 46, -312', '46, 43, -324', 55)}`, 2);
await scene('view', `${place(45.1, -319.3, 180)} p.pos.copy(tr.spots.view.approach); ${prompt}`, 120);
await scene('scope', `${place(45.1, -319.3, 180)} a.env.hour = 16.5; p.pos.copy(tr.spots.scope.stand); ${prompt}`, 60);
await scene('vista', `${place(45.1, -319.3, 180)} a.env.hour = 16.6; ${look('45.6, 45.2, -323.5', '30, 20, -250', 60)}`, 4);
await scene('fire', `${place(45.1, -319.3, 0)} p.pos.copy(tr.fire.pos).add(new p.pos.constructor(1.6, 0, 0)); p.pos.y = a.terrain.height(p.pos.x, p.pos.z); a.env.hour = 21.5; ${prompt}`, 120);
await scene('stars', `${place(43, -316, 0)} a.env.hour = 22.5; a.activities.update(0, a.input); const c = a.activities.candidates().find((o) => /stars/.test(o.text)); console.log('[chk] stars', !!c); c?.go();`, 200);
console.log(logs.slice(0, 40).join('\n'));
await browser.close();
