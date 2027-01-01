// Input, third-person camera rig and the player controller that drives the wanderer.
import * as THREE from 'three';
import { Wanderer } from './wanderer.js';
import { damp, dampAngle, clamp } from '../core/noise.js';
import { START, WATER_LEVEL, playLimit } from '../world/layout.js';
import { CROWN_BASE } from '../world/forest.js';

const GRAV = 15.5, MAX_JUMP = 1.45;      // m/s², and the tallest thing he can get over (a good running vault)

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();
    this.mdx = 0; this.mdy = 0; this.wheel = 0;
    this.lastMouse = 0;
    this.dragging = false;
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      this.keys.add(k); this.pressed.add(k);
      if ([' ', 'arrowup', 'arrowdown'].includes(k)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    addEventListener('blur', () => this.keys.clear());
    this.mouseDown = false; this.clicked = false; this.downAt = 0; this.dragDist = 0;
    canvas.addEventListener('mousedown', (e) => { this.dragging = true; this.mouseDown = true; this.downAt = performance.now(); this.dragDist = 0; this.mx = e.clientX; this.my = e.clientY; canvas.focus(); });
    addEventListener('mouseup', () => {
      if (this.mouseDown && this.dragDist < 6 && performance.now() - this.downAt < 350) this.clicked = true;
      this.dragging = false; this.mouseDown = false;
    });
    addEventListener('mousemove', (e) => {
      if (this.dragging || document.pointerLockElement === canvas) { this.mdx += e.movementX; this.mdy += e.movementY; this.dragDist += Math.abs(e.movementX) + Math.abs(e.movementY); this.lastMouse = performance.now(); }
    });
    canvas.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  down(k) { return this.keys.has(k); }
  hit(k) { return this.pressed.has(k); }
  endFrame() { this.pressed.clear(); this.mdx = 0; this.mdy = 0; this.wheel = 0; this.clicked = false; }
}

export class CameraRig {
  constructor(camera, terrain, colliders) {
    this.camera = camera; this.terrain = terrain; this.colliders = colliders;
    this.tmpList = []; this.occl = 6;
    this.yaw = Math.PI * 0.0; this.pitch = 0.22; this.dist = 6.2; this.distTarget = 6.2;
    this.target = new THREE.Vector3();
    this.shot = null; this.shotW = 0;
    this.tmp = new THREE.Vector3();
    this.lookAt = new THREE.Vector3();
    this.fov = 55;
  }
  // is this point inside a spruce crown? (the forest is dense; keep the camera between the trunks)
  inCrown(x, y, z) {
    if (!this.colliders) return false;
    for (const o of this.colliders.nearby(x, z, 5, this.tmpList)) {
      if (o.tag !== 'tree' || !o.h) continue;
      const d = Math.hypot(x - o.x, z - o.z);
      if (d > o.w * 0.3 + 0.4) continue;
      const f = (y - this.terrain.height(o.x, o.z)) / o.h;
      if (f < 0 || f > 1.05) continue;
      if (o.broad) { const r = f < 0.24 ? o.trunk + 0.25 : 0.26 * o.w * Math.sin(Math.PI * Math.min(1, 0.18 + (f - 0.24) * 1.02)) + 0.35; if (d < r) return true; continue; }
      // drooping lower branches reach ~0.1 below the crown base
      const fc = Math.max(f, CROWN_BASE);
      const r = f < CROWN_BASE - 0.11 ? o.trunk + 0.25 : (0.27 * Math.pow(Math.max(0, 1 - ((fc - CROWN_BASE) / (0.9 - CROWN_BASE)) * 0.93), 1.1) + 0.015) * o.w + 0.4;
      if (d < r) return true;
    }
    return false;
  }
  // is this point inside a building (or anything else he could not see through)?
  inWall(x, y, z) {
    for (const o of this.colliders.near(x, z)) if (o.cam && y > o.minY && y < o.maxY + 0.2 && this.colliders._touches(o, x, z, 0.25)) return true;
    return false;
  }
  setShot(shot) { this.shot = shot; }   // { pos: Vector3, look: Vector3, fov }
  setRoom(room) { this.room = room; }   // an object with roomView(target, pos, look): small interiors
  clearShot() { this.shot = null; }

