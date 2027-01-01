// The rowing boats: one in the shed by grandma's house, one by the lake dock. E gets him in, W / S row, A / D turn, Shift pulls
// harder, E again steps ashore (or on to the dock, or over the side where it's deep). The hull rides the water that is
// drawn (Lake.surfaceY), leaves its wake in the ripple simulation, the blades leave rings where they bite; it stops at the
// shallows, posts and banks. Winter's ice locks them in.
import * as THREE from 'three';
import { damp, dampAngle, clamp } from '../core/noise.js';
import { KHATA, DOCK, khataWorld, khataChannelDist, khataLocal } from '../world/layout.js';

const C = [7.388, -3.1, 11.275], AIM = Math.atan2(0.848, 0.53);      // the hull in the house model: its middle and keel line, its bow's heading
const SEAT = 0.6, SEAT_S = -0.3, LOCK = [0.63, 0.82, 0.12], DRAFT = 0.23, BOW = 2.05, STERN = 1.85;

function oarGeometry() {      // along +x: the grip at -0.78, the blade's end at 1.75, the lock at 0
  const loom = new THREE.CylinderGeometry(0.02, 0.026, 2.1, 7); loom.rotateZ(Math.PI / 2); loom.translate(0.27, 0, 0);
  const blade = new THREE.BoxGeometry(0.62, 0.022, 0.15, 4, 1, 2); blade.translate(1.6, 0, 0);
  const p = blade.attributes.position; for (let i = 0; i < p.count; i++) { const k = (p.getX(i) - 1.29) / 0.62; p.setZ(i, p.getZ(i) * (0.35 + 0.65 * Math.sin(Math.min(1, k * 1.5) * Math.PI / 2))); }
  blade.computeVertexNormals();
  return [loom, blade];
}

