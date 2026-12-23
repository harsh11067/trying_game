// node work/stills.mjs outdir — clean stills of the valley for the madecomics.com hub (no HUD), one page load.
import { chromium } from 'playwright';
const [out = '.'] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell', env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/chromelibs/root/usr/lib/x86_64-linux-gnu' }, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const logs = [];
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
await page.goto(`${process.env.BASE || 'http://127.0.0.1:5173'}/?debugapp&play&frames=2&fixed=0.0333&noprewarm&hour=18.9`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__ready === true && window.__still === true, null, { timeout: 900000 });
await page.waitForFunction(() => !window.__app.rig || window.__app.rig.hasClips, null, { timeout: 300000 }).catch(() => {});
await page.addStyleTag({ content: 'body > *:not(canvas):not(:has(canvas)) { visibility: hidden !important; }' });
const hideUi = `document.querySelectorAll('body > *').forEach((e) => { if (e.tagName !== 'CANVAS' && !e.querySelector('canvas')) e.style.visibility = 'hidden'; });`;

async function still(name, src, n) {
  await page.evaluate(([src, n]) => {
    const a = window.__app, fa = a.factory, tr = a.trail, th = a.treehouse, p = a.player;
    (0, eval)(`(a, fa, tr, th, p, V) => { ${src} }`)(a, fa, tr, th, p, p.pos.constructor);
    document.querySelectorAll('body > *').forEach((e) => { if (e.tagName !== 'CANVAS' && !e.querySelector('canvas')) e.style.visibility = 'hidden'; });
    for (const id of ['hud', 'clock', 'journal', 'prompt', 'toast', 'help', 'hud-buttons', 'fade']) { const e = document.getElementById(id); if (e) e.style.visibility = 'hidden'; }
    window.__noRender = true; for (let i = 0; i < n; i++) window.__frame(); window.__noRender = false; window.__frame();
  }, [src, n]);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/${name}.png`, timeout: 600000 });
  console.log('saved', name);
}
const reset = `a.activities.active = null; p.locked = false; p.auto = null; a.rig?.stop(0); a.cam.clearShot(); a.debugCam = false; a.env.timeScale = 0.0001;`;
const stand = (x, z, deg, y) => `${reset} p.pos.set(${x}, ${y ?? `a.terrain.height(${x}, ${z})`}, ${z}); p.yaw = ${deg} * Math.PI / 180; p.vel.set(0, 0);`;
const cam = (c, t, fov = 50) => `a.debugCam = true; a.camera.position.set(${c}); a.camera.lookAt(new V(${t})); a.camera.fov = ${fov}; a.camera.updateProjectionMatrix();`;

// the valley at dusk: the dock and the lake, the mountains beyond
await still('yg-valley', `${stand(22, -78, 200)} a.env.hour = 18.95; ${cam('24, 6.5, -70', '0, 2, -150', 55)}`, 60);
// the lantern works from the lane at dusk, chochin lit, the chimney smoking
await still('yg-works', `${stand(147, -55.6, 180)} a.env.hour = 19.25; fa.running = true; fa.spin = 1; ${cam('139.5, 5.2, -45.5', '150, 4.6, -64', 52)}`, 150);
// inside: the machines running, lanterns on the conveyor
await still('yg-hall', `${stand(0, 0, 0)} p.pos.copy(fa.toWorld(-1.2, 3.4)); p.yaw = 2.6; a.env.hour = 17.7; fa.running = true; fa.spin = 1; const c = fa.toWorld(-5.6, 4.6, 2.3), t = fa.toWorld(2.4, -0.6, 1.0); ${cam('0,0,0', '0,0,0', 58)} a.camera.position.copy(c); a.camera.lookAt(t);`, 120);
// the treehouse room at night, the stove and the lamps
await still('yg-room', `${reset} p.pos.copy(th.toWorld(0.62, 4.4, 2.5)); a.env.hour = 21.2; const c = th.toWorld(-1.0, 4.4 + 1.55, 3.6), t = th.toWorld(0.6, 4.4 + 0.9, 0.8); ${cam('0,0,0', '0,0,0', 62)} a.camera.position.copy(c); a.camera.lookAt(t);`, 90);
// the ridge lookout at dusk, from below its steps
await still('yg-lookout', `${stand(45.1, -317.6, 180)} a.env.hour = 18.85; ${cam('41.2, 44.2, -309.5', '46.2, 43.6, -324', 52)}`, 60);
// the campfire on the ridge at night
await still('yg-campfire', `${reset} tr.lightFire(true); tr.flameF = 1; a.env.hour = 21.3; const S = tr.spots.fireSeat; p.pos.copy(S.approach); a.activities.sit({ ...S, from: S.approach, mode: 'sit', shot: null, toast: ' ' });`, 70);
await still('yg-campfire', `const f = tr.fire.pos, b = tr.fireBench, dx = b.x - f.x, dz = b.z - f.z, L = Math.hypot(dx, dz); ${cam('0,0,0', '0,0,0', 48)} a.camera.position.set(f.x - dx / L * 2.9 + dz / L * 1.6, f.y + 1.45, f.z - dz / L * 2.9 - dx / L * 1.6); a.camera.lookAt(f.x + dx / L * 0.9, f.y + 0.55, f.z + dz / L * 0.9);`, 2);
console.log(logs.join('\n'));
await browser.close();
