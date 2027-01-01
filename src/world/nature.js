// Scanned nature (Poly Haven, CC0): moss-grown rocks, stumps, fallen trunks, wild flowers and nettles, a ring of stones for a fire
// by the lake (and beside it, from work/blender/wayside.py, a bench under a paper umbrella). Thousands stand on the island; only those near the camera are drawn, from pools that are refilled as it moves.
import * as THREE from 'three';
import { mulberry32, clamp } from '../core/noise.js';
import { at as put3, wayside } from './craft.js';
import { PLAY_CENTER, KHATA, LAKE, LAKE_TABLE, forestDensity, lakeDist, coastDist, PATH_SAMPLES } from './layout.js';

const seasonU = { uSnowN: { value: 0 }, uWetN: { value: 0 } };
function snowy(m, k = 1, rock = false) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, seasonU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vNN;')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        vNN = objectNormal;
        #ifdef USE_INSTANCING
          vNN = mat3(instanceMatrix) * vNN;
        #endif
        vNN = normalize(mat3(modelMatrix) * vNN);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSnowN, uWetN; varying vec3 vNN;')
      .replace('#include <color_fragment>', `#include <color_fragment>\n ${rock ? 'float rl = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)); diffuseColor.rgb = mix(vec3(rl), diffuseColor.rgb, 0.45) * vec3(2.3, 2.25, 2.1); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.19, 0.05) * (0.5 + rl * 7.0), smoothstep(0.45, 0.9, vNN.y + rl) * 0.6);' : ''} diffuseColor.rgb *= 1.0 - 0.25 * uWetN; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.7, 0.735, 0.79), uSnowN * smoothstep(0.4, 0.75, vNN.y) * ${k.toFixed(2)});`);
  };
  m.customProgramCacheKey = () => 'scan' + k + rock;
  return m;
}
// a mesh of the packed file as a plain float geometry about its own foot
function plain(o) {
  o.updateWorldMatrix(true, false);
  const src = o.geometry, g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) { const a = src.attributes[k]; if (!a) continue; const f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) f[i * a.itemSize + j] = a.getComponent(i, j); g.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize)); }
  g.setIndex(src.index); g.applyMatrix4(o.matrixWorld); g.computeBoundingBox();
  const b = g.boundingBox; g.translate(-(b.min.x + b.max.x) / 2, 0, -(b.min.z + b.max.z) / 2); g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}
// the nearest of many: items { m: Matrix4, x, z, k: which shape }
class Pool {
  constructor(scene, shapes, items, radius, cap, shadow) {
    this.items = items; this.r = radius; this.cap = cap; this.at = new THREE.Vector3(1e9, 0, 0); this.step = radius * 0.09;
    this.meshes = shapes.map(({ g, m }) => { const im = new THREE.InstancedMesh(g, m, cap); im.count = 0; im.frustumCulled = false; im.castShadow = shadow; im.receiveShadow = true; scene.add(im); return im; });
  }
  update(c, force) {
    if (!force && Math.hypot(c.x - this.at.x, c.z - this.at.z) < this.step) return false;
    this.at.copy(c); const n = this.meshes.map(() => 0), r2 = this.r * this.r;
    for (const it of this.items) { const d = (it.x - c.x) ** 2 + (it.z - c.z) ** 2; it.near = d < r2 && n[it.k] < this.cap; if (it.near) this.meshes[it.k].setMatrixAt(n[it.k]++, it.m); }
    this.meshes.forEach((im, i) => { im.count = n[i]; im.visible = n[i] > 0; im.instanceMatrix.needsUpdate = true; });
    return true;
  }
}