export class Boat {
  constructor(app, scene, model, cargo, at, wood) {
    this.app = app; this.x = at.x; this.z = at.z; this.yaw = at.yaw; this.v = 0; this.w = 0; this.name = at.name; this.home = { ...at };
    this.y = 0; this.roll = 0; this.pitch = 0; this.L = { ph: -1.2, k: 0 }; this.R = { ph: -1.2, k: 0 }; this.aboard = false;
    const g = this.group = new THREE.Group(); g.name = 'boat'; g.rotation.order = 'YXZ';
    const turn = new THREE.Group(), off = new THREE.Group(); turn.rotation.y = -AIM; off.position.set(-C[0], -C[1] - DRAFT, -C[2]); turn.add(off); g.add(turn);
    off.add(model); if (cargo) off.add(cargo);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
    // no lake inside the hull: a lid across the gunwales that only writes depth, after the solid things and before the water
    const s = new THREE.Shape(), pts = [[0, BOW], [0.24, 1.55], [0.46, 1.0], [0.58, 0.3], [0.6, -0.4], [0.55, -1.1], [0.3, -1.6], [0, -STERN]];
    s.moveTo(...pts[0]); for (const [a, b] of pts.slice(1)) s.lineTo(a, b); for (const [a, b] of pts.slice(1, -1).reverse()) s.lineTo(-a, b);
    const lg = new THREE.ShapeGeometry(s); lg.rotateX(-Math.PI / 2); lg.scale(1, 1, -1);
    const lid = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide })); lid.position.y = 0.72 - DRAFT; lid.renderOrder = 1000; lid.name = 'boat-lid'; g.add(lid);
    // the oars in their locks
    const parts = oarGeometry(); this.oars = [1, -1].map((side) => {
      const o = new THREE.Group(); o.position.set(side * LOCK[0], LOCK[1] - DRAFT, LOCK[2]); o.rotation.order = 'YZX';
      for (const q of parts) { const m = new THREE.Mesh(q, wood); m.castShadow = true; o.add(m); }
      const pin = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.009, 6, 12), wood); pin.rotation.y = Math.PI / 2; pin.position.set(side * LOCK[0], LOCK[1] - DRAFT, LOCK[2]); g.add(pin);
      g.add(o); return { o, side };
    });
    scene.add(g); this.pose(0);
  }
  pt(sx, sz) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return { x: this.x + sx * c + sz * s, z: this.z - sx * s + sz * c }; }     // boat's own frame: x to port, z to the bow
  seat() { const p = this.pt(0, SEAT_S); return new THREE.Vector3(p.x, this.group.position.y + SEAT - DRAFT, p.z); }

  // may the hull lie at (x, z, yaw)? enough water under it all, and nothing solid
  fits(x, z, yaw) {
    const { lake, colliders } = this.app, s = Math.sin(yaw), c = Math.cos(yaw);
    for (const [a, b] of [[0, BOW], [0.5, 0.9], [-0.5, 0.9], [0.55, -0.7], [-0.55, -0.7], [0, -STERN]]) {
      const px = x + a * c + b * s, pz = z - a * s + b * c;
      if (lake.depthAt(px, pz) < 0.17) return false;
      if (colliders.blockTop(px, pz, 0.12, -0.2, 0) > -Infinity) return false;
      const d = colliders.surfaceHeight(px, pz, 1.4, 0); if (d.y > -0.5) return false;                     // the dock's boards
    }
    return true;
  }

  row(dt, input) {
    const { lake, audio, env } = this.app, on = !!input;
    let fwd = 0, turn = 0, hard = false;
    if (on) {
      if (input.down('w') || input.down('arrowup')) fwd += 1; if (input.down('s') || input.down('arrowdown')) fwd -= 1;
      if (input.down('a')) turn += 1; if (input.down('d')) turn -= 1; hard = input.down('shift');
      if (input.stick && (input.stick.x || input.stick.y)) { fwd = clamp(-input.stick.y, -1, 1); turn = clamp(-input.stick.x, -1, 1); }
    }
    if (env.snowCover > 0.6) fwd = turn = 0;
    // each oar has its own stroke: +1 drives the boat on, −1 backs it; turning, the outer pulls and the inner backs or rests
    const rate = (hard ? 5.6 : 3.9) * dt; let push = 0, twist = 0;
    for (const [o, side] of [[this.L, 1], [this.R, -1]]) {
      const want = clamp(fwd - side * turn * (fwd ? 0.75 : 1), -1, 1);
      o.k = damp(o.k, Math.abs(want) > 0.05 ? 0.35 + 0.65 * Math.abs(want) : 0, 5, dt);
      if (Math.abs(want) > 0.05) {
        const p0 = o.ph; o.ph += rate * Math.sign(want);
        const a = Math.sin(p0), b = Math.sin(o.ph);
        if (a <= 0 !== b <= 0 && b > 0) { const q = this.blade(side); lake.addRipple(q.x, q.z, 0.55); if (side > 0 || !fwd) audio?.splash?.(hard ? 0.32 : 0.2); }
        if (b > 0) { const f = b * want * (hard ? 1.85 : 1); push += f; twist -= side * f; if (Math.random() < dt * 9) { const q = this.blade(side); lake.addRipple(q.x, q.z, 0.18); } }
        o.ph = ((o.ph % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      } else { const rest = 5.1, d = Math.atan2(Math.sin(rest - o.ph), Math.cos(rest - o.ph)); o.ph += clamp(d, -2 * dt, 2 * dt); }
    }
    this.v += (push * 2.7 - this.v * (0.34 + 0.17 * Math.abs(this.v))) * dt;      // a light hull: some 2.4 m/s at an easy stroke, over 3.6 pulling hard, and she runs on between strokes
    this.w += (twist * 0.95 - this.w * (1.35 + 0.12 * Math.abs(this.v))) * dt;
    const nx = this.x + Math.sin(this.yaw) * this.v * dt, nz = this.z + Math.cos(this.yaw) * this.v * dt, ny = this.yaw + this.w * dt;
    if (Math.abs(this.v) + Math.abs(this.w) > 1e-3) {
      if (this.fits(nx, nz, ny)) { this.x = nx; this.z = nz; this.yaw = ny; this.stuck = 0; }
      else if (this.fits(this.x, this.z, ny)) { this.yaw = ny; this.bump(); }
      else if (this.fits(nx, nz, this.yaw)) { this.x = nx; this.z = nz; this.w *= -0.3; }
      else { this.bump(); this.w *= -0.3; if (!this.fits(this.x, this.z, this.yaw)) this.free(); }
    }
    if (Math.abs(this.v) > 0.12) lake.addHull(this.x, this.z, Math.sin(this.yaw) * Math.sign(this.v), Math.cos(this.yaw) * Math.sign(this.v), Math.abs(this.v), 0.55, 1.8);
  }
  bump() { if (Math.abs(this.v) > 0.5) { this.app.audio?.step?.('wood', 1.5); this.kick = 0.05; } this.v *= -0.25; }
  free() { for (let r = 0.1; r < 3; r += 0.15) for (let a = 0; a < 6.28; a += 0.4) if (this.fits(this.x + Math.sin(a) * r, this.z + Math.cos(a) * r, this.yaw)) { this.x += Math.sin(a) * Math.min(r, 0.12); this.z += Math.cos(a) * Math.min(r, 0.12); return; } }
  blade(side) { const o = side > 0 ? this.L : this.R, a = -0.62 * Math.cos(o.ph) * o.k; return this.pt(side * (LOCK[0] + 1.6 * Math.cos(a)), LOCK[2] - 1.6 * Math.sin(a)); }

  pose(dt) {
    const { lake, env } = this.app, h = (a, b) => { const p = this.pt(a, b); return lake.surfaceY(p.x, p.z); };
    const f = h(0, 1.4), b = h(0, -1.4), l = h(0.5, 0), r = h(-0.5, 0), t = env?.elapsed || 0;
    this.kick = damp(this.kick || 0, 0, 3, dt);
    const y = (f + b + l + r) / 4 + 0.012 * Math.sin(t * 1.3 + this.x) + (this.aboard ? -0.05 : 0), k = dt ? 1 : 0;
    this.y = k ? damp(this.y, y, 6, dt) : y;
    this.pitch = damp(this.pitch, Math.atan2(b - f, 2.8) - 0.03 * clamp(this.v, -1, 1.6) + this.kick, 4, dt || 1);
    this.roll = damp(this.roll, clamp(Math.atan2(l - r, 1), -0.06, 0.06) + 0.02 * Math.sin(t * 0.9 + this.z) + this.w * 0.06, 4, dt || 1);
    const g = this.group; g.position.set(this.x, this.y, this.z); g.rotation.set(this.pitch, this.yaw, this.roll);
    for (const { o, side } of this.oars) {
      const s = side > 0 ? this.L : this.R, sweep = 0.62 * Math.cos(s.ph) * s.k, dip = s.k > 0.02 ? Math.sin(s.ph) : -0.35;
      // the hands go ahead as the blade goes astern; in the water the blade stands on edge, coming back it lies flat
      o.rotation.set((dip > 0 ? 1.45 : 0.15) * Math.min(1, s.k * 3), (side > 0 ? 0 : Math.PI) + side * -(-sweep), -0.33 * Math.max(-0.45, dip) * (0.4 + 0.6 * s.k) - 0.2);
    }
  }
  update(dt, input) { this.row(dt, input); this.pose(dt); }

  // ---- clear of the bank. She lies among posts and reeds, where the first pull of the oars would only run her aground: so he takes her
  // out himself, by the way the water goes, to where there is room to row.
  open(x, z, R) { const { lake } = this.app; for (let i = 0; i < 14; i++) for (const r of [R, R * 0.55]) if (lake.depthAt(x + Math.sin(i * 0.449) * r, z + Math.cos(i * 0.449) * r) < 0.45) return false; return true; }
  wayOut() {
    if (this.open(this.x, this.z, 7)) return null; const { lake, colliders } = this.app, S = 0.6, W = 140, c = W >> 1, from = new Int32Array(W * W).fill(-2), q = [c * W + c], pass = (x, z) => { for (const [a, b] of [[0, 0], [0.62, 0], [-0.62, 0], [0, 0.62], [0, -0.62]]) if (lake.depthAt(x + a, z + b) < 0.19 || colliders.blockTop(x + a, z + b, 0.1, -0.2, 0) > -Infinity) return false; return true; }; from[q[0]] = -1;
    for (let h = 0; h < q.length; h++) { const k = q[h], i = k % W, j = (k / W) | 0, x = this.x + (i - c) * S, z = this.z + (j - c) * S;
      if (h && this.open(x, z, 9)) { const P = []; for (let n = k; n >= 0; n = from[n]) P.push([this.x + (n % W - c) * S, this.z + (((n / W) | 0) - c) * S]); P.reverse(); for (let r = 0; r < 6; r++) for (let n = 1; n < P.length - 1; n++) { P[n][0] = (P[n - 1][0] + 2 * P[n][0] + P[n + 1][0]) / 4; P[n][1] = (P[n - 1][1] + 2 * P[n][1] + P[n + 1][1]) / 4; } return P; }
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b, m = v * W + u; if (u < 1 || v < 1 || u > W - 2 || v > W - 2 || from[m] !== -2) continue; from[m] = -3; if (pass(x + a * S, z + b * S)) { from[m] = k; q.push(m); } } }
    return null;
  }
  // one frame of that; true once she is clear
  leave(dt) {
    const O = this.out ||= { P: this.wayOut(), i: 0, v: 0, t: 0 }; O.t += dt; if (!O.P || O.t > 22) { this.out = null; return true; }
    const P = O.P, near = () => Math.hypot(P[O.i][0] - this.x, P[O.i][1] - this.z); while (O.i < P.length - 1 && near() < 1.3) O.i++; const last = O.i === P.length - 1, d = near(), to = Math.atan2(P[O.i][0] - this.x, P[O.i][1] - this.z), off = Math.atan2(Math.sin(to - this.yaw), Math.cos(to - this.yaw));
    if (O.back == null) O.back = Math.abs(off) > 1.9; const e = O.back ? Math.atan2(Math.sin(off + Math.PI), Math.cos(off + Math.PI)) : off, want = (O.back ? -1.3 : 2.1) * Math.max(0.12, Math.cos(e)) * (last ? clamp(d / 2.5, 0.35, 1) : 1);
    O.v = damp(O.v, want, 1.6, dt); this.w = damp(this.w, clamp(e * 1.5, -0.8, 0.8), 3, dt); this.yaw += this.w * dt; const m = Math.abs(O.v) * dt, h = O.back ? this.yaw + Math.PI : this.yaw, k = clamp(1 - Math.abs(e) / 1.2, 0, 1), a = h + e * k; this.x += Math.sin(a) * m; this.z += Math.cos(a) * m; this.v = O.v;
    const rate = (2.6 + Math.abs(O.v) * 0.7) * dt; for (const [o, side] of [[this.L, 1], [this.R, -1]]) { o.k = damp(o.k, 0.85 - 0.35 * clamp(side * e, 0, 1), 4, dt); const a = Math.sin(o.ph); o.ph = (o.ph + rate * Math.sign(O.v || 1) + 6.2831853) % 6.2831853; if (a <= 0 && Math.sin(o.ph) > 0) { const q = this.blade(side); this.app.lake.addRipple(q.x, q.z, 0.5); if (side > 0) this.app.audio?.splash?.(0.18); } }
    if (Math.abs(this.v) > 0.12) this.app.lake.addHull(this.x, this.z, Math.sin(this.yaw) * Math.sign(this.v), Math.cos(this.yaw) * Math.sign(this.v), Math.abs(this.v), 0.55, 1.8);
    if (last && d < 1.1) { this.out = null; return true; } this.pose(dt); return false;
  }

  // at rest she is solid (he swims round her, boards with E); under way her own box would be in her way
  solid(on) {
    const { colliders } = this.app; if (on === !!this.box) return;
    if (this.box) { colliders.remove(this.box); this.box = null; return; }
    this.box = colliders.addBox(this.x + Math.sin(this.yaw) * 0.1, this.z + Math.cos(this.yaw) * 0.1, 0.5, 1.75, this.yaw, 'hull', -3, 1.0); this.box.stand = null;
  }

  // where he can step off: dry ground or boards within reach, the nearest
  landing() {
    const { terrain, colliders } = this.app; let best = null, bd = 1e9;
    for (let r = 0.9; r <= 3.4; r += 0.25) for (let i = 0; i < 24; i++) {
      const a = i / 24 * Math.PI * 2, x = this.x + Math.sin(a) * r, z = this.z + Math.cos(a) * r, q = hullDist(this, x, z); if (q < 0.7) continue;
      const g = terrain.height(x, z), s = colliders.surfaceHeight(x, z, 1.6, 0), y = Math.max(g, s.y);
      if (y < -0.12 || y > 1.7 || colliders.blockTop(x, z, 0.34, y) > -Infinity) continue;
      const d = q + Math.max(0, 0.05 - y) * 6; if (d < bd) { bd = d; best = new THREE.Vector3(x, y, z); }
    }
    return best;
  }
}
// distance from the hull's keel line
function hullDist(b, x, z) { const dx = x - b.x, dz = z - b.z, s = clamp(dx * Math.sin(b.yaw) + dz * Math.cos(b.yaw), -STERN, BOW); return Math.hypot(dx - Math.sin(b.yaw) * s, dz - Math.cos(b.yaw) * s); }

