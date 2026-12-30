// The lantern works: a small Meiji-style brick mill with a sawtooth kawara roof, on the meadow where the east lake
// trail leaves the lane, its back to the ponderosa stand and its door to the lane. Paper lanterns are made here:
// a boiler and a steam engine drive a line shaft, which turns a paper press's gears and a conveyor of lanterns;
// finished ones hang on drying racks along the north wall. The building and the machines were modelled in Unreal
// (work/unreal/factory.py) with their occlusion baked there against the whole hall (public/textures/ao/SM_YF_*);
// brick and concrete were rendered from Unreal material graphs (public/textures/factory/). The yard and workshop
// clutter (woodpile, handcart, fire buckets, bamboo, coal, rain tub, lantern-maker's benches) is from Blender
// (props_factory.glb). Pull the lever by the engine to start the machines.
import * as THREE from 'three';
import { FACTORY } from './layout.js';
import { damp, clamp } from '../core/noise.js';

const HX = 9, HZ = 6, WT = 0.35;                         // inside half sizes and wall thickness (m)
const DOOR = { x0: -4.6, x1: -1.4, h: 3.6 };
const LAMPS = [[-6, -4], [-6, 0], [-6, 4], [0, -4], [0, 0], [0, 4], [6, -4], [6, 0], [6, 4]];
const INTERIOR = /^YF_(Floor|Boiler|Engine|Flywheel|Shaft|Hangers|Press|Gear[AB]|Cutter|Conveyor|Racks|Office|Hand[HM]|Lamps|Pipes|Stock)$/;
const AO_PIECES = ['Floor', 'Walls', 'Roof', 'Boiler', 'Engine', 'Press', 'Cutter', 'Conveyor', 'Racks', 'Office', 'Stock', 'Pipes', 'Doors', 'Chimney', 'Entrance'];
// Blender props: [node, local x, local z, yaw, on the hall floor (else on the ground outside)]
const PROPS = [
  ['woodpile', 2.6, -7.05, 0, false], ['coal', -4.4, -7.7, 0.4, false],
  ['buckets', -5.8, 6.72, 0, false], ['tub', -0.5, 7.0, 0.6, false], ['handcart', 3.4, 9.8, 0.55, false],
  ['bamboo_rack', 9.78, 3.1, Math.PI / 2, false],
  ['lantern_bench', 1.4, -1.25, 0, true], ['lantern_bench', 3.4, -1.25, 0, true], ['stool', 1.4, -0.58, 0.3, true], ['stool', 3.4, -0.58, -0.2, true],
];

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
      [-5.42, -2.5, 2.1, 1.0, 'boiler'], [6.3, -2.5, 1.7, 0.72, 'engine'], [7.6, -1.45, 1.25, 0.25, 'flywheel'], [7.6, -0.7, 0.12, 0.7, 'belt'],
      [-1.14, 0.57, 0.82, 0.68, 'press'], [-2.02, 0.7, 0.12, 0.8, 'belt'], [-6.45, 0.8, 0.85, 0.52, 'cutter'], [2.0, 1.6, 3.07, 0.43, 'conveyor'], [5.0, 0.85, 0.12, 0.8, 'belt'],
      [-4.5, -5.0, 3.8, 0.82, 'racks'], [7.28, 4.25, 1.74, 1.77, 'office'], [-6.5, 5.25, 0.85, 0.38, 'crates'], [3.8, -3.0, 0.35, 0.35, 'crate'],
      [-7.9, 3.8, 0.62, 0.72, 'barrels'], [1.15, 5.25, 0.62, 0.38, 'sacks'], [2.95, 5.0, 0.66, 0.46, 'paper'],
      [1.4, -1.25, 0.82, 0.33, 'bench'], [3.4, -1.25, 0.82, 0.33, 'bench'],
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
    // where things happen
    this.spots = {
      lever: W(5.0, -1.25), leverFacing: Math.PI,
      benches: [1.4, 3.4].map((x) => ({
        seat: W(x, -0.58, 0.46), facing: Math.PI, approach: W(x, -0.05),
        shot: { pos: W(x + 1.35, -0.58 + 1.15, 2.05), look: W(x, -1.25, 0.8), fov: 42 },
      })),
      door: W((DOOR.x0 + DOOR.x1) / 2, HZ + 1.2),
    };
    this.lampSpots = LAMPS.map(([x, z]) => Object.assign(W(x, z, 3.15), { indoor: 2.4 }));
    this.fireSpot = Object.assign(W(-3.3, -2.5, 0.6), { indoor: 1.6, color: new THREE.Color('#ff7a2e'), fire: true });
    this.chimney = { pos: W(-7, -7.3, 15.6), smoking: false };
    this.running = false; this.spin = 0; this.insideW = 0;
    this.ang = { fly: 0, shaft: 0, gB: 0, gA: 0, belt: 0 };
    this.chugPhase = 0;
    this.orbit = true;   // inside, the camera keeps orbiting freely, just held within the walls (see CameraRig)
  }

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
        if (key === 'LanternLit') { m.emissive = new THREE.Color('#ff7a3a'); m.emissiveIntensity = 0; this.litMat = m; }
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
    const g = gltf.scene, pieces = new Map(), nodes = {};
    this.interiorNodes = [];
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
      o.castShadow = shell || piece === 'Boiler' || piece === 'Engine'; o.receiveShadow = true;
    });
    const aoMaps = await Promise.all(AO_PIECES.map((k) => (pieces.has(k) ? tex(`${import.meta.env.BASE_URL}textures/ao/SM_YF_${k}.jpg`, { srgb: false, flip: false, channel: 1 }) : null)));
    AO_PIECES.forEach((k, i) => {
      const ao = aoMaps[i]; if (!ao) return;
      const own = new Map();
      for (const o of pieces.get(k)) {
        const b = o.material;
        if (b.isMeshBasicMaterial || b.transparent || !o.geometry.attributes.uv1) continue;
        let m = own.get(b);
        if (!m) { m = b.clone(); m.aoMap = ao; m.aoMapIntensity = 1; aoDirect(m); own.set(b, m); }
        o.material = m;
      }
    });
    this.root.add(g);
    this.model = g;
    // the parts that turn, each about its own axle (glTF: x east, y up, z south)
    const spinner = (name, axis) => { const o = nodes[name]; return o ? { o, q0: o.quaternion.clone(), axis: new THREE.Vector3(...axis) } : null; };
    this.parts = {
      fly: spinner('YF_Flywheel', [0, 0, 1]), shaft: spinner('YF_Shaft', [1, 0, 0]), gA: spinner('YF_GearA', [1, 0, 0]), gB: spinner('YF_GearB', [1, 0, 0]),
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
    this.convey = new THREE.InstancedMesh(lg, lm, 8);
    const cols = [new THREE.Color('#c8402e'), new THREE.Color('#f2e2c2')];
    for (let i = 0; i < 8; i++) this.convey.setColorAt(i, cols[i % 3 === 2 ? 1 : 0]);
    this.convey.castShadow = true; this.convey.frustumCulled = false;
    this.root.add(this.convey); this.interiorNodes.push(this.convey);
    this.conveyOff = 0; this.placeConvey();
    // the yard and workshop props
    if (props) {
      const src = {};
      props.scene.traverse((o) => { if (o.parent === props.scene) src[o.name] = o; o.castShadow = o.isMesh; o.receiveShadow = o.isMesh; });
      for (const [name, lx, lz, yaw, inside] of PROPS) {
        const s = src[name]; if (!s) continue;
        const o = s.clone();
        const y = inside ? 0 : this.terrain.height(FACTORY.x + lx, FACTORY.z + lz) - this.floorY - 0.02;
        o.position.set(lx, y, lz); o.rotation.set(0, yaw, 0);
        this.root.add(o);
        if (inside) this.interiorNodes.push(o);
        else if (name === 'handcart') this.colliders.addBox(FACTORY.x + lx, FACTORY.z + lz, 1.3, 0.62, yaw, 'cart');
        else if (name === 'woodpile') this.colliders.addBox(FACTORY.x + lx, FACTORY.z + lz, 1.35, 0.4, yaw, 'woodpile');
        else this.colliders.addCircle(FACTORY.x + lx, FACTORY.z + lz, name === 'coal' ? 0.85 : 0.5, name);
      }
    }
    // the two lit chochin under the entrance canopy light the yard at night (shared lantern lights)
    this.yardLanterns = [this.toWorld(-5.05, 7.59, 3.5), this.toWorld(-0.95, 7.59, 3.5)];
    return g;
  }

  placeConvey() {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    for (let i = 0; i < 8; i++) {
      const u = ((i * 0.75 + this.conveyOff) % 6 + 6) % 6;
      p.set(-0.95 + u, 0.92, 1.6);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 1.3);
      m.compose(p, q, s); this.convey.setMatrixAt(i, m);
    }
    this.convey.instanceMatrix.needsUpdate = true;
  }

  toggle() { this.running = !this.running; return this.running; }

  update(env, dt, focus, camPos, audio) {
    if (!this.model) return;
    const near = camPos ? camPos.distanceTo(this.root.position) : 0;
    const show = near < 85;
    for (const o of this.interiorNodes) o.visible = show;
    this.insideW = damp(this.insideW, focus && this.isInside(focus) ? 1 : 0, 3, dt);
    const lamp = env.lampFactor;
    this.bulbMat.color.setRGB(1, 0.84, 0.6).multiplyScalar(0.3 + lamp * 1.1);
    if (this.litMat) this.litMat.emissiveIntensity = lamp * 2.6;
    this.glassMat.emissiveIntensity = lamp * 0.55;
    // the machines: spin up slowly when the lever goes down, run down slower still when it comes up
    this.spin = damp(this.spin, this.running ? 1 : 0, this.running ? 0.55 : 0.3, dt);
    const s = this.spin, a = this.ang;
    const wFly = 2.3 * s;                       // flywheel rad/s
    a.fly += wFly * dt; a.shaft += wFly * (122 / 40) * dt; a.gB += wFly * (122 / 40) * (26 / 28) * dt; a.gA = -a.gB * (28 / 46);
    const P = this.parts, q = new THREE.Quaternion();
    const turn = (pt, ang) => { if (pt) pt.o.quaternion.copy(pt.q0).multiply(q.setFromAxisAngle(pt.axis, ang)); };
    turn(P.fly, -a.fly); turn(P.shaft, a.shaft); turn(P.gB, a.gB); turn(P.gA, a.gA);
    // the wall clock keeps the valley's time
    const h = env.hour;
    turn(P.hh, ((h % 12) / 12) * Math.PI * 2); turn(P.hm, (h % 1) * Math.PI * 2);
    if (s > 0.002) { this.conveyOff += 0.33 * s * dt; this.placeConvey(); }
    this.leverArm.rotation.x = damp(this.leverArm.rotation.x, this.running ? 0.45 : -0.45, 6, dt);
    // the boiler's fire breathes; brighter with the draught when the engine runs
    const t = env.elapsed, f = 0.82 + 0.12 * Math.sin(t * 2.3) + 0.08 * Math.sin(t * 7.1 + 1.3);
    this.fireMat.color.setRGB(1.0, 0.42, 0.12).multiplyScalar((0.55 + 0.9 * s) * f);
    this.fireFlicker = f * (0.6 + 0.6 * s); this.fireSpot.flick = this.fireFlicker;
    this.chimney.smoking = s > 0.25;
    // the exhaust beat: two chuffs a turn of the flywheel, heard near the hall
    if (audio && s > 0.15 && focus) {
      const d = focus.distanceTo(this.toWorld(6.3, -2.5));
      const ph = Math.floor(a.fly / Math.PI);
      if (ph !== this.chugPhase && d < 35) audio.fx?.('chug', { vol: 0.22 * s * (1 - d / 35), rate: 0.75 + 0.35 * s, rev: this.insideW > 0.5 ? 0.35 : 0.1 });
      this.chugPhase = ph;
    }
  }
}
