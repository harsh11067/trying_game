// Grandma's house: a thatched, whitewashed khata with painted walls on the lake's north shore (layout.js KHATA), its
// terrace, stone tower, boat shed, ox cart and stork. From a diorama (see CREDITS.md) made walkable in Blender
// (work/blender/khata.py): real openings, thick walls, a floor and beams, a clay stove, doors on hinges, occlusion in the
// vertex colours. Two rooms: the big one with the stove, and a bedroom through the archway; furnished with Poly Haven
// models (work/khata_pack.mjs). The model's frame: x along the front, +z out of the front door to the lake, the floor at 0.
import * as THREE from 'three';
import { KHATA, khataLocal, khataWorld } from './layout.js';
import { clamp, damp } from '../core/noise.js';

const HX = 6.3, HZ = 3.37, W = 0.32, IX = HX - W, IZ = HZ - W, PX = -2.95, CEIL = 2.82, FLOOR = 0.05;
const { yaw: YAW, y: Y } = KHATA;
// [model, x, height above the floor, z, turn, scale, half sizes of its collider or 0]
const FURNITURE = [
  // the table under the painted window, benches along the wall, two chairs, supper
  ['painted_wooden_table', 3.45, 0, 1.5, 0, 1, [1.12, 0.42]], ['painted_wooden_bench', 2.75, 0, 2.7, Math.PI, 1, [0.58, 0.24]], ['painted_wooden_bench', 4.12, 0, 2.7, Math.PI, 1, [0.58, 0.24]],
  ['painted_wooden_chair_02', 2.75, 0, 0.42, 0.12, 0.92, [0.27, 0.27]], ['painted_wooden_chair_02', 4.1, 0, 0.38, -0.2, 0.92, [0.27, 0.27]],
  ['jug_01', 3.35, 0.96, 1.62, 0.5, 1.1, 0], ['carved_wooden_plate', 2.8, 0.96, 1.25, 0, 1, 0], ['carved_wooden_plate', 4.1, 0.96, 1.25, 1, 1, 0], ['wooden_bowl_01', 3.75, 0.96, 1.5, 0.4, 1, 0],
  ['food_apple_01', 3.72, 1.0, 1.46, 0, 1, 0], ['food_apple_01', 3.8, 1.0, 1.55, 2, 1, 0], ['food_apple_01', 3.7, 1.0, 1.57, 4, 0.95, 0], ['food_apple_01', 3.76, 1.065, 1.52, 1, 0.92, 0], ['wooden_bowl_02', 2.8, 0.985, 1.25, 0, 1, 0], ['wooden_bowl_02', 4.1, 0.985, 1.25, 2, 1, 0],
  // the back wall: the blue dresser with its crockery, the settle; shelves by the terrace door
  ['painted_wooden_cabinet_02', 0.75, 0, -2.68, 0, 1, [0.56, 0.36]], ['painted_wooden_sofa', 2.85, 0, -2.62, 0, 1, [1.2, 0.36]], ['painted_wooden_shelves', 5.95, 0, 0.12, -Math.PI / 2, 1.05, [0.2, 0.28]],
  ['antique_ceramic_vase_01', 5.76, 0.74, 0.12, 0.3, 0.72, 0], ['wooden_bowl_01', 5.78, 0.42, 0.12, 0.3, 0.9, 0], ['mantel_clock_01', 5.3, 1.17, -2.72, 0, 1.15, 0],
  ['painted_wooden_cabinet', 5.3, 0, -2.66, 0, 1, [0.6, 0.34]], ['brass_pot_02', 4.93, 1.17, -2.66, 0.4, 0.9, 0],
  ['carved_wooden_plate', 0.45, 1.6, -2.86, 0.4, 0.8, 0], ['wooden_bowl_02', 0.72, 1.6, -2.86, 0, 1.1, 0], ['wooden_bowl_01', 1.02, 1.6, -2.86, 1, 0.72, 0], ['jug_01', 0.5, 1.91, -2.86, -0.4, 0.95, 0], ['antique_ceramic_vase_01', 0.98, 1.91, -2.86, 0, 0.5, 0], ['wooden_bowl_02', 0.75, 1.91, -2.86, 0.5, 1, 0],
  ['brass_pot_02', 0.98, 1.18, -2.72, 0.2, 0.75, 0], ['carved_wooden_plate', 0.55, 1.18, -2.66, 0.2, 0.9, 0], ['yellow_onion', 0.52, 1.2, -2.66, 1, 1, 0], ['food_apple_01', 0.61, 1.2, -2.63, 1, 1, 0],
  // by the window: the spinning wheel, a stool, a basket of wool
  ['spinning_wheel_01', 0.75, 0, 2.05, 2.3, 1.15, [0.3, 0.4]], ['painted_wooden_stool', 1.45, 0, 1.55, 0.3, 0.86, [0.17, 0.17]], ['wicker_basket_01', 1.75, 0, 2.55, 0.5, 1.15, [0.2, 0.17]],
  // about the stove
  ['pot_enamel_01', -1.2, 0.8, -1.12, 0.6, 1.1, 0], ['brass_pot_01', -2.35, 0.8, -1.2, -0.5, 1, 0], ['wicker_basket_02', -0.52, 0.4, -2.35, 0.4, 1.35, 0], ['wooden_bucket_01', -0.42, 0, -1.4, 0.7, 1, [0.18, 0.18]], ['wooden_broom', -2.72, 0.13, -0.68, 0.2, 1, 0],
  ['yellow_onion', -1.0, 0.8, -1.33, 0, 1.1, 0], ['yellow_onion', -0.92, 0.8, -1.24, 2, 1.05, 0], ['yellow_onion', -1.02, 0.8, -1.22, 4, 0.95, 0],
  // the bedroom
  ['vintage_day_bed', -5.48, 0, -1.75, Math.PI / 2, 1.05, [0.44, 1.02]], ['painted_wooden_nightstand', -5.66, 0, -0.32, Math.PI / 2, 1, [0.26, 0.26]], ['vintage_oil_lamp', -5.66, 0.6, -0.32, 0, 0.62, 0],
  ['treasure_chest', -3.75, 0.17, -2.66, 0, 1, [0.5, 0.3]], ['fishermans_hat', -3.75, 0.63, -2.6, 0.6, 1, 0], ['painted_wooden_stool', -4.9, 0, 2.45, 0.2, 0.86, [0.17, 0.17]], ['painted_wooden_chair_02', -3.7, 0, 2.45, Math.PI + 0.5, 0.92, [0.27, 0.27]],
  ['antique_ceramic_vase_01', -4.75, 1.03, 3.2, 1, 0.62, 0], ['jug_01', 1.45, 1.05, 3.2, 1.2, 0.95, 0],
];