export class Boats {
  constructor(app, scene) {
    this.app = app; this.list = []; const kh = app.khata; if (!kh?.boatModel) return;
    const wood = new THREE.MeshStandardMaterial({ color: '#8d6a48', roughness: 0.85, map: kh.woodMap || null });
    const [sx, sz] = khataWorld(C[0], C[2]);
    this.list.push(new Boat(app, scene, kh.boatModel.clone(true), kh.cargoModel, { x: sx, z: sz, yaw: AIM + KHATA.yaw, name: 'grandma’s boat' }, wood));
    this.list.push(new Boat(app, scene, kh.boatModel, null, { x: DOCK.x + 2.55, z: DOCK.z - DOCK.len + 7, yaw: Math.PI + 0.1, name: 'the boat' }, wood));
    for (const b of this.list) b.solid(true);
    app.lake.hiddenDuringReflection?.push?.(...this.list.flatMap((b) => b.group.children.filter((c) => c.name === 'boat-lid')));
  }
  near(p, r = 2.9) { let best = null, bd = r; for (const b of this.list) { const d = hullDist(b, p.x, p.z) + 0.6; if (d < bd && Math.abs(p.y - b.y) < 2.2) { bd = d; best = b; } } return best; }
  update(dt) { for (const b of this.list) if (!b.aboard && Math.hypot(b.x - this.app.camera.position.x, b.z - this.app.camera.position.z) < 160) { const still = Math.abs(b.v) < 0.03 && Math.abs(b.w) < 0.03; if (still) b.v = b.w = 0; b.solid(still); b.update(dt, null); } }

