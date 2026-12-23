// Dark spruce forest that wraps the valley, plus rocks and undergrowth.
// Instanced per 80 m chunk so frustum + shadow culling work, cards of needles near by, one lit picture per tree beyond.
import * as THREE from 'three';
import { mulberry32, noise2, fbm } from '../core/noise.js';
import { spruceTexture, spruceCardGeometry, patchCardShader } from './spruce.js';
import { mountainHeight } from './mountains.js';
import { forestDensity, lakeDist, PLAY_CENTER, TREEHOUSE, CABINS, ORCHARD, BLOSSOM_TREES, DOCK, BRANCH_TREE, START, FACTORY, HIKE, CEDAR_WOOD, KHATA } from './layout.js';
import { cedarSpots } from './cedarwood.js';
import { bakeImpostor, impostorGeometry, impostorMaterial } from './impostor.js';
import { layerUniforms, GLSL_LAYERS } from './layers.js';
import { patchCamFade, camFade } from './camfade.js';

const CHUNK = 120;
const FAR_SECTORS = 20;
const CARD_DIST = 135;   // chunk-centre distance inside which trees use branch cards
const smoothstep01 = (v) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };

export const CROWN_BASE = 0.24;
function spruceGeometry(layers, radial, withMid, crownBase = CROWN_BASE) {
  const pos = [], nor = [], col = [], idx = [];
  const rnd = mulberry32(layers * 31 + radial);
  const push = (x, y, z, nx, ny, nz, c) => { pos.push(x, y, z); nor.push(nx, ny, nz); col.push(c, c, c); return pos.length / 3 - 1; };
  // trunk
  const tr = 0.018, trH = 0.3;
  for (let k = 0; k < 6; k++) {
    const a0 = (k / 6) * Math.PI * 2, a1 = ((k + 1) / 6) * Math.PI * 2;
    const b = pos.length / 3;
    push(Math.cos(a0) * tr, -0.05, Math.sin(a0) * tr, Math.cos(a0), 0, Math.sin(a0), 0.25);
    push(Math.cos(a1) * tr, -0.05, Math.sin(a1) * tr, Math.cos(a1), 0, Math.sin(a1), 0.25);
    push(Math.cos(a1) * tr * 0.7, trH, Math.sin(a1) * tr * 0.7, Math.cos(a1), 0, Math.sin(a1), 0.2);
    push(Math.cos(a0) * tr * 0.7, trH, Math.sin(a0) * tr * 0.7, Math.cos(a0), 0, Math.sin(a0), 0.2);
    idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
  }
  for (let i = 0; i < layers; i++) {
    const f = i / (layers - 1);
    const yb = crownBase + (0.9 - crownBase) * Math.pow(f, 0.92);
    const hs = 0.2 + 0.05 * (1 - f);
    const r = 0.27 * Math.pow(1 - f * 0.93, 1.1) + 0.015;
    const rot = rnd() * Math.PI;
    const top = push(0, yb + hs, 0, 0, 1, 0, 0.38);
    const mid = [], rim = [];
    for (let k = 0; k < radial; k++) {
      const a = rot + (k / radial) * Math.PI * 2;
      const jag = 0.78 + 0.38 * rnd();
      const rr = r * jag;
      const ca = Math.cos(a), sa = Math.sin(a);
      const ny = 0.65;
      if (withMid) mid.push(push(ca * rr * 0.55, yb + hs * 0.42, sa * rr * 0.55, ca, ny + 0.2, sa, 0.62));
      rim.push(push(ca * rr, yb - 0.03 - rr * (0.18 + 0.12 * (1 - f)), sa * rr, ca, ny, sa, 0.95 + rnd() * 0.15));
    }
    for (let k = 0; k < radial; k++) {
      const k1 = (k + 1) % radial;
      if (withMid) {
        idx.push(top, mid[k1], mid[k]);
        idx.push(mid[k], mid[k1], rim[k1], mid[k], rim[k1], rim[k]);
      } else idx.push(top, rim[k1], rim[k]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const n = new THREE.Float32BufferAttribute(nor, 3); n.normalized = false;
  g.setAttribute('normal', n);
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.normalizeNormals?.();
  const na = g.attributes.normal;
  for (let i = 0; i < na.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(na, i).normalize(); na.setXYZ(i, v.x, v.y, v.z); }
  return g;
}

function rockGeometry(seed) {
  const g = new THREE.IcosahedronGeometry(1, 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i);
    const n = 1 + 0.28 * noise2(v.x * 1.6 + seed, v.z * 1.6 + v.y) + 0.12 * noise2(v.x * 4 + seed, v.y * 4);
    v.multiplyScalar(n); v.y *= 0.62;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

export class Forest {
  constructor(scene, terrain, env, colliders, renderer, haze) {
    this.terrain = terrain;
    this.uniforms = { uTime: { value: 0 }, uWind: { value: 0.5 }, uSnow: { value: 0 }, uPine: { value: new THREE.Color('#24402c') } };
    const mat = (castShadowSoft = true) => {
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide });
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, this.uniforms);
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uTime, uWind; varying vec3 vFN, vBark; varying float vVar;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            vBark = position;
            vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
            float ph = ip.x * 0.11 + ip.z * 0.07;
            vVar = fract(sin(dot(ip.xz, vec2(12.9898, 78.233))) * 43758.5453);
            float s = transformed.y * transformed.y;
            transformed.x += (sin(uTime * 0.8 + ph) * 0.012 + sin(uTime * 2.1 + ph * 3.0) * 0.004) * s * (0.5 + uWind);
            transformed.z += cos(uTime * 0.7 + ph) * 0.008 * s * (0.5 + uWind);`)
          .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvFN = normalize(mat3(modelMatrix * instanceMatrix) * objectNormal);');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float uSnow; uniform vec3 uPine; varying vec3 vFN, vBark; varying float vVar;\nfloat barkH(vec2 p){ p.x = mod(p.x, 48.0); return fract(sin(dot(p, vec2(12.71, 78.23))) * 43758.55); }\nfloat barkN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(barkH(i), barkH(i + vec2(1, 0)), f.x), mix(barkH(i + vec2(0, 1)), barkH(i + vec2(1, 1)), f.x), f.y); }')
          .replace('#include <color_fragment>', `#include <color_fragment>
            // no two spruces quite the same: bluish, deep and sun-bleached greens, a few pale larch-like crowns
            vec3 tint = mix(vec3(0.78, 0.9, 0.92), vec3(1.18, 1.1, 0.9), vVar);
            tint = mix(tint, vec3(1.45, 1.35, 0.85), step(0.93, vVar) * 0.7);
            diffuseColor.rgb *= uPine * tint;
            if (vColor.r < 0.26 && vBark.y < 0.9 && length(vBark.xz) < 0.021) {      // the trunk: grey-brown bark, furrowed down its length
              float an = atan(vBark.z, vBark.x) * 2.546, yy = vBark.y * 20.0;       // sixteen ridges round, wandering as they climb
              float r1 = barkN(vec2(an + 0.5 * barkN(vec2(an, yy * 0.4)), yy * 0.55)), r2 = barkN(vec2(an * 3.0, yy * 3.5));
              float fu = smoothstep(0.2, 0.75, r1 * 0.65 + r2 * 0.35);
              diffuseColor.rgb = mix(vec3(0.045, 0.03, 0.02), vec3(0.21, 0.15, 0.105), fu) * (0.75 + 0.5 * vVar);
            }
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.7,0.735,0.79), uSnow * smoothstep(0.55, 0.85, vFN.y) * 0.85);`);
        // light that has come through and off other crowns: without it the inside of the wood is black at noon
        sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse *= 2.1;');
        patchCamFade(sh);   // crowns right at the lens dissolve (camfade.js)
      };
      return m;
    };
    this.matLo = mat();
    // closest trees: branch cards with a needle texture (spruce.js)
    this.matCard = mat();
    this.matCard.map = spruceTexture();
    this.matCard.alphaTest = 0.42;
    this.matCard.alphaToCoverage = true;
    const baseCompile = this.matCard.onBeforeCompile;
    this.matCard.onBeforeCompile = (sh, r) => { baseCompile(sh, r); patchCardShader(sh); };
    this.matCard.customProgramCacheKey = () => 'spruce-cards-cf';
    this.geoCard = spruceCardGeometry(CROWN_BASE);
    this.cardDist = CARD_DIST;   // lowered by the adaptive quality in main.js
    this.geoLo = spruceGeometry(4, 7, false);
    // past the cards every tree is one lit picture of the same tree (impostor.js)
    this.geoImp = impostorGeometry(); const pic = bakeImpostor(renderer, this.geoCard, this.matCard.map);
    this.matImp = impostorMaterial(pic, this.uniforms); this.matImpFar = impostorMaterial(pic, this.uniforms, haze);   // the mainland's trees stand in the mountains' own haze

    const rnd = mulberry32(2024);
    const chunks = new Map();
    const getChunk = (x, z) => {
      const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK), k = cx + ',' + cz;
      let c = chunks.get(k);
      if (!c) { c = { cx, cz, center: new THREE.Vector3((cx + 0.5) * CHUNK, 0, (cz + 0.5) * CHUNK), near: [], far: [] }; chunks.set(k, c); }
      return c;
    };
    const clearSpots = [
      { x: TREEHOUSE.x, z: TREEHOUSE.z, r: 26 }, { x: START.x, z: START.z, r: 10 },
      { x: DOCK.x, z: DOCK.z, r: 12 }, { x: BRANCH_TREE.x, z: BRANCH_TREE.z, r: 12 },
      ...CABINS.map((c) => ({ x: c.x, z: c.z, r: 14 })),
      ...ORCHARD.map((o) => ({ x: o.x, z: o.z, r: 9 })),
      ...BLOSSOM_TREES.map((o) => ({ x: o.x, z: o.z, r: 10 })),
      { x: FACTORY.x, z: FACTORY.z + 2, r: 17 }, { x: KHATA.x + 2, z: KHATA.z + 3, r: 21 }, { x: HIKE.summit.x, z: HIKE.summit.z, r: 11 }, { x: HIKE.trailhead.x, z: HIKE.trailhead.z, r: 6 },
      // the lookout's vista: a cut down the ridge's south face toward the lake, widening as the slope falls away
      ...[[14, 9], [26, 11], [40, 13], [56, 14], [72, 13]].map(([d, r]) => ({ x: HIKE.lookout.x - 0.221 * d, z: HIKE.lookout.z + 0.975 * d, r })),
      // the old cedars need their room
      ...cedarSpots(terrain).map((c) => ({ x: c.x, z: c.z, r: c.R * 2.2 + 4 })),
    ];
    // through the cedar wood only a few young spruces stand between the giants (a positional hash, so the rest of
    // the forest keeps its layout)
    const cedarThin = (x, z) => {
      const d = Math.hypot(x - CEDAR_WOOD.x, z - CEDAR_WOOD.z) / CEDAR_WOOD.r;
      if (d > 0.95) return false;
      const h = (((Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1) + 1) % 1;
      return h > 0.12 + 0.88 * smoothstep01((d - 0.7) / 0.25);
    };
    const blocked = (x, z) => clearSpots.some((s) => (x - s.x) ** 2 + (z - s.z) ** 2 < s.r * s.r);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    this.treeSpots = [];
    const place = (x, z, h, far, gy = null) => {
      const y = gy ?? terrain.height(x, z);
      const w = h * (0.9 + rnd() * 0.25);
      q.setFromAxisAngle(up, rnd() * Math.PI * 2);
      sc.set(w, h, w);
      m4.compose(new THREE.Vector3(x, y - 0.2, z), q, sc);
      if (far) {
        // the far ring is only ever seen from inside the valley: a few big angular sectors are plenty
        const sec = Math.floor(((Math.atan2(x - PLAY_CENTER.x, z - PLAY_CENTER.z) + Math.PI) / (Math.PI * 2)) * FAR_SECTORS) % FAR_SECTORS;
        const ch = getChunk(1e6 + sec * CHUNK, 0);
        ch.far.push(m4.clone());
      } else getChunk(x, z).near.push(m4.clone());
      this.treeSpots.push({ x, z, h, far });
      const r = Math.hypot(x - PLAY_CENTER.x, z - PLAY_CENTER.z);
      if (!far && r < 420) { const c = colliders.addCircle(x, z, 0.022 * w + 0.15, 'tree'); c.h = h; c.w = w; }
    };
    // near forest: jittered grid
    const S = 7.2;
    for (let gx = -760; gx <= 760; gx += S) for (let gz = -760; gz <= 760; gz += S) {
      const x = PLAY_CENTER.x + gx + (rnd() - 0.5) * S * 0.9, z = PLAY_CENTER.z + gz + (rnd() - 0.5) * S * 0.9;
      const r = Math.hypot(x - PLAY_CENTER.x, z - PLAY_CENTER.z);
      if (r > 760) continue;
      const d = forestDensity(x, z);
      // glades: noise thins the forest into open pockets you can wander into
      const glade = smoothstep01(fbm(x * 0.012 + 11, z * 0.012 - 4, 2) * 1.6 + 0.35);
      if (rnd() > d * 0.95 * glade) continue;
      if (lakeDist(x, z) < 1.14) continue;
      if (terrain.pathDistAt(x, z) < 3.2) continue;
      if (blocked(x, z) || cedarThin(x, z)) continue;
      const h = 13 + rnd() * 12 + 5 * fbm(x * 0.01, z * 0.01, 2);
      place(x, z, h, false);
    }
    // solitary spruces in the meadow, like the picture
    let lone = 0;
    while (lone < 18) {
      const a = rnd() * Math.PI * 2, rr = 40 + rnd() * 170;
      const x = PLAY_CENTER.x + Math.cos(a) * rr, z = PLAY_CENTER.z + Math.sin(a) * rr;
      if (lakeDist(x, z) < 1.18 || terrain.pathDistAt(x, z) < 4 || blocked(x, z) || forestDensity(x, z) > 0.2) continue;
      const n = 1 + Math.floor(rnd() * rnd() * 3);
      for (let i = 0; i < n; i++) place(x + (rnd() - 0.5) * 7, z + (rnd() - 0.5) * 7, 9 + rnd() * 9, false);
      lone++;
    }
    // far ring on the foothills
    const S2 = 13;
    for (let gx = -1950; gx <= 1950; gx += S2) for (let gz = -1950; gz <= 1950; gz += S2) {
      const x = PLAY_CENTER.x + gx + (rnd() - 0.5) * S2, z = PLAY_CENTER.z + gz + (rnd() - 0.5) * S2;
      const r = Math.hypot(x - PLAY_CENTER.x, z - PLAY_CENTER.z);
      if (r <= 760 || r > 1950) continue;
      if (rnd() > 0.75 * (0.6 + 0.4 * fbm(x * 0.004, z * 0.004, 2))) continue;
      // only on the mainland's lower slopes across the water
      const mh = mountainHeight(x, z);
      if (mh < 15 || mh > 230) continue;
      place(x, z, 18 + rnd() * 14, true, mh);
    }

    this.chunks = [];
    for (const c of chunks.values()) {
      const make = (geo, material, list, shadow) => {
        if (!list.length) return null;
        const im = new THREE.InstancedMesh(geo, material, list.length);
        list.forEach((m, i) => im.setMatrixAt(i, m));
        im.instanceMatrix.needsUpdate = true;
        im.computeBoundingSphere();
        im.castShadow = shadow; im.receiveShadow = material !== this.matImp && material !== this.matImpFar;
        scene.add(im);
        return im;
      };
      c.card = make(this.geoCard, this.matCard, c.near, false);
      c.lo = make(this.geoImp, this.matImp, c.near, false);
      c.farMesh = make(this.geoImp, this.matImpFar, c.far, false);
      // shadows come from a low-detail stand-in that only the sun's shadow camera sees (layer 1)
      c.shadow = make(this.geoLo, this.matLo, c.near, true);
      if (c.shadow) c.shadow.layers.set(1);
      this.chunks.push(c);
    }

    // ---- rocks
    const rockMat = new THREE.MeshStandardMaterial({ color: '#8a8680', roughness: 0.9, flatShading: false });
    rockMat.onBeforeCompile = (sh) => {
      sh.uniforms.uSnow = this.uniforms.uSnow; Object.assign(sh.uniforms, layerUniforms);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRN; varying vec3 vRP;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvRN = normalize(mat3(modelMatrix * instanceMatrix) * objectNormal); vRP = (modelMatrix * instanceMatrix * vec4(transformed,1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uSnow; varying vec3 vRN; varying vec3 vRP; vec3 rockD; ${GLSL_LAYERS}`)
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(vRN) + rockD * 0.9, 0.0)).xyz);')
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 rk = layTri(2, vRP * 0.42, normalize(vRN), rockD); diffuseColor.rgb *= mix(vec3(dot(rk, vec3(0.333))), rk, 0.45);
          float moss = smoothstep(0.35, 0.85, vRN.y + rockD.x * 0.3) * smoothstep(0.75, 1.25, rk.g + 0.35 * sin(vRP.x * 3.1 + vRP.z * 2.3));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.25,0.33,0.16), moss * 0.55 * (1.0 - uSnow));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.7,0.735,0.79), uSnow * smoothstep(0.45, 0.8, vRN.y));`);
    };
    const rockGeos = [rockGeometry(1), rockGeometry(7), rockGeometry(13)];
    const rockLists = [[], [], []]; this.rocks = [];
    for (let i = 0; i < 520; i++) {
      const a = rnd() * Math.PI * 2, rr = 20 + Math.pow(rnd(), 0.7) * 420;
      const x = PLAY_CENTER.x + Math.cos(a) * rr, z = PLAY_CENTER.z + Math.sin(a) * rr;
      const ld = lakeDist(x, z);
      const shore = ld > 0.95 && ld < 1.2;
      if (!shore && rnd() < 0.55 && forestDensity(x, z) < 0.3) continue;
      if (terrain.pathDistAt(x, z) < 2.5 || blocked(x, z)) continue;
      const s = (shore ? 0.5 + rnd() * 1.4 : 0.3 + Math.pow(rnd(), 2.5) * 2.4);
      const y = terrain.height(x, z);
      q.setFromEuler(new THREE.Euler(rnd() * 0.3, rnd() * 6.28, rnd() * 0.3));
      m4.compose(new THREE.Vector3(x, y - s * 0.25, z), q, new THREE.Vector3(s * (1 + rnd() * 0.6), s, s * (1 + rnd() * 0.4)));
      this.rocks.push({ x, y, z, s, q: q.clone(), w: 1.15, list: i % 3, n: rockLists[i % 3].length, m: m4.clone() });
      rockLists[i % 3].push(m4.clone());
      if (s > 0.55) colliders.addCircle(x, z, s * 0.95, 'rock', y - 2, y + s * 0.62);
    }
    this.rockMeshes = rockLists.map((list, i) => {
      const im = new THREE.InstancedMesh(rockGeos[i], rockMat, list.length);
      list.forEach((m, j) => im.setMatrixAt(j, m));
      im.computeBoundingSphere(); im.castShadow = true; im.receiveShadow = true;
      scene.add(im); return im;
    });

    // ---- undergrowth bushes along forest edges
    const bushGeo = new THREE.IcosahedronGeometry(1, 1);
    const bp = bushGeo.attributes.position;
    for (let i = 0; i < bp.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(bp, i); v.multiplyScalar(1 + 0.25 * noise2(v.x * 2, v.z * 2 + v.y)); v.y = Math.max(v.y * 0.7, -0.2); bp.setXYZ(i, v.x, v.y, v.z); }
    bushGeo.computeVertexNormals();
    this.bushMat = new THREE.MeshStandardMaterial({ color: '#2f4a26', roughness: 0.95 });
    const bushes = [];
    for (let i = 0; i < 1400; i++) {
      const a = rnd() * Math.PI * 2, rr = 60 + rnd() * 380;
      const x = PLAY_CENTER.x + Math.cos(a) * rr, z = PLAY_CENTER.z + Math.sin(a) * rr;
      const d = forestDensity(x, z);
      if (d < 0.15 || d > 0.9 || rnd() > 0.7) continue;
      if (terrain.pathDistAt(x, z) < 2 || blocked(x, z) || lakeDist(x, z) < 1.1) continue;
      const s = 0.5 + rnd() * 0.9;
      m4.compose(new THREE.Vector3(x, terrain.height(x, z), z), q.setFromAxisAngle(up, rnd() * 6), new THREE.Vector3(s * 1.4, s, s * 1.3));
      bushes.push(m4.clone());
    }
    const bim = new THREE.InstancedMesh(bushGeo, this.bushMat, bushes.length);
    bushes.forEach((m, j) => bim.setMatrixAt(j, m));
    bim.computeBoundingSphere(); bim.castShadow = true; bim.receiveShadow = true;
    this.bushes = bim;
    scene.add(bim);
  }

  update(env, camera) {
    this.uniforms.uTime.value = env.elapsed;
    this.uniforms.uWind.value = env.wind;
    this.uniforms.uSnow.value = env.snowCover;
    this.uniforms.uPine.value.copy(env.seasonCols.pine).multiplyScalar(2.2); this.uniforms.uPine.value.b *= 0.62; this.uniforms.uPine.value.r *= 1.15;
    this.bushMat.color.copy(env.seasonCols.pine).lerp(env.seasonCols.grassA, 0.5);
    const cx = camera.position.x, cz = camera.position.z;
    for (const c of this.chunks) {
      const d = Math.hypot(c.center.x - cx, c.center.z - cz);
      const close = d < this.cardDist;
      c.close_ = close;
      if (c.card) c.card.visible = close;
      if (c.lo) c.lo.visible = !close;
      if (c.shadow) c.shadow.visible = d < 260;
    }
  }
  // rocks shown by nature.js as scans just now are left out here
  hideRocks(near, items) {
    const none = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const it of items) { const r = it.rock; if (r.hid === !!it.near) continue; r.hid = !!it.near; const im = this.rockMeshes[r.list]; im.setMatrixAt(r.n, near(it) ? none : r.m); im.instanceMatrix.needsUpdate = true; }
  }
  // the lake only needs the pictures of the trees in its reflection
  beginReflection() { camFade.uCamFade.value = 0; for (const c of this.chunks) if (c.close_) { if (c.card) c.card.visible = false; if (c.lo) c.lo.visible = true; } }
  endReflection() { camFade.uCamFade.value = 1; for (const c of this.chunks) if (c.close_) { if (c.card) c.card.visible = true; if (c.lo) c.lo.visible = false; } }
}
