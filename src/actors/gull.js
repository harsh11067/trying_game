// A herring gull, made of what is seen of one: a body that tapers from breast to tail, a raised head, a bill, and long wings
// with a wrist in them — grey above, white along the trailing edge, black at the tips with a white spot, pale underneath.
// Forward is +z. Five meshes, one vertex-coloured material.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const C = (h) => new THREE.Color(h), WHITE = C('#eeece6'), GREY = C('#99a1a8'), PALE = C('#dcdcd8'), BLACK = C('#1d1f22'), BILL = C('#dda531'), LEG = C('#c98f86'), EYE = C('#15130f');
const mix = (a, b, t) => a.clone().lerp(b, Math.min(1, Math.max(0, t))), step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function shape(pos, col, idx) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const tint = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); for (const k of ['uv']) g.deleteAttribute(k); return g; };

// rings along z: [z, half width, half height, lift, colour]
function hull(few, n = 20) {
  const pos = [], col = [], idx = [], rings = [], at = (i, k) => few[Math.min(few.length - 1, Math.max(0, i))][k];
  // three rings for every one given, on a smooth line through them
  for (let i = 0; i < few.length; i++) for (let q = 0; q < (i < few.length - 1 ? 3 : 1); q++) {
    const t = q / 3, c = (k) => { const a = at(i - 1, k), b = at(i, k), d = at(i + 1, k), e = at(i + 2, k); return b + 0.5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a))); };
    rings.push([c(0), Math.max(0.001, c(1)), Math.max(0.001, c(2)), c(3), mix(few[i][4], at(i + 1, 4), t)]);
  }
  for (const [z, w, h, y, c] of rings) for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; pos.push(Math.sin(a) * w, y + Math.cos(a) * h, z); c.toArray(col, col.length); }
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + (i + 1) % n, c = a + n, d = b + n; idx.push(a, b, c, b, d, c); }
  return shape(pos, col, idx);
}
// a wing panel: leading and trailing edge as functions of the way out (u), curved over like a wing, two skins
function panel(span, lead, trail, paint, nu = 18, nv = 9, thick = 0.1) {
  const pos = [], col = [], idx = [], row = nv + 1;
  for (const top of [1, 0]) {
    const o = pos.length / 3;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const u = i / nu, v = j / nv, a = lead(u), b = trail(u), ch = a - b, arch = Math.sin(Math.PI * Math.pow(v, 0.62)) * ch * thick;
      pos.push(u * span, arch * (top ? 1 : 0.35) + 0.0005 * (top ? 1 : -1), a - ch * v); paint(u, v, top).toArray(col, col.length);
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = o + i * row + j, b = a + 1, c = a + row, d = c + 1; if (top) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); }
  }
  const g = shape(pos, col, idx), N = g.attributes.normal;
  // a wing is thin: seen from below it holds some of the light that falls on its back
  for (let i = N.count / 2; i < N.count; i++) { const x = N.getX(i), y = 0.3, z = N.getZ(i), l = Math.hypot(x, y, z) || 1; N.setXYZ(i, x / l, y / l, z / l); }
  return g;
}

