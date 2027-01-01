// Three things brought into the valley and put to use (models: CREDITS.md; made ready in Blender, work/blender/finds.py):
//   a grain mill below grandmother's house. A spring up the slope runs down a bamboo flume on trestles and falls on the wheel; the wheel
//     turns the lantern gear and the gear the stone. Its sluice can be shut, and then the wheel runs down as a heavy thing does
//   a well at the first farmhouse, with a bucket to let down and wind up
//   a stone basin in the horses' meadow, carved by somebody who had seen the world: a face on the pillar, and water from its mouth
//   an old bare tree by itself on the knoll beside the way to the cove
// and pale moths (ōmizuao) that come to the lanterns on warm nights.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { grain } from '../render/aged.js';
import { Dress, lay } from './treehome.js';
import { houseAt, CABINS, WATER_LEVEL } from './layout.js';
import { damp, clamp } from '../core/noise.js';

const B = import.meta.env.BASE_URL, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), I = new THREE.Matrix4();
export const MILL_AT = { x: 79, z: -222, down: 0.19 }, WELL_AT = (() => { const [x, z] = houseAt(CABINS[0], -5.8, 4.4); return { x, z, yaw: CABINS[0].yaw + 0.4 }; })(), BASIN_AT = { x: 21, z: 121.5, yaw: 0.5 }, OLD_TREE = { x: -14, z: 156, yaw: 2.2, s: 1.18 };
const SPOUT = V(-1.1 * 2.15, 3.2, -0.63 * 2.15), AXLE = V(0.112, 1.505, 0), STONE = V(0.0516, 0, -0.026), FLOOR = 0.12;