  update(dt, input, focus, facing, moving, extraHeight = 0) {
    // mouse / keys
    this.yaw -= input.mdx * 0.0042;
    this.pitch = clamp(this.pitch + input.mdy * 0.0032, -0.35, 1.2);
    if (input.down('arrowleft')) this.yaw += dt * 1.6;
    if (input.down('arrowright')) this.yaw -= dt * 1.6;
    this.distTarget = clamp(this.distTarget + input.wheel * 0.8, 2.2, 16);
    this.dist = damp(this.dist, this.distTarget, 6, dt);
    // drift behind the walker when the mouse is idle
    if (moving && performance.now() - input.lastMouse > 1800 && !this.shot && !this.still) {
      this.yaw = dampAngle(this.yaw, facing + Math.PI, 0.9, dt);
    }
    this.target.x = damp(this.target.x, focus.x, 12, dt);
    this.target.y = damp(this.target.y, focus.y + 1.55 + extraHeight, 8, dt);
    this.target.z = damp(this.target.z, focus.z, 12, dt);
    // follow position with terrain occlusion pull-in
    let d = this.dist;
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const dir = this.tmp.set(Math.sin(this.yaw) * cp, sp, Math.cos(this.yaw) * cp);
    for (let i = 1; i <= 14; i++) {
      const t = (i / 14) * d;
      const px = this.target.x + dir.x * t, py = this.target.y + dir.y * t, pz = this.target.z + dir.z * t;
      const gy = this.terrain.height(px, pz) + 0.45;
      if (py < gy || this.inCrown(px, py, pz)) { d = Math.max(1.1, t * 0.85); break; }
      if (!this.room && this.inWall(px, py, pz)) { d = Math.max(0.9, ((i - 1) / 14) * d); break; }
    }
    // pull in fast when something gets in the way, ease back out slowly
    this.occl = d < this.occl ? damp(this.occl, d, 25, dt) : damp(this.occl, d, 2.5, dt);
    d = Math.min(d, this.occl);
    const fx = this.target.x + dir.x * d, fz = this.target.z + dir.z * d;
    let fy = this.target.y + dir.y * d;
    fy = Math.max(fy, this.terrain.height(fx, fz) + 0.5, WATER_LEVEL + 0.4);
    const followPos = new THREE.Vector3(fx, fy, fz);
    const followLook = this.followLook || (this.followLook = new THREE.Vector3());
    followLook.copy(this.target);
    // indoors the orbit would put the camera outside the walls: the room frames him instead
    this.roomW = damp(this.roomW || 0, this.room ? 1 : 0, this.room ? 3.2 : 4, dt);
    if (this.room) this.lastRoom = this.room;
    if (this.roomW > 0.001 && this.lastRoom) {
      const rp = this.roomPos || (this.roomPos = new THREE.Vector3()), rl = this.roomLook || (this.roomLook = new THREE.Vector3());
      this.lastRoom.roomView(this.target, rp, rl, followPos);
      // a room may change its mind about where the camera stands (another room, the stair): carry the difference over and let it
      // die away, so the picture swings across instead of cutting. (Carried far away himself, he takes the camera along at once.)
      const c = this.carry ||= { last: new THREE.Vector3(), t: new THREE.Vector3(), off: new THREE.Vector3(), k: 1, room: null };
      if (c.room === this.lastRoom && c.t.distanceTo(this.target) < 2.5) { if (c.last.distanceTo(rp) > 0.45 + 14 * dt) { c.off.multiplyScalar(ease(c.k)).add(c.last).sub(rp); c.k = 0; c.T = clamp(c.off.length() * 0.22, 0.45, 1.1); } } else c.k = 1;
      c.room = this.lastRoom; c.last.copy(rp); c.t.copy(this.target); if (c.k < 1) { c.k = Math.min(1, c.k + dt / c.T); rp.addScaledVector(c.off, ease(c.k)); }
      const w = smooth(this.roomW);
      followPos.lerp(rp, w); followLook.lerp(rl, w);
      // walk relative to what the room camera actually shows, and carry on from there when he steps out
      if (w > 0.5 && !this.lastRoom.orbit) this.yaw = dampAngle(this.yaw, Math.atan2(rp.x - this.target.x, rp.z - this.target.z), 5 * w, dt);
    }
    // blend with cinematic shot
    this.shotW = damp(this.shotW, this.shot ? 1 : 0, this.shot ? 1.4 : 2.2, dt);
    if (this.shot) { this.lastShot = this.shot; }
    const s = this.lastShot;
    if (s && this.shotW > 0.001) {
      const w = smooth(this.shotW);
      this.camera.position.copy(followPos).lerp(s.pos, w);
      // travel between the two views on a gentle crane arc, never through a hill
      this.camera.position.y += Math.sin(Math.PI * w) * Math.min(6, followPos.distanceTo(s.pos) * 0.08) * (1 - this.roomW);
      this.camera.position.y = Math.max(this.camera.position.y, this.terrain.height(this.camera.position.x, this.camera.position.z) + 0.6, WATER_LEVEL + 0.4);
      this.lookAt.copy(followLook).lerp(s.look, w);
      this.fov = THREE.MathUtils.lerp(55 + (this.lastRoom?.fovAdd ?? 7) * smooth(this.roomW), s.fov || 50, smooth(this.shotW));
    } else {
      this.camera.position.copy(followPos);
      this.lookAt.copy(followLook);
      this.fov = 55 + (this.lastRoom?.fovAdd ?? 7) * smooth(this.roomW);   // rooms widen the lens a little (the tower more)
    }
    this.camera.lookAt(this.lookAt);
    if (Math.abs(this.camera.fov - this.fov) > 0.01) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }
  }
}
const smooth = (t) => t * t * (3 - 2 * t);
const ease = (k) => 1 - k * k * k * (k * (k * 6 - 15) + 10);      // 1 → 0, still at both ends

