// The lantern works: a small Meiji-style brick mill with a sawtooth kawara roof, on the meadow where the east lake
// trail leaves the lane, its back to the ponderosa stand and its door to the lane. Paper lanterns are made here, by steam:
// the machines (src/world/millworks.js) all hang on one engine and run all day; the lever beside it stops them. The building,
// boiler, racks, office and pipes were modelled in Unreal (work/unreal/factory.py) with their occlusion baked there
// (public/textures/ao/SM_YF_*), and are aged in src/render/aged.js. The lantern-makers' benches (props_factory.glb)
// and the things in the yard (wayside.glb) are from Blender.
import * as THREE from 'three';
import { FACTORY } from './layout.js';
import { damp, clamp } from '../core/noise.js';
import { MillWorks, ENGINE_RATE } from './millworks.js';
import { Kit, lathe, putPieces } from './life.js';
import { age, LOOKS } from '../render/aged.js';
import { at, wayside } from './craft.js';

const HX = 9, HZ = 6, WT = 0.35;                         // inside half sizes and wall thickness (m)
const DOOR = { x0: -4.6, x1: -1.4, h: 3.6 };
const LAMPS = [[-6, -3.9], [-3.6, 0.9], [-6.4, 4.7], [0, -3.9], [0.35, 0.75], [0.2, 4.75], [6, -3.9], [6.1, -0.2], [6.6, 4]];
const GONE = /^YF_(Engine|Flywheel|Shaft|Hangers|Press|GearA|GearB|Cutter|Conveyor|Lamps)$/;      // the first machines, before the mill was rebuilt
const INTERIOR = /^YF_(Floor|Boiler|Racks|Office|Hand[HM]|Pipes|Stock)$/;
const AO_PIECES = ['Floor', 'Walls', 'Roof', 'Boiler', 'Racks', 'Office', 'Stock', 'Pipes', 'Doors', 'Chimney', 'Entrance'];
// the lantern-makers' benches and stools on the hall floor: [node, local x, local z, yaw]
const PROPS = [['lantern_bench', 1.4, -1.25, 0], ['lantern_bench', 3.4, -1.25, 0], ['stool', 1.4, -0.58, 0.3], ['stool', 3.4, -0.58, -0.2]];
// the yard (work/blender/wayside.py): coal by the boiler's wall, bamboo drying in the east sun, a tub of rain with its fire pails either side of the steps, the day's paper just come
const YARD = [['WY_Coal', -4.4, -6.54, Math.PI], ['WY_Canes', 9.52, 3.95, Math.PI / 2], ['WY_Rain', -5.95, 7.04, 0.1], ['WY_Rain', -0.05, 7.04, 2.9], ['WY_Cart', 3.5, 9.7, 3.55]];

