// All the island's water: the still lake in the valley and the sea round the island.
//
// The surface is moved by three things added together: the wind sea, a spectral ocean solved in WGSL on WebGPU
// (sim/ocean.js); a slow swell that rolls in toward the shore from every side and stands up as it reaches the
// shallows; and whatever has lately touched the water near you (sim/ripples.js). What you see in it is a mirror pass
// for the reflection, and for everything below the surface the frame drawn so far, colour and depth, bent by the
// waves: the real bed, posts, rocks, fish and legs, dimmed by the length of water in front of them, with sunlight
// focused on the bed by the waves above it.
import { trackU, GLSL_TRACKS, GLSL_SNOW } from '../render/ground.js';
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { LAKE, WATER_LEVEL, lakeDist, coastDist, PLAY_CENTER } from './layout.js';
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
    uRain: { value: 0 }, uWind: { value: 0.4 }, uSea: { value: 1 }, uFreeze: { value: 0 }, uIce: { value: null }, uThaw: { value: 0 }, uIceAmb: { value: new THREE.Color(0.3, 0.4, 0.55) }, ...trackU, uDay: { value: 1 },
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
    uniform float uRain, uFreeze, uFogDensity, uDay, uThaw; uniform sampler2D uIce; uniform vec3 uIceAmb; ${GLSL_SNOW}${GLSL_TRACKS}
    vec2 iceP(vec2 i){ return vec2(gvH(i), gvH(i + 57.3)) * 0.8 + 0.1; }
    float iceCrack(vec2 p){ p += (vec2(gvN(p * 1.7), gvN(p * 1.7 + 23.0)) - 0.5) * 0.42; vec2 i = floor(p), f = p - i, m = vec2(0.0), mr = vec2(0.0); float a = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), r = g + iceP(i + g) - f; float d = dot(r, r); if (d < a) { a = d; m = g; mr = r; } } float b = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = m + vec2(x, y), r = g + iceP(i + g) - f; if (dot(mr - r, mr - r) > 1e-5) b = min(b, dot(0.5 * (mr + r), normalize(r - mr))); } return b; }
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
      // how far the ice front has passed this spot (work/mesh/lake.world: shallows and sheltered water shut first, the banks thaw first)
      float iceLead = -1.0, iceF = 0.0;
      if (uFreeze > 0.001 && seaF < 0.5) {
        vec2 im = texture2D(uIce, (p - vec2(${(LAKE.x - 192).toFixed(1)}, ${(LAKE.z - 96).toFixed(1)})) / vec2(384.0, 192.0)).rg; float turn = mix(im.r, 1.0 - im.g, uThaw) + (gvN(p * 0.32) - 0.5) * 0.10 + (gvN(p * 1.6) - 0.5) * 0.04 + (gvN(p * 6.0) - 0.5) * 0.012;
        iceLead = uFreeze * 1.2 - 0.1 - turn; iceF = smoothstep(0.0, 0.018, iceLead);
      }
      sl *= 1.0 - iceF;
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
      float foam = max(max(cap, crest), max(max(swash, trail), wash)) * seaF;
      foam = max(foam, clamp(rip.b * 0.8, 0.0, 1.0));
      foam = smoothstep(0.0, 0.06, foam) * smoothstep(1.02 - foam, 1.34 - foam * 0.62, web + 0.12);
      // the lake's lapping edge is only a thin bright line
      float lap = (1.0 - seaF) * smoothstep(0.10, 0.0, contact * 0.4 + depthM * 0.5) * (0.35 + 0.35 * sin(t * 1.3 + p.x * 0.35 + p.y * 0.25)) * (1.0 - iceF);
      vec3 foamC = vec3(0.80, 0.84, 0.86) * seaLit * mix(vec3(1.0), uSunCol, 0.25) * (0.82 + 0.25 * n3.a);
      col = mix(col, foamC, clamp(foam * 0.92 + lap * 0.25, 0.0, 1.0));
      // ---- winter ice on the lake
      if (iceF > 0.001) {
        // clear ice over dark water: a smooth floor that mirrors more the lower you look, cracks that go down into it, thin blown snow
        vec2 pv = V.xz / max(V.y, 0.14); float big = gvN(p * 0.07), d0 = iceCrack(p * 0.13 + big * 0.6), d1 = iceCrack((p - pv * 0.09) * 0.13 + big * 0.6), d2 = iceCrack(p * 0.47 + 9.0), d3 = iceCrack((p - pv * 0.22) * 0.31 + 4.0), wpx = clamp(dist * 0.00042, 0.002, 0.05), keep = smoothstep(0.34, 0.72, gvN(p * 0.105 + 17.0)), thin = 0.35 + 0.65 * gvN(p * 0.55 + 5.0);
        float cr = smoothstep((0.020 + wpx) * thin, 0.0, d0) * (0.16 + 0.84 * keep) + smoothstep((0.045 + wpx) * thin, 0.0, d1) * 0.30 * (0.2 + 0.8 * keep) + smoothstep(0.016 + wpx, 0.0, d2) * 0.4 * smoothstep(0.45, 0.6, gvN(p * 0.19 + 3.0)) + smoothstep(0.06 + wpx, 0.0, d3) * 0.16; cr *= smoothstep(260.0, 30.0, dist) * 0.8 + 0.2;
        float cloudy = smoothstep(0.40, 0.75, gvN((p - pv * 0.12) * 0.23) * 0.6 + gvN((p - pv * 0.12) * 0.9) * 0.4), bub = smoothstep(0.80, 0.9, gvN((p - pv * 0.16) * 5.3)) * smoothstep(0.5, 0.7, gvN(p * 0.3 + 11.0)) * smoothstep(40.0, 8.0, dist);
        vec3 lightI = uSunCol * max(L.y, 0.0) * (1.0 - uRain * 0.7) + uIceAmb, ice = mix(vec3(0.030, 0.062, 0.080), vec3(0.17, 0.25, 0.29), cloudy * 0.75 + 0.2 * smoothstep(1.4, 0.2, depthM)) * lightI + (cr * vec3(0.60, 0.68, 0.74) + bub * 0.22) * lightI;
        vec2 nI = (vec2(gvN(p * 1.9), gvN(p * 1.9 + 31.0)) - 0.5) * 0.030 + (vec2(gvN(p * 0.31), gvN(p * 0.31 + 13.0)) - 0.5) * 0.022; nI *= mix(0.55, 0.05, smoothstep(4.0, 45.0, dist)); vec4 uI = vUv; uI.xy += nI * uI.w * (0.35 + 0.65 * far); vec2 rI = uI.xy / uI.w; float rb = 0.0035 * min(1.0, dist * 0.03); vec3 mir = vec3(0.0);
        for (int k = 0; k < 5; k++) mir += texture2D(tDiffuse, clamp(rI + vec2(sin(float(k) * 2.4), cos(float(k) * 2.4) * 2.6) * rb * (0.4 + 0.25 * float(k)), 0.002, 0.998)).rgb * 0.2;       // roughness about 0.2: a little spread, more along the line of sight
        float cI = clamp(V.y, 0.0, 1.0), fI = 0.045 + 0.955 * pow(1.0 - cI, 4.0); fI = max(fI, 0.13) * (1.0 - 0.45 * min(cr, 1.0)); ice = ice * (1.0 - fI) + mir * fI;
        vec3 hI = normalize(L + V); float ni = max(dot(normalize(vec3(-nI.x * 1.6, 1.0, -nI.y * 1.6)), hI), 0.0); ice += uSunCol * min(0.0016 / (3.14159 * pow(ni * ni * (0.0016 - 1.0) + 1.0, 2.0)) * 0.05, 5.0) * smoothstep(-0.02, 0.06, L.y) * (1.0 - uRain * 0.85);
        vec2 bw = mat2(0.87, -0.49, 0.49, 0.87) * p; float drift = gvN(p * 0.055) * 0.5 + gvN(bw * vec2(0.10, 0.42)) * 0.35 + gvN(bw * vec2(0.6, 2.2)) * 0.15, sn = smoothstep(0.50, 0.80, 0.14 * (gvN(p * 3.7) + gvN(p * 11.0) - 1.0) * smoothstep(160.0, 20.0, dist) + drift + 0.34 * smoothstep(1.3, 0.15, depthM)); sn *= 0.86 + 0.14 * gvN(p * 9.0);
        vec3 sT = snowTilt(p, dist); float sd = max(dot(normalize(vec3(sT.x, 1.0, sT.z)), L), 0.0); vec4 tkI = trkAt(p); vec3 snI = snowCol(sT.y) * (uSunCol * (sd + 0.10) * (1.0 - uRain * 0.7) + uIceAmb) * mix(vec3(1.0), vec3(0.62, 0.72, 0.88), clamp(tkI.r + tkI.b * 0.4, 0.0, 1.0) * 0.8);
        ice = mix(ice, snI, sn * 0.94); // the young edge: thin, wet and grey, with a white lip of rime where it is growing
        float age = smoothstep(0.02, 0.22, iceLead), lip = smoothstep(0.034, 0.006, iceLead) * (1.0 - uThaw * 0.7);
        ice = mix(mix(col * 0.8, vec3(0.20, 0.25, 0.28) * lightI, 0.35 + 0.3 * cloudy) + mir * fI * 0.5, ice, age) + lip * vec3(0.34, 0.38, 0.41) * lightI; col = mix(col, ice, iceF);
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
    // when each spot of the lake freezes and thaws, worked out beforehand in Mesh (work/ice_map.mjs)
    const blank = new THREE.DataTexture(new Uint8Array([128, 128, 0, 255]), 1, 1); blank.needsUpdate = true; this.u.uIce.value = blank;
    this.iceReady = new THREE.ImageLoader().loadAsync(import.meta.env.BASE_URL + 'textures/land/ice.png').then((im) => {
      const cv = document.createElement('canvas'); cv.width = 192; cv.height = 96; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); this.iceMap = g.getImageData(0, 0, 192, 96).data;
      const t = new THREE.DataTexture(new Uint8Array(this.iceMap), 192, 96, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; this.u.uIce.value = t;
    }).catch((e) => console.warn('the ice map did not load', e));
    if (terrain) { this.u.uHeight.value = terrain.heightTex; this.u.uMap.value.set(MAP_ORIGIN.x, MAP_ORIGIN.z, MAP_SIZE); }
    this.rip = new Ripples(renderer, terrain?.heightTex, this.u.uMap.value);
    this.hiddenDuringReflection = [];
    // The reflection is drawn by main.js just before the frame (renderReflection), not from inside the main render
    // as Reflector does by default: a nested render gets its own lighting state, and its version number never
    // matched the main one, so every lit material went through the whole shader look-up again on every pass.
    const orig = this.mirror.onBeforeRender.bind(this.mirror), grab = new SceneGrab();
    // Is any water to be seen at all? The card itself is asked (an occlusion query round the lake's own drawing; the answer comes a
    // frame or two later). In the wood, indoors, behind the mill, the whole mirrored valley need not be drawn; far from the shore every
    // second picture will do, since what lies in the mirror is looked up from where it was drawn.
    const gl = renderer.getContext(), eye = this.eye = { seen: true, asked: null, open: false, n: 0, hold: 8, p: new THREE.Vector3(), q: new THREE.Quaternion() };
    const ask = () => { if (eye.asked || eye.open || gl.getQuery(gl.ANY_SAMPLES_PASSED, gl.CURRENT_QUERY)) return; eye.asked = gl.createQuery(); gl.beginQuery(gl.ANY_SAMPLES_PASSED, eye.asked); eye.open = true; };
    this.mirror.onAfterRender = () => { if (eye.open) { gl.endQuery(gl.ANY_SAMPLES_PASSED); eye.open = false; } };
    this.mirror.onBeforeRender = (r, s, c) => {
      if (!eye.seen) { this.u.uHasScene.value = 0; this.mirror.material.uniformsNeedUpdate = true; ask(); return; }
      const g = grab.take(r), u = this.u; u.uHasScene.value = g ? 1 : 0; if (!g) return; ask();
      u.tScene.value = g.texture; u.tDepth.value = g.depthTexture; u.uRes.value.set(g.width, g.height);
      u.uIVP.value.multiplyMatrices(c.matrixWorld, c.projectionMatrixInverse); this.mirror.material.uniformsNeedUpdate = true;
    };
    this.renderReflection = (r, s, c) => {
      if (!this.mirror.visible) return;
      if (eye.asked && !eye.open && gl.getQueryParameter(eye.asked, gl.QUERY_RESULT_AVAILABLE)) { const y = !!gl.getQueryParameter(eye.asked, gl.QUERY_RESULT); gl.deleteQuery(eye.asked); eye.asked = null; eye.seen = y || eye.hold > 0; }
      // a cut to somewhere else: look first, ask later
      const cut = eye.p.distanceToSquared(c.position) > 16 || Math.abs(eye.q.dot(c.quaternion)) < 0.985; eye.p.copy(c.position); eye.q.copy(c.quaternion); if (cut) { eye.hold = 8; eye.seen = true; } else if (eye.hold > 0) eye.hold--;
      this.mirror.position.x = c.position.x; this.mirror.position.z = c.position.z;
      const off = Math.min((lakeDist(c.position.x, c.position.z) - 1) * 60, coastDist(c.position.x, c.position.z)) + Math.max(0, c.position.y - WATER_LEVEL - 6); eye.n++;
      if (!cut && (eye.seen ? off > 40 && eye.n % 2 : eye.n % 10)) { this.mirror.updateMatrixWorld(true); return; }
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
  iceAt(x, z) { const f = this.u.uFreeze.value; return f > 0.02 && lakeDist(x, z) < 1.5 && !this.isSea(x, z) && f * 1.2 - 0.1 - this.iceTurn(x, z) > (f > 0.995 ? 0 : 0.09); }
  // when (0 → 1 through the freeze, or back through the thaw) the ice front reaches a spot
  iceTurn(x, z) {
    const m = this.iceMap; if (!m) return 0.5; const u = Math.max(0, Math.min(190.99, ((x - LAKE.x) / 384 + 0.5) * 192 - 0.5)), v = Math.max(0, Math.min(94.99, ((z - LAKE.z) / 192 + 0.5) * 96 - 0.5)), i = u | 0, j = v | 0, a = u - i, b = v - j, c = this.u.uThaw.value > 0.5 ? 1 : 0;
    const at = (q, w) => m[(w * 192 + q) * 4 + c], r = ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b) / 255; return c ? 1 - r : r;
  }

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
    u.uIceAmb.value.copy(env.pal.amb);
    // half a minute from the first skin of ice to a shut lake, half that for the thaw; a world that opens in winter is already frozen
    const hard = env.snowCover > 0.6 ? 1 : 0; if (this.iceStarted === undefined) { this.iceStarted = true; u.uFreeze.value = hard; } else u.uFreeze.value += Math.max(-dt / 16, Math.min(dt / 32, hard - u.uFreeze.value));
    if (u.uFreeze.value > 0.999) u.uThaw.value = 1; else if (u.uFreeze.value < 0.001) u.uThaw.value = 0;
    // tint the body of water toward the sky colours
    u.uDay.value = Math.max(0, Math.min(1, env.sunDir.y * 5 + 0.2));
    const lit = 0.18 + 0.82 * u.uDay.value;
    u.uDeep.value.set('#0f2226').lerp(env.pal.zen, 0.12).multiplyScalar(lit);
    u.uShallow.value.set('#2c4a42').lerp(env.pal.hor, 0.1).multiplyScalar(lit);
    u.uSeaDeep.value.set('#062a3d').lerp(env.pal.zen, 0.12).multiplyScalar(lit);
    u.uSeaShallow.value.set('#2b7f7c').lerp(env.pal.hor, 0.12).multiplyScalar(lit);
  }
}