const sh0 = (p) => p._sh?.y > WATER_LEVEL;      // boards underfoot, the dock's, not the ice
export class Player {
  constructor(scene, terrain, colliders, lake) {
    this.terrain = terrain; this.colliders = colliders; this.lake = lake;
    this.w = new Wanderer();
    scene.add(this.w.root);
    const y = terrain.height(START.x, START.z);
    this.pos = new THREE.Vector3(START.x, y, START.z);
    this.yaw = START.yaw;
    this.vel = new THREE.Vector2();
    this.vy = 0;
    this.locked = false;      // true while an activity controls the body
    this.auto = null;         // { dx, dz, speed }: walk this way unless a key is down (see Activities.hike)
    this.surface = null;
    this.onStep = null;       // footstep callback(surfaceType, speed)
    this.lastPhaseStep = 0;
    this.groundType = 'grass';
    this.inWater = false;
    // in the air: { t, T, vx, vz, moving, tuck, lead } from a jump or a fall
    this.air = null; this.windup = null; this.indoors = false;
    this.onLand = null; this.onSplash = null; this.onJump = null;
    // swimming: only once a rigged body with a swim clip is in (canSwim); swimY is how far below
    // the surface his feet-origin floats so the head and shoulders ride just above it
    this.canSwim = false; this.swimming = false; this.swimY = 1.32; this.swimW = 0; this.rippleT = 0;
  }

  get facing() { return this.yaw; }

