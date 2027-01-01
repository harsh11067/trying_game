import { trackU, GLSL_TRACKS, GLSL_SNOW, GLSL_SNOWLIGHT } from '../render/ground.js';
import * as THREE from 'three';
import { OLD_ROAD, ISLE, heightAt, lakeDist, forestDensity, PATH_SAMPLES, PLAY_CENTER, TREEHOUSE, CABINS, BARN, BARE, FACTORY, factoryYardDist, coastDist, cliffAt, bearingOf, MOUNT, LIGHTHOUSE, KHATA, khataBareDist, houseBareDist, LAKE_TABLE, lighthouseBareDist, CEDAR_WOOD } from './layout.js';
import { noise2, GLSL_NOISE, clamp, smoothstep, fbm } from '../core/noise.js';
import { layerUniforms, GLSL_LAYERS } from './layers.js';
import { GROUND_AVG, LITTER_AVG, MOSS_AVG } from './grassatlas.js';

// grazed ground around the herds: short lawn instead of meadow
const PASTURES = [[30, 62, 46], [-120, 38, 30], [111, 1, 24], [16, 118, 16]];

// Baked maps cover this square around the play centre.
export const MAP_SIZE = 900;
export const MAP_RES = 1024;
export const HEIGHT_RES = 512;
export const MAP_ORIGIN = { x: PLAY_CENTER.x - MAP_SIZE / 2, z: PLAY_CENTER.z - MAP_SIZE / 2 };

