// The old cedar wood on the way to the lighthouse (layout.js CEDAR_WOOD): a grove of giant cedars, forty and fifty
// metres tall, left standing for centuries. Fluted, buttressed trunks of stringy red bark, roots snaking over a moss
// floor, columnar crowns of dense foliage held high up, dead branch stubs below them; ferns, mossy fallen logs and
// boulders; sun shafts slanting down through gaps in the canopy. The greatest tree, beside the trail, is bound with
// a straw rope hung with paper streamers, a stone lantern at its foot.
// Everything is generated here (seeded), so it costs no download: one merged bark mesh, one instanced foliage mesh,
// instanced ferns, a handful of shafts.
import * as THREE from 'three';
import { mulberry32, fbm, noise2 } from '../core/noise.js';
import { CEDAR_WOOD as CW } from './layout.js';
import { patchCamFade } from './camfade.js';

const TAU = Math.PI * 2;
const sstep = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// the trees' feet, chosen once (forest.js keeps its spruces clear of them)
let SPOTS = null;
export function cedarSpots(terrain) {
  if (SPOTS) return SPOTS;
  const rnd = mulberry32(8117), out = [];
  // the great cedar first: near the middle, a few metres off the trail, so you meet it on the way
  let best = null;
  for (let k = 0; k < 400; k++) {
    const a = rnd() * TAU, r = rnd() * 26, x = CW.x + Math.cos(a) * r, z = CW.z + Math.sin(a) * r;
    const pd = terrain.pathDistAt(x, z);
    if (pd < 9 || pd > 13) continue;
    const score = r + Math.abs(pd - 10.5) * 3;
    if (!best || score < best.score) best = { x, z, score };
  }
  if (best) out.push({ x: best.x, z: best.z, great: true });
  for (let k = 0; k < 3000 && out.length < 24; k++) {
    const a = rnd() * TAU, r = Math.sqrt(rnd()) * CW.r * 0.82, x = CW.x + Math.cos(a) * r, z = CW.z + Math.sin(a) * r;
    if (terrain.pathDistAt(x, z) < 6.5) continue;
    if (out.some((s) => (s.x - x) ** 2 + (s.z - z) ** 2 < (s.great ? 17 : 12.5) ** 2)) continue;
    out.push({ x, z, great: false });
  }
  const r2 = mulberry32(331);
  for (const s of out) {
    s.R = s.great ? 2.25 : 1.05 + r2() * 0.65;                 // trunk radius at chest height
    s.H = s.great ? 54 : 38 + r2() * 13 + s.R * 3;
    s.lobes = 5 + Math.floor(r2() * 3);
    s.phase = r2() * TAU;
    s.lean = [(r2() - 0.5) * 0.9, (r2() - 0.5) * 0.9];
    s.seed = Math.floor(r2() * 1e6);
  }
  SPOTS = out;
  return out;
}