export class Factory {
  constructor(scene, terrain, colliders) {
    this.terrain = terrain; this.colliders = colliders;
    const root = this.root = new THREE.Group(); root.name = 'factory';
    // the hall floor stands 1.1 m above its levelled yard (FACTORY.pad), on the stone plinth
    this.floorY = terrain.height(FACTORY.x, FACTORY.z) + 1.1;
    root.position.set(FACTORY.x, this.floorY, FACTORY.z);
    scene.add(root);
    const W = (lx, lz, y = 0) => new THREE.Vector3(FACTORY.x + lx, this.floorY + y, FACTORY.z + lz);
    this.toWorld = W;
    // walls (with the doorway), chimney, the machines and furniture inside
    const box = (lx, lz, hx, hz, tag, y0 = -1e9, y1 = 1e9) => colliders.addBox(FACTORY.x + lx, FACTORY.z + lz, hx, hz, 0, tag, y0, y1);
    const t = WT / 2 + 0.06;
    box(0, -HZ - WT / 2, HX + WT, t, 'wall'); box(-HX - WT / 2, 0, t, HZ + WT, 'wall'); box(HX + WT / 2, 0, t, HZ + WT, 'wall');
    box((-HX - WT + DOOR.x0) / 2, HZ + WT / 2, (DOOR.x0 + HX + WT) / 2, t, 'wall');
    box((DOOR.x1 + HX + WT) / 2, HZ + WT / 2, (HX + WT - DOOR.x1) / 2, t, 'wall');
    colliders.addCircle(FACTORY.x - 7, FACTORY.z - 7.3, 1.05, 'chimney');
    const fy0 = this.floorY - 1.3, fy1 = this.floorY + 6;
    for (const [lx, lz, hx, hz, tag] of [
      [-5.42, -2.5, 2.1, 1.0, 'boiler'], [6.35, -2.5, 2.15, 0.68, 'engine'], [7.68, -1.3, 1.1, 0.6, 'flywheel'], [6.2, -1.6, 0.42, 0.3, 'flywheel'], [7.75, 0.2, 0.22, 0.22, 'shaft'],
      [-6.5, 0.9, 1.05, 0.72, 'stamps'], [-1.3, 1.55, 0.85, 1.2, 'beater'], [1.85, 1.65, 1.07, 1.1, 'calender'], [4.45, 1.6, 0.68, 0.32, 'winder'],
      [-4.5, -5.0, 3.8, 0.82, 'racks'], [7.28, 4.25, 1.74, 1.77, 'office'], [-6.5, 5.25, 0.85, 0.38, 'crates'], [3.8, -3.0, 0.35, 0.35, 'crate'],
      [-7.9, 3.8, 0.62, 0.72, 'barrels'], [1.15, 5.25, 0.62, 0.38, 'sacks'], [2.95, 5.0, 0.66, 0.46, 'paper'],
      [1.4, -1.25, 0.82, 0.33, 'bench'], [3.4, -1.25, 0.82, 0.33, 'bench'], [1.7, -5.75, 1.6, 0.25, 'boards'],
    ]) box(lx, lz, hx, hz, tag, fy0, fy1);
    // the hall floor and the steps down from the door (threshold, then four treads 28 cm apart)
    colliders.addSurface(FACTORY.x, FACTORY.z, HX, HZ, 0, () => this.floorY, 'factory');
    const sz = HZ + 0.95;
    colliders.addSurface(FACTORY.x + (DOOR.x0 + DOOR.x1) / 2, FACTORY.z + sz, (DOOR.x1 - DOOR.x0) / 2 + 0.4, 0.95, 0, (lx, lz) => {
      const L = lz + sz;
      if (L < HZ + WT + 0.08) return this.floorY - 0.02;
      const i = clamp(Math.floor((L - (HZ + WT + 0.08)) / 0.36), 0, 3);
      return this.floorY - 0.02 - 0.28 * i;
    }, 'steps');
    // the steps are solid stone from the side too, and so is the base under the sill (each cheek stops a little short of its tread's edge, out of a climber's way)
    { const cx = (DOOR.x0 + DOOR.x1) / 2, hw = (DOOR.x1 - DOOR.x0) / 2 + 0.36, f = this.floorY, z0 = HZ + WT;
      box(cx, HZ + WT / 2, hw, 0.1, 'sill', -1e9, f - 0.3);
      for (const s of [-1, 1]) for (const [a, b, y] of [[z0 - 0.1, z0 + 0.14, 0.1], [z0 + 0.14, z0 + 0.5, 0.38], [z0 + 0.5, z0 + 0.86, 0.66]]) box(cx + s * hw, (a + b) / 2, 0.04, (b - a) / 2, 'sill', -1e9, f - y); }
    // where things happen
    this.spots = {
      lever: W(5.0, -1.25), leverFacing: Math.PI,
      benches: [1.4, 3.4].map((x) => ({
        seat: W(x, -0.58, 0.46), facing: Math.PI, approach: W(x, -0.05),
        shot: { pos: W(x + 1.35, -0.58 + 1.15, 2.05), look: W(x, -1.25, 0.8), fov: 42 },
      })),
      door: W((DOOR.x0 + DOOR.x1) / 2, HZ + 1.2),
    };
    this.lampSpots = LAMPS.map(([x, z]) => Object.assign(W(x, z, 3.15), { indoor: 2.4, color: new THREE.Color('#ffc48c') }));
    // by day the light comes in at the windows, and off the pale floor
    this.daySpots = [[1.6, 5.2, 2.3], [-8.2, -0.4, 2.4], [5.4, 0.6, 4.3], [-3, 4.6, 2.2]].map(([x, z, y]) => Object.assign(W(x, z, y), { indoor: 3.2, day: true, color: new THREE.Color('#ffe2b8') }));
    this.fireSpot = Object.assign(W(-3.3, -2.5, 0.6), { indoor: 2.2, color: new THREE.Color('#ff7a2e'), fire: true });
    this.chimney = { pos: W(-7, -7.3, 15.6), smoking: false };
    this.running = true; this.spin = 1; this.insideW = 0;      // it is a working mill
    this.chugPhase = 0;
    this.orbit = true;   // inside, the camera keeps orbiting freely, just held within the walls (see CameraRig)
  }

  // the six real lights: the boiler's fire, then what stands nearest, windows by day and lamps by night
  spotsFor(focus, n, lamp) { for (const s of this.lampSpots) s.indoor = 2.4 + 5.2 * lamp;      // the wicks are turned up when the windows go dark
    const near = (a) => a.slice().sort((p, q) => p.distanceToSquared(focus) - q.distanceToSquared(focus)), d = lamp < 0.4 ? 2 : 0; return [this.fireSpot, ...near(this.lampSpots).slice(0, n - 1 - d), ...near(this.daySpots).slice(0, d)]; }
  local(p) { return [p.x - FACTORY.x, p.z - FACTORY.z]; }
  isInside(p) {
    const [lx, lz] = this.local(p);
    return Math.abs(lx) < HX && lz > -HZ && lz < HZ && p.y > this.floorY - 0.5 && p.y < this.floorY + 4.5;
  }
  // the ordinary orbit, kept inside the hall (clear of the walls and under the trusses)
  roomView(t, pos, look, follow) {
    pos.copy(follow || t);
    const lx = clamp(pos.x - FACTORY.x, -HX + 0.5, HX - 0.5), lz = clamp(pos.z - FACTORY.z, -HZ + 0.5, HZ - 0.5);
    pos.set(FACTORY.x + lx, clamp(pos.y, this.floorY + 1.2, this.floorY + 4.2), FACTORY.z + lz);
    // pinned against a wall right behind him: lift the camera so it still looks over his shoulder
    const d = Math.hypot(pos.x - t.x, pos.z - t.z);
    if (d < 1.6) pos.y = Math.max(pos.y, t.y + 1.6 - d * 0.5);
    look.copy(t);
  }

