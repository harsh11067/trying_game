// What the camera crew needs inside the page: K, a small set of helpers, and the sound log.
(() => {
  const A = window.__app, T = A.THREE, V = T.Vector3, p = A.player, env = A.env, rad = Math.PI / 180;
  const H = (x, z) => A.terrain.height(x, z), G = (x, z) => Math.max(0, H(x, z));
  const K = window.K = { A, T, p, env, H, G, rad,
    V: (x, y, z) => new V(x, y, z), w: (v) => [v.x, v.y, v.z],
    ease: (u) => u * u * (3 - 2 * u), soft: (u) => 0.5 * u + 0.5 * u * u * (3 - 2 * u), mix: (a, b, u) => a.map((x, i) => x + (b[i] - x) * u),
    fast(n = 1) { window.__noRender = true; for (let i = 0; i < n; i++) window.__frame(); window.__noRender = false; },
    async fastA(n) { for (let i = 0; i < n; i += 20) { K.fast(Math.min(20, n - i)); await new Promise((r) => setTimeout(r, 0)); } },
    key(k, d) { dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { key: k, bubbles: true })); },
    reset() {
      for (const k of ['w', 'a', 's', 'd', 'Shift', ' ', 'e']) K.key(k, false);
      const a = A.activities.active; if (a) { try { a.end?.(); } catch (e) {} } A.activities.active = null; if (A.diorama.on) A.diorama.toggle(false); A.diorama.k = 0; p.locked = false; p.auto = null; p.air = null; p.vel.set(0, 0); A.rig?.stop?.(0); if (A.rig) A.rig.plant = null; for (const b of A.parrots?.list || []) if (b.state !== 'perch' || b.at?.live) { b.at = b.home; b.state = 'perch'; b.t = 0; b.act = null; b.pos.copy(b.home.pos); } K.hr = null; K.n = 0; A.exposureK = 1; A.film.airK = 1; if (A.rig) A.rig.hands = null; p.w.busy = false; for (const h of A.animals.list) if (h.ridden) { h.ridden = null; h.state = 'idle'; h.hurry = false; } p.w.rideK = p.w.rideG = 0; p.w.root.rotation.x = 0; if (A.orchard?.fruitMesh) A.orchard.fruitMesh.visible = true; A.cam.clearShot?.(); A.debugCam = false; A.mode = 'play'; A.lodAt = null; K.lens(0); K.rider = null;
    },
    // season (0 spring … 3 winter, fractions between), hour, and the weather held still
    sky(season, hour, { rain = 0, cloud = 0.42, snow = null, wind = null, freeze = null } = {}) {
      env.season = Math.round(season) % 4; env.seasonBlend = season; env.hour = hour; env.forcedWeather = rain ? 'rain' : 'clear'; env.rain = rain; env.cloudCover = cloud; env.timeScale = 0; K.sk = { rain, cloud, snow, wind }; K.hr = hour;
      if (snow != null) env.snowCover = snow; env.update(0); if (snow != null) env.snowCover = snow; A.lake.iceStarted = undefined; if (A.lake.u.uFreeze) A.lake.u.uFreeze.value = freeze ?? (env.snowCover > 0.6 ? 1 : 0); A.sky.map?.flush?.();
    },
    hold() { p.w.fidget = null; p.w.fidgetT = 9; const s = K.sk; if (!s) return; if (K.hr != null) env.hour = K.hr; env.rain = s.rain; env.cloudCover = s.cloud; if (s.snow != null) env.snowCover = s.snow; if (s.wind != null) env.wind = s.wind; env.timeScale = K.ts ?? 0; },
    stand(x, z, yaw = 0, y = null) { p.placeAt(new V(x, y ?? H(x, z), z), yaw); p.vel.set(0, 0); },
    see(v) { for (const o of [A.rig?.model, A.rig?.hatHolder, A.rig?.rodHolder, p.w.root]) if (o) o.visible = v; },
    cam(P, L, fov = 45, roll = 0) { A.debugCam = true; const C = A.camera; C.position.set(...P); C.up.set(0, 1, 0); C.lookAt(...L); if (roll) C.rotateZ(roll * rad); if (Math.abs(C.fov - fov) > 1e-4) { C.fov = fov; } C.updateProjectionMatrix(); },
    // ground-relative: heights are metres above the ground (or the water)
    camG(P, L, fov, roll) { K.cam([P[0], G(P[0], P[2]) + P[1], P[2]], [L[0], G(L[0], L[2]) + L[1], L[2]], fov, roll); },
    path(pts) { const c = new T.CatmullRomCurve3(pts.map((q) => new V(...q)), false, 'centripetal'); return (u) => K.w(c.getPoint(Math.min(1, Math.max(0, u)))); },
    // a shallow lens: how much, and what is sharp (a distance, or a point)
    lens(k, at, r = 7.5) { const f = A.film; if (!k) { A.lensHeld = false; f.dof.amount = 0; f.dof.r = 7.5; f.dof.gain = 1.4; return; } A.lensHeld = true; f.dof.amount = k; f.dof.r = r; f.dof.focus = typeof at === 'number' ? at : A.camera.position.distanceTo(at.isVector3 ? at : new V(...at)); },
    go(re) { const c = A.activities.candidates().sort((a, b) => a.d - b.d).find((c) => re.test(c.text)); if (c) c.go(); else console.log('no candidate ' + re + ' near ' + p.pos.x.toFixed(1) + ',' + p.pos.z.toFixed(1) + ': ' + A.activities.candidates().map((c) => c.text).join(' | ')); return !!c; },
    walk(dx, dz, speed = 1.75) { const l = Math.hypot(dx, dz) || 1; p.auto = { dx: dx / l, dz: dz / l, speed }; },
    horse() { return A.animals.list.find((x) => x.sp === 'horse'); },
    // on the horse, already moving: yaw, and how fast it is asked to go
    mount(x, z, yaw) { const a = K.horse(); a.drink = null; a.thirst = 900; a.state = 'idle'; a.t = 0; a.wait = 90; a.pos.set(x, 0, z); a.yaw = yaw; if (a.gait) a.gait.stale = true; const sx = x + Math.cos(yaw) * 1.5, sz = z - Math.sin(yaw) * 1.5; K.stand(sx, sz, yaw - 1.57); A.cam.yaw = yaw + Math.PI; K.fast(4); K.go(/^Ride/); return a; },
    above(at, yaw, pitch, d, k = 1) { A.debugCam = true; A.diorama.pose(new V(...at), yaw, pitch, d, k); },
  };
  document.body.classList.add('clean'); window.A = A; window.T = T;

  // ---- sound: the game believes it is playing; what it asks for is written down with its time
  const au = A.audio; if (!au.started) { au.start(); au.ctx.suspend?.(); } au.update = () => {}; const Lg = window.__log = { ev: [], env: [], beds: null }, now = () => K.time ?? 0, note = (m, a) => { if (K.time == null) return; const d = A.camera.position.distanceTo(p.pos); Lg.ev.push([+now().toFixed(4), m, a, +d.toFixed(2)]); };
  const plain = (o) => { const q = {}; for (const k in o) if (typeof o[k] === 'number' || typeof o[k] === 'string') q[k] = o[k]; return q; };
  au.muted = false; au.fx = (n, o = {}) => (note('fx', [n, plain(o)]), null); au.step = (k, v, s = 1) => { au.lastKind = k; note('step', [k, v, s]); }; au.hoof = (...a) => note('hoof', a); au.gull = (...a) => note('gull', a); au.reel = (on) => note('reel', [!!on]); au.bellToll = () => note('bellToll', []); au.chime = () => note('chime', []); au.land = (v) => { if (au.lastKind === 'water') return; const k = Math.max(0, Math.min(1, (v - 1.5) / 7)); note('fx', ['thud', { vol: 0.12 + 0.4 * k, rate: 0.88 }]); note('step', [au.lastKind, 2.5 + 3 * k, 0.8]); };
  au.cut = () => {}; au.musicBox = () => false; au.nightTrain = () => {};
  const num = (o) => { const r = {}; for (let q = o; q && q !== Object.prototype; q = Object.getPrototypeOf(q)) for (const k of Object.getOwnPropertyNames(q)) { if (k in r) continue; let v; try { v = o[k]; } catch (e) { continue; } if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') r[k] = v; } return r; };
  K.hear = () => {
    const m = A.mode; A.mode = 'film'; const E = JSON.parse(JSON.stringify(A.ear())); A.mode = m; A.places?.update?.(0); const beds = {};
    (au.placed || []).forEach((P, i) => { const real = P.b; let r = null; P.b = { set: (v, t, pan) => { r = [+v.toFixed(4), +(pan || 0).toFixed(2)]; }, tone: () => {}, tick: () => {} }; try { P.mix(0.1); } catch (e) {} P.b = real; if (r && r[0] > 0.001) beds[i] = [real.name, ...r, +(1400 + 9500 * Math.max(0, 1 - (P.d ?? 0) / P.r) ** 1.3).toFixed(0)]; });
    Lg.env.push([+now().toFixed(3), num(env), E, beds]);
  };
})();