// running water on a strip: streaks that slide along it, torn at the edges where it falls. u across, v along (metres)
function stream(env, { fall = 0, speed = 1.4, soft = 0 } = {}) {      // soft 1: a rill over open ground, its edge ragged; 2: the wet earth either side of it
  const m = new THREE.MeshStandardMaterial({ color: fall ? '#33474a' : '#12201f', roughness: fall ? 0.16 : 0.06, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: fall ? 0.82 : 0.93 }); m.userData.noAge = m.userData.noWeather = true;
  const U = m.userData.u = { uT: { value: 0 }, uK: { value: 1 } }; m.customProgramCacheKey = () => 'mill-water' + fall + '-' + soft; if (soft) m.polygonOffset = true, m.polygonOffsetFactor = -soft, m.polygonOffsetUnits = -4; if (soft === 2) { m.color.set('#1c1710'); m.roughness = 0.42; }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vW; uniform float uT, uK; float wh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float wn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(wh(i), wh(i+vec2(1,0)), f.x), mix(wh(i+vec2(0,1)), wh(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <opaque_fragment>', `float wv = vW.y - uT * ${speed.toFixed(2)}, a1 = wn(vec2(vW.x * 9.0, wv * ${fall ? '2.2' : '5.0'})), a2 = wn(vec2(vW.x * 23.0 + 7.0, wv * ${fall ? '5.0' : '11.0'})), wl = a1 * 0.6 + a2 * 0.4, ed = smoothstep(0.0, 0.22, vW.x) * smoothstep(1.0, 0.78, vW.x);
      outgoingLight *= 0.7 + ${fall ? '2.1' : '0.9'} * smoothstep(${fall ? '0.62, 0.86' : '0.66, 0.9'}, wl); diffuseColor.a *= uK * ${fall ? 'ed * (0.35 + 0.65 * smoothstep(0.28, 0.6, wl + 0.12 * ed))' : '(0.75 + 0.25 * wl)'};${soft ? `\n{ float rg = wn(vec2(vW.y * 2.1, vW.x * 1.5 + 3.0)) * 0.6 + wn(vec2(vW.y * 6.3, vW.x * 4.0)) * 0.4, e2 = min(vW.x, 1.0 - vW.x) * 2.0; diffuseColor.a *= ${soft === 2 ? '0.72 * smoothstep(0.02, 0.75, e2 + (rg - 0.5) * 0.7)' : 'smoothstep(0.12, 0.42, e2 + (rg - 0.5) * 0.75)'}; }` : ''}\n#include <opaque_fragment>`);
  };
  return m;
}
function strip(P, w, side) { const n = P.length, p = [], u = [], ix = []; let L = 0; for (let i = 0; i < n; i++) { if (i) L += P[i].distanceTo(P[i - 1]); for (const s of [-1, 1]) { p.push(P[i].x + side.x * w * s / 2, P[i].y + side.y * w * s / 2, P[i].z + side.z * w * s / 2); u.push((s + 1) / 2, L); } if (i < n - 1) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals(); return g; }

export class Finds {
  constructor(app, loader) { this.app = app; this.loader = loader; this.group = new THREE.Group(); this.group.name = 'finds'; app.scene.add(this.group); this.spots = {}; this.w = 0.9; this.open = 1; this.turn = 0; this.t = 0; }
  async load() { await Promise.all(['mill', 'well', 'tree', 'basin', 'moth'].map((n) => this[n]().catch((e) => console.warn(`the ${n} did not load`, e)))); await this.corner().catch((e) => console.warn('the horses’ corner did not load', e)); return this; }
  async glb(n) { const s = (await this.loader.loadAsync(`${B}models/find_${n}.glb`)).scene; s.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; const m = o.material; m.envMapIntensity = 0.6; for (const t of [m.map, m.normalMap]) if (t) t.anisotropy = 4; } }); return s; }
  // a plain body in one of the house's materials
  piece(D, key, geos) { const g = geos.length > 1 ? mergeGeometries(geos) : geos[0]; if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(0.92), 3)); const m = D.of(key); if (m.userData.grain) grain(g, I); const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.name = 'find-' + key; return o; }

  rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  // a field stone: worn round, no two alike, some paler than others
  rock(x, y, z, r, f = 0.55) {
    let g = new THREE.IcosahedronGeometry(1, 3); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4); const R = this.rnd, P = g.attributes.position, n = P.count, a = R() * 9, w = 0.72 + 0.26 * R(), c = new Float32Array(n * 3), t = 0.8 + 0.85 * R(), warm = 0.94 + 0.12 * R();
    for (let i = 0; i < n; i++) { let px = P.getX(i), py = P.getY(i), pz = P.getZ(i); const k = 1 + 0.12 * Math.sin(px * 2.3 + a) + 0.09 * Math.sin(py * 3.1 + a * 2) + 0.07 * Math.sin(pz * 4.1 + a) + 0.03 * Math.sin(px * 9 + pz * 7 + a * 3) - 0.1 * Math.max(0, Math.sin(px * 2.1 + py * 1.7 - pz * 2.6 + a * 5)) ** 3;      // (one side of it broken once, long ago)
      py = Math.sign(py) * Math.abs(py) ** 0.8; P.setXYZ(i, px * k * r, py * k * r * f, pz * k * r * w); const s = t * (0.72 + 0.28 * Math.min(1, py + 0.9)); c.set([s * warm * 1.12, s * 1.02, s * 0.86 / warm], i * 3); }
    g.rotateY(R() * 6.28); g.translate(x, y, z); g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); return g;
  }
  async mill() {
    const { app } = this, C = app.colliders, H = (x, z) => app.terrain.height(x, z), { x, z, down } = MILL_AT, src = await this.glb('mill'), G = this.millG = new THREE.Group(), ry = down - Math.PI / 2; G.rotation.y = ry; const cs = Math.cos(ry), sn = Math.sin(ry), W = (lx, ly, lz) => V(x + lx * cs + lz * sn, G.position.y + ly, z - lx * sn + lz * cs);
    let top = -9; for (let a = -1.9; a <= 1.4; a += 0.55) for (let b = -1.7; b <= 1.7; b += 0.55) top = Math.max(top, H(x + a * cs + b * sn, z - a * sn + b * cs)); G.position.set(x, top + 0.06, z); this.group.add(G); this.millW = W;
    const part = (n) => src.children.find((o) => o.name.startsWith('YF_Mill_' + n)) || src.getObjectByName('YF_Mill_' + n), hang = (n, at) => { const o = part(n), g = new THREE.Group(); g.position.copy(at); o.position.sub(at); g.add(o); g.traverse((m) => (m.userData.moving = true)); G.add(g); return g; };
    this.wheel = hang('Wheel', AXLE); this.gear = hang('Gear', STONE); this.stone = hang('Stone', STONE); G.add(part('Frame'));
    // it stands on a dry-laid footing let into the slope
    const D = this.D = new Dress({ damp: 0.25, floor: 0, ceil: 4, dust: 0.15 }), rnd = this.rnd, rocks = [], rock = (...q) => rocks.push(this.rock(...q));
    for (let a = -2.05; a <= 1.35; a += 0.4) for (let b = -1.95; b <= 1.95; b += 0.36) { const q = W(a, 0, b), g = H(q.x, q.z) - G.position.y, edge = a < -1.8 || a > 1.0 || Math.abs(b) > 1.6; rock(a + (rnd() - 0.5) * 0.14, -0.12 + rnd() * 0.02, b + (rnd() - 0.5) * 0.14, 0.25 + rnd() * 0.1, 0.46); if (edge) for (let y = -0.32; y > g - 0.2; y -= 0.2) rock(a + (rnd() - 0.5) * 0.12, y, b + (rnd() - 0.5) * 0.12, 0.24 + rnd() * 0.08, 0.58); }
    // ---- the flume: split bamboo end to end on crossed poles, from the spring to over the wheel
    const s0 = W(SPOUT.x, SPOUT.y - 0.1, SPOUT.z), dirU = V(-cs, 0, sn), run = []; let len = 0; for (let d = 1; d < 30; d += 0.5) { const p = V().copy(s0).addScaledVector(dirU, d), g = H(p.x, p.z); if (s0.y + d * 0.045 < g + 0.12) { len = d; break; } } len ||= 18; const L = this.flume = len, bam = [], half = [], poles = [], lash = [], loc = (d, dy = 0, dz = 0) => V(SPOUT.x - d, SPOUT.y - 0.1 + d * 0.045 + dy, SPOUT.z + dz);
    for (let d = -0.8; d < L; d += 2.5) { const l = 2.7, g = new THREE.CylinderGeometry(0.085, 0.092, l, 12, 1, true, 0, Math.PI); g.rotateZ(Math.PI / 2); g.rotateX(Math.PI / 2 + Math.PI / 2 * 0); const h = new THREE.CylinderGeometry(0.076, 0.082, l, 12, 1, true, 0, Math.PI); h.rotateZ(Math.PI / 2); h.rotateX(Math.PI / 2); for (const q of [g, h]) { q.rotateZ(-0.045); const c = loc(d + l / 2 - 0.1, 0.012 * Math.sin(d)); q.translate(c.x, c.y, c.z); } bam.push(g); half.push(h); }
    for (let d = 1.9; d < L - 0.6; d += 2.5) { const c = loc(d), q = W(c.x, 0, c.z), g = H(q.x, q.z) - G.position.y; if (c.y - g < 0.25) continue; for (const s of [-1, 1]) { const a = V(c.x + 0.05 * s, g - 0.25, c.z + s * (0.26 + (c.y - g) * 0.16)), b = V(c.x - 0.05 * s, c.y + 0.24, c.z - s * 0.13), l = a.distanceTo(b), k = new THREE.CylinderGeometry(0.032, 0.042, l, 8); k.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, V().subVectors(b, a).normalize())); k.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); poles.push(k); } const t = new THREE.TorusGeometry(0.062, 0.017, 5, 12); t.rotateY(Math.PI / 2); t.translate(c.x, c.y - 0.03, c.z); t.scale(1, 1, 1); lash.push(t); const f = W(c.x, 0, c.z); C.addCircle(f.x, f.z, 0.3, 'trestle', G.position.y + g - 1, G.position.y + g + Math.min(1.7, c.y - g + 0.2)); }
    // low enough to walk into, it is in the way (he can step over the lowest of it)
    for (let d = 0.5; d < L; d += 0.45) { const c = loc(d), q = W(c.x, 0, c.z), g = H(q.x, q.z), y = G.position.y + c.y; if (y - g < 1.75) C.addCircle(q.x, q.z, 0.13, 'flume', g - 1, y + 0.1); }
    const dbl = D.of('Bamboo'); dbl.side = THREE.DoubleSide; G.add(this.piece(D, 'Bamboo', [...bam, ...half]), this.piece(D, 'Hewn', poles), this.piece(D, 'Rope', lash));
    // where it comes from: a small basin of stones in the hillside
    const e = loc(L + 0.45), eg = (() => { const q = W(e.x, 0, e.z); return H(q.x, q.z) - G.position.y; })(); this.source = W(e.x, eg, e.z); for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283; if (Math.cos(a) > 0.86) continue; rock(e.x + Math.cos(a) * 0.62, eg + 0.05, e.z + Math.sin(a) * 0.62, 0.24 + rnd() * 0.12, 0.75); } for (let i = 0; i < 4; i++) rock(e.x - 0.8 - rnd() * 0.5, eg + 0.3 + rnd() * 0.3, e.z + (i - 1.5) * 0.5, 0.34 + rnd() * 0.16, 0.8);
    G.add(this.piece(D, 'RiverStone', rocks)); C.addCircle(this.source.x, this.source.z, 0.95, 'rock', this.source.y - 1, this.source.y + 0.75);
    // ---- the water itself
    const run1 = stream(app.env), fall = this.fall = stream(app.env, { fall: 1, speed: 3.4 }), Z = V(0, 0, 1), pool = new THREE.CircleGeometry(0.52, 20); pool.rotateX(-Math.PI / 2); pool.translate(e.x, eg + 0.12, e.z); { const u = pool.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.5, u.getY(i)); } this.run1 = run1;
    const add = (g, m) => { const o = new THREE.Mesh(g, m); o.renderOrder = 3; o.receiveShadow = true; o.name = 'mill-water'; G.add(o); return o; }, line = [e.clone().setY(eg + 0.13)]; for (let d = L; d >= -0.4; d -= 0.6) line.push(loc(d, -0.035)); add(strip(line, 0.12, Z), run1); add(pool, run1);
    const lip = loc(-0.42, -0.035), hit = V(-0.02 * 2.15, 1.42 * 2.15, SPOUT.z), arc = (a, b, drop, n = 9) => Array.from({ length: n }, (_, i) => { const f = i / (n - 1); return V(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f * f - drop * 0 * f, a.z + (b.z - a.z) * f); });
    // out of the flume into the model's own spout, over the wheel, off it on the far side, along the trough and away
    add(strip([lip, V(-1.0, 3.18, SPOUT.z), hit], 0.13, Z), run1); this.falls = [add(strip(arc(hit, V(0.42, 2.72, SPOUT.z), 0), 0.17, Z), fall), add(strip(arc(V(1.36, 1.75, SPOUT.z), V(1.62, 0.34, SPOUT.z), 0), 0.3, Z), fall), add(strip(arc(V(1.18, 1.05, SPOUT.z + 0.1), V(1.36, 0.3, SPOUT.z + 0.1), 0), 0.2, Z), fall)]; add(strip([V(0.62, 0.27, SPOUT.z), V(2.34, 0.17, SPOUT.z)], 0.2, Z), run1);
    const out = V(2.36, 0.16, SPOUT.z), oq = W(3.0, 0, SPOUT.z), og = H(oq.x, oq.z) - G.position.y; add(strip(arc(out, V(2.72, Math.max(og, WATER_LEVEL - G.position.y) + 0.02, SPOUT.z), 0), 0.2, Z), fall); const rill = []; for (let d = 2.7; d < 14; d += 0.4) { const q = W(d, 0, SPOUT.z + Math.sin(d * 1.3) * 0.12), g = H(q.x, q.z); if (g < WATER_LEVEL - 0.05) break; rill.push(V(d, g - G.position.y + 0.035, SPOUT.z + Math.sin(d * 1.3) * 0.12)); } if (rill.length > 1) {
      // it has worn itself a bed: dark wet earth, and the stones it could not carry
      const soil = add(strip(rill.map((p) => p.clone().setY(p.y - 0.012)), 1.25, Z), stream(app.env, { soft: 2, speed: 0 })); soil.renderOrder = 2; add(strip(rill, 0.52, Z), this.rill = stream(app.env, { soft: 1, speed: 0.9 })); this.rill.envMapIntensity = run1.envMapIntensity = 0.3; this.rill.roughness = 0.16; const st = []; for (let i = 0; i < rill.length * 5; i++) { const k = rnd() * (rill.length - 1), a = rill[Math.floor(k)], s = rnd() < 0.5 ? -1 : 1, off = s * (0.2 + 0.34 * rnd() ** 1.5); st.push(this.rock(a.x + rnd() * 0.4, a.y - 0.035, a.z + off, 0.035 + 0.075 * rnd() ** 2, 0.5)); } G.add(this.piece(D, 'RiverStone', st)); }
    this.mouth = W(2.8, og, SPOUT.z); this.splashAt = [W(0.45, 2.7, SPOUT.z), W(1.6, 0.35, SPOUT.z)];
    // ---- what is solid of it
    const y = G.position.y, box = (lx, lz, hx, hz, a, b, tag = 'mill') => { const p = W(lx, 0, lz); C.addBox(p.x, p.z, hx, hz, ry, tag, y + a, y + b); }; C.addSurface(W(-0.35, 0, 0).x, W(-0.35, 0, 0).z, 1.95, 2.15, ry, () => y + 0.0, 'steps');
    box(0.11, SPOUT.z, 1.42, 0.24, -1, 2.95, 'wheel'); box(0.05, 0.05, 0.72, 0.72, -1, 1.7); box(-0.55, 0.1, 0.38, 0.45, -1, 1.6); box(1.5, SPOUT.z, 0.9, 0.22, -1, 0.3, 'trough'); for (const [a, b] of [[0.12, 1.43], [0.12, 1.8], [-0.36, 1.45], [0.55, 1.45]]) { const p = W(a, 0, b); C.addCircle(p.x, p.z, 0.15, 'post', y - 1, y + 2.9); }
    const sl = W(-2.5, 0, SPOUT.z + 0.95), look = W(-2.4, 0, SPOUT.z); sl.y = H(sl.x, sl.z); this.spots.sluice = { at: sl, yaw: Math.atan2(look.x - sl.x, look.z - sl.z) }; this.at = W(0, 1.2, 0); this.wheelAt = W(0.1, 1.4, SPOUT.z);
  }
  sluice() { this.open = this.open ? 0 : 1; return !!this.open; }

  async well() {
    const { app } = this, H = (x, z) => app.terrain.height(x, z), { x, z, yaw } = WELL_AT, src = await this.glb('well'), curb = [], G = this.wellG = new THREE.Group(), y = Math.max(...[[0, 0], [1.2, 0.6], [-1.2, 0.6], [1.2, -0.6], [-1.2, -0.6]].map(([a, b]) => H(x + a, z + b))) - 0.04; G.position.set(x, y, z); G.rotation.y = yaw; G.add(src); this.group.add(G); src.traverse((o) => { if (o.isMesh) o.material.color.set('#d8c8b0'); }); const cs = Math.cos(yaw), sn = Math.sin(yaw), W = (lx, ly, lz) => V(x + lx * cs + lz * sn, y + ly, z - lx * sn + lz * cs); this.wellW = W;
    // a bucket of staves with two hoops, on a rope from the beam
    const D = this.D2 = new Dress({ damp: 0.5, floor: 0, ceil: 3, dust: 0.1 }), K = this.bucket = new THREE.Group(), st = []; for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283, g = new THREE.BoxGeometry(0.083, 0.25, 0.016); g.rotateX(-0.1); g.translate(0, 0, 0.135); g.rotateY(a); st.push(g); } const bot = new THREE.CylinderGeometry(0.125, 0.125, 0.016, 14); bot.translate(0, -0.11, 0); st.push(bot); K.add(this.piece(D, 'Cedar', st)); const hoop = [0.075, -0.07].map((yy) => { const g = new THREE.TorusGeometry(0.146 + yy * 0.1, 0.007, 6, 22); g.rotateX(Math.PI / 2); g.translate(0, yy, 0); return g; }), bail = new THREE.TorusGeometry(0.14, 0.006, 5, 14, Math.PI); bail.translate(0, 0.115, 0); K.add(this.piece(D, 'Iron', [...hoop, bail]));
    const wat = new THREE.Mesh(new THREE.CircleGeometry(0.128, 16).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#1f2e2d', roughness: 0.05 })); wat.position.y = 0.07; wat.visible = false; wat.material.userData.noAge = true; K.add(wat); this.wellWater = wat; G.add(K); K.traverse((o) => (o.userData.moving = true)); const rg = new THREE.CylinderGeometry(0.011, 0.011, 1, 6, 1, true); rg.translate(0, -0.5, 0); this.rope = this.piece(D, 'Rope', [rg]); this.rope.userData.moving = true; G.add(this.rope);
    for (let i = 0; i < 15; i++) { const a = i / 15 * 6.283; curb.push(this.rock(Math.cos(a) * 0.62, 0.02, Math.sin(a) * 0.62, 0.17 + this.rnd() * 0.05, 0.6)); } G.add(this.piece(D, 'RiverStone', curb));
    const dark = new THREE.Mesh(new THREE.CircleGeometry(0.46, 24).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#0c1413', roughness: 0.04 })); dark.position.set(0, 0.06, 0); dark.material.userData.noAge = dark.material.userData.noWeather = true; G.add(dark);
    this.beam = V(0, 1.31, 0); this.drop = 0.5; this.dropTo = 0.5; app.colliders.addCircle(x, z, 0.72, 'well', y - 1, y + 0.62); for (const a of [-1, 1]) for (const b of [-1, 1]) { const p = W(a * 1.13, 0, b * 0.5); app.colliders.addCircle(p.x, p.z, 0.13, 'post', y - 1, y + 2.4); }
    const f = W(0, 0, 1.02); f.y = H(f.x, f.z); this.spots.well = { at: f, yaw: yaw + Math.PI }; this.wellAt = W(0, 0.5, 0);
  }

  // ---- the basin the horses drink from
  async basin() {
    const { app } = this, H = (x, z) => app.terrain.height(x, z), { x, z, yaw } = BASIN_AT, src = await this.glb('basin'), G = this.basinG = new THREE.Group(), cs = Math.cos(yaw), sn = Math.sin(yaw); let y = -99; for (const a of [-0.7, 0, 0.7]) for (const b of [-0.75, 0, 0.75]) y = Math.max(y, H(x + a * cs + b * sn, z - a * sn + b * cs)); y -= 0.05;
    G.position.set(x, y, z); G.rotation.y = yaw; G.add(src); this.group.add(G); const W = (lx, ly, lz) => V(x + lx * cs + lz * sn, y + ly, z - lx * sn + lz * cs); this.basinW = W; src.traverse((o) => { if (o.isMesh) { o.material.color.setRGB(1.9, 1.62, 1.28); o.material.roughness = 0.94; o.material.normalScale?.setScalar(0.55); if (/Core/.test(o.name)) o.visible = false; } });
    const D = this.D3 = new Dress({ damp: 0.6, floor: 0, ceil: 2, dust: 0.1 }), R = this.rnd, st = [], T = this.basinTop = 0.665;
    // field stones set round its foot, and a paved lip where the hooves would churn the ground to mud
    for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, e = 0.86 + 0.1 * R(), q = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), lx = Math.cos(a) / q * e, lz = Math.sin(a) / q * e, w = W(lx, 0, lz); st.push(this.rock(lx, H(w.x, w.z) - y + 0.015, lz, 0.13 + R() * 0.08, 0.42)); }
    for (let i = 0; i < 46; i++) { const a = R() * 6.283, e = 1.12 + 0.75 * R() ** 1.4, lx = Math.cos(a) * e * 1.05, lz = Math.sin(a) * e, w = W(lx, 0, lz); st.push(this.rock(lx, H(w.x, w.z) - y - 0.022, lz, 0.1 + R() * 0.13, 0.3)); } G.add(this.piece(D, 'RiverStone', st));
    // what the old mason hid against a wall is hewn smooth here: slabs behind the carved faces
    const slab = (x0, x1, z0, z1) => { const g = new THREE.BoxGeometry(x1 - x0, 1.06, z1 - z0, 5, 6, 5); g.translate((x0 + x1) / 2, 0.245, (z0 + z1) / 2); const P = g.attributes.position, c = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { const px = P.getX(i), py = P.getY(i), pz = P.getZ(i), w = 0.9 + 0.22 * Math.sin(px * 9 + py * 5) * Math.sin(pz * 8 - py * 7); P.setXYZ(i, px + 0.006 * Math.sin(py * 23 + pz * 9), py, pz + 0.006 * Math.sin(py * 19 + px * 11)); const k = w * (0.78 + 0.34 * Math.min(1, Math.max(0, py / 0.5))); c.set([k * 1.12, k * 1.08, k * 0.98], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); return g; };
    G.add(this.piece(D, 'RiverStone', [slab(-0.64, -0.5, -0.745, 0.735), slab(0.5, 0.64, -0.745, 0.735), slab(-0.5, 0.5, -0.745, -0.605), slab(-0.5, 0.5, 0.595, 0.735)]));
    // the water: dark, full to just under the rim, always moving a little under the jet
    const U = this.basinU = { uT: { value: 0 }, uJ: { value: new THREE.Vector2(0.14, 0) } }, m = new THREE.MeshStandardMaterial({ color: '#131f1d', roughness: 0.05, metalness: 0 }); m.userData.noAge = m.userData.noWeather = true; m.customProgramCacheKey = () => 'basin-water';
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB = position.xz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vB; uniform float uT; uniform vec2 uJ;').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 d = vB - uJ; float r = length(d) + 1e-4, a = exp(-r * 5.5) * smoothstep(0.0, 0.05, r); vec2 g = d / r * (cos(r * 62.0 - uT * 11.0) + 0.5 * cos(r * 41.0 - uT * 7.7 + d.x * 9.0)) * a * 0.12 + vec2(sin(vB.y * 31.0 + uT * 2.3), cos(vB.x * 27.0 - uT * 1.9)) * 0.018;
          normal = normalize(normal + mat3(viewMatrix) * vec3(-g.x, 0.0, -g.y)); diffuseColor.rgb += vec3(0.16, 0.18, 0.18) * smoothstep(0.1, 0.0, r) * (0.6 + 0.4 * sin(uT * 23.0)); }`); };
    const wg = new THREE.PlaneGeometry(1.0, 1.1, 1, 1).rotateX(-Math.PI / 2); wg.translate(-0.03, T, 0.0); const wat = new THREE.Mesh(wg, m); wat.name = 'basin-water'; wat.receiveShadow = true; G.add(wat);
    // out of the stone mouth in a thin cord that breaks up as it falls
    const jet = this.jet = stream(app.env, { fall: 1, speed: 1.7 }); jet.side = THREE.DoubleSide; const from = V(0.41, 1.0, 0), to = V(0.14, T, 0), P = Array.from({ length: 9 }, (_, i) => { const f = i / 8; return V(from.x + (to.x - from.x) * f, from.y + (to.y - from.y) * f * f, 0); }); for (const a of [V(0, 0, 1), V(0.5, 0, 0.5)]) { const o = new THREE.Mesh(strip(P, 0.026, a), jet); o.renderOrder = 3; o.name = 'basin-jet'; G.add(o); }
    app.colliders.addBox(x, z, 0.74, 0.8, yaw, 'basin', y - 1, y + 0.8); { const p = W(0.5, 0, 0); app.colliders.addBox(p.x, p.z, 0.13, 0.17, yaw, 'basin', y - 1, y + 1.3); }
    this.basinAt = W(0, T, 0); this.basinMouth = W(0.2, 0.8, 0); { const f = W(-0.1, 0, -1.16); f.y = H(f.x, f.z); this.spots.basin = { at: f, yaw }; }
    // where a horse stands to drink: in front of it, and at the one side (he washes at the other)
    const A = app.animals; if (A) A.basin = { at: this.basinAt, graze: 0.52, stands: [[-1, 0], [0, 1]].map(([a, b]) => { const s = W(a * (a ? 0.74 + 1.12 : 0), 0, b * (b ? 0.8 + 1.12 : 0)), q = W(a * 4.2, 0, b * 4.2); return { x: s.x, z: s.z, ax: q.x, az: q.z, yaw: Math.atan2(x - s.x, z - s.z) }; }) };
  }

  // ---- the horses' corner round the basin, and what the miller left standing about (Blender: work/blender/stable.py)
  async corner() {
    const { app } = this, C = app.colliders, H = (x, z) => app.terrain.height(x, z), src = (await this.loader.loadAsync(`${B}models/stable.glb`)).scene, D = this.D4 = new Dress({ damp: 0.3, floor: 0, ceil: 2.4, dust: 0.2, runs: 0.2 }), all = this.cornerG = []; { const s = new THREE.MeshStandardMaterial({ color: '#cdbdad', roughness: 0.5, vertexColors: true }); s.userData.noAge = true; s.userData.key = 'Salt'; D.m.set('Salt', s); for (const [k, c] of [['Hay', '#b5974c'], ['HayPale', '#d6bf7e'], ['HayDark', '#4d3d1c']]) { const h = new THREE.MeshStandardMaterial({ color: c, roughness: 0.86, vertexColors: true }); h.userData.noAge = true; h.userData.key = k; D.m.set(k, h); } }
    const put = (names, x, z, yaw, sink = 0) => { const g = new THREE.Group(), y = H(x, z) - sink; g.position.set(x, y, z); g.rotation.y = yaw; g.name = 'corner-' + names[0]; lay(src, names, D, g, { name: names[0] + '-' }); this.group.add(g); all.push(g); return { g, y, at: (lx, lz) => [x + lx * Math.cos(yaw) + lz * Math.sin(yaw), z - lx * Math.sin(yaw) + lz * Math.cos(yaw)] }; };
    const { yaw } = BASIN_AT, W = (lx, lz) => { const p = this.basinW(lx, 0, lz); return [p.x, p.z]; };
    { const q = put(['SC_Rail'], ...W(4.6, -0.4), yaw + Math.PI / 2); for (const s of [-1.6, 1.6]) C.addCircle(...q.at(s, 0), 0.13, 'post', q.y - 1, q.y + 1.2); C.addBox(...q.at(0, 0.08), 2, 0.09, yaw + Math.PI / 2, 'rail', q.y + 0.85, q.y + 1.1); }
    { const q = put(['SC_Saddle'], ...W(4.1, 3.0), yaw + 0.5); C.addBox(...q.at(0, 0), 0.52, 0.3, yaw + 0.5, 'saddle', q.y - 1, q.y + 1.15); }
    { const q = put(['SC_Bits'], ...W(1.55, -1.75), yaw + 0.3); C.addCircle(...q.at(0.15, 0.07), 0.3, 'bucket', q.y - 1, q.y + 0.28); }
    { const q = put(['SC_Salt'], ...W(-3.6, -3.4), 0.7); C.addCircle(...q.at(0, 0), 0.14, 'post', q.y - 1, q.y + 0.75); }
    { const a = yaw + 0.35, q = put(['SC_Rack', 'SC_Hay'], ...W(-0.4, -6.4), a); C.addBox(...q.at(0, 0), 1.05, 0.5, a, 'rack', q.y - 1, q.y + 1.3); this.rackAt = V(q.g.position.x, q.y + 1.1, q.g.position.z);
      const A = app.animals; if (A?.basin) for (const s of [-1, 1]) { const [x, z] = q.at(s * 0.25, s * 1.78), [ax, az] = q.at(s * 0.4, s * 3.5); A.basin.stands.push({ x, z, ax, az, yaw: Math.atan2(q.g.position.x - x, q.g.position.z - z), graze: 0.2, hay: true }); } }
    if (this.millW) { const { x, z } = MILL_AT; let q = put(['ML_Sacks'], x - 3.5, z + 2.1, 0.5); C.addCircle(...q.at(0.2, 0.1), 0.45, 'sacks', q.y - 1, q.y + 0.6); q = put(['ML_Tools'], x - 2.75, z + 3.2, -0.4); }
  }

  async tree() {
    const { app } = this, { x, z, yaw, s } = OLD_TREE, src = await this.glb('tree'), y = app.terrain.height(x, z), G = this.treeG = new THREE.Group(); G.position.set(x, y - 0.28, z); G.rotation.y = yaw; G.scale.setScalar(s); G.add(src); this.group.add(G); app.colliders.addCircle(x, z, 0.62, 'trunk'); this.treeAt = V(x, y, z);
  }

  async moth() {
    const src = await this.glb('moth'); let m = null; src.traverse((o) => { if (o.isMesh) m = o; }); src.updateMatrixWorld(true); const g = m.geometry.clone(), P = g.attributes.position, f = new Float32Array(P.count * 3), v = V(); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); f.set([v.x, v.y, v.z], i * 3); } g.setAttribute('position', new THREE.BufferAttribute(f, 3)); g.deleteAttribute('normal'); g.rotateX(-Math.PI / 2);      // (packed in 8 bits, normals can not be worked out again in place)
    g.computeBoundingBox(); const c = g.boundingBox.getCenter(V()), w = g.boundingBox.max.x - g.boundingBox.min.x; g.translate(-c.x, -c.y, -c.z); g.scale(0.125 / w, 0.125 / w, 0.125 / w); g.computeVertexNormals();
    const n = 5, mat = new THREE.MeshStandardMaterial({ map: m.material.map, roughness: 0.8, side: THREE.DoubleSide, alphaTest: 0.4, color: '#eef6df', emissive: '#d5e2b4', emissiveIntensity: 0.2 });      // (their wings let the lantern through)
 const U = this.mothU = { uT: { value: 0 } }; mat.customProgramCacheKey = () => 'moth';
    // the wings beat about the body: the further out, the higher they go
    mat.onBeforeCompile = (s) => { s.uniforms.uT = U.uT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float q = instanceMatrix[3][0] * 7.0, bt = sin(uT * 27.0 + q) * 0.95 + 0.25, ax = abs(transformed.x); transformed.y += sin(bt) * ax; transformed.x *= cos(bt * 0.9); }');
      // pale green, as they are here, the painted veins only faintly on them
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(vec3(0.66, 0.76, 0.52), vec3(1.0), smoothstep(0.02, 0.4, dot(diffuseColor.rgb, vec3(0.333)))) * (0.6 + 0.4 * smoothstep(0.0, 0.12, dot(diffuseColor.rgb, vec3(0.333))));'); };
    const im = this.moths = new THREE.InstancedMesh(g, mat, n); im.frustumCulled = false; im.castShadow = false; im.visible = false; im.name = 'moths'; im.userData.noWeather = mat.userData.noWeather = mat.userData.noAge = true; this.app.scene.add(im); this.mo = Array.from({ length: n }, (_, i) => ({ p: V(), v: V(), at: null, a: i * 1.7, r: 0.3 + 0.12 * i, rest: 0, k: i })); im.count = n;
  }

  update(dt, env, cam) {
    this.t += dt; const { app } = this;
    if (this.millG) {
      const d = cam.distanceTo(this.millG.position), froze = env.snowCover > 0.75 ? 0 : 1, want = this.open * froze * 0.95; this.w = damp(this.w, want, want > this.w ? 0.55 : 0.4, dt); if (this.w < 0.004 && !want) this.w = 0; this.turn += this.w * dt; this.flow = damp(this.flow ?? 1, this.open * froze, 1.6, dt);
      if (d < 170) { this.wheel.rotation.z = -this.turn; this.gear.rotation.y = this.stone.rotation.y = -this.turn * 0.72; for (const m of [this.run1, this.fall, this.rill]) { if (m) m.userData.u.uT.value = this.t % 300; } this.fall.userData.u.uK.value = this.flow; this.fall.visible = this.flow > 0.02; }
      if (d < 40 && this.flow > 0.3 && (this.spray = (this.spray || 0) - dt) < 0) { this.spray = 0.1; const s = this.splashAt[Math.random() < 0.35 ? 0 : 1]; app.kick?.burst?.('water', s.x + (Math.random() - 0.5) * 0.2, s.y, s.z + (Math.random() - 0.5) * 0.2, Math.sin(MILL_AT.down), Math.cos(MILL_AT.down), 0.9, 0.25); }
    }
    if (this.basinU && cam.distanceToSquared(this.basinG.position) < 6400) { const froze = env.snowCover > 0.85; this.basinU.uT.value = this.jet.userData.u.uT.value = this.t % 300; this.jet.userData.u.uK.value = froze ? 0 : 1; if (!froze && (this.bs = (this.bs || 0) - dt) < 0 && cam.distanceToSquared(this.basinG.position) < 400) { this.bs = 0.22; const s = this.basinW(0.14, this.basinTop + 0.01, 0); app.kick?.burst?.('water', s.x, s.y, s.z, Math.random() - 0.5, Math.random() - 0.5, 0.35, 0.1); } }
    if (this.bucket) { const v = clamp((this.dropTo - this.drop) * 3, -0.62, 1.7); this.drop += v * dt; this.bucket.position.set(this.beam.x, this.beam.y - this.drop, this.beam.z); this.bucket.rotation.y = this.drop * 1.3; this.bucket.rotation.z = 0.05 * Math.sin(this.t * 2.2) * Math.min(1, Math.abs(v)); this.rope.position.copy(this.beam); this.rope.scale.y = Math.max(0.05, this.drop - 0.25); }
    if (this.moths) this.fly(dt, env, cam);
  }
  // moths: each has a lantern, circles it on a wandering path, now and then settles on the paper; they shun rain, cold and day
  fly(dt, env, cam) {
    const on = env.lampFactor > 0.55 && env.rain < 0.15 && env.snowCover < 0.1 && env.autumnW < 0.7; this.pick = (this.pick ?? 0) - dt; if (this.pick < 0) { this.pick = 2.5; const O = this.app.treehouse?.outside, T = this.app.treehouse, L = O ? O.hung.slice(0, 16).map((h) => T.root.localToWorld(V(h.p.x, h.p.y + T.deckH - 0.2, h.p.z))) : []; this.lights = [...this.app.lanternSpots.filter((p) => !p.noPerch), ...L].map((p) => [p.distanceTo(cam), p]).filter((q) => q[0] < 26).sort((a, b) => a[0] - b[0]).slice(0, 3).map((q) => q[1]); }
    const im = this.moths; im.visible = on && this.lights?.length > 0; if (!im.visible) return; this.mothU.uT.value = this.t % 100; const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (const m of this.mo) { const L = this.lights[m.k % this.lights.length]; if (m.at !== L) { m.at = L; m.p.copy(L).add(V(1 - Math.random() * 2, Math.random(), 1 - Math.random() * 2)); } m.a += dt * (2.6 + Math.sin(this.t * 1.3 + m.k) * 1.7); const r = m.r * (1 + 0.45 * Math.sin(this.t * 0.9 + m.k * 2.1)), to = V(L.x + Math.cos(m.a) * r, L.y + 0.1 + 0.3 * Math.sin(this.t * 1.9 + m.k * 1.3), L.z + Math.sin(m.a * 1.13) * r); m.v.addScaledVector(to.sub(m.p), dt * 26).multiplyScalar(Math.exp(-4.5 * dt)); m.v.y += (Math.random() - 0.5) * dt * 9; m.p.addScaledVector(m.v, dt); e.set(-0.35, Math.atan2(m.v.x, m.v.z), clamp(m.v.x * 0.4, -0.6, 0.6), 'YXZ'); im.setMatrixAt(m.k, M.compose(m.p, q.setFromEuler(e), V(1, 1, 1))); }
    im.instanceMatrix.needsUpdate = true;
  }
}