export class Nature {
  constructor(app, scene, gltf) {
    this.app = app; const { terrain, colliders, forest } = app, by = {};
    gltf.scene.updateMatrixWorld(true);
    for (const n of gltf.scene.children) { by[n.name] = []; n.traverse((o) => { if (o.isMesh) by[n.name].push(o); }); }
    const mats = new Map(), mat = (o, plant) => { let m = mats.get(o.material); if (!m) { m = o.material; m.metalness = 0; if (plant) { m.side = THREE.DoubleSide; m.transparent = false; m.alphaTest = 0.45; m.roughness = 0.9; } snowy(m, plant ? 0.8 : 1, /rock/.test(m.name + o.name + (o.parent?.name || ''))); mats.set(o.material, m); } return m; };
    const shapes = (id, plant) => (by[id] || []).map((o) => ({ g: plain(o), m: mat(o, plant) }));
    const rnd = mulberry32(77), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), N = new THREE.Vector3(), q2 = new THREE.Quaternion();
    this.pools = [];
    const slope = (x, z) => N.set(terrain.height(x - 0.8, z) - terrain.height(x + 0.8, z), 1.6, terrain.height(x, z - 0.8) - terrain.height(x, z + 0.8)).normalize();
    const free = (x, z, r, path) => terrain.pathDistAt(x, z) > path && lakeDist(x, z) > 1.1 && colliders.blockTop(x, z, r, terrain.height(x, z) + 0.1) === -Infinity && Math.hypot(x - KHATA.x, z - KHATA.z) > 17;
    const place = (x, z, s, yaw, sink = 0, tilt = 1) => { q.setFromAxisAngle(up, yaw); q2.setFromUnitVectors(up, slope(x, z)); q2.slerp(new THREE.Quaternion(), 1 - tilt).multiply(q); return new THREE.Matrix4().compose(new THREE.Vector3(x, terrain.height(x, z) - sink, z), q2, new THREE.Vector3(s, s, s)); };

