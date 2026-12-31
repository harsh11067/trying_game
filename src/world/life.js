// Small things that make a room feel lived in and at work: steam and smoke that curl and thin, dust turning in a sunbeam, the
// beams themselves, cloth that breathes in the draught, belts that run. All of it moves in the shaders; nothing is simulated.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { trackU } from '../render/ground.js';
import { age, grain, LOOKS } from '../render/aged.js';

const NOISE = /* glsl */`uniform sampler2D uNz;
  float ln2(vec2 p){ vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); vec4 c = texelFetch(uNz, ivec2(i) & 255, 0); vec2 a = mix(c.xz, c.yw, f.x); return mix(a.x, a.y, f.y); }`;

// ---------------------------------------------------------------- building with parts
// Shapes collected by the name of what they are made of (render/aged.js LOOKS) and baked into one mesh each.
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export class Kit {
  constructor() { this.parts = {}; }
  put(key, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone(); for (const k of Object.keys(g.attributes)) if (!/^(position|normal|uv)$/.test(k)) g.deleteAttribute(k); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.applyMatrix4(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz))); (this.parts[key] ||= []).push(g); return this;
  }
  box(key, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) { return this.put(key, bevelBox(w, h, d), x, y, z, rx, ry, rz); }
  rod(key, a, b, r, r2 = r, seg = 12) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B), g = new THREE.CylinderGeometry(r2, r, L, seg); const d = B.clone().sub(A).normalize(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d), e = new THREE.Euler().setFromQuaternion(q); return this.put(key, g, (A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2, e.x, e.y, e.z); }
  // materials by name: `mat(key)`; one mesh each into `into`
  bake(into, mat, { cast = true, name = '' } = {}) { const out = []; for (const k in this.parts) { const m = new THREE.Mesh(mergeGeometries(this.parts[k]), mat(k)); m.castShadow = cast; m.receiveShadow = true; m.name = name + k; into.add(m); out.push(m); } this.parts = {}; return out; }
}
// a box with its corners eased, so its edges catch the light as worn iron and wood do
export function bevelBox(w, h, d, b = Math.min(0.012, Math.min(w, h, d) * 0.18)) {
  const s = new THREE.Shape(), x = w / 2 - b, y = h / 2 - b; s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(1e-3, d - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 1, steps: 1 }); g.translate(0, 0, -(d - 2 * b) / 2); return g;
}
export const lathe = (pts, seg = 28) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), seg);
// a toothed wheel about the z axis: pitch radius, teeth, width; spokes when it is large; `cone` leans the teeth for a bevel gear
export function gear(r, n, w, { cone = 0, hub = 0.06, web = 0.35, spokes = 0 } = {}) {
  const m = r * 2 / n, ro = r + m * 0.9, ri = r - m * 1.05, s = new THREE.Shape(), A = Math.PI * 2 / n;
  for (let i = 0; i < n; i++) { const a = i * A; for (const [rr, f] of [[ri, 0], [ri, 0.22], [ro, 0.36], [ro, 0.58], [ri, 0.72]]) { const t = a + f * A; s[i || f ? 'lineTo' : 'moveTo'](Math.cos(t) * rr, Math.sin(t) * rr); } } s.closePath();
  const inner = ri - m * 1.6; if (spokes) for (let i = 0; i < spokes; i++) { const h = new THREE.Path(), a0 = (i + 0.16) * Math.PI * 2 / spokes, a1 = (i + 0.84) * Math.PI * 2 / spokes, r0 = hub * 1.7; h.moveTo(Math.cos(a0) * inner, Math.sin(a0) * inner); h.absarc(0, 0, inner, a0, a1, false); h.lineTo(Math.cos((a0 + a1) / 2 + 0.25) * r0, Math.sin((a0 + a1) / 2 + 0.25) * r0); h.lineTo(Math.cos((a0 + a1) / 2 - 0.25) * r0, Math.sin((a0 + a1) / 2 - 0.25) * r0); h.closePath(); s.holes.push(h); }
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 6 }); g.translate(0, 0, -w / 2); if (cone) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const k = 1 - cone * (P.getZ(i) / w + 0.5); P.setXY(i, P.getX(i) * k, P.getY(i) * k); } g.computeVertexNormals(); }
  const h = new THREE.CylinderGeometry(hub, hub, w * 1.7, 14); h.rotateX(Math.PI / 2); return mergeGeometries([g, h].map((o) => { const q = o.index ? o.toNonIndexed() : o; return q; }));
}
// a spoked wheel about the z axis: outer radius, rim depth, width, spokes (gently bowed when `bow`)
export function wheel(R, rim, w, n, { bow = 0, hub = R * 0.16, sr = R * 0.045 } = {}) {
  const parts = [lathe([[R - rim, -w / 2], [R - rim * 0.15, -w / 2], [R, -w * 0.42], [R, w * 0.42], [R - rim * 0.15, w / 2], [R - rim, w / 2], [R - rim, -w / 2]], 56), lathe([[0, -w * 0.8], [hub, -w * 0.8], [hub * 1.05, 0], [hub, w * 0.8], [0, w * 0.8]], 20)]; parts.forEach((g) => g.rotateX(Math.PI / 2));
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, pts = [0, 0.5, 1].map((t) => { const r = hub * 0.8 + (R - rim * 0.6 - hub * 0.8) * t, b = a + bow * Math.sin(Math.PI * t); return new THREE.Vector3(Math.cos(b) * r, Math.sin(b) * r, 0); }), g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, sr, 8); parts.push(g); }
  return mergeGeometries(parts.map((o) => { const q = o.index ? o.toNonIndexed() : o; for (const k of Object.keys(q.attributes)) if (!/^(position|normal|uv)$/.test(k)) q.deleteAttribute(k); return q; }));
}
// a flat belt in the plane x = const round two pulleys (y, z, radius); u across it, v along it in metres
export function belt(x, w, a, b) {
  const [ay, az, ar] = a, [by, bz, br] = b, dy = by - ay, dz = bz - az, D = Math.hypot(dy, dz), base = Math.atan2(dy, dz), off = Math.acos((ar - br) / D), P = [], th = 0.006, arc = (cy, cz, r, t0, t1, n) => { for (let i = 0; i <= n; i++) { const t = t0 + (t1 - t0) * i / n; P.push([cy + Math.sin(t) * r, cz + Math.cos(t) * r, Math.sin(t), Math.cos(t)]); } };
  arc(ay, az, ar + th, base + off, base + Math.PI * 2 - off, 20); arc(by, bz, br + th, base - off, base + off, 14); P.push([...P[0]]);
  // the long runs sag and need points of their own
  const Q = [P[0]]; for (let i = 1; i < P.length; i++) { const p = P[i - 1], q = P[i], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L > 0.4) for (let k = 1; k < 8; k++) { const f = k / 8; Q.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f, p[3] + (q[3] - p[3]) * f]); } Q.push(q); }
  const pos = [], nor = [], uv = [], ix = []; let L = 0; Q.forEach((p, i) => { if (i) L += Math.hypot(p[0] - Q[i - 1][0], p[1] - Q[i - 1][1]); for (const s of [-1, 1]) { pos.push(x + s * w / 2, p[0], p[1]); nor.push(0, p[2], p[3]); uv.push(s * w / 2, L); } if (i) { const k = i * 2; ix.push(k - 2, k - 1, k, k, k - 1, k + 1); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g;
}

const PLAIN = { ClockFace: '#cdbd97', Ink: '#1b1815', Linen: '#d8d0be', Indigo: '#2c3f5c' };
// materials by name for things built after the rooms were aged: one of each, worn as the rest are
export function dresser(name, opt = {}) {
  const mats = new Map(); return (key) => { if (!mats.has(key)) { const m = new THREE.MeshStandardMaterial(), L = LOOKS[key]; m.name = name + '-' + key; m.userData.key = key; if (!L) { m.color.set(PLAIN[key] || '#8a7a64'); m.roughness = 0.8; } m.userData.hasUv = m.userData.grain = !!(L && /^(wood|timber|paintwood)$/.test(L.t)); age(m, L, { local: true, soot: 0, damp: 0, runs: 0, dust: 0.15, ...opt }); mats.set(key, m); } return mats.get(key); };
}
// one object of a packed model, as plain meshes in the object's own frame: [{ g, key }]
export function piecesOf(scene, name) {
  const o = scene.getObjectByName(name), out = []; if (!o) return out; o.updateWorldMatrix(true, true); const inv = new THREE.Matrix4(), par = o.parent; inv.copy(par.matrixWorld).invert();
  o.traverse((m) => { if (!m.isMesh) return; const s = m.geometry, g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) { const a = s.attributes[k]; if (!a) continue; const f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c); g.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize)); } if (s.index) g.setIndex(s.index.clone()); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)); g.normalizeNormals(); out.push({ g, key: (m.material.name || '').replace(/^LH_/, '') }); });
  return out;
}
export function putPieces(scene, name, mat, into) { const G = new THREE.Group(); G.name = name; for (const { g, key } of piecesOf(scene, name)) { const m = new THREE.Mesh(g, mat(key)); if (m.material.userData.grain) grain(g, new THREE.Matrix4()); m.receiveShadow = true; G.add(m); } into?.add(G); return G; }

