// The island's edge, dressed: boulders heaped at the foot of the cliffs and wet where the swell reaches them, sea
// stacks off the lighthouse headland streaked white by the birds, bleached driftwood along the beaches' wrack line,
// and in the south cove a rowing boat pulled up on the sand, a net drying on its rack, floats and a mooring post.
// Gulls wheel over the headland and the cove and stand about on the rocks. All generated (seeded) here.
import * as THREE from 'three';
import { mulberry32, fbm, noise2 } from '../core/noise.js';
import { layerUniforms, GLSL_LAYERS } from './layers.js';
import { PLAY_CENTER, coastR, cliffAt, COVE, LIGHTHOUSE, WATER_LEVEL } from './layout.js';

const TAU = Math.PI * 2;
// a point on the bearing th (0 = north, -z) at radius r from the island's centre
const at = (th, r) => [PLAY_CENTER.x + Math.sin(th) * r, PLAY_CENTER.z - Math.cos(th) * r];
const sstep = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// one lumpy rock: an icosphere pushed about by noise, flattened a little, welded
function rockGeometry(seed, detail = 3) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const d = 1 + 0.28 * fbm(x * 1.2 + seed, z * 1.2 + y * 0.8, 3) + 0.1 * noise2(x * 3.5 + seed, y * 3.5 - z);
    // flat-ish facets: rocks break along planes
    const f = Math.max(Math.abs(x), Math.abs(y) * 1.15, Math.abs(z));
    p.setXYZ(i, x * d * (0.8 + 0.2 / Math.max(0.6, f)), y * d * 0.72, z * d * (0.8 + 0.2 / Math.max(0.6, f)));
  }
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  const merged = mergeVerts(g);
  merged.computeVertexNormals();
  return merged;
}
// a sea stack: a column of jointed rock, many-sided and uneven, a little narrower at the top, a broken crown
function stackGeometry(seed) {
  const r = mulberry32(seed), seg = 9, rings = 10, pos = [], idx = [];
  const rad = Array.from({ length: seg }, () => 0.72 + r() * 0.45);
  for (let j = 0; j <= rings; j++) {
    const v = j / rings, y = -1 + 2 * v, taper = 1 - 0.22 * v - (j === rings ? 0.08 : 0);
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * TAU + (r() - 0.5) * 0.18, rr = rad[k] * taper * (0.88 + 0.24 * r());
      pos.push(Math.cos(a) * rr, y + (j === rings ? (r() - 0.5) * 0.12 : 0), Math.sin(a) * rr);
    }
  }
  for (let j = 0; j < rings; j++) for (let k = 0; k < seg; k++) {
    const a = j * seg + k, b = j * seg + ((k + 1) % seg), c = a + seg, d = b + seg;
    idx.push(a, c, b, b, c, d);
  }
  const top = pos.length / 3; pos.push((r() - 0.5) * 0.2, 1.1, (r() - 0.5) * 0.2);
  for (let k = 0; k < seg; k++) idx.push(rings * seg + k, top, rings * seg + ((k + 1) % seg));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function mergeVerts(g) {
  const p = g.attributes.position, map = new Map(), pos = [], idx = [];
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    let j = map.get(k);
    if (j === undefined) { j = pos.length / 3; map.set(k, j); pos.push(p.getX(i), p.getY(i), p.getZ(i)); }
    idx.push(j);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setIndex(idx);
  return out;
}