  update(dt, input, camYaw, time, ctx) {
    const w = this.w, rig = this.rig; this.camYaw = camYaw;
    if (this.locked) { this.air = this.windup = null; this.vy = 0; } else this.under = false;      // (under = gliding down in a dive, which holds him locked; cut short, it ends)
    if (!this.locked) {
      let ix = 0, iz = 0;
      if (input.down('w') || input.down('arrowup')) iz -= 1;
      if (input.down('s') || input.down('arrowdown')) iz += 1;
      if (input.down('a')) ix -= 1;
      if (input.down('d')) ix += 1;
      const len = Math.hypot(ix, iz);
      const running = input.down('shift');
      let tx = 0, tz = 0;
      this.wish = null; if (len > 0) {
        ix /= len; iz /= len;
        // camera-relative
        const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
        const rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
        const dx = fx * -iz + rx * ix, dz = fz * -iz + rz * ix;
        (this.wish = this._wish ||= { x: 0, z: 0 }).x = dx; this.wish.z = dz;
        const speed = this.swimming ? (running ? 1.7 : 1.15) : (running ? 5.4 : 1.75) * (this.inWater ? 0.55 : 1);
        tx = dx * speed; tz = dz * speed;
        const to = Math.atan2(dx, dz), by = Math.atan2(Math.sin(to - this.yaw), Math.cos(to - this.yaw)), v = this.vel.length();
        // turning right round at a walk is a step and a pivot of its own, not a spin on the spot
        if (!running && Math.abs(by) > 2.3 && v > 1.0 && v < 2.3 && !this.air && !this.windup && !this.swimming && !this.inWater && !this.onIce && !this.indoors && rig?.aboutTurn(by)) this.turnTo = to;
        // walking, he comes round over a stride; running, quicker
        else if (!rig?.turning) this.yaw = dampAngle(this.yaw, to, running || v < 0.6 ? 10 : 7.5, dt);
      } else if (this.auto) {
        // an activity walking him somewhere (the hike): a world direction and a pace; any key takes over
        const a = this.auto;
        tx = a.dx * a.speed; tz = a.dz * a.speed;
        this.yaw = dampAngle(this.yaw, Math.atan2(a.dx, a.dz), 6, dt);
      }
      if (rig?.turning) {
        const off = len > 0 ? Math.abs(Math.atan2(Math.sin(Math.atan2(tx, tz) - this.turnTo), Math.cos(Math.atan2(tx, tz) - this.turnTo))) : 0, T = rig.action.getClip().duration;
        if (rig.time > T * 0.93 || off > 0.9 || (running && rig.time > T * 0.55)) { rig.endTurn(); w.phase = (Math.floor(w.phase / (Math.PI * 2)) + 0.81) * Math.PI * 2; this.lastPhaseStep = Math.floor(w.phase / Math.PI); this.vel.set(Math.sin(this.yaw), Math.cos(this.yaw)).multiplyScalar(len > 0 ? 1.3 : 0.6); }
        else { tx = tz = 0; this.vel.set(0, 0); }
      }
      // on a winding stair the steps lead (Lighthouse.guide)
      const g = !this.air && (tx || tz) && this.steer?.(this.pos, tx, tz, len > 0 ? `${ix.toFixed(1)},${iz.toFixed(1)}` : 'auto', this.yaw);
      if (g) { const s = Math.min(Math.hypot(tx, tz), running ? 3.1 : 1.9); tx = g[0] * s; tz = g[1] * s; this.yaw = dampAngle(this.yaw, Math.atan2(tx, tz), 9, dt); }
      // boughs at his height, a willow's curtain, ferns: he pushes through, slower, and they brush over him
      const br = this.surface || this.air || this.inWater ? null : this.colliders.brushAt(this.pos.x, this.pos.z), bk = br?.k || 0;
      this.brush = damp(this.brush || 0, bk, 6, dt);
      if (this.brush > 0.02) { const s = 1 - (running ? 0.5 : 0.34) * this.brush; tx *= s; tz *= s; }
      if (br && bk > 0.12) { this.brushKind = br.kind; const sp = this.vel.length(); this.brushD = (this.brushD ?? 0.5) + sp * dt; if (sp > 0.35 && this.brushD > (br.kind === 'fern' ? 0.7 : 0.85)) { this.brushD = 0; this.onBrush?.(br.kind, bk, sp, this.pos, br.o); } }
      const k = this.onIce && !sh0(this) ? (len > 0 || this.auto ? 1.7 : 0.9) : len > 0 || this.auto ? 7 : 9;      // ice: slow to get going, slower to stop
      this.vel.x = damp(this.vel.x, tx, k, dt);
      this.vel.y = damp(this.vel.y, tz, k, dt);
      if (this.air) {                                   // carried by the leap, steered a little
        const A = this.air;
        if (len > 0) { A.vx += (tx - A.vx) * Math.min(1, dt * 1.2); A.vz += (tz - A.vz) * Math.min(1, dt * 1.2); }
        this.vel.set(A.vx, A.vz);
      }
      if (this.windup && (this.windup.t -= dt) <= 0) { const o = this.windup; this.windup = null; this._leap(o); }
      const wx = this.pos.x, wz = this.pos.z; this._move(this.vel.x * dt, this.vel.y * dt);
      // how fast he is really getting on: held up by a wall or a cow he comes to a stand, he does not run on the spot
      if (dt > 0) this.real = damp(this.real ?? 0, Math.hypot(this.pos.x - wx, this.pos.z - wz) / dt, 9, dt);
      this._vertical(dt);
      // sinking on to something he cannot stand on (a rail, a post): the leap carries him off the far side of it
      if ((this.air || this.landedNow) && this.colliders.blockTop(this.pos.x, this.pos.z, 0.3, this.pos.y, 0.3) > -Infinity) this._clearOf();
      this.landedNow = false;
      const sp = rig?.turning ? 1.3 : Math.min(this.vel.length(), this.air ? 99 : this.real * 1.12 + (this.vel.length() - this.real < 0.6 ? 0.4 : 0));
      w.speed = sp;
      w.setMode(sp > 0.12 ? 'move' : 'idle');
      // footsteps on each foot plant
      const stepIdx = Math.floor(w.phase / Math.PI);
      if (this.air) this.lastPhaseStep = stepIdx;
      else if (stepIdx !== this.lastPhaseStep && sp > 0.4) {
        this.lastPhaseStep = stepIdx;
        this.groundType = this.onIce && !this.surface ? 'dirt' : this.surface ? 'wood' : this.inWater ? 'water' : this.terrain.pathAt(this.pos.x, this.pos.z) > 0.5 ? 'dirt' : 'grass';
        this.onStep?.(this.groundType, sp, this.pos);
        if (this.inWater) this.lake.addRipple(this.pos.x, this.pos.z, 0.6);
      }
    }
    w.air = this.air;
    w.root.position.copy(this.pos); if (this.slip && this.slip.lengthSq() > 1e-4) { this.slip.multiplyScalar(Math.exp(-5 * dt)); w.root.position.add(this.slip); }      // (freed from a cleft, he is seen to slide out of it)
    w.root.rotation.y = this.yaw;
    w.update(dt, time, ctx);
  }

