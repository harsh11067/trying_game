// Petals, leaves, snow, rain, chimney smoke and fireflies.
import * as THREE from 'three';
import { mulberry32, GLSL_NOISE } from '../core/noise.js';

function softDot() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.4, 'rgba(255,255,255,0.5)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
function petalTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.beginPath(); g.moveTo(32, 4); g.bezierCurveTo(58, 18, 52, 54, 32, 60); g.bezierCurveTo(12, 54, 6, 18, 32, 4); g.fill();
  g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.moveTo(26, 0); g.lineTo(32, 10); g.lineTo(38, 0); g.fill();
  return new THREE.CanvasTexture(c);
}

// ---------------------------------------------------------------- falling bits (CPU, instanced)
export class FallingBits {
  constructor(scene, terrain, max = 900) {
    this.terrain = terrain;
    this.max = max;
    this.p = [];
    const geo = new THREE.PlaneGeometry(0.09, 0.07);
    this.mat = new THREE.MeshStandardMaterial({ map: petalTex(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8, color: '#ffc2d6' });
    this.mesh = new THREE.InstancedMesh(geo, this.mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    scene.add(this.mesh);
    this.colorAttr = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
    this.mesh.instanceColor = this.colorAttr;
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.s = new THREE.Vector3();
    this.rnd = mulberry32(11);
    this.ambientAcc = 0;
  }
  spawn(x, y, z, opts = {}) {
    if (this.p.length >= this.max) this.p.shift();
    const r = this.rnd;
    this.p.push({
      x, y, z, vx: (r() - 0.5) * (opts.spread ?? 1.2), vy: opts.vy ?? -0.2 - r() * 0.3, vz: (r() - 0.5) * (opts.spread ?? 1.2),
      rx: r() * 6, ry: r() * 6, rz: r() * 6, sp: 2 + r() * 4, ph: r() * 6, life: opts.life ?? 14, age: 0, ground: false,
      size: opts.size ?? (0.8 + r() * 0.6), tint: opts.tint ?? 1, snow: !!opts.snow,
    });
  }
  burst(center, radius, n, opts) {
    for (let i = 0; i < n; i++) {
      const a = this.rnd() * Math.PI * 2, rr = Math.sqrt(this.rnd()) * radius;
      this.spawn(center.x + Math.cos(a) * rr, center.y + (this.rnd() - 0.3) * radius * 0.6, center.z + Math.sin(a) * rr, opts);
    }
  }
  update(dt, env, emitters, camPos) {
    // ambient drift from blossom trees / autumn leaves / snowfall around the camera
    this.mat.color.copy(env.seasonCols.petal);
    const rate = env.springW * 14 + env.autumnW * 10;
    this.ambientAcc += dt * rate;
    while (this.ambientAcc > 1 && emitters.length) {
      this.ambientAcc -= 1;
      const e = emitters[Math.floor(this.rnd() * emitters.length)];
      if (e.pos.distanceToSquared(camPos) > 90 * 90) continue;
      this.spawn(e.pos.x + (this.rnd() - 0.5) * e.r * 2, e.pos.y + this.rnd() * e.h, e.pos.z + (this.rnd() - 0.5) * e.r * 2, { spread: 0.6 });
    }
    if (env.snowCover > 0.3 && env.rain > 0.05) {
      const n = Math.floor(env.rain * 40 * dt * 10);
      for (let i = 0; i < n; i++) this.spawn(camPos.x + (this.rnd() - 0.5) * 40, camPos.y + 8 + this.rnd() * 6, camPos.z + (this.rnd() - 0.5) * 40, { snow: true, vy: -0.8, spread: 0.3, life: 18, size: 0.5 });
    }
    const wind = env.wind;
    let n = 0;
    const keep = [];
    for (const p of this.p) {
      p.age += dt;
      if (p.age > p.life) continue;
      if (!p.ground && this.covered?.(p.x, p.y, p.z)) continue;   // petals and snow don't fall through roofs
      if (!p.ground) {
        p.ph += dt * p.sp;
        p.vx += (Math.sin(p.ph) * 0.6 + wind * 0.5 - p.vx) * dt * 1.5;
        p.vz += (Math.cos(p.ph * 0.7) * 0.6 + wind * 0.25 - p.vz) * dt * 1.5;
        p.vy += (-0.55 - p.vy) * dt * 2;
        p.x += p.vx * dt; p.y += p.vy * dt + Math.sin(p.ph * 1.3) * 0.004; p.z += p.vz * dt;
        p.rx += dt * p.sp * 0.7; p.rz += dt * p.sp;
        const gy = this.terrain.height(p.x, p.z) + 0.02;
        if (p.y < gy) { p.y = gy; p.ground = true; p.rx = Math.PI / 2; p.life = Math.min(p.life, p.age + 6); }
      }
      keep.push(p);
      const fade = Math.min(1, (p.life - p.age) / 1.5);
      this.e.set(p.rx, p.ry, p.rz); this.q.setFromEuler(this.e);
      const near = Math.hypot(p.x - camPos.x, p.y - camPos.y, p.z - camPos.z), s = p.size * fade * (p.snow ? 0.6 : 1) * Math.min(1, Math.max(0, (near - 0.55) / 0.9));      // one right at the lens is a grey plate, not a petal
      this.s.set(s, s, s);
      this.m4.compose(new THREE.Vector3(p.x, p.y, p.z), this.q, this.s);
      this.mesh.setMatrixAt(n, this.m4);
      const c = p.snow ? 1.4 : p.tint;
      this.colorAttr.setXYZ(n, c, c, c);
      n++;
    }
    this.p = keep;
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.colorAttr.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- rain (GPU)
export class Rain {
  constructor(scene) {
    const N = 14000, R = 34;
    const geo = new THREE.InstancedBufferGeometry();
    const base = new THREE.PlaneGeometry(0.012, 0.6);
    geo.index = base.index; geo.attributes.position = base.attributes.position; geo.attributes.uv = base.attributes.uv;
    const rnd = mulberry32(5);
    const a = new Float32Array(N * 4);
    // (rain uses the first nine thousand; snow falls slowly and is seen one by one, so it gets them all, in a tighter room)
    for (let i = 0; i < N; i++) { a[i * 4] = (rnd() - 0.5) * R * 2; a[i * 4 + 1] = rnd() * 30; a[i * 4 + 2] = (rnd() - 0.5) * R * 2; a[i * 4 + 3] = rnd(); }
    geo.setAttribute('aP', new THREE.InstancedBufferAttribute(a, 4));
    geo.instanceCount = N;
    this.uniforms = { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uAmt: { value: 0 }, uR: { value: R }, uSnow: { value: 0 }, uCol: { value: new THREE.Color() }, uWind: { value: 0 },
      uShelterA: { value: new THREE.Vector4(0, 0, 1, 0) }, uShelterB: { value: new THREE.Vector4(0, 0, 0, -1e9) } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false,
      vertexShader: /* glsl */`
        attribute vec4 aP; uniform float uTime, uR, uAmt, uSnow, uWind; uniform vec3 uCam; uniform vec4 uShelterA, uShelterB; varying float vA; varying vec2 vUv;
        void main(){
          float speed = mix(14.0, 1.25, uSnow), Rr = uR * mix(1.0, 0.68, uSnow), Hh = mix(30.0, 17.0, uSnow);
          float y = mod(aP.y - uTime * speed * (0.75 + aP.w * 0.5), Hh);
          vec3 c = uCam;
          vec2 xz = c.xz + mod(aP.xz + uSnow * vec2(uWind * 0.9, uWind * 0.35) * uTime - c.xz + Rr, Rr * 2.0) - Rr;
          xz += uSnow * vec2(sin(uTime * 0.7 + aP.w * 90.0), cos(uTime * 0.53 + aP.w * 131.0)) * (0.2 + 0.4 * fract(aP.w * 17.0)); xz.x += (1.0 - uSnow) * uWind * (30.0 - y) * 0.03;
          vec3 wp = vec3(xz.x, c.y - mix(10.0, 6.5, uSnow) + y, xz.y);
          // billboard around Y toward camera
          vec3 toCam = normalize(vec3(cameraPosition.x - wp.x, 0.0, cameraPosition.z - wp.z));
          vec3 right = normalize(cross(vec3(0.0,1.0,0.0), toCam));
          float far = distance(wp, cameraPosition), fl = max(0.026 + 0.034 * fract(aP.w * 41.0), far * 0.0036); vec2 sz = mix(vec2(1.0, 1.0), vec2(fl / 0.012, fl / 0.6), uSnow);      // a flake never gets smaller than the eye can follow
          wp += right * position.x * sz.x + vec3(0.0, position.y * sz.y, 0.0) + vec3((1.0 - uSnow) * uWind * 0.3 * position.y, 0.0, 0.0);
          vA = step(aP.w, mix(uAmt * 0.64, 0.25 + 0.75 * uAmt, uSnow)) * step(0.001, uAmt) * smoothstep(Rr, Rr * 0.5, distance(xz, c.xz)) * mix(1.0, smoothstep(0.35, 1.2, far) * smoothstep(0.0, 0.12, uAmt), uSnow);
          // no rain under the treehouse roof (a box turned to the house: centre/cos/sin, half sizes, floor/ridge)
          vec2 sd = wp.xz - uShelterA.xy;
          vec2 sl = vec2(sd.x * uShelterA.z - sd.y * uShelterA.w, sd.x * uShelterA.w + sd.y * uShelterA.z);
          if (abs(sl.x) < uShelterB.x && abs(sl.y) < uShelterB.y && wp.y > uShelterB.z && wp.y < uShelterB.w) vA = 0.0;
          vUv = uv;
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uCol; uniform float uSnow; varying float vA; varying vec2 vUv;
        void main(){
          float d = mix(1.0, smoothstep(1.0, 0.25, length(vUv - 0.5) * 2.0), uSnow);
          float a = vA * mix(0.28, 0.9, uSnow) * clamp(d, 0.0, 1.0);
          if (a < 0.01) discard;
          gl_FragColor = vec4(uCol, a);
        }`,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    scene.add(this.mesh);
  }
  update(env, camera) {
    const u = this.uniforms;
    u.uTime.value = env.elapsed;
    u.uCam.value.copy(camera.position);
    u.uAmt.value = env.rain;
    u.uSnow.value = env.snowCover > 0.5 ? 1 : 0;
    u.uWind.value = env.wind;
    u.uCol.value.copy(env.pal.hor).lerp(new THREE.Color('#ffffff'), 0.4);
    this.mesh.visible = env.rain > 0.01;
  }
  setShelter(sh) {
    this.uniforms.uShelterA.value.set(sh.x, sh.z, sh.cos, sh.sin);
    this.uniforms.uShelterB.value.set(sh.hx, sh.hz, sh.floorY, sh.eaveY + sh.rise);
  }
}

// ---------------------------------------------------------------- chimney smoke
export class Smoke {
  constructor(scene, chimneys) {
    // a chimney marked dynamic can start and stop (its smoking flag is read every frame, and the plume fades)
    this.chimneys = chimneys.filter((c) => c.smoking || c.dynamic);
    for (const c of this.chimneys) c.amt = c.smoking ? 1 : 0;
    const per = 34;
    this.N = this.chimneys.length * per;
    this.parts = [];
    const rnd = mulberry32(8);
    for (let i = 0; i < this.N; i++) this.parts.push({ c: this.chimneys[Math.floor(i / per)], age: ((i % per) / per) * 13, life: 13, ox: rnd() - 0.5, oz: rnd() - 0.5, k: 0.8 + rnd() * 0.4 });
    const geo = new THREE.PlaneGeometry(1, 1);
    this.info = new THREE.InstancedBufferAttribute(new Float32Array(this.N * 3), 3); this.info.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aInfo', this.info);
    for (let i = 0; i < this.N; i++) this.info.setZ(i, rnd() * 40);
    // each puff is a scrap of curling cloud: noise eats its edge as it ages, the sun lights the side it stands on
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uSun: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, uSunV: { value: new THREE.Vector3() } },
      vertexShader: 'attribute vec3 aInfo; varying vec2 vUv; varying vec3 vI; void main(){ vUv = uv * 2.0 - 1.0; vI = aInfo; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 uSun, uAmb, uSunV; varying vec2 vUv; varying vec3 vI;
        float h(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main(){
          float r = length(vUv); if (r > 1.0) discard;
          float a = vI.z * 0.7 + vI.y * 1.1, c = cos(a), s = sin(a); vec2 q = mat2(c, -s, s, c) * vUv * 1.7 + vI.z;
          float d = n(q) * 0.5 + n(q * 2.3 + 4.0) * 0.3 + n(q * 5.1 - vI.y) * 0.2;
          float body = smoothstep(1.0, 0.1, r + (0.5 - d) * 0.95);
          vec3 N = normalize(vec3(vUv + (d - 0.5) * 0.9, sqrt(max(0.05, 1.0 - r * r))));
          float w = 0.5 + 0.5 * dot(N, uSunV), back = pow(max(-uSunV.z, 0.0), 4.0);
          gl_FragColor = vec4(uAmb * (0.55 + 0.35 * N.y) + uSun * (0.42 * w * w + 0.7 * back * (1.0 - body)), body * vI.x);
        }` });
    this.mesh = new THREE.InstancedMesh(geo, this.mat, this.N);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.mesh);
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3();
  }
  update(dt, env, camera) {
    this.q.copy(camera.quaternion);
    const U = this.mat.uniforms, up = THREE.MathUtils.smoothstep(env.sunDir.y, -0.05, 0.08);
    U.uSun.value.copy(env.pal.sun).multiplyScalar(up * (1 - env.rain * 0.7)); U.uAmb.value.copy(env.pal.amb); U.uSunV.value.copy(env.sunDir).transformDirection(camera.matrixWorldInverse);
    for (const c of this.chimneys) if (c.dynamic) c.amt += ((c.smoking ? 1 : 0) - c.amt) * Math.min(1, dt * 0.6);
    let i = 0;
    for (const p of this.parts) {
      p.age += dt; if (p.age > p.life) p.age -= p.life;
      const t = p.age / p.life, sc = p.c.scale || 1;            // a ship's funnel: bigger puffs, rising faster
      // hot out of the flue it goes straight up; as it cools the breeze takes it and it spreads
      const rise = (2.1 * p.age - 0.062 * p.age * p.age) * 0.62 * sc, lean = env.wind * p.age * p.age * 0.085 * sc, wob = Math.sin(p.age * 0.9 + env.elapsed * 0.3 + p.ox * 3);
      this.v.set(p.c.pos.x + (p.ox * (0.12 + t * 1.3) + wob * 0.35 * t) * sc + lean, p.c.pos.y + rise, p.c.pos.z + (p.oz * (0.12 + t * 1.3) + Math.cos(p.age * 0.7 + p.oz * 4) * 0.3 * t) * sc + lean * 0.25);
      const s = (0.42 + 3.6 * Math.pow(t, 0.8)) * sc * p.k;
      this.info.setX(i, Math.min(1, t * 14) * Math.pow(1 - t, 1.5) * 0.5 * (1 - env.rain * 0.4) * p.c.amt); this.info.setY(i, p.age * 0.35);
      this.s.set(s, s, 1); this.m4.compose(this.v, this.q, this.s); this.mesh.setMatrixAt(i++, this.m4);
    }
    this.mesh.instanceMatrix.needsUpdate = true; this.info.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- fireflies (GPU)
export class Fireflies {
  constructor(scene, spots) {
    const N = spots.length;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(N * 3), seed = new Float32Array(N);
    spots.forEach((s, i) => { pos[i * 3] = s.x; pos[i * 3 + 1] = s.y; pos[i * 3 + 2] = s.z; seed[i] = Math.random() * 100; });
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.uniforms = { uTime: { value: 0 }, uAmt: { value: 0 }, uMap: { value: softDot() } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        attribute float aSeed; uniform float uTime, uAmt; varying float vA;
        void main(){
          vec3 p = position;
          float t = uTime * 0.35 + aSeed;
          p += vec3(sin(t * 1.3) * 2.2 + sin(t * 0.37) * 3.0, sin(t * 0.9) * 0.6 + 0.4, cos(t * 1.1) * 2.2 + cos(t * 0.29) * 3.0);
          vA = uAmt * (0.1 + 0.9 * pow(max(sin(uTime * 1.3 + aSeed * 7.0), 0.0), 4.0));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(110.0 / -mv.z, 1.0, 9.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uMap; varying float vA;
        void main(){ vec4 t = texture2D(uMap, gl_PointCoord); gl_FragColor = vec4(vec3(1.0, 0.92, 0.45) * 2.2, t.a * vA); }`,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }
  update(env) {
    this.uniforms.uTime.value = env.elapsed;
    const warm = 1 - env.snowCover;
    this.uniforms.uAmt.value = env.nightFactor * (1 - env.rain) * warm * (0.4 + 0.6 * env.summerW + 0.3 * env.springW);
    this.points.visible = this.uniforms.uAmt.value > 0.01;
  }
}