  async load(loader) {
    const [gltf, props] = await Promise.all([loader.loadAsync(import.meta.env.BASE_URL + 'models/factory.glb'), loader.loadAsync(import.meta.env.BASE_URL + 'models/props_factory.glb').catch(() => null)]);
    const tl = new THREE.TextureLoader();
    const tex = async (path, { srgb = true, rep = 1, flip = true, channel = 0 } = {}) => {
      try {
        const t = await tl.loadAsync(path);
        t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.flipY = flip; t.channel = channel; t.anisotropy = 4;
        if (srgb) t.colorSpace = THREE.SRGBColorSpace;
        return t;
      } catch { return null; }
    };
    const [brick, brickN, concrete, grain, grainN] = await Promise.all([
      tex(import.meta.env.BASE_URL + 'textures/factory/brick.jpg', { rep: 1 / 0.9 }), tex(import.meta.env.BASE_URL + 'textures/factory/brick_n.png', { srgb: false, rep: 1 / 0.9 }),
      tex(import.meta.env.BASE_URL + 'textures/factory/concrete.jpg', { srgb: false, rep: 0.5 }), tex(import.meta.env.BASE_URL + 'textures/room/grain.jpg', { srgb: false, rep: 1.2 }), tex(import.meta.env.BASE_URL + 'textures/room/grain_n.png', { srgb: false, rep: 1.2 }),
    ]);
    this.bulbMat = new THREE.MeshBasicMaterial({ color: '#ffd79a' });
    this.fireMat = new THREE.MeshBasicMaterial({ color: '#ff7a24', toneMapped: false });
    this.glassMat = new THREE.MeshStandardMaterial({ color: '#cfd9dc', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.3, depthWrite: false, emissive: '#ffb066', emissiveIntensity: 0 });
    this.litMat = null;
    const bases = new Map();
    const baseFor = (src) => {
      const key = (src.name || '').replace(/^MI_YG_/, '');
      if (bases.has(key)) return bases.get(key);
      let m;
      if (key === 'Bulb') m = this.bulbMat;
      else if (key === 'Fire') m = this.fireMat;
      else if (key === 'Glass') m = this.glassMat;
      else {
        m = src.clone();
        if (/^Brick/.test(key) && brick) { m.map = brick; m.color.set(key === 'BrickDark' ? '#8f7f78' : '#ffffff'); if (brickN) { m.normalMap = brickN; m.normalScale.set(0.9, 0.9); } m.roughness = 0.92; }
        if (/^Concrete/.test(key) && concrete) { m.map = concrete; m.roughness = 0.9; }
        if (/^(Timber|DarkWood)$/.test(key) && grain) { m.map = grain; if (grainN) { m.normalMap = grainN; m.normalScale.set(0.4, 0.4); } }
        if (/^(Iron|Steel|SteelDark|Brass|Copper)$/.test(key)) { m.metalness = Math.min(m.metalness, 0.4); m.roughness = Math.max(0.42, m.roughness); if (key === 'Iron') m.color.set('#4a4440'); if (key === 'SteelDark') m.color.set('#4d5257'); if (grainN && /Iron|Steel/.test(key)) { m.normalMap = grainN; m.normalScale.set(0.22, 0.22); } }
        if (key === 'Kawara') { m.metalness = 0.15; m.roughness = 0.45; }
        if (key === 'LanternLit') { m.emissive = new THREE.Color('#ff5a26'); m.emissiveIntensity = 0; this.litMat = m; }
        if (key === 'Noren' || key === 'NorenCrest') m.side = THREE.DoubleSide;
      }
      m.userData.key = key;
      bases.set(key, m);
      return m;
    };
    const aoDirect = (m) => {
      m.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
          #ifdef USE_AOMAP
            reflectedLight.directDiffuse *= mix(1.0, ambientOcclusion, 0.6);
            reflectedLight.directSpecular *= mix(1.0, ambientOcclusion, 0.6);
          #endif`);
      };
      m.customProgramCacheKey = () => 'ao-direct';
    };
    // a flame behind red paper: bright where you look straight through to it, deep red round the edge
    const paperGlow = (m) => {
      const was = m.onBeforeCompile;
      m.onBeforeCompile = (sh, r) => { was.call(m, sh, r);
        sh.vertexShader = 'varying float vRibY;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRibY = (modelMatrix * vec4(position, 1.0)).y;');
        // paper pasted over split-bamboo hoops 4 cm apart: it dips between them, and the hoop itself shows as a darker line
        sh.fragmentShader = 'varying float vRibY;\n' + sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float ribP = vRibY / 0.042, ribW = 1.0 - smoothstep(0.25, 0.7, fwidth(ribP)), ribT = fract(ribP) - 0.5, ribL = smoothstep(0.36, 0.48, abs(ribT)) * ribW;
        normal = normalize(normal + (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz * ribT * -0.9 * ribW); diffuseColor.rgb *= 1.0 - 0.35 * ribL;`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { totalEmissiveRadiance *= 1.0 - 0.45 * ribL; float through = saturate(dot(normalize(vNormal), normalize(vViewPosition))); totalEmissiveRadiance *= mix(vec3(0.5, 0.22, 0.16), vec3(1.5, 1.75, 1.7), pow(through, 2.4)); }`); };
      m.customProgramCacheKey = () => 'ao-direct-paper';
    };
    const g = gltf.scene, pieces = new Map(), nodes = {};
    this.interiorNodes = [];
    { const out = []; g.traverse((o) => { if (GONE.test(o.name || '') || (o.isMesh && /PaintYellow/.test(o.material.name || ''))) out.push(o); }); for (const o of out) o.parent?.remove(o); }
    g.traverse((o) => {
      if (/^YF_/.test(o.name || '') && !nodes[o.name]) { nodes[o.name] = o; if (INTERIOR.test(o.name)) this.interiorNodes.push(o); }
      if (!o.isMesh) return;
      let n = o; while (n && !/^YF_/.test(n.name || '')) n = n.parent;
      const piece = n ? n.name.slice(3) : null;
      if (piece) { if (!pieces.has(piece)) pieces.set(piece, []); pieces.get(piece).push(o); }
      for (const k of Object.keys(o.geometry.attributes)) {    // meshopt quantized → float, so AO uv1 and normals behave
        const a = o.geometry.attributes[k];
        if (a.normalized || !(a.array instanceof Float32Array)) {
          const f = new Float32Array(a.count * a.itemSize);
          for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c);
          o.geometry.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize));
        }
      }
      o.material = baseFor(o.material);
      const shell = /^(Walls|Roof|Chimney|Entrance|Doors)$/.test(piece || '');
      o.castShadow = shell || piece === 'Boiler'; o.receiveShadow = true;
    });
    const aoMaps = await Promise.all(AO_PIECES.map((k) => (pieces.has(k) ? tex(`${import.meta.env.BASE_URL}textures/ao/SM_YF_${k}.jpg`, { srgb: false, flip: false, channel: 1 }) : null)));
    AO_PIECES.forEach((k, i) => {
      const ao = aoMaps[i]; if (!ao) return;
      const own = new Map();
      for (const o of pieces.get(k)) {
        const b = o.material;
        if (b.isMeshBasicMaterial || b.transparent || !o.geometry.attributes.uv1) continue;
        let m = own.get(b);
        if (!m) { m = b.clone(); m.aoMap = ao; m.aoMapIntensity = 1; aoDirect(m); if (b === this.litMat) paperGlow(m); own.set(b, m); }
        o.material = m;
      }
    });
    this.root.add(g);
    this.model = g;
    // the parts that turn, each about its own axle (glTF: x east, y up, z south)
    const spinner = (name, axis) => { const o = nodes[name]; return o ? { o, q0: o.quaternion.clone(), axis: new THREE.Vector3(...axis) } : null; };
    this.parts = {
      hh: spinner('YF_HandH', [1, 0, 0]), hm: spinner('YF_HandM', [1, 0, 0]),
    };
    // the lever beside the engine (a simple iron handle with a red knob), and lanterns riding the conveyor
    const iron = new THREE.MeshStandardMaterial({ color: '#2b2a28', roughness: 0.5, metalness: 0.5 });
    const lever = new THREE.Group(); lever.position.set(5.0, 0, -1.7);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.22), iron); base.position.y = 0.06; lever.add(base);
    this.leverArm = new THREE.Group(); this.leverArm.position.y = 0.12; lever.add(this.leverArm);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.95, 8), iron); arm.position.y = 0.47; this.leverArm.add(arm);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshStandardMaterial({ color: '#a63a2c', roughness: 0.5 })); knob.position.y = 0.95; this.leverArm.add(knob);
    this.leverArm.rotation.x = -0.45;
    this.root.add(lever);
    // each one paper over bamboo hoops: the paper sinks between the hoops, black lacquered rims hold it top and bottom, and the light of the hall comes through it
    const prof = [], RIBS = 11, N = 77, bow = (v) => 0.104 * (0.6 + 0.4 * Math.sin(Math.PI * (0.08 + 0.84 * v))); for (let k = 0; k <= N; k++) { const v = k / N, dip = Math.abs(Math.sin(Math.PI * v * RIBS)); prof.push(new THREE.Vector2(bow(v) - 0.0042 * Math.pow(dip, 0.7), 0.022 + 0.2 * v)); }
    const ring = (y, r) => [[r - 0.012, y], [r, y], [r, y + 0.022], [r - 0.012, y + 0.022]].map((a) => new THREE.Vector2(...a)), r0 = bow(0) + 0.003;
    const lg = new THREE.LatheGeometry([...ring(0, r0), ...prof, ...ring(0.222, r0), new THREE.Vector2(r0 - 0.014, 0.21), new THREE.Vector2(r0 - 0.016, 0.03), new THREE.Vector2(0, 0.026)], 26);
    const lm = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.82, side: THREE.DoubleSide }); lm.userData.noWeather = true;
    lm.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLan;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLan = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLan; float lh(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }').replace('#include <color_fragment>', `#include <color_fragment>
        float lv = (vLan.y - 0.022) / 0.2, la = atan(vLan.z, vLan.x), rim = step(lv, 0.0) + step(1.0, lv), hoop = 1.0 - smoothstep(0.0, 0.16, abs(fract(lv * ${RIBS}.0 + 0.5) - 0.5)), seam = 1.0 - smoothstep(0.0, 0.05, abs(fract(la * 1.2732) - 0.5));
        float fib = lh(floor(vec2(la * 60.0, vLan.y * 900.0))) * 0.5 + lh(floor(vec2(la * 17.0, vLan.y * 260.0))) * 0.5; diffuseColor.rgb *= (0.86 + 0.2 * fib) * (1.0 - 0.36 * hoop) * (1.0 - 0.16 * seam); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.018, 0.013, 0.012), min(rim, 1.0));`)
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse += diffuseColor.rgb * (0.12 + 0.35 * smoothstep(0.1, 0.75, lv)) * (1.0 - min(rim, 1.0));');
    }; lm.customProgramCacheKey = () => 'conveyor-lantern';
    const works = new THREE.Group(); works.name = 'millworks'; this.root.add(works); this.interiorNodes.push(works); this.works = new MillWorks(works, lg, lm);
    this.works.onThud = (i, x, z) => { this.thud = (this.thud || 0) + 1; if (this.ears) { const d = this.ears.distanceTo(this.toWorld(x, z, 0.6)); if (d < 30) this.audio?.fx?.('stamp', { vol: 0.34 * (1 - d / 30) ** 1.6, rate: 0.92 + i * 0.05, rev: this.insideW > 0.5 ? 0.3 : 0.12 }); } };
    this.oilLamps(works); this.layFloor(pieces); this.mend(pieces, works);
    // the yard and workshop props
    if (props) {
      const src = {};
      props.scene.traverse((o) => { if (o.parent === props.scene) src[o.name] = o; o.castShadow = o.isMesh; o.receiveShadow = o.isMesh; });
      for (const [name, lx, lz, yaw] of PROPS) {
        const p = src[name]; if (!p) continue; const o = new THREE.Group(); o.name = name; o.add(p.clone());      // (the packed node carries its own offset: it is set down whole)
        o.position.set(lx, 0, lz); o.rotation.y = yaw; this.root.add(o); this.interiorNodes.push(o);
      }
    }
    this.layYard((await wayside(loader)).kit);
    // the two lit chochin under the entrance canopy light the yard at night (shared lantern lights)
    this.yardLanterns = [this.toWorld(-5.05, 7.59, 3.5), this.toWorld(-0.95, 7.59, 3.5)];
    return g;
  }

  layYard(kit) {
    const C = this.colliders, items = [];
    for (const [name, lx, lz, yaw] of YARD) {
      const y = this.terrain.height(FACTORY.x + lx, FACTORY.z + lz), c = Math.cos(yaw), s = Math.sin(yaw), on = (a, b) => [FACTORY.x + lx + a * c + b * s, FACTORY.z + lz - a * s + b * c]; items.push([name, at(lx, y - this.floorY - 0.01, lz, yaw)]);
      if (name === 'WY_Coal') C.addBox(...on(0, 0.7), 1.0, 0.7, yaw, 'coal', y - 1, y + 0.62);
      else if (name === 'WY_Canes') { C.addBox(...on(0, 1.19), 1.3, 0.28, yaw, 'canes', y - 1, y + 0.36); C.addBox(...on(0, 0.48), 1.2, 0.46, yaw, 'canes', y - 1, y + 2.3); }
      else if (name === 'WY_Rain') C.addCircle(...on(0, 0), 0.43, 'raintub', y - 1, y + 1.4);
      else { C.addBox(...on(-0.14, 0), 1.0, 0.6, yaw, 'cart', y - 1, y + 1.12); C.addBox(...on(1.3, 0), 0.44, 0.36, yaw, 'shafts', y - 1, y + 0.34); }
    }
    kit.join(items, 'yard', this.root, true);
  }

  // one floor of flagstones wall to wall (the first one was poured slabs with joints between), darkened where things stand on it
  layFloor(pieces) {
    const old = pieces.get('Floor') || []; let src = null; for (const o of old) { if (o.material.userData.key === 'Concrete1') src ||= o; o.parent?.remove(o); } if (!src) return;
    const NX = 270, NZ = 180, d = new Uint8Array(NX * NZ), F = [[-5.42, -2.5, 2.05, 0.95], [6.4, -2.5, 2.05, 0.58], [7.75, -1.16, 0.21, 0.18], [7.75, 0.2, 0.21, 0.21], [-6.55, 1.05, 0.95, 0.33], [-7.5, 1.5, 0.05, 0.4], [-5.6, 1.5, 0.05, 0.4], [-1.1, 1.55, 0.56, 1.13], [1.18, 1.65, 0.05, 0.45], [2.62, 1.65, 0.05, 0.45], [1.3, 0.79, 0.06, 0.22], [2.5, 0.79, 0.06, 0.22], [1.3, 2.51, 0.06, 0.22], [2.5, 2.51, 0.06, 0.22], [4.5, 1.6, 0.6, 0.23],
      [7.28, 4.25, 1.72, 1.75], [-7.0, 5.2, 0.32, 0.32], [-6.4, 5.2, 0.32, 0.32], [-5.6, 5.4, 0.27, 0.27], [3.8, -3.0, 0.32, 0.32], [-8.2, 4.2, 0.26, 0.26], [-8.2, 3.4, 0.26, 0.26], [-7.6, 3.8, 0.26, 0.26], [1.15, 5.25, 0.6, 0.3], [2.95, 5.0, 0.6, 0.55], [1.4, -1.25, 0.78, 0.28], [3.4, -1.25, 0.78, 0.28], [1.4, -0.58, 0.16, 0.16], [3.4, -0.58, 0.16, 0.16], [1.7, -5.66, 1.5, 0.1]];
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = -HX + (i + 0.5) / NX * 2 * HX, z = -HZ + (j + 0.5) / NZ * 2 * HZ; let k = 1 - 0.34 * Math.exp(-(HX - Math.abs(x)) / 0.35); k *= 1 - 0.34 * Math.exp(-(HZ - Math.abs(z)) / 0.35) * (z > 0 && x > DOOR.x0 && x < DOOR.x1 ? 0.2 : 1); for (const [cx, cz, hx, hz] of F) { const dx = Math.max(0, Math.abs(x - cx) - hx), dz = Math.max(0, Math.abs(z - cz) - hz), q = Math.hypot(dx, dz); if (q < 1.2) k *= 1 - (q ? 0.5 * Math.exp(-q / 0.16) + 0.14 * Math.exp(-q / 0.5) : 0.72); } d[j * NX + i] = Math.round(255 * k); }
    const ao = new THREE.DataTexture(new Uint8Array(NX * NZ * 4).map((_, i) => (i % 4 === 3 ? 255 : d[i >> 2])), NX, NZ); ao.magFilter = ao.minFilter = THREE.LinearFilter; ao.channel = 1; ao.needsUpdate = true;
    const g = new THREE.PlaneGeometry(2 * HX, 2 * HZ, 1, 1); g.rotateX(-Math.PI / 2); const P = g.attributes.position, uv1 = new Float32Array(8); for (let i = 0; i < 4; i++) { uv1[i * 2] = (P.getX(i) + HX) / (2 * HX); uv1[i * 2 + 1] = (P.getZ(i) + HZ) / (2 * HZ); } g.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
    const m = src.material.clone(); m.aoMap = ao; m.aoMapIntensity = 1; m.onBeforeCompile = src.material.onBeforeCompile; m.customProgramCacheKey = src.material.customProgramCacheKey; m.userData.key = 'Concrete1'; const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.name = 'YF_Flags'; this.root.add(o); this.interiorNodes.push(o);
  }
  // steam radiators have no business in a mill of the 1880s: take them off the pipes, run the drops down through the floor, and
  // stand drying boards against the wall instead, washi brushed out on them
  mend(pieces, works) {
    const v = new THREE.Vector3(); this.root.updateMatrixWorld(true); const inv = this.root.matrixWorld.clone().invert();
    for (const o of pieces.get('Pipes') || []) { if (o.material.userData.key !== 'Iron') continue; const g = o.geometry, P = g.attributes.position, ix = g.index.array, M = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), out = []; for (let i = 0; i < ix.length; i += 3) { let y = 0, z = 0; for (let k = 0; k < 3; k++) { v.fromBufferAttribute(P, ix[i + k]).applyMatrix4(M); y += v.y / 3; z += v.z / 3; } if (!(y > 1.1 && y < 2.98 && z < -5.5)) out.push(ix[i], ix[i + 1], ix[i + 2]); } g.setIndex(out); }
    // the foot of the brick wall stands behind the stone base and shows in its joints: there it is lime mortar, not red brick
    for (const o of [...(pieces.get('Walls') || [])]) {
      if (o.material.userData.key !== 'Brick') continue; const g = o.geometry, P = g.attributes.position, ix = g.index.array, M = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), wall = [], bed = [];
      for (let i = 0; i < ix.length; i += 3) { let lo = 9, hi = -9, x = 0, z = 0; for (let k = 0; k < 3; k++) { v.fromBufferAttribute(P, ix[i + k]).applyMatrix4(M); lo = Math.min(lo, v.y); hi = Math.max(hi, v.y); x += v.x / 3; z += v.z / 3; } if (hi < 0.75 && hi > 0.004 && z > 5.9 && x > DOOR.x0 && x < DOOR.x1) continue; (hi < 0.6 && (Math.abs(x) > 9.2 || Math.abs(z) > 6.2) ? bed : wall).push(ix[i], ix[i + 1], ix[i + 2]); }
      if (!bed.length) continue; const b = g.clone(); b.setIndex(bed); g.setIndex(wall); const m = new THREE.MeshStandardMaterial({ color: '#6f6a60', roughness: 0.95 }); m.name = 'Mortar'; m.userData.key = 'Grout';
      const q = new THREE.Mesh(b, m); q.name = 'YF_bed'; q.receiveShadow = true; q.position.copy(o.position); q.quaternion.copy(o.quaternion); q.scale.copy(o.scale); o.parent.add(q);
    }
    // the stone base ran on across the doorway, knee high: it stops at the jambs, and the sill is level with the floor
    for (const o of pieces.get('Walls') || []) {
      if (o.material.userData.key === 'Brick') continue; const P = o.geometry.attributes.position, ix = o.geometry.index?.array; if (!ix) continue;
      const M = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), back = M.clone().invert(), out = [], q = [0, 1, 2].map(() => new THREE.Vector3()), a = DOOR.x0 - 0.02, b = DOOR.x1 + 0.02, mid = (a + b) / 2; let cut = 0;
      for (let i = 0; i < ix.length; i += 3) {
        q.forEach((w, n) => w.fromBufferAttribute(P, ix[i + n]).applyMatrix4(M)); const inn = q.map((w) => w.x > a && w.x < b), n = inn.filter(Boolean).length;
        if (!n || Math.min(q[0].z, q[1].z, q[2].z) < HZ - 0.1 || Math.max(q[0].y, q[1].y, q[2].y) > 0.75 || Math.max(q[0].y, q[1].y, q[2].y) < 0.004) { out.push(ix[i], ix[i + 1], ix[i + 2]); continue; }
        cut++; const low = Math.min(q[0].y, q[1].y, q[2].y) < -0.004;
        if (n === 3 && !low) continue;      // all of it in the opening and above the floor: gone
        q.forEach((w, m) => { if (!inn[m]) return; if (n === 3) w.y = Math.min(w.y, -0.004); else w.x = w.x < mid ? a : b; w.applyMatrix4(back); P.setXYZ(ix[i + m], w.x, w.y, w.z); });
        out.push(ix[i], ix[i + 1], ix[i + 2]);
      }
      if (cut) { o.geometry.setIndex(out); P.needsUpdate = true; o.geometry.computeBoundingSphere(); }
    }
    const k = new Kit(); for (const x of [-3, 1]) k.rod('Copper', [x, 0, -5.6], [x, 3.1, -5.6], 0.036).put('Iron', lathe([[0.036, 0], [0.09, 0], [0.09, 0.02], [0.05, 0.03], [0.036, 0.05]], 20), x, 0, -5.6);
    k.put('Timber', new THREE.BoxGeometry(DOOR.x1 - DOOR.x0 - 0.02, 0.05, 0.3, 24, 1, 2), (DOOR.x0 + DOOR.x1) / 2, -0.004, HZ + 0.33);      // a worn threshold board
    k.bake(works, (key) => { const m = new THREE.MeshStandardMaterial(); m.name = 'drop-' + key; m.userData.key = key; return age(m, LOOKS[key], { local: true, ceil: 5.2 }); }, { name: 'YF_drop' });
    this.boardsAt = [[0.32, 0.17], [1.72, 0.15], [2.32, 0.19], [2.98, 0.16]];
  }
  dryingBoards(props, mat) { for (const [x, a] of this.boardsAt || []) { const g = putPieces(props, 'HP_Board', mat, this.works.root); g.position.set(x, 0.005, -5.98 + 1.95 * Math.sin(a) + 0.04); g.rotation.set(-a, 0, Math.sin(x * 9) * 0.02); } }

  // tin-shaded oil lamps on long hooks, stirring a little in the draught of the belts
  oilLamps(into) {
    const k = new Kit(); k.rod('Iron', [0, 1.42, 0], [0, 0.36, 0], 0.005).put('Iron', new THREE.TorusGeometry(0.03, 0.005, 6, 16), 0, 0.33, 0).put('Tin', lathe([[0.03, 0.3], [0.045, 0.27], [0.2, 0.17], [0.205, 0.162], [0.2, 0.16], [0.043, 0.262], [0.03, 0.29]], 30), 0, 0, 0);
    for (const s of [-1, 1]) k.rod('Iron', [s * 0.03, 0.27, 0], [s * 0.115, 0.05, 0], 0.004).rod('Iron', [s * 0.115, 0.05, 0], [s * 0.08, -0.13, 0], 0.004);
    k.put('Brass', lathe([[0, -0.2], [0.05, -0.2], [0.075, -0.18], [0.09, -0.14], [0.08, -0.1], [0.035, -0.075], [0.035, -0.05], [0.045, -0.045], [0.04, -0.02], [0, -0.02]], 26), 0, 0, 0);
    const g = new THREE.Group(), mat = (key) => { const m = new THREE.MeshStandardMaterial(); m.name = 'lamp-' + key; m.userData.key = key; const L = key === 'Tin' ? { ...LOOKS.EnamelIn, c: '#5b5a4e', flake: 0.36, s: 0.5 } : LOOKS[key]; if (key === 'Tin') m.side = THREE.DoubleSide; return age(m, L, { local: true, soot: 0, damp: 0, runs: 0, dust: 0 }); };
    k.bake(g, mat); const gl = new THREE.Mesh(lathe([[0.028, -0.02], [0.044, 0.03], [0.042, 0.06], [0.026, 0.12], [0.022, 0.2]], 20), this.glassMat), fl = new THREE.Mesh(lathe([[0, -0.012], [0.009, 0.0], [0.012, 0.014], [0.007, 0.034], [0, 0.055]], 12), this.bulbMat); g.add(fl, gl);
    this.lampParts = g.children.slice().map((c) => { const m = new THREE.InstancedMesh(c.geometry, c.material, LAMPS.length); m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false; m.name = 'YF_lamp'; into.add(m); return m; });
    this.swayLamps(0);
  }
  swayLamps(t) {
    const m = this._m ||= new THREE.Matrix4(), q = this._q ||= new THREE.Quaternion(), e = this._e ||= new THREE.Euler(), p = this._p ||= new THREE.Vector3(), one = this._o ||= new THREE.Vector3(1.25, 1.25, 1.25), H = 1.75;
    LAMPS.forEach(([x, z], i) => { const a = (Math.sin(t * 1.31 + i * 2.1) * 0.6 + Math.sin(t * 0.83 + i)) * 0.011, b = Math.cos(t * 1.17 + i * 1.7) * 0.01; q.setFromEuler(e.set(b, i, a)); p.set(0, -H, 0).applyQuaternion(q); m.compose(p.set(x + p.x, 3.15 + H + p.y, z + p.z), q, one); for (const l of this.lampParts) l.setMatrixAt(i, m); });
    for (const l of this.lampParts) l.instanceMatrix.needsUpdate = true;
  }

  toggle() { this.running = !this.running; return this.running; }

  update(env, dt, focus, camPos, audio) {
    if (!this.model) return;
    const near = camPos ? camPos.distanceTo(this.root.position) : 0;
    const show = near < 85; this.nearW = clamp((42 - near) / 14, 0, 1);
    for (const o of this.interiorNodes) o.visible = show;
    this.insideW = damp(this.insideW, focus && this.isInside(focus) ? 1 : 0, 3, dt);
    const lamp = env.lampFactor;
    this.bulbMat.color.setRGB(1, 0.84, 0.6).multiplyScalar(0.3 + lamp * 1.1);
    if (this.litMat) { this.lit ||= (() => { const s = new Set([this.litMat]); this.root.traverse((o) => { if (o.material?.userData?.key === 'LanternLit') s.add(o.material); }); return s; })(); for (const m of this.lit) m.emissiveIntensity = lamp * 1.25; }      // the paper by the door is drawn with a copy that carries its baked shade
    this.glassMat.emissiveIntensity = lamp * 0.55;
    // the machines: they gather way slowly when the lever goes down, and run down slower still when it comes up
    this.spin = damp(this.spin, this.running ? 1 : 0, this.running ? 0.55 : 0.3, dt);
    const s = this.spin, t = env.elapsed; this.ears = focus; this.audio = audio;
    if (show && this.works) { this.works.pose(Math.min(dt, 0.05), ENGINE_RATE * (s < 0.004 ? 0 : s), t); this.swayLamps(t); }
    const P = this.parts, q = new THREE.Quaternion();
    const turn = (pt, ang) => { if (pt) pt.o.quaternion.copy(pt.q0).multiply(q.setFromAxisAngle(pt.axis, ang)); };
    // the wall clock keeps the valley's time
    const h = env.hour;
    turn(P.hh, ((h % 12) / 12) * Math.PI * 2); turn(P.hm, (h % 1) * Math.PI * 2);
    this.leverArm.rotation.x = damp(this.leverArm.rotation.x, this.running ? 0.45 : -0.45, 6, dt);
    // the boiler's fire breathes; brighter with the draught when the engine runs
    const f = 0.82 + 0.12 * Math.sin(t * 2.3) + 0.08 * Math.sin(t * 7.1 + 1.3);
    this.fireMat.color.setRGB(1.0, 0.42, 0.12).multiplyScalar((0.55 + 0.9 * s) * f);
    this.fireFlicker = f * (0.6 + 0.6 * s); this.fireSpot.flick = this.fireFlicker;
    this.chimney.smoking = s > 0.25;
    // the exhaust beat: two chuffs a turn, heard near the hall
    if (audio && s > 0.15 && focus && show) {
      const d = focus.distanceTo(this._eng ||= this.toWorld(6.3, -2.5)), ph = Math.floor(this.works.th / Math.PI);
      if (ph !== this.chugPhase && d < 35) audio.fx?.('chug', { vol: 0.17 * s * (1 - d / 35), rate: 0.75 + 0.35 * s, rev: this.insideW > 0.5 ? 0.35 : 0.1 });
      this.chugPhase = ph;
    }
  }
}
