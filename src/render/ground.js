// What the weather and the walkers do to the ground, in every season:
//   Tracks    a map of the 36 m round the eye in which every boot and hoof leaves its print; snow, sand, mud and grass read it
//   GLSL_SNOW drifts, grain, glints, and the sun that passes through a thin crest and comes out pink
//   weather() snow and wet on everything that stands under the open sky, and on nothing that has a roof over it
//   Banks     the lumpy ridges a season of sledges throws up along the lanes
//   Kick      grains, mist, dust and grit from feet and hooves, with weight and drag
import * as THREE from 'three';
import { PATH_SAMPLES, lakeDist } from '../world/layout.js';

const SIZE = 36, RES = 3072, MAX = 1500;
// The lattice under all the snow noise, drawn once: each texel holds the four corners of its own cell, so one exact read
// stands for four hashes. Worked out in the shader instead, it took the driver a quarter of a second per material to compile.
const lattice = (() => {
  const N = 256, r = new Uint8Array(N * N), d = new Uint8Array(N * N * 4); let q = 20261231; for (let i = 0; i < r.length; i++) { q = Math.imul(q ^ (q >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0; r[i] = (q ^ (q >>> 13)) >>> 11; }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const X = (x + 1) & 255, Y = ((y + 1) & 255) * N, o = (y * N + x) * 4; d[o] = r[y * N + x]; d[o + 1] = r[y * N + X]; d[o + 2] = r[Y + x]; d[o + 3] = r[Y + X]; }
  const t = new THREE.DataTexture(d, N, N); t.needsUpdate = true; return t;
})();
const uNz = { value: lattice };
export const trackU = { uNz, uTrk: { value: null }, uTrkM: { value: new THREE.Vector4(0, 0, 1 / SIZE, 0) } };
export const GLSL_TRACKS = /* glsl */`
  uniform sampler2D uTrk; uniform vec4 uTrkM;
  // r: pressed in, g: thrown up at the rim, b: scuffed and trodden round about
  vec4 trkAt(vec2 p){ vec2 u = (p - uTrkM.xy) * uTrkM.z + 0.5, e = abs(u - 0.5); return e.x > 0.5 || e.y > 0.5 ? vec4(0.0) : textureLod(uTrk, u, 0.0) * smoothstep(0.5, 0.44, max(e.x, e.y)); }
  float trkH(vec2 p){ vec4 t = trkAt(p); return t.g * 0.42 - t.r - t.b * 0.34; }
  vec2 trkSlope(vec2 p){ const float e = ${(1.25 * SIZE / RES).toFixed(5)}; return vec2(trkH(p + vec2(e, 0.0)) - trkH(p - vec2(e, 0.0)), trkH(p + vec2(0.0, e)) - trkH(p - vec2(0.0, e))) / (2.0 * e); }
`;

export const GLSL_SNOW = /* glsl */`
  float gvH(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  uniform sampler2D uNz;
  float gvN(vec2 p){ vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); vec4 c = texelFetch(uNz, ivec2(i) & 255, 0); vec2 a = mix(c.xz, c.yw, f.x); return mix(a.x, a.y, f.y); }
  float gvN3(vec3 p){ return gvN(p.xz + p.y * 7.13) * 0.5 + gvN(p.xy * 1.7 + 3.1) * 0.25 + gvN(p.zy * 1.7 - 5.7) * 0.25; }
  // the lie of the snow: swells, ridges combed by the wind, small lumps
  float snowH(vec2 p){ vec2 w = mat2(0.87, -0.49, 0.49, 0.87) * p; return gvN(p * 0.16) * 0.55 + gvN(w * vec2(0.42, 1.25)) * 0.17 + gvN(w * vec2(1.5, 3.6) + 5.0) * 0.045; }
  vec3 snowTilt(vec2 p, float dist){
    const float e = 0.09; float h = snowH(p); vec2 g = vec2(snowH(p + vec2(e, 0.0)) - h, snowH(p + vec2(0.0, e)) - h) / e * smoothstep(170.0, 40.0, dist);
    float n1 = smoothstep(26.0, 5.0, dist), n2 = smoothstep(7.0, 2.0, dist);
    if (n1 > 0.0) g += (vec2(gvN(p * 14.0), gvN(p * 14.0 + 41.0)) - 0.5) * 0.34 * n1;
    if (n2 > 0.0) g += (vec2(gvN(p * 62.0), gvN(p * 62.0 + 17.0)) - 0.5) * 0.42 * n2;
    return vec3(-g.x, h, -g.y);
  }
  vec3 snowCol(float h){ return mix(vec3(0.70, 0.75, 0.83), vec3(0.86, 0.87, 0.885), smoothstep(0.15, 0.62, h)); }
`;
// after three's lights: the wrap of light past the shadow's edge, the glow of a thin crest against the sun, and glints.
// k: how much snow, thin: how thin the crest is here, wp: world position
export const GLSL_SNOWLIGHT = /* glsl */`
  { float sk = SNOW_K, sth = SNOW_THIN; if (sk > 0.01) {
    vec3 Ls = directionalLights[0].direction, Vs = normalize(vViewPosition), Sc = directionalLights[0].color * RECIPROCAL_PI; float nl = dot(normal, Ls), wr = max((nl + 0.42) / 1.42, 0.0) - max(nl, 0.0);
    reflectedLight.directDiffuse += diffuseColor.rgb * Sc * vec3(1.0, 0.70, 0.60) * sunLit * sk * (wr * 0.42 + pow(max(dot(-Vs, Ls), 0.0), 3.0) * sth * 0.9);
    float dl = length(vViewPosition); if (dl < 40.0) { float cs = exp2(floor(log2(820.0 / max(dl, 0.6)))); vec2 ce = floor(SNOW_P * cs); vec3 rn = vec3(gvH(ce), gvH(ce + 7.7), gvH(ce + 19.1)) - 0.5; float gl = pow(max(dot(normalize(normal + rn * 1.5), normalize(Ls + Vs)), 0.0), 320.0); reflectedLight.directSpecular += Sc * gl * 9.0 * sunLit * sk * step(0.55, gvH(ce + 3.3)) * smoothstep(40.0, 12.0, dl); }
  } }
`;

// ---------------------------------------------------------------- tracks
export class Tracks {
  constructor(renderer, terrain) {
    this.renderer = renderer; this.terrain = terrain; this.n = 0; this.head = 0; this.dirty = true; this.at = new THREE.Vector2(1e9, 0); this.time = 0; this.redrawT = 0;
    this.rt = new THREE.WebGLRenderTarget(RES, RES, { depthBuffer: false, generateMipmaps: false }); trackU.uTrk.value = this.rt.texture;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); g.setAttribute('aA', this.a); g.setAttribute('aB', this.b); g.instanceCount = 0; this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uC: { value: new THREE.Vector3() }, uNow: { value: 0 }, uLife: { value: 240 } }, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: /* glsl */`attribute vec4 aA, aB; uniform vec3 uC; uniform float uNow, uLife; varying vec2 vQ; varying float vK, vS, vSeed;
        void main(){ float K = aA.w; vec2 h = (K < 0.5 ? vec2(0.13, 0.22) : K < 1.5 ? vec2(0.13, 0.14) : K < 2.5 ? vec2(0.22, aB.z) : vec2(0.13, 0.15)) * (K > 1.5 && K < 2.5 ? 1.0 : aB.z); vQ = position.xy * h / (K > 1.5 && K < 2.5 ? 1.0 : aB.z); vK = K; vSeed = fract(aA.x * 3.17 + aA.y * 5.31);
          vS = aB.y * (1.0 - smoothstep(0.45, 1.0, (uNow - aB.x) / (uLife * (K > 1.5 && K < 2.5 ? 0.8 : 1.0)))); float c = cos(aA.z), s = sin(aA.z); vec2 p = position.xy * h, w = aA.xy + vec2(p.x * c + p.y * s, -p.x * s + p.y * c); gl_Position = vec4((w - uC.xy) * uC.z * 2.0, 0.0, 1.0); if (vS <= 0.0) gl_Position = vec4(2.0); }`,
      fragmentShader: /* glsl */`varying vec2 vQ; varying float vK, vS, vSeed;
        float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)) + vSeed * 40.0) * 43758.5453); } float n2(vec2 p){ vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
        void main(){ float n = n2(vQ * 38.0) - 0.5, press = 0.0, rim = 0.0, scuff = 0.0;
          if (vK < 0.5) {                        // a boot: sole and heel, with cleats across them
            float d1 = length((vQ - vec2(0.004, 0.055)) / vec2(0.050, 0.098)) - 1.0, d2 = length((vQ - vec2(0.0, -0.108)) / vec2(0.040, 0.043)) - 1.0, d = min(d1, d2 * 0.7) + n * 0.09;
            press = max(smoothstep(0.10, -0.10, d1 + n * 0.07), smoothstep(0.14, -0.14, d2 + n * 0.07)); press *= 0.80 + 0.20 * smoothstep(-0.2, 0.3, sin(vQ.y * 262.0 + abs(vQ.x) * 60.0)); press = max(press, 0.55 * smoothstep(0.08, -0.1, length((vQ - vec2(0.0, -0.05)) / vec2(0.034, 0.07)) - 1.0)); rim = smoothstep(0.02, 0.22, d) * smoothstep(0.85 + n * 0.5, 0.25, d) * (0.6 + 0.8 * n2(vQ * 60.0));
          } else if (vK < 1.5) {                 // a horse's hoof: the wall and the frog
            float r = length(vQ / vec2(0.062, 0.070)) + n * 0.10, frog = smoothstep(0.012, 0.0, abs(vQ.x) - 0.012 - 0.12 * max(-vQ.y, 0.0)) * step(vQ.y, 0.015); press = smoothstep(1.08, 0.90, r) * (0.72 + 0.28 * smoothstep(0.62, 0.80, r)) * (1.0 - 0.3 * frog); rim = smoothstep(1.02, 1.22, r) * smoothstep(1.95 + n, 1.25, r) * (0.6 + 0.8 * n2(vQ * 60.0));
          } else if (vK < 2.5) {                 // snow or grass trailed through between two steps
            float x = abs(vQ.x) / 0.17 + (n2(vQ * 11.0) - 0.5) * 0.7; scuff = smoothstep(1.0, 0.25, x) * (0.55 + 0.45 * n2(vQ * 17.0)); rim = 0.35 * smoothstep(0.75, 1.0, x) * smoothstep(1.35, 1.0, x);
          } else {                               // cloven: a cow
            vec2 q = vec2(abs(vQ.x) - 0.031, vQ.y); q.x += q.y * 0.16; float r = length(q / vec2(0.027, 0.062)) + n * 0.12; press = smoothstep(1.12, 0.88, r); rim = smoothstep(1.0, 1.35, r) * smoothstep(2.4, 1.3, r) * 0.8;
          }
          gl_FragColor = vec4(press, rim, scuff, 1.0) * vS; }`,
    });
    const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(m); this.cam = new THREE.Camera();
  }
  // kind 0 boot, 1 hoof, 2 a furrow of length len, 3 cloven; yaw: the way it points
  add(x, z, yaw, kind, strength = 1, size = 1) { const i = this.head; this.a.setXYZW(i, x, z, yaw, kind); this.b.setXYZW(i, this.time, strength, size, 0); this.head = (i + 1) % MAX; this.n = Math.min(MAX, this.n + 1); this.a.needsUpdate = this.b.needsUpdate = true; this.dirty = true; }
  line(x0, z0, x1, z1, strength) { const d = Math.hypot(x1 - x0, z1 - z0); if (d < 0.1 || d > 2.4) return; this.add((x0 + x1) / 2, (z0 + z1) / 2, Math.atan2(x1 - x0, z1 - z0), 2, strength, d * 0.62); }
  // build the footprints' program behind the loading screen, not at the first step
  warm() { const r = this.renderer, p = r.getRenderTarget(), n = this.geo.instanceCount; this.geo.instanceCount = 1; r.setRenderTarget(this.rt); r.render(this.scene, this.cam); r.setRenderTarget(p); this.geo.instanceCount = n; this.dirty = true; this.cleared = false; }
  update(dt, env, cam) {
    this.time += dt; this.redrawT -= dt; const U = this.mat.uniforms, snowing = env.snowCover > 0.3 ? env.rain : 0; U.uLife.value = env.snowCover > 0.5 ? 420 : 150; if (snowing > 0.05) for (let i = 0; i < this.n; i++) this.b.array[i * 4] -= dt * snowing * 5; if (snowing > 0.05) this.b.needsUpdate = true;
    if (Math.abs(cam.x - this.at.x) > 5 || Math.abs(cam.z - this.at.y) > 5) { this.at.set(Math.round(cam.x), Math.round(cam.z)); this.dirty = true; }
    if (!this.dirty && this.redrawT > 0) return; if (!this.n) { trackU.uTrkM.value.w = 0; if (this.cleared) return; }
    this.cleared = !this.n; this.dirty = false; this.redrawT = 2.5; U.uNow.value = this.time; U.uC.value.set(this.at.x, this.at.y, 1 / SIZE); trackU.uTrkM.value.set(this.at.x, this.at.y, 1 / SIZE, 1); this.geo.instanceCount = this.n;
    const r = this.renderer, p = r.getRenderTarget(), c = r.getClearColor(new THREE.Color()), al = r.getClearAlpha(), ac = r.autoClear; r.autoClear = true; r.setClearColor(0, 0); r.setRenderTarget(this.rt); r.render(this.scene, this.cam); r.setRenderTarget(p); r.setClearColor(c, al); r.autoClear = ac;
  }
}

