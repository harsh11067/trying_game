// The Yūgure trailer, rendered frame by frame (deterministic) plus a real-time sound pass.
//   node work/trailer.mjs test   <outdir>             one mid frame per shot, to check framing
//   node work/trailer.mjs frames <outdir> [shot ...]  every frame of the named shots (all by default)
//   node work/trailer.mjs audio  <outfile.webm>       the game's own sound, recorded live along the same cut
// BASE (default http://127.0.0.1:5294) must serve a build or the dev server.
import { chromium } from 'playwright';
import fs from 'node:fs';
const [mode, out, ...only] = process.argv.slice(2);
const FPS = 24, XF = 0.5;   // frame rate and the dissolve between shots (seconds)
const BASE = process.env.BASE || 'http://127.0.0.1:5294';

// Each shot: steps = [[code, n], ...]: run code, then step n frames without drawing (to settle).
// cam: code run before every drawn frame, with u going 0 → 1 across the shot. null = the game's own camera.
// Code sees a (app), fa (factory), tr (trail), th (treehouse), p (player), T (helpers below).
const hike = (f, back, h, fov) => ({ name: `hike-${f}-${back ? 'back' : 'front'}`, dur: 3.5,
  steps: [[`T.reset(); a.env.hour = 18.55; const P = tr.path, i = Math.floor(P.length * ${f}), A = P[i], C = P[Math.max(0, Math.min(i + (${back} ? -6 : 9), P.length - 1))];
    T.stand(A.x, A.z, 0); T.hk = { x: C.x, y: a.terrain.height(C.x, C.z) + ${h}, z: C.z }; T.steer();`, 24]],
  cam: `T.steer(); T.cam([T.hk.x, T.hk.y + u * 0.2, T.hk.z], [p.pos.x, p.pos.y + ${back ? 1.5 : 1.05}, p.pos.z], ${fov});` });