let kit = null;
function parts() {
  if (kit) return kit;
  const body = mergeGeometries([
    hull([[-0.33, 0.004, 0.004, 0.012, WHITE], [-0.29, 0.03, 0.02, 0.01, WHITE], [-0.2, 0.062, 0.05, 0.002, WHITE], [-0.08, 0.09, 0.082, -0.006, WHITE], [0.04, 0.1, 0.096, -0.008, WHITE], [0.14, 0.088, 0.088, 0, WHITE], [0.21, 0.064, 0.068, 0.016, WHITE], [0.255, 0.053, 0.058, 0.03, WHITE], [0.3, 0.052, 0.056, 0.037, WHITE], [0.34, 0.045, 0.048, 0.038, WHITE], [0.37, 0.028, 0.032, 0.034, WHITE], [0.38, 0.013, 0.018, 0.03, BILL], [0.42, 0.009, 0.015, 0.028, BILL], [0.445, 0.006, 0.011, 0.023, BILL], [0.455, 0.001, 0.002, 0.014, BILL]]),
    ...[-1, 1].map((s) => tint(new THREE.SphereGeometry(0.0085, 8, 6).translate(s * 0.043, 0.05, 0.33), EYE)),
  ].map((g) => { g.deleteAttribute('uv'); return g; }));
  // the grey of its back, between the wings
  { const P = body.attributes.position, K = body.attributes.color, c = new THREE.Color(); for (let i = 0; i < P.count; i++) { const k = step(0.03, 0.055, P.getY(i)) * step(0.19, 0.12, P.getZ(i)) * step(-0.24, -0.17, P.getZ(i)); if (k > 0) { c.fromBufferAttribute(K, i).lerp(GREY, k); K.setXYZ(i, c.r, c.g, c.b); } } }
  const tail = panel(0.2, () => 0.02, (u) => -0.15 - 0.012 * Math.sin(u * Math.PI), () => WHITE, 8, 3, 0.02); tail.translate(-0.1, 0.012, -0.29);
  { const P = tail.attributes.position; for (let i = 0; i < P.count; i++) { const k = step(-0.27, -0.44, P.getZ(i)); P.setX(i, P.getX(i) * (0.36 + 0.64 * k)); } tail.computeVertexNormals(); }
  // the arm: root to wrist, which is carried forward; then the hand, swept back to a point
  const scallop = (u, n, k) => k * Math.abs(Math.sin(u * Math.PI * n));
  const inner = panel(0.4, (u) => 0.075 + 0.075 * step(0, 1, u), (u) => -0.135 + 0.03 * u - scallop(u, 7, 0.006), (u, v, top) => (top ? mix(GREY, WHITE, step(0.76, 0.86, v)) : mix(WHITE, PALE, 0.5 * v)));
  const outer = panel(0.6, (u) => 0.15 - 0.2 * u * u - 0.03 * u, (u) => -0.105 - 0.0 * u - scallop(u, 8, 0.008 * (1 - u)) + 0.026 * Math.pow(u, 6), (u, v, top) => {
    const tip = step(0.66 + 0.12 * v, 0.7 + 0.12 * v, u), spot = step(0.9, 0.92, u) * (1 - step(0.95, 0.97, u));
    return mix(mix(top ? mix(GREY, WHITE, step(0.78, 0.9, v)) : WHITE, BLACK, tip * (top ? 1 : 0.85)), WHITE, spot * 0.9);
  }, 36, 9, 0.1);
  // at rest: the wings folded along the back, their black tips crossed over the tail, and two legs
  const fold = (s) => { const g = hull([[-0.42, 0.003, 0.004, 0.035, BLACK], [-0.34, 0.012, 0.016, 0.035, BLACK], [-0.27, 0.018, 0.028, 0.034, mix(BLACK, GREY, 0.3)], [-0.2, 0.022, 0.046, 0.03, GREY], [-0.06, 0.026, 0.066, 0.022, GREY], [0.08, 0.024, 0.062, 0.018, GREY], [0.15, 0.012, 0.036, 0.022, GREY], [0.17, 0.002, 0.006, 0.022, WHITE]], 10), P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setX(i, s * (P.getX(i) + 0.082 - 0.07 * step(-0.08, -0.36, P.getZ(i)))); if (s < 0) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; } } g.computeVertexNormals(); return g; };
  const leg = (s) => [tint(new THREE.CylinderGeometry(0.0055, 0.0055, 0.13, 6).translate(s * 0.032, -0.13, 0.01), LEG), tint(new THREE.CylinderGeometry(0.03, 0.03, 0.006, 3).rotateY(Math.PI).scale(0.8, 1, 1.1).translate(s * 0.032, -0.193, 0.028), LEG)];
  const rest = mergeGeometries([fold(1), fold(-1)]), legs = mergeGeometries([...leg(1), ...leg(-1)]);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide }); mat.name = 'gull';
  return (kit = { trunk: mergeGeometries([body, tail]), inner, outer, rest, legs, mat });
}

// standing: legs under it and its wings put away; otherwise userData.wings = [{ root, elbow }] to beat
export function makeGull(standing = false) {
  const K = parts(), g = new THREE.Group(), wings = [], trunk = new THREE.Mesh(K.trunk, K.mat); g.add(trunk);
  if (standing) { const rest = new THREE.Mesh(K.rest, K.mat); trunk.rotation.x = rest.rotation.x = -0.24; g.add(rest, new THREE.Mesh(K.legs, K.mat)); }
  else for (const s of [-1, 1]) {
    const root = new THREE.Group(); root.position.set(s * 0.055, 0.045, 0.03); root.scale.x = s; root.add(new THREE.Mesh(K.inner, K.mat));
    const elbow = new THREE.Group(); elbow.position.x = 0.4; root.add(elbow); elbow.add(new THREE.Mesh(K.outer, K.mat)); g.add(root); wings.push({ root, elbow });
  }
  g.userData.wings = wings; return g;
}