// ---------------------------------------------------------------- weather on things
const COVER = { x: -40, z: -15, w: 720, res: 2048 };
export const weatherU = { uNz, uWxSnow: { value: 0 }, uWxWet: { value: 0 }, uWxCover: { value: null } };
const COVERED = /* glsl */`float wxOpen(vec3 p){ vec2 u = (p.xz - vec2(${COVER.x.toFixed(1)}, ${COVER.z.toFixed(1)})) / ${COVER.w.toFixed(1)} + 0.5; if (u != clamp(u, 0.0, 1.0)) return 1.0; u.y = 1.0 - u.y; float a = textureLod(uWxCover, u, 0.0).r; return a < -90.0 ? 1.0 : smoothstep(-0.75, -0.3, p.y - a); }`;

export function weather(roots) {
  const done = new Set(); let count = 0;
  for (const root of roots) root?.traverse?.((o) => {
    if (!o.isMesh || o.isSkinnedMesh) return;
    for (const m of [].concat(o.material)) {
      if (!m.isMeshStandardMaterial || m.transparent || m.userData.noWeather || done.has(m)) continue; done.add(m); count++;
      const inner = m.onBeforeCompile, key = m.customProgramCacheKey(); if (/uSnow/.test(inner.toString())) continue;      // it has its own snow
      const steep = m.userData.steep ? ` - ${m.userData.steep.toFixed(2)}` : '';      // bark and the like: snow lies only where it is nearly flat
      m.onBeforeCompile = function (sh, r) {
        inner.call(this, sh, r); Object.assign(sh.uniforms, weatherU);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWxP, vWxN;').replace('#include <fog_vertex>', `#include <fog_vertex>
          { vec4 q = vec4(transformed, 1.0); vec3 n = objectNormal;
            #ifdef USE_INSTANCING
              q = instanceMatrix * q; n = mat3(instanceMatrix) * n;
            #endif
            vWxP = (modelMatrix * q).xyz; vWxN = normalize(mat3(modelMatrix) * n); }`);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWxP, vWxN; uniform float uWxSnow, uWxWet; uniform sampler2D uWxCover; ${GLSL_SNOW}${COVERED}`)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
            float wxS = 0.0; if (uWxSnow + uWxWet > 0.004) { float wo = wxOpen(vWxP), wn = gvN3(vWxP * 2.1) * 0.6 + gvN3(vWxP * 7.0) * 0.4, wu = normalize(vWxN).y * (gl_FrontFacing ? 1.0 : -1.0)${steep};
              wxS = wo * smoothstep(1.12 - uWxSnow, 1.32 - uWxSnow, wu * 0.72 + wn * 0.62 - 0.05) * smoothstep(0.12, 0.46, wu + (wn - 0.5) * 0.25); diffuseColor.rgb = mix(diffuseColor.rgb, snowCol(0.3 + wn * 0.5), wxS); roughnessFactor = mix(roughnessFactor, 0.92, wxS);
              float ww = uWxWet * wo * (1.0 - wxS) * smoothstep(-0.4, 0.4, wu); diffuseColor.rgb *= 1.0 - 0.34 * ww; roughnessFactor = mix(roughnessFactor, 0.28, ww * 0.75); }`)
          .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor *= 1.0 - wxS;')
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
            if (wxS > 0.01) { float wd = length(vViewPosition); vec2 wq = vWxP.xz * 1.6; float wh = gvN(wq * 1.9), wg = smoothstep(9.0, 2.0, wd) * 0.4; vec3 wt = vec3((wh - gvN(wq * 1.9 + vec2(0.3, 0.0))) * 1.1 + (gvN(wq * 38.0) - 0.5) * wg, 0.0, (wh - gvN(wq * 1.9 + vec2(0.0, 0.3))) * 1.1 + (gvN(wq * 38.0 + 17.0) - 0.5) * wg); normal = normalize(mix(normal, normalize(vNormal * (gl_FrontFacing ? 1.0 : -1.0)) + (viewMatrix * vec4(wt.x, 0.35, wt.z, 0.0)).xyz * 0.45, wxS)); }`)
          .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n#if NUM_DIR_LIGHTS > 0\n' + GLSL_SNOWLIGHT.replace('SNOW_K', 'wxS').replace('SNOW_THIN', '0.25').replace(/SNOW_P/g, 'vWxP.xz') + '#endif\n');
      };
      m.customProgramCacheKey = () => key + '|weather' + steep; m.needsUpdate = true;
    }
  });
  return count;
}
// how high the topmost roof or beam stands over every spot: looked at once from above
export function bakeCover(renderer, scene, roots) {
  const L = 9, rt = new THREE.WebGLRenderTarget(COVER.res, COVER.res, { type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), h = COVER.w / 2, cam = new THREE.OrthographicCamera(-h, h, h, -h, 1, 400); cam.position.set(COVER.x, 250, COVER.z); cam.rotation.set(-Math.PI / 2, 0, 0); cam.updateMatrixWorld(true); cam.layers.set(L);
  const on = []; for (const root of roots) root?.traverse?.((o) => { if (o.isMesh && !o.isSkinnedMesh && !o.userData.noCover && ![].concat(o.material).every((m) => m.transparent && m.opacity < 0.9)) { o.layers.enable(L); on.push(o); } });
  const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'varying float vY; void main(){ vec4 w = vec4(position, 1.0);\n#ifdef USE_INSTANCING\n w = instanceMatrix * w;\n#endif\n w = modelMatrix * w; vY = w.y; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: 'varying float vY; void main(){ gl_FragColor = vec4(vY, 0.0, 0.0, 1.0); }' });
  const p = renderer.getRenderTarget(), c = renderer.getClearColor(new THREE.Color()), al = renderer.getClearAlpha(), bg = scene.background, ov = scene.overrideMaterial, sa = renderer.shadowMap.autoUpdate, ac = renderer.autoClear; renderer.shadowMap.autoUpdate = false; renderer.autoClear = false;
  scene.overrideMaterial = mat; scene.background = null; renderer.setRenderTarget(rt); const gl = renderer.getContext(); gl.clearBufferfv(gl.COLOR, 0, [-99, 0, 0, 0]); renderer.clearDepth(); renderer.render(scene, cam);
  scene.overrideMaterial = ov; scene.background = bg; renderer.setRenderTarget(p); renderer.setClearColor(c, al); renderer.shadowMap.autoUpdate = sa; renderer.autoClear = ac; for (const o of on) o.layers.disable(L); mat.dispose(); weatherU.uWxCover.value = rt.texture; return rt;
}

// ---------------------------------------------------------------- snow banks along the lanes
export class Banks {
  constructor(scene, terrain) {
    this.group = new THREE.Group(); this.group.name = 'snow-banks'; const hash = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); }, noise = (x) => { const i = Math.floor(x), f = x - i, k = f * f * (3 - 2 * f); return hash(i, 3) * (1 - k) + hash(i + 1, 3) * k; };
    const mat = this.mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 }); mat.userData.noWeather = true; this.uSnow = { value: 0 };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, trackU, { uSnow: this.uSnow });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aUp; uniform float uSnow; varying vec3 vBP; varying float vUp;').replace('#include <begin_vertex>', 'vec3 transformed = position; float bk = smoothstep(0.45, 1.0, uSnow); transformed.y += aUp * bk - (1.0 - bk) * 0.25; vUp = aUp; vBP = transformed;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vBP; varying float vUp; ${GLSL_SNOW}${GLSL_TRACKS} vec3 bT;`)
        .replace('#include <color_fragment>', 'bT = snowTilt(vBP.xz * 1.35, length(vViewPosition)); diffuseColor.rgb = snowCol(bT.y) * mix(vec3(0.80, 0.84, 0.92), vec3(1.0), smoothstep(0.0, 0.16, vUp)); { vec4 bt = trkAt(vBP.xz); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.72, 0.86), bt.r * 0.7); }')
        .replace('#include <normal_fragment_maps>', '{ vec2 ts = trkSlope(vBP.xz) * 0.07; normal = normalize(normal + (viewMatrix * vec4(bT.x * 1.5 - ts.x, 0.0, bT.z * 1.5 - ts.y, 0.0)).xyz); }')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + GLSL_SNOWLIGHT.replace('SNOW_K', '1.0').replace('SNOW_THIN', 'smoothstep(0.10, 0.42, vUp)').replace(/SNOW_P/g, 'vBP.xz'));
    };
    for (const [pi, s] of PATH_SAMPLES.entries()) for (const side of [-1, 1]) {
      let pos = [], up = [], idx = [], row = -1; const X = 9, flush = () => { if (idx.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aUp', new THREE.Float32BufferAttribute(up, 1)); g.setIndex(idx); const q = g.clone(), a = q.attributes.position; for (let i = 0; i < a.count; i++) a.setY(i, a.getY(i) + up[i]); q.computeVertexNormals(); g.setAttribute('normal', q.attributes.normal); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = false; this.group.add(m); } pos = []; up = []; idx = []; row = -1; };
      let L = 0;
      for (let i = 0; i < s.length - 1; i++) {
        const [ax, az] = s[i], [bx, bz] = s[i + 1], d = Math.hypot(bx - ax, bz - az) || 1, tx = (bx - ax) / d, tz = (bz - az) / d, n = Math.max(1, Math.round(d / 0.42));
        for (let k = 0; k < n; k++) {
          const t = k / n, l = (L + d * t), cx = ax + (bx - ax) * t, cz = az + (bz - az) * t, off = 2.15 + 0.35 * noise(l * 0.31 + pi * 9 + side), w = 0.62 + 0.4 * noise(l * 0.23 + 40 + side * 7), ends = Math.min(1, l / 4), mx = cx - tz * side * off, mz = cz + tx * side * off;
          const clear = terrain.pathDistAt(mx, mz) > 1.55 && lakeDist(mx, mz) > 1.06 && terrain.height(mx, mz) > 1.0 && terrain.groundData && Math.abs(terrain.height(mx + 1, mz) - terrain.height(mx - 1, mz)) + Math.abs(terrain.height(mx, mz + 1) - terrain.height(mx, mz - 1)) < 1.5;
          if (!clear) { flush(); continue; }
          const top = (0.16 + 0.30 * noise(l * 0.55 + side * 3 + pi) + 0.14 * noise(l * 1.9 + side)) * ends * (row < 6 && row >= 0 ? (row + 1) / 7 : row < 0 ? 0 : 1), b = pos.length / 3; row++;
          for (let j = 0; j < X; j++) { const u = j / (X - 1) * 2 - 1, r = 1 - u * u, x = mx - tz * side * u * w, z = mz + tx * side * u * w; pos.push(x, terrain.height(x, z) - 0.05, z); up.push(top * Math.pow(Math.max(0, r), 0.8) * (0.72 + 0.56 * hash(Math.round(x * 5), Math.round(z * 5))) + 0.05 * (r > 0 ? 1 : 0)); }
          if (row > 0) for (let j = 0; j < X - 1; j++) { const q = b + j, o = b - X + j; side > 0 ? idx.push(o, o + 1, q, q, o + 1, q + 1) : idx.push(o, q, o + 1, q, q + 1, o + 1); }
          if (row > 90) { flush(); k--; }
        }
        L += d;
      }
      flush();
    }
    scene.add(this.group);
  }
  update(env, cam) { this.uSnow.value = env.snowCover; const on = env.snowCover > 0.46; this.group.visible = on; if (on) for (const m of this.group.children) { const s = m.geometry.boundingSphere; m.visible = s.center.distanceTo(cam) < s.radius + 190; } }
}

