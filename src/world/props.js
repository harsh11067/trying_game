// Placed third-party set pieces, each prepared in Blender (work/blender/*.py) and shrunk with
// work/blender/optimize.mjs:
//  · the old weathered barn at the east edge of the western pasture
//  · a camp table with log stools and a picnic in front of the south-east hut, a bucket by the dock
//  · mossy boulders (diorama rocks, subdivided + displaced in Blender) on the shore, knolls and slope
//  · wildflower drifts — lupines, chamomile, lilies, buttercups, cranesbill — from the diorama atlas
//  · hero trees: a big old spreading tree on two open knolls, a ponderosa stand on the north-east slope
// Foliage sways with the shared tree wind, the old tree leafs out green in spring/summer, turns to
// its own autumn colours, and drops its leaves under snow; flowers bloom spring→summer.
import * as THREE from 'three';
import { treeUniforms } from './trees.js';
import { CABINS, DOCK } from './layout.js';
import { mulberry32, clamp } from '../core/noise.js';

const BARN = { x: -88, z: 36, yaw: 1.25, hx: 9.4, hz: 7.9 };
// two open knolls (local prominence ~1.5 m, ≥25 m from paths, huts and other hero trees)
const OLD_TREES = [{ x: 112, z: 60, yaw: 0.7, s: 1.0 }, { x: -152, z: 0, yaw: 2.4, s: 0.8 }];
// open, gently sloping meadow between the lake's east end and the forest edge
const STAND = { x: 146, z: -99, r: 24 };
const BOULDERS = [
  // [mesh, x, z, yaw, scale]
  ['rock_mid', 121, 67, 0.4, 1.0], ['rock_small', 104.5, 51, 1.9, 1.0],       // eastern knoll
  ['rock_slab', -160, -8, 2.2, 1.0], ['rock_small', -143, 9, 0.6, 0.8],       // western knoll
  ['rock_big', -39.5, -112.6, 0.6, 0.8], ['rock_small', -35.5, -110.5, 2.5, 0.9], // west shore
  ['rock_mid', 68.5, -114, 1.2, 0.9], ['rock_slab', 90.5, -121.5, 0.4, 0.8],  // east shore
  ['rock_big', 154, -90, 2.0, 0.7], ['rock_mid', 136, -110, 0.3, 0.8], ['rock_small', 161, -106, 1.0, 1.1], // stand
];
const ROCK_COLLIDER = { rock_big: [2.0, 2.65], rock_mid: [0.95], rock_slab: [0.85, 1.25], rock_small: [0.5] };

// wildflower cards: Blender UV rects (u0,u1,v0,v1) of each plant in the diorama atlas + real height (m)
const FLOWERS = {
  lupinePurple: { rect: [0.02, 0.34, 0.0, 0.70], h: 1.0 },
  lupinePink: { rect: [0.30, 0.59, 0.0, 0.64], h: 0.95 },
  lupinePair: { rect: [0.22, 0.45, 0.53, 1.0], h: 0.85 },
  chamomile: { rect: [0.0, 0.23, 0.55, 1.0], h: 0.45 },
  lily: { rect: [0.46, 0.64, 0.49, 0.98], h: 0.6 },
  cinquefoil: { rect: [0.62, 1.0, 0.57, 0.99], h: 0.42 },
  buttercup: { rect: [0.58, 1.0, 0.26, 0.58], h: 0.38 },
  cranesbill: { rect: [0.62, 0.97, 0.0, 0.38], h: 0.45 },
};
const MIXES = {
  lupine: { lupinePurple: 0.34, lupinePink: 0.2, lupinePair: 0.34, chamomile: 0.12 },
  meadow: { chamomile: 0.34, cinquefoil: 0.22, buttercup: 0.16, lupinePair: 0.1, lily: 0.1, cranesbill: 0.08 },
  shade: { cranesbill: 0.5, lily: 0.3, chamomile: 0.2 },
};

