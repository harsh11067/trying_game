// A body going into water. What is seen, in the order it happens: a thin sheet of water thrown up in a ring, torn into
// fingers at its lip; the drops those fingers let go; the jet that leaps up when the hole behind him closes; a little mist;
// and a ring of foam that runs outward and breaks up. All of it is worked out on the card from the moment of the blow.
import * as THREE from 'three';

const DROPS = 1700, MISTS = 16, LIFE = 4.2, POOL = 2;
const COMMON = /* glsl */`uniform float uT, uK, uSeed; uniform vec3 uAmb, uSun, uDir, uSky;
  float h1(float n){ return fract(sin(n * 12.9898 + uSeed) * 43758.5453); }
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)) + uSeed) * 43758.5453); }
  float n2(vec2 p){ vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  float ring(float a, float f){ float x = a / 6.2831853 * f, i = floor(x), t = x - i; t = t * t * (3.0 - 2.0 * t); return mix(h1(mod(i, f) + f), h1(mod(i + 1.0, f) + f), t); }
  vec3 wet(vec3 w, float body){ float b = pow(max(dot(normalize(w - cameraPosition), uDir), 0.0), 5.0); float lum = dot(uSun, vec3(0.3, 0.5, 0.2)); return uSky * (0.55 + 0.35 * body) + uAmb * 0.35 + mix(uSun, vec3(lum), 0.45) * (0.24 * body + 1.5 * b); }`;

