// A small film engine: plays a list of shots with the real valley as the set and the real wanderer as the actor.
// A shot: { env: {hour, season, rain, freeze}, cam(u, t, C): sets C.pos, C.look, C.fov, C.roll, dof: {focus, r} or fn(u, C), ren: {at, yaw, path,
// speed, gaze, mode} or absent (he is not in it), grade: {cold, sat, vig, exp}, lines: [text or {t, hold, voice}], music, enter(app), tick(dt, t, u), exit(app), min, cut }
// The words set the pace: a shot lasts as long as its lines take to read. Space, Enter or a click moves on; Escape or Skip ends it.
import * as THREE from 'three';
import { Score } from './score.js';

const STILL = { down: () => false, hit: () => false, mdx: 0, mdy: 0, wheel: 0, lastMouse: 0 };
const readTime = (s) => Math.max(2.4, 1.2 + s.split(/\s+/).length * 0.27);
const ease = (u) => u * u * (3 - 2 * u);
const FADE = 0.75, GAP = 0.45;

export class Cinema {
  constructor(app) {
    this.app = app; this.on = false; this.score = new Score(app.audio); this.C = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 40, roll: 0 };
    this.focus = new THREE.Vector3(); this.black = 0; this.calm = matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const el = this.el = document.getElementById('film'); this.words = el.querySelector('.film-words'); this.skipBtn = document.getElementById('film-skip');
    this.skipBtn.onclick = (e) => { e.stopPropagation(); this.skip(); };
    el.addEventListener('click', () => this.nudge());
    addEventListener('keydown', (e) => {
      if (!this.on || e.repeat) return;
      if (e.key === 'Escape') { e.preventDefault(); this.skip(); } else if (e.key === ' ' || e.key === 'ArrowRight' || (e.key === 'Enter' && document.activeElement !== this.skipBtn)) { e.preventDefault(); this.nudge(); }
    });
  }

  play(film, onEnd) {
    const a = this.app, env = a.env, p = a.player; if (this.on) return;
    this.sky = null; this.film = film; this.onEnd = onEnd; this.on = true; this.i = -1; this.over = false; this.skipped = false;
    this.back = { mode: a.mode, hour: env.hour, season: env.season, blend: env.seasonBlend, rain: env.rain, cloud: env.cloudCover, forced: env.forcedWeather, scale: env.timeScale, freeze: a.lake.u.uFreeze.value, pos: p.pos.clone(), yaw: p.yaw, cold: 0, running: a.factory?.running, spin: a.factory?.spin, fire: a.trail?.fire.lit };
    a.mode = 'film'; p.w.composed = true; p.w.fidget = null; p.locked = false; p.auto = null; p.vel.set(0, 0);
    document.body.classList.add('filming'); this.el.classList.remove('hidden'); this.el.setAttribute('aria-hidden', 'false'); this.words.textContent = ''; this.words.className = 'film-words';
    this.score.begin(); if (a.audio.ctx) a.audio.filmDuck?.(true); setTimeout(() => this.el.focus({ preventScroll: true }), 60); if (a.orchard) a.orchard.fruitMesh.visible = false;      // blossom and ripe fruit never hang together in a picture
    this.black = 0; this.cutTo(0);
  }

  // when the words come and go, and when the shot is over
  time(shot) {
    let t = shot.lead ?? (shot.cut === 'soft' ? 0.35 : 0.9); const L = [];
    for (const l of shot.lines || []) { const o = typeof l === 'string' ? { t: l } : l, d = o.hold ?? readTime(o.t); L.push({ ...o, a: t, b: t + d }); t += d + (o.gap ?? GAP); }
    return { L, dur: Math.max(shot.min || 0, t + (shot.tail ?? 0.25)) };
  }

  cutTo(i) {
    this.app.audio.cut?.();
    const a = this.app, env = a.env, prev = this.shot; prev?.exit?.(a, this);
    const s = this.shot = this.film.shots[i]; this.i = i; this.t = 0; this.T = 0; this.said = -1; const { L, dur } = this.time(s); this.L = L; this.dur = dur;
    const E = s.env; this.settle = 0;
    if (E) {
      env.hour = E.hour ?? env.hour; if (E.season != null) env.season = env.seasonBlend = E.season;
      env.forcedWeather = E.rain ? 'rain' : 'clear'; env.rain = E.rain || 0; env.cloudCover = E.cloud ?? 0.42; this.sky = { rain: env.rain, cloud: env.cloudCover }; this.drift = E.drift || 0;
      env.timeScale = 0; env.update(0); a.lake.u.uFreeze.value = E.freeze ?? (env.snowCover > 0.6 ? 1 : 0); a.sky.map.flush(); this.settle = s.settle ?? 5;
    }
    const R = s.ren; this.show(!!R);
    if (R) {
      const p = a.player, [x, z] = R.at || (R.path ? R.path[0] : [p.pos.x, p.pos.z]); p.pos.set(x, R.y ?? Math.max(a.terrain.height(x, z), a.colliders.surfaceHeight(x, z, R.on ?? 50, 0.6).y), z); if (R.yaw != null) p.yaw = R.yaw;
      p.vel.set(0, 0); p.air = null; p.swimming = false; this.leg = 1; p.locked = !!R.mode; if (R.mode) p.w.setMode(R.mode); else p.w.setMode('idle'); p.w.speed = 0;
      if (R.path) { const q = R.path[1]; p.yaw = Math.atan2(q[0] - x, q[1] - z); p.vel.set(Math.sin(p.yaw), Math.cos(p.yaw)).multiplyScalar(R.speed || 1.3); }
    }
    s.enter?.(a, this); if (s.music !== undefined) this.score.to(s.music);
    const G = s.grade || {}, P = a.film.print.material.uniforms; P.uCold.value = G.cold ?? 0; P.uSat.value = G.sat ?? 1.16; P.uVig.value = G.vig ?? 0.6; a.exposureK = G.exp ?? 1;
    // rooms are lit at once, not faded up as if he had just walked in
    this.aim(0); this.place(); for (const r of [a.treehouse, a.factory, a.khata, a.lighthouse]) if (r) r.insideW = r.isInside(this.C.pos) ? 1 : 0;
    a.shadeEye = 0; a.film.hasPrev = false;
  }
  show(v) { const a = this.app; for (const o of [a.rig?.model, a.rig?.hatHolder, a.rig?.rodHolder, a.player.w.root]) if (o) o.visible = v; }

  aim(u) { const C = this.C; C.fov = 40; C.roll = 0; this.shot.cam(this.calm ? 0.5 : u, this.calm ? 0 : this.t, C, this.app); }
  place() {
    const c = this.app.camera, C = this.C; c.position.copy(C.pos); c.up.set(0, 1, 0); c.lookAt(C.look); if (C.roll) c.rotateZ(C.roll);
    // the picture is cut to a wide frame: keep the same width of view on any window
    const asp = c.aspect, half = Math.tan(C.fov * Math.PI / 360), f = asp < 1.5 ? 2 * Math.atan(half * Math.min(1.9, 1.5 / asp)) * 180 / Math.PI : C.fov;
    if (Math.abs(c.fov - f) > 1e-3) { c.fov = f; c.updateProjectionMatrix(); } this.focus.copy(C.pos);
  }

  nudge() {                                                      // on to the next words, or the next shot
    if (!this.on || this.over || this.settle > 0) return;
    const n = this.L.find((l) => l.a > this.T + 0.05); if (n && this.L[this.L.indexOf(n) - 1]?.a <= this.T) this.T = n.a; else if (n) this.T = n.a; else this.T = Math.max(this.T, this.dur - (this.fades() ? FADE : 0.02));
  }
  skip() { if (!this.on || this.skipped) return; this.skipped = true; this.over = true; this.score.to(null); this.say(null); }
  fades() { const n = this.film.shots[this.i + 1]; return !n || n.env || n.cut === 'black'; }

  say(l) {
    const w = this.words; w.classList.remove('on'); clearTimeout(this.sayT); if (!l) return;
    this.sayT = setTimeout(() => { w.className = `film-words ${l.voice || ''}`; if (l.html) w.innerHTML = l.html; else w.textContent = l.t; void w.offsetWidth; w.classList.add('on'); }, 260);
  }

  update(dt) {
    const a = this.app, s = this.shot, p = a.player, P = a.film.print.material.uniforms; this.score.update();
    if (this.settle > 0) { this.settle--; this.black = 0; } else { this.t += dt; this.T += dt; }
    const out = this.over || (this.fades() && this.T > this.dur - FADE), want = this.settle > 0 || out ? 0 : 1;
    this.black += Math.sign(want - this.black) * Math.min(Math.abs(want - this.black), dt / (this.over ? 0.5 : s.fadeIn && want ? s.fadeIn : FADE));
    P.uFade.value = (s.dark ? 0 : 1) * ease(this.black);
    if (this.over && this.black <= 0) return this.finish();
    if (!this.over && this.T >= this.dur) { if (this.i + 1 >= this.film.shots.length) { this.over = true; return; } this.cutTo(this.i + 1); return; }
    const k = this.L.findIndex((l) => this.T >= l.a && this.T < l.b); if (k !== this.said && !this.over) { this.said = k; this.say(k < 0 ? null : this.L[k]); }
    if (this.drift) a.env.hour += this.drift * dt; if (this.sky) { a.env.rain = this.sky.rain; a.env.cloudCover = this.sky.cloud; }     // the weather of a shot holds still
    // the actor
    const R = s.ren; p.auto = null;
    if (R?.path) {
      let q = R.path[Math.min(this.leg, R.path.length - 1)]; while (this.leg < R.path.length - 1 && Math.hypot(q[0] - p.pos.x, q[1] - p.pos.z) < 0.9) q = R.path[++this.leg];
      const dx = q[0] - p.pos.x, dz = q[1] - p.pos.z, d = Math.hypot(dx, dz); if (d > 0.5) p.auto = { dx: dx / d, dz: dz / d, speed: R.speed || 1.3 };
    }
    if (this.settle <= 0 || R) p.update(this.settle > 0 ? 0.0001 : dt, STILL, 0, a.env.elapsed, R?.gaze ? (typeof R.gaze === 'function' ? R.gaze(this.t) : R.gaze) : {});
    const u = Math.min(1, this.T / this.dur); this.u = this.u == null || this.t < dt * 1.5 ? 0 : this.u + (this.t / Math.max(this.t, this.dur) - this.u) * Math.min(1, dt * 4);
    this.aim(Math.min(1, this.t / this.dur)); s.tick?.(dt, this.t, u, a, this); this.place();
    const D = typeof s.dof === 'function' ? s.dof(Math.min(1, this.t / this.dur), this.C, a) : s.dof; a.lensHeld = true; a.film.dof.amount = D ? D.k ?? 1 : 0; if (D) { a.film.dof.focus = D.at ? this.C.pos.distanceTo(D.at) : D.focus; a.film.dof.r = D.r ?? 7.5; }
  }

  finish() {
    const a = this.app, env = a.env, b = this.back, p = a.player, P = a.film.print.material.uniforms; this.shot?.exit?.(a, this); this.shot = null; this.on = false;
    Object.assign(env, { hour: b.hour, season: b.season, seasonBlend: b.blend, rain: b.rain, cloudCover: b.cloud, forcedWeather: b.forced, timeScale: b.scale || 1 }); env.update(0); a.lake.u.uFreeze.value = b.freeze; a.sky.map.flush();
    if (a.factory) { a.factory.running = b.running; a.factory.spin = b.spin; } a.trail?.lightFire(b.fire); p.pos.copy(b.pos); p.yaw = b.yaw; p.vel.set(0, 0); p.auto = null; p.locked = false; p.w.setMode('idle'); this.show(true);
    a.lensHeld = false; a.film.dof.r = 7.5; a.film.dof.amount = 0; P.uCold.value = 0; P.uSat.value = 1.16; P.uVig.value = 0.5; a.exposureK = 1; a.camera.up.set(0, 1, 0); a.film.hasPrev = false;
    for (const r of [a.treehouse, a.factory, a.khata, a.lighthouse]) if (r) r.insideW = r.isInside(p.pos) ? 1 : 0;
    if (a.orchard) a.orchard.fruitMesh.visible = true; document.body.classList.remove('filming'); this.el.classList.add('hidden'); this.el.setAttribute('aria-hidden', 'true'); this.say(null); this.score.end(); a.audio.filmDuck?.(false);
    p.w.composed = false; a.mode = b.mode; this.onEnd?.(this.skipped);
    // the valley comes up out of the black
    this.black = 0; const up = () => { if (this.on) return; this.black = Math.min(1, this.black + 1 / 45); P.uFade.value = ease(this.black); if (this.black < 1) requestAnimationFrame(up); }; up();
  }
}