const UP_VIEW_NORMAL = THREE.ShaderChunk.normal_fragment_begin.replace(
  'normal *= faceDirection;',
  // cards: light both faces like a soft volume instead of flipping the back face into darkness
  'normal = normalize(normal * faceDirection * 0.4 + (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz * 0.6);');

export class Props {
  constructor(scene, loader, terrain, colliders) {
    this.group = new THREE.Group();
    this.group.name = 'props';
    scene.add(this.group);
    this.terrain = terrain; this.colliders = colliders;
    this.u = {
      uOldLeaf: { value: new THREE.Color('#5d8a3c') }, uAutumn: { value: 0 }, uBare: { value: 0 },
      uBloom: { value: 1 },
    };
    const load = (f, fn) => loader.loadAsync(import.meta.env.BASE_URL + 'models/' + f).then((g) => fn.call(this, g.scene)).catch((e) => console.warn('props failed', f, e));
    // flowers go in last among the small pieces so the solid ones' colliders keep drifts out of them
    const solids = Promise.all([load('camp.glb', this.placeCamp), load('bucket.glb', this.placeBucket), load('boulders.glb', this.placeBoulders)]);
    this.ready = Promise.all([
      load('barn.glb', this.placeBarn),
      solids.then(() => load('wildflowers.glb', this.placeFlowers)),
      load('oldtree.glb', this.placeOldTrees),
      Promise.all(['ponderosa.glb', 'ponderosa_shadow.glb'].map((f) => loader.loadAsync(import.meta.env.BASE_URL + 'models/' + f)))
        .then(([a, b]) => this.placeStand(a.scene, b.scene)).catch((e) => console.warn('props failed', 'ponderosa', e)),
    ]);
  }