    // ---- rocks: within reach the forest's boulders are the scanned ones
    const lies = ({ g: { boundingBox: b } }) => { const x = b.max.x - b.min.x, z = b.max.z - b.min.z; return b.max.y < 0.46 * Math.max(x, z) && Math.min(x, z) > 0.6 * Math.max(x, z); };   // not the slabs meant for walls
    const rk = [...shapes('rock_moss_set_01'), ...shapes('rock_moss_set_02')].filter(lies);
    if (rk.length && forest.rocks) {
      for (const m of app.trail?.plainBoulders || []) m.visible = false;
      const items = [...forest.rocks, ...(app.trail?.boulders || [])].map((r, i) => {
        const k = i % rk.length, b = rk[k].g.boundingBox, w = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2, h = b.max.y;
        // same place, turn and size: its top where the collider's is, its foot in the ground
        const s = r.s * 1.12 / w; q.copy(r.q);
        return { x: r.x, z: r.z, k, rock: r, m: new THREE.Matrix4().compose(new THREE.Vector3(r.x, r.y - r.s * 0.14, r.z), q, new THREE.Vector3(s * (r.w || 1), Math.min(s * 1.1, r.s * 0.72 / h), s)) };
      });
      // a wide flat stone on a bank must not hang over its low side: lay it with the slope, then let it down until its rim is in the earth
      const v = new THREE.Vector3(), yw = new THREE.Vector3(), rim = (it, g) => { const b = g.boundingBox; let o = -9; for (let a = 0; a < 10; a++) { v.set((b.min.x + b.max.x) / 2 + (b.max.x - b.min.x) * 0.42 * Math.sin(a * 0.628), 0, (b.min.z + b.max.z) / 2 + (b.max.z - b.min.z) * 0.42 * Math.cos(a * 0.628)).applyMatrix4(it.m); o = Math.max(o, v.y - terrain.height(v.x, v.z)); } return o; };
      for (const it of items) { const g = rk[it.k].g; if (rim(it, g) < 0.12 || it.rock.s > 4) continue; const e = it.m.elements, sc = new THREE.Vector3(), ps = new THREE.Vector3(); it.m.decompose(ps, q, sc); yw.set(1, 0, 0).applyQuaternion(q); q2.setFromUnitVectors(up, slope(it.x, it.z)).multiply(q.setFromAxisAngle(up, Math.atan2(-yw.z, yw.x))); it.m.compose(ps, q2, sc); const o = rim(it, g); if (o > 0.06) e[13] -= Math.min(o - 0.06, it.rock.s * 0.5); }
      // the ridge trail's treads: flat stones bedded in the slope, tops just proud of the ground
      (app.trail?.steps || []).forEach((r, i) => { const k = (i * 7) % rk.length, b = rk[k].g.boundingBox, w = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2, s = r.s / w, hy = 0.26 / b.max.y; q.setFromAxisAngle(up, r.yaw); q2.setFromUnitVectors(up, slope(r.x, r.z)); q2.slerp(new THREE.Quaternion(), 0.35).multiply(q);
        items.push({ x: r.x, z: r.z, k, rock: r, m: new THREE.Matrix4().compose(new THREE.Vector3(r.x, r.y - 0.2, r.z), q2, new THREE.Vector3(s * 1.15, hy, s * 0.8)) }); });
      this.rocks = new Pool(scene, rk, items, 110, 60, true);
    }
    // ---- stumps and fallen trunks among the trees, most of them in sight of a path
    const stumps = [], trunks = [], ps = PATH_SAMPLES.flat(), box = (id) => (by[id]?.length ? plain(by[id][0]).boundingBox : null);
    const T = box('dead_tree_trunk_02');
    for (let i = 0; i < 2600 && (stumps.length < 90 || trunks.length < 46); i++) {
      let x, z; if (rnd() < 0.7) { const p = ps[Math.floor(rnd() * ps.length)], a = rnd() * 6.28, r = 3 + rnd() * 12; x = (p[0]) + Math.sin(a) * r; z = (p[1]) + Math.cos(a) * r; } else { const a = rnd() * 6.28, r = 120 + rnd() * 240; x = PLAY_CENTER.x + Math.sin(a) * r; z = PLAY_CENTER.z + Math.cos(a) * r; }
      if (forestDensity(x, z) < 0.35 || coastDist(x, z) < 14 || slope(x, z).y < 0.9) continue;
      const yaw = rnd() * 6.28;
      if (stumps.length < 90 && rnd() < 0.65) { if (!free(x, z, 1.1, 2.6)) continue; const s = 0.75 + rnd() * 0.5; stumps.push({ x, z, k: 0, m: place(x, z, s, yaw, 0.02) }); colliders.addCircle(x, z, 0.42 * s, 'stump', terrain.height(x, z) - 0.5, terrain.height(x, z) + 0.36 * s); }
      else if (T && trunks.length < 46) {
        if (!free(x, z, 2.4, 3.4)) continue; const s = 1.15 + rnd() * 0.6; trunks.push({ x, z, k: 0, m: place(x, z, s, yaw, 0.05) });
        colliders.addBox(x, z, 1.75 * s, 0.28 * s, yaw, 'log', terrain.height(x, z) - 0.8, terrain.height(x, z) + 0.6 * s);
      }
    }
    if (by.tree_stump_01) this.pools.push(new Pool(scene, shapes('tree_stump_01'), stumps, 95, 40, true));
    if (T) this.pools.push(new Pool(scene, shapes('dead_tree_trunk_02'), trunks, 110, 30, true));
    // ---- flowers at the edges of the paths and round the orchard, nettles by stumps and trunks
    const flowers = (id, n, scale, where) => {
      const sh = shapes(id, true); if (!sh.length) return; const items = [];
      for (let i = 0; i < n * 6 && items.length < n; i++) { const w = where(); if (!w) continue; const [x, z] = w; if (terrain.height(x, z) < 0.35 || coastDist(x, z) < 16) continue; const s = scale * (0.75 + rnd() * 0.6); items.push({ x, z, k: Math.floor(rnd() * sh.length), m: place(x, z, s, rnd() * 6.28, 0.01) }); }
      const p = new Pool(scene, sh, items, 32, 90, false); p.flower = true; this.pools.push(p);
    };
    const byPath = (a, b) => () => { const p = ps[Math.floor(rnd() * ps.length)], t = rnd() * 6.28, r = a + rnd() * 2.6, cx = p[0], cz = p[1], x = cx + Math.sin(t) * r, z = cz + Math.cos(t) * r, d = terrain.pathDistAt(x, z); return d > a && d < b ? [x, z] : null; };
    flowers('dandelion_01', 1500, 1.7, byPath(1.3, 3.4)); flowers('celandine_01', 1500, 1.6, () => { const w = byPath(1.4, 3.6)(); return w && forestDensity(...w) > 0.12 ? w : null; });
    flowers('nettle_plant', 1000, 4.2, () => { const L = rnd() < 0.5 ? stumps : trunks, o = L[Math.floor(rnd() * L.length)]; if (!o) return null; const t = rnd() * 6.28, r = 0.8 + rnd() * 1.6; return [o.x + Math.sin(t) * r, o.z + Math.cos(t) * r]; });
    // ---- a ring of stones for a fire, and before it a bench with a red felt under a big paper umbrella: tea for whoever comes, facing the water
    if (by.stone_fire_pit?.length) {
      const g = this.ring = new THREE.Group(), x = LAKE_TABLE.x + 4.2, z = LAKE_TABLE.z + 0.6, y = terrain.height(x, z); g.name = 'stone_fire_pit'; for (const s of shapes('stone_fire_pit')) { const m = new THREE.Mesh(s.g, s.m); m.castShadow = m.receiveShadow = true; g.add(m); }
      g.position.set(x, y, z); g.quaternion.setFromUnitVectors(up, slope(x, z)).multiply(q.setFromAxisAngle(up, 0.4)); scene.add(g); colliders.addBox(x, z, 0.7, 0.7, 0.4, 'campfire', y - 0.4, y + 0.2);
    }
    const tx = LAKE_TABLE.x, tz = LAKE_TABLE.z, yaw = Math.atan2(LAKE.x - tx, LAKE.z - tz), c = Math.cos(yaw), s = Math.sin(yaw), P = (a, b, h = 0) => { const x = tx + a * c + b * s, z = tz - a * s + b * c; return new THREE.Vector3(x, terrain.height(x, z) + h, z); };
    const base = Math.min(...[-0.85, 0.85].flatMap((a) => [-0.4, 0.4].map((b) => P(a, b).y))) + 0.02, pole = P(0.42, -0.78), on = (a, b, h) => P(a, b).setY(base + h);
    this.tea = { bench: put3(tx, base, tz, yaw), kasa: put3(pole.x, pole.y - 0.02, pole.z, yaw + 0.3) };
    colliders.addBox(tx, tz, 0.95, 0.46, yaw, 'bench', base - 1, base + 0.42); colliders.addCircle(pole.x, pole.z, 0.2, 'kasa', pole.y - 1, pole.y + 0.26); colliders.addCircle(pole.x, pole.z, 0.05, 'post', pole.y - 1, pole.y + 2.5);
    this.spots = { table: { seat: on(-0.6, 0.3, 0.44), facing: yaw, approach: P(-0.6, 0.95), shot: { pos: P(-2.5, -2.6, 1.55), look: on(0.5, 2.2, 0.95), fov: 48 } } };
  }
  // the bench and its umbrella, once the wayside things have come
  async lay(loader, scene) { const { kit } = await wayside(loader), g = this.lakeside = new THREE.Group(); g.name = 'lakeside'; scene.add(g); kit.join([['WL_Tea', this.tea.bench], ['WL_Kasa', this.tea.kasa]], 'laketea', g, true); }
  update(env, cam) {
    seasonU.uSnowN.value = env.snowCover; seasonU.uWetN.value = this.app.terrain.uniforms.uWet.value;
    if (this.rocks?.update(cam)) this.app.forest.hideRocks((r) => r.near, this.rocks.items);
    for (const p of this.pools) { p.update(cam); if (p.flower) for (const m of p.meshes) m.visible = m.count > 0 && env.snowCover < 0.4; }
  }
}
