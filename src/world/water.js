// All the island's water: the still lake in the valley and the sea round the island.
//
// The surface is moved by three things added together: the wind sea, a spectral ocean solved in WGSL on WebGPU
// (sim/ocean.js); a slow swell that rolls in toward the shore from every side and stands up as it reaches the
// shallows; and whatever has lately touched the water near you (sim/ripples.js). What you see in it is a mirror pass
// for the reflection, and for everything below the surface the frame drawn so far, colour and depth, bent by the
// waves: the real bed, posts, rocks, fish and legs, dimmed by the length of water in front of them, with sunlight
// focused on the bed by the waves above it.
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { LAKE, WATER_LEVEL, lakeDist, PLAY_CENTER } from './layout.js';
import { GLSL_NOISE, mulberry32 } from '../core/noise.js';
import { MAP_ORIGIN, MAP_SIZE } from './terrain.js';
import { Ocean, TILES } from '../sim/ocean.js';
import { Ripples, RIPPLE_SIZE } from '../sim/ripples.js';

// the swell, the same in JS and GLSL: two trains of crests travelling in toward the island, zero over the lake
const SWELL = { a: 0.15, k1: 0.15, w1: 0.86, k2: 0.27, w2: 1.21 };
const PC = `vec2(${PLAY_CENTER.x.toFixed(1)}, ${PLAY_CENTER.z.toFixed(1)})`;
const SURFACE_GLSL = /* glsl */`
  precision highp sampler2DArray;
  uniform sampler2DArray uDisp, uSlope; uniform vec3 uTile; uniform vec4 uLakeC; uniform float uTime, uWind, uSea;
  uniform sampler2D uHeight; uniform vec3 uMap;
  uniform sampler2D uRip; uniform vec4 uRipW;          // ripple window: origin, 1/size, on
  float seaFactor(vec2 p){ return smoothstep(1.3, 1.7, length((p - uLakeC.xy) / uLakeC.zw)); }
  float bedAt(vec2 p){ vec2 h = (p - uMap.xy) / uMap.z; vec2 e = min(h, 1.0 - h); return mix(-30.0, texture2D(uHeight, h).r, smoothstep(0.0, 0.03, min(e.x, e.y))); }
  float swellPhase(vec2 p){ return length(p - ${PC}) * ${SWELL.k1} + uTime * ${SWELL.w1}; }
  // crests stand up as they feel the bottom, then spend themselves on the sand
  float shoal(float d){ return (1.0 + 1.5 * smoothstep(4.5, 1.4, d)) * smoothstep(0.0, 1.1, d); }
  float swellAt(vec2 p){
    vec2 q = p - ${PC}; float r = length(q), th = atan(q.x, -q.y);
    return (sin(r * ${SWELL.k1} + uTime * ${SWELL.w1}) * 0.65 + sin((r + 30.0 * sin(th * 3.0)) * ${SWELL.k2} + uTime * ${SWELL.w2} + th * 2.0) * 0.35) * ${SWELL.a};
  }
  // how much of each ocean tile shows here: all of it in open water, little in the shallows; on the lake only cat's-paws
  vec3 tileGain(float seaF, float d){
    float a = smoothstep(0.2, 6.0, d) * 0.9 + 0.1 * smoothstep(0.0, 1.0, d);
    return mix(vec3(0.0, 0.03 * uWind, 0.34 * uWind) * smoothstep(0.0, 0.5, d), vec3(a, a, mix(0.45, 1.0, a)), seaF) * uSea;
  }
  float ripMask(vec2 u){ vec2 e = min(u, 1.0 - u); return uRipW.w * smoothstep(0.0, 0.05, min(e.x, e.y)); }`;
export function seaFactorJS(x, z) {
  const e = Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz);
  const t = Math.min(1, Math.max(0, (e - 1.3) / 0.4)); return t * t * (3 - 2 * t);
}
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function swellJS(x, z, t, d) {
  const qx = x - PLAY_CENTER.x, qz = z - PLAY_CENTER.z, r = Math.hypot(qx, qz), th = Math.atan2(qx, -qz);
  const sh = (1 + 1.5 * (1 - ss(1.4, 4.5, d))) * ss(0, 1.1, d);
  return (Math.sin(r * SWELL.k1 + t * SWELL.w1) * 0.65 + Math.sin((r + 30 * Math.sin(th * 3)) * SWELL.k2 + t * SWELL.w2 + th * 2) * 0.35) * SWELL.a * sh;
}