export const SHOTS = [
  { name: 'valley', dur: 5.0, steps: [[`T.reset(); T.stand(22, -78, 200); a.env.hour = 18.95;`, 30]],
    cam: `T.cam(T.mix([26.4, 7.4, -62], [24.4, 6.7, -69.5], T.ease(u)), [0, 2.2, -150], 55);` },
  { name: 'walk', dur: 3.5, steps: [[`T.reset(); T.stand(-2.55, -27.7, 0); p.yaw = Math.atan2(0.362, -0.932); p.auto = { dx: 0.362, dz: -0.932, speed: 1.85 }; a.env.hour = 19.15;`, 36]],
    cam: `const P = p.pos, k = 3.4 - u * 0.5; T.cam([P.x + 0.362 * k + 0.932 * 3.3, P.y + 1.5, P.z - 0.932 * k + 0.362 * 3.3], [P.x + 0.362 * 0.6, P.y + 1.15, P.z - 0.932 * 0.6], 46);` },
  { name: 'treehouse', dur: 3.5, steps: [[`T.reset(); T.stand(-44, 64, 0); a.env.hour = 19.38;`, 24]],
    cam: `const g = -0.36 + u * 0.16, cx = -46 + Math.sin(g) * 18, cz = 78 - Math.cos(g) * 18; T.cam([cx, a.terrain.height(cx, cz) + 3.4 + u * 0.4, cz], [-46, 12.3, 78], 50);` },
  { name: 'room', dur: 3.5, steps: [[`T.reset(); p.pos.copy(th.toWorld(0.62, 4.4, 2.5)); a.env.hour = 21.2;`, 40]],
    cam: `T.cam(T.mix(T.w(th.toWorld(-1.15, 5.95, 3.85)), T.w(th.toWorld(-0.85, 5.88, 3.35)), T.ease(u)), T.w(th.toWorld(0.6, 5.3, 0.8)), 62);` },
  { name: 'fishing', dur: 3.5, steps: [
      [`T.reset(); T.stand(18, -99, 180); p.auto = { dx: 0, dz: -1, speed: 1.85 }; a.env.hour = 18.7;`, 285],
      [`p.auto = null; p.vel.set(0, 0);`, 15],
      [`T.go(/^Fish$/);`, 70]],
    cam: `const P = p.pos; T.cam(T.mix([P.x + 5.0, P.y + 1.6, P.z + 4.2], [P.x + 4.3, P.y + 1.45, P.z + 3.1], T.ease(u)), [P.x - 1.6, P.y + 0.7, P.z - 7], 46);` },
  { name: 'shake', dur: 3.5, steps: [[`T.reset(); T.stand(-15.9, 60.9, 0); a.env.hour = 18.35; T.h = a.terrain.height(-14, 60);`, 10], [`T.go(/^Shake/);`, 3]],
    cam: `const A = [-17.3, 0, 53.7], B = [-16.6, 0, 54.5], C = T.mix(A, B, u); T.cam([C[0], a.terrain.height(C[0], C[2]) + 1.1, C[2]], [-14.9, T.h + 2.2, 60.3], 50);` },
  { name: 'works', dur: 3.5, steps: [[`T.reset(); T.stand(147, -55.6, 180); a.env.hour = 19.25; fa.running = true; fa.spin = 1;`, 150]],
    cam: `T.cam(T.mix([138.6, 4.9, -44.2], [140.3, 5.5, -46.9], T.ease(u)), [150, 4.6, -64], 52);` },
  { name: 'hall', dur: 4.0, steps: [[`T.reset(); a.env.hour = 17.7; fa.running = true; fa.spin = 1; const b = fa.spots.benches[0]; p.pos.copy(b.approach); a.activities.makeLantern(b);`, 110]],
    cam: `T.cam(T.mix(T.w(fa.toWorld(3.3, -3.4, 1.75)), T.w(fa.toWorld(2.9, -3.0, 1.65)), T.ease(u)), T.mix(T.w(fa.toWorld(1.4, -0.6, 1.0)), T.w(fa.toWorld(1.4, -0.6, 1.05)), T.ease(u)), 50);` },
  { ...hike(0.4, true, 1.1, 42), name: 'hike' },
  { name: 'lookout', dur: 3.5, steps: [[`T.reset(); T.stand(45.1, -317.6, 180); a.env.hour = 18.85;`, 30]],
    cam: `T.cam(T.mix([40.6, 43.7, -308.6], [41.6, 44.9, -310.2], T.ease(u)), [46.2, 43.7, -324], 52);` },
  { name: 'campfire', dur: 3.5, steps: [[`T.reset(); tr.lightFire(true); tr.flameF = 1; a.env.hour = 21.3; const S = tr.spots.fireSeat; p.pos.copy(S.approach); a.activities.sit({ ...S, from: S.approach, mode: 'sit', shot: null, toast: ' ' });`, 70]],
    cam: `const f = tr.fire.pos, b = tr.fireBench, dx = b.x - f.x, dz = b.z - f.z, L = Math.hypot(dx, dz), k = 2.9 - T.ease(u) * 0.45;
      T.cam([f.x - dx / L * k + dz / L * 1.6, f.y + 1.45 - u * 0.1, f.z - dz / L * k - dx / L * 1.6], [f.x + dx / L * 0.9, f.y + 0.55, f.z + dz / L * 0.9], 48);` },
  { name: 'stars', dur: 5.0, steps: [[`T.reset(); T.stand(48.5, -313.5, 35); a.env.hour = 22.6; a.env.cloudCover = 0.06;`, 10], [`T.go(/stars/); a.env.cloudCover = 0.06;`, 80]], cam: `a.env.cloudCover = 0.06;` },
];
const ALT = [{ name: 'hall-front', dur: 4.0, steps: [[`T.reset(); a.env.hour = 17.7; fa.running = true; fa.spin = 1; const b = fa.spots.benches[0]; p.pos.copy(b.approach); a.activities.makeLantern(b);`, 110]], cam: `T.cam(T.mix(T.w(fa.toWorld(3.3, -3.4, 1.75)), T.w(fa.toWorld(2.9, -3.0, 1.65)), T.ease(u)), T.mix(T.w(fa.toWorld(1.4, -0.6, 1.0)), T.w(fa.toWorld(1.4, -0.6, 1.05)), T.ease(u)), 50);` }, { name: 'hall-shoulder', dur: 4.0, steps: [[`T.reset(); a.env.hour = 17.7; fa.running = true; fa.spin = 1; const b = fa.spots.benches[0]; p.pos.copy(b.approach); a.activities.makeLantern(b);`, 110]], cam: `T.cam(T.mix(T.w(fa.toWorld(-0.4, 1.3, 2.3)), T.w(fa.toWorld(-0.1, 1.0, 2.15)), T.ease(u)), T.mix(T.w(fa.toWorld(1.6, -1.1, 0.9)), T.w(fa.toWorld(1.6, -1.1, 0.95)), T.ease(u)), 52);` }, hike(0.62, true, 1.1, 42), hike(0.85, true, 1.1, 42), hike(0.85, false, 2.2, 44), hike(0.4, true, 1.1, 42)];
// when each shot starts in the cut (the dissolves overlap neighbours by XF)
export const starts = () => { let t = 0; return SHOTS.map((s) => { const a = t; t += s.dur - XF; return a; }); };