  // along the ground (or through the air) by (dx, dz), in steps shorter than his own radius so nothing thin is ever
  // skipped, sliding along whatever is in the way
  _move(dx, dz) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.12)), np = this._np || (this._np = new THREE.Vector3()), step = this.air ? 0.04 : 0.3;
    // afloat he lies along the surface: what stays well under it is no hindrance (his soles, upright, would be 1.3 m down)
    const feet = this.swimming && !this.under ? Math.max(this.pos.y, (this.lake.surfaceY?.(this.pos.x, this.pos.z) ?? WATER_LEVEL) - 0.7) : this.pos.y;
    for (let i = 0; i < n; i++) {
      const x0 = this.pos.x, z0 = this.pos.z;
      np.set(x0 + dx / n, this.pos.y, z0 + dz / n);
      this.colliders.resolve(np, 0.32, feet, step); this.herd?.resolve(np, 0.28, this.pos.y);
      // still inside something after that (a corner tighter than he is): stay where he was, if that was clear
      const C = this.colliders, y = feet;
      if ((C.blockTop(np.x, np.z, 0.27, y, step) > -Infinity && C.blockTop(x0, z0, 0.27, y, step) === -Infinity)
        || (C.blockTop(np.x, np.z, 0.04, y, step) > -Infinity && C.blockTop(x0, z0, 0.04, y, step) === -Infinity)) np.set(x0, this.pos.y, z0);
      if (!this.air && !this.walkable(np.x, np.z)) {
        if (this.walkable(np.x, z0)) np.z = z0; else if (this.walkable(x0, np.z)) np.x = x0; else np.set(x0, this.pos.y, z0);
      }
      // the island's limit: you can swim out a little way from any shore, no further
      this.guard?.(this.pos, np);
      const lim = playLimit(np.x, np.z);
      if (lim) { np.x = lim[0]; np.z = lim[1]; if (this.swimming && !this.limitT) { this.limitT = 6; this.onLimit?.(); } }
      this.pos.x = np.x; this.pos.z = np.z;
      // a low top underfoot lifts him as he goes
      if (!this.air && !this.swimming && n > 1) { const g = this._ground(0.55); if (g > this.pos.y && g - this.pos.y < 0.55) this.pos.y = g; }
    }
    // trapped: he has pushed forward, back and to both sides, is still on the same spot, and every way out is blocked (a cleft between
    // rocks he has dropped into). Then he works himself free. Leaning on a wall or a rail is not that: one try the other way and he is off
    const at = this.stay || (this.stay = { x: 1e9, y: 0, z: 0, q: [0, 0, 0, 0] }), d = Math.hypot(dx, dz);
    if (this.under || Math.abs(this.pos.y - at.y) > 1.5 || Math.hypot(this.pos.x - at.x, this.pos.z - at.z) > (this.swimming ? 1.15 : 0.6)) { at.x = this.pos.x; at.y = this.pos.y; at.z = this.pos.z; at.q.fill(0); }
    else if (!this.air && d > 0.004 && (at.q[Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 0 : 1) : dz > 0 ? 2 : 3] += d) && at.q.every((v) => v > 0.22)) {
      at.q.fill(0); let open = false; const C = this.colliders, p = this.pos;
      for (let a = 0; a < 12 && !open; a++) { const sx = Math.sin(a * 0.5236), cz = Math.cos(a * 0.5236); open = [0.2, 0.4, 0.6, 0.8].every((d) => C.blockTop(p.x + sx * d, p.z + cz * d, 0.3, feet, step) === -Infinity && this.walkable(p.x + sx * d, p.z + cz * d)); }
      if (!open) this._workFree(feet, step);
    }
  }
  // the nearest spot, at about his own height, that is clear and has a clear way on from it
  _workFree(feet, step) {
    const C = this.colliders, p = this.pos, hereH = this.swimming ? 0 : p.y, clear = (x, z, r, rise = 1.3) => {
      const g = Math.max(this.terrain.height(x, z), C.surfaceHeight(x, z, hereH + 0.6, 0.3).y), afloat = WATER_LEVEL - g > 1.0, y = afloat ? WATER_LEVEL - 0.7 : g;
      return !playLimit(x, z) && (afloat || this.walkable(x, z)) && Math.abs((afloat ? 0 : g) - hereH) < rise && C.blockTop(x, z, r, y, step) === -Infinity ? { x, z, y: afloat ? p.y : g } : null;
    };
    // back in the same hole: this time further off
    const L = this.hole || (this.hole = { x: 1e9, z: 0, n: 0 }); L.n = Math.hypot(p.x - L.x, p.z - L.z) < 3 ? Math.min(5, L.n + 1) : 0; L.x = p.x; L.z = p.z;
    for (let d = 0.15 + L.n * 1.5; d < 16; d += d < 6 ? 0.15 : 0.5) for (let a = 0, m = Math.ceil(d * 12) + 6; a < m; a++) {
      const an = a / m * 6.2832 + this.yaw, q = clear(p.x + Math.sin(an) * d, p.z + Math.cos(an) * d, 0.34, 1.3 + d * 0.15); if (!q) continue;
      for (let b = 0; b < 10; b++) { let ok = true; for (let s = 0.35; s < 2 && ok; s += 0.35) ok = !!clear(q.x + Math.sin(b * 0.628) * s, q.z + Math.cos(b * 0.628) * s, 0.33, 2 + d * 0.15); if (ok) { this.freed = (this.freed || 0) + 1; const s = this.slip || (this.slip = new THREE.Vector3()); s.copy(p); p.set(q.x, Math.max(p.y, q.y), q.z); s.sub(p); this.slipped = s.length(); return true; } }
    }
    return false;
  }
  _clearOf() {
    const sp = this.vel.length(), fx = sp > 0.3 ? this.vel.x / sp : Math.sin(this.yaw), fz = sp > 0.3 ? this.vel.y / sp : Math.cos(this.yaw), p = this.pos, C = this.colliders;
    for (const sg of [1, -1]) for (let s = 0.04; s < 0.75; s += 0.04) {
      const x = p.x + fx * s * sg, z = p.z + fz * s * sg;
      if (C.blockTop(x, z, 0.12, p.y, 0.3) > p.y + 1.3) break;                        // never through a wall
      if (C.blockTop(x, z, 0.3, p.y, 0.3) === -Infinity) { p.x = x; p.z = z; return; }
    }
    const np = this._np.copy(p); C.resolve(np, 0.32, p.y);
    if (C.blockTop(np.x, np.z, 0.05, p.y, 0.3) === -Infinity) { p.x = np.x; p.z = np.z; }
  }
  _ground(stepUp) {
    let th = this.terrain.height(this.pos.x, this.pos.z); const sh = this.colliders.surfaceHeight(this.pos.x, this.pos.z, this.pos.y, stepUp);
    // winter: the lake's ice bears him (and lifts him out, if it closes while he swims)
    this.onIce = th < WATER_LEVEL && !!this.lake.iceAt?.(this.pos.x, this.pos.z) && (this.pos.y > WATER_LEVEL - 0.4 || this.swimming || this.onIce); if (this.onIce) th = WATER_LEVEL;
    this._th = th; this._sh = sh;
    return Math.max(th, sh.y);
  }
  _vertical(dt) {
    this.limitT = Math.max(0, (this.limitT || 0) - dt);
    const A = this.air, falling = A && this.vy < 0;
    // rising he passes ledges by; coming down he catches one just above his soles
    const ground = this._ground(A ? (falling ? 0.22 : 0.02) : 0.55), th = this._th, sh = this._sh;
    const deep = this.canSwim && WATER_LEVEL - ground > 1.25;
    if (A) {
      A.t += dt; this.pos.y += this.vy * dt - 0.5 * GRAV * dt * dt; this.vy -= GRAV * dt;
      this.surface = null; this.inWater = false; this.swimming = false;
      const sea = this.lake.surfaceY?.(this.pos.x, this.pos.z) ?? WATER_LEVEL;
      if (deep && this.vy < 0 && this.pos.y < sea - 0.55 && !this.lake.iceAt?.(this.pos.x, this.pos.z)) { this._splash(-this.vy); this.air = null; this.swimming = true; this.swimW = 0.5; this.vy = 0; return; }
      const icy = this.lake.iceAt?.(this.pos.x, this.pos.z), floor = icy ? Math.max(ground, WATER_LEVEL) : ground;
      if (this.vy <= 0 && this.pos.y <= floor) {
        this.landedNow = true; const v = -this.vy; this.pos.y = floor; this.vy = 0; this.air = null;
        this.w.land(v, Math.hypot(A.vx, A.vz));
        this.surface = sh.y > th ? (sh.surface?.tag || 'surface') : null;
        if (th < WATER_LEVEL - 0.05 && !this.surface) this._splash(v * 0.6);
        this.groundType = this._kind(); this.onStep?.(this.groundType, 2 + v * 0.5, this.pos); this.onLand?.(v);
      }
      return;
    }
    this.surface = sh.y > th ? (sh.surface?.tag || 'surface') : null;
    this.inWater = !this.surface && th < WATER_LEVEL - 0.05;
    // out of his depth: swim (with a little hysteresis so the shelf edge doesn't flicker)
    const depth = WATER_LEVEL - ground;
    // (and not while he is still above it: stepping off the jetty he falls, and goes in with a splash)
    if (this.canSwim) this.swimming = this.swimming ? depth > 1.0 : deep && this.pos.y < WATER_LEVEL - 0.3;
    this.swimW = damp(this.swimW, this.swimming ? 1 : 0, 3, dt);
    if (this.swimming) {
      // ride the waves (the lake is flat)
      this.vy = 0; this.pos.y = damp(this.pos.y, (this.lake.surfaceY?.(this.pos.x, this.pos.z) ?? WATER_LEVEL) - this.swimY, 5, dt);
      const sp = this.vel.length();
      if (sp > 0.25) this.lake.addHull?.(this.pos.x, this.pos.z, this.vel.x / sp, this.vel.y / sp, sp * 0.8, 0.34, 0.75);
      this.rippleT -= dt;
      if (this.rippleT <= 0) { this.rippleT = 0.42; const s = this.rippleS = -(this.rippleS || 1); this.lake.addRipple(this.pos.x + Math.cos(this.yaw) * 0.45 * s, this.pos.z - Math.sin(this.yaw) * 0.45 * s, 0.35 + Math.min(1, sp) * 0.5); }
    } else if (ground < this.pos.y - 0.6) {
      // walked off an edge
      this.air = { t: 0, T: 0.5, vx: this.vel.x, vz: this.vel.y, moving: this.vel.length() > 0.8, tuck: 0, lead: 1, fall: true }; this.vy = 0;
    } else {
      this.vy = 0; const st = this.surface && Math.abs(ground - this.pos.y) > 0.01 && Math.abs(ground - this.pos.y) < 0.6; this.pos.y = damp(this.pos.y, ground, this.swimW > 0.05 ? 4 : st ? 8 + Math.min(8, this.vel.length() * 1.8) : 22, dt);      // (up a stair the body rises evenly; the feet find the treads)
      // wading pushes the water too
      if (this.inWater) { const sp = this.vel.length(); if (sp > 0.3) this.lake.addHull?.(this.pos.x, this.pos.z, this.vel.x / sp, this.vel.y / sp, sp * 0.55, 0.26, 0.4); }
    }
  }
  _kind() { return this.surface ? (['rock', 'cairn'].includes(this.surface) ? 'dirt' : 'wood') : this.onIce ? 'dirt' : this.inWater || this.terrain.height(this.pos.x, this.pos.z) < WATER_LEVEL - 0.05 ? 'water' : this.terrain.pathAt(this.pos.x, this.pos.z) > 0.5 ? 'dirt' : 'grass'; }
  _splash(v) {
    this.lake.addRipple(this.pos.x, this.pos.z, Math.min(3, 0.5 + v * 0.35));
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3, r = 0.45 + (i % 3) * 0.16; this.lake.addRipple(this.pos.x + Math.cos(a) * r, this.pos.z + Math.sin(a) * r, 0.25 + v * 0.07); }
    this.onSplash?.(this.pos, v);
  }

  // ---------------------------------------------------------------- jumping
  // Looks at what is in front of him and gives the leap the height and the speed that carries it: over a fence, up on
  // a bale or a rock, or just a jump when the way is clear. Too high to jump: he hops on the spot, he never goes through.
  jump() {
    if (this.air || this.windup || this.locked || this.swimming) return false;
    if (this.inWater && WATER_LEVEL - this.terrain.height(this.pos.x, this.pos.z) > 0.7) return false;
    const sp = this.vel.length(), fx = sp > 0.5 ? this.vel.x / sp : Math.sin(this.yaw), fz = sp > 0.5 ? this.vel.y / sp : Math.cos(this.yaw);
    const o = { sp, fx, fz, t: sp > 0.8 ? 0.05 : 0.17 };
    this.windup = o; this.w.crouch(sp > 0.8 ? 0.05 : 0.17);
    return true;
  }
  _leap({ sp, fx, fz }) {
    if (this.locked || this.swimming || this.air) return;
    const y = this.pos.y, moving = sp > 0.5;
    let H = this.indoors ? 0.34 : moving ? 0.62 + 0.06 * sp : 0.55, v = sp, tuck = 0.15;
    const ob = this.indoors && !moving ? null : this.colliders.ahead(this.pos.x, this.pos.z, fx, fz, 1.0 + sp * 0.62, 0.3, y);
    const h = ob ? ob.top - y : 0;
    if (ob && h < (this.indoors ? 0.55 : MAX_JUMP)) {
      H = Math.max(H, h + 0.2); tuck = Math.min(1, 0.35 + h * 0.6);
      const vy = Math.sqrt(2 * GRAV * H), up = (vy - Math.sqrt(Math.max(0, vy * vy - 2 * GRAV * h))) / GRAV, down = (vy + Math.sqrt(Math.max(0, vy * vy - 2 * GRAV * h))) / GRAV;
      const clear = (ob.far + 0.12) / down;                    // slowest pace that is past the far side before he sinks back to its top
      v = clear < 5.6 ? Math.max(sp, clear) : Math.max(sp, (ob.near + 0.55) / ((up + down) / 2));   // too deep to clear: land on it
      v = Math.min(v, Math.max(sp, 5.6));
      this.lastJump = { over: clear < 5.6, h, near: ob.near, far: ob.far, v };
    } else { this.lastJump = { over: false, h: ob ? Infinity : 0 }; if (ob) v = Math.min(v, 1); }
    this.vy = Math.sqrt(2 * GRAV * H);
    if (this.inWater) this._splash(1.2);
    this.air = { t: 0, T: (2 * this.vy) / GRAV, vx: fx * v, vz: fz * v, moving: v > 0.9, tuck, lead: Math.sin(this.w.phase) > 0 ? -1 : 1, H };
    this.onJump?.();
  }

  walkable(x, z) {
    const th = this.terrain.height(x, z);
    if (th > WATER_LEVEL - 0.45) return true;
    // any water deep enough to swim in, the lake or the sea; and the lake's winter ice
    if ((this.canSwim || this.lake.iceAt?.(x, z)) && th < WATER_LEVEL) return true;
    const sh = this.colliders.surfaceHeight(x, z, this.pos.y);
    return sh.y > -Infinity;
  }

  // scripted travel (a clip's root motion): slides along walls and stops at the water's edge
  moveBy(dx, dz) { this._move(dx, dz); const g = this._ground(0.55); if (Math.abs(g - this.pos.y) < 0.6) this.pos.y = g; }

  // teleport-free scripted placement used by activities
  placeAt(p, yaw) { this.slip?.set(0, 0, 0); this.swimming = this.under = false; this.swimW = 0; this.air = this.windup = null; this.vy = 0; this.pos.copy(p); this.yaw = yaw; this.vel.set(0, 0); }
}