function bakeGroundMap() {
  const N = MAP_RES, cell = MAP_SIZE / N;
  const pathD = new Float32Array(N * N).fill(99);
  // rasterise every path segment into a local window
  const R = 5;
  for (const s of PATH_SAMPLES) {
    for (let i = 0; i < s.length - 1; i++) {
      const ax = s[i][0], az = s[i][1], bx = s[i + 1][0], bz = s[i + 1][1];
      const minX = Math.floor((Math.min(ax, bx) - R - MAP_ORIGIN.x) / cell), maxX = Math.ceil((Math.max(ax, bx) + R - MAP_ORIGIN.x) / cell);
      const minZ = Math.floor((Math.min(az, bz) - R - MAP_ORIGIN.z) / cell), maxZ = Math.ceil((Math.max(az, bz) + R - MAP_ORIGIN.z) / cell);
      const vx = bx - ax, vz = bz - az, vv = vx * vx + vz * vz + 1e-6;
      for (let j = Math.max(0, minZ); j <= Math.min(N - 1, maxZ); j++) {
        const z = MAP_ORIGIN.z + (j + 0.5) * cell;
        for (let k = Math.max(0, minX); k <= Math.min(N - 1, maxX); k++) {
          const x = MAP_ORIGIN.x + (k + 0.5) * cell;
          const wx = x - ax, wz = z - az;
          const t = clamp((wx * vx + wz * vz) / vv, 0, 1);
          const dx = wx - vx * t, dz = wz - vz * t;
          const d = Math.sqrt(dx * dx + dz * dz);
          const idx = j * N + k;
          if (d < pathD[idx]) pathD[idx] = d;
        }
      }
    }
  }
  // the old meadow road: nobody has kept it, and the grass has come back between the stones
  for (let k = Math.floor((OLD_ROAD.x0 - 3 - MAP_ORIGIN.x) / cell); k <= Math.ceil((OLD_ROAD.x1 + 3 - MAP_ORIGIN.x) / cell); k++) for (let j = Math.floor((-30 - MAP_ORIGIN.z) / cell); j <= Math.ceil((12 - MAP_ORIGIN.z) / cell); j++) {
    const idx = j * N + k, x = MAP_ORIGIN.x + (k + 0.5) * cell, z = MAP_ORIGIN.z + (j + 0.5) * cell, d = pathD[idx]; if (d > 4) continue;
    const e = Math.min(1, Math.max(0, (x - OLD_ROAD.x0) / 7), Math.max(0, (OLD_ROAD.x1 - x) / 7));
    pathD[idx] = d + e * (0.12 + 0.75 * Math.max(0, noise2(x * 0.42, z * 0.42) + 0.1) + 0.5 * Math.max(0, noise2(x * 1.1 + 9, z * 1.1)));
  }
  // the lantern works' gravel yard counts as path: bare ground, no tall grass
  {
    const k0 = Math.floor((FACTORY.x - 14 - MAP_ORIGIN.x) / cell), k1 = Math.ceil((FACTORY.x + 14 - MAP_ORIGIN.x) / cell);
    const j0 = Math.floor((FACTORY.z - 13 - MAP_ORIGIN.z) / cell), j1 = Math.ceil((FACTORY.z + 15 - MAP_ORIGIN.z) / cell);
    for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) {
      const d = factoryYardDist(MAP_ORIGIN.x + (k + 0.5) * cell, MAP_ORIGIN.z + (j + 0.5) * cell);
      const idx = j * N + k;
      if (d < pathD[idx]) pathD[idx] = d;
    }
  }
  // the lighthouse: nothing grows under the house and the tower; the terrace inside the wall is a mown lawn
  {
    const R = 14, k0 = Math.floor((LIGHTHOUSE.x - R - MAP_ORIGIN.x) / cell), k1 = Math.ceil((LIGHTHOUSE.x + R - MAP_ORIGIN.x) / cell);
    const j0 = Math.floor((LIGHTHOUSE.z - R - MAP_ORIGIN.z) / cell), j1 = Math.ceil((LIGHTHOUSE.z + R - MAP_ORIGIN.z) / cell);
    for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) {
      const d = lighthouseBareDist(MAP_ORIGIN.x + (k + 0.5) * cell, MAP_ORIGIN.z + (j + 0.5) * cell) - 0.4;
      const idx = j * N + k;
      if (d < pathD[idx]) pathD[idx] = Math.max(0, d);
    }
  }
  {
    const R = 17, k0 = Math.floor((KHATA.x - R - MAP_ORIGIN.x) / cell), j0 = Math.floor((KHATA.z - R - MAP_ORIGIN.z) / cell), n = Math.ceil(2 * R / cell);
    for (let j = j0; j <= j0 + n; j++) for (let k = k0; k <= k0 + n; k++) {
      const d = khataBareDist(MAP_ORIGIN.x + (k + 0.5) * cell, MAP_ORIGIN.z + (j + 0.5) * cell), idx = j * N + k;
      if (d < pathD[idx]) pathD[idx] = d;
    }
  }
  for (const c of [...CABINS, BARN]) {
    const R = 12, k0 = Math.floor((c.x - R - MAP_ORIGIN.x) / cell), j0 = Math.floor((c.z - R - MAP_ORIGIN.z) / cell), n = Math.ceil(2 * R / cell);
    for (let j = j0; j <= j0 + n; j++) for (let k = k0; k <= k0 + n; k++) { const d = houseBareDist(MAP_ORIGIN.x + (k + 0.5) * cell, MAP_ORIGIN.z + (j + 0.5) * cell), idx = j * N + k; if (d < pathD[idx]) pathD[idx] = d; }
  }
  {
    const R = 7, k0 = Math.floor((LAKE_TABLE.x - R - MAP_ORIGIN.x) / cell), j0 = Math.floor((LAKE_TABLE.z - R - MAP_ORIGIN.z) / cell), n = Math.ceil(2 * (R + 2) / cell);
    for (let j = j0; j <= j0 + n; j++) for (let k = k0; k <= k0 + n; k++) {
      const x = MAP_ORIGIN.x + (k + 0.5) * cell - LAKE_TABLE.x, z = MAP_ORIGIN.z + (j + 0.5) * cell - LAKE_TABLE.z, idx = j * N + k;
      pathD[idx] = Math.min(pathD[idx], Math.max(0, Math.hypot(x, z) - 1.9 + 0.3 * Math.sin(3 * Math.atan2(z, x))), Math.max(0, Math.hypot(x - 4.2, z - 0.6) - 1.5));
    }
  }
  for (const [cx, cz, r] of BARE) {
    const R = r + 3, k0 = Math.floor((cx - R - MAP_ORIGIN.x) / cell), j0 = Math.floor((cz - R - MAP_ORIGIN.z) / cell), n = Math.ceil(2 * R / cell);
    for (let j = j0; j <= j0 + n; j++) for (let k = k0; k <= k0 + n; k++) { const x = MAP_ORIGIN.x + (k + 0.5) * cell, z = MAP_ORIGIN.z + (j + 0.5) * cell, idx = j * N + k; pathD[idx] = Math.min(pathD[idx], Math.max(0, Math.hypot(x - cx, z - cz) - r + 0.35 * noise2(x * 1.3, z * 1.3))); }
  }
  // forest density is smooth: work it out on every other texel and fill the rest in between (a quarter of the calls)
  const H = N / 2 + 1, fd = new Float32Array(H * H);
  for (let j = 0; j < H; j++) for (let k = 0; k < H; k++) fd[j * H + k] = forestDensity(MAP_ORIGIN.x + (2 * k + 0.5) * cell, MAP_ORIGIN.z + (2 * j + 0.5) * cell);
  const forestAt = (k, j) => {
    const k0 = k >> 1, j0 = j >> 1, tk = (k & 1) * 0.5, tj = (j & 1) * 0.5, i0 = j0 * H + k0;
    const a = fd[i0] + (fd[i0 + 1] - fd[i0]) * tk, b = fd[i0 + H] + (fd[i0 + H + 1] - fd[i0 + H]) * tk;
    return a + (b - a) * tj;
  };
  const data = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) {
    const z = MAP_ORIGIN.z + (j + 0.5) * cell;
    for (let k = 0; k < N; k++) {
      const x = MAP_ORIGIN.x + (k + 0.5) * cell;
      const i = j * N + k;
      // wobbly path edge
      const w = 1.25 + 0.35 * Math.sin(x * 0.37 + z * 0.21) + 0.25 * Math.sin(x * 0.11 - z * 0.53);
      const path = 1 - smoothstep(w * 0.55, w * 1.35, pathD[i]);
      data[i * 4] = path * 255;
      // forest floor (sampled cheaply)
      data[i * 4 + 1] = forestAt(k, j) * 255;
      // meadow wildflower density: patchy
      const ld = lakeDist(x, z);
      let shore = 1 - smoothstep(1.0, 1.12, ld);
      // the sea's beaches: sand from the shallows up to the dune bank (none under the cliffs)
      if (Math.abs(x - PLAY_CENTER.x) > 220 || Math.abs(z - PLAY_CENTER.z) > 220) {
        const cd = coastDist(x, z);
        if (cd < 60) {
          const k = cliffAt(bearingOf(x, z));
          const wob = 4 * Math.sin(x * 0.13 + z * 0.07) + 3 * Math.sin(z * 0.21 - x * 0.05);
          shore = Math.max(shore, (1 - smoothstep(0.25, 0.6, k)) * (1 - smoothstep(24, 34, cd + wob)));
        }
      }
      if (ld < 1) shore *= smoothstep(2.9, 4.2, Math.hypot(x - ISLE.x, z - ISLE.z));      // the islet's crown is turf
      data[i * 4 + 3] = shore * 255;
      // grass zone (blue): 0 grazed lawn · 0.5 meadow · 1 tall wild grass with seed plumes
      let pasture = 0;
      for (const [px, pz, pr] of PASTURES) pasture = Math.max(pasture, 1 - smoothstep(pr * 0.65, pr * 1.1, Math.hypot(x - px, z - pz)));
      for (const c of [...CABINS, BARN]) pasture = Math.max(pasture, 1 - smoothstep(9, 15, Math.hypot(x - c.x, z - c.z)));
      pasture = Math.max(pasture, 1 - smoothstep(15, 22, Math.hypot(x - FACTORY.x, z - FACTORY.z)));
      pasture = Math.max(pasture, 1 - smoothstep(9, 12, Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z)));
      pasture = Math.max(pasture, 1 - smoothstep(13, 20, Math.hypot(x - KHATA.x - 2, z - KHATA.z - 3)));
      pasture = Math.max(pasture, 1 - smoothstep(7, 12, Math.hypot(x - LAKE_TABLE.x - 2, z - LAKE_TABLE.z)));
      pasture = Math.max(pasture, 1 - smoothstep(6, 9, Math.hypot(x - ISLE.x, z - ISLE.z)));
      const wild = smoothstep(0.5, 0.64, fbm(x * 0.015 + 13.1, z * 0.015 - 31.7, 3) * 0.5 + 0.5)
        * smoothstep(3, 8, pathD[i]) * smoothstep(16, 28, Math.hypot(x - TREEHOUSE.x, z - TREEHOUSE.z)) * (1 - pasture);
      // a fringe of tall grass along the lake, just above the reeds
      const fringe = smoothstep(1.1, 1.16, ld) * (1 - smoothstep(1.2, 1.32, ld)) * smoothstep(2, 6, pathD[i]);
      data[i * 4 + 2] = clamp(0.5 + 0.5 * Math.max(wild, fringe * 0.8) - 0.5 * pasture, 0, 1) * 255;
    }
  }
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return { tex, data, pathD };
}

