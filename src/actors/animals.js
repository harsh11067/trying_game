// Grazing cows, a lone horse, a few shy deer and one bear at the far end of the lake.
// Simple wandering AI on the heightfield. Deer play their clips; cows and the horse walk
// with the procedural quadruped gait in quadgait.js (planted hooves, lateral-sequence walk,
// trot, grazing, looking around); the bear uses vertex-shader legs.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mulberry32, damp, dampAngle } from '../core/noise.js';
import { WATER_LEVEL, TREEHOUSE, LIGHTHOUSE } from '../world/layout.js';
import { QuadGait, RIGS } from './quadgait.js';

const V = THREE.Vector3;

const SPECIES = {
  cow: { file: 'cow', length: 2.35, walk: 0.85, run: 2.4, shy: 5, flee: 0, herd: true, rig: 'cow', graze: 0.75 },
  horse: { file: 'horse', length: 2.45, walk: 1.2, run: 3.4, shy: 6, flee: 0, rig: 'horse', graze: 0.6, playful: 0.35 },
  deer: { file: 'deer', length: 1.6, walk: 1.0, run: 7.5, shy: 26, flee: 1, clips: true },
  stag: { file: 'stag', length: 1.9, walk: 1.0, run: 7.0, shy: 30, flee: 1, clips: true },
  // brown bear (Blender-converted, 8 clips): forages, rises on its hind legs to watch you, then bolts
  bear: { file: 'bear_anim', length: 2.0, walk: 1.05, run: 5.2, shy: 26, flee: 1, clips: true, rears: true },
};

// placement plan: [species, x, z, homeRadius]
const PLAN = [
  // the herd on the open meadow south-east of the treehouse
  ['cow', 22, 52, 40], ['cow', 30, 64, 40], ['cow', 12, 70, 40], ['cow', 40, 48, 40], ['cow', 28, 80, 40],
  ['cow', 50, 70, 40], ['cow', 18, 40, 40],
  // a smaller group by the western huts
  ['cow', -120, 30, 30], ['cow', -132, 42, 30], ['cow', -108, 46, 30],
  // a pair near the east lane
  ['cow', 104, 6, 26], ['cow', 118, -4, 26],
  // one horse by the fence
  ['horse', 16, 118, 18],
  // deer at the forest edges
  ['deer', -190, -40, 45], ['deer', -176, -26, 45], ['stag', 188, 40, 50],
  // the bear, far along the east trail beyond the lake
  ['bear', 196, -150, 40],
];

export class Animals {
  constructor(scene, loader, terrain, colliders) {
    this.scene = scene; this.terrain = terrain; this.colliders = colliders;
    this.list = [];
    this.rnd = mulberry32(404);
    this.q = new THREE.Quaternion(); this.q2 = new THREE.Quaternion(); this.v = new V();
    this.ground = (x, z) => terrain.height(x, z);
    const files = [...new Set(PLAN.map((p) => SPECIES[p[0]].file))];
    this.ready = Promise.all(files.map((f) => loader.loadAsync(`${import.meta.env.BASE_URL}models/${f}.glb`).then((g) => [f, g]))).then((res) => {
      const lib = Object.fromEntries(res);
      for (const [sp, x, z, r] of PLAN) this.spawn(sp, lib[SPECIES[sp].file], x, z, r);
    }).catch((e) => console.warn('animals failed', e));
  }