// bark: long stringy fibres of red-brown, peeling in strips, greyer where weathered
function barkTextures() {
  const W = 256, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), rnd = mulberry32(77);
  g.fillStyle = '#6e4b3a'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) {
    const x = rnd() * W, w = 1 + rnd() * 5, y0 = rnd() * H, len = 60 + rnd() * 380;
    const t = rnd(), c = t < 0.3 ? [148, 104, 80] : t < 0.6 ? [92, 60, 44] : t < 0.85 ? [60, 38, 28] : [150, 140, 128];
    g.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},${0.25 + rnd() * 0.5})`; g.lineWidth = w;
    g.beginPath(); g.moveTo(x, y0);
    let xx = x;
    for (let y = y0; y < y0 + len; y += 12) { xx += (rnd() - 0.5) * 2.2; g.lineTo(xx, y); }
    g.stroke();
    // wrap vertically so the strips tile
    if (y0 + len > H) { g.beginPath(); g.moveTo(x, y0 - H); for (let y = y0 - H; y < y0 + len - H; y += 12) g.lineTo(x, y); g.stroke(); }
  }
  // dark furrows between the strips
  for (let i = 0; i < 40; i++) {
    const x = rnd() * W; g.strokeStyle = `rgba(25,14,10,${0.35 + rnd() * 0.35})`; g.lineWidth = 1 + rnd() * 2.5;
    g.beginPath(); let xx = x; g.moveTo(x, 0); for (let y = 0; y <= H; y += 16) { xx += (rnd() - 0.5) * 3; g.lineTo(xx, y); } g.stroke();
  }
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 8;
  // the bump: the same strips, luminance only
  const bc = document.createElement('canvas'); bc.width = W; bc.height = H;
  const bg = bc.getContext('2d'); bg.filter = 'grayscale(1) contrast(1.6)'; bg.drawImage(cv, 0, 0);
  const bump = new THREE.CanvasTexture(bc); bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  return { map, bump };
}

// cedar foliage: two photo-scanned conifer boughs (work/tree_atlas.py), base at the bottom of the picture, tip at the top
function foliageTexture() {
  const t = new THREE.TextureLoader().load(import.meta.env.BASE_URL + 'textures/trees/fir.webp'); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// a fern frond: a tapering rachis with paired pinnae
function frondTexture() {
  const W = 128, H = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), rnd = mulberry32(42);
  g.strokeStyle = '#3c5a22'; g.lineWidth = 3; g.beginPath(); g.moveTo(W / 2, H); g.lineTo(W / 2, 4); g.stroke();
  for (let y = H - 14; y > 8; y -= 7) {
    const t = 1 - y / H, len = (W / 2 - 6) * Math.sin(Math.min(1, (1 - t) * 1.25) * Math.PI * 0.85) * (0.9 + rnd() * 0.1);
    for (const s of [-1, 1]) {
      const sh = 0.75 + rnd() * 0.3;
      g.fillStyle = `rgb(${(70 * sh) | 0},${(112 * sh) | 0},${(40 * sh) | 0})`;
      g.beginPath(); g.moveTo(W / 2, y);
      g.quadraticCurveTo(W / 2 + s * len * 0.5, y - 7, W / 2 + s * len, y - 10);
      g.quadraticCurveTo(W / 2 + s * len * 0.5, y + 1, W / 2, y + 3); g.fill();
    }
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// a mesh builder that keeps positions / normals / uvs / colours / indices together
class Geo {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  v(x, y, z, u, w, col) { this.p.push(x, y, z); this.n.push(0, 1, 0); this.uv.push(u, w); this.c.push(col[0], col[1], col[2]); return this.p.length / 3 - 1; }
  grid(rings, seg) {          // index a (rings+1)×(seg+1) block that was just pushed, starting at base
    const base = this.p.length / 3 - (rings + 1) * (seg + 1);
    for (let j = 0; j < rings; j++) for (let k = 0; k < seg; k++) {
      const a = base + j * (seg + 1) + k, b = a + seg + 1;
      this.i.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    g.computeVertexNormals();
    return g;
  }
}

const MOSS = [0.52, 0.78, 0.36], BARK = [1, 1, 1];
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export class CedarWood {
  constructor(scene, terrain, colliders, env) {
    this.terrain = terrain; this.env = env;
    const group = this.group = new THREE.Group(); group.name = 'cedar-wood';
    scene.add(group);
    const spots = this.trees = cedarSpots(terrain);
    const H = (x, z) => terrain.height(x, z);
    const { map, bump } = barkTextures();
    this.barkMat = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 2.2, vertexColors: true, roughness: 0.96 });
    const geo = new Geo();
    const tips = [];      // foliage clumps: position, size, tilt
    const stubs = [];

    for (const s of spots) {
      const rnd = mulberry32(s.seed);
      // the trunk stands in the lowest point round its foot, so no root floats over a hollow
      let gy = Infinity; for (let a = 0; a < TAU; a += TAU / 8) gy = Math.min(gy, H(s.x + Math.cos(a) * s.R * 1.8, s.z + Math.sin(a) * s.R * 1.8));
      s.y = gy;
      const SEG = s.great ? 44 : 26, RINGS = s.great ? 56 : 34;
      const crownBase = s.H * (s.great ? 0.42 : 0.5 + rnd() * 0.08);
      s.crownBase = crownBase;
      const radiusAt = (h, a) => {
        const t = Math.max(0, h) / s.H;      // the stem starts below ground: no negative powers
        let r = s.R * Math.max(0.06, 1 - 0.86 * Math.pow(t, 0.85)) * (1 + 0.12 * Math.exp(-h / 4));
        // buttresses: lobes that swell toward the ground and die away by ~4 m
        const lobe = Math.pow(Math.max(0, Math.cos(a * s.lobes + s.phase + 0.15 * Math.sin(a * 3))), 2.2);
        r *= 1 + (0.95 * lobe + 0.25) * Math.exp(-Math.max(0, h) / (s.great ? 2.4 : 1.6));
        // fluting and the bark's long ridges, twisting slowly up the stem
        r *= 1 + 0.035 * Math.sin(a * 23 + h * 0.18) + 0.02 * Math.sin(a * 57 - h * 0.11) + 0.05 * noise2(a * 2.1, h * 0.09 + s.seed % 97);
        return r;
      };
      const ox = (h) => s.lean[0] * Math.pow(h / s.H, 2) * 3, oz = (h) => s.lean[1] * Math.pow(h / s.H, 2) * 3;
      const circ = Math.max(2, Math.round((TAU * s.R) / 1.4));
      for (let j = 0; j <= RINGS; j++) {
        const tt = j / RINGS, h = -0.8 + Math.pow(tt, 1.6) * (s.H + 0.8);
        for (let k = 0; k <= SEG; k++) {
          const a = (k / SEG) * TAU, r = radiusAt(h, a);
          const x = s.x + Math.cos(a) * r + ox(h), z = s.z + Math.sin(a) * r + oz(h);
          // moss: on the cooler north side and climbing the buttresses, thinning with height
          const north = 0.5 + 0.5 * Math.sin(a + 0.4);      // +z is north-ish on the island
          const moss = Math.min(1, sstep(4.5, 0.2, h) * (0.35 + 0.65 * north) + sstep(9, 2, h) * north * 0.4) * 0.85;
          geo.v(x, s.y + h, z, (k / SEG) * circ, h / 2.6, mix3(BARK, MOSS, moss));
        }
      }
      geo.grid(RINGS, SEG);
      // roots: from the buttresses out over the ground, half buried, tapering, snaking
      const nRoots = s.lobes + (s.great ? 4 : 1);
      for (let rI = 0; rI < nRoots; rI++) {
        const a0 = rI < s.lobes ? (TAU * rI - s.phase) / s.lobes : rnd() * TAU;
        const len = s.R * (2.6 + rnd() * 2.8) * (s.great ? 1.3 : 1), r0 = s.R * (0.36 + rnd() * 0.12);
        const N = 16, RS = 8;
        let ang = a0, px = s.x + Math.cos(a0) * s.R * 0.9, pz = s.z + Math.sin(a0) * s.R * 0.9;
        const path = [];
        for (let i = 0; i <= N; i++) {
          const t = i / N;
          path.push({ x: px, z: pz, r: r0 * Math.pow(1 - t * 0.92, 1.3), ang });
          ang += (rnd() - 0.5) * 0.5; const st = len / N;
          px += Math.cos(ang) * st; pz += Math.sin(ang) * st;
        }
        for (let i = 0; i <= N; i++) {
          const q = path[i], t = i / N, gyq = H(q.x, q.z);
          const cy = Math.max(gyq - q.r * 0.45, s.y + 0.6 - t * 1.4) + (i === 0 ? 0.7 : 0);
          const tx = Math.cos(q.ang), tz = Math.sin(q.ang);
          for (let k = 0; k <= RS; k++) {
            const b = (k / RS) * TAU, c = Math.cos(b), sn = Math.sin(b);
            // a root is wider than tall
            const x = q.x - tz * c * q.r * 1.25, z = q.z + tx * c * q.r * 1.25, y = cy + sn * q.r * 0.8;
            geo.v(x, y, z, (k / RS) * 1.5, i * len / N / 2.6, mix3(BARK, MOSS, 0.35 + 0.5 * Math.max(0, sn)));
          }
        }
        geo.grid(N, RS);
      }
      // dead branch stubs below the crown, and short living limbs inside it carrying the foliage
      const nStub = s.great ? 8 : 4;
      for (let k = 0; k < nStub; k++) {
        const h = crownBase * (0.45 + rnd() * 0.5), a = rnd() * TAU;
        stubs.push({ s, h, a, len: 0.35 + rnd() * 0.9, r: s.R * (0.035 + rnd() * 0.03), up: -0.25 + rnd() * 0.3, ox: ox(h), oz: oz(h), dead: true, rr: radiusAt(h, a) });
      }
      const whorls = Math.floor((s.H - crownBase) / 1.5);
      for (let w = 0; w < whorls; w++) {
        const h = crownBase + (w + rnd() * 0.6) * 1.5, t = (h - crownBase) / (s.H - crownBase);
        const reach = (s.great ? 7.5 : 4.4 + s.R * 1.1) * Math.pow(1 - t, 0.75) * (0.75 + rnd() * 0.45) + 0.6;
        const n = 4 + Math.floor(rnd() * 4);
        for (let k = 0; k < n; k++) {
          const a = (k / n) * TAU + w * 2.4 + rnd() * 0.8;
          const len = reach * (0.7 + rnd() * 0.4), up = 0.35 + 0.4 * t + rnd() * 0.2;
          if (t < 0.85) stubs.push({ s, h, a, len: len * 0.8, r: s.R * 0.09 * (1 - t * 0.7), up, ox: ox(h), oz: oz(h), dead: false, rr: radiusAt(h, a) * 0.8 });
          // foliage clumps along the outer half of the limb, the biggest at its tip
          const bx = s.x + ox(h), bz = s.z + oz(h);
          for (const f of [0.35, 0.55, 0.8, 1.0]) {
            if (f < 0.5 && rnd() < 0.4) continue;
            const L = len * f, py = s.y + h + L * up * 0.6 - (f === 1 ? 0.3 : 0);
            tips.push({ x: bx + Math.cos(a) * L, y: py, z: bz + Math.sin(a) * L, size: (2.7 + rnd() * 1.6) * (s.great ? 1.25 : 1) * (0.65 + 0.35 * (1 - t)) * (f === 1 ? 1.1 : 0.85), a, tilt: (rnd() - 0.5) * 0.5 });
          }
        }
      }
      // the leader: a tight spire of clumps
      for (let k = 0; k < 6; k++) tips.push({ x: s.x + ox(s.H) + (rnd() - 0.5) * 0.6, y: s.y + s.H - 3.5 + k * 0.9, z: s.z + oz(s.H) + (rnd() - 0.5) * 0.6, size: 2.4 - k * 0.3, a: rnd() * TAU, tilt: 0 });
      // the trunk blocks; the buttresses mostly do too
      colliders.addCircle(s.x, s.z, s.R * 1.45, 'cedar', s.y - 2, s.y + s.H);
      for (let k = 0; k < s.lobes; k++) {
        const a = (TAU * k - s.phase) / s.lobes;
        colliders.addCircle(s.x + Math.cos(a) * s.R * 1.6, s.z + Math.sin(a) * s.R * 1.6, s.R * 0.45, 'cedar', s.y - 2, s.y + 3);
      }
    }
    // limbs: thin tapering tubes
    for (const b of stubs) {
      const { s } = b, RS = 6, N = b.dead ? 2 : 4;
      const ca = Math.cos(b.a), sa = Math.sin(b.a);
      for (let i = 0; i <= N; i++) {
        const t = i / N, L = (b.rr * 0.85) + b.len * t;
        const cx = s.x + b.ox + ca * L, cz = s.z + b.oz + sa * L, cy = s.y + b.h + b.len * t * b.up - (b.dead ? 0 : b.len * t * t * 0.25);
        const r = b.r * (1 - t * (b.dead ? 0.5 : 0.8));
        for (let k = 0; k <= RS; k++) {
          const q = (k / RS) * TAU, c = Math.cos(q), sn = Math.sin(q);
          geo.v(cx - sa * c * r, cy + sn * r, cz + ca * c * r, (k / RS) * 0.5, t * b.len / 2.6, b.dead ? [0.82, 0.78, 0.74] : BARK);
        }
      }
      geo.grid(N, RS);
    }
    this.trunks = new THREE.Mesh(geo.build(), this.barkMat);
    this.trunks.castShadow = true; this.trunks.receiveShadow = true;
    group.add(this.trunks);
    this.makeFoliage(tips);
    this.makeShrine(spots.find((s) => s.great), colliders);
    this.makeFloor(colliders);
    this.makeShafts();
    this.tipCount = tips.length;
  }

  makeFoliage(tips) {
    // a clump is a tuft of boughs fanned out from the end of a limb: they reach out, sag, and lift at the tip
    const pos = [], nor = [], uv = [], idx = [], shade = [], S = 3, V3 = THREE.Vector3;
    const bough = (yaw, pitch, roll, len, w, half, from) => {
      const f = new V3(Math.cos(yaw), 0, Math.sin(yaw)), side = new V3(-f.z, 0, f.x).applyAxisAngle(f, roll), o = pos.length / 3; let x = from, y = 0, a = pitch;
      for (let i = 0; i <= S; i++) {
        const t = i / S; const n = new V3().crossVectors(side, new V3(f.x * Math.cos(a), Math.sin(a), f.z * Math.cos(a))); if (n.y < 0) n.negate();
        for (const k of [-0.5, 0.5]) {
          const P = new V3(f.x * x, y, f.z * x).addScaledVector(side, k * w); pos.push(P.x, P.y, P.z);
          const N = n.clone().multiplyScalar(0.75).add(new V3(P.x, P.y * 0.6 + 0.35, P.z).normalize()).normalize(); nor.push(N.x, N.y, N.z);
          uv.push(half * 0.5 + (k + 0.5) * 0.48 + 0.01, 0.13 + t * 0.86); const d = 0.34 + 0.66 * Math.min(1, Math.max(0, x) * 1.7 + 0.12 * t); shade.push(d, d, d);
        }
        x += (Math.cos(a) * len) / S; y += (Math.sin(a) * len) / S; a += i < 1 ? -0.42 : 0.34;
      }
      for (let i = 0; i < S; i++) { const b = o + i * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
    };
    [[0, 0.05, 0.25, 0.92, 0.52], [0.75, -0.02, -0.5, 0.80, 0.48], [-0.8, 0.0, 0.55, 0.82, 0.48], [1.65, 0.12, 0.35, 0.62, 0.42], [-1.6, 0.1, -0.3, 0.64, 0.42], [0.3, 0.62, 1.1, 0.62, 0.42], [-0.35, -0.55, -0.9, 0.66, 0.44], [3.0, 0.25, 0.2, 0.46, 0.38]].forEach(([a, b, c, l, w], i) => bough(a, b, c, l, w, i % 2, -0.12));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
    g.setIndex(idx);
    this.uTime = { value: 0 }; this.uWind = { value: 0.5 };
    const mat = new THREE.MeshStandardMaterial({ map: foliageTexture(), vertexColors: true, alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.86, color: '#6f7f5c' });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = this.uTime; sh.uniforms.uWind = this.uWind;
      sh.vertexShader = 'uniform float uTime, uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float ph = ip.x * 0.21 + ip.z * 0.17;
          float sway = (0.25 + uWind) * (0.04 + 0.002 * ip.y);
          transformed.x += sin(uTime * 0.9 + ph) * sway * (0.5 + position.y);
          transformed.z += cos(uTime * 0.7 + ph * 1.3) * sway * 0.6 * (0.5 + position.y);
        }`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        { vec2 ts = vMapUv * 1024.0, tx = dFdx(ts), ty = dFdy(ts); diffuseColor.a *= 1.0 + 0.13 * max(0.0, 0.5 * log2(max(dot(tx, tx), dot(ty, ty)))); }      // full crowns in the distance`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          {   // light through the needles when looking toward the sun
            float back = max(dot(-normalize(vViewPosition), directionalLights[0].direction), 0.0);
            reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * pow(back, 5.0) * 0.2; reflectedLight.directSpecular *= 0.2; reflectedLight.indirectSpecular *= 0.5;
          }
        #endif`);
      patchCamFade(sh);
    };
    mat.customProgramCacheKey = () => 'cedar-boughs-cf';
    const im = new THREE.InstancedMesh(g, mat, tips.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3();
    const col = new THREE.Color();
    const rnd = mulberry32(919);
    tips.forEach((t, i) => {
      e.set(t.tilt, -t.a, t.tilt * 0.6 - 0.08, 'YXZ'); q.setFromEuler(e); sc.setScalar(t.size * 1.08);
      m4.compose(new THREE.Vector3(t.x, t.y, t.z), q, sc); im.setMatrixAt(i, m4);
      col.setRGB(0.62 + rnd() * 0.3, 0.74 + rnd() * 0.26, 0.62 + rnd() * 0.2).multiplyScalar(0.72 + rnd() * 0.3); im.setColorAt(i, col);
    });
    im.castShadow = true; im.receiveShadow = true;
    im.computeBoundingSphere();
    this.group.add(im);
    this.foliage = im;
  }

  // the great cedar: a thick twisted straw rope round it at head height, zigzag paper streamers hanging from it, a
  // stone lantern and a low bamboo fence where the path comes closest
  makeShrine(s, colliders) {
    if (!s) return;
    this.great = s;
    const H = (x, z) => this.terrain.height(x, z);
    const hRope = 2.9, N = 120;
    const rad = (a) => {   // the trunk's radius at rope height (same profile as above, without noise)
      const lobe = Math.pow(Math.max(0, Math.cos(a * s.lobes + s.phase + 0.15 * Math.sin(a * 3))), 2.2);
      return s.R * (1 - 0.86 * Math.pow(hRope / s.H, 0.85)) * (1 + 0.12 * Math.exp(-hRope / 4)) * (1 + (0.95 * lobe + 0.25) * Math.exp(-hRope / 2.4)) * 1.06 + 0.12;
    };
    const geo = new Geo();
    // two strands twisted round each other
    for (const off of [0, Math.PI]) {
      const RS = 8;
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * TAU, r = rad(a), tw = a * 18 + off;
        const cx = s.x + Math.cos(a) * (r + Math.cos(tw) * 0.07), cz = s.z + Math.sin(a) * (r + Math.cos(tw) * 0.07), cy = s.y + hRope + Math.sin(tw) * 0.07;
        for (let k = 0; k <= RS; k++) {
          const q = (k / RS) * TAU, rr = 0.085;
          geo.v(cx + Math.cos(a) * Math.cos(q) * rr, cy + Math.sin(q) * rr, cz + Math.sin(a) * Math.cos(q) * rr, k / RS, i / 8, [1, 1, 1]);
        }
      }
      geo.grid(N, RS);
    }
    const ropeMat = new THREE.MeshStandardMaterial({ color: '#b39a62', roughness: 1, map: this.barkMat.map });
    const rope = new THREE.Mesh(geo.build(), ropeMat); rope.castShadow = true;
    this.group.add(rope);
    // shide: four zigzag paper strips at the quarter points facing the path, and straw tassels between
    const paper = new THREE.MeshStandardMaterial({ color: '#f4f1e8', roughness: 0.8, side: THREE.DoubleSide });
    const zig = new THREE.BufferGeometry();
    { const p = [], w = 0.09; const steps = [[0, 0], [0.12, 0.14], [0, 0.28], [0.12, 0.42], [0, 0.56]];
      for (let i = 0; i < steps.length - 1; i++) {
        const [x0, y0] = steps[i], [x1, y1] = steps[i + 1];
        p.push(x0, -y0, 0, x0 + w, -y0, 0, x1, -y1, 0, x0 + w, -y0, 0, x1 + w, -y1, 0, x1, -y1, 0);
      }
      zig.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); zig.computeVertexNormals(); }
    const toPath = this.nearestPathAngle(s);
    this.shide = [];
    for (let k = -2; k <= 2; k++) {
      const a = toPath + k * 0.42, r = rad(a) + 0.08;
      const m = new THREE.Mesh(zig, paper);
      m.position.set(s.x + Math.cos(a) * r, s.y + hRope - 0.07, s.z + Math.sin(a) * r);
      m.rotation.y = -a + Math.PI / 2;
      this.group.add(m); this.shide.push(m);
    }
    // stone lantern (ishidōrō) between the tree and the path
    const stone = new THREE.MeshStandardMaterial({ color: '#7d7b72', roughness: 0.95, vertexColors: false });
    const lx = s.x + Math.cos(toPath) * (s.R * 2.6 + 1.0) + Math.cos(toPath + Math.PI / 2) * 1.8;
    const lz = s.z + Math.sin(toPath) * (s.R * 2.6 + 1.0) + Math.sin(toPath + Math.PI / 2) * 1.8;
    const ly = H(lx, lz);
    const lan = new THREE.Group(); lan.position.set(lx, ly, lz); lan.rotation.y = -toPath;
    const add = (g, y, m = stone) => { const o = new THREE.Mesh(g, m); o.position.y = y; o.castShadow = true; o.receiveShadow = true; lan.add(o); return o; };
    add(new THREE.CylinderGeometry(0.32, 0.38, 0.22, 6), 0.08);
    add(new THREE.CylinderGeometry(0.11, 0.13, 0.75, 12), 0.55);
    add(new THREE.CylinderGeometry(0.3, 0.2, 0.16, 6), 1.0);
    const box = add(new THREE.CylinderGeometry(0.22, 0.22, 0.34, 6), 1.25);
    this.lanternLight = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.18), new THREE.MeshBasicMaterial({ color: '#ffcf8a', toneMapped: false }));
    this.lanternLight.position.set(0, 1.25, 0.2); lan.add(this.lanternLight);
    const back = this.lanternLight.clone(); back.position.z = -0.2; back.rotation.y = Math.PI; lan.add(back);
    add(new THREE.ConeGeometry(0.42, 0.3, 6), 1.57);
    add(new THREE.SphereGeometry(0.07, 8, 6), 1.76);
    box.material = stone;
    this.group.add(lan);
    colliders.addCircle(lx, lz, 0.38, 'lantern');
    this.lanternSpot = new THREE.Vector3(lx, ly + 1.25, lz);
    // a low bamboo rail on the path side of the tree, the gap facing the path
    const bam = new THREE.MeshStandardMaterial({ color: '#a08a4a', roughness: 0.6 });
    const post = new THREE.CylinderGeometry(0.035, 0.035, 0.6, 6), rail = new THREE.CylinderGeometry(0.025, 0.025, 1, 6);
    const fr = s.R * 2.35 + 0.5;
    const pts = [];
    for (let k = -5; k <= 5; k++) { if (Math.abs(k) < 1) continue; const a = toPath + k * 0.16; pts.push([s.x + Math.cos(a) * fr, s.z + Math.sin(a) * fr, k]); }
    for (const [x, z] of pts) { const m = new THREE.Mesh(post, bam); m.position.set(x, H(x, z) + 0.26, z); this.group.add(m); }
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0, k0] = pts[i], [x1, z1, k1] = pts[i + 1]; if (k1 - k0 > 1) continue;
      for (const hy of [0.22, 0.46]) {
        const m = new THREE.Mesh(rail, bam), y0 = H(x0, z0) + hy, y1 = H(x1, z1) + hy;
        m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
        m.scale.y = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0).normalize());
        this.group.add(m);
      }
    }
    // where you stand to take it in, and the root you can sit on
    const ax = Math.cos(toPath), az = Math.sin(toPath);
    const stand = new THREE.Vector3(s.x + ax * (fr + 1.2), 0, s.z + az * (fr + 1.2)); stand.y = H(stand.x, stand.z);
    const lookUp = { pos: new THREE.Vector3(s.x + ax * (s.R * 2.2 + 0.6), s.y + 1.4, s.z + az * (s.R * 2.2 + 0.6)), look: new THREE.Vector3(s.x + ax * 0.5, s.y + s.H * 0.8, s.z + az * 0.5), fov: 74 };
    const sa = toPath + 1.35, seat = new THREE.Vector3(s.x + Math.cos(sa) * (s.R * 2.05), 0, s.z + Math.sin(sa) * (s.R * 2.05));
    seat.y = H(seat.x, seat.z) + 0.5;
    const facing = Math.atan2(Math.cos(sa), Math.sin(sa));
    this.spots = {
      stand, lookUp,
      rest: { seat, facing, approach: new THREE.Vector3(seat.x + Math.sin(facing) * 0.7, H(seat.x + Math.sin(facing) * 0.7, seat.z + Math.cos(facing) * 0.7), seat.z + Math.cos(facing) * 0.7),
        shot: { pos: new THREE.Vector3(seat.x + Math.sin(facing) * 4.5 + Math.cos(facing) * 2, seat.y + 1.4, seat.z + Math.cos(facing) * 4.5 - Math.sin(facing) * 2), look: new THREE.Vector3(s.x, s.y + 4.5, s.z), fov: 55 } },
    };
  }

  nearestPathAngle(s) {
    let best = 0, bd = Infinity;
    for (let k = 0; k < 48; k++) {
      const a = (k / 48) * TAU, d = this.terrain.pathDistAt(s.x + Math.cos(a) * 9, s.z + Math.sin(a) * 9);
      if (d < bd) { bd = d; best = a; }
    }
    return best;
  }

  // ferns, mossy logs and boulders
  makeFloor(colliders) {
    const H = (x, z) => this.terrain.height(x, z), rnd = mulberry32(2024);
    const clearOfTrunks = (x, z, pad) => !this.trees.some((s) => Math.hypot(x - s.x, z - s.z) < s.R * 2 + pad);
    // fallen giants: long trunks lying along the slope, broken at one end, carpeted with moss on top
    const geo = new Geo();
    this.logs = [];
    for (let k = 0, tries = 0; k < 7 && tries < 400; tries++) {
      const a = rnd() * TAU, r = Math.sqrt(rnd()) * CW.r * 0.8, x = CW.x + Math.cos(a) * r, z = CW.z + Math.sin(a) * r;
      const yaw = rnd() * TAU, len = 9 + rnd() * 9, R = 0.45 + rnd() * 0.45;
      const dx = Math.cos(yaw), dz = Math.sin(yaw);
      let ok = true;
      for (let t = -0.5; t <= 0.5; t += 0.1) { const px = x + dx * len * t, pz = z + dz * len * t; if (this.terrain.pathDistAt(px, pz) < 3.5 || !clearOfTrunks(px, pz, 1.5)) ok = false; }
      if (!ok) continue;
      k++;
      const N = 18, RS = 14;
      for (let i = 0; i <= N; i++) {
        const t = i / N - 0.5, px = x + dx * len * t, pz = z + dz * len * t;
        const rr = R * (1 - 0.25 * (t + 0.5)) * (i === N ? 0.75 : 1);
        const py = H(px, pz) + rr * 0.55;
        for (let j = 0; j <= RS; j++) {
          const q = (j / RS) * TAU, c = Math.cos(q), sn = Math.sin(q);
          const jag = i === N ? (0.3 + 0.7 * Math.abs(Math.sin(q * 3.3))) * 0.6 : 0;   // the broken end
          const top = Math.max(0, sn);
          geo.v(px - dz * c * rr + dx * jag, py + sn * rr, pz + dx * c * rr + dz * jag, (j / RS) * 2, i * len / N / 2.6, mix3([0.85, 0.8, 0.78], MOSS, Math.min(1, 0.25 + top * 1.1)));
        }
      }
      geo.grid(N, RS);
      for (let t = -0.45; t <= 0.45; t += 1.6 / len) colliders.addCircle(x + dx * len * t, z + dz * len * t, R + 0.15, 'log', H(x, z) - 2, H(x, z) + R * 1.6);
      this.logs.push({ x, z, yaw, len, R });
    }
    // boulders: lumpy, half sunk, mossy on top
    for (let k = 0, tries = 0; k < 12 && tries < 300; tries++) {
      const a = rnd() * TAU, r = Math.sqrt(rnd()) * CW.r * 0.85, x = CW.x + Math.cos(a) * r, z = CW.z + Math.sin(a) * r;
      if (this.terrain.pathDistAt(x, z) < 3 || !clearOfTrunks(x, z, 2)) continue;
      k++;
      const R = 0.8 + rnd() * 1.6, ico = new THREE.IcosahedronGeometry(1, 3), p = ico.attributes.position;
      const seed = rnd() * 50, gy = H(x, z) - R * 0.35;
      const base = geo.p.length / 3;
      const idx = ico.index ? ico.index.array : null;
      for (let i = 0; i < p.count; i++) {
        const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
        const d = 1 + 0.22 * fbm(vx * 1.3 + seed, vz * 1.3 + vy * 0.7, 3) + 0.08 * noise2(vx * 4 + seed, vy * 4);
        const up = Math.max(0, vy);
        geo.v(x + vx * R * d * 1.2, gy + vy * R * d * 0.75, z + vz * R * d, vx + vz, vy, mix3([0.7, 0.68, 0.64], MOSS, Math.min(1, sstep(0.05, 0.6, up) * 1.1)));
      }
      if (idx) for (const ii of idx) geo.i.push(base + ii);
      else for (let i = 0; i < p.count; i++) geo.i.push(base + i);
      colliders.addCircle(x, z, R * 1.05, 'rock', gy - 1, gy + R * 1.4);
    }
    const stoneMat = new THREE.MeshStandardMaterial({ map: this.barkMat.map, vertexColors: true, roughness: 0.97, color: '#9a948a' });
    this.floorMesh = new THREE.Mesh(geo.build(), stoneMat);
    this.floorMesh.castShadow = true; this.floorMesh.receiveShadow = true;
    this.group.add(this.floorMesh);
    // ferns: a rosette of arching fronds, instanced across the wood, thicker by the logs and in the hollows
    const fern = (() => {
      const pos = [], uv = [], idx = [], F = 9, S = 6;
      for (let f = 0; f < F; f++) {
        const a = (f / F) * TAU + (f % 2) * 0.2, ca = Math.cos(a), sa = Math.sin(a), len = 0.85 + (f % 3) * 0.12, w = 0.2;
        const o = pos.length / 3;
        for (let i = 0; i <= S; i++) {
          const t = i / S, reach = len * t, y = Math.sin(t * Math.PI * 0.75) * 0.55 * len - t * t * 0.25;
          for (const s of [-1, 1]) { pos.push(ca * reach - sa * s * w, y, sa * reach + ca * s * w); uv.push(s < 0 ? 0 : 1, t); }
        }
        for (let i = 0; i < S; i++) { const b = o + i * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
      g.computeVertexNormals();
      // fronds shade like a canopy: normals mostly up
      const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, n.getX(i) * 0.3, 1, n.getZ(i) * 0.3);
      n.needsUpdate = true; g.normalizeNormals?.();
      return g;
    })();
    const fernMat = new THREE.MeshStandardMaterial({ map: frondTexture(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85 }); this.uSnowF = { value: 0 };
    fernMat.onBeforeCompile = (sh) => { // in winter they are bent brown fronds with snow lying along them
      sh.uniforms.uSnowF = this.uSnowF; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uSnowF;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y *= 1.0 - 0.5 * uSnowF;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSnowF;').replace('#include <color_fragment>', `#include <color_fragment>
        { float l = dot(diffuseColor.rgb, vec3(0.33)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.25, 0.86, 0.55) * l * 1.5, uSnowF); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.82, 0.88), uSnowF * (1.0 - smoothstep(0.10, 0.34, abs(vMapUv.x - 0.5) + 0.12 * sin(vMapUv.y * 31.0)))); }`); };
    fernMat.customProgramCacheKey = () => 'cedar-fern';
    const list = [];
    for (let k = 0; k < 4000 && list.length < 650; k++) {
      const a = rnd() * TAU, r = Math.sqrt(rnd()) * CW.r * 0.95, x = CW.x + Math.cos(a) * r, z = CW.z + Math.sin(a) * r;
      const pd = this.terrain.pathDistAt(x, z);
      if (pd < 1.6) continue;
      const nearLog = this.logs.some((l) => { const dx = x - l.x, dz = z - l.z, u = dx * Math.cos(l.yaw) + dz * Math.sin(l.yaw), v = -dx * Math.sin(l.yaw) + dz * Math.cos(l.yaw); return Math.abs(u) < l.len / 2 + 1 && Math.abs(v) < l.R + 2.2 && Math.abs(v) > l.R + 0.2; });
      const patchy = fbm(x * 0.05 + 7, z * 0.05 - 3, 2) * 0.5 + 0.5;
      if (rnd() > (nearLog ? 0.9 : 0.12 + 0.6 * sstep(0.45, 0.75, patchy)) * sstep(1.6, 4, pd) * (r > CW.r * 0.85 ? 0.5 : 1)) continue;
      if (!clearOfTrunks(x, z, -0.2)) continue;
      list.push({ x, z, s: 0.7 + rnd() * 0.75, yaw: rnd() * TAU });
    }
    const im = new THREE.InstancedMesh(fern, fernMat, list.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
    list.forEach((f, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), f.yaw);
      m4.compose(new THREE.Vector3(f.x, H(f.x, f.z) - 0.05, f.z), q, new THREE.Vector3(f.s, f.s * (0.8 + rnd() * 0.4), f.s)); im.setMatrixAt(i, m4);
      col.setHSL(0.25 + rnd() * 0.05, 0.4 + rnd() * 0.2, 0.42 + rnd() * 0.16); im.setColorAt(i, col);
    });
    im.receiveShadow = true; im.castShadow = false; im.computeBoundingSphere();
    this.group.add(im);
    this.ferns = im;
    this.near = [this.floorMesh, im];
  }

  // sun shafts: tall soft-edged planes slanting along the sun through gaps in the canopy, turned to face the eye
  makeShafts() {
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 256;
    const g = cv.getContext('2d');
    const gx = g.createLinearGradient(0, 0, 64, 0);
    gx.addColorStop(0, 'rgba(255,255,255,0)'); gx.addColorStop(0.5, 'rgba(255,255,255,1)'); gx.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gx; g.fillRect(0, 0, 64, 256);
    g.globalCompositeOperation = 'destination-in';
    const gy = g.createLinearGradient(0, 0, 0, 256);
    gy.addColorStop(0, 'rgba(0,0,0,0)'); gy.addColorStop(0.15, 'rgba(0,0,0,1)'); gy.addColorStop(0.8, 'rgba(0,0,0,0.7)'); gy.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gy; g.fillRect(0, 0, 64, 256);
    const tex = new THREE.CanvasTexture(cv);
    this.shaftMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: '#fff1cf', opacity: 0, side: THREE.DoubleSide, fog: true });
    const geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, -0.5, 0);   // hangs from its top
    const rnd = mulberry32(606);
    this.shafts = [];
    for (let k = 0; k < 16; k++) {
      const a = rnd() * TAU, r = Math.sqrt(rnd()) * CW.r * 0.7;
      const x = CW.x + Math.cos(a) * r, z = CW.z + Math.sin(a) * r;
      const m = new THREE.Mesh(geo, this.shaftMat);
      m.userData = { x, z, w: 1.6 + rnd() * 3.2, ph: rnd() * TAU };
      m.renderOrder = 4; m.frustumCulled = false;
      this.group.add(m); this.shafts.push(m);
    }
  }

  update(env, dt, camPos) {
    this.uTime.value = env.elapsed; this.uWind.value = env.wind; if (this.uSnowF) this.uSnowF.value = env.snowCover;
    const d = Math.hypot(camPos.x - CW.x, camPos.z - CW.z);
    for (const o of this.near) o.visible = d < CW.r + 140;
    // shafts: only with the sun up and the sky clear, strongest in the morning and evening when they slant
    const sun = env.sunDir, up = Math.max(0, sun.y);
    const below = 1 - sstep(22, 34, camPos.y - this.terrain.height(camPos.x, camPos.z));
    const k = Math.min(1, up * 6) * (1 - env.rain) * (1 - env.nightFactor) * (0.55 + 0.45 * (1 - Math.min(1, up * 1.4))) * (1 - sstep(CW.r * 0.9, CW.r + 25, d)) * below;
    this.shaftMat.opacity = 0.11 * k;
    const vis = k > 0.01;
    const dir = new THREE.Vector3(-sun.x, -Math.max(0.25, sun.y), -sun.z).normalize();
    for (const m of this.shafts) {
      m.visible = vis; if (!vis) continue;
      // from the canopy (32 m up) down along the light to the ground at the shaft's foot
      const u = m.userData, gy = this.terrain.height(u.x, u.z), L = Math.min(60, 32 / -dir.y);
      const top = new THREE.Vector3(u.x - dir.x * L, gy - dir.y * L, u.z - dir.z * L);
      m.position.copy(top);
      // long axis along the light, broad face turned toward the camera (local -y runs down the ray)
      const axis = dir, toCam = camPos.clone().sub(top), side = new THREE.Vector3().crossVectors(axis, toCam).normalize();
      const normal = new THREE.Vector3().crossVectors(axis, side).normalize();
      m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, axis.clone().negate(), normal));
      m.scale.set(u.w * (0.85 + 0.15 * Math.sin(env.elapsed * 0.2 + u.ph)), L, 1);
    }
    if (this.lanternLight) this.lanternLight.material.color.setRGB(1, 0.8, 0.54).multiplyScalar(0.15 + 1.6 * env.lampFactor);
    // the paper streamers stir
    if (this.shide) this.shide.forEach((m, i) => { m.rotation.x = Math.sin(env.elapsed * 1.7 + i) * 0.12 * (0.4 + env.wind); });
  }
}
