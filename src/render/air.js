// The light of the sky from the air itself: sunlight scattered by air (Rayleigh), haze (Mie) and filtered by ozone, along
// real paths through a round atmosphere. The shader draws the sky with it; the same sums in JavaScript give the colours of
// the sunlight, the shade, the horizon and the haze, so everything in the valley stands in one light.
import * as THREE from 'three';

const RG = 6360, RT = 6440, HR = 8.0, HM = 1.2;                          // km
const BR = [5.802e-3, 13.558e-3, 33.1e-3], BM = 3.996e-3, BO = [0.65e-3, 1.881e-3, 0.085e-3];

export const GLSL_AIR = /* glsl */`
  const vec3 A_BR = vec3(5.802e-3, 13.558e-3, 33.1e-3), A_BO = vec3(0.65e-3, 1.881e-3, 0.085e-3); const float A_BM = 3.996e-3;
  uniform float uHaze;
  float aEdge(vec3 o, vec3 d, float r){ float b = dot(o, d), c = dot(o, o) - r * r, h = b * b - c; return h < 0.0 ? -1.0 : -b + sqrt(h); }
  bool aGround(vec3 o, vec3 d){ float b = dot(o, d), c = dot(o, o) - 6360.0 * 6360.0, h = b * b - c; return h > 0.0 && b < 0.0; }
  vec3 aDens(float h){ return vec3(exp(-h / 8.0), exp(-h / 1.2) * uHaze, max(0.0, 1.0 - abs(h - 25.0) / 15.0)); }
  vec3 aExt(vec3 od){ return A_BR * od.x + A_BM * 1.11 * od.y + A_BO * od.z; }
  vec3 airTrans(vec3 o, vec3 s){
    if (aGround(o, s)) return vec3(0.0);
    float t = aEdge(o, s, 6440.0) / 7.0; vec3 od = vec3(0.0);
    for (int i = 0; i < 7; i++) od += aDens(length(o + s * (float(i) + 0.5) * t) - 6360.0) * t;
    return exp(-aExt(od));
  }
  // d: where you look, s: the sun
  vec3 airSky(vec3 d, vec3 s){
    vec3 o = vec3(0.0, 6360.05, 0.0); float L = aEdge(o, d, 6440.0); if (d.y < 0.0) L = min(L, 220.0);
    float mu = dot(d, s), pr = 0.0596831 * (1.0 + mu * mu), g = 0.8, pm = 0.1193662 * (1.0 - g * g) * (1.0 + mu * mu) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
    vec3 od = vec3(0.0), R = vec3(0.0), M = vec3(0.0), W = vec3(0.0); float p0 = 0.0;
    for (int i = 0; i < 18; i++) {
      float p1 = pow((float(i) + 1.0) / 18.0, 1.8) * L, ds = p1 - p0; vec3 q = o + d * (p0 + ds * 0.5); p0 = p1;
      float h = max(length(q) - 6360.0, 0.0); vec3 n = aDens(h) * ds; od += n * 0.5;
      vec3 T = exp(-aExt(od)), Ts = airTrans(q, s); od += n * 0.5;
      R += T * Ts * n.x; M += T * Ts * n.y; W += T * (n.x * A_BR + n.y * A_BM) * smoothstep(-0.16, 0.3, dot(normalize(q), s));   // W: light on its second and later bounces
    }
    return 20.0 * (R * A_BR * pr + M * A_BM * pm + W * vec3(0.030, 0.034, 0.042));
  }`;