export class Splash {
  constructor(scene, lake) {
    this.lake = lake; this.i = 0; this.root = new THREE.Group(); scene.add(this.root);
    this.shared = { uAmb: { value: new THREE.Color() }, uSun: { value: new THREE.Color() }, uDir: { value: new THREE.Vector3(0, 1, 0) }, uSky: { value: new THREE.Color() }, uPx: { value: 1 / 1080 } };
    const R = Math.random;
    // drops, each a small quad drawn out along its own flight
    const dg = new THREE.InstancedBufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); dg.setIndex([0, 1, 2, 0, 2, 3]);
    const s = new Float32Array(DROPS * 4), q = new Float32Array(DROPS * 4); for (let i = 0; i < DROPS * 4; i++) { s[i] = R(); q[i] = R(); } dg.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4)); dg.setAttribute('aQ', new THREE.InstancedBufferAttribute(q, 4)); dg.instanceCount = DROPS;
    const mg = dg.clone(); mg.instanceCount = MISTS;
    const cg = new THREE.CylinderGeometry(1, 1, 1, 72, 9, true); cg.translate(0, 0.5, 0);
    const fg = new THREE.PlaneGeometry(2, 2); fg.rotateX(-Math.PI / 2);
    const mat = (o) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, ...o });
    const M = {
      drops: mat({ vertexShader: `${COMMON} attribute vec4 aS, aQ; uniform float uPx; varying vec2 vQ; varying vec3 vC; varying float vA;
        void main(){
          bool jet = aQ.x > 0.66; float fing = floor(aS.x * 15.0), a = jet ? aS.x * 6.2831853 : (fing + 0.5 + (aS.y - 0.5) * (0.5 + 0.8 * aQ.y)) / 15.0 * 6.2831853 + uSeed, kf = 0.62 + 0.75 * h1(fing + 3.0), rk = sqrt(uK);
          float t = uT - (jet ? 0.13 + 0.15 * aQ.y : 0.05 * aQ.y), e = aS.z; vec3 o = vec3(cos(a), 0.0, sin(a));
          vec3 v = jet ? o * (0.15 + 0.75 * aS.y) + vec3(0.0, 1.6 + 3.9 * e * (1.0 - 0.45 * aS.y), 0.0) : o * (0.9 + 1.9 * e) * kf + vec3(0.0, (1.5 + 2.9 * (1.0 - e * 0.55) * aQ.z) * kf, 0.0); v *= rk * (jet ? 1.22 : 1.42);
          float sz = (0.0028 + 0.0165 * pow(aQ.w, 5.0)) * (0.7 + 0.5 * uK), c = 0.35 + 0.006 / sz; vec3 p = o * (jet ? 0.1 : 0.26) * uK + v * (1.0 - exp(-c * t)) / c; p.y -= 4.9 * t * t * (1.0 - 0.1 * c * t); vec3 vel = v * exp(-c * t) - vec3(0.0, 9.8 * t * (1.0 - 0.15 * c * t), 0.0);
          vec4 w = modelMatrix * vec4(p, 1.0), m = viewMatrix * w; vec2 d = (viewMatrix * vec4(vel, 0.0)).xy; float sp = length(d); d = sp > 0.01 ? d / sp : vec2(0.0, 1.0);
          float px = -m.z * uPx, wd = max(sz, px * 0.55), ln = wd + sp * 0.0085 * (1.0 + 0.6 * step(0.5, aQ.w)); m.xy += d * position.y * ln + vec2(-d.y, d.x) * position.x * wd;
          vQ = position.xy; vC = wet(w.xyz, 0.9); vA = min(1.0, sz / (px * 0.55)) * 0.88 * sqrt(wd / ln); gl_Position = projectionMatrix * m; if (t < 0.0 || p.y < -0.03 || -m.z < 0.12) gl_Position = vec4(2.0); }`,
        fragmentShader: `varying vec2 vQ; varying vec3 vC; varying float vA; void main(){ float r = dot(vQ, vQ), a = smoothstep(1.0, 0.35, r) * vA; if (a < 0.004) discard; gl_FragColor = vec4(vC * (1.0 + 1.1 * smoothstep(0.35, 0.0, length(vQ - vec2(-0.25, 0.3)))), a); }` }),
      crown: mat({ vertexShader: `${COMMON} varying vec2 vU; varying vec3 vW; varying float vR;
        void main(){ float a = atan(position.z, position.x), u = position.y, t = max(uT, 0.0), life = 0.6 * sqrt(0.5 + 0.5 * uK), q = clamp(t / life, 0.0, 1.0), f = 0.42 + 0.7 * ring(a + 3.15, 15.0) + 0.5 * ring(a + 3.15, 41.0), rk = sqrt(uK);
          float hgt = (1.0 * sin(3.14159 * pow(q, 0.72))) * f * uK, r0 = (0.28 + 0.95 * (1.0 - exp(-3.2 * t))) * rk, r = r0 + u * u * (0.2 + 0.85 * q) * rk * f;
          vec3 p = vec3(cos(a) * r, hgt * u - 0.02, sin(a) * r); vU = vec2(a, u); vR = q; vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; if (q >= 1.0) gl_Position = vec4(2.0); }`,
        fragmentShader: `${COMMON} varying vec2 vU; varying vec3 vW; varying float vR; void main(){
          float a = vU.x + 3.15, s = ring(a, 15.0), fine = n2(vec2(a * 17.0, vU.y * 2.2 - uT * 3.0)), hole = n2(vec2(a * 7.0 + 9.0, vU.y * 4.5 - uT * 5.0)) * 0.6 + fine * 0.4;
          float al = smoothstep(vR * 0.95 + vU.y * 0.42 - 0.26, vR * 0.95 + vU.y * 0.42 + 0.06, hole + 0.22 * s) * smoothstep(1.0, 0.86, vU.y) * smoothstep(0.0, 0.06, vU.y) * (1.0 - vR * vR); if (al < 0.01) discard;
          vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); float fr = pow(1.0 - abs(dot(n, normalize(cameraPosition - vW))), 2.0); gl_FragColor = vec4(wet(vW, 0.35 + 0.9 * fine * fine + 0.5 * fr), al * (0.16 + 0.5 * fine * fine + 0.3 * fr) * (1.0 - 0.45 * vU.y)); }` }),
      mist: mat({ vertexShader: `${COMMON} attribute vec4 aS, aQ; varying vec2 vQ; varying vec3 vC; varying float vA;
        void main(){ float a = aS.x * 6.2831853, t = uT - 0.05, rk = sqrt(uK), g = 1.0 - exp(-2.6 * t); vec3 p = vec3(cos(a), 0.0, sin(a)) * (0.2 + 0.9 * aS.y * g) * rk; p.y = (0.15 + (0.35 + 0.75 * aS.z) * g - 0.28 * t * t) * uK; vec4 w = modelMatrix * vec4(p, 1.0), m = viewMatrix * w; m.xy += position.xy * (0.2 + 0.55 * g) * rk * (0.6 + 0.6 * aQ.x);
          vQ = position.xy; vC = wet(w.xyz, 0.8); vA = 0.13 * smoothstep(0.0, 0.12, t) * pow(max(1.0 - t / 1.25, 0.0), 1.6); gl_Position = projectionMatrix * m; if (t < 0.0 || t > 1.25) gl_Position = vec4(2.0); }`,
        fragmentShader: `varying vec2 vQ; varying vec3 vC; varying float vA; void main(){ float a = pow(max(1.0 - length(vQ), 0.0), 1.7) * vA; if (a < 0.002) discard; gl_FragColor = vec4(vC, a); }` }),
      foam: mat({ polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, vertexShader: `${COMMON} varying vec2 vP; varying vec3 vW; void main(){ vP = position.xz * 2.7; vec4 w = modelMatrix * vec4(position.x * 2.7 * sqrt(uK), 0.018, position.z * 2.7 * sqrt(uK), 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `${COMMON} varying vec2 vP; varying vec3 vW; void main(){ float r = length(vP), t = uT, front = 0.34 + 1.75 * (1.0 - exp(-1.15 * t)), a = atan(vP.y, vP.x) + 3.15; r += (ring(a, 11.0) - 0.5) * 0.34 * min(1.0, t * 2.0);
          vec2 q = vP * (6.4 - 1.4 * (1.0 - exp(-t))); q += (vec2(n2(q * 1.3 + t * 0.35), n2(q * 1.3 + 31.0 - t * 0.3)) - 0.5) * 1.5; float lace = 1.0 - abs(n2(q) * 2.0 - 1.0), web = 1.0 - abs(n2(q * 2.6 + 7.0) * 2.0 - 1.0), dots = n2(q * 7.0 + 3.0), f = lace * 0.46 + web * 0.32 + dots * 0.22;
          float rim = exp(-pow((r - front) / (0.10 + 0.13 * t), 2.0)), inner = smoothstep(front * 1.05, front * 0.2, r) * exp(-t * 0.33), k = (rim * 0.85 * exp(-t * 0.95) + inner) , cut = mix(0.34, 0.74, clamp(t / ${LIFE.toFixed(1)}, 0.0, 1.0)), end = smoothstep(${LIFE.toFixed(1)}, 1.6, t);
          float al = smoothstep(cut, cut + 0.34, f * (0.62 + 0.6 * min(k, 1.0))) * smoothstep(0.02, 0.3, k) * end * smoothstep(0.0, 0.06, t); if (al < 0.01) discard; gl_FragColor = vec4(uSky * 0.62 + uAmb * 0.45 + mix(uSun, vec3(dot(uSun, vec3(0.33))), 0.4) * 0.4, al * 0.72); }` }),
    };
    this.pool = Array.from({ length: POOL }, () => {
      const own = { uT: { value: 99 }, uK: { value: 1 }, uSeed: { value: 0 } }, g = new THREE.Group(), add = (geo, key, order) => { const m = M[key].clone(); m.name = 'splash-' + key; m.uniforms = { ...this.shared, ...own }; const o = new THREE.Mesh(geo, m); o.frustumCulled = false; o.renderOrder = order; g.add(o); };
      add(fg, 'foam', 4); add(cg, 'crown', 5); add(mg, 'mist', 6); add(dg, 'drops', 7); g.position.y = -500; this.root.add(g); return { g, own, t: 99, k: 1 };
    });
  }
  // k: 1 for a man off a jetty; 0.3 for one who jumps about in the shallows
  at(x, y, z, k = 1) { const S = this.pool[this.i]; this.i = (this.i + 1) % POOL; S.g.position.set(x, y, z); S.k = S.own.uK.value = Math.min(1.5, Math.max(0.2, k)); S.own.uSeed.value = Math.random() * 6.28; S.t = 0; S.own.uT.value = 0; S.rain = 0.42; return S; }
  update(dt, env, H) {
    const U = this.shared; let on = false;
    for (const S of this.pool) {
      if (S.t > LIFE) { S.g.visible = !this.warmed; continue; } on = S.g.visible = true; S.t += dt; S.own.uT.value = S.t;
      // the drops come down again and pock the water round about
      if (S.t > S.rain && S.t < 1.15) { S.rain = S.t + 0.045; const a = Math.random() * 6.283, r = (0.35 + Math.random() * 1.5) * Math.sqrt(S.k); this.lake.addRipple(S.g.position.x + Math.cos(a) * r, S.g.position.z + Math.sin(a) * r, 0.14 + 0.22 * Math.random() * S.k); }
    }
    if (env.elapsed > 4) this.warmed = true;
    if (on) { U.uAmb.value.copy(env.pal.amb); U.uSun.value.copy(env.pal.sun); U.uDir.value.copy(env.sunDir); U.uSky.value.copy(env.pal.hor).lerp(env.pal.zen, 0.35); U.uPx.value = 1 / H; }
  }
}