// ---------------------------------------------------------------- what the feet throw up
const KN = 1600;
export class Kick {
  constructor(scene, terrain) {
    this.terrain = terrain; this.i = 0; const f = (n) => new Float32Array(KN * n); this.p = f(3); this.v = f(3); this.o = f(4); this.c = f(3); this.k = f(4);      // k: age, life, kind (0 grain, 1 puff), ground
    const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('aO', new THREE.BufferAttribute(this.o, 4)); g.setAttribute('aC', new THREE.BufferAttribute(this.c, 3)); for (const a of Object.values(g.attributes)) a.setUsage(THREE.DynamicDrawUsage);
    this.u = { uPx: { value: 700 }, uAmb: { value: new THREE.Color() }, uSun: { value: new THREE.Color() }, uDir: { value: new THREE.Vector3(0, 1, 0) } };
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: 'attribute vec4 aO; attribute vec3 aC; uniform float uPx; uniform vec3 uDir; varying vec3 vC; varying float vA, vK, vB; void main(){ vC = aC; vA = aO.y; vK = aO.z; vec4 m = modelViewMatrix * vec4(position, 1.0); vB = pow(max(dot(normalize(position - cameraPosition), uDir), 0.0), 6.0); gl_Position = projectionMatrix * m; float s = aO.x * uPx / max(-m.z, 0.05); gl_PointSize = clamp(s, 1.2, 420.0); vA *= min(1.0, s / 1.2) * smoothstep(0.25, 0.9, -m.z); if (vA <= 0.0) gl_Position = vec4(2.0); }',
      fragmentShader: 'uniform vec3 uAmb, uSun; varying vec3 vC; varying float vA, vK, vB; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0, a = vK > 0.5 ? pow(max(1.0 - r, 0.0), 1.6) : smoothstep(1.0, 0.55, r); if (a * vA < 0.003) discard; gl_FragColor = vec4(vC * (uAmb + uSun * (0.55 + 1.6 * vB)), a * vA); }' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.live = 0; scene.add(this.mesh);
  }
  put(x, y, z, vx, vy, vz, size, alpha, kind, life, r, g, b) { const i = this.i; this.i = (i + 1) % KN; const j = i * 3, q = i * 4; this.p[j] = x; this.p[j + 1] = y; this.p[j + 2] = z; this.v[j] = vx; this.v[j + 1] = vy; this.v[j + 2] = vz; this.o[q] = size; this.o[q + 1] = alpha; this.o[q + 2] = kind; this.o[q + 3] = alpha; this.c[j] = r; this.c[j + 1] = g; this.c[j + 2] = b; this.k[q] = 0; this.k[q + 1] = life; this.k[q + 2] = kind; this.k[q + 3] = y; this.live = Math.max(this.live, 2); }
  // what: 'snow', 'dust', 'sand', 'leaf'; dir: the way the foot was going
  burst(what, x, y, z, dx, dz, sp, k = 1) {
    const R = Math.random, [gn, pn, c, pc] = what === 'snow' ? [26, 3, [0.86, 0.88, 0.92], 0.16] : what === 'water' ? [9, 0.6, [0.62, 0.68, 0.7], 0.05] : what === 'sand' ? [12, 1, [0.52, 0.46, 0.36], 0.06] : [5, 2, [0.36, 0.29, 0.2], 0.10], s = Math.min(1.6, sp / 3.2);
    for (let i = 0; i < gn * k * (0.35 + s); i++) { const a = R() * 6.283, v = (0.35 + R() * 1.1) * (0.5 + s * 0.8); this.put(x + Math.cos(a) * 0.07, y + 0.02, z + Math.sin(a) * 0.07, Math.cos(a) * v * 0.55 + dx * v * 0.9, 0.5 + R() * 1.7 * (0.5 + s * 0.7), Math.sin(a) * v * 0.55 + dz * v * 0.9, 0.008 + R() * R() * 0.022, 0.95, 0, 1.6, ...c); }
    for (let i = 0; i < pn * k * (0.3 + s); i++) this.put(x + (R() - 0.5) * 0.2, y + 0.06, z + (R() - 0.5) * 0.2, dx * 0.5 + (R() - 0.5) * 0.5, 0.22 + R() * 0.3, dz * 0.5 + (R() - 0.5) * 0.5, 0.22 + R() * 0.2, pc * Math.min(1, 0.4 + s * 0.6), 1, 1.3 + R() * 1.1, ...c);
  }
  breath(x, y, z, dx, dz) { for (let i = 0; i < 4; i++) this.put(x, y, z, dx * (0.45 + 0.2 * Math.random()), 0.05 + 0.08 * Math.random(), dz * (0.45 + 0.2 * Math.random()), 0.07 + 0.04 * i, 0.075, 1, 1.5 + 0.3 * i, 0.9, 0.93, 0.97); }
  update(dt, env, H) {
    this.u.uPx.value = H; this.u.uAmb.value.copy(env.pal.amb); this.u.uSun.value.copy(env.pal.sun).multiplyScalar(0.45); this.u.uDir.value.copy(env.sunDir); this.mesh.visible = this.live > 0; if (!this.live) return; let any = 0; const wx = 0.35 * env.wind, d = Math.min(dt, 0.05);
    for (let i = 0; i < KN; i++) { const q = i * 4, j = i * 3; if (this.k[q + 1] <= 0) continue; const t = (this.k[q] += d) / this.k[q + 1]; if (t >= 1) { this.k[q + 1] = 0; this.o[q + 1] = 0; continue; } any++; const puff = this.k[q + 2] > 0.5, dr = Math.exp(-d * (puff ? 2.4 : 1.5));
      this.v[j] = (this.v[j] - wx) * dr + wx; this.v[j + 2] = (this.v[j + 2] - wx * 0.5) * dr + wx * 0.5; this.v[j + 1] = this.v[j + 1] * dr - (puff ? 0.04 : 7.5) * d; this.p[j] += this.v[j] * d; this.p[j + 1] += this.v[j + 1] * d; this.p[j + 2] += this.v[j + 2] * d;
      if (!puff && this.p[j + 1] < this.k[q + 3] - 0.02) { this.k[q + 1] = 0; this.o[q + 1] = 0; continue; } if (puff) this.o[q] += d * 0.42; this.o[q + 1] = this.o[q + 3] * (puff ? Math.min(1, t * 8) * (1 - t) ** 1.5 : t > 0.8 ? (1 - t) * 5 : 1); }
    for (const a of Object.values(this.geo.attributes)) a.needsUpdate = true; this.live = any ? 2 : this.live - 1;
  }
}