// a tileable noise sheet for foam and break-up: r cells (the holes in foam), g and b soft noise, a fine bubbles
function foamSheet(N = 256) {
  const rnd = mulberry32(4242), px = new Uint8Array(N * N * 4);
  const cells = (G) => { const P = Array.from({ length: G * G }, () => [rnd(), rnd()]);
    return (x, y) => { const gx = x * G, gy = y * G, ix = Math.floor(gx), iy = Math.floor(gy); let a = 9, b = 9;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const p = P[((iy + j + G) % G) * G + ((ix + i + G) % G)], d = Math.hypot(ix + i + p[0] - gx, iy + j + p[1] - gy); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
      return [a, b - a]; }; };
  const val = (G) => { const P = Array.from({ length: G * G }, () => rnd()); const s = (t) => t * t * (3 - 2 * t);
    return (x, y) => { const gx = x * G, gy = y * G, ix = Math.floor(gx), iy = Math.floor(gy), fx = s(gx - ix), fy = s(gy - iy), at = (i, j) => P[((iy + j) % G) * G + ((ix + i) % G)];
      return (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy; }; };
  const c1 = cells(9), c2 = cells(23), c3 = cells(48), v = [4, 8, 16, 32].map(val), w = [5, 11, 21, 43].map(val);
  const f = (V, x, y) => V.reduce((a, n, i) => a + n(x, y) * 0.5 ** (i + 1), 0) / 0.9375;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i / N, y = j / N, o = (j * N + i) * 4, wx = (f(v, x, y) - 0.5) * 0.1, X = (x + wx + 1) % 1, Y = (y - wx + 1) % 1;
    const web = 1 - Math.min(1, c1(X, Y)[1] * 2.2), web2 = 1 - Math.min(1, c2(X, Y)[1] * 2.0);
    px[o] = 255 * Math.min(1, web * 0.62 + web2 * 0.5); px[o + 1] = 255 * f(v, x, y); px[o + 2] = 255 * f(w, x, y); px[o + 3] = 255 * (1 - Math.min(1, c3(x, y)[0] * 1.3));
  }
  const t = new THREE.DataTexture(px, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export const WaterShader = {
  name: 'LakeShader',
  uniforms: {
    color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null },
    uTime: { value: 0 },
    uDeep: { value: new THREE.Color('#1b2a33') }, uShallow: { value: new THREE.Color('#38545a') },
    uSunDir: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() },
    uFogCol: { value: new THREE.Color() }, uFogDensity: { value: 0.0005 },
    uRain: { value: 0 }, uWind: { value: 0.4 }, uSea: { value: 1 }, uFreeze: { value: 0 }, uDay: { value: 1 },
    uLakeC: { value: new THREE.Vector4(LAKE.x, LAKE.z, LAKE.rx, LAKE.rz) },
    uHeight: { value: null }, uMap: { value: new THREE.Vector3(0, 0, 1) },
    uSeaDeep: { value: new THREE.Color('#0f2a36') }, uSeaShallow: { value: new THREE.Color('#2f7c80') },
    uDisp: { value: null }, uSlope: { value: null }, uTile: { value: new THREE.Vector3(...TILES) }, uTexels: { value: 128 },
    uRip: { value: null }, uRipW: { value: new THREE.Vector4() },
    tScene: { value: null }, tDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uIVP: { value: new THREE.Matrix4() }, uHasScene: { value: 0 },
    uFoam: { value: null },
  },
  vertexShader: /* glsl */`
    uniform mat4 textureMatrix; uniform float uTexels;
    varying vec4 vUv; varying vec3 vWPos; varying vec2 vP; varying vec3 vGain; varying vec2 vSeaH;
    ${SURFACE_GLSL}
    void main(){
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vec2 p = wp.xz; float r = length(position.xy);
      float d = -bedAt(p), seaF = seaFactor(p);
      vGain = tileGain(seaF, d); vP = p;
      // the mesh gets coarser with distance: take each tile from the mip that matches its spacing
      vec3 lod = log2(max(vec3(1.0), r * 0.022 * uTexels / uTile));
      vec3 o = vec3(0.0);
      for (int c = 0; c < 3; c++) if (vGain[c] > 0.001 && lod[c] < 5.5) o += textureLod(uDisp, vec3(p / uTile[c], float(c)), lod[c]).xyz * vGain[c] * smoothstep(5.5, 4.0, lod[c]);
      float sw = swellAt(p) * shoal(d) * seaF;
      vec2 ru = (p - uRipW.xy) * uRipW.z; float rip = texture2D(uRip, ru).r * ripMask(ru) * smoothstep(0.0, 0.15, d);
      vSeaH = vec2(seaF, o.y + sw);
      vec3 lp = position + vec3(o.x, -o.z, o.y + sw + rip);      // the mesh lies in its local xy plane, +z is up, +y is -world z
      vUv = textureMatrix * vec4(lp, 1.0);
      wp = modelMatrix * vec4(lp, 1.0); vWPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse, tScene, tDepth, uFoam; uniform vec2 uRes; uniform mat4 uIVP; uniform float uHasScene;
    uniform float uRain, uFreeze, uFogDensity, uDay;
    uniform vec3 uDeep, uShallow, uSunDir, uSunCol, uFogCol, uSeaDeep, uSeaShallow;
    varying vec4 vUv; varying vec3 vWPos; varying vec2 vP; varying vec3 vGain; varying vec2 vSeaH;
    ${GLSL_NOISE}
    ${SURFACE_GLSL}
    float ringField(vec2 p, float t){
      vec2 cell = floor(p); vec2 f = fract(p) - 0.5; float r = hash12(cell), life = fract(t * (0.8 + r) + r * 7.0);
      vec2 o = vec2(hash12(cell + 3.1), hash12(cell + 7.7)) - 0.5; float d = length(f - o * 0.6);
      return sin((d - life * 0.5) * 60.0) * smoothstep(0.5 * life + 0.04, 0.5 * life, d) * smoothstep(0.5*life-0.12, 0.5*life, d) * (1.0 - life);
    }
    vec3 worldAt(vec2 uv){ float z = texture2D(tDepth, uv).r; vec4 h = uIVP * vec4(vec3(uv, z) * 2.0 - 1.0, 1.0); return h.xyz / h.w; }
    // light focused on the bed by the small waves overhead: bright where the surface above curves like a lens
    float caustics(vec2 q, float d){
      vec2 a = texture(uSlope, vec3(q / uTile.z, 2.0)).zw, b = texture(uSlope, vec3(q.yx / (uTile.z * 0.63) + 0.37, 2.0)).zw;
      float k = 1.0 + (a.x + a.y) * (1.2 + d * 1.5), l = 1.0 + (b.x + b.y) * (1.2 + d * 1.5);
      return min(2.8, 0.55 / (0.16 + abs(k)) * 0.6 / (0.16 + abs(l)));
    }
    void main(){
      vec2 p = vP; float t = uTime, seaF = vSeaH.x;
      vec3 Vv = cameraPosition - vWPos; float dist = length(Vv); vec3 V = Vv / dist;
      float bedM = bedAt(vWPos.xz), depthM = max(0.0, vWPos.y - bedM);
      // ---- the surface's tilt: ocean tiles, swell, ripples, rain
      vec4 s = texture(uSlope, vec3(p / uTile.x, 0.0)) * vGain.x + texture(uSlope, vec3(p / uTile.y, 1.0)) * vGain.y + texture(uSlope, vec3(p / uTile.z, 2.0)) * vGain.z;
      vec2 sl = s.xy / max(vec2(0.35), 1.0 + s.zw);
      float ph = swellPhase(p); vec2 rq = normalize(p - ${PC} + 1e-4);
      sl += seaF * rq * cos(ph) * 0.035 * shoal(depthM);
      vec2 ru = (p - uRipW.xy) * uRipW.z; float rm = ripMask(ru); vec4 rip = vec4(0.0);
      if (rm > 0.0) {
        vec2 e = vec2(1.0 / ${(384).toFixed(1)}, 0.0); rip = texture2D(uRip, ru) * rm;
        sl += rm * vec2(texture2D(uRip, ru + e.xy).r - texture2D(uRip, ru - e.xy).r, texture2D(uRip, ru + e.yx).r - texture2D(uRip, ru - e.yx).r) * ${(384 / 48 / 2).toFixed(3)};
      }
      if (uRain > 0.01) sl += vec2(ringField(p * 1.4, t * 1.3), ringField(p * 2.1 + 13.0, t * 1.7)) * 0.10 * uRain * smoothstep(70.0, 12.0, dist);
      sl *= 1.0 - uFreeze * (1.0 - seaF);
      vec3 N = normalize(vec3(-sl.x, 1.0, -sl.y));
      // the waves too small or too far to resolve still roughen the mirror
      float var = mix(0.0004 + 0.0025 * uWind * uWind, 0.0022 + 0.017 * uSea * uSea * smoothstep(4.0, 260.0, dist), seaF) + uRain * 0.004;
      float sig = sqrt(var), cosT = clamp(dot(V, N), 0.02, 1.0);
      float fres = 0.02 + 0.98 * pow(1.0 - cosT, 5.0 * exp(-2.69 * sig)) / (1.0 + 22.7 * pow(sig, 1.5));
      fres = mix(mix(0.16, 1.0, fres), fres, seaF);                                   // the lake is a picture of the sky first of all
      // ---- mirror
      vec4 uv = vUv; float far = 1.0 / (1.0 + dist * 0.012);
      uv.xy += vec2(N.x, abs(N.z) * 0.5 + N.z) * mix(0.10, 0.12, seaF) * far * uv.w;
      vec2 ruv = clamp(uv.xy / uv.w, 0.002, 0.998);
      vec3 refl = texture2D(tDiffuse, ruv).rgb;
      // ---- through the surface: the scene behind it, bent
      vec3 body, scat = mix(mix(uShallow, uDeep, smoothstep(0.2, 4.0, depthM)), mix(uSeaShallow, uSeaDeep, smoothstep(0.5, 8.0, depthM)), seaF);
      float vert = depthM, thick = depthM / max(0.15, V.y);
      vec3 sigma = mix(vec3(0.62, 0.34, 0.36), vec3(0.46, 0.115, 0.085), seaF);
      vec2 suv = gl_FragCoord.xy / uRes;
      float contact = 9.0;
      if (uHasScene > 0.5) {
        vec3 b0 = worldAt(suv); contact = distance(b0, vWPos);
        float bend = clamp(contact * 0.7, 0.0, 1.0);
        vec2 uvR = clamp(suv + N.xz * vec2(1.0, -1.0) * bend * 0.32 / (1.0 + dist * 0.35), 0.001, 0.999);
        vec3 b1 = worldAt(uvR);
        if (dot(b1 - vWPos, V) > 0.0) { uvR = suv; b1 = b0; }                       // that is something in front of the water
        vert = max(0.0, vWPos.y - b1.y); thick = distance(b1, vWPos);
        vec3 sc = texture2D(tScene, uvR).rgb;
        float sunUp = smoothstep(0.02, 0.3, uSunDir.y) * (1.0 - uRain);
        if (vert < 9.0) { vec2 q = b1.xz + uSunDir.xz / max(0.25, uSunDir.y) * vert; sc *= 1.0 + (caustics(q, min(vert, 3.0)) - 0.85) * 0.75 * sunUp * smoothstep(0.03, 0.5, vert) * exp(-vert * 0.28) * smoothstep(60.0, 15.0, dist); }
        vec3 T = exp(-sigma * (thick * 0.75 + vert * 0.55));
        body = sc * T + scat * (1.0 - exp(-(thick * 0.8 + vert * 0.3) * mix(0.42, 0.24, seaF)));
      } else body = scat;
      // light through a wave's thin top, against the sun
      vec3 L = normalize(uSunDir);
      float sss = seaF * pow(max(0.0, dot(-V, normalize(vec3(L.x, 0.12, L.z)))), 3.0) * smoothstep(0.0, 0.6, vSeaH.y + 0.12) * smoothstep(-0.02, 0.1, L.y);
      body += uSeaShallow * uSunCol * sss * 0.35 * (1.0 - fres);
      vec3 col = mix(body, refl, fres);
      // ---- sun on the water: one lobe, wide with the roughness the pixel cannot show
      vec3 Hv = normalize(V + L); float nh = max(dot(N, Hv), 0.0), a2 = clamp(var * 2.0 + 0.00035, 0.0004, 0.06);
      float D = a2 / (3.14159 * pow(nh * nh * (a2 - 1.0) + 1.0, 2.0)), fh = 0.02 + 0.98 * pow(1.0 - max(dot(Hv, V), 0.0), 5.0);
      float glint = 0.6 + 0.8 * texture2D(uFoam, p * 0.043 + t * 0.013).b;
      col += uSunCol * min(D * fh * 0.55 * glint, 14.0) * smoothstep(-0.02, 0.06, uSunDir.y) * (1.0 - uRain * 0.85);
      // ---- foam
      float seaLit = 0.16 + 0.84 * uDay;
      vec4 n1 = texture2D(uFoam, p * 0.19 + vec2(t * 0.011, -t * 0.008)), n2 = texture2D(uFoam, p * 0.061 - vec2(t * 0.006, t * 0.004)), n3 = texture2D(uFoam, p * 0.71);
      float web = n1.r * 0.7 + n3.r * 0.3, soft = n2.g;
      // white caps where the solver says the surface folded; streaks left behind them
      float cap = texture(uDisp, vec3(p / uTile.x, 0.0)).a * vGain.x + texture(uDisp, vec3(p / uTile.y, 1.0)).a * vGain.y * 0.8;
      cap = smoothstep(0.04, 0.75, cap * (0.45 + 1.1 * soft)) * 0.85;
      // breakers on the bars, swash on the sand, wash round anything standing in the water
      float crest = smoothstep(0.45, 0.98, sin(ph + (soft - 0.5) * 1.6)) * smoothstep(2.4, 1.0, depthM) * smoothstep(0.0, 0.25, depthM) * (0.35 + 0.95 * soft);
      float swash = smoothstep(0.42, 0.0, depthM) * (0.55 + 0.45 * sin(ph - 1.2 + soft)), trail = smoothstep(0.1, 0.9, sin(ph - 0.9)) * smoothstep(1.6, 0.35, depthM) * 0.55;
      float wash = uHasScene * smoothstep(0.55, 0.05, contact) * (0.6 + 0.4 * sin(ph * 2.0 + soft * 5.0)) * smoothstep(0.35, 1.2, depthM);
      float foam = max(max(cap, crest), max(max(swash, trail), wash)) * seaF * (1.0 - uFreeze);
      foam = max(foam, clamp(rip.b * 0.8, 0.0, 1.0));
      foam = smoothstep(0.0, 0.06, foam) * smoothstep(1.02 - foam, 1.34 - foam * 0.62, web + 0.12);
      // the lake's lapping edge is only a thin bright line
      float lap = (1.0 - seaF) * smoothstep(0.10, 0.0, contact * 0.4 + depthM * 0.5) * (0.35 + 0.35 * sin(t * 1.3 + p.x * 0.35 + p.y * 0.25)) * (1.0 - uFreeze);
      vec3 foamC = vec3(0.80, 0.84, 0.86) * seaLit * mix(vec3(1.0), uSunCol, 0.25) * (0.82 + 0.25 * n3.a);
      col = mix(col, foamC, clamp(foam * 0.92 + lap * 0.25, 0.0, 1.0));
      // ---- winter ice on the lake
      if (uFreeze > 0.001 && seaF < 0.5) {
        vec4 i2 = texture2D(uFoam, p * 0.047);        // still: the water's own patterns drift
        vec3 ice = mix(vec3(0.60, 0.70, 0.78), vec3(0.84, 0.89, 0.94), i2.g) * seaLit; float crack = smoothstep(0.80, 0.98, i2.r) * 0.35;
        ice = mix(ice, refl, 0.25 + 0.3 * fres) + crack * 0.25 * seaLit;
        // the banks freeze first; blown snow lies on it in drifts
        ice = mix(ice, vec3(0.80, 0.84, 0.90) * seaLit, smoothstep(0.42, 0.72, i2.b * 0.6 + n3.g * 0.4) * 0.75); col = mix(col, ice, smoothstep(0.0, 1.0, uFreeze * 2.0 - 1.0 + smoothstep(1.6, 0.1, depthM)));
      }
      col = mix(col, uFogCol, 1.0 - exp(-uFogDensity * uFogDensity * dist * dist));
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

// One sheet of water centred on the camera: rings a couple of centimetres apart at your feet, widening steadily to the
// horizon, so the waves have real shape close by without a dense mesh everywhere. It lies in its own xy plane like a
// Reflector's.
function seaGeometry() {
  const rings = [0]; for (let r = 0.6; r < 9000; r *= 1.0235) rings.push(r); rings.push(9000);
  const SEG = 300, pos = new Float32Array(rings.length * SEG * 3), idx = [];
  let o = 0; for (const r of rings) for (let k = 0; k < SEG; k++) { const a = (k / SEG) * Math.PI * 2; pos[o++] = Math.cos(a) * r; pos[o++] = Math.sin(a) * r; o++; }
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < SEG; k++) {
    const a = i * SEG + k, b = i * SEG + (k + 1) % SEG, c = a + SEG, d = b + SEG;
    if (i) idx.push(a, d, b); idx.push(a, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 9000);
  return g;
}

// The frame drawn so far, colour and depth, copied out of the multisampled buffer in the middle of the main pass:
// after the solid things, before the water.
class SceneGrab {
  constructor() { this.rt = null; }
  take(renderer) {
    const cur = renderer.getRenderTarget(); if (!cur) return null;
    const gl = renderer.getContext(), P = renderer.properties, src = P.get(cur);
    if (!this.rt || this.rt.width !== cur.width || this.rt.height !== cur.height) {
      this.rt?.depthTexture.dispose(); this.rt?.dispose();
      this.rt = new THREE.WebGLRenderTarget(cur.width, cur.height, { type: cur.texture.type, format: cur.texture.format, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
      this.rt.depthTexture = new THREE.DepthTexture(cur.width, cur.height, cur.depthTexture?.type); this.rt.depthTexture.format = cur.depthTexture?.format ?? THREE.DepthFormat;
      renderer.initRenderTarget(this.rt);
    }
    const from = src.__webglMultisampledFramebuffer || src.__webglFramebuffer, to = P.get(this.rt).__webglFramebuffer;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
    gl.blitFramebuffer(0, 0, cur.width, cur.height, 0, 0, cur.width, cur.height, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, from);
    return this.rt;
  }
}

export class Lake {
  constructor(scene, renderer, terrain) {
    const q = new URLSearchParams(location.search);
    this.renderer = renderer; this.terrain = terrain;
    this.ocean = new Ocean({ backend: q.get('ocean') || 'auto' });     // ?ocean=js: without WebGPU
    const shader = { ...WaterShader, uniforms: THREE.UniformsUtils.clone(WaterShader.uniforms) };
    const pr = Math.min(renderer.getPixelRatio(), 1);
    this.mirror = new Reflector(seaGeometry(), {
      textureWidth: Math.floor(window.innerWidth * pr * 0.5), textureHeight: Math.floor(window.innerHeight * pr * 0.5),
      clipBias: 0.02, shader, multisample: 0,
    });
    this.mirror.rotation.x = -Math.PI / 2;
    this.mirror.position.set(PLAY_CENTER.x, WATER_LEVEL, PLAY_CENTER.z);
    this.mirror.name = 'lake'; this.mirror.frustumCulled = false;
    // drawn first of the see-through things, so the solid scene is all there to look at through it
    Object.assign(this.mirror.material, { transparent: true, blending: THREE.NoBlending, depthWrite: true }); this.mirror.renderOrder = -50;
    this.time = 0;
    this.u = this.mirror.material.uniforms;
    this.u.uFoam.value = foamSheet();
    if (terrain) { this.u.uHeight.value = terrain.heightTex; this.u.uMap.value.set(MAP_ORIGIN.x, MAP_ORIGIN.z, MAP_SIZE); }
    this.rip = new Ripples(renderer, terrain?.heightTex, this.u.uMap.value);
    this.hiddenDuringReflection = [];
    // The reflection is drawn by main.js just before the frame (renderReflection), not from inside the main render
    // as Reflector does by default: a nested render gets its own lighting state, and its version number never
    // matched the main one, so every lit material went through the whole shader look-up again on every pass.
    const orig = this.mirror.onBeforeRender.bind(this.mirror), grab = new SceneGrab();
    this.mirror.onBeforeRender = (r, s, c) => {
      const g = grab.take(r), u = this.u; u.uHasScene.value = g ? 1 : 0; if (!g) return;
      u.tScene.value = g.texture; u.tDepth.value = g.depthTexture; u.uRes.value.set(g.width, g.height);
      u.uIVP.value.multiplyMatrices(c.matrixWorld, c.projectionMatrixInverse); this.mirror.material.uniformsNeedUpdate = true;
    };
    this.renderReflection = (r, s, c) => {
      if (!this.mirror.visible) return;
      this.mirror.position.x = c.position.x; this.mirror.position.z = c.position.z; this.mirror.updateMatrixWorld(true);
      const hid = [];
      // entries are objects, or functions giving a list (things that come and go: the animals, the tower's inner parts)
      for (const e of this.hiddenDuringReflection) for (const o of (typeof e === 'function' ? e() : [e])) if (o && o.visible) { o.visible = false; hid.push(o); }
      this.onReflect?.(true);
      orig(r, s, c);
      this.onReflect?.(false);
      for (const o of hid) o.visible = true;
    };
    scene.add(this.mirror);
  }

  // something disturbs the water: strength about 0.3 (a dip of a beak) to 1.6 (a dive)
  addRipple(x, z, strength = 1) { this.rip.drop(x, z, 0.035 * strength, 0.16 + 0.16 * strength, strength > 0.9 ? 0.25 * strength : 0); }
  addHull(x, z, dx, dz, speed, width, length) { this.rip.hull(x, z, dx, dz, speed, width, length); }

  resize(w, h, pr) {
    this.mirror.getRenderTarget().setSize(Math.floor(w * Math.min(pr, 1) * 0.5), Math.floor(h * Math.min(pr, 1) * 0.5));
  }

  // the water surface here and now: the very waves that are drawn
  surfaceY(x, z) {
    const f = seaFactorJS(x, z); if (f <= 0) return WATER_LEVEL;
    const d = this.depthAt(x, z), g = (ss(0.2, 6, d) * 0.9 + 0.1 * ss(0, 1, d)) * this.u.uSea.value;
    return WATER_LEVEL + (swellJS(x, z, this.time, d) + this.ocean.height(x, z) * g) * f;
  }
  depthAt(x, z) { return Math.abs(x - PLAY_CENTER.x) < 435 && Math.abs(z - PLAY_CENTER.z) < 435 && this.terrain ? WATER_LEVEL - this.terrain.height(x, z) : 30; }
  isSea(x, z) { return seaFactorJS(x, z) > 0.5; }
  status() { return { backend: this.ocean.backend, gpu: this.ocean.gpu?.name, N: this.ocean.N, solved: this.ocean.solved, ripples: this.rip.active }; }

  // the ice sheet (winter) covers the lake from bank to bank and bears a man
  iceAt(x, z) { return this.u.uFreeze.value > 0.6 && lakeDist(x, z) < 1.5 && !this.isSea(x, z); }

  update(env, dt, fog, focus) {
    const u = this.u;
    u.uTime.value = env.elapsed; this.time = env.elapsed;
    u.uSunDir.value.copy(env.sunDir);
    u.uSunCol.value.copy(env.pal.sun);
    u.uFogCol.value.copy(fog.color);
    u.uFogDensity.value = fog.density;
    u.uRain.value = env.rain;
    u.uWind.value = 0.25 + env.wind * 0.6;
    u.uSea.value = 0.8 + 0.35 * env.wind + 0.45 * env.rain;
    this.ocean.update(env.elapsed, dt, 1);
    u.uDisp.value = this.ocean.dispTex; u.uSlope.value = this.ocean.slopeTex; u.uTexels.value = this.ocean.N;
    const f = u.uFreeze.value;
    if (focus) this.rip.update(dt, focus.x, focus.z, f > 0.3 && !this.isSea(focus.x, focus.z) ? f : 0);
    if (env.rain > 0.2 && focus && !env.snowCover) for (let i = 0; i < 2; i++) this.rip.drop(focus.x + (Math.random() - 0.5) * 30, focus.z + (Math.random() - 0.5) * 30, 0.006 + Math.random() * 0.006, 0.17);
    u.uRip.value = this.rip.texture; u.uRipW.value.set(this.rip.ox, this.rip.oz, 1 / RIPPLE_SIZE, this.rip.active ? 1 : 0);
    u.uFreeze.value += ((env.snowCover > 0.6 ? 1 : 0) - u.uFreeze.value) * Math.min(1, dt * 0.15);
    // tint the body of water toward the sky colours
    u.uDay.value = Math.max(0, Math.min(1, env.sunDir.y * 5 + 0.2));
    const lit = 0.18 + 0.82 * u.uDay.value;
    u.uDeep.value.set('#0f2226').lerp(env.pal.zen, 0.12).multiplyScalar(lit);
    u.uShallow.value.set('#2c4a42').lerp(env.pal.hor, 0.1).multiplyScalar(lit);
    u.uSeaDeep.value.set('#062a3d').lerp(env.pal.zen, 0.12).multiplyScalar(lit);
    u.uSeaShallow.value.set('#2b7f7c').lerp(env.pal.hor, 0.12).multiplyScalar(lit);
  }
}
