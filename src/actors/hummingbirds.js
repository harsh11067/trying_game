// Hummingbirds: in spring and summer daylight they work the blossom and orchard crowns —
// darting fast and stopping dead, hovering at a flower with the body tilted up and the
// wings a blur, sidling to the next bloom, and now and then hovering in front of the
// wanderer's face for a curious second before zipping away.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mulberry32 } from '../core/noise.js';

const V = THREE.Vector3;
const BODY = 0.115; // m, bill to tail

export class Hummingbirds {
  constructor(scene, loader, spots, count = 4) {
    this.scene = scene;
    this.spots = spots;              // [{ pos: crown centre, r: crown radius }]
    this.list = [];
    this.rnd = mulberry32(2207);
    this.active = false;
    this.ready = loader.loadAsync(import.meta.env.BASE_URL + 'models/hummingbird.glb').then((g) => {
      const box = new THREE.Box3().setFromObject(g.scene);
      const size = box.getSize(new V());
      const sc = BODY / Math.max(size.x, size.y, size.z);
      const ctr = box.getCenter(new V());
      g.scene.traverse((o) => {
        if (o.isMesh && o.material) {
          o.material.transparent = false; o.material.alphaTest = 0.45; o.material.depthWrite = true;
          o.material.side = THREE.DoubleSide; o.material.envMapIntensity = 1.4; o.material.roughness = 0.4;
          o.castShadow = false; o.frustumCulled = false;
        }
      });
      for (let i = 0; i < count; i++) {
        const model = SkeletonUtils.clone(g.scene);
        model.scale.setScalar(sc);
        model.position.copy(ctr).multiplyScalar(-sc);
        const holder = new THREE.Group();
        holder.add(model);
        holder.visible = false;
        scene.add(holder);
        const mixer = new THREE.AnimationMixer(model);
        const act = mixer.clipAction(g.animations[0]);
        act.play(); act.time = this.rnd() * g.animations[0].duration; act.timeScale = 1.7 + this.rnd() * 0.5;
        this.list.push({
          holder, mixer, state: 'away', t: 0, dur: 1, from: new V(), to: new V(), pos: new V(), look: new V(),
          spot: null, visits: 0, yaw: 0, pitch: 0, seed: this.rnd() * 100, wait: 1 + this.rnd() * 6,
        });
      }
    }).catch((e) => console.warn('hummingbirds failed', e));
  }

  get holders() { return this.list.map((b) => b.holder); }

  // a hover point on the sunny outside of a crown, a little proud of the blossom
  flowerPoint(spot, out) {
    const a = this.rnd() * Math.PI * 2, y = -0.25 + this.rnd() * 0.75;
    const h = Math.sqrt(1 - y * y);
    out.set(Math.cos(a) * h, y, Math.sin(a) * h).multiplyScalar(spot.r * (0.98 + this.rnd() * 0.1)).add(spot.pos);
    return out;
  }

  dart(b, to, speed = 9) {
    b.from.copy(b.pos); b.to.copy(to);
    b.dur = Math.max(0.22, b.from.distanceTo(to) / speed);
    b.t = 0; b.state = 'dart';
  }

  update(dt, env, playerPos, camPos) {
    if (!this.list.length) return;
    const want = (env.season === 0 || env.season === 1) && !env.isNight && env.rain < 0.3 && env.sunDir.y > 0.08;
    for (const b of this.list) {
      b.t += dt;
      if (b.state === 'away') {
        b.holder.visible = false;
        if (!want || !this.spots.length) continue;
        b.wait -= dt;
        if (b.wait > 0) continue;
        // arrive from somewhere above the meadow
        b.spot = this.spots[Math.floor(this.rnd() * this.spots.length)];
        const from = this.rnd() * Math.PI * 2;
        b.pos.copy(b.spot.pos).add(new V(Math.cos(from) * 25, 8, Math.sin(from) * 25));
        b.visits = 3 + Math.floor(this.rnd() * 6);
        this.dart(b, this.flowerPoint(b.spot, new V()), 11);
        b.holder.visible = true;
      } else if (b.state === 'dart') {
        const k = Math.min(1, b.t / b.dur);
        const e = k * k * (3 - 2 * k);
        b.pos.lerpVectors(b.from, b.to, e);
        b.pos.y += Math.sin(k * Math.PI) * Math.min(1.5, b.from.distanceTo(b.to) * 0.08);
        b.look.subVectors(b.to, b.from);
        if (k >= 1) {
          b.t = 0; b.state = b.leaving ? 'away' : 'hover';
          b.dur = 1.2 + this.rnd() * 2.8;
          if (b.leaving) { b.leaving = false; b.wait = 8 + this.rnd() * 30; }
        }
      } else if (b.state === 'hover' || b.state === 'curious') {
        // hold position with a quick, tiny bob; face the flower (or the wanderer)
        const s = b.seed + b.t;
        b.pos.x += Math.sin(s * 9.1) * 0.0025; b.pos.y += Math.sin(s * 6.3) * 0.0035; b.pos.z += Math.cos(s * 7.7) * 0.0025;
        if (b.state === 'hover') b.look.subVectors(b.spot.pos, b.pos);
        else b.look.subVectors(playerPos, b.pos).setY(0);
        if (b.t > b.dur) {
          const near = playerPos.distanceTo(b.pos) < 7;
          if (!want) { b.leaving = true; this.dart(b, b.pos.clone().add(new V(this.rnd() * 30 - 15, 12, this.rnd() * 30 - 15)), 12); }
          else if (b.state === 'hover' && near && this.rnd() < 0.18) {
            // come and look at the wanderer's face
            const p = playerPos.clone().add(new V(0, 1.55, 0));
            const toB = b.pos.clone().sub(p).setY(0).normalize().multiplyScalar(0.6);
            this.dart(b, p.add(toB), 6); b.next = 'curious';
          } else if (--b.visits > 0) this.dart(b, this.flowerPoint(b.spot, new V()), 5);
          else {
            b.spot = this.spots[Math.floor(this.rnd() * this.spots.length)];
            b.visits = 3 + Math.floor(this.rnd() * 6);
            this.dart(b, this.flowerPoint(b.spot, new V()), 10);
          }
        }
      }
      if (b.state === 'hover' && b.next === 'curious') { b.state = 'curious'; b.next = null; b.dur = 1.2 + this.rnd(); }
      // orientation: yaw toward travel / flower, body tipped nose-down when darting, upright when hovering
      const yaw = Math.atan2(b.look.x, b.look.z);
      if (Number.isFinite(yaw) && b.look.lengthSq() > 1e-6) {
        let d = yaw - b.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
        b.yaw += d * (1 - Math.exp(-dt * (b.state === 'dart' ? 18 : 8)));
      }
      const pitchT = b.state === 'dart' ? 0.35 : -0.35;
      b.pitch += (pitchT - b.pitch) * (1 - Math.exp(-dt * 10));
      b.holder.position.copy(b.pos);
      b.holder.rotation.set(b.pitch, b.yaw, 0, 'YXZ');
      if (b.holder.visible && b.pos.distanceTo(camPos) < 70) b.mixer.update(dt);
    }
  }
}
