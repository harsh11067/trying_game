// node work/room_check.mjs outdir [hour] — one page load, then a run of treehouse-room scenes:
// standing inside (two camera views), the door from the deck, the bed, the chair, the armchair.
// Steps the game without drawing (window.__noRender) and draws once per screenshot.
import { chromium } from 'playwright';
const [out = '.', hour = '18.6', only = ''] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell', env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/chromelibs/root/usr/lib/x86_64-linux-gnu' }, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +(process.env.W || 640), height: +(process.env.H || 360) } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
const t0 = Date.now();
await page.goto(`${process.env.BASE || 'http://127.0.0.1:5190'}/?debugapp&play&frames=2&fixed=0.0333&noprewarm&hour=${hour}`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__ready === true && window.__still === true, null, { timeout: 900000 });
await page.waitForFunction(() => !window.__app.rig || window.__app.rig.hasClips, null, { timeout: 300000 }).catch(() => logs.push('rig clips not ready'));
console.log('loaded in', ((Date.now() - t0) / 1000).toFixed(0), 's');

// run JS in the page: `setup` once, then step n frames without drawing, then draw one
async function scene(name, setup, n) {
  if (only && !only.split(',').includes(name)) return;
  const st = await page.evaluate(([src, n]) => {
    const a = window.__app, th = a.treehouse, p = a.player;
    (0, eval)(`(a, th, p) => { ${src} }`)(a, th, p);
    window.__noRender = true; for (let i = 0; i < n; i++) window.__frame(); window.__noRender = false; window.__frame();
    const f = (v) => [v.x, v.y, v.z].map((x) => +x.toFixed(2));
    const [lx, lz] = th.local(p.pos);
    // where his head, hips and feet are, in house-local metres (x, height above the floor, z)
    const bodyParts = () => {
      const r = a.rig; if (!r?.model?.visible) return null;
      const out = {}, v = new p.pos.constructor();
      r.model.traverse((o) => { if (!o.isBone) return; const n = o.name.replace(/^mixamorig:?/, ''); if (['Head', 'Hips', 'LeftFoot', 'RightFoot'].includes(n)) { o.getWorldPosition(v); const [x, z] = th.local(v); out[n] = [+x.toFixed(2), +(v.y - th.deckY).toFixed(2), +z.toFixed(2)]; } });
      return out;
    };
    return { local: [+lx.toFixed(2), +(p.pos.y - th.deckY).toFixed(2), +lz.toFixed(2)], inside: +th.insideW.toFixed(2), roomW: +(a.cam.roomW || 0).toFixed(2), door: +th.doorOpen.toFixed(2),
      cam: th.local(a.camera.position).map((x) => +x.toFixed(2)).concat(+(a.camera.position.y - th.deckY).toFixed(2)), body: bodyParts(), act: a.activities.active?.kind || null, mode: p.w.mode, clip: a.rig?.playing, hour: +a.env.hour.toFixed(2), prompt: a.activities.prompt?.text || null };
  }, [setup, n]);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/${name}.png`, timeout: 600000 });
  console.log(name.padEnd(10), JSON.stringify(st));
}
const place = (lx, lz, faceDeg) => `p.pos.copy(th.toWorld(${lx}, 4.4, ${lz})); p.yaw = th.yaw + ${faceDeg} * Math.PI / 180; p.vel.set(0, 0); a.cam.yaw = p.yaw + Math.PI; a.cam.target.copy(p.pos); a.cam.occl = 6;`;

// a free look at the back-right corner, where the tree's big limb passes through the room
const look = (cx, cy, cz, tx, ty, tz) => `a.debugCam = true; a.camera.position.copy(th.toWorld(${cx}, 4.4 + ${cy}, ${cz})); a.camera.lookAt(th.toWorld(${tx}, 4.4 + ${ty}, ${tz})); a.camera.fov = 62; a.camera.updateProjectionMatrix();`;
if (only.includes('limb')) { await scene('limb', `${place(-1.5, 3.0, 0)} ${look(-1.2, 1.6, 3.4, 1.4, 1.9, 0.9)}`, 10); await scene('limb2', look(1.0, 1.5, 3.6, 2.0, 2.0, 0.7), 2); await scene('ceil', look(0, 1.3, 2.2, 0.0, 3.0, 0.6), 2); await page.evaluate(() => { window.__app.debugCam = false; }); }
// standing still on the deck, seen from the front and the side: how his arms hang
const front = (d, side) => `document.querySelectorAll('body > *').forEach((e) => { if (e.tagName !== 'CANVAS' && !e.querySelector('canvas')) e.style.visibility = 'hidden'; }); a.debugCam = true; const v = new p.pos.constructor(); a.rig.model.getWorldDirection(v); if (${side}) v.set(v.z, 0, -v.x); a.camera.position.copy(p.pos).addScaledVector(v, ${d}); a.camera.position.y += 1.15; const t = p.pos.clone(); t.y += 0.95; a.camera.lookAt(t); a.camera.fov = 40; a.camera.updateProjectionMatrix();`;
if (only.includes('arms')) { await scene('arms', '', 120); await scene('arms2', front(2.6, 0), 1); await scene('arms3', front(2.6, 1), 40); await page.evaluate(() => { window.__app.debugCam = false; }); }
await scene('deck', place(-0.9, 5.6, 180), 40);
await scene('chimney', `a.debugCam = true; a.camera.position.copy(th.toWorld(-5.5, 4.4 + 3.2, 9.5)); a.camera.lookAt(th.toWorld(0.15, 4.4 + 4.6, 0.7)); a.camera.fov = 50; a.camera.updateProjectionMatrix();`, 200);
if (only.includes('firedbg')) console.log('firedbg', await page.evaluate(() => { const th = window.__app.treehouse; let n = 0; const names = new Set(); th.interior.traverse((o) => { if (o.isMesh) { if (o.material === th.fireMat) n++; names.add(o.material.userData.key || o.material.name); } }); return JSON.stringify({ n, deckY: th.deckY, u: th.fireU && Object.fromEntries(Object.entries(th.fireU).map(([k, v]) => [k, v.value])), names: [...names].join(' '), tm: window.__app.renderer?.toneMapping }); }));
await scene('stove', `${place(1.0, 2.2, 0)} a.debugCam = true; a.camera.position.copy(th.toWorld(0.15, 4.4 + 0.75, 1.75)); a.camera.lookAt(th.toWorld(0.15, 4.4 + 0.35, 0.9)); a.camera.fov = 50; a.camera.updateProjectionMatrix(); const ms = []; th.interior.traverse((o) => { if (o.isMesh && /Fire|Char|Bark/.test(o.material.name || o.material.userData.key || '')) ms.push(o.material.type + ':' + (o.material.userData.key || o.material.name)); }); console.log('fire mats', [...new Set(ms)].join(' '));`, 30);
await page.evaluate(() => { window.__app.debugCam = false; });                // on the deck facing the door: it swings open
await scene('back', place(0.3, 1.5, 0), 50);                   // in the back half: camera at the front of the room
await scene('front', place(0.2, 3.3, 180), 50);                // near the door: camera from the back
await scene('bed1', `${place(-0.98, 1.75, -90)} a.activities.sleep();`, 150);   // climbed in, dozing
await scene('bed2', '', 80);                                   // asleep (fade starting)
await scene('bed3', '', 150);                                  // morning, waking
await scene('bed4', '', 160);                                  // up beside the bed
await scene('chair', `a.activities.active = null; p.locked = false; a.rig?.stop(0); a.cam.clearShot(); ${place(0.62, 2.5, 90)} a.activities.update(0, a.input); a.activities.prompt?.go();`, 90);
await scene('armchair', `a.activities.active = null; p.locked = false; a.cam.clearShot(); a.rig?.stop(0); ${place(1.15, 1.85, 135)} a.activities.update(0, a.input); a.activities.prompt?.go();`, 120);
console.log(logs.slice(0, 20).join('\n'));
await browser.close();
