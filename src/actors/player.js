// Input, third-person camera rig and the player controller that drives the wanderer.
import * as THREE from 'three';
import { Wanderer } from './wanderer.js';
import { damp, dampAngle, clamp } from '../core/noise.js';
import { START, WATER_LEVEL, playLimit } from '../world/layout.js';
import { CROWN_BASE } from '../world/forest.js';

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
    canvas.addEventListener('mousedown', (e) => { this.dragging = true; this.mouseDown = true; this.downAt = performance.now(); this.dragDist = 0; canvas.focus(); });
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
      // drooping lower branches reach ~0.1 below the crown base
      const fc = Math.max(f, CROWN_BASE);
      const r = f < CROWN_BASE - 0.11 ? o.r + 0.25 : (0.27 * Math.pow(Math.max(0, 1 - ((fc - CROWN_BASE) / (0.9 - CROWN_BASE)) * 0.93), 1.1) + 0.015) * o.w + 0.4;
      if (d < r) return true;
    }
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
    if (moving && performance.now() - input.lastMouse > 1800 && !this.shot) {
      this.yaw = dampAngle(this.yaw, facing + Math.PI, 0.9, dt);
    }
    this.target.x = damp(this.target.x, focus.x, 12, dt);
    this.target.y = damp(this.target.y, focus.y + 1.55 + extraHeight, 8, dt);
    this.target.z = damp(this.target.z, focus.z, 12, dt);
    // follow position with terrain occlusion pull-in
    let d = this.dist;
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const dir = this.tmp.set(Math.sin(this.yaw) * cp, sp, Math.cos(this.yaw) * cp);
    for (let i = 1; i <= 10; i++) {
      const t = (i / 10) * d;
      const px = this.target.x + dir.x * t, py = this.target.y + dir.y * t, pz = this.target.z + dir.z * t;
      const gy = this.terrain.height(px, pz) + 0.45;
      if (py < gy || this.inCrown(px, py, pz)) { d = Math.max(1.1, t * 0.85); break; }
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
    // swimming: only once a rigged body with a swim clip is in (canSwim); swimY is how far below
    // the surface his feet-origin floats so the head and shoulders ride just above it
    this.canSwim = false; this.swimming = false; this.swimY = 1.32; this.swimW = 0; this.rippleT = 0;
  }

  get facing() { return this.yaw; }

  update(dt, input, camYaw, time, ctx) {
    const w = this.w;
    if (!this.locked) {
      let ix = 0, iz = 0;
      if (input.down('w') || input.down('arrowup')) iz -= 1;
      if (input.down('s') || input.down('arrowdown')) iz += 1;
      if (input.down('a')) ix -= 1;
      if (input.down('d')) ix += 1;
      const len = Math.hypot(ix, iz);
      const running = input.down('shift');
      let tx = 0, tz = 0;
      if (len > 0) {
        ix /= len; iz /= len;
        // camera-relative
        const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
        const rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
        const dx = fx * -iz + rx * ix, dz = fz * -iz + rz * ix;
        const speed = this.swimming ? (running ? 1.7 : 1.15) : (running ? 5.4 : 1.85) * (this.inWater ? 0.55 : 1);
        tx = dx * speed; tz = dz * speed;
        this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 10, dt);
      } else if (this.auto) {
        // an activity walking him somewhere (the hike): a world direction and a pace; any key takes over
        const a = this.auto;
        tx = a.dx * a.speed; tz = a.dz * a.speed;
        this.yaw = dampAngle(this.yaw, Math.atan2(a.dx, a.dz), 6, dt);
      }
      const k = len > 0 || this.auto ? 7 : 9;
      this.vel.x = damp(this.vel.x, tx, k, dt);
      this.vel.y = damp(this.vel.y, tz, k, dt);
      // move with collisions, sliding along walls and the water's edge
      const np = new THREE.Vector3(this.pos.x + this.vel.x * dt, this.pos.y, this.pos.z + this.vel.y * dt);
      this.colliders.resolve(np, 0.32, this.pos.y);
      if (!this.walkable(np.x, np.z)) {
        const nx = new THREE.Vector3(np.x, this.pos.y, this.pos.z), nz = new THREE.Vector3(this.pos.x, this.pos.y, np.z);
        if (this.walkable(nx.x, nx.z)) np.copy(nx); else if (this.walkable(nz.x, nz.z)) np.copy(nz); else np.copy(this.pos);
      }
      // the island's limit: you can swim out a little way from any shore, no further
      const lim = playLimit(np.x, np.z);
      if (lim) { np.x = lim[0]; np.z = lim[1]; if (this.swimming && !this.limitT) { this.limitT = 6; this.onLimit?.(); } }
      this.limitT = Math.max(0, (this.limitT || 0) - dt);
      this.pos.x = np.x; this.pos.z = np.z;
      // ground: terrain or a raised surface (deck, stairs, dock)
      const th = this.terrain.height(this.pos.x, this.pos.z);
      const sh = this.colliders.surfaceHeight(this.pos.x, this.pos.z, this.pos.y);
      const ground = Math.max(th, sh.y);
      this.surface = sh.y > th ? (sh.surface?.tag || 'surface') : null;
      this.inWater = !this.surface && th < WATER_LEVEL - 0.05;
      // out of his depth: swim (with a little hysteresis so the shelf edge doesn't flicker)
      const depth = WATER_LEVEL - ground;
      if (this.canSwim) this.swimming = this.swimming ? depth > 1.0 : depth > 1.25;
      this.swimW = damp(this.swimW, this.swimming ? 1 : 0, 3, dt);
      if (this.swimming) {
        // ride the swell out at sea (the lake is flat)
        this.vy = 0; this.pos.y = damp(this.pos.y, (this.lake.surfaceY?.(this.pos.x, this.pos.z) ?? WATER_LEVEL) - this.swimY, 3, dt);
        this.rippleT -= dt;
        if (this.rippleT <= 0) { this.rippleT = 0.45; this.lake.addRipple(this.pos.x, this.pos.z, 0.5 + Math.min(1, this.vel.length()) * 0.6); }
      } else if (ground < this.pos.y - 0.6) {
        this.vy -= 20 * dt; this.pos.y += this.vy * dt;
        if (this.pos.y <= ground) { this.pos.y = ground; this.vy = 0; }
      } else { this.vy = 0; this.pos.y = damp(this.pos.y, ground, this.swimW > 0.05 ? 4 : 22, dt); }
      const sp = this.vel.length();
      w.speed = sp;
      w.setMode(sp > 0.12 ? 'move' : 'idle');
      if (w.mode === 'idle' && sp < 0.12) w.setMode('idle');
      // footsteps on each foot plant
      const stepIdx = Math.floor(w.phase / Math.PI);
      if (stepIdx !== this.lastPhaseStep && sp > 0.4) {
        this.lastPhaseStep = stepIdx;
        this.groundType = this.surface ? 'wood' : this.inWater ? 'water' : this.terrain.pathAt(this.pos.x, this.pos.z) > 0.5 ? 'dirt' : 'grass';
        this.onStep?.(this.groundType, sp, this.pos);
        if (this.inWater) this.lake.addRipple(this.pos.x, this.pos.z, 0.6);
      }
    }
    w.root.position.copy(this.pos);
    w.root.rotation.y = this.yaw;
    w.update(dt, time, ctx);
  }

  walkable(x, z) {
    const th = this.terrain.height(x, z);
    if (th > WATER_LEVEL - 0.45) return true;
    // any water deep enough to swim in, the lake or the sea (not the lake's winter ice)
    if (this.canSwim && th < WATER_LEVEL && !this.lake.iceAt?.(x, z)) return true;
    const sh = this.colliders.surfaceHeight(x, z, this.pos.y);
    return sh.y > -Infinity;
  }

  // scripted travel (a clip's root motion): slides along walls and stops at the water's edge
  moveBy(dx, dz) {
    const np = new THREE.Vector3(this.pos.x + dx, this.pos.y, this.pos.z + dz);
    this.colliders.resolve(np, 0.32, this.pos.y);
    if (!this.walkable(np.x, np.z)) return;
    this.pos.x = np.x; this.pos.z = np.z;
    const th = this.terrain.height(np.x, np.z), sh = this.colliders.surfaceHeight(np.x, np.z, this.pos.y);
    const g = Math.max(th, sh.y);
    if (Math.abs(g - this.pos.y) < 0.6) this.pos.y = g;
  }

  // teleport-free scripted placement used by activities
  placeAt(p, yaw) { this.pos.copy(p); this.yaw = yaw; this.vel.set(0, 0); }
}
