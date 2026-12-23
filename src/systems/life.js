// Small signs of life: butterflies drifting over the flowers, fish leaping in the lake.
import * as THREE from 'three';
import { mulberry32 } from '../core/noise.js';
import { LAKE, WATER_LEVEL, lakeDist } from '../world/layout.js';

const V = THREE.Vector3;

function wingTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.beginPath(); g.ellipse(22, 24, 20, 16, -0.4, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(24, 46, 13, 11, 0.3, 0, Math.PI * 2); g.fill();
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(14, 18, 6, 5, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, 0, 64, 3);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Butterflies {
  constructor(scene, terrain, n = 36) {
    this.terrain = terrain;
    this.rnd = mulberry32(21);
    // two wings hinged on the body axis (x = 0); aSide marks the wing
    const geo = new THREE.InstancedBufferGeometry();
    const pos = [0, 0, -0.5, 1, 0, -0.5, 1, 0, 0.5, 0, 0, 0.5, 0, 0, -0.5, -1, 0, -0.5, -1, 0, 0.5, 0, 0, 0.5];
    const uv = [0, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0];
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6]);
    this.n = n;
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); // xyz + yaw
    this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); // rgb + phase
    geo.setAttribute('aPos', this.aPos); geo.setAttribute('aCol', this.aCol);
    geo.instanceCount = n;
    const palette = ['#fff4d6', '#ffd36b', '#ff9a5a', '#a8c8ff', '#ffffff', '#f2b8e0'].map((c) => new THREE.Color(c));
    this.bugs = [];
    for (let i = 0; i < n; i++) {
      const c = palette[Math.floor(this.rnd() * palette.length)];
      this.aCol.setXYZW(i, c.r, c.g, c.b, this.rnd() * 10);
      this.bugs.push({ p: new V(), v: new V(), home: new V(), t: this.rnd() * 10, alive: false, rest: 0 });
    }
    this.uniforms = { uTime: { value: 0 }, uMap: { value: wingTexture() }, uLight: { value: new THREE.Color(1, 1, 1) } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, side: THREE.DoubleSide, alphaTest: 0.5,
      vertexShader: /* glsl */`
        attribute vec4 aPos; attribute vec4 aCol; uniform float uTime; varying vec2 vUv; varying vec3 vCol;
        void main(){
          vec3 p = position * 0.045;
          float side = sign(position.x);
          float flap = sin(uTime * 22.0 + aCol.w * 7.0) * 0.9 + 0.35;
          float a = flap * side;
          p = vec3(p.x * cos(a), abs(p.x) * sin(flap), p.z);
          float c = cos(aPos.w), s = sin(aPos.w);
          p = vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
          vUv = uv; vCol = aCol.rgb;
          gl_Position = projectionMatrix * viewMatrix * vec4(aPos.xyz + p, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uMap; uniform vec3 uLight; varying vec2 vUv; varying vec3 vCol;
        void main(){
          vec4 t = texture2D(uMap, vUv);
          if (t.a < 0.5) discard;
          gl_FragColor = vec4(vCol * t.rgb * uLight, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  update(dt, env, focus) {
    this.uniforms.uTime.value = env.elapsed;
    this.uniforms.uLight.value.copy(env.pal.sun).lerp(env.pal.amb, 0.5).multiplyScalar(0.8 + 0.4 * Math.max(0, env.sunDir.y));
    const active = (1 - env.nightFactor) * (1 - env.rain) * (env.springW + env.summerW + env.autumnW * 0.3) * (env.hour > 7 && env.hour < 19.5 ? 1 : 0);
    const want = Math.round(this.n * Math.min(1, active));
    let i = 0;
    for (const b of this.bugs) {
      if (i >= want) { b.alive = false; this.aPos.setXYZW(i, 0, -999, 0, 0); i++; continue; }
      if (!b.alive || b.p.distanceTo(focus) > 45) {
        const a = this.rnd() * Math.PI * 2, r = 6 + this.rnd() * 30;
        b.home.set(focus.x + Math.cos(a) * r, 0, focus.z + Math.sin(a) * r);
        if (lakeDist(b.home.x, b.home.z) < 1.05) { this.aPos.setXYZW(i, 0, -999, 0, 0); i++; continue; }
        b.p.copy(b.home); b.p.y = this.terrain.height(b.home.x, b.home.z) + 0.6;
        b.alive = true;
      }
      b.t += dt;
      // fluttery wander around home, dipping to the flowers
      const g = this.terrain.height(b.p.x, b.p.z);
      const target = new V(b.home.x + Math.sin(b.t * 0.37) * 3, g + 0.5 + Math.sin(b.t * 1.3) * 0.35 + Math.max(0, Math.sin(b.t * 0.21)) * 0.8, b.home.z + Math.cos(b.t * 0.29) * 3);
      b.v.lerp(target.sub(b.p).multiplyScalar(0.8), 1 - Math.exp(-2 * dt));
      b.v.x += (this.rnd() - 0.5) * dt * 6; b.v.y += (this.rnd() - 0.5) * dt * 8; b.v.z += (this.rnd() - 0.5) * dt * 6;
      b.p.addScaledVector(b.v, dt);
      if (b.p.y < g + 0.15) b.p.y = g + 0.15;
      this.aPos.setXYZW(i, b.p.x, b.p.y, b.p.z, Math.atan2(b.v.x, b.v.z));
      i++;
    }
    this.aPos.needsUpdate = true;
    this.mesh.visible = want > 0;
  }
}

export class FishJumps {
  constructor(scene, lake, audio) {
    this.lake = lake; this.audio = audio;
    this.rnd = mulberry32(5);
    this.next = 6;
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 6), new THREE.MeshStandardMaterial({ color: '#b9b8a8', roughness: 0.3, metalness: 0.4 }));
    body.scale.set(0.11, 0.14, 0.38);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.14, 3), body.material);
    tail.rotation.x = -Math.PI / 2; tail.position.z = -0.22; tail.scale.set(0.3, 1, 1);
    this.fish = new THREE.Group(); this.fish.add(body, tail);
    this.fish.visible = false;
    scene.add(this.fish);
    this.jump = null;
  }
  update(dt, env, focus) {
    if (env.snowCover > 0.6) { this.fish.visible = false; return; }
    if (this.jump) {
      const j = this.jump; j.t += dt;
      const k = j.t / j.dur;
      if (k >= 1) {
        this.lake.addRipple(j.b.x, j.b.z, 0.7); this.fish.visible = false; this.jump = null;
        if (j.b.distanceTo(focus) < 45) this.audio?.splash(0.45);
        return;
      }
      this.fish.position.lerpVectors(j.a, j.b, k);
      this.fish.position.y = WATER_LEVEL + Math.sin(k * Math.PI) * j.h;
      this.fish.rotation.set(-Math.cos(k * Math.PI) * 1.1, j.yaw, Math.sin(k * 9) * 0.2);
      return;
    }
    // more jumps at dawn and dusk, in light rain, and when it's calm
    const rate = 0.6 + (Math.abs(env.hour - 6.8) < 1.5 || Math.abs(env.hour - 19) < 1.5 ? 1.2 : 0) + env.rain * 0.5;
    this.next -= dt * rate;
    if (this.next > 0) return;
    this.next = 8 + this.rnd() * 22;
    // somewhere on the lake not too far from the player
    for (let tries = 0; tries < 10; tries++) {
      const a = this.rnd() * Math.PI * 2, r = 10 + this.rnd() * 50;
      const x = focus.x + Math.cos(a) * r, z = focus.z + Math.sin(a) * r;
      if (lakeDist(x, z) > 0.9) continue;
      const yaw = this.rnd() * Math.PI * 2, len = 0.8 + this.rnd() * 0.9;
      const A = new V(x, WATER_LEVEL, z), B = new V(x + Math.sin(yaw) * len, WATER_LEVEL, z + Math.cos(yaw) * len);
      this.jump = { a: A, b: B, t: 0, dur: 0.55 + this.rnd() * 0.25, h: 0.35 + this.rnd() * 0.4, yaw };
      this.fish.visible = true;
      this.fish.scale.setScalar(0.7 + this.rnd() * 0.8);
      this.lake.addRipple(x, z, 0.5);
      return;
    }
  }
}