  // ------------------------------------------------------------ helpers
  // average ground under a rotated footprint (half sizes hx, hz)
  footY(x, z, hx, hz, yaw, fn = 'avg') {
    const c = Math.cos(yaw), s = Math.sin(yaw), hs = [];
    for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) {
      const lx = u * hx, lz = v * hz;
      hs.push(this.terrain.height(x + lx * c + lz * s, z - lx * s + lz * c));
    }
    return fn === 'min' ? Math.min(...hs) : hs.reduce((a, b) => a + b, 0) / hs.length;
  }
  solid(root, { rough = 0.85, metal = 0 } = {}) {
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      const m = o.material;
      if (m) { m.roughness = Math.max(rough, m.roughness ?? 1); m.metalness = metal; m.envMapIntensity = 0.6; }
    });
  }
  // alpha-tested foliage / flower cards with wind, soft two-sided light and season hooks
  foliage(mat, { kind = 'tree' } = {}) {
    mat.alphaTest = 0.5; mat.transparent = false; mat.depthWrite = true; mat.side = THREE.DoubleSide;
    mat.alphaToCoverage = true;
    mat.roughness = 0.85; mat.metalness = 0;
    const u = this.u;
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, treeUniforms, u);
      const sway = kind === 'flower' ? `
          float k = transformed.y * transformed.y;
          transformed.x += sin(uTime * 1.9 + ph * 3.0) * 0.1 * (0.4 + uWind) * k;
          transformed.z += cos(uTime * 1.6 + ph * 2.0) * 0.07 * (0.4 + uWind) * k;
          transformed *= uBloom;` : `
          float hgt = max(transformed.y - 1.5, 0.0);
          float sw = sin(uTime * 0.8 + ph) * 0.012 * uWind * hgt;
          transformed.x += sw; transformed.z += sw * 0.6;
          ${kind === 'leaf' ? `float fl = sin(uTime * 4.3 + dot(transformed, vec3(2.1, 1.7, 2.9)) + ph) * 0.03 * uWind * min(hgt, 4.0) * 0.25;
          transformed += vec3(fl, fl * 0.5, -fl * 0.7);` : ''}`;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime, uWind, uBloom; varying vec3 vPW;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          #ifdef USE_INSTANCING
            vec3 ip = instanceMatrix[3].xyz;
          #else
            vec3 ip = modelMatrix[3].xyz;
          #endif
          float ph = ip.x * 0.13 + ip.z * 0.17;
          ${sway}`)
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
          vec4 pw4 = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            pw4 = instanceMatrix * pw4;
          #endif
          vPW = (modelMatrix * pw4).xyz;`);
      let frag = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uSnow, uAutumn, uBare; uniform vec3 uOldLeaf; varying vec3 vPW;')
        .replace('#include <normal_fragment_begin>', UP_VIEW_NORMAL);
      if (kind === 'leaf' || kind === 'oldleaf') {
        frag = frag.replace('#include <map_fragment>', `#include <map_fragment>
          ${kind === 'oldleaf' ? `
          // the source cards are autumn branches: recolour to the season's green, keep them in autumn
          float L = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
          diffuseColor.rgb = mix(uOldLeaf * L * 2.0, diffuseColor.rgb, uAutumn);
          if (uBare > 0.0 && fract(sin(dot(floor(vPW * 0.9), vec3(12.9898, 78.233, 37.719))) * 43758.5453) < uBare) discard;` : `
          // the needle cards are pale yellow-olive; deepen them toward the spruce greens around them
          diffuseColor.rgb *= vec3(0.66, 0.76, 0.62);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.93, 0.96), uSnow * 0.45);`}`);
      }
      sh.fragmentShader = frag;
    };
    mat.customProgramCacheKey = () => 'props-' + kind;
    mat.needsUpdate = true;
  }
  barkSway(mat) {
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, treeUniforms);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime, uWind;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          #ifdef USE_INSTANCING
            vec3 ip = instanceMatrix[3].xyz;
          #else
            vec3 ip = modelMatrix[3].xyz;
          #endif
          float ph = ip.x * 0.13 + ip.z * 0.17;
          float hgt = max(transformed.y - 1.5, 0.0);
          float sw = sin(uTime * 0.8 + ph) * 0.012 * uWind * hgt;
          transformed.x += sw; transformed.z += sw * 0.6;`);
    };
    mat.customProgramCacheKey = () => 'props-bark';
  }
  snowyRock(mat) {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uSnow = treeUniforms.uSnow;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWN;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWN = normalize(mat3(modelMatrix) * objectNormal);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSnow; varying vec3 vWN;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.94, 0.97), uSnow * smoothstep(0.45, 0.8, vWN.y));`);
    };
    mat.customProgramCacheKey = () => 'props-rock';
  }
  // flatten a glTF scene into [{ geo (baked to root space), mat, name }]
  parts(root) {
    root.updateMatrixWorld(true);
    const out = [];
    root.traverse((o) => { if (o.isMesh) out.push({ geo: o.geometry.clone().applyMatrix4(o.matrixWorld), mat: o.material, name: o.name, parent: o.parent?.name }); });
    return out;
  }

  // ------------------------------------------------------------ barn
  placeBarn(barn) {
    // sit it on the average ground of its footprint, slightly sunk so the scanned base slab
    // disappears into the meadow on the uphill side
    const c = Math.cos(BARN.yaw), s = Math.sin(BARN.yaw);
    let sum = 0, n = 0;
    for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0], [0.5, 0], [-0.5, 0]]) {
      const lx = u * BARN.hx, lz = v * BARN.hz;
      sum += this.terrain.height(BARN.x + lx * c + lz * s, BARN.z - lx * s + lz * c); n++;
    }
    barn.position.set(BARN.x, sum / n - 0.18, BARN.z);
    barn.rotation.y = BARN.yaw;
    this.solid(barn);
    this.group.add(barn);
    // its walls as they really stand (the scan is not square to its own middle): the extent of everything at body height
    barn.updateMatrixWorld(true);
    const inv = barn.matrixWorld.clone().invert(), v = new THREE.Vector3(), bx = [1e9, -1e9, 1e9, -1e9], xs = [], zs = [];
    barn.traverse((o) => { if (!o.isMesh) return; const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); const g = v.y - this.terrain.height(v.x, v.z); if (g < 0.3 || g > 2.1) continue; v.applyMatrix4(inv); xs.push(v.x); zs.push(v.z); } });
    xs.sort((a, b) => a - b); zs.sort((a, b) => a - b); const q = (a, k) => a[Math.floor((a.length - 1) * k)];
    [bx[0], bx[1], bx[2], bx[3]] = xs.length ? [q(xs, 0.002), q(xs, 0.998), q(zs, 0.002), q(zs, 0.998)] : [-BARN.hx, BARN.hx, -BARN.hz, BARN.hz];
    v.set((bx[0] + bx[1]) / 2, 0, (bx[2] + bx[3]) / 2).applyMatrix4(barn.matrixWorld);
    this.colliders.addBox(v.x, v.z, (bx[1] - bx[0]) / 2, (bx[3] - bx[2]) / 2, BARN.yaw, 'barn');
    this.barn = barn;
  }

  // ------------------------------------------------------------ camp + bucket
  placeCamp(camp) {
    // in front of the south-east hut, right of its door, long side parallel to the wall
    const c = CABINS[0], D = 4.2 * c.s;
    const lx = 1.3, lz = D / 2 + 3.3, cs = Math.cos(c.yaw), sn = Math.sin(c.yaw);
    const x = c.x + lx * cs + lz * sn, z = c.z - lx * sn + lz * cs, yaw = c.yaw + Math.PI / 2 + 0.12;
    camp.position.set(x, this.footY(x, z, 0.7, 1.05, yaw) - 0.02, z);
    camp.rotation.y = yaw;
    this.solid(camp);
    this.group.add(camp);
    camp.updateMatrixWorld(true);
    this.colliders.addBox(x, z, 0.75, 1.12, yaw, 'table');
    // each stool sits on its own patch of ground
    const p = new THREE.Vector3();
    for (const name of ['stool0', 'stool1']) {
      const st = camp.getObjectByName(name);
      if (!st) continue;
      st.getWorldPosition(p);
      const g = this.terrain.height(p.x, p.z) - 0.03;
      st.position.y += g - (p.y - 0); // node origin is its base centre after rebase in Blender
      this.colliders.addCircle(p.x, p.z, 0.24, 'stool');
    }
    this.camp = camp;
  }
  placeBucket(bucket) {
    // on the bank beside the land end of the dock, away from the path and the lantern
    let x = DOCK.x - 2.1, z = DOCK.z + 4.8;
    for (let i = 0; i < 8 && this.terrain.height(x, z) < 0.2; i++) z += 0.6;
    bucket.position.set(x, this.terrain.height(x, z) - 0.02, z);
    bucket.rotation.set(0.04, 2.1, -0.03);
    this.solid(bucket, { rough: 0.55, metal: 0.35 });
    this.group.add(bucket);
    this.colliders.addCircle(x, z, 0.22, 'bucket');
    this.bucket = bucket;
  }

  // ------------------------------------------------------------ boulders
  placeBoulders(src) {
    const proto = {};
    src.traverse((o) => { if (o.isMesh) proto[o.name] = o; });
    let mat = null;
    for (const [name, x, z, yaw, s] of BOULDERS) {
      const p = proto[name];
      if (!p) continue;
      if (!mat) { mat = p.material; mat.roughness = 0.95; mat.metalness = 0; this.snowyRock(mat); }
      const m = new THREE.Mesh(p.geometry, mat);
      m.geometry.computeBoundingBox();
      const bb = m.geometry.boundingBox, h = (bb.max.y - bb.min.y) * s;
      const hx = (bb.max.x - bb.min.x) * s * 0.45, hz = (bb.max.z - bb.min.z) * s * 0.45;
      m.position.set(x, this.footY(x, z, hx, hz, yaw, 'min') - h * 0.2, z);
      m.rotation.set(0, yaw, 0); m.scale.setScalar(s);
      m.castShadow = true; m.receiveShadow = true;
      this.group.add(m);
      const col = ROCK_COLLIDER[name];
      if (col.length === 2) this.colliders.addBox(x, z, col[0] * s, col[1] * s, yaw, 'rock', m.position.y - 2, m.position.y + bb.max.y * s * 0.94);
      else this.colliders.addCircle(x, z, col[0] * s, 'rock', m.position.y - 2, m.position.y + bb.max.y * s * 0.94);
    }
  }

  // ------------------------------------------------------------ wildflowers
  placeFlowers(src) {
    let map = null;
    src.traverse((o) => { if (o.isMesh && o.material?.map) map = o.material.map; });
    if (!map) return;
    const mat = new THREE.MeshStandardMaterial({ map });
    this.foliage(mat, { kind: 'flower' });
    const rnd = mulberry32(4242), T = this.terrain;
    const lists = Object.fromEntries(Object.keys(FLOWERS).map((k) => [k, []]));
    const huts = CABINS.map((c) => ({ ...c, W: 5.2 * c.s + 1.2, D: 4.2 * c.s + 1.2 }));
    const inHut = (x, z) => huts.some((c) => {
      const dx = x - c.x, dz = z - c.z, cs = Math.cos(c.yaw), sn = Math.sin(c.yaw);
      const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
      return Math.abs(lx) < c.W / 2 && Math.abs(lz) < c.D / 2;
    }) || (() => {
      const dx = x - BARN.x, dz = z - BARN.z, cs = Math.cos(BARN.yaw), sn = Math.sin(BARN.yaw);
      return Math.abs(dx * cs - dz * sn) < BARN.hx + 0.6 && Math.abs(dx * sn + dz * cs) < BARN.hz + 0.6;
    })();
    // keep clear of anything solid already placed (hay bales, lanterns, fences, forest rocks, boulders)
    const near = [];
    const solid = (x, z) => {
      for (const c of this.colliders.nearby?.(x, z, 2, near) ?? []) {
        const dx = x - c.x, dz = z - c.z;
        if (c.type === 'c') { if (dx * dx + dz * dz < (c.r + 0.25) ** 2) return true; continue; }
        const lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
        if (Math.abs(lx) < c.hx + 0.25 && Math.abs(lz) < c.hz + 0.25) return true;
      }
      return false;
    };
    const pick = (mix) => {
      let r = rnd() * Object.values(mix).reduce((a, b) => a + b, 0);
      for (const [k, w] of Object.entries(mix)) { r -= w; if (r <= 0) return k; }
      return Object.keys(mix)[0];
    };
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), pos = new THREE.Vector3();
    const patch = (cx, cz, rad, n, mix) => {
      for (let i = 0; i < n; i++) {
        // drifts are denser in the middle
        const a = rnd() * Math.PI * 2, r = rad * Math.sqrt(rnd()) * (0.5 + 0.5 * rnd());
        const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
        if (T.height(x, z) < 0.35 || T.pathDistAt(x, z) < 1.6 || inHut(x, z) || solid(x, z)) continue;
        const kind = pick(mix), f = FLOWERS[kind], s = f.h * (0.75 + rnd() * 0.5);
        e.set((rnd() - 0.5) * 0.18, rnd() * Math.PI, (rnd() - 0.5) * 0.18);
        m4.compose(pos.set(x, T.height(x, z) - 0.03, z), q.setFromEuler(e), sc.set(s, s, s));
        lists[kind].push(m4.clone());
      }
    };
    // lupine drifts along the sides of every hut and the barn
    for (const c of CABINS) {
      const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw), W = 5.2 * c.s;
      for (const side of [-1, 1]) {
        const lx = side * (W / 2 + 1.8), lz = 0.4;
        patch(c.x + lx * cs + lz * sn, c.z - lx * sn + lz * cs, 2.4, 30, rnd() < 0.6 ? MIXES.lupine : MIXES.meadow);
      }
    }
    {
      const cs = Math.cos(BARN.yaw), sn = Math.sin(BARN.yaw);
      for (const [lx, lz] of [[BARN.hx + 1.8, -4], [BARN.hx + 1.8, 3.5], [-BARN.hx - 1.8, 0], [2, BARN.hz + 1.8]]) {
        patch(BARN.x + lx * cs + lz * sn, BARN.z - lx * sn + lz * cs, 3, 34, MIXES.lupine);
      }
    }
    // meadow flowers ringing the old trees just outside the drip line, shade flowers in the stand
    for (const t of OLD_TREES) for (let k = 0; k < 5; k++) {
      const a = t.yaw + k * 1.3, r = 13 * t.s + rnd() * 4;
      patch(t.x + Math.cos(a) * r, t.z + Math.sin(a) * r, 3.5, 30, MIXES.meadow);
    }
    for (let k = 0; k < 4; k++) {
      const a = k * 1.7 + 0.4, r = STAND.r * (0.4 + rnd() * 0.5);
      patch(STAND.x + Math.cos(a) * r, STAND.z + Math.sin(a) * r, 4, 26, MIXES.shade);
    }
    // scattered meadow drifts
    for (let k = 0, tries = 0; k < 18 && tries < 400; tries++) {
      const x = -190 + rnd() * 360, z = -80 + rnd() * 230;
      if (T.pathDistAt(x, z) < 5 || T.height(x, z) < 0.6 || inHut(x, z)) continue;
      patch(x, z, 3 + rnd() * 4, 26 + Math.floor(rnd() * 30), rnd() < 0.35 ? MIXES.lupine : MIXES.meadow);
      k++;
    }
    this.flowerMeshes = [];
    let total = 0;
    for (const [kind, list] of Object.entries(lists)) {
      if (!list.length) continue;
      const im = new THREE.InstancedMesh(cardGeometry(FLOWERS[kind].rect), mat, list.length);
      list.forEach((m, i) => im.setMatrixAt(i, m));
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      im.receiveShadow = true; im.castShadow = false;
      im.name = 'flowers-' + kind;
      this.group.add(im); this.flowerMeshes.push(im);
      total += list.length;
    }
    this.flowerCount = total;
  }

  // ------------------------------------------------------------ hero trees
  placeOldTrees(src) {
    const parts = this.parts(src);
    for (const p of parts) {
      const leafy = p.mat.map && (p.mat.transparent || p.mat.alphaTest > 0 || /leaf/i.test(p.mat.name));
      if (leafy) this.foliage(p.mat, { kind: 'oldleaf' });
      else { p.mat.roughness = 0.95; p.mat.metalness = 0; this.barkSway(p.mat); }
    }
    this.oldLeaves = [];
    for (const t of OLD_TREES) {
      const g = new THREE.Group();
      for (const p of parts) {
        const m = new THREE.Mesh(p.geo, p.mat);
        m.castShadow = true; m.receiveShadow = true;
        if (p.mat.alphaTest > 0) this.oldLeaves.push(m);
        g.add(m);
      }
      g.position.set(t.x, this.footY(t.x, t.z, 1.8, 1.8, 0, 'min') - 0.25, t.z);
      g.rotation.y = t.yaw; g.scale.setScalar(t.s);
      this.group.add(g);
      this.colliders.addCircle(t.x, t.z, 1.7 * t.s, 'tree');
    }
  }
  placeStand(src, shadowSrc) {
    // three mature ponderosa variants and two young ones, planted as a loose, park-like stand.
    // Shadows come from a thinned, decimated twin of each tree that only the sun's shadow
    // camera sees (layer 1, like the forest's stand-ins).
    const collect = (scn) => {
      const out = [];
      scn.children.forEach((root) => { const ps = this.parts(root); if (ps.length) out.push({ name: root.name, parts: ps }); });
      return out.sort((a, b) => a.name.localeCompare(b.name));
    };
    const variants = collect(src), shadows = shadowSrc ? collect(shadowSrc) : [];
    const mats = new Set();
    for (const v of variants) for (const p of v.parts) {
      if (mats.has(p.mat)) continue; mats.add(p.mat);
      const leafy = p.mat.transparent || p.mat.alphaTest > 0 || /leaves|foliage/i.test(p.mat.name);
      if (leafy) this.foliage(p.mat, { kind: 'leaf' });
      else { p.mat.roughness = 0.95; p.mat.metalness = 0; this.barkSway(p.mat); }
    }
    const rnd = mulberry32(919), T = this.terrain, placed = [], lists = variants.map(() => []);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), sc = new THREE.Vector3();
    for (let tries = 0; tries < 600 && placed.length < 10; tries++) {
      const a = rnd() * Math.PI * 2, r = STAND.r * Math.sqrt(rnd());
      const x = STAND.x + Math.cos(a) * r, z = STAND.z + Math.sin(a) * r;
      const young = placed.length >= 7;
      const vi = young ? 3 + (rnd() < 0.5 ? 0 : 1) : Math.floor(rnd() * 3);
      if (vi >= variants.length) continue;
      if (T.height(x, z) < 0.8 || T.pathDistAt(x, z) < 5) continue;
      if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < (young || p.young ? 5 : 9.5))) continue;
      if (BOULDERS.some(([, bx, bz]) => Math.hypot(bx - x, bz - z) < 4)) continue;
      const s = young ? 0.8 + rnd() * 0.5 : 0.85 + rnd() * 0.35;
      m4.compose(pos.set(x, this.footY(x, z, 0.6, 0.6, 0, 'min') - 0.15, z), q.setFromAxisAngle(up, rnd() * Math.PI * 2), sc.set(s, s * (0.95 + rnd() * 0.12), s));
      lists[vi].push(m4.clone());
      placed.push({ x, z, young });
      this.colliders.addCircle(x, z, young ? 0.3 : 0.42 * s, 'tree');
    }
    const inst = (geo, mat, list) => {
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((m, i) => im.setMatrixAt(i, m));
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      this.group.add(im);
      return im;
    };
    variants.forEach((v, vi) => {
      if (!lists[vi].length) return;
      const sh = shadows[vi]?.parts.length === v.parts.length ? shadows[vi] : null;
      v.parts.forEach((p, pi) => {
        const im = inst(p.geo, p.mat, lists[vi]);
        im.receiveShadow = true; im.castShadow = !sh;
        if (sh) {
          const s = inst(sh.parts[pi].geo, p.mat, lists[vi]);
          s.castShadow = true; s.receiveShadow = false; s.layers.set(1);
        }
      });
    });
    this.standCount = placed.length;
  }

  // ------------------------------------------------------------ per frame (season)
  update(env) {
    const sp = env.springW ?? 0, su = env.summerW ?? 0, au = env.autumnW ?? 0, snow = env.snowCover ?? 0;
    // fresh yellow-green leaf-out in spring, deep green in summer
    this.u.uOldLeaf.value.setRGB(0.42, 0.58, 0.2).lerp(_summerLeaf, su / Math.max(1e-3, sp + su));
    this.u.uAutumn.value = au;
    this.u.uBare.value = clamp((snow - 0.15) / 0.6, 0, 1);
    // the shadow pass doesn't run the leaf-drop discard, so bare trees stop casting leaf shadows
    if (this.oldLeaves) for (const m of this.oldLeaves) m.castShadow = this.u.uBare.value < 0.5;
    this.u.uBloom.value = clamp(sp * 0.8 + su + au * 0.25, 0, 1) * (1 - snow);
  }
}
const _summerLeaf = new THREE.Color(0.22, 0.4, 0.12);

// two crossed, upright cards (height 1, base at y=0) showing one plant of the atlas
function cardGeometry([u0, u1, v0, v1]) {
  const w = (u1 - u0) / (v1 - v0);
  const pos = [], uv = [], nor = [], idx = [];
  for (let k = 0; k < 2; k++) {
    const ax = k === 0 ? 1 : 0, az = k === 0 ? 0 : 1, b = pos.length / 3;
    for (const [sx, sy] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) {
      pos.push(sx * w * ax, sy, sx * w * az);
      // glTF textures are not flipped: three v = 1 - Blender v
      uv.push(sx < 0 ? u0 : u1, 1 - (sy === 0 ? v0 : v1));
      nor.push(0, 1, 0);
    }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}
