// The woods that wrap the valley, plus rocks and undergrowth: firs up the slopes and at their back, beech and oak lower down,
// birches where the light gets in, pines on the dry ground, poplars by the fields and willows with their feet in the lake.
// Each tree near the eye is drawn as itself (one instanced mesh a kind, filled afresh every frame with what is in view);
// beyond that it is one lit picture (woods.js), instanced per 120 m chunk.
import * as THREE from 'three';
import { mulberry32, noise2, fbm, smoothstep } from '../core/noise.js';
import { Woods, KIND, lodU } from './woods.js';
import { mountainHeight } from './mountains.js';
import { forestDensity, lakeDist, LAKE, PLAY_CENTER, TREEHOUSE, CABINS, ORCHARD, BLOSSOM_TREES, DOCK, BRANCH_TREE, START, FACTORY, HIKE, CEDAR_WOOD, KHATA } from './layout.js';
import { cedarSpots } from './cedarwood.js';
import { layerUniforms, GLSL_LAYERS } from './layers.js';
import { camFade } from './camfade.js';

const CHUNK = 120;
const FAR_SECTORS = 20;
const CARD_DIST = 135;   // about twice how far trees are drawn as themselves (the quality setting)
const NEAR_MAX = 240;    // of any one kind
const smoothstep01 = (v) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };

export const CROWN_BASE = 0.24;
const BROAD = new Set(['birch', 'beech', 'oak', 'poplar', 'willow', 'hazel', 'thicket']);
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
  constructor(scene, terrain, env, colliders, renderer, haze, kinds) {
    this.terrain = terrain;
    this.uniforms = { uTime: { value: 0 }, uWind: { value: 0.5 }, uSnow: { value: 0 }, uPine: { value: new THREE.Color('#24402c') } };
    this.woods = new Woods(kinds, renderer, this.uniforms, haze); this.cardDist = CARD_DIST;   // lowered by the adaptive quality in main.js
    this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.sp = new THREE.Sphere(); this.count = new Array(kinds.length).fill(0); this.lodR = CARD_DIST * 0.52;
    const W = this.woods; this.near = kinds.map((k) => { const im = new THREE.InstancedMesh(k.geo, k.mat, NEAR_MAX); im.count = 0; im.frustumCulled = false; im.castShadow = false; im.receiveShadow = true; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.name = 'near-' + k.kind.id; scene.add(im); return im; });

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
    const hash = (x, z, k) => (((Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453) % 1) + 1) % 1;      // choices that must not disturb where everything else stands
    // what grows here: kinds keep to their own ground and stand in companies
    const kindAt = (x, z, h) => {
      const r = hash(x, z, 1), hill = terrain.height(x, z), ld = lakeDist(x, z), edge = 1 - forestDensity(x, z), g = fbm(x * 0.009 + 40, z * 0.009 - 17, 2), g2 = fbm(x * 0.013 - 9, z * 0.013 + 31, 2);
      if (ld < 1.75 && r < 0.3) return ['birch', 9 + 5 * hash(x, z, 2)];
      if (hill > 26 && r > 0.12) return [r < 0.3 ? 'pine' : r < 0.55 ? 'firOld' : 'fir', h];
      if (g > 0.16 && r < 0.82) return ['birch', 9 + 6 * hash(x, z, 2)];
      if (g < -0.2 && r < 0.75) return [r < 0.45 ? 'beech' : 'oak', 10 + 7 * hash(x, z, 2)];
      if (g2 > 0.2 && r < 0.7) return ['pine', 15 + 7 * hash(x, z, 2)];
      if (edge > 0.35 && r < 0.5) return [r < 0.2 ? 'birch' : r < 0.36 ? 'beech' : 'oak', 8 + 6 * hash(x, z, 2)];
      return [r < 0.32 ? 'firOld' : r < 0.93 ? 'fir' : 'pine', h];
    };
    const add = (id, x, y, z, w, h, far, lean = 0.03) => {
      const e = { x, y: y - 0.2, z, h, w, k: KIND[id] }, a = hash(x, z, 5) * 6.283; q.setFromEuler(new THREE.Euler((hash(x, z, 6) - 0.5) * lean * 2, a, (hash(x, z, 7) - 0.5) * lean * 2)); sc.set(w, h, w); e.m = m4.compose(new THREE.Vector3(x, e.y, z), q, sc).clone();
      if (far) getChunk(1e6 + far.sec * CHUNK, 0).far.push(e); else getChunk(x, z).near.push(e); return e;
    };
    const place = (x, z, h, far, gy = null, id = null) => {
      const y = gy ?? terrain.height(x, z); rnd(); rnd();
      if (!id) [id, h] = far ? [hash(x, z, 1) < 0.62 * smoothstep(0.52, 0.72, fbm(x * 0.0065 + 40, z * 0.0065, 2)) * (1 - smoothstep(48, 95, y)) ? ['birch', 'beech', 'oak'][Math.floor(hash(x, z, 3) * 3)] : hash(x, z, 4) < 0.4 ? 'firOld' : 'fir', h] : kindAt(x, z, h);
      if (!far && id.startsWith('fir')) h *= 0.62 + 0.62 * Math.pow(hash(x, z, 8), 0.8);        // saplings, elders and everything between
      const w = h * (0.86 + 0.3 * hash(x, z, 9)) * (id === 'poplar' ? 0.9 : 1);
      // the far ring is only ever seen from inside the valley: a few big angular sectors are plenty
      const sec = Math.floor(((Math.atan2(x - PLAY_CENTER.x, z - PLAY_CENTER.z) + Math.PI) / (Math.PI * 2)) * FAR_SECTORS) % FAR_SECTORS; add(id, x, y, z, w, h, far && { sec });
      this.treeSpots.push({ x, z, h, far, kind: id });
      const r = Math.hypot(x - PLAY_CENTER.x, z - PLAY_CENTER.z);
      if (!far && r < 430) this.stand(colliders, id, x, z, w, h);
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
      for (let i = 0; i < n; i++) place(x + (rnd() - 0.5) * 7, z + (rnd() - 0.5) * 7, 9 + rnd() * 9, false, null, [['oak', 'birch', 'beech', 'fir', 'oak', 'pine'][lone % 6]][0]);
      lone++;
    }
    // willows along the lake, wherever the bank is free
    for (let i = 0, a = 0.4; i < 11; i++, a += 0.571) { for (let t = 0; t < 5; t++) { const e = a + t * 0.09, k = 1.17, x = LAKE.x + Math.cos(e) * LAKE.rx * k, z = LAKE.z + Math.sin(e) * LAKE.rz * k; if (terrain.pathDistAt(x, z) < 4.5 || blocked(x, z) || lakeDist(x, z) < 1.12) continue; place(x, z, 8 + 3.5 * hash(x, z, 2), false, null, 'willow'); break; } }
    // a row of poplars on the way to the lantern works
    for (let i = 0; i < 9; i++) { const x = FACTORY.x - 34 - i * 9.5, z = FACTORY.z + 25 + 2.5 * Math.sin(i * 1.3); if (lakeDist(x, z) < 1.2 || terrain.pathDistAt(x, z) < 2.6 || blocked(x, z)) continue; place(x, z, 15 + 4 * hash(x, z, 2), false, null, 'poplar'); }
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

    // ---- undergrowth: hazel and thickets along the edge of the wood, and seedling firs inside it
    for (let i = 0; i < 1500; i++) {
      const a = hash(i, 1, 11) * Math.PI * 2, rr = 50 + hash(i, 2, 11) * 390, x = PLAY_CENTER.x + Math.cos(a) * rr, z = PLAY_CENTER.z + Math.sin(a) * rr, d = forestDensity(x, z);
      if (d < 0.12 || terrain.pathDistAt(x, z) < 2.6 || blocked(x, z) || lakeDist(x, z) < 1.12) continue;
      const r = hash(x, z, 12), id = d > 0.85 ? 'fir' : r < 0.45 ? 'hazel' : r < 0.85 ? 'thicket' : 'fir', h = id === 'fir' ? 1.2 + 2.6 * r : id === 'hazel' ? 2.2 + 1.8 * hash(x, z, 13) : 1.1 + 1.3 * hash(x, z, 13); add(id, x, terrain.height(x, z) + 0.12, z, h * (0.95 + 0.3 * hash(x, z, 14)), h, null, 0.08); this.stand(colliders, id, x, z, h, h);
    }

    this.chunks = [];
    for (const c of chunks.values()) {
      const list = c.near.length ? c.near : c.far; if (!list.length) continue; const far = !c.near.length;
      const make = (geo, material, share) => { const im = new THREE.InstancedMesh(geo, material, list.length); if (share) { im.instanceMatrix = share.instanceMatrix; im.instanceColor = share.instanceColor; } else { const col = new Float32Array(list.length * 3); list.forEach((e, i) => { im.setMatrixAt(i, e.m); col[i * 3] = e.k; }); im.instanceColor = new THREE.InstancedBufferAttribute(col, 3); } im.computeBoundingSphere(); im.boundingSphere.radius += 14; im.receiveShadow = !far; scene.add(im); return im; };
      c.pic = make(W.card, far ? W.picFar : W.pic); c.isFar = far;
      if (!far) { c.shadow = make(W.shadowGeo, W.shadowMat, c.pic); c.shadow.customDepthMaterial = W.shadowMat; c.shadow.castShadow = true; c.shadow.receiveShadow = false; c.shadow.layers.set(1); }     // only the sun sees these (layer 1)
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
  }

  // What a tree is to someone walking into it: a trunk he cannot pass (a fir's is wrapped in dead limbs and close boughs, so
  // it is held off further out), and round it the boughs that hang at his height, which he has to push his way through.
  stand(colliders, id, x, z, w, h) {
    const fir = id.startsWith('fir'), bush = id === 'hazel' || id === 'thicket', small = fir && h < 6;
    const r = bush ? (id === 'hazel' ? 0.2 : 0.27) * w : small ? 0.15 * w + 0.1 : fir ? Math.min(1.5, 0.075 * w + 0.2) : (id === 'oak' ? 0.034 : id === 'beech' ? 0.025 : 0.016) * w + 0.12;
    const c = colliders.addCircle(x, z, r, bush ? 'bush' : 'tree'); c.h = h; c.w = w; c.broad = BROAD.has(id); c.trunk = bush || small ? r : 0.018 * w + 0.14;
    const b = bush ? r + 0.45 : small ? 0.27 * w : id === 'fir' ? Math.min(3.6, 0.2 * w) : id === 'firOld' ? Math.min(3.0, 0.17 * w) : id === 'willow' ? 0.46 * w : 0;
    if (b > r + 0.2) colliders.addBrush(x, z, b, id === 'willow' ? 'willow' : bush ? 'leaf' : 'fir', id === 'willow' ? 0.2 * w : 0);
  }

  // somebody has walked into this one: it shakes, and is still again after a second or two
  bump(x, z, k) { const b = lodU.uBump.value; if (Math.hypot(b.x - x, b.y - z) > 0.5) b.set(x, z, 0, 0); b.z = Math.max(b.z, 0.035 * k); }
  update(env, camera, at = null) {      // at: somewhere else to draw finely (what the telescope is on)
    this.uniforms.uTime.value = env.elapsed;
    this.uniforms.uWind.value = env.wind;
    { const b = lodU.uBump.value; if (b.z > 0.0005) { b.w += (env.elapsed - (this.bumpT ?? env.elapsed)) * 9.5; b.z *= Math.exp(-Math.max(0, env.elapsed - (this.bumpT ?? env.elapsed)) * 1.7); } this.bumpT = env.elapsed; }
    this.uniforms.uSnow.value = env.snowCover;
    this.uniforms.uPine.value.copy(env.seasonCols.pine).multiplyScalar(2.2); this.uniforms.uPine.value.b *= 0.62; this.uniforms.uPine.value.r *= 1.15;
    this.woods.update(env);
    const cx = at ? at.x : camera.position.x, cz = at ? at.z : camera.position.z; lodU.uLodC.value.set(cx, cz, at ? 1 : 0); const R = this.cardDist * 0.52, R2 = (R + 7.5) ** 2; lodU.uLodR.value = this.lodR = R;
    camera.updateMatrixWorld(); this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const n = this.count.fill(0), sp = this.sp;
    for (const c of this.chunks) {
      const d = Math.hypot(c.center.x - cx, c.center.z - cz);
      if (c.shadow) c.shadow.visible = d < 345;
      if (c.isFar || d > R + 95) continue;
      for (const e of c.near) { const dx = e.x - cx, dz = e.z - cz; if (dx * dx + dz * dz > R2 || n[e.k] >= NEAR_MAX) continue; sp.center.set(e.x, e.y + e.h * 0.55, e.z); sp.radius = e.h * 0.72; if (!this.fr.intersectsSphere(sp)) continue; e.m.toArray(this.near[e.k].instanceMatrix.array, n[e.k]++ * 16); }
    }
    this.near.forEach((im, k) => { im.count = n[k]; im.visible = n[k] > 0; if (n[k]) { im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, n[k] * 16); im.instanceMatrix.needsUpdate = true; } });
  }
  // rocks shown by nature.js as scans just now are left out here
  hideRocks(near, items) {
    const none = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const it of items) { const r = it.rock; if (r.list === undefined || r.hid === !!it.near) continue; r.hid = !!it.near; const im = this.rockMeshes[r.list]; im.setMatrixAt(r.n, near(it) ? none : r.m); im.instanceMatrix.needsUpdate = true; }
  }
  // the lake only needs the pictures of the trees in its reflection
  beginReflection() { camFade.uCamFade.value = 0; lodU.uLodR.value = -100; for (const m of this.near) m.visible = false; }
  endReflection() { camFade.uCamFade.value = 1; lodU.uLodR.value = this.lodR; for (const m of this.near) m.visible = m.count > 0; }
}