// rocks shade by their height above the sea: weed and wet black at the waterline, barnacle-pale just above, then
// dry grey with lichen; tops of the stacks splashed white
function shoreRockMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92, flatShading: false });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, layerUniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRW; varying vec3 vRN;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        { vec4 wp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            wp = instanceMatrix * wp;
          #endif
          wp = modelMatrix * wp; vRW = wp.xyz;
          vRN = normalize(mat3(modelMatrix) * (
          #ifdef USE_INSTANCING
            mat3(instanceMatrix) *
          #endif
            objectNormal)); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vRW; varying vec3 vRN; vec3 sD; ${GLSL_LAYERS}
        float rh(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        float rn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(rh(i), rh(i + vec3(1,0,0)), f.x), mix(rh(i + vec3(0,1,0)), rh(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(rh(i + vec3(0,0,1)), rh(i + vec3(1,0,1)), f.x), mix(rh(i + vec3(0,1,1)), rh(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float n = rn(vRW * 1.3) * 0.6 + rn(vRW * 4.1) * 0.4, y = vRW.y;
          vec3 dry = mix(vec3(0.25,0.245,0.23), vec3(0.4,0.385,0.35), n);
          dry = mix(dry, vec3(0.58,0.42,0.16), smoothstep(0.72, 0.85, rn(vRW * 0.9 + 7.0)) * smoothstep(0.2, 0.8, vRN.y) * 0.45);   // orange lichen
          vec3 c = dry;
          c = mix(c, vec3(0.62,0.6,0.55), smoothstep(1.6, 1.0, y) * smoothstep(0.35, 0.75, n) * 0.6);                              // barnacle band
          c = mix(c, vec3(0.12,0.115,0.1), smoothstep(1.2, 0.4, y));                                                                 // wet
          c = mix(c, vec3(0.16,0.14,0.07), smoothstep(0.7, 0.1, y) * smoothstep(0.3, 0.6, n));                                       // wrack weed
          c = mix(c, vec3(0.86,0.85,0.8), smoothstep(0.55, 0.9, vRN.y) * smoothstep(6.0, 9.0, y) * smoothstep(0.4, 0.7, rn(vRW * 2.0)) * 0.8);  // guano on the stack tops
          vec3 d1, d2, rN = normalize(vRN), k1 = layTri(2, vRW * 0.33, rN, d1), k2 = layTri(2, vRW * 0.09 + 0.2, rN, d2);
          sD = d1 * 0.9 + d2 * 0.8; diffuseColor.rgb *= c * mix(1.0, dot(k1 * k2, vec3(0.333)), 0.9) * 1.1;
        }`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(vRN) + sD, 0.0)).xyz);')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.35, smoothstep(1.0, 0.3, vRW.y));`);
  };
  m.customProgramCacheKey = () => 'shore-rock';
  return m;
}

export class Shore {
  constructor(scene, terrain, colliders) {
    this.terrain = terrain;
    const group = this.group = new THREE.Group(); group.name = 'shore';
    scene.add(group);
    const H = (x, z) => terrain.height(x, z), rnd = mulberry32(4407);
    const rockGeos = [0, 1, 2, 3].map((k) => rockGeometry(11 + k * 7.3));
    const rockMat = shoreRockMaterial();
    const rocks = [[], [], [], []];
    const addRock = (x, z, s, sy, yaw, sink, collide = true) => {
      const g = H(x, z);
      const y = g > -1 ? Math.min(g, WATER_LEVEL + 2.5) - s * sy * 0.72 * sink : -0.2 - rnd() * 0.5;
      rocks[Math.floor(rnd() * 4)].push({ x, y, z, s, sy, yaw });
      if (collide && s > 0.7) colliders.addCircle(x, z, s * 0.85, 'rock', y - 2, y + s * sy * 1.4);
    };
    // the cliff feet: heaps of fallen blocks, half in the water; beaches get the odd outcrop at their ends
    const N = 1500;
    for (let i = 0; i < N; i++) {
      const th = (i / N) * TAU + (rnd() - 0.5) * 0.002, k = cliffAt(th), R = coastR(th);
      const p = k > 0.55 ? 0.55 : k > 0.3 ? 0.18 : 0.025;
      if (rnd() > p) continue;
      const n = 1 + Math.floor(rnd() * (k > 0.55 ? 3 : 2));
      for (let j = 0; j < n; j++) {
        const r = R + (k > 0.55 ? -1 + rnd() * 7 : (rnd() - 0.3) * 5), [x, z] = at(th + (rnd() - 0.5) * 0.004, r);
        if (H(x, z) > WATER_LEVEL + 3.5) continue;           // not up on the grass
        const s = (k > 0.55 ? 0.8 + rnd() * 2.6 : 0.5 + rnd() * 1.3) * (rnd() < 0.08 ? 1.8 : 1);
        addRock(x, z, s, 0.7 + rnd() * 0.5, rnd() * TAU, 0.3 + rnd() * 0.3);
      }
    }
    // sea stacks off the lighthouse headland
    this.stacks = [];
    const thL = Math.atan2(LIGHTHOUSE.x - PLAY_CENTER.x, -(LIGHTHOUSE.z - PLAY_CENTER.z));
    for (const [dth, dr, h, w] of [[-0.05, 26, 15, 4.2], [0.035, 38, 10, 3.2], [0.09, 22, 7, 2.6], [-0.11, 34, 5, 2.2]]) {
      const th = thL + dth, [x, z] = at(th, coastR(th) + dr), base = Math.min(H(x, z), -2);
      const col = new THREE.Mesh(stackGeometry(31 + this.stacks.length * 17), rockMat);
      col.position.set(x, (base + h) / 2, z); col.scale.set(w, (h - base) / 2, w * (0.8 + rnd() * 0.3)); col.rotation.y = rnd() * TAU;
      col.castShadow = true; col.receiveShadow = true; group.add(col);
      // a skirt of fallen blocks round its foot
      for (let k = 0; k < 6; k++) { const a = rnd() * TAU, d = w * (1.1 + rnd() * 0.5); addRock(x + Math.cos(a) * d, z + Math.sin(a) * d, 0.8 + rnd() * 1.4, 0.8, rnd() * TAU, 0.5, false); }
      colliders.addCircle(x, z, w * 0.95, 'stack', base - 2, base + h + 4);
      this.stacks.push({ x, z, top: h - 0.3, w });
    }
    for (let k = 0; k < 4; k++) {
      if (!rocks[k].length) continue;
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
      // by stretches of the coast, so that only those in view (or near enough to shade it) are drawn
      const parts = Array.from({ length: 14 }, () => []);
      rocks[k].forEach((r) => { e.set((rnd() - 0.5) * 0.3, r.yaw, (rnd() - 0.5) * 0.3); q.setFromEuler(e); m4.compose(new THREE.Vector3(r.x, r.y, r.z), q, new THREE.Vector3(r.s * (0.9 + rnd() * 0.3), r.s * r.sy, r.s)); parts[Math.min(13, Math.floor((Math.atan2(r.z - PLAY_CENTER.z, r.x - PLAY_CENTER.x) / (2 * Math.PI) + 0.5) * 14))].push(m4.clone()); });
      for (const l of parts) {
        if (!l.length) continue;
        const im = new THREE.InstancedMesh(rockGeos[k], rockMat, l.length); l.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); group.add(im);
      }
    }
    this.rockCount = rocks.reduce((a, b) => a + b.length, 0);
    this.makeDriftwood(rnd, colliders);
    this.makeCove(colliders);
    this.makeGulls(rnd);
  }

  // where along a beach bearing the sand stands at height h (searching in from the sea)
  beachAt(th, h) {
    const R = coastR(th);
    for (let r = R + 6; r > R - 40; r -= 0.5) { const [x, z] = at(th, r); if (this.terrain.height(x, z) >= h) return [x, z, r]; }
    return null;
  }

  makeDriftwood(rnd, colliders) {
    // a bleached branch: a bent tube with a fork, a few variants
    const bark = new THREE.MeshStandardMaterial({ color: '#8c8273', roughness: 0.95 });
    const variant = (seed) => {
      const r2 = mulberry32(seed), parts = [];
      const limb = (x0, y0, z0, dir, len, rad, depth) => {
        const pts = [];
        let x = x0, y = y0, z = z0, a = dir;
        for (let i = 0; i <= 6; i++) { pts.push(new THREE.Vector3(x, y, z)); a += (r2() - 0.5) * 0.4; x += Math.cos(a) * len / 6; z += Math.sin(a) * len / 6; y += (r2() - 0.5) * 0.04; }
        const curve = new THREE.CatmullRomCurve3(pts);
        const g = new THREE.TubeGeometry(curve, 10, rad, 7, false);
        // taper toward the tip
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const seg = Math.floor(i / 8) / 10, c = curve.getPointAt(Math.min(1, seg));
          const k = 1 - seg * 0.65; p.setXYZ(i, c.x + (p.getX(i) - c.x) * k, c.y + (p.getY(i) - c.y) * k, c.z + (p.getZ(i) - c.z) * k);
        }
        g.computeVertexNormals(); parts.push(g);
        if (depth < 1) { const t = 0.4 + r2() * 0.3, q = curve.getPointAt(t); limb(q.x, q.y, q.z, a + (r2() < 0.5 ? -1 : 1) * (0.5 + r2() * 0.4), len * 0.45, rad * 0.55, depth + 1); }
      };
      limb(0, 0, 0, 0, 1, 0.06, 0);
      return mergeGeos(parts);
    };
    const geos = [variant(3), variant(8), variant(21)];
    const lists = [[], [], []];
    for (let i = 0; i < 900; i++) {
      const th = rnd() * TAU;
      if (cliffAt(th) > 0.3) continue;
      const hit = this.beachAt(th, 1.2 + rnd() * 0.5); if (!hit) continue;
      const [x, z] = hit, len = 1.2 + rnd() * 3.5;
      lists[Math.floor(rnd() * 3)].push({ x, z, y: this.terrain.height(x, z) + 0.02, len, yaw: rnd() * TAU, rad: 0.8 + rnd() * 1.4 });
      if (lists.reduce((a, b) => a + b.length, 0) > 70) break;
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    lists.forEach((L, k) => {
      if (!L.length) return;
      const im = new THREE.InstancedMesh(geos[k], bark, L.length);
      L.forEach((d, i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), d.yaw); m4.compose(new THREE.Vector3(d.x, d.y, d.z), q, new THREE.Vector3(d.len, d.rad, d.rad + d.len * 0.25)); im.setMatrixAt(i, m4); });
      im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere();
      this.group.add(im);
    });
    this.driftCount = lists.reduce((a, b) => a + b.length, 0);
  }

  // the south cove: a clinker-built rowing boat drawn up and heeled over, oars across it, the net on its rack,
  // glass and cork floats, a mooring post with its rope
  makeCove(colliders) {
    const H = (x, z) => this.terrain.height(x, z);
    const thC = Math.atan2(COVE.x - PLAY_CENTER.x, -(COVE.z - PLAY_CENTER.z));
    const hit = this.beachAt(thC + 0.03, 1.5); if (!hit) return;
    const [bx, bz] = hit;
    const seaward = Math.atan2(Math.sin(thC), -Math.cos(thC));     // yaw that faces out to sea
    const g = new THREE.Group(); g.position.set(bx, H(bx, bz), bz); g.rotation.y = seaward + 0.5;
    this.group.add(g);
    const paint = new THREE.MeshStandardMaterial({ color: '#2f5560', roughness: 0.7, side: THREE.DoubleSide });
    const inside = new THREE.MeshStandardMaterial({ color: '#8f7a5c', roughness: 0.85, side: THREE.DoubleSide });
    const wood = new THREE.MeshStandardMaterial({ color: '#6b5139', roughness: 0.85 });
    const rope = new THREE.MeshStandardMaterial({ color: '#a8916a', roughness: 1 });
    // the hull: lofted from a half-section that narrows to stem and transom, in strakes
    const L = 4.4, Bm = 0.78, D = 0.62, NS = 20, NR = 8;
    const pos = [], idx = [], col = [];
    for (let i = 0; i <= NS; i++) {
      const u = i / NS, x = (u - 0.5) * L;
      // fine at the stem, full amidships, a broad transom at the stern
      const beam = Bm * (u < 0.55 ? Math.pow(Math.sin((Math.PI * u) / 1.1), 0.6) : 1 - 0.45 * Math.pow((u - 0.55) / 0.45, 2));
      const sheer = D + 0.18 * Math.pow(Math.abs(u - 0.45) * 2, 2);
      for (let j = 0; j <= NR; j++) {
        const v = j / NR, a = v * Math.PI;              // round the bilge from one gunwale to the other
        const strake = Math.floor(v * 10) / 10, sv = v * 0.25 + strake * 0.75;    // clinker steps
        const yy = -Math.sin(a) * (sheer * 0.9) + sheer;
        pos.push(x, Math.max(0.02, yy * (1 - 0.03 * (v - sv))), -Math.cos(a) * beam * (1 + 0.02 * Math.sin(v * 31)));
        col.push(1, 1, 1);
      }
    }
    for (let i = 0; i < NS; i++) for (let j = 0; j < NR; j++) { const a = i * (NR + 1) + j, b = a + NR + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const hull = new THREE.BufferGeometry();
    hull.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hull.setIndex(idx); hull.computeVertexNormals();
    const boat = new THREE.Group();
    const outer = new THREE.Mesh(hull, paint); outer.castShadow = true; outer.receiveShadow = true;
    const inner = new THREE.Mesh(hull, inside); inner.scale.set(0.98, 0.97, 0.95); inner.position.y = 0.03; inner.receiveShadow = true;
    boat.add(outer, inner);
    const plank = (w, h, d, x, y, z, m = wood) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; boat.add(o); return o; };
    plank(0.22, 0.04, Bm * 1.85, -0.3, 0.5, 0); plank(0.22, 0.04, Bm * 1.6, 0.9, 0.52, 0);           // thwarts
    plank(0.05, 0.6, Bm * 1.1, L / 2 - 0.03, 0.4, 0, paint);                                       // transom
    // oars laid across the thwarts
    for (const s of [-1, 1]) {
      const oar = new THREE.Group();
      const loom = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 2.4, 6), wood); loom.rotation.z = Math.PI / 2;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.012, 0.13), wood); blade.position.x = 1.35;
      oar.add(loom, blade); oar.position.set(0.3, 0.6, s * 0.18); oar.rotation.y = s * 0.12; boat.add(oar);
    }
    boat.rotation.x = 0.16; boat.position.y = -0.05;     // heeled over on the sand
    g.add(boat);
    colliders.addBox(bx, bz, L / 2, Bm + 0.1, seaward + 0.5, 'boat', g.position.y - 1, g.position.y + 1.1);
    // the net rack: two posts and a pole, the net hanging in a deep curve with its floats
    const rack = new THREE.Group();
    const rx = bx, rz = bz;
    const off = new THREE.Vector3(-3.2, 0, 3.4).applyAxisAngle(new THREE.Vector3(0, 1, 0), seaward + 0.5);
    rack.position.set(rx + off.x, H(rx + off.x, rz + off.z), rz + off.z); rack.rotation.y = seaward + 0.5;
    for (const x of [-1.6, 1.6]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.1, 6), wood); p.position.set(x, 1.0, 0); p.castShadow = true; rack.add(p); colliders.addCircle(rack.position.x + Math.cos(-rack.rotation.y) * x, rack.position.z + Math.sin(-rack.rotation.y) * x, 0.15, 'post'); }
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.6, 6), wood); pole.rotation.z = Math.PI / 2; pole.position.y = 2.0; rack.add(pole);
    const netTex = (() => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d');
      c.strokeStyle = '#ffffff'; c.lineWidth = 2.5;
      for (let i = 0; i <= 64; i += 8) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 32, 64); c.stroke(); c.beginPath(); c.moveTo(i, 0); c.lineTo(i - 32, 64); c.stroke(); c.beginPath(); c.moveTo(i + 64, 0); c.lineTo(i + 32, 64); c.stroke(); c.beginPath(); c.moveTo(i - 64, 0); c.lineTo(i - 32, 64); c.stroke(); }
      const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 2.4); return t;
    })();
    const netG = new THREE.PlaneGeometry(3.4, 1.9, 24, 12), np = netG.attributes.position;
    for (let i = 0; i < np.count; i++) { const x = np.getX(i), y = np.getY(i), u = x / 1.7; np.setXYZ(i, x, y + 1.05 - (1 - y / 0.95) * 0.0, -Math.max(0, 0.95 - y) * 0.08 * Math.sin(x * 3) + (1 - u * u) * (0.95 - y) * 0.06); }
    netG.computeVertexNormals();
    const net = new THREE.Mesh(netG, new THREE.MeshStandardMaterial({ map: netTex, alphaMap: netTex, alphaTest: 0.35, transparent: false, color: '#6b6352', side: THREE.DoubleSide, roughness: 1 }));
    net.position.y = 0.0; rack.add(net);
    const cork = new THREE.MeshStandardMaterial({ color: '#c0763c', roughness: 0.8 });
    for (let k = 0; k < 7; k++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), cork); f.scale.set(1, 0.7, 1); f.position.set(-1.5 + k * 0.5, 1.95, 0.02); rack.add(f); }
    this.group.add(rack);
    colliders.addBox(rack.position.x, rack.position.z, 1.6, 0.06, rack.rotation.y, 'net', rack.position.y - 1, rack.position.y + 2.1);
    this.net = net;
    // glass floats in the sand and a heap of rope; the mooring post nearer the water
    const glass = new THREE.MeshStandardMaterial({ color: '#4f8f7c', roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.8 });
    for (let k = 0; k < 4; k++) {
      const o = new THREE.Vector3(1.6 + k * 0.45, 0, -1.4 + (k % 2) * 0.4).applyAxisAngle(new THREE.Vector3(0, 1, 0), seaward + 0.5);
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), glass); const fx = bx + o.x, fz = bz + o.z;
      fl.position.set(fx, H(fx, fz) + 0.12, fz); fl.castShadow = true; this.group.add(fl); (this.floats ||= []).push(fl);
    }
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.05, 6, 18), rope); coil.rotation.x = Math.PI / 2;
    const co = new THREE.Vector3(-1.2, 0, -1.3).applyAxisAngle(new THREE.Vector3(0, 1, 0), seaward + 0.5);
    coil.position.set(bx + co.x, H(bx + co.x, bz + co.z) + 0.05, bz + co.z); this.group.add(coil);
    const mh = this.beachAt(thC + 0.03, 0.5);
    if (mh) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.6, 7), wood);
      post.position.set(mh[0], H(mh[0], mh[1]) + 0.55, mh[1]); post.rotation.z = 0.08; post.castShadow = true; this.group.add(post);
      colliders.addCircle(mh[0], mh[1], 0.2, 'post');
      // the painter from the boat's bow to the post, sagging
      const bow = new THREE.Vector3(-L / 2, 0.55, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), seaward + 0.5).add(g.position);
      const top = post.position.clone().add(new THREE.Vector3(0, 0.6, 0));
      const mid = bow.clone().lerp(top, 0.5); mid.y = Math.min(bow.y, top.y) - 0.35;
      const line = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(bow, mid, top), 16, 0.018, 4), rope);
      this.group.add(line);
    }
    this.cove = { boat: g, seat: new THREE.Vector3(bx, H(bx, bz) + 0.55, bz), seaward };
    // somewhere to sit: the boat's gunwale, looking out
    const sd = new THREE.Vector3(0.3, 0, -0.95).applyAxisAngle(new THREE.Vector3(0, 1, 0), seaward + 0.5);
    const seat = new THREE.Vector3(bx + 0.24, H(bx + 0.24, bz + 0.84) + 0.51, bz + 0.84);      // (measured on the hull: its seaward side)
    const fx = Math.sin(seaward), fz = Math.cos(seaward);
    this.spots = {
      boat: { seat, facing: seaward, approach: new THREE.Vector3(seat.x + fx * 0.7, H(seat.x + fx * 0.7, seat.z + fz * 0.7), seat.z + fz * 0.7),
        shot: { pos: new THREE.Vector3(seat.x - fx * 4.5 + fz * 2.2, seat.y + 1.6, seat.z - fz * 4.5 - fx * 2.2), look: new THREE.Vector3(seat.x + fx * 30, WATER_LEVEL + 1, seat.z + fz * 30), fov: 52 } },
    };
  }

  // gulls: a body, two jointed wings; most wheel on the wind over the headland and the cove, a few stand on rocks
  makeGulls(rnd) {
    const white = new THREE.MeshStandardMaterial({ color: '#eceae4', roughness: 0.8, side: THREE.DoubleSide });
    const grey = new THREE.MeshStandardMaterial({ color: '#9aa0a4', roughness: 0.8, side: THREE.DoubleSide });
    const dark = new THREE.MeshStandardMaterial({ color: '#222426', roughness: 0.8, side: THREE.DoubleSide });
    const beak = new THREE.MeshStandardMaterial({ color: '#e2b23a', roughness: 0.6 });
    const bodyG = new THREE.SphereGeometry(0.12, 10, 8); bodyG.scale(1, 0.9, 2.6);
    const headG = new THREE.SphereGeometry(0.075, 8, 6);
    const beakG = new THREE.ConeGeometry(0.018, 0.08, 5); beakG.rotateX(Math.PI / 2);
    const tailG = new THREE.PlaneGeometry(0.14, 0.14); tailG.rotateX(-Math.PI / 2);
    const wingIn = new THREE.BufferGeometry(), wingOut = new THREE.BufferGeometry();
    wingIn.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.1, 0.42, 0, -0.06, 0.42, 0, 0.12, 0, 0, 0.16], 3)); wingIn.setIndex([0, 1, 2, 0, 2, 3]); wingIn.computeVertexNormals();
    wingOut.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.06, 0.5, 0, 0.02, 0.45, 0, 0.1, 0, 0, 0.12], 3)); wingOut.setIndex([0, 1, 2, 0, 2, 3]); wingOut.computeVertexNormals();
    const make = () => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(bodyG, white); g.add(body);
      const head = new THREE.Mesh(headG, white); head.position.set(0, 0.07, 0.3); g.add(head);
      const bk = new THREE.Mesh(beakG, beak); bk.position.set(0, 0.06, 0.4); g.add(bk);
      const tail = new THREE.Mesh(tailG, white); tail.position.set(0, 0, -0.36); g.add(tail);
      const wings = [];
      for (const s of [-1, 1]) {
        const root = new THREE.Group(); root.position.set(s * 0.08, 0.04, 0.02); root.scale.x = s;
        const inner = new THREE.Mesh(wingIn, grey); root.add(inner);
        const elbow = new THREE.Group(); elbow.position.x = 0.42; root.add(elbow);
        const outer = new THREE.Mesh(wingOut, grey); elbow.add(outer);
        const tip = new THREE.Mesh(wingOut, dark); tip.scale.set(0.35, 1, 0.9); tip.position.x = 0.33; elbow.add(tip);
        g.add(root); wings.push({ root, elbow });
      }
      g.userData.wings = wings;
      return g;
    };
    this.gulls = [];
    const thL = Math.atan2(LIGHTHOUSE.x - PLAY_CENTER.x, -(LIGHTHOUSE.z - PLAY_CENTER.z)), thC = Math.atan2(COVE.x - PLAY_CENTER.x, -(COVE.z - PLAY_CENTER.z));
    const centres = [[...at(thL, coastR(thL) + 10), 34], [...at(thC, coastR(thC) + 25), 18], [...at(1.95, coastR(1.95) + 15), 14]];
    for (let k = 0; k < 11; k++) {
      const g = make(), c = centres[k % 3];
      g.userData.fly = { cx: c[0], cz: c[1], r: 18 + rnd() * 30, h: c[2] + rnd() * 14, w: (0.12 + rnd() * 0.1) * (rnd() < 0.5 ? -1 : 1), a: rnd() * TAU, ph: rnd() * 10, bob: rnd() * TAU };
      this.group.add(g); this.gulls.push(g);
    }
    // standing on the stacks
    for (const st of this.stacks.slice(0, 3)) for (let k = 0; k < 2; k++) {
      const g = make(); const a = rnd() * TAU, d = rnd() * st.w * 0.4;
      g.position.set(st.x + Math.cos(a) * d, st.top + 0.12, st.z + Math.sin(a) * d); g.rotation.y = rnd() * TAU;
      for (const w of g.userData.wings) { w.root.rotation.z = -1.35; w.root.rotation.y = 0.25; w.elbow.rotation.z = 2.6; }
      g.userData.stand = { ph: rnd() * 10, y0: g.rotation.y };
      this.group.add(g); this.gulls.push(g);
    }
  }

  update(env, dt, camPos) {
    const t = env.elapsed;
    // gulls roost at night: the fliers drift down out of sight
    const day = 1 - env.nightFactor;
    for (const g of this.gulls) {
      const f = g.userData.fly, st = g.userData.stand;
      if (st) { g.rotation.y = st.y0 + Math.sin(t * 0.3 + st.ph) * 0.6; continue; }
      f.a += f.w * dt * (1 + 0.3 * Math.sin(t * 0.2 + f.ph));
      const r = f.r * (1 + 0.15 * Math.sin(t * 0.13 + f.ph));
      const x = f.cx + Math.cos(f.a) * r, z = f.cz + Math.sin(f.a) * r, y = f.h + 3 * Math.sin(t * 0.21 + f.bob) - (1 - day) * 60;
      g.visible = day > 0.05;
      const dx = -Math.sin(f.a) * Math.sign(f.w), dz = Math.cos(f.a) * Math.sign(f.w);
      g.position.set(x, y, z);
      g.rotation.set(0, Math.atan2(dx, dz), -Math.sign(f.w) * 0.35);
      // mostly gliding, now and then a few deep beats
      const beat = Math.max(0, Math.sin(t * 0.37 + f.ph * 3)) > 0.82 ? Math.sin(t * 9 + f.ph) : 0;
      for (const w of g.userData.wings) { w.root.rotation.z = 0.12 + beat * 0.55; w.elbow.rotation.z = -0.15 - beat * 0.35; }
    }
  }
}

function mergeGeos(gs) {
  const pos = [], nor = [], idx = [];
  for (const g of gs) {
    const o = pos.length / 3, p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); }
    for (const i of g.index.array) idx.push(i + o);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setIndex(idx);
  return out;
}