// ---------------------------------------------------------------- things that stir
export const airU = { uAirT: { value: 0 }, uAirW: { value: 1 } };      // time; how much the outdoor air moves
// each corner of a mesh may move `weight(p)` metres along `dir` (p and dir in the frame of `frame`), the wave travelling by `phase(p)`
export function stir(o, frame, { dir, weight, phase = (p) => p.x * 2.1 + p.z * 1.7 - p.y * 1.4, out = false }) {
  frame.updateWorldMatrix(true, false); o.updateWorldMatrix(true, false); const g = o.geometry = o.geometry.clone(), P = g.attributes.position, A = new Float32Array(P.count * 4), M = new THREE.Matrix4().copy(frame.matrixWorld).invert().multiply(o.matrixWorld), B = new THREE.Matrix3().setFromMatrix4(M).invert(), p = new THREE.Vector3(), d = new THREE.Vector3(); let any = 0;
  for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i).applyMatrix4(M); const w = Math.max(0, weight(p)); if (w) any++; d.set(...dir).applyMatrix3(B).multiplyScalar(w); A.set([d.x, d.y, d.z, phase(p)], i * 4); } if (!any) return;
  g.setAttribute('aSw', new THREE.BufferAttribute(A, 4)); const s = o.material, by = stir.done ||= new Map(), id = s.uuid + out; let m = by.get(id);
  if (!m) { m = s.clone(); const inner = s.onBeforeCompile, key = s.customProgramCacheKey(); m.onBeforeCompile = function (sh, r) { inner?.call(this, sh, r); Object.assign(sh.uniforms, airU); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aSw; uniform float uAirT, uAirW;').replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed += aSw.xyz * ${out ? '(uAirW * (0.55 + 0.5 * sin(uAirT * 2.9 + aSw.w) + 0.3 * sin(uAirT * 5.3 + aSw.w * 1.9)))' : '(0.6 * sin(uAirT * 1.1 + aSw.w) + 0.4 * sin(uAirT * 2.3 + aSw.w * 1.7))'};`); }; m.customProgramCacheKey = () => key + '|stir' + (out ? 'o' : ''); by.set(id, m); }
  o.material = m;
}

// ---------------------------------------------------------------- steam
// wisps that leave a spout, curl and thin away. sources: { pos, rise (m), size (m), rate 0..1, drift, on() }
export class Wisps {
  constructor(scene, sources, { col = '#e9e4da', each = 16 } = {}) {
    this.src = sources; const n = sources.length * each, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.instanceCount = n;
    const A = new Float32Array(n * 4), B = new Float32Array(n * 4), C = new Float32Array(n); sources.forEach((s, i) => { for (let k = 0; k < each; k++) { const j = i * each + k, r = (v) => { const t = Math.sin((j + 1) * v) * 43758.5453; return t - Math.floor(t); }; A.set([s.pos.x, s.pos.y, s.pos.z, (k + r(12.9)) / each], j * 4); B.set([s.rise ?? 0.6, s.size ?? 0.16, r(78.2), s.life ?? 3], j * 4); C[j] = i; } });
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(B, 4)); g.setAttribute('aI', new THREE.InstancedBufferAttribute(C, 1));
    this.U = { uT: { value: 0 }, uOn: { value: new Array(12).fill(0) }, uCol: { value: new THREE.Color(col) }, uLight: { value: new THREE.Color(1, 1, 1) }, uDrift: { value: new THREE.Vector2(0.12, 0.05) }, uNz: trackU.uNz };
    const m = this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.U,
      vertexShader: `attribute vec4 aA, aB; attribute float aI; uniform float uT, uOn[12]; uniform vec2 uDrift; varying vec2 vU; varying float vA, vS;
        void main(){ float t = fract(uT / aB.w + aA.w), on = uOn[int(aI + 0.5)], e = 1.0 - pow(1.0 - t, 1.6); vec3 p = aA.xyz; p.y += aB.x * e; float c = aB.z * 6.283 + t * 5.0;
          p.x += (sin(c) * 0.09 + sin(c * 2.3 + uT) * 0.04) * aB.x * e + uDrift.x * aB.x * t * t; p.z += (cos(c * 0.8) * 0.08) * aB.x * e + uDrift.y * aB.x * t * t;
          float s = aB.y * (0.35 + 2.1 * e) * (0.8 + 0.4 * aB.z); vU = uv; vS = aB.z * 17.0 + t * 0.6; vA = on * smoothstep(0.0, 0.12, t) * pow(1.0 - t, 1.7); vec4 mv = viewMatrix * vec4(p, 1.0); float a = aB.z * 6.283 + t * (aB.z - 0.5) * 3.0; vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy; mv.xy += q * s; if (vA < 0.004) mv = vec4(0.0, 0.0, 9.0, 1.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `${NOISE} uniform vec3 uCol, uLight; varying vec2 vU; varying float vA, vS; void main(){ vec2 p = vU * 2.0 - 1.0; float d = 1.0 - length(p); if (d <= 0.0) discard; float n = ln2(vU * 5.0 + vS) * 0.6 + ln2(vU * 11.0 - vS) * 0.4; float a = vA * smoothstep(0.0, 0.75, d) * smoothstep(0.22, 0.8, n + d * 0.35) * 0.42; gl_FragColor = vec4(uCol * uLight, a); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.name = 'wisps'; scene.add(this.mesh); this.amt = sources.map(() => 0);
  }
  update(dt, t, light, near = true) { this.mesh.visible = near; if (!near) return; this.U.uT.value = t; this.U.uLight.value.copy(light); this.src.forEach((s, i) => { const w = typeof s.on === 'function' ? +s.on() : s.on ?? 1; this.amt[i] += (w - this.amt[i]) * (1 - Math.exp(-dt * 1.2)); this.U.uOn.value[i] = this.amt[i]; }); }
}

// ---------------------------------------------------------------- sunbeams and the dust in them
// windows: { c: centre, u: half-width vector, v: half-height vector, n: the way in } in the world. The beam leaves each along the light.
export class SunBeams {
  constructor(scene, windows, { len = 5, motes = 46, strength = 1 } = {}) {
    this.wins = windows; this.k = strength; const P = [], C = [], U = [], V = [], N = [], ix = [], put = (w, a, b, t) => { P.push(a, b, t); C.push(w.c.x, w.c.y, w.c.z); U.push(w.u.x, w.u.y, w.u.z); V.push(w.v.x, w.v.y, w.v.z); N.push(w.n.x, w.n.y, w.n.z); return P.length / 3 - 1; };
    // each beam is a sheaf of thin sheets standing in the window, so from any side it has depth and soft edges
    for (const w of windows) for (let s = 0; s < 7; s++) { const k = -0.85 + s * 0.283; for (const turn of [0, 1]) { const a = [[k, -1], [k, 1]].map(([x, y]) => (turn ? [y, x] : [x, y])), i0 = put(w, a[0][0], a[0][1], 0), i1 = put(w, a[1][0], a[1][1], 0), i2 = put(w, a[0][0], a[0][1], 1), i3 = put(w, a[1][0], a[1][1], 1); ix.push(i0, i1, i2, i2, i1, i3); } }
    const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', P], ['aC', C], ['aU', U], ['aV', V], ['aN', N]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); g.setIndex(ix);
    const uni = this.U = { uSun: { value: new THREE.Vector3(0, 1, 0) }, uCol: { value: new THREE.Color(0, 0, 0) }, uLen: { value: len }, uT: { value: 0 }, uFloor: { value: 0 }, uNz: trackU.uNz };
    const vary = `attribute vec3 aC, aU, aV, aN; uniform vec3 uSun; uniform float uLen, uFloor, uT;`, amount = 'smoothstep(0.02, 0.35, dot(-uSun, aN))';
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: uni,
      vertexShader: `${vary} varying vec3 vP; varying float vK, vE; void main(){ vec3 p = aC + aU * position.x + aV * position.y; float L = uSun.y > 0.03 ? min(uLen, (p.y - uFloor) / uSun.y) : uLen; p -= uSun * L * position.z; vP = position; vec4 mv = viewMatrix * vec4(p, 1.0); vK = ${amount} * smoothstep(0.4, 3.2, length(mv.xyz)); vE = L; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `${NOISE} uniform vec3 uCol; uniform float uT; varying vec3 vP; varying float vK, vE; void main(){ float ed = smoothstep(1.0, 0.55, abs(vP.x)) * smoothstep(1.0, 0.6, abs(vP.y)); float n = 0.55 + 0.9 * ln2(vec2(vP.x * 3.0 + vP.y * 2.0, vP.z * vE * 0.9 - uT * 0.07)) * ln2(vec2(vP.y * 4.0 - 3.0, vP.z * vE * 1.7 + uT * 0.05)); float a = ed * vK * n * mix(1.0, 0.25, vP.z) * 0.034; gl_FragColor = vec4(uCol * a, 1.0); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.name = 'sunbeams'; scene.add(this.mesh);
    const mg = new THREE.BufferGeometry(), M = { position: [], aC: [], aU: [], aV: [], aN: [] }; let q = 7; const r = () => { q = (q * 16807) % 2147483647; return q / 2147483647; };
    for (const w of windows) for (let i = 0; i < motes; i++) { M.position.push(r(), r(), r()); for (const [k, v] of [['aC', w.c], ['aU', w.u], ['aV', w.v], ['aN', w.n]]) M[k].push(v.x, v.y, v.z); } for (const k in M) mg.setAttribute(k, new THREE.Float32BufferAttribute(M[k], 3));
    this.dust = new THREE.Points(mg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: uni,
      vertexShader: `${vary} varying float vK; void main(){ vec3 s = position; float t = uT * 0.03; vec2 d = vec2(sin(t * 9.0 + s.y * 40.0) * 0.06 + t * (s.z - 0.5), sin(t * 7.0 + s.x * 40.0) * 0.06 - t * 0.35 * (0.4 + s.x)); vec2 a = (fract(s.xy + d) * 2.0 - 1.0) * 0.86; float z = fract(s.z + sin(t * 4.0 + s.x * 30.0) * 0.03); vec3 p = aC + aU * a.x + aV * a.y; float L = uSun.y > 0.03 ? min(uLen, (p.y - uFloor) / uSun.y) : uLen; p -= uSun * L * z;
          vK = ${amount} * (0.35 + 0.65 * pow(0.5 + 0.5 * sin(uT * (0.7 + s.x) + s.y * 60.0), 3.0)) * smoothstep(1.0, 0.7, max(abs(a.x), abs(a.y))); vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(9.0 / -mv.z, 1.0, 5.0); }`,
      fragmentShader: `uniform vec3 uCol; varying float vK; void main(){ float d = 1.0 - length(gl_PointCoord * 2.0 - 1.0); if (d <= 0.0) discard; gl_FragColor = vec4(uCol * vK * d * 0.5, 1.0); }` })); this.dust.frustumCulled = false; this.dust.renderOrder = 6; this.dust.name = 'motes'; scene.add(this.dust);
  }
  update(env, t, floor, amount, sunCol) { const on = amount > 0.01 && env.sunDir.y > 0.02; this.mesh.visible = this.dust.visible = on; if (!on) return; this.U.uT.value = t; this.U.uFloor.value = floor; this.U.uSun.value.copy(env.sunDir); this.U.uCol.value.copy(sunCol).multiplyScalar(this.k * amount * THREE.MathUtils.smoothstep(env.sunDir.y, 0.02, 0.12) * (1 - Math.min(1, env.rain * 1.4)) * (1 - 0.7 * (env.cloudCover || 0))); }
}