// CDP=http://127.0.0.1:9333 drives an already-running Chrome (e.g. one on the Windows side, with the GPU) instead
// of the local SwiftShader one; DSF supersamples (1.25 → a 2400×1350 canvas, scaled to 1080p when encoding).
const browser = process.env.CDP ? await chromium.connectOverCDP(process.env.CDP) : await chromium.launch({
  executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell',
  env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/chromelibs/root/usr/lib/x86_64-linux-gnu' },
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
  ignoreDefaultArgs: ['--mute-audio'],
});
const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: Number(process.env.DSF || 1) });
const page = await context.newPage();
const logs = [];
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
page.on('console', (m) => { if (/^(no |T:)/.test(m.text()) || m.type() === 'error') logs.push(m.text()); });
if (mode === 'audio') {
  // tap everything the game sends to the speakers
  await page.addInitScript(() => {
    const orig = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (dest, ...rest) {
      if (dest instanceof AudioDestinationNode) {
        const ctx = dest.context;
        if (!ctx.__tap) { ctx.__tap = ctx.createMediaStreamDestination(); window.__tapCtx = ctx; }
        orig.call(this, ctx.__tap);
      }
      return orig.call(this, dest, ...rest);
    };
  });
}
const q = mode === 'audio' ? '?debugapp&play&noprewarm&hour=18.95' : `?debugapp&play&frames=2&fixed=${(1 / FPS).toFixed(6)}&noprewarm&hour=18.95`;
await page.goto(BASE + '/' + q, { waitUntil: 'load' });
await page.waitForFunction(() => window.__ready === true && (window.__still === true || !location.search.includes('frames')), null, { timeout: 900000 });
await page.waitForFunction(() => !window.__app.rig || window.__app.rig.hasClips, null, { timeout: 300000 }).catch(() => {});
await page.evaluate(() => {
  const a = window.__app, p = a.player, V = p.pos.constructor;
  const T = window.__T = {
    reset() { a.activities.active = null; p.locked = false; p.auto = null; a.rig?.stop(0); a.cam.clearShot(); a.debugCam = false; a.env.timeScale = 0.0001; },
    stand(x, z, deg) { p.pos.set(x, a.terrain.height(x, z), z); p.yaw = deg * Math.PI / 180; p.vel.set(0, 0); },
    cam(P, L, fov = 50) { a.debugCam = true; a.camera.position.set(P[0], P[1], P[2]); a.camera.lookAt(L[0], L[1], L[2]); a.camera.fov = fov; a.camera.updateProjectionMatrix(); },
    mix: (A, B, u) => A.map((x, i) => x + (B[i] - x) * u),
    ease: (u) => u * u * (3 - 2 * u) * 0.5 + u * 0.5,   // half smoothstep: no dead stop at either end
    w: (v) => [v.x, v.y, v.z],
    go(re) { const c = a.activities.candidates().find((c) => re.test(c.text)); if (c) c.go(); else console.log('no candidate ' + re + ' near ' + p.pos.x.toFixed(1) + ',' + p.pos.z.toFixed(1)); },
    steer() {   // keep walking up the trail: aim a few points ahead of the nearest one
      const P = a.trail.path; let j = 0, best = 1e9;
      for (let i = 0; i < P.length; i++) { const d = Math.hypot(P[i].x - p.pos.x, P[i].z - p.pos.z); if (d < best) { best = d; j = i; } }
      const Q = P[Math.min(j + 4, P.length - 1)], dx = Q.x - p.pos.x, dz = Q.z - p.pos.z, L = Math.hypot(dx, dz) || 1;
      p.auto = { dx: dx / L, dz: dz / L, speed: 1.85 };
    },
  };
  window.__run = (src, u = 0) => (0, eval)(`(a, fa, tr, th, p, T, u) => { ${src} }`)(a, a.factory, a.trail, a.treehouse, p, T, u);
  for (const e of document.querySelectorAll('body > *')) if (e.tagName !== 'CANVAS' && !e.querySelector('canvas')) e.style.visibility = 'hidden';
  for (const id of ['hud', 'clock', 'journal', 'prompt', 'toast', 'help', 'hud-buttons', 'fade', 'title', 'loading']) { const e = document.getElementById(id); if (e) e.style.visibility = 'hidden'; }
});
const setup = (s) => page.evaluate(([steps]) => {
  for (const [src, n] of steps) { window.__run(src); window.__noRender = true; for (let i = 0; i < n; i++) window.__frame(); window.__noRender = false; }
  const p = window.__app.player; return { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, swimming: !!p.swimming, active: window.__app.activities.active?.kind || null };
}, [s.steps]);
const draw = (s, u) => page.evaluate(([cam, u]) => {
  if (cam) window.__run(cam, u);
  window.__frame();
  return document.querySelector('canvas').toDataURL('image/jpeg', 0.95).split(',')[1];
}, [s.cam, u]);
const skip = (s, n, u0, u1) => page.evaluate(([cam, n, u0, u1]) => {   // advance without drawing (keeps the camera code running)
  window.__noRender = true; for (let i = 0; i < n; i++) { if (cam) window.__run(cam, u0 + (u1 - u0) * i / n); window.__frame(); } window.__noRender = false;
}, [s.cam, n, u0, u1]);