const V = (x, y, z) => [x, y, z], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.sqrt(dot(a, a));
const edge = (o, d, r) => { const b = dot(o, d), h = b * b - (dot(o, o) - r * r); return h < 0 ? -1 : -b + Math.sqrt(h); };
const ground = (o, d) => { const b = dot(o, d), h = b * b - (dot(o, o) - RG * RG); return h > 0 && b < 0; };
const dens = (h, hz) => [Math.exp(-h / HR), Math.exp(-h / HM) * hz, Math.max(0, 1 - Math.abs(h - 25) / 15)];
const ext = (od) => [0, 1, 2].map((k) => BR[k] * od[0] + BM * 1.11 * od[1] + BO[k] * od[2]);
export function trans(o, s, hz = 1) {
  if (ground(o, s)) return [0, 0, 0];
  const n = 16, t = edge(o, s, RT) / n, od = [0, 0, 0];
  for (let i = 0; i < n; i++) { const p = o.map((v, k) => v + s[k] * (i + 0.5) * t), q = dens(len(p) - RG, hz); for (let k = 0; k < 3; k++) od[k] += q[k] * t; }
  return ext(od).map((e) => Math.exp(-e));
}
export function skyAt(d, s, hz = 1) {
  const o = V(0, RG + 0.05, 0); let L = edge(o, d, RT); if (d[1] < 0) L = Math.min(L, 220);
  const mu = dot(d, s), pr = 0.0596831 * (1 + mu * mu), g = 0.8, pm = (0.1193662 * (1 - g * g) * (1 + mu * mu)) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * mu, 1.5));
  const od = [0, 0, 0], R = [0, 0, 0], M = [0, 0, 0], W = [0, 0, 0], ms = [0.030, 0.034, 0.042]; let p0 = 0;
  for (let i = 0; i < 18; i++) {
    const p1 = Math.pow((i + 1) / 18, 1.8) * L, ds = p1 - p0, q = o.map((v, k) => v + d[k] * (p0 + ds * 0.5)); p0 = p1;
    const r = len(q), n = dens(Math.max(r - RG, 0), hz).map((v) => v * ds), Ts = trans(q, s, hz), k0 = Math.min(1, Math.max(0, (dot(q, s) / r + 0.16) / 0.46)), w = k0 * k0 * (3 - 2 * k0);
    for (let k = 0; k < 3; k++) od[k] += n[k] * 0.5;
    const T = ext(od).map((e) => Math.exp(-e)); for (let k = 0; k < 3; k++) od[k] += n[k] * 0.5;
    for (let k = 0; k < 3; k++) { R[k] += T[k] * Ts[k] * n[0]; M[k] += T[k] * Ts[k] * n[1]; W[k] += T[k] * (n[0] * BR[k] + n[1] * BM) * w; }
  }
  return [0, 1, 2].map((k) => 20 * (R[k] * BR[k] * pr + M[k] * BM * pm + W[k] * ms[k]));
}
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

// How far the lens is opened for each height of the sun: enough that dusk still reads as dusk, not as a dull noon.
export const EXPO = (sky) => 0.36 / Math.pow(Math.max(sky, 0.004), 0.72);

// One row of light for a sine of the sun's height: the sky overhead, the horizon (all round, and under the sun), the shade
// (what an open patch of ground gets from the whole sky), and the direct sunlight at the ground and up at the clouds.
export function lightAt(e, hz = 1) {
  const c = Math.sqrt(Math.max(0, 1 - e * e)), s = [c, e, 0], mix = (l) => l.reduce((a, b) => a.map((v, k) => v + b[k] / l.length), [0, 0, 0]);
  const at = (az, el) => skyAt([Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)], s, hz);
  const zen = at(0, 1.45), hor = mix([0.6, 1.6, 2.5, 3.14].map((a) => at(a, 0.06))), glow = at(0.12, 0.05);
  let amb = [0, 0, 0], w = 0; for (const el of [0.12, 0.4, 0.75, 1.15]) for (const az of [0.3, 1.2, 2.1, 3.0]) { const k = Math.cos(el) * Math.sin(el); w += k; at(az, el).forEach((v, i) => { amb[i] += v * k; }); }
  amb = amb.map((v) => v / w);
  const sun = trans([0, RG + 0.05, 0], s, hz), cloud = trans([0, RG + 2, 0], s, hz), x = EXPO(lum(amb));
  return { e, zen: zen.map((v) => v * x), hor: hor.map((v) => v * x), amb: amb.map((v) => v * x), glow: glow.map((v) => v * x), sun: sun.map((v) => v * x), cloud: cloud.map((v) => v * x), x, raw: lum(amb) };
}

const KEYS = [-0.24, -0.17, -0.12, -0.08, -0.05, -0.025, 0, 0.02, 0.045, 0.08, 0.13, 0.2, 0.3, 0.45, 0.65, 0.9];
let table = null;
export function sampleLight(e, out) {
  table ||= KEYS.map((k) => lightAt(k));
  let i = 0; while (i < KEYS.length - 2 && e > KEYS[i + 1]) i++;
  const a = table[i], b = table[i + 1], t = Math.min(1, Math.max(0, (e - a.e) / (b.e - a.e)));
  for (const k of ['zen', 'hor', 'amb', 'glow', 'sun', 'cloud']) (out[k] ||= new THREE.Color()).setRGB(a[k][0] + (b[k][0] - a[k][0]) * t, a[k][1] + (b[k][1] - a[k][1]) * t, a[k][2] + (b[k][2] - a[k][2]) * t);
  out.x = a.x + (b.x - a.x) * t;
  return out;
}
