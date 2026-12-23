// Stills from the live game on the Windows GPU Chrome (CDP on :9333; see the launch line in work/README notes).
// node work/isle.mjs <outdir> <shots.json> [query]
// shots.json: [{ name, setup: "js run once (a, p, T ...)", frames: n, cam: [[x,y,z],[lx,ly,lz],fov] | "js returning that" }]
import { chromium } from 'playwright';
import fs from 'fs';
const [out, shotsFile, q = 'debugapp&play&frames=2&fixed=0.033&noprewarm&hour=18.6'] = process.argv.slice(2);
const shots = JSON.parse(fs.readFileSync(shotsFile, 'utf8'));
const BASE = process.env.BASE || 'http://127.0.0.1:5173';
const browser = await chromium.connectOverCDP(process.env.CDP || 'http://127.0.0.1:9333');
const ctx = await browser.newContext({ viewport: { width: +(process.env.VW || 1600), height: +(process.env.VH || 900) }, deviceScaleFactor: +(process.env.DSF || 1) });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => { errs.push(e.message); console.log('ERR', e.message); });
page.on('response', (r) => { if (r.status() >= 400) console.log('HTTP', r.status(), r.url()); });
page.on('console', (m) => { if (m.type() === 'error' || /warn|ready|no candidate|LOG/.test(m.text())) console.log('console:', m.text().slice(0, 300)); });
const t0 = Date.now();
await page.goto(BASE + '/?' + q, { waitUntil: 'load' });
await page.waitForFunction(() => window.__ready === true && window.__still === true, null, { timeout: 600000 });
console.log('ready in', ((Date.now() - t0) / 1000).toFixed(1), 's');
await page.evaluate(() => {
  const a = window.__app, p = a.player;
  const T = window.__T = {
    reset() { a.activities.active = null; p.locked = false; p.auto = null; a.rig?.stop?.(0); a.cam.clearShot(); a.debugCam = false; a.env.timeScale = 0.0001; },
    stand(x, z, deg = 0) { p.pos.set(x, a.terrain.height(x, z), z); p.yaw = deg * Math.PI / 180; p.vel.set(0, 0); },
    cam(P, L, fov = 50) { a.debugCam = true; a.camera.position.set(P[0], P[1], P[2]); a.camera.lookAt(L[0], L[1], L[2]); a.camera.fov = fov; a.camera.updateProjectionMatrix(); },
    h: (x, z) => a.terrain.height(x, z),
  };
  window.__run = (src) => (0, eval)(`(a, p, T) => { ${src} }`)(a, p, T);
  for (const id of ['hud', 'clock', 'journal', 'prompt', 'toast', 'help', 'hud-buttons', 'fade', 'title', 'loading']) { const e = document.getElementById(id); if (e) e.style.visibility = 'hidden'; }
});
fs.mkdirSync(out, { recursive: true });
for (const s of shots) {
  const res = await page.evaluate(([s]) => {
    const T = window.__T; T.reset();
    let info = null;
    if (s.setup) info = window.__run(s.setup);
    const n = s.frames ?? 4;
    window.__noRender = true; for (let i = 0; i < n; i++) window.__frame(); window.__noRender = false;
    const cam = typeof s.cam === 'string' ? window.__run(s.cam) : s.cam;
    if (cam) T.cam(cam[0], cam[1], cam[2]);
    window.__frame(); window.__frame();
    return { info, img: document.querySelector('canvas').toDataURL('image/jpeg', 0.92).split(',')[1] };
  }, [s]);
  fs.writeFileSync(`${out}/${s.name}.jpg`, Buffer.from(res.img, 'base64'));
  console.log('shot', s.name, res.info ? JSON.stringify(res.info).slice(0, 300) : '');
}
console.log('errors:', errs.length);
await page.close(); await ctx.close();
process.exit(0);
