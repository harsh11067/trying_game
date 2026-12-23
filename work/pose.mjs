// node work/pose.mjs out.jpg job… — film strips of the walker, all in one go on the warm page (see shot.mjs).
// job: scenario:view[:frames[:every]]; scenario idle | walk | run | jump | walkjump | runjump, or @file.js (sets the
// scene up; may return { yaw, x, z }); view front | side | back | q | qb. Env AT=x,z,yaw; D = camera distance.
import { chromium } from 'playwright';
import fs from 'node:fs';
const [out, ...jobs] = process.argv.slice(2);
const b = await chromium.connectOverCDP('http://127.0.0.1:9333');
const page = b.contexts().flatMap((c) => c.pages()).find((p) => /debugapp&warm/.test(p.url()));
if (!page) { console.log('no warm page: run shot.mjs first'); process.exit(1); }
await page.setViewportSize({ width: 1280, height: 720 });
await page.waitForFunction(() => window.__ready === true && window.__still === true, null, { timeout: 90000 });
page.on('pageerror', (e) => console.log('pageerror', e.message));
const AT = (process.env.AT || '-22,14,0').split(',').map(Number), D = +(process.env.D || 6), DY = +(process.env.DY || 0);
const spec = jobs.map((j) => { const [s, view = 'side', n = 8, every = 3] = j.split(':'); return { s: s[0] === '@' ? fs.readFileSync(s.slice(1), 'utf8') : s, code: s[0] === '@', view, n: +n, every: +every }; });
const url = await page.evaluate(async ({ spec, AT, D, DY }) => {
  const a = window.__app, p = a.player, c = a.camera, W = 210, H = 330, cols = Math.max(...spec.map((s) => s.n));
  const cv = document.createElement('canvas'); cv.width = W * cols; cv.height = H * spec.length; const g = cv.getContext('2d');
  const step = (n) => { window.__noRender = true; for (let i = 0; i < n; i++) window.__frame(); window.__noRender = false; };
  const go = (sp) => { p.auto = { dx: Math.sin(p.yaw), dz: Math.cos(p.yaw), speed: sp }; };
  const hidden = [...a.grass.layers, a.grass.flowers, a.flora.plumes, a.flora.ferns].filter((l) => l?.visible); hidden.forEach((l) => (l.visible = false));
  a.input.keys.clear(); a.debugCam = true; a.env.hour = 14; a.env.forcedWeather = 'clear'; a.env.rain = 0;
  for (let r = 0; r < spec.length; r++) {
    const S = spec[r];
    Object.assign(p, { locked: false, auto: null, vy: 0, air: null, windup: null, surface: null, swimming: false }); p.vel.set(0, 0); p.yaw = AT[2] || 0;
    p.pos.set(AT[0], a.terrain.height(AT[0], AT[1]), AT[1]); step(30);
    if (S.code) await new Function('a', 'p', 'step', 'go', S.s)(a, p, step, go);
    else if (S.s === 'walk') { go(1.85); step(40); } else if (S.s === 'run') { go(5.4); step(40); } else if (S.s === 'jump') a.moves.perform('jump');
    else if (S.s === 'runjump') { go(5.4); step(35); a.moves.perform('jump'); } else if (S.s === 'walkjump') { go(1.85); step(35); a.moves.perform('jump'); }
    for (let i = 0; i < S.n; i++) {
      if (i) step(S.every - 1);
      const yaw = p.yaw + { front: 0, side: Math.PI / 2, back: Math.PI, q: 0.7, qb: Math.PI - 0.7 }[S.view], gy = a.terrain.height(p.pos.x, p.pos.z), fy = gy + (p.pos.y - gy) * 0.5 + DY;
      c.fov = 24; c.updateProjectionMatrix(); c.position.set(p.pos.x + Math.sin(yaw) * D, fy + 1.25, p.pos.z + Math.cos(yaw) * D); c.lookAt(p.pos.x, fy + 0.98, p.pos.z);
      a.focus = p.pos.clone(); window.__frame();
      const K = a.renderer.domElement, sw = K.height * (W / H); g.drawImage(K, (K.width - sw) / 2, 0, sw, K.height, i * W, r * H, W, H);
      g.fillStyle = '#fff'; g.font = '12px sans-serif'; g.fillText(`${p.air ? 'air' : ''} ${(p.pos.y - gy).toFixed(2)} v${p.vel.length().toFixed(1)}`, i * W + 5, r * H + 14);
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  hidden.forEach((l) => (l.visible = true)); p.auto = null; a.debugCam = false;
  return cv.toDataURL('image/jpeg', 0.88);
}, { spec, AT, D, DY });
fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64')); process.exit(0);
