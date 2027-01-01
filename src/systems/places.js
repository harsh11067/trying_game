// The small sounds of each place, heard where they are made: the clocks, the stoves and their kettles, the mill's belts, the lens
// clockwork at the top of the tower, washing and a halyard in the wind. All are one-shots from the bank, placed and faded by
// distance from the camera; nothing runs when he is far away. Also says what is underfoot in a building, for his steps.
import * as THREE from 'three';
import { SpotBed } from './recordings.js';
import { coastDist, forestDensity, CEDAR_WOOD, FACTORY, FACTORY_YARD } from '../world/layout.js';

const inYard = (x, z) => { const a = x - FACTORY.x, b = z - FACTORY.z, Y = FACTORY_YARD; return a > Y.x0 && a < Y.x1 && b > Y.z0 && b < Y.z1; };

const V = () => new THREE.Vector3(), rnd = (a, b) => a + Math.random() * (b - a);

export class Places {
  constructor(app, audio) {
    this.app = app; this.audio = audio; this.src = []; this.v = V(); this.r = V(); this.n = 0; const L = app.lighthouse, K = app.khata, T = app.treehouse, F = app.factory;
    // { at, r: how far it carries, every: [seconds between], fx, vol, rate, on() 0..1, room: heard only by those inside }
    const add = (o) => { o.t = rnd(0, o.every ? o.every[1] : 1); this.src.push(o); };
    const fire = (at, on, vol = 0.06) => add({ at, r: 7, every: [0.9, 3.2], fx: 'crackle', vol, rate: [0.85, 1.2], on, rev: 0.12 }), kettle = (at, on, vol = 0.05) => add({ at, r: 4.5, every: [1.1, 1.35], fx: 'simmer', vol, rate: [0.94, 1.06], on });
    if (T?.interior) { const w = (x, y, z) => T.interior.localToWorld(V().set(x, y, z)); fire(w(0.2, 0.45, 0.9), () => T.insideW); kettle(w(0.24, 0.75, 0.85), () => T.insideW); add({ at: w(0, 2.7, 1.5), r: 7, every: [14, 34], fx: 'creak', vol: 0.05, rate: [0.7, 1], on: () => T.insideW * (0.3 + app.env.wind), rev: 0.15 }); }
    if (K?.inner) { fire(K.toWorld(-1.6, 0.7, -1.2), () => K.insideW); kettle(K.toWorld(-1.2, 1.1, -1.12), () => K.insideW, 0.06); }
    if (L?.model) {
      fire(L.W(-2.8, 1.0, -4.8), () => (L.isDark(this.who) ? L.insideW : 0)); kettle(L.W(-2.82, 1.5, -4.8), () => (L.isDark(this.who) ? L.insideW : 0));
      this.pawl = L.W(0, 15.4, 3.2);                                       // the lens turns on clockwork: a pawl drops every so often, tock by tock
      add({ at: this.pawl, r: 11, every: [0.62, 0.62], fx: 'pawl', vol: 0.085, rate: [0.97, 1.03], on: () => (L.inHouse(this.who) ? 0 : 1), rev: 0.2 });
      add({ at: L.W(-6, 1.5, -5.2), r: 13, every: [1.3, 3.8], fx: 'sheet', vol: 0.12, rate: [0.8, 1.15], on: () => (1 - L.insideW * 0.92) * Math.min(1, 0.25 + app.env.wind) }); this.pole = L.flagNode ? new THREE.Box3().setFromObject(L.flagNode).getCenter(V()) : null;
      if (this.pole) add({ at: this.pole.clone().setY(L.padY + 3), r: 17, every: [0.9, 5.5], fx: 'ting', vol: 0.05, rate: [0.92, 1.08], on: () => (1 - L.insideW * 0.95) * Math.min(1, 0.15 + app.env.wind), rev: 0.1 });
      add({ at: L.W(0, 8, 3.2), r: 12, every: [9, 24], fx: 'creak', vol: 0.045, rate: [0.5, 0.7], on: () => (L.inShaft(this.who) ? 1 : 0), rev: 0.5 });
    }
    if (F?.works) { for (const [x, y, z, p] of [[-6.2, 3.2, 1.2, 0.9], [-1, 3, 1.4, 0.74], [2.2, 2.8, 1.6, 0.82], [6.6, 2.4, -0.6, 1.0]]) add({ at: F.toWorld(x, z, y), r: 9, every: [p, p], fx: 'belt', vol: 0.06, rate: [0.9, 1.05], on: () => F.spin, rev: 0.25 }); fire(F.toWorld(-3.4, -2.5, 0.9), () => 0.4 + 0.6 * F.insideW, 0.12); }
    if (app.life) app.life.onTick = (at, s) => this.at(s > 0 ? 'tick' : 'tock', at, 6.5, 0.07, 1, 0.1);
    this.who = app.player.pos;
  }
  // the long sounds: a wheel turning, water in a flume, fires, the boiler under the works
  long() {
    const a = this.audio, f = this.app, N = f.finds, T = f.treehouse, K = f.khata, F = f.factory, L = f.lighthouse, tr = f.trail, bed = (n, of, o) => { of = of.filter(Boolean); if (of.length) new SpotBed(a, n, of, o).cam = () => f.camera; };
    if (N?.wheelAt) { bed('mill', [{ at: N.wheelAt, on: () => Math.min(1, N.w / 0.95) }], { r: 52, vol: 0.62 }); bed('brook', [{ at: N.source, on: () => 0.9 }, { at: N.mouth, on: () => 0.4 + 0.6 * (N.flow ?? 1) }], { r: 24, vol: 0.5 }); }
    if (N?.basinMouth) bed('brook', [{ at: N.basinMouth, on: () => (f.env.snowCover > 0.85 ? 0 : 1) }], { r: 13, vol: 0.3 });
    const w = T?.interior && T.interior.localToWorld(V().set(0.2, 0.45, 0.9)); bed('hearth', [w && { at: w, on: () => T.insideW }, K?.inner && { at: K.toWorld(-1.6, 0.7, -1.2), on: () => K.insideW }, L?.model && { at: L.W(-2.8, 1.0, -4.8), on: () => (L.isDark(this.who) ? L.insideW : 0) }], { r: 9, vol: 0.5, inside: true });
    if (tr?.fire) bed('fire', [{ at: tr.fire.pos, on: () => (tr.fire.lit ? 1 : 0) }], { r: 26, vol: 0.62 });
    if (F?.works) bed('boiler', [{ at: F.toWorld(-3.4, -2.5, 0.9), on: () => 0.25 + 0.75 * F.insideW }], { r: 26, vol: 0.6, rev: 0.1 });
  }
  at(fx, p, r, vol, rate = 1, rev = 0) {
    const cam = this.app.camera, d = cam.position.distanceTo(p); if (d > r) return 0; this.v.subVectors(p, cam.position).normalize(); this.r.set(1, 0, 0).applyQuaternion(cam.quaternion);
    const v = vol * (1 - d / r) ** 1.4; this.n++; this.audio.fx(fx, { vol: v, rate, pan: this.v.dot(this.r) * Math.min(1, d / 2) * 0.8, rev }); return v;
  }
  update(dt, who) {
    this.who = who || this.app.player.pos; const a = this.audio, f = this.app; if (!a.started || a.muted) return; if (!this.laid) { this.laid = true; this.long(); } const cam = f.camera.position;
    const shaft = f.lighthouse?.inShaft?.(this.who), hall = f.factory?.insideW > 0.5; a.roomRev = shaft ? 0.45 : hall ? 0.22 : 0.02; a.roomSmall = shaft || hall ? 0.1 : 0.5 * Math.max(f.treehouse?.insideW || 0, f.khata?.insideW || 0, f.lighthouse?.insideW || 0);
    // timber complains when the wind leans on it: the house in the tree at each strong gust, more of it the harder it blows
    if (f.treehouse?.interior && (this.creakT = (this.creakT ?? 4) - dt) < 0 && a.gust > 0.42) { const T = f.treehouse, at = this.v2 || (this.v2 = V()); at.copy(T.doorPos); at.y += rnd(-3, 3); at.x += rnd(-3, 3); at.z += rnd(-4, 1); this.at('creak', at, 15, 0.1 + 0.16 * a.gust, rnd(0.82, 1.08), 0.12); this.creakT = rnd(3, 13) / (0.4 + a.gust); }
    for (const s of this.src) { if ((s.t -= dt) > 0) continue; s.t += rnd(...s.every); if (s.t < 0) s.t = s.every[0]; if (cam.distanceToSquared(s.at) > s.r * s.r) continue; const k = s.on ? s.on() : 1; if (k > 0.03) this.at(s.fx, s.at, s.r, s.vol * k, rnd(...s.rate), s.rev || 0); }
  }
  // what he treads on in a building ('wood' is what the player says for every raised surface)
  ground(kind, p) {
    if (kind === 'water') return kind; const f = this.app, L = f.lighthouse;
    if (L?.model) { if (L.inShaft(p)) { const t = L.towerLocal(p); return t.h < 0.6 ? 'stone' : 'iron'; } if (L.inLantern(p) || L.onGallery(p)) return 'stone'; }
    if (f.factory?.isInside?.(p)) return 'stone';
    if (f.treehouse?.interior && f.treehouse.isInside(p)) { const q = this.v.copy(p); f.treehouse.interior.worldToLocal(q); if (Math.abs(q.x - 0.24) < 0.95 && Math.abs(q.z - 2.42) < 0.6 || Math.hypot(q.x + 0.84, q.z - 1.5) < 0.5) return 'wool'; }
    if (kind === 'wood') return /^(rock|cairn|steps|khata-ledge)$/.test(f.player.surface || '') ? 'stone' : 'wood';
    // out of doors: snow, the beach, wet and dry road, the gravel of the yards and the high path, fallen leaves, needles, grass
    const P = f.player, T = f.terrain, y = T.height(p.x, p.z), snow = f.env.snowCover; if (P.surface) return 'stone'; if (P.onIce) return snow > 0.3 ? 'snow' : 'stone'; if (snow > 0.5) return 'snow';
    if (y < 3.2 && coastDist(p.x, p.z) < 26) return 'sand'; const wet = Math.max(T.uniforms.uWet.value, f.env.rain);
    if (kind === 'dirt') return inYard(p.x, p.z) || y > 17 ? 'gravel' : wet > 0.4 ? 'mud' : 'dirt';
    if (Math.hypot(p.x - CEDAR_WOOD.x, p.z - CEDAR_WOOD.z) < CEDAR_WOOD.r * 0.9) return 'needles';
    const d = forestDensity(p.x, p.z), i = Math.floor(p.x / 2.2), j = Math.floor(p.z / 2.2), r = Math.abs(Math.sin(i * 127.1 + j * 311.7) * 43758.5453) % 1; return y < 30 && r < d * (f.env.autumnW > 0.4 ? 1.5 : 0.12) ? 'leaves' : y > 34 ? 'gravel' : 'grass';
  }
}
