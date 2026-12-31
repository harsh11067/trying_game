// Robins that hop, perch and come to sit beside you; flocks wheeling over the valley.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mulberry32 } from '../core/noise.js';
import { oneSkin, takesRoom } from '../render/still.js';

const V = THREE.Vector3;
const Z_AXIS = new THREE.Vector3(0, 0, 1);

function flockBirdGeometry() {
  // body + two wings; attribute aWing: -1 left wingtip, +1 right wingtip, 0 body
  const pos = [
    // body (thin diamond)
    0, 0, 0.18, 0.03, 0, 0, 0, 0.02, -0.16,
    0, 0, 0.18, 0, 0.02, -0.16, -0.03, 0, 0,
    // left wing
    -0.02, 0, 0.05, -0.34, 0, -0.02, -0.02, 0, -0.07,
    // right wing
    0.02, 0, 0.05, 0.02, 0, -0.07, 0.34, 0, -0.02,
  ];
  const wing = [0, 0, 0, 0, 0, 0, 0, -1, 0, 0, 0, 1];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aWing', new THREE.Float32BufferAttribute(wing, 1));
  g.computeVertexNormals();
  return g;
}

// swallow: slim body, long swept sickle wings, deep forked tail
function swallowGeometry() {
  const pos = [
    0, 0, 0.10, 0.018, 0, 0, 0, 0.012, -0.07,
    0, 0, 0.10, 0, 0.012, -0.07, -0.018, 0, 0,
    // wings swept back
    -0.012, 0, 0.03, -0.17, 0, -0.06, -0.012, 0, -0.025,
    0.012, 0, 0.03, 0.012, 0, -0.025, 0.17, 0, -0.06,
    // forked tail streamers
    0, 0, -0.06, -0.035, 0, -0.17, -0.008, 0, -0.075,
    0, 0, -0.06, 0.008, 0, -0.075, 0.035, 0, -0.17,
  ];
  const wing = [0, 0, 0, 0, 0, 0, 0, -1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aWing', new THREE.Float32BufferAttribute(wing, 1));
  g.computeVertexNormals();
  return g;
}

function flockMesh(geo, color, n, flap, amp, u) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.75, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = u;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aWing; uniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = uTime * ${flap.toFixed(2)} + instanceMatrix[3][0] * 0.9 + instanceMatrix[3][2] * 0.4;
        float glide = smoothstep(0.1, 0.8, sin(uTime * 0.9 + instanceMatrix[3][2] * 0.2));
        transformed.y += abs(aWing) * sin(ph) * ${amp.toFixed(3)} * (1.0 - glide * 0.85);`);
  };
  m.customProgramCacheKey = () => `flock${flap}${amp}`;
  const mesh = new THREE.InstancedMesh(geo, m, n);
  mesh.frustumCulled = false;
  return mesh;
}

export class Birds {
  constructor(scene, loader, terrain, perchSpots) {
    this.scene = scene; this.terrain = terrain;
    this.perches = perchSpots;     // [{pos: Vector3, yaw}]
    this.rnd = mulberry32(77);
    this.robins = [];
    this.focusSeat = null;

    // ---- flocks
    const N = 36;
    this.flock = [];
    const centers = [new V(-40, 48, -120), new V(120, 60, -60), new V(-160, 42, 60)];
    for (let i = 0; i < N; i++) {
      const c = centers[i % 3];
      this.flock.push({ c, ph: this.rnd() * 6.28, r: 30 + this.rnd() * 30, sp: 0.18 + this.rnd() * 0.08, off: new V((this.rnd() - 0.5) * 8, (this.rnd() - 0.5) * 5, (this.rnd() - 0.5) * 8), flap: this.rnd() * 6 });
    }
    this.flockU = { uTime: { value: 0 } };
    const fm = new THREE.MeshStandardMaterial({ color: '#2a2420', roughness: 0.9, side: THREE.DoubleSide });
    fm.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = this.flockU.uTime;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aWing; uniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float ph = uTime * 9.0 + instanceMatrix[3][0] * 0.7 + instanceMatrix[3][2] * 0.3;
          float glide = smoothstep(-0.2, 0.6, sin(uTime * 0.6 + instanceMatrix[3][2]));
          transformed.y += abs(aWing) * sin(ph) * 0.22 * (1.0 - glide * 0.8);`);
    };
    this.flockMesh = new THREE.InstancedMesh(flockBirdGeometry(), fm, N);
    this.flockMesh.frustumCulled = false;
    this.flockMesh.scale.setScalar(1);
    scene.add(this.flockMesh);
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.sc = new V(2.2, 2.2, 2.2);

    // ---- swallows hawking insects low over the lake at dusk and dawn, dipping to drink
    this.swallows = [];
    for (let i = 0; i < 14; i++) {
      this.swallows.push({ a1: 0.07 + this.rnd() * 0.05, a2: 0.09 + this.rnd() * 0.06, a3: 0.35 + this.rnd() * 0.3, p1: this.rnd() * 6.28, p2: this.rnd() * 6.28, p3: this.rnd() * 6.28, k: 0.35 + this.rnd() * 0.5, dipped: false });
    }
    this.swallowMesh = flockMesh(swallowGeometry(), '#1c2230', this.swallows.length, 22, 0.07, this.flockU.uTime);
    this.swallowMesh.visible = false;
    scene.add(this.swallowMesh);
    // ---- crows flying home to the western woods at sunset
    this.crows = [];
    for (let i = 0; i < 11; i++) this.crows.push({ lag: i * (3 + this.rnd() * 5), side: (this.rnd() - 0.5) * 60, alt: 26 + this.rnd() * 18, sp: 9 + this.rnd() * 2.5 });
    this.crowMesh = flockMesh(flockBirdGeometry(), '#0c0c0e', this.crows.length, 5.5, 0.24, this.flockU.uTime);
    this.crowMesh.visible = false;
    scene.add(this.crowMesh);
    this.sw = new V(); this.sw2 = new V(); this.scSw = new V(1.25, 1.25, 1.25); this.scCrow = new V(2.6, 2.6, 2.6);

    // ---- robins (async)
    this.ready = loader.loadAsync(import.meta.env.BASE_URL + 'models/robin.glb').then((gltf) => {
      const src = gltf.scene;
      const box = new THREE.Box3().setFromObject(src);
      const size = box.getSize(new V());
      const scale = 0.17 / Math.max(size.x, size.z);
      src.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
      const clips = gltf.animations;
      const clip = (name) => clips.find((c) => c.name.includes(name));
      for (let i = 0; i < 5; i++) {
        const model = SkeletonUtils.clone(src);
        const holder = new THREE.Group();
        model.scale.setScalar(scale);
        model.position.y = -box.min.y * scale;
        holder.add(model); oneSkin(holder);
        scene.add(holder);
        const mixer = new THREE.AnimationMixer(model);
        const acts = {
          idle: mixer.clipAction(clip('land_idle_A0')), idle2: mixer.clipAction(clip('land_idle_A1') || clip('land_idle_A0')),
          hop: mixer.clipAction(clip('land_hop_1')), fly: mixer.clipAction(clip('air_fly_A0')), glide: mixer.clipAction(clip('air_fly_A1') || clip('air_fly_A0')),
        };
        for (const a of Object.values(acts)) if (a) a.enabled = true;
        acts.idle.play();
        const r = { holder, mixer, acts, cur: acts.idle, state: 'perch', t: this.rnd() * 5, from: new V(), to: new V(), ctrl: new V(), dur: 1, yaw: 0, perch: null, hopTo: null };
        const p = this.randomPerch();
        r.perch = p; holder.position.copy(p.pos); r.yaw = this.rnd() * 6.28;
        this.robins.push(r);
      }
    }).catch((e) => console.warn('robin load failed', e));
  }

  randomPerch(near, maxD = 1e9, exclude) {
    const opts = this.perches.filter((p) => p !== exclude && (!near || p.pos.distanceTo(near) < maxD));
    return opts[Math.floor(this.rnd() * opts.length)] || this.perches[0];
  }

  play(r, name, fade = 0.25) {
    const a = r.acts[name];
    if (!a || a === r.cur) return;
    a.reset().fadeIn(fade).play();
    r.cur.fadeOut(fade);
    r.cur = a;
  }

  flyTo(r, perch) {
    r.state = 'fly'; r.perch = perch;
    r.from.copy(r.holder.position); r.to.copy(perch.pos);
    const mid = r.from.clone().lerp(r.to, 0.5);
    mid.y = Math.max(r.from.y, r.to.y) + 2 + r.from.distanceTo(r.to) * 0.15;
    r.ctrl.copy(mid);
    r.dur = Math.max(1.2, r.from.distanceTo(r.to) / 6);
    r.t = 0;
    this.play(r, 'fly', 0.15);
    this.onFlap?.(r.holder.position);
  }

  // called when the player sits somewhere: invite birds to land nearby
  setSeat(points) {
    if (!points) { this.focusSeat = null; return; }
    const seatPerches = points.map((p) => {
      let q = this.perches.find((o) => o.pos.distanceToSquared(p) < 1e-4);
      if (!q) { q = { pos: p.clone() }; this.perches.push(q); }
      return q;
    });
    this.focusSeat = seatPerches;
    let k = 0;
    for (const r of this.robins) {
      if (k >= Math.min(2, seatPerches.length)) break;
      const target = seatPerches[k % seatPerches.length];
      setTimeout(() => { if (this.focusSeat === seatPerches) this.flyTo(r, target); }, 2500 + k * 3500 + this.rnd() * 2000);
      k++;
    }
  }

  update(dt, env, playerPos, playerSpeed, eye = playerPos) {
    // flocks
    this.flockU.uTime.value = env.elapsed;
    const t = env.elapsed;
    this.flock.forEach((b, i) => {
      const a = b.ph + t * b.sp;
      const p = new V(b.c.x + Math.cos(a) * b.r + b.off.x + Math.sin(t * 0.3 + i) * 3, b.c.y + b.off.y + Math.sin(a * 2) * 4, b.c.z + Math.sin(a) * b.r * 0.7 + b.off.z);
      const dir = new V(-Math.sin(a), 0.1 * Math.cos(a * 2), Math.cos(a) * 0.7).normalize();
      this.q.setFromUnitVectors(new V(0, 0, 1), dir);
      this.m4.compose(p, this.q, this.sc);
      this.flockMesh.setMatrixAt(i, this.m4);
    });
    this.flockMesh.instanceMatrix.needsUpdate = true;
    // fewer birds at night and in rain
    this.flockMesh.visible = env.nightFactor < 0.7 && env.rain < 0.6;
    this.updateDusk(dt, env);

    // robins
    for (const r of this.robins) {
      // four hundred bones in a bird a hand long: only worth it where it can be seen
      const far = r.holder.position.distanceToSquared(eye); r.owed = (r.owed || 0) + dt; if (far < 26 * 26 || (far < 90 * 90 && r.owed > 0.09)) { r.mixer.update(r.owed); r.owed = 0; r.holder._still = 0; } else r.holder._still = 99;
      r.t += dt;
      const pos = r.holder.position;
      if (r.state === 'fly') {
        const k = Math.min(1, r.t / r.dur);
        const e = k * k * (3 - 2 * k);
        const a = r.from.clone().lerp(r.ctrl, e), b = r.ctrl.clone().lerp(r.to, e);
        const np = a.lerp(b, e);
        const d = np.clone().sub(pos);
        if (d.lengthSq() > 1e-6) r.yaw = Math.atan2(d.x, d.z);
        pos.copy(np);
        if (k > 0.75) this.play(r, 'glide', 0.2);
        if (k >= 1) { r.state = 'perch'; r.t = 0; this.play(r, 'idle', 0.3); if (r.perch?.yaw !== undefined) r.yaw = r.perch.yaw + (this.rnd() - 0.5) * 1.2; }
      } else {
        // perched: idle, look around, occasional hop, leave if startled
        if (r.t > 3 + this.rnd() * 6 && this.rnd() < dt * 0.6) {
          r.t = 0;
          if (this.rnd() < 0.35) this.play(r, 'idle2'); else this.play(r, 'idle');
          r.yaw += (this.rnd() - 0.5) * 1.5;
        }
        const dist = pos.distanceTo(playerPos);
        const isSeatPerch = this.focusSeat && this.focusSeat.includes(r.perch);
        if (!isSeatPerch && dist < (playerSpeed > 3 ? 6 : 2.2) && playerSpeed > 0.3) this.flyTo(r, this.randomPerch(pos, 60, r.perch));
        else if (!isSeatPerch && r.t > 14 && this.rnd() < dt * 0.05) this.flyTo(r, this.randomPerch(pos, 80, r.perch));
      }
      r.holder.rotation.y = r.yaw;
      takesRoom(r.holder, 0.06, 0.32); r.holder.visible = far < 90 * 90 && (env.nightFactor < 0.85 || r.state === 'perch');
    }
  }

  // swallows over the lake around dusk/dawn (spring–summer), crows heading home at sunset
  updateDusk(dt, env) {
    const h = env.hour, t = env.elapsed;
    const warm = env.season === 0 || env.season === 1;
    const swOn = warm && env.rain < 0.4 && ((h > 17.3 && h < 20.6) || (h > 5.6 && h < 8.2));
    this.swallowMesh.visible = swOn;
    if (swOn) {
      const L = { x: 10, z: -165, rx: 135 * 0.72, rz: 58 * 0.7 };
      this.swallows.forEach((b, i) => {
        const x = L.x + Math.sin(t * b.a1 + b.p1) * L.rx * b.k + Math.sin(t * 0.7 + i) * 6;
        const z = L.z + Math.sin(t * b.a2 + b.p2) * L.rz * b.k + Math.cos(t * 0.53 + i * 2) * 5;
        const dip = Math.pow(Math.abs(Math.sin(t * b.a3 + b.p3)), 0.35);
        const y = 0.12 + dip * 3.2;
        this.sw.set(x, y, z);
        // heading from the analytic derivative
        const vx = Math.cos(t * b.a1 + b.p1) * b.a1 * L.rx * b.k + Math.cos(t * 0.7 + i) * 4.2;
        const vz = Math.cos(t * b.a2 + b.p2) * b.a2 * L.rz * b.k - Math.sin(t * 0.53 + i * 2) * 2.65;
        this.sw2.set(vx, 0, vz).normalize();
        this.q.setFromUnitVectors(Z_AXIS, this.sw2);
        this.m4.compose(this.sw, this.q, this.scSw);
        this.swallowMesh.setMatrixAt(i, this.m4);
        if (y < 0.2 && !b.dipped) { b.dipped = true; this.onSkim?.(x, z); } else if (y > 0.8) b.dipped = false;
      });
      this.swallowMesh.instanceMatrix.needsUpdate = true;
    }
    const crowOn = env.rain < 0.5 && h > 17.6 && h < 20.2;
    this.crowMesh.visible = crowOn;
    if (crowOn) {
      // a loose line from the eastern fields to the western woods, repeating every ~2 minutes
      const ax = 320, az = 40, bx = -330, bz = 120, len = Math.hypot(bx - ax, bz - az);
      const dx = (bx - ax) / len, dz = (bz - az) / len;
      this.crows.forEach((c, i) => {
        const s = ((t - c.lag) * c.sp) % (len + 400) - 200;
        const k = s / len;
        this.sw.set(ax + dx * s - dz * c.side + Math.sin(t * 0.4 + i) * 4, c.alt + Math.sin(t * 0.3 + i * 1.7) * 2 + Math.sin(k * Math.PI) * 10, az + dz * s + dx * c.side);
        this.sw2.set(dx, 0, dz);
        this.q.setFromUnitVectors(Z_AXIS, this.sw2);
        this.m4.compose(this.sw, this.q, this.scCrow);
        this.crowMesh.setMatrixAt(i, this.m4);
      });
      this.crowMesh.instanceMatrix.needsUpdate = true;
    }
  }
}