  // the activity: over the side, sit down, row, step off again
  board(b) {
    const { player, cam, env } = this.app, A = this.app.activities, w = player.w;
    if (env.snowCover > 0.6) { A.toast('Frozen in. The boat will have to wait for the thaw.', 3.5); return; }
    player.locked = true; b.aboard = true; b.solid(false); player.air = player.windup = null; player.vel.set(0, 0); player.vy = 0;
    const start = player.pos.clone(); let t = 0, phase = 'in', out = null, idle = 0, dive = false;
    const root = () => { const s = b.seat(); s.y -= 0.42; return s; };
    b.R.k = b.L.k = 0;
    A.active = {
      kind: 'row', label: 'on the lake', exitText: 'Step ashore',
      update: (dt, input) => {
        t += dt;
        const rowing = phase === 'row' || phase === 'off'; if (phase === 'off') { if (b.leave(dt)) { phase = 'row'; A.toast('All yours. W and S to row, A and D to turn, Shift to pull harder. E to step out.', 5); } } else b.update(dt, rowing ? input : null);
        if (phase === 'in') {
          const k = Math.min(1, t / 1.15), e = k * k * (3 - 2 * k), r = root();
          player.pos.lerpVectors(start, r, e); player.pos.y += Math.sin(e * Math.PI) * 0.45; player.yaw = dampAngle(player.yaw, b.yaw, 6, dt);
          if (k > 0.35 && w.mode !== 'row') w.setMode('row'); w.speed = 0; player.swimming = false; player.inWater = false;
          if (k >= 1) { b.kick = 0.03; b.out = null; if (b.open(b.x, b.z, 7)) { phase = 'row'; A.toast('W and S to row, A and D to turn, Shift to pull harder. E to step out.', 5); } else { phase = 'off'; A.toast('He takes her out past the reeds…', 3); } }
        } else if (rowing) {
          player.pos.copy(root()); player.yaw = b.yaw; w.speed = 0;
          w.row = [b.L, b.R];
          // the camera swings in behind the stern when the mouse has been still a while
          idle = Math.abs(b.v) > 0.3 && performance.now() - input.lastMouse > 1800 ? Math.min(1, idle + dt * 0.5) : 0; if (idle) cam.yaw = dampAngle(cam.yaw, b.yaw + Math.PI, 0.9 * idle, dt);
          this.lt = (this.lt || 0) - dt; if (this.lt <= 0) { this.lt = 0.3; out = b.landing(); const s = out ? 'Step ashore' : 'Slip into the water'; if (A.active.exitText !== s) { A.active.exitText = s; A.showPrompt(s); } }
          if ((input.hit('e') || input.hit('escape')) && t > 1.6) {
            out = b.landing(); dive = !out; if (!out) { const p = b.pt(1.25, 0); out = new THREE.Vector3(p.x, -0.6, p.z); }
            phase = 'out'; t = 0; b.out = null; start.copy(player.pos); A.showPrompt(null);
          }
        } else {
          const k = Math.min(1, t / 0.95), e = k * k * (3 - 2 * k);
          player.pos.lerpVectors(start, out, e); player.pos.y += Math.sin(e * Math.PI) * 0.5;
          if (k > 0.25 && w.mode !== 'idle') w.setMode('idle');
          player.yaw = dampAngle(player.yaw, Math.atan2(out.x - start.x, out.z - start.z), 7, dt);
          if (k >= 1) { player.locked = false; b.aboard = false; A.active = null; A.showPrompt(null); player.vy = 0; if (dive) player._splash?.(1.4); }
        }
      },
    };
  }
}
export const inChannel = (x, z) => { const [lx, lz] = khataLocal(x, z); return khataChannelDist(lx, lz) < 2.1; };