  spawn(sp, gltf, x, z, homeR) {
    const S = SPECIES[sp];
    const model = SkeletonUtils.clone(gltf.scene);
    const box = new THREE.Box3().setFromObject(gltf.scene);
    const size = box.getSize(new V());
    const scale = (S.length / size.z) * (0.92 + this.rnd() * 0.16);
    model.scale.multiplyScalar(scale);
    model.position.y = -box.min.y * scale;
    const holder = new THREE.Group();
    holder.add(model);
    model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
        if (o.material) {
          o.material = o.material.clone();
          o.material.roughness = Math.max(0.7, o.material.roughness ?? 0.8);
          o.material.metalness = 0;
          o.material.envMapIntensity = 0.6;
        }
      }
    });
    const a = {
      sp, S, holder, model, home: new V(x, 0, z), homeR, pos: new V(x, 0, z), yaw: this.rnd() * 6.28,
      speed: 0, target: null, state: 'idle', t: this.rnd() * 5, wait: 4 + this.rnd() * 10, phase: this.rnd() * 6,
      mixer: null, acts: {}, cur: null, lean: 0, height: size.y * scale,
    };
    if (S.clips) {
      a.mixer = new THREE.AnimationMixer(model);
      const find = (n) => gltf.animations.find((c) => c.name === n) || gltf.animations.find((c) => c.name.endsWith('|' + n));
      for (const n of ['Idle', 'Idle_2', 'Idle_Headlow', 'Eating', 'Walk', 'Trot', 'Gallop', 'StandHind', 'RiseHind', 'DropHind']) { const c = find(n); if (c) a.acts[n] = a.mixer.clipAction(c); }
      for (const n of ['RiseHind', 'DropHind']) if (a.acts[n]) { a.acts[n].setLoop(THREE.LoopOnce, 1); a.acts[n].clampWhenFinished = true; }
      a.cur = a.acts.Eating || a.acts.Idle; a.cur.play(); a.cur.time = this.rnd() * 3;
    } else if (S.rig) {
      a.mixer = new THREE.AnimationMixer(model);
      const clip = gltf.animations[0];
      if (clip) { const act = a.mixer.clipAction(clip); act.play(); act.time = this.rnd() * clip.duration; act.timeScale = 0.8 + this.rnd() * 0.4; a.idleAct = act; }
      a.gait = new QuadGait(model, holder, RIGS[S.rig], this.rnd);
      a.gait.onStep = (L, p) => this.onHoof?.(a, p, L.front);
      a.graze = this.rnd() < S.graze ? 1 : 0; a.mood = 3 + this.rnd() * 10; a.lookAt = null;
    }
    this.place(a);
    if (a.gait) { a.gait.reset(); a.mixer.update(0); a.gait.init(); }
    this.scene.add(holder);
    this.list.push(a);
  }

  place(a) {
    a.pos.y = this.terrain.height(a.pos.x, a.pos.z);
    a.holder.position.copy(a.pos);
    a.holder.rotation.y = a.yaw;
  }

  ok(x, z) {
    const h = this.terrain.height(x, z);
    if (h < WATER_LEVEL + 0.25) return false;
    if (Math.hypot(x - TREEHOUSE.x, z - TREEHOUSE.z) < 14) return false;
    if (Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z) < 13) return false;     // not into the keeper's house
    // keep off steep ground
    const e = 1.5;
    const s = Math.abs(this.terrain.height(x + e, z) - this.terrain.height(x - e, z)) + Math.abs(this.terrain.height(x, z + e) - this.terrain.height(x, z - e));
    return s < 1.8;
  }

  pickTarget(a) {
    for (let i = 0; i < 12; i++) {
      const ang = this.rnd() * 6.28, r = Math.sqrt(this.rnd()) * a.homeR;
      const x = a.home.x + Math.cos(ang) * r, z = a.home.z + Math.sin(ang) * r;
      if (this.ok(x, z)) return new V(x, 0, z);
    }
    return a.home.clone();
  }

  play(a, name, fade = 0.4) {
    const act = a.acts[name];
    if (!act || act === a.cur) return;
    act.reset().fadeIn(fade).play();
    a.cur?.fadeOut(fade);
    a.cur = act;
  }

  update(dt, env, player, camPos) {
    const pp = player.pos;
    const pSpeed = player.w.speed;
    for (const a of this.list) {
      const S = a.S;
      const dCam = a.pos.distanceTo(camPos);
      a.t += dt;
      const dx = a.pos.x - pp.x, dz = a.pos.z - pp.z, dp = Math.hypot(dx, dz);
      // shyness: running or getting close spooks the wild ones
      const spook = S.shy * (pSpeed > 3 ? 1.4 : pSpeed > 0.3 ? 1 : 0.55);
      // the bear stands up on its hind legs to get a better look before deciding to leave
      if (S.rears) {
        a.rearCool = Math.max(0, (a.rearCool || 0) - dt);
        if (a.state !== 'flee' && !a.rearT && !a.rearCool && dp < S.shy * 1.6 && dp > spook) {
          a.rearT = 9.3; a.rearCool = 50; a.state = 'idle'; a.t = 0; a.wait = 12;
        }
        if (a.rearT) {
          a.rearT = Math.max(0, a.rearT - dt);
          a.yaw = dampAngle(a.yaw, Math.atan2(-dx, -dz), 1.5, dt);
          if (dp < spook) a.rearT = 0;
        }
      }
      if (S.flee && dp < spook && a.state !== 'flee') {
        a.state = 'flee'; a.t = 0;
        const away = Math.atan2(dx, dz);
        const tx = a.pos.x + Math.sin(away) * 40, tz = a.pos.z + Math.cos(away) * 40;
        a.target = new V(tx, 0, tz);
        this.onSpook?.(a);
      } else if (!S.flee && !a.petted && a.state !== 'flee' && ((dp < S.shy && a.state === 'idle' && pSpeed > 0.2) || (dp < S.shy * 2.2 && pSpeed > 3 && !a.hurry))) {
        // calm animals amble a few steps away — or trot off if someone runs at them
        const startled = pSpeed > 3;
        a.state = 'walk'; a.t = 0; a.hurry = startled;
        const away = Math.atan2(dx, dz) + (this.rnd() - 0.5) * (startled ? 0.5 : 1);
        const dist = startled ? 14 : 6;
        a.target = new V(a.pos.x + Math.sin(away) * dist, 0, a.pos.z + Math.cos(away) * dist);
        if (!this.ok(a.target.x, a.target.z)) a.target = this.pickTarget(a);
      }
      if (a.state === 'idle') {
        if (a.t > a.wait && !a.rearT) {
          a.state = 'walk'; a.t = 0; a.target = this.pickTarget(a);
          // the horse sometimes trots over to the far side of its paddock
          a.hurry = !!S.playful && this.rnd() < S.playful && a.target.distanceTo(a.pos) > a.homeR * 0.5;
        }
      }
      // cows and horse: graze / look around / watch the player
      if (a.gait) {
        a.mood -= dt;
        if (a.mood < 0) { a.mood = 4 + this.rnd() * 12; a.graze = this.rnd() < S.graze ? 1 : 0; a.lookYaw = (this.rnd() - 0.5) * 1.6; }
        const watching = dp < 16 && a.state === 'idle';
        if (watching) { a.lookAt ||= new V(); a.lookAt.set(pp.x, pp.y + 1.6, pp.z); } else a.lookAt = null;
      }
      let want = 0;
      if (a.state === 'walk' || a.state === 'flee') {
        const tx = a.target.x - a.pos.x, tz = a.target.z - a.pos.z, d = Math.hypot(tx, tz);
        const run = a.state === 'flee';
        if (d < 1 || a.t > 40 || (run && a.t > 9) || (a.hurry && a.t > 7)) {
          a.state = 'idle'; a.t = 0; a.wait = 6 + this.rnd() * 18; a.hurry = false;
          if (run) a.home.set(a.pos.x, 0, a.pos.z); // settle where it ran to
        } else {
          a.yaw = dampAngle(a.yaw, Math.atan2(tx, tz), run ? 5 : 1.6, dt);
          const facing = Math.cos(a.yaw - Math.atan2(tx, tz));
          want = (run || a.hurry ? S.run : S.walk) * Math.max(0.15, facing);
        }
      }
      a.speed = damp(a.speed, want, 3, dt);
      if (a.speed > 0.01) {
        const nx = a.pos.x + Math.sin(a.yaw) * a.speed * dt, nz = a.pos.z + Math.cos(a.yaw) * a.speed * dt;
        if (this.ok(nx, nz)) { a.pos.x = nx; a.pos.z = nz; } else { a.state = 'idle'; a.t = 0; a.wait = 1; a.target = null; }
      }
      // ground + slope pitch
      const h = this.terrain.height(a.pos.x, a.pos.z);
      a.pos.y = h;
      const fl = S.length * 0.4;
      const hf = this.terrain.height(a.pos.x + Math.sin(a.yaw) * fl, a.pos.z + Math.cos(a.yaw) * fl);
      const hb = this.terrain.height(a.pos.x - Math.sin(a.yaw) * fl, a.pos.z - Math.cos(a.yaw) * fl);
      a.lean = damp(a.lean, Math.atan2(hb - hf, fl * 2), 4, dt);
      a.holder.position.copy(a.pos);
      a.holder.rotation.set(a.lean, a.yaw, 0, 'YXZ');

      if (a.sp === 'cow' && dCam < 70 && Math.random() < dt / 45) this.onMoo?.(a, dCam);
      // skip animating far-away animals (but keep them moving)
      const animate = dCam < 160;
      a.holder.visible = dCam < 700;
      if (!animate) { if (a.gait) a.gait.stale = true; continue; }
      if (S.clips) {
        let name = a.speed > S.run * 0.7 || (!a.acts.Trot && a.speed > S.walk * 1.6) ? 'Gallop' : a.speed > S.walk * 1.6 ? 'Trot' : a.speed > 0.15 ? 'Walk' : (a.t % 20 < 12 ? 'Eating' : 'Idle');
        if (a.rearT && a.speed < 0.3) name = a.rearT > 6.3 ? 'RiseHind' : a.rearT > 3.3 ? 'StandHind' : 'DropHind';
        this.play(a, name, name === 'RiseHind' || name === 'DropHind' ? 0.25 : 0.35);
        if (a.acts.Walk) a.acts.Walk.timeScale = Math.max(0.5, a.speed / S.walk);
        if (a.acts.Trot) a.acts.Trot.timeScale = Math.max(0.6, a.speed / (S.run * 0.55));
        if (a.acts.Gallop) a.acts.Gallop.timeScale = Math.max(0.6, a.speed / S.run);
        a.mixer.update(dt);
      } else if (a.gait) {
        a.gait.reset();
        a.mixer.update(dt);
        const walking = a.state !== 'idle';
        a.gait.update(dt, {
          speed: a.speed, ground: this.ground,
          graze: walking ? (a.speed < S.walk * 0.5 ? a.graze * 0.3 : 0) : a.lookAt ? 0 : a.graze,
          look: a.lookAt, lookYaw: walking ? 0 : a.lookYaw,
        });
      }
    }
  }
}