function repeatTex(url) {
  const t = new THREE.TextureLoader().load(url);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
let _groundGrass = null;
function groundGrassTexture() {
  if (_groundGrass) return _groundGrass;
  _groundGrass = new THREE.TextureLoader().load(import.meta.env.BASE_URL + 'textures/grass_ground.jpg');
  _groundGrass.colorSpace = THREE.SRGBColorSpace;
  _groundGrass.wrapS = _groundGrass.wrapT = THREE.RepeatWrapping;
  _groundGrass.anisotropy = 8;
  return _groundGrass;
}

function bakeHeightMap() {
  const N = HEIGHT_RES, cell = MAP_SIZE / (N - 1);
  const data = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) data[j * N + k] = heightAt(MAP_ORIGIN.x + k * cell, MAP_ORIGIN.z + j * cell);
  const half = new Uint16Array(N * N);
  for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(data[i]);
  const tex = new THREE.DataTexture(half, N, N, THREE.RedFormat, THREE.HalfFloatType);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return { tex, data };
}

export class Terrain {
  constructor(scene, env) {
    this.env = env;
    const ground = bakeGroundMap();
    this.groundTex = ground.tex; this.groundData = ground.data; this.pathD = ground.pathD;
    const hm = bakeHeightMap();
    this.heightTex = hm.tex; this.heightData = hm.data;

    // Non-uniform grid: an even ~2.5 m mesh over the whole island and its shallows (cliffs and beaches need it),
    // then cells growing fast out to the far sea floor, which the water hides.
    const R = 2600, IN = 470, U0 = 0.85;
    const grid = (SEG) => {
      const g = new THREE.PlaneGeometry(2, 2, SEG, SEG);
      g.rotateX(-Math.PI / 2);
      const pos = g.attributes.position;
      const k1 = IN / U0, k3 = (R - IN - k1 * (1 - U0)) / Math.pow(1 - U0, 3);
      const warp = (u) => { const a = Math.abs(u); return Math.sign(u) * (a <= U0 ? a * k1 : IN + k1 * (a - U0) + k3 * Math.pow(a - U0, 3)); };
      for (let i = 0; i < pos.count; i++) {
        const x = warp(pos.getX(i)) + PLAY_CENTER.x, z = warp(pos.getZ(i)) + PLAY_CENTER.z;
        pos.setXYZ(i, x, heightAt(x, z), z);
      }
      g.computeVertexNormals();
      g.computeBoundingSphere();
      return g;
    };
    const geo = grid(440);
    this.geoLo = grid(150);   // for the lake reflection

    this.uniforms = {
      uGround: { value: this.groundTex },
      uMapOrigin: { value: new THREE.Vector2(MAP_ORIGIN.x, MAP_ORIGIN.z) },
      uMapSize: { value: MAP_SIZE },
      uGrassA: { value: new THREE.Color() },
      uGrassB: { value: new THREE.Color() },
      uSnow: { value: 0 },
      uWet: { value: 0 },
      uAutumn: { value: 0 },
      uTime: { value: 0 },
      // lush grass photo (user's pine pack) under the grass zones, re-tinted per season
      uGrassTex: { value: groundGrassTexture() },
      uGroundAvg: { value: new THREE.Vector3(...GROUND_AVG) },
      // forest floor: dry litter and moss from the user's diorama pack
      uLitter: { value: repeatTex(import.meta.env.BASE_URL + 'textures/forest_litter.jpg') }, uLitterAvg: { value: new THREE.Vector3(...LITTER_AVG) },
      uMoss: { value: repeatTex(import.meta.env.BASE_URL + 'textures/forest_moss.jpg') }, uMossAvg: { value: new THREE.Vector3(...MOSS_AVG) }, uCedar: { value: new THREE.Vector3(CEDAR_WOOD.x, CEDAR_WOOD.z, CEDAR_WOOD.r) },
    };
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uniforms, layerUniforms, trackU);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vWNorm;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed,1.0)).xyz; vWNorm = normalize(mat3(modelMatrix) * objectNormal);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vWPos; varying vec3 vWNorm;
          uniform sampler2D uGround; uniform vec2 uMapOrigin; uniform float uMapSize;
          uniform vec3 uGrassA, uGrassB; uniform float uSnow, uWet, uAutumn, uTime;
          uniform sampler2D uGrassTex; uniform vec3 uGroundAvg;
          uniform sampler2D uLitter, uMoss; uniform vec3 uLitterAvg, uMossAvg, uCedar;
          ${GLSL_NOISE}${GLSL_LAYERS}${GLSL_TRACKS}${GLSL_SNOW} vec3 gN; float gThin;`)
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(vWNorm) + gN, 0.0)).xyz);')
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec2 guv = (vWPos.xz - uMapOrigin) / uMapSize;
          vec4 gm = texture2D(uGround, guv);
          float inMap = step(0.0, guv.x) * step(guv.x, 1.0) * step(0.0, guv.y) * step(guv.y, 1.0);
          gm *= inMap;
          float n1 = fbm2(vWPos.xz * 0.025);
          float n2 = snoise(vWPos.xz * 0.18);
          float n3 = snoise(vWPos.xz * 0.9);
          vec3 grass = mix(uGrassA, uGrassB, clamp(0.45 + n1 * 0.8 + n2 * 0.12, 0.0, 1.0));
          // photo grass detail, two scales + rotation blended by noise so it never visibly tiles
          vec3 gt1 = texture2D(uGrassTex, vWPos.xz * 0.27).rgb;
          vec3 gt2 = texture2D(uGrassTex, mat2(0.8, -0.6, 0.6, 0.8) * vWPos.xz * 0.083 + 0.37).rgb;
          vec3 gdet = clamp(mix(gt1, gt2, smoothstep(-0.35, 0.35, n2)) / uGroundAvg, 0.0, 3.0);
          grass *= mix(vec3(1.0), gdet, 0.8);
          grass *= 0.9 + 0.1 * n3;
          // zones: grazed lawn fresher and yellower, wild grass olive-gold, dense grass darker at the root
          float gz = gm.b;
          grass = mix(grass * vec3(1.06, 1.08, 0.86), grass, smoothstep(0.15, 0.42, gz));
          grass = mix(grass, grass * vec3(1.1, 0.98, 0.68), smoothstep(0.62, 0.95, gz) * 0.55);
          grass *= 0.88;
          // where the blades themselves are not drawn, the turf still has tufts, hollows and seams of longer growth
          float dV = length(vViewPosition), tuf = gvN(vWPos.xz * 2.3), tu2 = gvN(vWPos.xz * 0.62 + 9.0), tuK = smoothstep(9.0, 45.0, dV);
          grass *= mix(1.0, (0.62 + 0.5 * tuf) * (0.74 + 0.5 * tu2), tuK);
          // forest floor: darker, needles/brown
          // needle litter with mossy patches
          // needle and leaf litter (photo), darker under dense canopy, with moss cushions
          vec3 lt1 = texture2D(uLitter, vWPos.xz * 0.31).rgb;
          vec3 lt2 = texture2D(uLitter, mat2(0.6, -0.8, 0.8, 0.6) * vWPos.xz * 0.11 + 0.21).rgb;
          vec3 litter = mix(lt1, lt2, smoothstep(-0.3, 0.3, n1));
          vec3 forest = litter * vec3(1.05, 1.0, 0.95) * mix(1.0, 0.72, smoothstep(0.4, 0.95, gm.g)) * (0.85 + 0.3 * (0.5 + 0.5 * n2));
          vec3 mossC = texture2D(uMoss, vWPos.xz * 0.45).rgb / uMossAvg * uGrassA * vec3(0.75, 0.85, 0.7);
          forest = mix(forest, mossC, smoothstep(0.15, 0.6, n2 + 0.25 * n3) * 0.6);
          // the old cedar wood: a deep moss carpet with dark needle litter in the hollows
          float cedarW = 1.0 - smoothstep(uCedar.z * 0.7, uCedar.z, distance(vWPos.xz, uCedar.xy));
          forest = mix(forest, mossC * vec3(0.92, 1.05, 0.85) * (0.85 + 0.25 * n3), cedarW * smoothstep(-0.45, 0.25, n2 + 0.3 * n1) * 0.8);
          float fmask = max(gm.g, smoothstep(230.0, 300.0, length(vWPos.xz - vec2(0.0,-20.0))));
          // the lie of twigs, roots and leaves (normals), which also darkens the hollows between them
          vec3 dnF; vec3 fl = layGround(3, vWPos.xz * 0.42, n1, dnF); forest *= mix(1.0, dot(fl, vec3(0.333)), 0.55);
          gN = dnF * mix(0.25, 0.75, fmask);
          vec3 col = mix(grass, forest, fmask * 0.85);
          // dirt path with ruts
          vec3 dirt = mix(vec3(0.29,0.22,0.15), vec3(0.4,0.31,0.21), 0.5 + 0.5 * n3);
          // trodden earth and small stones, the stones standing out at the edges of the way
          vec3 dnT; vec3 tr = layGround(1, vWPos.xz * 0.4, n2, dnT); dirt *= mix(vec3(1.0), tr, 0.85);
          float pw = clamp(gm.r * (0.85 + 0.15 * n2) + (dot(tr, vec3(0.333)) - 1.0) * 0.5 * gm.r * (1.0 - gm.r) * 4.0, 0.0, 1.0);
          col = mix(col, dirt, pw); gN = mix(gN, dnT * 0.95, pw);
          // shore mud & sand
          float rC = length(vWPos.xz - vec2(0.0, -20.0));
          float seaSide = smoothstep(250.0, 290.0, rC);
          vec3 sand = mix(vec3(0.46,0.40,0.30), vec3(0.32,0.27,0.2), smoothstep(0.6, -0.6, vWPos.y));
          vec3 dnS; vec3 sd = layGround(0, vWPos.xz * 0.36, n2, dnS); sand *= mix(vec3(1.0), sd, 0.9);
          float sw1 = gm.a * smoothstep(1.4, 0.3, vWPos.y) * (1.0 - seaSide);
          col = mix(col, sand, sw1); gN = mix(gN, dnS * 0.8, sw1);
          // the sea's beaches: pale grey-gold sand, darker and glossy where the swash wets it, a ragged line of
          // dried seaweed and driftwood bits where the last high tide left it, shell grit, footprints of birds
          vec3 dry = mix(vec3(0.56,0.5,0.4), vec3(0.64,0.58,0.46), 0.5 + 0.5 * n2) * (0.9 + 0.1 * n3);
          dry *= 0.92 + 0.16 * snoise(vWPos.xz * vec2(0.9, 2.6) + n1);                                   // wind ripples
          dry = mix(dry, vec3(0.33,0.31,0.29), smoothstep(0.55, 0.9, snoise(vWPos.xz * 2.3)) * 0.4);    // grit and shell
          vec3 wet = vec3(0.27,0.24,0.19) * (0.9 + 0.1 * n3);
          float wetL = 0.24 + 0.1 * snoise(vWPos.xz * 0.15 + uTime * 0.02);
          vec3 beachC = mix(wet, dry, smoothstep(wetL - 0.12, wetL + 0.12, vWPos.y));
          beachC = mix(beachC, dry * 0.86, smoothstep(wetL + 0.5, wetL + 0.1, vWPos.y) * smoothstep(wetL, wetL + 0.2, vWPos.y)); // damp
          beachC *= mix(vec3(1.0), sd, 0.7);
          float wrack = smoothstep(0.08, 0.0, abs(vWPos.y - 1.25 - 0.25 * snoise(vWPos.xz * 0.09))) * smoothstep(0.1, 0.5, snoise(vWPos.xz * 0.7) + 0.3);
          beachC = mix(beachC, vec3(0.16,0.13,0.09), wrack * 0.75);
          // the dune bank: sand thinning into the grass above it
          float dune = smoothstep(3.4 + 0.8 * n2, 1.6, vWPos.y);
          float sw2 = gm.a * seaSide * max(dune, smoothstep(0.85, 1.0, gm.a));
          col = mix(col, beachC, sw2); gN = mix(gN, dnS * mix(0.3, 0.8, smoothstep(wetL, wetL + 0.3, vWPos.y)), sw2);
          // underwater darkening
          col *= mix(1.0, 0.55, smoothstep(0.0, -2.5, vWPos.y));
          // rock on steep slopes and high rim
          float slope = 1.0 - clamp(vWNorm.y, 0.0, 1.0);
          vec3 rock = mix(vec3(0.27,0.26,0.25), vec3(0.4,0.38,0.35), 0.5 + 0.5 * n2);
          {   // every rock face: joints and rain streaks running down it, darker in the cracks
            float jv = snoise(vec2((vWPos.x + vWPos.z) * 0.5, vWPos.y * 0.05));
            float jj = smoothstep(0.88, 0.97, abs(snoise(vec2((vWPos.x - vWPos.z) * 0.65, vWPos.y * 0.035))));
            rock *= 1.0 - (smoothstep(0.3, 0.85, jv) * 0.25 + jj * 0.4);
          }
          // sea cliffs: darker bedded rock in layers, wet and weedy in the splash zone, a lichen-pale band above it
          // bedding: thin, uneven and dipping, not stripes; across it vertical joints and dark rain streaks
          float strata2 = 0.94 + 0.06 * sin(vWPos.y * 1.7 + vWPos.x * 0.11 - vWPos.z * 0.07 + n1 * 3.0 + snoise(vWPos.xz * 0.05) * 2.2) + 0.06 * snoise(vWPos.xz * 0.4 + vWPos.y);
          float jn = snoise(vec2((vWPos.x + vWPos.z) * 0.55, vWPos.y * 0.045));
          float joint = smoothstep(0.9, 0.975, abs(snoise(vec2((vWPos.x - vWPos.z) * 0.7, vWPos.y * 0.03))));
          float streak = smoothstep(0.3, 0.85, jn) * 0.3 + joint * 0.5;
          vec3 seaRock = mix(vec3(0.18,0.172,0.16), vec3(0.3,0.285,0.26), 0.5 + 0.5 * n2) * strata2 * (1.0 - streak);
          // orange sea lichen in patches above the splash zone
          seaRock = mix(seaRock, vec3(0.5,0.34,0.12), smoothstep(0.55, 0.85, n3) * smoothstep(3.5, 6.5, vWPos.y) * smoothstep(0.3, 0.7, snoise(vWPos.xz * 0.6 + vWPos.y * 0.3)) * 0.4);
          rock = mix(rock, seaRock, seaSide);
          float splash = seaSide * smoothstep(2.6 + 0.8 * n2, 0.4, vWPos.y);
          rock = mix(rock, vec3(0.16,0.16,0.14) * (0.8 + 0.4 * n3), splash);
          rock = mix(rock, vec3(0.13,0.15,0.09), splash * smoothstep(1.0, 0.2, vWPos.y) * 0.7);
          rock = mix(rock, vec3(0.56,0.55,0.48), seaSide * smoothstep(3.0, 4.2, vWPos.y) * smoothstep(9.0, 5.0, vWPos.y) * smoothstep(0.2, 0.6, n3) * 0.35);
          // the lighthouse mount keeps its turf on all but the steepest faces
          float mountM = 1.0 - smoothstep(32.0, 48.0, length(vWPos.xz - vec2(${MOUNT.x.toFixed(1)}, ${MOUNT.z.toFixed(1)})));
          float rockT = mix(0.28, 0.5, mountM);
          rockT += 0.5 * max(sw1, pw);      // a bank of sand or trodden earth is no rock face
          float rw = smoothstep(rockT, rockT + 0.22, slope + n2 * 0.06);
          if (rw > 0.01) {      // broken stone on the faces, two sizes of it
            vec3 dA, dB, wn = normalize(vWNorm); vec3 ra = layTri(2, vWPos * 0.21, wn, dA), rb = layTri(2, vWPos * 0.047 + 0.3, wn, dB);
            vec3 rk = ra * rb; rock *= mix(vec3(dot(rk, vec3(0.333))), rk, 0.4) * 1.05; gN = mix(gN, (dA + dB * 0.8) * 0.95, rw);
          }
          col = mix(col, rock, rw);
          gN.xz += (vec2(gvN(vWPos.xz * 2.3 + vec2(0.35, 0.0)) - tuf, gvN(vWPos.xz * 2.3 + vec2(0.0, 0.35)) - tuf) * 1.5 + vec2(gvN(vWPos.xz * 0.62 + vec2(9.2, 9.0)) - tu2, gvN(vWPos.xz * 0.62 + vec2(9.0, 9.2)) - tu2) * 1.3) * tuK * (1.0 - max(pw, rw)) * (1.0 - fmask * 0.6);
          // what has walked here
          vec4 tk = trkAt(vWPos.xz); vec2 ts = tk.r + tk.g + tk.b > 0.004 ? trkSlope(vWPos.xz) : vec2(0.0);
          // snow: it settles in the hollows first and lies in drifts, thin and trodden along the lanes
          vec3 st = snowTilt(vWPos.xz, dV);
          float snow = smoothstep(1.02 - uSnow * 1.15, 1.24 - uSnow * 1.15, st.y) * smoothstep(0.35, 0.72, vWNorm.y + n2 * 0.12) * (1.0 - gm.a * 0.45) * step(0.004, uSnow);
          float pack = pw * smoothstep(0.35, 0.75, gvN(vWPos.xz * 1.15) * 0.6 + gvN(vWPos.xz * 4.3) * 0.4); snow *= 1.0 - pack * 0.5;
          vec3 snC = snowCol(st.y) * mix(vec3(1.0), vec3(0.80, 0.84, 0.90), pw * 0.6);
          float soft = mix(mix(0.012, 0.022, max(pw, fmask)), 0.038, max(sw1, sw2)) * (1.0 + uWet * 0.6) * (1.0 - rw);
          col *= 1.0 - (0.42 * tk.r + 0.10 * tk.b) * (1.0 - snow) * (1.0 - rw);
          col = mix(col, snC, snow); col *= mix(vec3(1.0), vec3(0.56, 0.67, 0.84), snow * clamp(tk.r * 0.9 + tk.b * 0.32, 0.0, 1.0));
          gN = mix(gN, vec3(st.x, 0.0, st.z) * mix(1.0, 0.5, pw), snow); gN.xz -= ts * mix(soft, 0.10, snow); gThin = 0.4 * smoothstep(0.45, 0.72, st.y);
          // wet
          col *= 1.0 - uWet * 0.28;
          diffuseColor.rgb = col;`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = mix(0.97, 0.45, uWet * 0.8 * (1.0 - snow)) - snow * 0.07;
          // wet sand and wet rock shine
          roughnessFactor = mix(roughnessFactor, 0.32, seaSide * smoothstep(0.9, 0.2, vWPos.y) * step(-0.3, vWPos.y) * (1.0 - snow));`)
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + GLSL_SNOWLIGHT.replace('SNOW_K', 'snow').replace('SNOW_THIN', 'gThin').replace(/SNOW_P/g, 'vWPos.xz'));
    };
    this.material = mat;
    this.mesh = new THREE.Mesh(geo, mat);
    this.meshLo = new THREE.Mesh(this.geoLo, mat);
    this.meshLo.visible = false; this.meshLo.name = 'terrain-reflection';
    this.mesh.receiveShadow = true;
    this.mesh.name = 'terrain';
    scene.add(this.mesh, this.meshLo);
  }

  // fast lookup from baked height (bilinear), falls back to analytic outside map
  height(x, z) {
    const N = HEIGHT_RES, cell = MAP_SIZE / (N - 1);
    const fx = (x - MAP_ORIGIN.x) / cell, fz = (z - MAP_ORIGIN.z) / cell;
    if (fx < 0 || fz < 0 || fx >= N - 1 || fz >= N - 1) return heightAt(x, z);
    const ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
    const d = this.heightData;
    const a = d[iz * N + ix], b = d[iz * N + ix + 1], c = d[(iz + 1) * N + ix], e = d[(iz + 1) * N + ix + 1];
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + e * tx) * tz;
  }

  // path mask 0..1 at a point (for footsteps / placement)
  // Each spruce shades the ground under its crown: stamp that into the forest channel (green) of
  // the ground map, so edge trees and the lone meadow spruces stand in needle litter with only
  // sparse tufts, instead of in full meadow grass (the forest density is smooth; trees are not).
  stampCanopy(spots) {
    const N = MAP_RES, cell = MAP_SIZE / N, d = this.groundData;
    let n = 0;
    for (const t of spots) {
      const R = 0.3 * t.h, r0 = 0.12 * t.h;
      const cx = (t.x - MAP_ORIGIN.x) / cell, cz = (t.z - MAP_ORIGIN.z) / cell, rc = R / cell;
      if (cx < -rc || cz < -rc || cx > N + rc || cz > N + rc) continue;
      n++;
      for (let j = Math.max(0, Math.floor(cz - rc)); j <= Math.min(N - 1, Math.ceil(cz + rc)); j++) {
        for (let k = Math.max(0, Math.floor(cx - rc)); k <= Math.min(N - 1, Math.ceil(cx + rc)); k++) {
          const dist = Math.hypot((k + 0.5 - cx) * cell, (j + 0.5 - cz) * cell);
          if (dist >= R) continue;
          const v = 0.78 * (1 - smoothstep(r0, R, dist));
          const i = (j * N + k) * 4 + 1;
          if (v * 255 > d[i]) d[i] = v * 255;
        }
      }
    }
    this.groundTex.needsUpdate = true;
    return n;
  }

  pathAt(x, z) {
    const N = MAP_RES, cell = MAP_SIZE / N;
    const k = Math.floor((x - MAP_ORIGIN.x) / cell), j = Math.floor((z - MAP_ORIGIN.z) / cell);
    if (k < 0 || j < 0 || k >= N || j >= N) return 0;
    return this.groundData[(j * N + k) * 4] / 255;
  }
  pathDistAt(x, z) {
    const N = MAP_RES, cell = MAP_SIZE / N;
    const k = Math.floor((x - MAP_ORIGIN.x) / cell), j = Math.floor((z - MAP_ORIGIN.z) / cell);
    if (k < 0 || j < 0 || k >= N || j >= N) return 99;
    return this.pathD[j * N + k];
  }

  reflect(on) { this.mesh.visible = !on; this.meshLo.visible = on; }

  update(env) {
    const u = this.uniforms;
    u.uGrassA.value.copy(env.seasonCols.ground).lerp(env.seasonCols.grassA, 0.5).multiplyScalar(0.95);
    u.uGrassB.value.copy(env.seasonCols.grassB).lerp(env.seasonCols.ground, 0.45).multiplyScalar(0.92);
    u.uSnow.value = env.snowCover;
    u.uWet.value = Math.min(1, u.uWet.value + (env.rain > 0.2 ? 0.0025 : -0.0008));
    u.uTime.value = env.elapsed;
  }
}
