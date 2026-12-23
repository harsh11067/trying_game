// A grey heron (modelled and rigged in Blender, see work/blender/heron_build.py) that wades in
// the lake shallows: it stands motionless, stalks a few slow high steps, stabs at fish, and
// when you come too close it unfolds its wings and flaps off low over the water with slow,
// deep beats, glides in and lands further along the shore.
import * as THREE from 'three';
import { LAKE, DOCK, WATER_LEVEL } from '../world/layout.js';
import { mulberry32, dampAngle } from '../core/noise.js';

const V = THREE.Vector3;
const HEIGHT = 0.98;          // standing height, crest to toe
const WADE = [-0.32, -0.06];  // water depth band it likes (terrain height below the surface)

export class Heron {
  constructor(scene, loader, terrain) {
    this.scene = scene; this.terrain = terrain;
    this.rnd = mulberry32(1931);
    this.spots = this.findShallows();
    this.ready = loader.loadAsync(import.meta.env.BASE_URL + 'models/heron.glb').then((g) => {
      const model = g.scene;
      model.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
          o.material.vertexColors = true; o.material.roughness = 0.85; o.material.envMapIntensity = 0.7;
        }
      });
      // measure the standing pose, not the spread-wing bind pose
      const mixer = new THREE.AnimationMixer(model);
      const acts = {};
      for (const c of g.animations) acts[c.name] = mixer.clipAction(c);
      acts.Stand.play(); mixer.update(0);
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      const sc = HEIGHT / (box.max.y - box.min.y);
      model.scale.setScalar(sc);
      model.position.y = -box.min.y * sc;
      for (const n of ['Strike']) { acts[n].setLoop(THREE.LoopOnce, 1); acts[n].clampWhenFinished = true; }
      this.holder = new THREE.Group();
      this.holder.add(model);
      scene.add(this.holder);
      this.mixer = mixer; this.acts = acts; this.cur = acts.Stand;
      const s = this.spots[Math.floor(this.rnd() * this.spots.length)];
      this.pos = s.clone(); this.yaw = this.shoreYaw(s);
      this.state = 'stand'; this.t = 0; this.wait = 4 + this.rnd() * 6; this.flight = null;
    }).catch((e) => console.warn('heron failed', e));
  }

  // wading spots: points just inside the shoreline where the water is ankle-to-shin deep
  findShallows() {
    const out = [];
    for (let i = 0; i < 160; i++) {
      const a = (i / 160) * Math.PI * 2;
      for (let s = 0.86; s < 1.06; s += 0.005) {
        const x = LAKE.x + Math.cos(a) * LAKE.rx * s, z = LAKE.z + Math.sin(a) * LAKE.rz * s;
        const d = this.terrain.height(x, z) - WATER_LEVEL;
        if (d > WADE[0] && d < WADE[1]) {
          if (Math.hypot(x - DOCK.x, z - DOCK.z + DOCK.len / 2) < DOCK.len * 0.7 + 6) break;
          out.push(new V(x, this.terrain.height(x, z), z)); break;
        }
      }
    }
    return out.length ? out : [new V(LAKE.x + LAKE.rx * 0.95, WATER_LEVEL - 0.15, LAKE.z)];
  }

  // face along the shore, a little out toward open water
  shoreYaw(p) {
    const ax = p.x - LAKE.x, az = p.z - LAKE.z;
    const along = Math.atan2(-az / LAKE.rz, ax / LAKE.rx);
    return along + (this.rnd() < 0.5 ? 0 : Math.PI) + (this.rnd() - 0.5) * 0.8;
  }

  play(name, fade = 0.35) {
    const a = this.acts[name];
    if (!a || a === this.cur) return;
    a.reset().fadeIn(fade).play();
    this.cur.fadeOut(fade);
    this.cur = a;
  }

  takeOff(from) {
    // pick a landing spot well away along the shore, away from the disturbance
    let best = null, bestScore = -1e9;
    for (let i = 0; i < 24; i++) {
      const s = this.spots[Math.floor(this.rnd() * this.spots.length)];
      const d = s.distanceTo(this.pos);
      if (d < 45 || d > 170) continue;
      const score = s.distanceTo(from) - Math.abs(d - 90) * 0.5;
      if (score > bestScore) { bestScore = score; best = s; }
    }
    if (!best) best = this.spots[Math.floor(this.rnd() * this.spots.length)];
    const dist = Math.max(10, best.distanceTo(this.pos));
    this.flight = { a: this.pos.clone(), b: best.clone(), dist, k: 0, speed: 6.2, alt: 2.5 + this.rnd() * 2 };
    this.state = 'fly'; this.t = 0;
    this.play('Fly', 0.28);
    this.onTakeOff?.(this.pos);
  }

  update(dt, playerPos, playerSpeed, camPos) {
    if (!this.holder) return;
    this.t += dt;
    const dp = Math.hypot(playerPos.x - this.pos.x, playerPos.z - this.pos.z);
    const wary = playerSpeed > 3 ? 24 : playerSpeed > 0.3 ? 15 : 9;
    if (this.state !== 'fly' && dp < wary) this.takeOff(playerPos);

    if (this.state === 'stand' || this.state === 'stalk') {
      if (this.state === 'stalk') {
        const sp = 0.16;
        const nx = this.pos.x + Math.sin(this.yaw) * sp * dt, nz = this.pos.z + Math.cos(this.yaw) * sp * dt;
        const d = this.terrain.height(nx, nz) - WATER_LEVEL;
        if (d > WADE[0] - 0.06 && d < WADE[1] + 0.04) { this.pos.x = nx; this.pos.z = nz; } else this.yaw += 2.2 * dt;
        this.pos.y = this.terrain.height(this.pos.x, this.pos.z);
      }
      if (this.t > this.wait) {
        this.t = 0;
        const r = this.rnd();
        if (r < 0.35) { this.state = 'strike'; this.play('Strike', 0.15); this.wait = 1.6; this.struck = false; }
        else if (r < 0.7) { this.state = 'stalk'; this.play('Stalk'); this.wait = 3 + this.rnd() * 5; this.yaw += (this.rnd() - 0.5) * 0.9; }
        else { this.state = 'stand'; this.play('Stand'); this.wait = 5 + this.rnd() * 10; }
      }
    } else if (this.state === 'strike') {
      if (!this.struck && this.t > 0.45) { this.struck = true; this.onStrike?.(this.headPos()); }
      if (this.t > this.wait) { this.state = 'stand'; this.t = 0; this.wait = 3 + this.rnd() * 6; this.play('Stand', 0.4); }
    } else if (this.state === 'fly') {
      const f = this.flight;
      f.k = Math.min(1, f.k + (f.speed * dt) / f.dist);
      const k = f.k;
      const p = new V().lerpVectors(f.a, f.b, k);
      // climb out low over the water, cruise, then glide down to the far shallows
      const climb = Math.min(1, k * f.dist / 9), fall = Math.min(1, (1 - k) * f.dist / 14);
      const h = f.alt * Math.min(climb, fall) ** 0.8;
      p.y = Math.max(f.a.y + (f.b.y - f.a.y) * k, WATER_LEVEL) + h;
      if (k < 1) this.yaw = dampAngle(this.yaw, Math.atan2(f.b.x - f.a.x, f.b.z - f.a.z), 2.5, dt);
      this.pitch = (1 - fall) * -0.25 + (1 - climb) * 0.12;
      this.pos.copy(p);
      if ((1 - k) * f.dist < 16 && this.cur !== this.acts.Glide && (1 - k) * f.dist > 2.2) this.play('Glide', 0.5);
      if ((1 - k) * f.dist <= 2.2 && this.cur !== this.acts.Stand) { this.play('Stand', 0.5); this.onLand?.(f.b); }
      if (k >= 1) { this.state = 'stand'; this.t = 0; this.wait = 6 + this.rnd() * 8; this.yaw = this.shoreYaw(this.pos); this.pitch = 0; }
    }
    this.holder.position.copy(this.pos);
    this.holder.rotation.set(this.pitch || 0, this.yaw, 0, 'YXZ');
    const near = this.pos.distanceTo(camPos);
    this.holder.visible = near < 600;
    if (near < 180) this.mixer.update(dt);
  }

  headPos() {
    return new V(this.pos.x + Math.sin(this.yaw) * 0.35, WATER_LEVEL, this.pos.z + Math.cos(this.yaw) * 0.35);
  }
}