const shots = only.length ? [...SHOTS, ...ALT].filter((s) => only.includes(s.name)) : SHOTS;
if (mode === 'test') {
  fs.mkdirSync(out, { recursive: true });
  for (const s of shots) {
    const st = await setup(s);
    const N = Math.round(s.dur * FPS); await skip(s, N >> 1, 0, 0.5);
    fs.writeFileSync(`${out}/test-${s.name}.jpg`, Buffer.from(await draw(s, 0.5), 'base64'));
    console.log(s.name, JSON.stringify(st));
  }
} else if (mode === 'frames') {
  for (const s of shots) {
    const dir = `${out}/${s.name}`; fs.mkdirSync(dir, { recursive: true });
    const N = Math.round(s.dur * FPS);
    if (fs.existsSync(`${dir}/${String(N - 1).padStart(4, '0')}.jpg`)) { console.log(s.name, 'already done'); continue; }
    const st = await setup(s); fs.writeFileSync(`${dir}/state.json`, JSON.stringify(st));
    const t0 = Date.now();
    for (let f = 0; f < N; f++) fs.writeFileSync(`${dir}/${String(f).padStart(4, '0')}.jpg`, Buffer.from(await draw(s, f / (N - 1)), 'base64'));
    console.log(s.name, N, 'frames in', Math.round((Date.now() - t0) / 1000), 's');
  }
} else if (mode === 'audio') {
  // real time: follow the cut, moving him (and the listener) to each shot as it comes up
  await page.mouse.click(4, 4);   // a real input event, so the page may start its audio
  await page.evaluate(() => {
    const ctx = window.__tapCtx; if (ctx.state !== 'running') ctx.resume();
    window.__chunks = []; const rec = window.__rec = new MediaRecorder(ctx.__tap.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 256000 });
    rec.ondataavailable = (e) => window.__chunks.push(e.data); rec.start(250); window.__noRender = true;
  });
  const T0 = Date.now(), st = starts();
  for (let k = 0; k < SHOTS.length; k++) {
    const s = SHOTS[k], at = k ? st[k] + XF / 2 : 0;   // switch halfway through the dissolve
    while (Date.now() - T0 < at * 1000) await page.waitForTimeout(20);
    const saved = (() => { try { return JSON.parse(fs.readFileSync(`${process.env.FRAMES}/${s.name}/state.json`, 'utf8')); } catch (e) { return null; } })();
    // the long walk onto the dock only matters for the picture: put him where he ended up (the walks keep walking)
    const steps = s.steps.map(([src], i) => src + (saved && i === 0 ? ` p.pos.set(${saved.x}, ${saved.y}, ${saved.z}); p.yaw = ${saved.yaw};${s.name === 'fishing' ? ' p.auto = null; p.vel.set(0, 0);' : ''}` : ''));
    for (const [i, src] of (s.name === 'fishing' ? [steps[0], steps[2]] : steps).entries()) {
      if (i) await page.waitForTimeout(300);   // let a few frames run, so the prompts see where he is
      await page.evaluate(([src, cam]) => { window.__run(src); if (cam) window.__run(cam, 0.5); }, [src, s.cam]);
    }
    console.log('audio at', ((Date.now() - T0) / 1000).toFixed(1), s.name);
  }
  const total = st[SHOTS.length - 1] + SHOTS[SHOTS.length - 1].dur;
  while (Date.now() - T0 < total * 1000 + 600) await page.waitForTimeout(50);
  const b64 = await page.evaluate(() => new Promise((res) => { window.__rec.onstop = async () => { const b = new Blob(window.__chunks, { type: 'audio/webm' }); const buf = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000)); res(btoa(s)); }; window.__rec.stop(); }));
  fs.writeFileSync(out, Buffer.from(b64, 'base64')); console.log('audio saved', out, total.toFixed(1), 's');
}
console.log(logs.slice(0, 20).join('\n'));
await context.close();
await browser.close();   // over CDP this only disconnects
