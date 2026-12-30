// node work/shot.mjs outdir name=x,y,z,tx,ty,tz[,hour[,season[,rain]]] … — stills of the running dev build from my own
// screenshot Chrome (CDP :9333). y and ty are metres above the ground (or the water). Env: KH=1 (coordinates in the frame of
// grandma's house), BASE, FRAMES (steps before
// each still), Q (extra URL parameters), JS (evaluated once the world is up), FOCUS=x,z (where the player stands).
import { chromium } from 'playwright';
import fs from 'node:fs';
const [out, ...views] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const BASE = process.env.BASE || 'http://127.0.0.1:8137/', FR = +(process.env.FRAMES || 14);
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
// one warm page is kept between runs (a load takes half a minute); RELOAD=1 loads afresh, SHADER=1 only swaps in
// the current water shader
let ctx = browser.contexts().find((c) => c.pages().some((p) => /debugapp&warm/.test(p.url()))), page = ctx?.pages().find((p) => /debugapp&warm/.test(p.url()));
const fresh = !page || process.env.RELOAD;
if (!page) { ctx = browser.contexts()[0]; page = await ctx.newPage(); }
await page.setViewportSize({ width: 1280, height: 720 });
page.on('pageerror', (e) => console.log('pageerror', e.message, (e.stack || '').split('\n').slice(1, 3).join(' ')));
const said = new Set(); page.on('console', (m) => { const k = m.text().slice(0, 90); if (said.has(k)) return; said.add(k); if (['error', 'warning'].includes(m.type()) && !/X3577|X4000|X3595|powerPreference|404/.test(m.text())) console.log(m.type(), m.text().slice(0, 900)); });
if (fresh) await page.goto(BASE + '?debugapp&warm&play&frames=2&fixed=0.033&noprewarm&hour=15' + (process.env.Q || ''), { waitUntil: 'domcontentloaded' });
// a script that breaks while the world is building never gets ready: say so at once
await Promise.race([page.waitForFunction(() => window.__ready === true && window.__still === true, null, { timeout: 80000 }), new Promise((_, no) => page.on('pageerror', (e) => setTimeout(() => no(e), 300)))]).catch((e) => { console.log('not ready:', String(e.message).slice(0, 200)); process.exit(1); });
if (process.env.SHADER) await page.evaluate(async () => { const m = await import('/src/world/water.js?x=' + Date.now()), w = window.__app.lake.mirror.material; w.vertexShader = m.WaterShader.vertexShader; w.fragmentShader = m.WaterShader.fragmentShader; w.needsUpdate = true; });
if (process.env.JS) console.log('js:', JSON.stringify(await page.evaluate(process.env.JS)));
for (const v of views) {
  const [name, spec] = v.split('='), n = spec.split(',').map(Number);
  const r = await page.evaluate(async ({ n, FR, focus, KH }) => {
    const a = window.__app, c = a.camera, g = (x, z) => Math.max(0, a.terrain.height(x, z));
    if (n[6] != null) a.env.hour = n[6];
    if (n[7] != null) { a.env.season = n[7]; a.env.seasonBlend = n[7]; a.env.update(0); a.lake.iceStarted = undefined; }
    a.env.forcedWeather = n[8] ? 'rain' : 'clear'; a.env.rain = n[8] || 0;
    a.debugCam = true;
    c.fov = 55; c.updateProjectionMatrix();
    c.position.set(n[0], g(n[0], n[2]) + n[1], n[2]); c.lookAt(n[3], g(n[3], n[5]) + n[4], n[5]);
    if (KH) { const k = a.khata, p = k.toWorld(n[0], n[1], n[2]); c.position.copy(p); c.lookAt(k.toWorld(n[3], n[4], n[5])); if (!focus) { const q = k.isInside({ x: p.x, y: p.y, z: p.z }) ? k.toWorld(0.6, 0.05, 0.6) : k.toWorld(-1.5, 0, 9); a.player.pos.copy(q); k.insideW = k.isInside(q) ? 1 : 0; } }
    if (focus) { a.player.pos.set(focus[0], a.terrain.height(focus[0], focus[1]), focus[1]); }
    a.focus = c.position.clone();
    document.body.classList.add('clean');
    const ms = [], gl = a.renderer.getContext(), px = new Uint8Array(4);
    for (let i = 0; i < FR; i++) { const t = performance.now(); window.__frame(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms.push(performance.now() - t); await new Promise((r) => setTimeout(r, 4)); }
    ms.sort((x, y) => x - y);
    return { med: +ms[ms.length >> 1].toFixed(1), water: a.lake.status?.() };
  }, { n, FR, KH: process.env.KH, focus: process.env.FOCUS?.split(',').map(Number) });
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log(name, JSON.stringify(r));
}
process.exit(0);