export class Khata {
  constructor(scene, terrain, colliders) {
    this.terrain = terrain; this.colliders = colliders; this.at = { x: KHATA.x, z: KHATA.z };
    const root = this.root = new THREE.Group(); root.name = 'khata'; root.position.set(KHATA.x, Y, KHATA.z); root.rotation.y = YAW; scene.add(root);
    this.inner = new THREE.Group(); this.inner.name = 'khata-room'; root.add(this.inner);
    const P = this.toWorld = (lx, ly, lz) => { const [x, z] = khataWorld(lx, lz); return new THREE.Vector3(x, Y + ly, z); };
    const box = (x0, x1, z0, z1, tag, y0 = -4, y1 = 4.6) => { const [x, z] = khataWorld((x0 + x1) / 2, (z0 + z1) / 2); return colliders.addBox(x, z, (x1 - x0) / 2, (z1 - z0) / 2, YAW, tag, Y + y0, Y + y1); };
    const circle = (lx, lz, r, tag, y0 = -4, y1 = 4.6) => { const [x, z] = khataWorld(lx, lz); return colliders.addCircle(x, z, r, tag, Y + y0, Y + y1); };
    const surf = (x0, x1, z0, z1, y, tag) => { const [x, z] = khataWorld((x0 + x1) / 2, (z0 + z1) / 2); colliders.addSurface(x, z, (x1 - x0) / 2, (z1 - z0) / 2, YAW, typeof y === 'function' ? y : () => Y + y, tag); };
    // the outer walls with their two doorways, the partition with its archway, the stove
    box(-HX, -1.92, IZ, HZ + 0.18, 'wall'); box(-1.0, HX, IZ, HZ + 0.18, 'wall'); box(-HX, HX, -HZ - 0.03, -IZ, 'wall'); box(-HX - 0.03, -IX, -HZ, HZ, 'wall');
    box(IX, HX + 0.08, -HZ, -1.32, 'wall'); box(IX, HX + 0.08, -0.39, HZ, 'wall');
    box(PX - 0.1, PX + 0.1, -IZ, 0.85, 'wall'); box(PX - 0.1, PX + 0.1, 1.95, IZ, 'wall');
    box(-2.86, -0.75, -IZ, -0.95, 'stove', -0.5, 2.7); box(-0.77, -0.39, -IZ, -1.75, 'stovebench', -0.5, 0.44);
    for (const [, x, h, z, ry, , c] of FURNITURE) if (c) { const [wx, wz] = khataWorld(x, z); colliders.addBox(wx, wz, c[0], c[1], YAW + (Math.abs(ry) % Math.PI > 1.2 && Math.abs(ry) % Math.PI < 1.9 ? 0 : ry % Math.PI < 0.6 ? ry : 0), 'furniture', Y - 0.5, Y + 2); }
    // floors: the rooms, the stone ledge along the front (its west end stands a step higher), the wooden terrace
    surf(-HX, HX, -HZ, HZ, FLOOR, 'khata'); surf(-2.0, 7.9, HZ, 5.12, -0.06, 'khata-ledge'); surf(-6.75, -2.0, HZ, 4.62, 0.35, 'khata-ledge'); surf(-6.75, -HX, -4, HZ, 0.35, 'khata-ledge');
    this.deckPoly = [[6.3, 5.1], [7.4, 3.3], [8.7, 1.98], [10.05, 0.62], [10.2, -1.45], [8.8, -2.95], [7.45, -4.42], [3.45, -4.42], [3.45, -3.37], [6.3, -3.37]];
    surf(3.4, 10.3, -4.5, 5.1, (lx, lz) => (this.onDeck(6.85 + lx, 0.3 + lz) ? Y - 0.03 : -Infinity), 'khata-deck');
    // the plinth they stand on, from below; the posts under the terrace; its rail (low enough to go over)
    box(-6.75, 7.9, -4.0, 5.25, 'plinth', -9, -0.12); box(3.0, 8.4, -5.25, -4.0, 'plinth', -9, -0.4); box(-6.75, -2.0, -4.0, 4.62, 'plinth', -9, 0.3);
    for (const [x, z] of [[8.5, -3.9], [8.9, -3.1], [9.4, -2.4], [9.2, 1.0], [8.9, 1.5], [8.4, 2.1]]) circle(x, z, 0.22, 'post', -6, -0.5);
    // the shutters folded back beside the front windows
    for (const x of [-5.4, -3.0, 2.2, 4.9]) box(x - 0.2, x + 0.2, HZ, 3.92, 'shutter', 0.45, 2.3);
    for (const [x, z] of [[8.63, 1.88], [8.67, -2.9], [7.5, 2.45], [7.5, -3.45]]) circle(x, z, 0.2, 'post', -6, -0.3);
    const rail = [[7.35, 3.25], [8.66, 1.95], [10.0, 0.64], [10.15, -1.41], [8.75, -2.98], [7.4, -4.45], [5.47, -4.46], [3.5, -4.46], [3.4, -2.6]];
    for (let i = 0; i < rail.length - 1; i++) {
      const [ax, az] = rail[i], [bx, bz] = rail[i + 1], [x, z] = khataWorld((ax + bx) / 2, (az + bz) / 2);
      colliders.addBox(x, z, 0.08, Math.hypot(bx - ax, bz - az) / 2 + 0.05, YAW + Math.atan2(bx - ax, bz - az), 'rail', Y - 0.5, Y + 0.98);
    }
    // the terrace's laid table and its bench
    box(8.43, 9.53, -2.28, 1.04, 'table', -0.4, 0.93); box(7.73, 8.27, -1.77, 0.53, 'stool', -0.4, 0.5);
    // the tower, the boat shed's posts, the cart, the willow, sacks, the chopping block
    circle(-4.9, 9.93, 2.95, 'tower', -5, 5.7);
    for (const [x, z] of [[5.42, 11.94], [7.95, 13.47], [8.1, 9.68], [6.37, 8.67], [4.72, 11.4], [7.13, 13.09]]) circle(x, z, 0.16, 'post', -6, 0.2);
    box(8.4, 10.0, -2.4, 0.1, 'wagon', -5, -0.95); box(10.0, 11.85, -1.65, 0.9, 'wagon', -5, -0.95);
    circle(9.5, 6.95, 0.45, 'trunk', -5, 2); circle(10.6, 7.5, 0.3, 'trunk', -5, 2); circle(9.05, 6.35, 0.36, 'log', -5, -1.9);
    for (const [x, z, r] of [[-4.75, 9.9 + 0.0, 0.1], [-3.9, 11.5, 0.8], [-6.75, 10.65, 0.4]]) circle(x, z, r, 'sack', -5, 0.4);
    this.doors = [];
    const F = (f) => f + YAW;
    this.spots = {
      home: P(0.6, FLOOR, 0.6), front: P(-1.46, 0, 4.4), yard: P(-1.5, -0.4, 7.2), terrace: P(7.2, 0, -0.85),
      table: { seat: P(2.75, FLOOR + 0.535, 0.44), facing: F(0.12), approach: P(2.1, FLOOR, 0.35), shot: { pos: P(0.9, 1.9, -0.9), look: P(3.3, 0.95, 1.5), fov: 52 } },
      settle: { back: 0.4, seat: P(2.6, FLOOR + 0.612, -2.58), facing: F(0), approach: P(2.6, FLOOR, -1.75), shot: { pos: P(4.9, 1.75, 0.4), look: P(1.6, 0.95, -2.2), fov: 54 } },
      bench: { seat: P(7.98, 0.53, -0.55), facing: F(Math.PI / 2), approach: P(7.35, 0, -0.5), shot: { pos: P(5.0 + 1.75, 2.0, 2.2), look: P(9.2, 0.9, -1.4), fov: 55 } },
      wheel: P(1.45, FLOOR, 1.0), stove: P(-1.75, FLOOR, -0.35),
      bed: { side: P(-4.6, FLOOR, -1.6), root: P(-5.42, FLOOR + 0.47, -0.92), yaw: F(0), shot: { pos: P(-3.35, 1.9, 0.9), look: P(-5.4, 0.7, -1.7), fov: 54 } },
    };
    this.insideW = 0; this.near = true;
    const lamp = (v, o) => Object.assign(v, o);
    this.lampSpots = [lamp(P(3.4, 1.86, 1.12), { indoor: 6.0 }), lamp(P(-5.5, 1.2, -0.32), { indoor: 2.6 })];
    this.fireSpot = lamp(P(-1.75, 1.05, -0.75), { indoor: 2.2, color: new THREE.Color('#ff7a2e'), fire: true });
    const sky = new THREE.Color('#fff1dc');
    this.daySpots = [lamp(P(4.9, 2.15, 0.3), { indoor: 3.6, day: true, color: sky }), lamp(P(1.5, 2.2, 0.9), { indoor: 2.6, day: true, color: sky }), lamp(P(-4.35, 1.8, 2.0), { indoor: 3.0, day: true, color: sky })];
    this.chimney = { pos: P(-1.5, 7.7, 0), smoking: true };
    const c = P(0, 0, 0);
    this.shelter = { x: c.x, z: c.z, cos: Math.cos(YAW), sin: Math.sin(YAW), hx: 7.3, hz: 4.2, floorY: Y - 0.3, eaveY: Y + 2.3, rise: 4.6 };
  }
  local(p) { return khataLocal(p.x, p.z); }
  onDeck(x, z) { let c = false; const q = this.deckPoly; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > z) !== (q[j][1] > z) && x < ((q[j][0] - q[i][0]) * (z - q[i][1])) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; return c; }
  isInside(p) { const [lx, lz] = this.local(p), y = p.y - Y; return y > -0.5 && y < CEIL && Math.abs(lx) < HX - 0.1 && Math.abs(lz) < HZ - 0.1; }
  covered(x, y, z) { const [lx, lz] = khataLocal(x, z); return Math.abs(lx) < 7.3 && Math.abs(lz) < 4.2 && y > Y - 0.3 && y < Y + 2.4 + 4.6 * clamp(1 - Math.abs(lz) / 4.2, 0, 1); }
  // the bright half of the lamps by day, the rest by night
  spotsFor(focus, n) {
    const [lx] = this.local(focus), bed = lx < PX;
    const s = bed ? [this.lampSpots[1], this.daySpots[2], this.lampSpots[0], this.fireSpot] : [this.fireSpot, this.lampSpots[0], this.daySpots[0], this.daySpots[1], this.lampSpots[1], this.daySpots[2]];
    return s.slice(0, n);
  }
  get orbit() { return true; }
  get fovAdd() { return 8; }
  // the camera keeps to the room he is in, under the beams and clear of the stove
  roomView(t, pos, look, follow) {
    pos.copy(follow || t);
    const [tx] = this.local(t), bed = tx < PX; let [lx, lz] = this.local(pos);
    lx = bed ? clamp(lx, -IX + 0.3, PX - 0.35) : clamp(lx, PX + 0.35, IX - 0.3); lz = clamp(lz, -IZ + 0.35, IZ - 0.3);
    if (!bed && lx < -0.35 && lz < -0.55) { if (-0.35 - lx < -0.55 - lz) lx = -0.35; else lz = -0.55; }
    const w = this.toWorld(lx, 0, lz); pos.set(w.x, clamp(pos.y, Y + 1.15, Y + 2.45), w.z);
    const d = Math.hypot(pos.x - t.x, pos.z - t.z); if (d < 1.5) pos.y = Math.min(Y + 2.5, Math.max(pos.y, t.y + 1.0 - d * 0.4));
    look.copy(t);
  }

  async load(loader) {
    const base = import.meta.env.BASE_URL, tl = new THREE.TextureLoader();
    const tex = async (n, rep, srgb = true) => { const t = await tl.loadAsync(`${base}textures/khata/${n}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
    const [gltf, furn, plaster, plasterN, floor, floorN, beam, beamN, planks, planksN, kilim, rushnyk] = await Promise.all([loader.loadAsync(base + 'models/khata.glb'), loader.loadAsync(base + 'models/khata_furniture.glb').catch((e) => { console.warn('khata furniture did not load', e); return null; }),
      tex('plaster', 0.5), tex('plaster_n', 0.5, false), tex('floor', 0.8), tex('floor_n', 0.8, false), tex('beam', 0.9), tex('beam_n', 0.9, false), tex('planks', 0.9), tex('planks_n', 0.9, false), tex('kilim', 1), tex('rushnyk', 1)]);
    const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.92, ...o }), N = (k) => new THREE.Vector2(k, k);
    this.glass = std({ color: '#9fb2b8', roughness: 0.08, transparent: true, opacity: 0.3, depthWrite: false, emissive: '#ffb066', emissiveIntensity: 0, side: THREE.DoubleSide });
    this.ember = new THREE.MeshBasicMaterial({ color: '#ff7a2c', toneMapped: false });
    const M = {
      KH_Plaster: std({ map: plaster, normalMap: plasterN, normalScale: N(0.7), color: '#f4efe2', vertexColors: true }), KH_Floor: std({ map: floor, normalMap: floorN, normalScale: N(0.8), color: '#ffe2bd', roughness: 0.62, vertexColors: true }),
      KH_Ceiling: std({ map: planks, normalMap: planksN, color: '#e6c198', vertexColors: true }), KH_Beam: std({ map: beam, normalMap: beamN, color: '#c79c74', vertexColors: true }), KH_Clay: std({ color: '#9c4a34', map: plaster, vertexColors: true }),
      KH_Soot: std({ color: '#1b1614' }), KH_Brick: std({ color: '#5a4a42', map: plaster }), KH_Glass: this.glass,
    };
    this.woodMap = beam;
    const g = gltf.scene; this.model = g;
    const src = {}; for (const o of [...g.children]) src[o.name] = o;
    g.traverse((o) => {
      if (!o.isMesh) return;
      const n = o.material.name; if (M[n]) o.material = M[n];
      else { o.material.roughness = 0.95; o.material.metalness = 0; o.material.side = THREE.DoubleSide; o.material.shadowSide = THREE.DoubleSide; if (o.material.map) o.material.map.anisotropy = 8; if (/Mural/.test(n)) { o.material.polygonOffset = true; o.material.polygonOffsetFactor = -2; o.material.polygonOffsetUnits = -2; } if (/Plants|Willow/.test(n)) o.material.alphaTest = 0.42; }
      o.castShadow = o.material !== this.glass; o.receiveShadow = true;
    });
    this.root.add(g);
    // the doors swing on their hinges
    for (const [name, lx, lz, open] of [['KH_DoorFront', -1.455, 3.37, -1.75], ['KH_DoorTerrace', 6.34, -0.86, -1.7]]) {
      const o = src[name]; if (!o) continue;
      const piv = new THREE.Group(); piv.position.set(name === 'KH_DoorFront' ? -1.889 : 6.371, 0, name === 'KH_DoorFront' ? 3.371 : -0.418); g.remove(o); const inn = new THREE.Group(); inn.position.copy(piv.position).negate(); inn.add(o); piv.add(inn); this.root.add(piv);
      this.doors.push({ piv, at: this.toWorld(lx, 0, lz), open, a: 0, was: false });
    }
    if (src.KH_Boat) { g.remove(src.KH_Boat); this.boatModel = src.KH_Boat; if (src.KH_Cargo) { g.remove(src.KH_Cargo); this.cargoModel = src.KH_Cargo; } }
    for (const n of ['KH_Shell', 'KH_Stove']) if (src[n]) { src[n].traverse((o) => { if (o.isMesh) o.castShadow = n === 'KH_Shell'; }); this.inner.attach(src[n]); }
    // the willow and the reeds lean with the wind
    this.sway = src.KH_WillowLeaves;
    // where the smoke comes out: the roof's little chimney house
    { const v = new THREE.Vector3(), ps = []; let top = -9; src.KH_House?.updateWorldMatrix(true, true); const inv = new THREE.Matrix4().copy(this.root.matrixWorld).invert(); src.KH_House?.traverse((o) => { if (!o.isMesh || /Roof/.test(o.material.name)) return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).applyMatrix4(inv); if (v.y > 6.2) { ps.push(v.clone()); top = Math.max(top, v.y); } } }); const q = ps.filter((p) => p.y > top - 0.25); if (q.length) { const c = q.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / q.length); this.chimney.pos.copy(this.toWorld(c.x, c.y + 0.1, c.z)); } }
    this.furnish(furn, { kilim, rushnyk, std, beam });
    // embers in the stove's mouth
    const bed = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 6), this.ember); bed.scale.set(1.1, 0.22, 0.8); bed.position.set(-1.75, 0.9, -1.75); this.inner.add(bed);
    const logM = M.KH_Soot; for (let i = 0; i < 4; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.5, 7), i < 2 ? logM : M.KH_Beam); l.rotation.set(Math.PI / 2, 0, 0.35 * (i - 1.5)); l.position.set(-1.9 + i * 0.1, 0.93 + (i % 2) * 0.06, -1.7); this.inner.add(l); }
    for (let i = 0; i < 9; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.62, 7), std({ map: beam, color: '#b78f69' })); l.rotation.x = Math.PI / 2; l.position.set(-1.99 + (i % 5) * 0.115 + (i > 4 ? 0.055 : 0), 0.16 + (i > 4 ? 0.095 : 0), -1.28); l.receiveShadow = true; this.inner.add(l); }
    return g;
  }

  furnish(furn, { kilim, rushnyk, std, beam }) {
    const src = {}; if (furn) for (const o of furn.scene.children) src[o.name] = o;
    const low = new Map(), bb = new THREE.Box3();
    for (const [id, x, h, z, ry, sc] of FURNITURE) {
      const o = src[id]; if (!o) continue;
      if (!low.has(id)) { o.updateWorldMatrix(true, true); low.set(id, bb.setFromObject(o, true).min.y); }       // some models hang below their origin
      const c = new THREE.Group(); c.add(o.clone(true)); c.position.set(x, FLOOR + h - low.get(id) * sc, z); c.rotation.y = ry; c.scale.setScalar(sc); c.name = 'KF_' + id; this.inner.add(c);
      c.traverse((m) => { if (!m.isMesh) return; m.receiveShadow = true; m.castShadow = h < 0.5; const t = m.material; if (/glass/i.test(t.name)) { t.transparent = true; t.opacity = 0.25; t.depthWrite = false; } else if (/flame/i.test(t.name)) m.material = this.flame ||= new THREE.MeshBasicMaterial({ color: '#ffd9a0', toneMapped: false }); else { t.metalness = Math.min(t.metalness, 0.6); } });
    }
    this.splitWheel(this.inner.getObjectByName('KF_spinning_wheel_01'));
    // the lantern over the table
    if (src.wooden_lantern_01) {
      const c = new THREE.Group(); c.add(src.wooden_lantern_01.clone(true)); c.position.set(3.4, 1.98, 1.3); this.inner.add(c);
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), this.flame ||= new THREE.MeshBasicMaterial({ color: '#ffd9a0', toneMapped: false })); f.scale.y = 1.8; f.position.set(3.4, 1.96, 1.3); this.inner.add(f);
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.42, 5), std({ color: '#3a2c20' })); cord.position.set(3.4, 2.56, 1.3); this.inner.add(cord);
    }
    // and one among the bowls on the terrace, lit at dusk with the valley's others
    if (src.wooden_lantern_01) {
      const g = src.wooden_lantern_01.clone(true), c = new THREE.Group(); c.add(g); c.position.set(9.12, 0, -1.72); this.inner.add(c);
      this.root.updateMatrixWorld(true); c.position.y = 0.93 + c.getWorldPosition(new THREE.Vector3()).y - new THREE.Box3().setFromObject(c).min.y; this.glow = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), this.flame); this.glow.scale.y = 1.8; this.glow.position.set(9.12, 1.06, -1.72); this.inner.add(this.glow);
      this.terraceSpot = this.toWorld(8.75, 1.45, -1.2);
    }
    // kilims on the floor; embroidered cloths over the windows and along the table
    const rug = (x, z, w, l, ry) => { const g = new THREE.PlaneGeometry(w, l, 6, 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.004 + 0.006 * Math.sin(p.getX(i) * 5.1 + x) * Math.sin(p.getY(i) * 3.7)); g.computeVertexNormals(); const m = new THREE.Mesh(g, this.rugMat ||= Object.assign(std({ map: kilim, color: '#c4b098', roughness: 1 }), { name: 'RugA', userData: { key: 'RugA' } })); m.rotation.set(-Math.PI / 2, 0, ry); m.position.set(x, FLOOR + 0.012, z); m.receiveShadow = true; this.inner.add(m); };
    rug(2.2, -0.95, 1.55, 2.5, Math.PI / 2); rug(-4.5, -0.6, 1.05, 2.3, 0); rug(-1.45, 1.55, 0.9, 1.5, 0);
    const cloth = std({ map: rushnyk, side: THREE.DoubleSide, roughness: 1 });
    // a long towel hung over a peg rail in a swag: the middle dips, the ends fall straight either side
    const swag = (x, y, z, w, ry) => {
      const S = 44, wd = 0.27, pos = [], uv = [], ix = [], fall = 0.62, L = 2 * fall + w * 1.12;
      for (let i = 0; i <= S; i++) {
        const s = (i / S) * L; let px, py;
        if (s < fall) { px = -w / 2; py = -(fall - s); } else if (s > L - fall) { px = w / 2; py = -(s - (L - fall)); } else { const u = (s - fall) / (L - 2 * fall) * 2 - 1; px = u * w / 2; py = -0.2 * (1 - u * u); }
        const hang = s < fall || s > L - fall;
        for (let k = 0; k <= 4; k++) { const q = k / 4 - 0.5; pos.push(hang ? px + q * wd * 0.8 : px, hang ? py : py + q * wd * 0.55, (hang ? 0.012 * Math.sin(q * 14) : 0.03 + 0.035 * Math.sin(q * 9)) + 0.02); uv.push(k / 4, i / S); }
      }
      for (let i = 0; i < S; i++) for (let k = 0; k < 4; k++) { const a = i * 5 + k; ix.push(a, a + 1, a + 5, a + 1, a + 6, a + 5); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
      const m = new THREE.Mesh(g, cloth); m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true; this.inner.add(m);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, w + 0.3, 6), std({ map: beam, color: '#8a6447' })); rod.rotation.z = Math.PI / 2; const c = new THREE.Group(); c.add(rod); c.position.set(x, y + 0.015, z); c.rotation.y = ry; this.inner.add(c);
    };
    swag(1.7, 2.3, IZ - 0.03, 1.15, Math.PI); swag(4.45, 2.3, IZ - 0.03, 1.15, Math.PI); swag(-4.34, 2.3, IZ - 0.03, 2.0, Math.PI); swag(IX - 0.03, 2.3, 1.81, 1.15, -Math.PI / 2); swag(2.85, 2.25, -IZ + 0.03, 1.5, 0);
    { const g = new THREE.PlaneGeometry(0.42, 2.7, 1, 30), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), o = Math.max(0, Math.abs(y) - 1.2); if (o > 0) p.setXYZ(i, p.getX(i), Math.sign(y) * 1.205, -o * 1.6); } g.computeVertexNormals(); const m = new THREE.Mesh(g, cloth); m.rotation.set(-Math.PI / 2, 0, Math.PI / 2); m.position.set(3.45, FLOOR + 0.967, 1.5); m.receiveShadow = true; this.inner.add(m); }
  }

  // the spinning wheel is one mesh: take the loose parts that lie wholly within the rim off it, and hang them on the axle
  splitWheel(holder) {
    let mesh = null; holder?.traverse((o) => { if (o.isMesh) mesh ||= o; }); if (!mesh) return;
    const CY = 0.665, CZ = 0.25, g = mesh.geometry, P = g.attributes.position, ix = g.index, v = new THREE.Vector3(), n = P.count, par = new Int32Array(n), at = new Map(), pos = new Float32Array(n * 3);
    holder.updateWorldMatrix(true, true);
    const m = new THREE.Matrix4().copy(holder.matrixWorld).invert().multiply(mesh.matrixWorld), find = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m).toArray(pos, i * 3); const k = `${Math.round(v.x * 2000)},${Math.round(v.y * 2000)},${Math.round(v.z * 2000)}`; par[i] = at.has(k) ? at.get(k) : (at.set(k, i), i); }
    for (let i = 0; i < ix.count; i += 3) { const a = find(ix.getX(i)); par[find(ix.getX(i + 1))] = a; par[find(ix.getX(i + 2))] = a; }
    const ok = new Uint8Array(n).fill(1);
    for (let i = 0; i < n; i++) if (Math.hypot(pos[i * 3 + 1] - CY, pos[i * 3 + 2] - CZ) > 0.32 || pos[i * 3] < -0.085 || pos[i * 3] > 0.03) ok[find(i)] = 0;
    const A = [], B = []; for (let i = 0; i < ix.count; i += 3) (ok[find(ix.getX(i))] ? A : B).push(ix.getX(i), ix.getX(i + 1), ix.getX(i + 2));
    if (A.length < 300) return;
    const part = (idx) => { const h = new THREE.BufferGeometry(); for (const k in g.attributes) h.setAttribute(k, g.attributes[k]); h.setIndex(idx); return h; };
    mesh.geometry = part(B);
    const w = new THREE.Mesh(part(A), mesh.material), piv = new THREE.Group(); w.castShadow = w.receiveShadow = true;
    w.matrixAutoUpdate = false; w.matrix.copy(m); w.matrix.premultiply(new THREE.Matrix4().makeTranslation(0, -CY, -CZ));
    piv.position.set(0, CY, CZ); piv.add(w); holder.add(piv); this.wheel = piv; this.wheelAxis = 'x';
  }
  spin() { this.spinV = 9; }
  stoke() { this.stoked = 1; }

  update(env, dt, player, cam) {
    // the garden keeps the seasons too: rust in autumn, dry stalks under the snow, the willow bare
    if (!this.green) { this.green = []; this.root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (/^T_(Plants|WillowLeaves)/.test(m.name || '') && !this.green.includes(m)) this.green.push(m); }); }
    const wn = env.snowCover, au = env.autumnW * (1 - wn), key = Math.round(wn * 40) * 100 + Math.round(au * 40); if (key !== this.greenKey) { this.greenKey = key; for (const m of this.green) { const ivy = /Plants2/.test(m.name); m.color.setRGB(1 + (ivy ? -0.45 : 0.35) * wn + 0.45 * au, 1 - (ivy ? 0.5 : 0.3) * wn - 0.22 * au, 1 - 0.35 * wn - 0.4 * au); } if (this.sway) this.sway.visible = wn < 0.5; }
    this.stoked = damp(this.stoked || 0, 0, 0.12, dt); this.spinV = damp(this.spinV || 0, 0, 0.35, dt);
    if (this.wheel && this.spinV > 0.01) this.wheel.rotation[this.wheelAxis] += this.spinV * dt;
    const d = Math.hypot(cam.x - KHATA.x, cam.z - KHATA.z);
    this.inner.visible = d < 55;
    this.insideW = damp(this.insideW, player && this.isInside(player) ? 1 : 0, 3, dt);
    for (const D of this.doors) {
      const near = !!player && Math.abs(player.y - Y) < 1.2 && Math.hypot(player.x - D.at.x, player.z - D.at.z) < 1.7;
      if (near !== D.was) { D.was = near; this.onDoor?.(near); }
      D.a = damp(D.a, near ? 1 : 0, near ? 6 : 2.6, dt); D.piv.rotation.y = D.a * D.open;
    }
    const f = this.fireFlicker = 0.86 + 0.8 * this.stoked + 0.14 * Math.sin(env.elapsed * 11.3) * Math.sin(env.elapsed * 7.1 + 1); this.fireSpot.flick = f;
    if (this.ember) this.ember.color.setRGB(1.6 * f, 0.5 * f, 0.13 * f);
    this.flame?.color.setRGB(1.2 + env.lampFactor * 1.4, 0.85 + env.lampFactor * 0.8, 0.5 + env.lampFactor * 0.35);
    if (this.glass) this.glass.emissiveIntensity = env.lampFactor * 0.55 * (1 - this.insideW);
    if (this.sway) { this.sway.rotation.z = Math.sin(env.elapsed * 0.9) * 0.0035 * (0.5 + env.wind); }
  }
}
