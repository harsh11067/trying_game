// The lighthouse on the island's western headland, on a terrace levelled out of the hill's summit (layout.js
// LIGHTHOUSE): a tapering whitewashed granite tower with a corbelled gallery, a helically glazed lantern under a
// copper dome and a turning Fresnel lens; the keeper's house beside it, joined by a short passage; a dry-stone wall
// round the terrace with the oil store, flagstaff, fog bell and weather screen. Modelled in Blender
// (work/blender/lh_*.py, occlusion baked there with Cycles: public/textures/ao/LH_*); the keeper's room is furnished
// in Unreal (work/unreal/lighthouse_room.py: box bed, pot-belly stove, desk and logbook, charts, telescope, clock…,
// occlusion baked there: public/textures/ao/SM_YL_*). The tower is open inside: a cast-iron spiral stair round
// its newel, the watch room at the top and an iron ladder through a hatch into the lantern (Unreal,
// work/unreal/tower_interior.py: SM_YT_*), the keeper's small things about it (Blender, work/blender/tower_props.py:
// TP_*), and a brass telescope on the gallery that finds the ships out at sea (ships.js). The model's frame: x
// across the house, y up, +z out to sea (the tower), -z the house; the root turns so the terrace gate meets the top
// of the stone steps.
import * as THREE from 'three';
import { LIGHTHOUSE, LH_GATE as GATE, lighthousePath, lighthouseYaw, lighthouseLocal, PLAY_CENTER } from './layout.js';
import { damp, clamp } from '../core/noise.js';
import { cutPrism, doorway } from '../core/cut.js';
import { partsOf } from './treehome.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TW = { x: 0, z: 3.2 };                    // tower axis
const Z0 = 0.45, ZT = 15.0, DECK = 15.95, RB = 2.42, RT = 1.92, GAL = 2.78, LR = 1.62, FOCAL = DECK + 2.0;
// the shaft tapers: outer and inner radius at height h (model frame)
const R_OUT = (h) => RB - (RB - RT) * clamp((h - Z0) / (ZT - Z0), 0, 1);
const R_IN = (h) => R_OUT(h) - (0.52 - 0.17 * clamp((h - Z0) / (ZT - Z0), 0, 1));
// the stair (tower_interior.py): 71 treads rising 18 cm, 16 to a turn; the first centred at -119° and each 22.5°
// on, clockwise (angles in the tower's own frame: atan2(lz - TW.z, lx), the Unreal angles); the landing (the watch
// room's floor) level with the last tread, sweeping on from 94.75° to -15.25°; the newel up the middle
const ST = { N: 71, RISE: 0.18, U0: -119, DU: 22.5, NEWEL: 0.12, WF: 12.78, SEND: 75.39 };
const WATCH = Z0 + ST.WF;                       // the watch room floor
const HATCH = { x: 1.05, z: TW.z, hx: 0.3, hz: 0.39 };   // in the lantern floor, over the ladder
const uAt = (u, r, y = 0) => [TW.x + r * Math.cos(u * Math.PI / 180), y, TW.z + r * Math.sin(u * Math.PI / 180)];   // tower angle (deg), radius → model
const HOUSE = { x0: -3.9, x1: 3.9, z0: -6.2, z1: -1.2, floor: 0.465, ceil: 3.35 };
// the Unreal room's origin (its floor centre) in the model frame, 1.5 cm above the house's granite base (its top
// face is at 0.45 under the whole footprint, and the boards would z-fight with it)
const ROOM_OFF = new THREE.Vector3(0, 0.465, -3.7);
// only the tower and the house walls baked cleanly in Blender (the rest came out with inverted-normal islands; the
// materials are double-sided, so those parts light correctly without occlusion)
const AO_LH = ['Tower', 'Gallery', 'Lantern', 'HouseWalls', 'House', 'Roof', 'Site'];
const AO_YT = ['Stair', 'Landing', 'Ground'];         // (the watch room's furniture moved after its bake)
const AO_YL = ['Floor', 'BoxBed', 'Desk', 'Shelves', 'Table', 'Stove', 'Rocker', 'Rug', 'Oilskins', 'SeaChest', 'Plates', 'Scuttle'];
const BEAM_LEN = 260;
// The door from the yard into the foot of the tower (work/blender/lh_doors.py): the angle it is at, half its width, where its arch
// springs and how high that rises, how far out its face stands. The bench and the oil rack inside made room for it.
const YARD = { u: -14, hw: 0.5, spring: 2.2, rise: 0.24, face: 2.9, bench: -13, rack: 12 };
const YDIR = [Math.cos(YARD.u * Math.PI / 180), Math.sin(YARD.u * Math.PI / 180)];
const GROOVE = 1.03;                            // how far from the axis he walks on the stair

export class Lighthouse {
  constructor(scene, terrain, colliders) {
    this.terrain = terrain; this.colliders = colliders;
    const L = LIGHTHOUSE;
    this.padY = L.pad;
    // turn the model so its gate (Blender angle GATE) faces where the path's last step arrives
    const B = lighthousePath(), end = B.s[B.s.length - 1];
    this.yaw = lighthouseYaw();
    const root = this.root = new THREE.Group(); root.name = 'lighthouse';
    root.position.set(L.x, this.padY, L.z); root.rotation.y = this.yaw;
    scene.add(root);
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    this.c = c; this.s = s;
    // model frame → world
    const W = this.W = (lx, ly, lz) => new THREE.Vector3(L.x + lx * c + lz * s, this.padY + ly, L.z - lx * s + lz * c);
    const box = (lx, lz, hx, hz, tag, y0 = -1.5, y1 = 4.2, yaw = 0) => { const p = W(lx, 0, lz); colliders.addBox(p.x, p.z, hx, hz, this.yaw + yaw, tag, this.padY + y0, this.padY + y1); };
    const circle = (lx, lz, r, tag, y0 = -1.5, y1 = 4.2) => { const p = W(lx, 0, lz); colliders.addCircle(p.x, p.z, r, tag, this.padY + y0, this.padY + y1); };
    // the house walls (door gaps: the passage at x 0 on the seaward wall, the front door at z -4.1 on the east wall)
    box(0, -6.4, 4.3, 0.2, 'wall'); box(-4.1, -3.7, 0.2, 2.9, 'wall');
    box(-2.4, -1.0, 1.9, 0.2, 'wall'); box(2.4, -1.0, 1.9, 0.2, 'wall');
    box(4.1, -5.6, 0.2, 1.0, 'wall'); box(4.1, -2.2, 0.2, 1.4, 'wall');
    box(-3.75, -4.9, 0.35, 0.45, 'chimney');
    box(-0.8, 0.0, 0.15, 1.05, 'wall'); box(0.8, 0.0, 0.15, 1.05, 'wall');      // the passage
    // the tower: a round wall with the doorway from the passage, walked inside (see the stair below)
    const ax = W(TW.x, 0, TW.z);
    this.axis = ax;
    const ring = (rad, tag, y0, y1, doors) => colliders.addRing(ax.x, ax.z, rad, c, s, tag, this.padY + y0, this.padY + y1, doors);
    const sector = (mid, half, r0, r1, tag, y0, y1, pad) => colliders.addSector(ax.x, ax.z, r0, r1, mid * Math.PI / 180, half * Math.PI / 180, c, s, tag, this.padY + y0, this.padY + y1, pad);
    const DOOR = -Math.PI / 2;                    // the doorway from the house and the lantern door both face it
    ring((y) => { const h = y - this.padY; return [R_IN(h) - 0.06, R_OUT(h) + 0.02]; }, 'tower', -1.5, ZT + 0.5, [{ ang: DOOR, half: 0.5 }, { ang: YARD.u * Math.PI / 180, half: YARD.hw + 0.02 }]);
    colliders.addCircle(ax.x, ax.z, ST.NEWEL + 0.02, 'newel', this.padY - 1, this.padY + DECK - 0.3);
    // under the stair's first turn the treads are too low to walk beneath (from the floor only)
    sector(106, 78.75, 0, 2.0, 'understair', -1, Z0 + 0.15, 0.2);
    // the watch room: the drop past the landing's balustrade onto the stair's last turn (from the landing only)
    sector(-116.5, 103.5, 0, 2.0, 'balustrade', ST.WF + Z0 - 0.1, ST.WF + Z0 + 2, 0.15);
    const tbox = (u, r, ht, hr, tag, y0, y1) => { const [lx, , lz] = uAt(u, r); box(lx, lz, ht, hr, tag, y0, y1, -(u + 90) * Math.PI / 180); };
    tbox(-40 + YARD.bench, 1.61, 0.53, 0.26, 'workbench', Z0 - 0.3, Z0 + 1.6);
    tbox(5 + YARD.rack, 1.69, 0.4, 0.16, 'oilrack', Z0 - 0.3, Z0 + 1.6);
    { const [lx, , lz] = uAt(70, 1.55); circle(lx, lz, 0.4, 'desk', WATCH - 0.3, WATCH + 1.6); }      // (round, so that he slides by its corner on his way to the stair)
    tbox(87, 1.47, 0.27, 0.14, 'cupboard', WATCH - 0.3, WATCH + 2.0);
    { const [lx, , lz] = uAt(70, 1.36); circle(lx, lz, 0.17, 'stool', WATCH - 0.3, WATCH + 0.6); }      // (half under the desk: he has to get by it to the stair)
    box(HATCH.x, TW.z - 0.02, 0.27, 0.38, 'ladder', WATCH - 0.3, WATCH + 2.4);
    // the yard door: the stones either side of it, its sill and its two steps
    const yardYaw = Math.atan2(YDIR[0], YDIR[1]), Y = this.yard = (side, y, out) => W(TW.x + YDIR[0] * out - YDIR[1] * side, y, TW.z + YDIR[1] * out + YDIR[0] * side);
    for (const s of [-1, 1]) { const p = Y(s * (YARD.hw + 0.17), 0, 2.6); colliders.addBox(p.x, p.z, 0.15, 0.3, this.yaw + yardYaw, 'wall', this.padY - 1, this.padY + 2.6); }
    for (const [a, b, w, y] of [[1.7, YARD.face + 0.14, YARD.hw, Z0 + 0.012], [YARD.face, YARD.face + 0.46, 0.92, 0.3], [YARD.face, YARD.face + 0.84, 1.08, 0.15]]) { const p = Y(0, 0, (a + b) / 2); colliders.addSurface(p.x, p.z, w, (b - a) / 2, this.yaw + yardYaw, () => this.padY + y, 'steps'); }
    // the furniture (from the Unreal placements, lx = X/100, lz = Y/100 - 3.7)
    box(-0.62, -5.68, 1.05, 0.52, 'bed'); circle(-2.88, -4.9, 0.42, 'stove'); circle(-1.96, -4.0, 0.36, 'rocker');
    circle(-3.5, -3.95, 0.22, 'scuttle'); box(-2.62, -1.52, 0.62, 0.32, 'desk'); circle(-2.62, -2.1, 0.24, 'chair');
    box(3.71, -2.2, 0.19, 0.78, 'shelves'); box(1.4, -3.38, 0.68, 0.43, 'table');
    circle(0.72, -3.38, 0.24, 'chair'); circle(2.08, -3.44, 0.24, 'chair'); box(2.26, -5.92, 0.48, 0.26, 'chest'); box(3.78, -5.42, 0.18, 0.7, 'oilskins');
    // round the terrace: oil store, flagstaff, fog bell, weather screen, bench, rain barrel, washing posts
    box(5.1, 4.3, 1.05, 0.9, 'store'); circle(-5.6, 2.6, 0.42, 'flagstaff'); box(-4.1, 6.5, 0.85, 0.15, 'bell');
    circle(-6.7, -1.7, 0.45, 'screen'); box(0.4, -7.5, 0.9, 0.25, 'bench'); circle(4.25, -6.9, 0.36, 'barrel');
    circle(-6.9, -3.9, 0.08, 'post'); circle(-5.2, -6.55, 0.08, 'post');
    // the dry-stone wall (gate gap toward the steps)
    const GW = (11 * Math.PI) / 180, N = 44;
    for (let k = 0; k < N; k++) {
      const a = (k + 0.5) / N * Math.PI * 2;
      const da = Math.atan2(Math.sin(a - GATE), Math.cos(a - GATE));
      if (Math.abs(da) < GW + 0.02) continue;
      const lx = 8.8 * Math.cos(a), lz = -8.8 * Math.sin(a);
      box(lx, lz, 0.66, 0.28, 'drywall', -2, 1.4, Math.atan2(lx, lz));
    }
    for (const s of [-1, 1]) { const a = GATE + s * (GW - 0.02), lx = 8.8 * Math.cos(a), lz = -8.8 * Math.sin(a); box(lx, lz, 0.31, 0.31, 'drywall', -2, 1.11, Math.atan2(lx, lz)); }      // and its two piers
    // walkable floors: the house and the passage, the front steps, the gallery round the lantern
    const fl = () => this.padY + HOUSE.floor;
    const surf = (lx, lz, hx, hz, fn, tag) => { const p = W(lx, 0, lz); colliders.addSurface(p.x, p.z, hx, hz, this.yaw, fn, tag); };
    surf(0, -3.7, 4.3, 2.5, fl, 'lighthouse');
    surf(0, -0.35, 0.66, 0.85, fl, 'lighthouse');
    surf(0, 1.0, 0.55, 0.5, fl, 'lighthouse');                  // the doorway through the tower wall
    surf(4.95, -4.1, 0.65, 0.8, (sx) => { const v = 4.95 + sx - 4.1; return this.padY + (v < 0.2 ? 0.45 : v < 0.78 ? 0.3 : v < 1.31 ? 0.13 : 0); }, 'steps');
    // inside the tower: the floor, the stair and the landing (the tread he can step to: stairTop), the lantern and
    // the gallery round it (all but the open hatch)
    colliders.addSurface(ax.x, ax.z, 2.0, 2.0, this.yaw, (X, Y) => (Math.hypot(X, Y) < R_IN(Z0) + 0.02 ? this.padY + Z0 : -Infinity), 'tower');
    colliders.addSurface(ax.x, ax.z, 2.0, 2.0, this.yaw, (X, Y, top) => this.stairTop(X, Y, top), 'stair');
    colliders.addSurface(ax.x, ax.z, GAL, GAL, this.yaw, (X, Y) => {
      const r = Math.hypot(X, Y);
      if (r > GAL - 0.02) return -Infinity;
      if (Math.abs(X - (HATCH.x - TW.x)) < HATCH.hx && Math.abs(Y - (HATCH.z - TW.z)) < HATCH.hz) return -Infinity;
      return this.padY + DECK;
    }, 'gallery');
    // the lantern: its low wall and glazing (a door out onto the gallery), the lens on its pedestal, the hatch
    ring(() => [LR - 0.22, LR + 0.1], 'lantern', DECK - 0.4, DECK + 3, [{ ang: DOOR, half: 0.34 }]);
    colliders.addCircle(ax.x, ax.z, 0.5, 'pedestal', this.padY + DECK - 0.4, this.padY + DECK + 3);
    box(HATCH.x, HATCH.z, HATCH.hx + 0.02, HATCH.hz + 0.02, 'hatch', DECK - 0.4, DECK + 2.5);
    for (let k = 0; k < 30; k++) {
      const a = (k / 30) * Math.PI * 2;
      colliders.addBox(ax.x + Math.sin(a) * (GAL - 0.08), ax.z + Math.cos(a) * (GAL - 0.08), 0.31, 0.06, a, 'railing', this.padY + DECK - 0.4, this.padY + DECK + 1.5);
    }
    // where things happen (yaws are world facings: the player faces (sin, cos))
    const F = (f) => f + this.yaw;
    // the view inland from the gallery's landward rail: over the old cedar wood to the lake and the ridge beyond,
    // the camera panning slowly along the island (activities.lookout reads pan)
    const islandView = () => {
      const [cx, cz] = lighthouseLocal(PLAY_CENTER.x, PLAY_CENTER.z), dx = cx - TW.x, dz = cz - TW.z, d = Math.hypot(dx, dz);
      const ux = dx / d, uz = dz / d, at = (r, side, y) => W(TW.x + ux * r - uz * side, y, TW.z + uz * r + ux * side);
      return { stand: at(GAL - 0.55, 0, DECK), facing: F(Math.atan2(ux, uz)),
        // from the rail to his right, aimed a little right of the house chimney (its smoke stays out of the picture);
        // the pan swings on along the island to the right and back
        shot: { pos: at(GAL - 0.8, 1.5, DECK + 1.9), look: at(260, 58, -26), fov: 56 }, pan: { amp: -0.5, period: 50, swing: true } };
    };
    this.spots = {
      door: W(5.7, 0, -4.1), home: W(3.1, HOUSE.floor, -4.1), homeYaw: F(-Math.PI / 2),
      climb: W(0, HOUSE.floor, -0.35), climbFrom: W(0, HOUSE.floor, -0.55), downYaw: F(Math.PI),
      top: W(0, DECK, TW.z - 2.25), topYaw: F(Math.PI),
      rocker: { back: 0.21, seat: W(-1.96, HOUSE.floor + 0.487, -4.0), facing: F(Math.atan2(-0.788, -0.616)), approach: W(-1.5, HOUSE.floor, -3.55),
        shot: { pos: W(-0.75, HOUSE.floor + 1.5, -3.0), look: W(-2.9, HOUSE.floor + 0.6, -4.9), fov: 50 } },
      desk: { seat: W(-2.62, HOUSE.floor + 0.46, -2.12), facing: F(0), approach: W(-2.05, HOUSE.floor, -2.7),
        shot: { pos: W(-1.95, HOUSE.floor + 1.7, -2.95), look: W(-2.62, HOUSE.floor + 0.8, -1.45), fov: 45 } },
      sea: { stand: W(0, DECK, TW.z + 2.2), facing: F(0), shot: { pos: W(1.1, DECK + 2.1, TW.z + 0.6), look: W(-6, DECK - 6, TW.z + 70), fov: 52 } },
      island: islandView(),
      bench: { back: 0.2, seat: W(0.4, 0.485, -7.64), facing: F(Math.PI), approach: W(0.9, 0, -8.15),
        shot: { pos: W(1.6, 2.2, -5.4), look: W(-3, -4, -40), fov: 50 } },
      bell: W(-4.1, 0, 5.75),
    };
    // the tower: the ladder's foot in the watch room, where he comes up into the lantern, the watch desk
    const P = (u, r, y) => W(...uAt(u, r, y));
    const face = (fx, fz) => F(Math.atan2(fx, fz));
    Object.assign(this.spots, {
      // beside the ladder on the room side (between its foot and the desk there's no room to stand)
      ladderFoot: W(HATCH.x, WATCH, 3.93), ladderFootYaw: face(-0.5, 1),           // facing away from the ladder, into the room
      // the ladder itself (tower_interior.py): rungs 26 cm apart, leaning in under the hatch; he climbs it facing inland
      ladder: { foot: W(HATCH.x, WATCH, 3.93), base: W(HATCH.x, WATCH + 0.25, 3.475), step: W(HATCH.x, 0.26, -0.0685).sub(W(HATCH.x, 0, 0)), rungs: 10, yaw: face(0, -1), half: 0.17, top: DECK - WATCH, exit: P(-52, 1.12, DECK), metal: true },
      yardOut: this.yard(0, 0, YARD.face + 1.5), yardIn: this.yard(0, Z0, 1.35), stairFoot: P(-98, GROOVE, Z0), landing: P(88, 1.02, WATCH),
      ladderLook: W(HATCH.x, WATCH + 1.6, TW.z - 0.1),
      lanternExit: P(-45, 1.05, DECK), lanternYaw: face(-0.742, -0.758),
      hatchTop: W(HATCH.x, DECK, HATCH.z),
      watchDesk: { seat: P(70, 1.1, WATCH + 0.48), facing: face(Math.cos(70 * Math.PI / 180), Math.sin(70 * Math.PI / 180)), approach: W(0.95, WATCH, TW.z + 0.7),
        shot: { pos: P(28, 0.6, WATCH + 1.75), look: P(72, 1.35, WATCH + 0.8), fov: 48 } },
      towerDoor: W(0, Z0, 1.6),
    });
    this.spots.climb = this.spots.towerDoor;
    // the telescope on the gallery, set where it looks out over the ship lanes (south of the island) and clear of
    // the door; the 'watch the sea' place moves round the gallery if it would be in the way
    {
      const [tx, tz] = this.local({ x: LIGHTHOUSE.x - 150, z: LIGHTHOUSE.z + 900 });
      let u = Math.atan2(tz - TW.z, tx - TW.x) * 180 / Math.PI;
      if (Math.abs(((u + 90) % 360 + 540) % 360 - 180) < 45) u = -90 + (u > -90 ? 45 : -45);
      const r = 2.36;
      this.scopeU = u;
      const [lx, , lz] = uAt(u, r);
      const toward = [Math.cos(u * Math.PI / 180), Math.sin(u * Math.PI / 180)];
      colliders.addCircle(W(lx, 0, lz).x, W(lx, 0, lz).z, 0.3, 'telescope', this.padY + DECK - 0.4, this.padY + DECK + 1.6);
      this.telescope = {
        u, model: [lx, DECK, lz], yaw: Math.atan2(toward[0], toward[1]),
        // he stands beside it on the side toward the lantern door (the glass blocks the way round)
        stand: P(u + 17 * (((((-90 - u) % 360) + 540) % 360 - 180) >= 0 ? 1 : -1), 2.08, DECK), facing: face(toward[0], toward[1]),
        eye: W(lx - toward[0] * 0.62, DECK + 1.37, lz - toward[1] * 0.62),
        pivot: W(lx, DECK + 1.33, lz),
      };
      const [sx, sz] = this.local(this.spots.sea.stand), seaU = Math.atan2(sz - TW.z, sx - TW.x) * 180 / Math.PI;
      if (Math.abs(((seaU - u) % 360 + 540) % 360 - 180) < 35) {
        const nu = u + (((seaU - u) % 360 + 540) % 360 - 180 > 0 ? 40 : -40);
        this.spots.sea = { ...this.spots.sea, stand: P(nu, 2.15, DECK), facing: face(Math.cos(nu * Math.PI / 180), Math.sin(nu * Math.PI / 180)) };
      }
    }
    this.lampSpots = [Object.assign(W(1.4, HOUSE.floor + 1.95, -3.38), { indoor: 2.2 }), Object.assign(W(-2.18, HOUSE.floor + 0.99, -1.46), { indoor: 1.1 })];
    // in the tower: hurricane lamps on the workbench, on two window sills up the stair and on the watch desk; the
    // little windows let a cool daylight in
    const lampAt = (u, r, y, indoor) => Object.assign(W(...uAt(u, r, y)), { indoor });
    this.towerLamps = [lampAt(-40 + YARD.bench, 1.5, Z0 + 1.1, 1.5), lampAt(160, 1.75, 2.62 + 0.25, 1.2), lampAt(-80, 1.62, 8.42 + 0.25, 1.2), lampAt(62, 1.36, WATCH + 0.98, 1.4)];
    this.towerDay = [[160, 3.1], [40, 6.0], [-80, 8.9], [160, 11.8], [40, 14.1]].map(([u, y]) => Object.assign(W(...uAt(u, R_IN(y) - 0.25, y)), { indoor: 1.25, day: true, color: new THREE.Color('#dfe8f2') }));
    this.fireSpot = Object.assign(W(-2.5, HOUSE.floor + 0.5, -4.9), { indoor: 1.5, color: new THREE.Color('#ff7a2e'), fire: true });
    // daylight from the windows, cool and soft, fading as the lamps are lit (the walls keep the sun out of the room)
    this.daySpots = [Object.assign(W(-1.2, HOUSE.floor + 2.1, -4.6), { indoor: 1.6, day: true, color: new THREE.Color('#dfe8f2') }),
      Object.assign(W(2.2, HOUSE.floor + 2.1, -2.6), { indoor: 1.3, day: true, color: new THREE.Color('#dfe8f2') })];
    // the keeper's hand lamp, carried up and down the tower stair (lit only while climbing: activities.lighthouseClimb)
    this.handLamp = Object.assign(new THREE.Vector3(), { indoor: 0, color: new THREE.Color('#ffb46a') });
    this.beaconSpot = Object.assign(W(TW.x, FOCAL, TW.z), { indoor: 0, color: new THREE.Color('#ffe2a8') });
    this.chimney = { pos: W(-3.75, 7.4, -4.9), smoking: true, dynamic: true };   // dynamic: hushed while you look out over it from the gallery
    this.doors = []; this.insideW = 0; this.lensAng = 0; this.fireFlicker = 1; this.towerCam = false; this.camSide = 1; this.camSideW = 1; this.spin = 0;
    // the house's roof keeps the rain off (particles.js shelter box: centre, turn, half sizes, floor, ridge)
    const hc = W(0, 0, -3.7);
    this.shelter = { x: hc.x, z: hc.z, cos: c, sin: s, hx: 4.75, hz: 3.4, floorY: this.padY + 0.3, eaveY: this.padY + 3.5, rise: 2.05 };
    // the path up the hill as a route the hike can walk (from the foot of the hill to the keeper's door)
    const pts = B.s.map(([x, z], i) => new THREE.Vector3(x, B.h[i], z));
    this.route = {
      path: pts,
      nearestIndex(p) { let bi = 0, bd = Infinity; pts.forEach((q, i) => { const d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2; if (d < bd) { bd = d; bi = i; } }); return bi; },
      spots: { trailhead: pts[0].clone(), summit: W(6.1, 0, -4.3) },
      msgs: {
        up: 'You set off up the lighthouse path. (Any move key to walk it yourself.)',
        down: 'Down the hill path toward the woods. (Any move key to walk yourself.)',
        top: 'The lighthouse terrace: the sea on every side, the whole island below. The keeper’s door is open.',
        bottom: 'Back at the foot of the lighthouse hill.',
        labelUp: 'climbing the lighthouse hill', labelDown: 'heading down the hill',
      },
    };
  }

  covered(x, y, z) {
    const [lx, lz] = this.local({ x, z }), sh = this.shelter;
    if (Math.abs(lx) > sh.hx || Math.abs(lz + 3.7) > sh.hz) return false;
    return y > sh.floorY && y < sh.eaveY + sh.rise + 0.1;
  }
  local(p) { const dx = p.x - LIGHTHOUSE.x, dz = p.z - LIGHTHOUSE.z; return [dx * this.c - dz * this.s, dx * this.s + dz * this.c]; }
  // under a roof: the house, the passage and the doorway into the tower, the tower and its lantern (the camera keeps
  // inside); dark: the same less the glass lantern (the lamps come on, the sky light is shut out)
  isInside(p) { return this.inHouse(p) || this.inShaft(p) || this.inLantern(p); }
  isDark(p) { return this.inHouse(p) || this.inShaft(p); }
  inHouse(p) {
    const [lx, lz] = this.local(p), y = p.y - this.padY;
    if (y < HOUSE.floor - 0.4 || y > HOUSE.ceil) return false;
    return (lx > HOUSE.x0 && lx < HOUSE.x1 && lz > HOUSE.z0 && lz < HOUSE.z1) || (Math.abs(lx) < 0.66 && lz >= HOUSE.z1 && lz < 1.4);
  }
  onGallery(p) { return p.y > this.padY + DECK - 0.5 && Math.hypot(p.x - this.axis.x, p.z - this.axis.z) < GAL + 0.3; }
  // the tower's own frame: (X, Y) about the axis, the angle (deg) and the height in the model frame
  towerLocal(p) { const [lx, lz] = this.local(p); const X = lx - TW.x, Y = lz - TW.z; return { X, Y, r: Math.hypot(X, Y), u: Math.atan2(Y, X) * 180 / Math.PI, h: p.y - this.padY }; }
  inShaft(p) { const t = this.towerLocal(p); return t.h > Z0 - 0.35 && t.h < ZT && t.r < R_IN(t.h) + 0.05; }
  inLantern(p) { const t = this.towerLocal(p); return t.h > DECK - 0.35 && t.h < DECK + 2.6 && t.r < LR - 0.05; }
  // the stair's surface under (X, Y): of the treads one above another, the highest he can step to (top, world y)
  stairTop(X, Y, top) {
    const r = Math.hypot(X, Y);
    if (r < ST.NEWEL - 0.02 || r > R_IN(Z0) + 0.02) return -Infinity;
    const u = Math.atan2(Y, X) * 180 / Math.PI;
    const s0 = ((((ST.U0 - u) % 360) + 360) % 360) / ST.DU;      // 0..16: where in a turn
    let best = -Infinity;
    for (let k = -1; k <= 5; k++) {
      const sv = s0 + 16 * k;
      if (sv < -0.5 || sv > ST.SEND) continue;
      const h = sv < ST.N - 0.5 ? Z0 + ST.RISE * (Math.round(sv) + 1) : WATCH;
      if (r > R_IN(h) + 0.02) continue;
      const y = this.padY + h;
      if (y <= top + 1e-4 && y > best) best = y;
    }
    return best;
  }
  // lamps for the room he's in: the house's, or the tower's nearest
  spotsFor(focus, n) {
    if (focus && (this.inShaft(focus) || this.inLantern(focus))) {
      return [...this.towerLamps, ...this.towerDay].sort((a, b) => a.distanceToSquared(focus) - b.distanceToSquared(focus)).slice(0, n);
    }
    return [this.fireSpot, ...this.lampSpots, this.handLamp, ...this.daySpots].slice(0, n);
  }
  get orbit() { return !this.towerCam; }
  get fovAdd() { return 7 + 13 * (this.towerW || 0); }      // a wider lens in the narrow tower
  // the orbit camera held inside the room, under the ceiling; in the tower, a camera that rides round the stair
  roomView(t, pos, look, follow) {
    const feet = { x: t.x, y: t.y - 1.55, z: t.z };
    this.towerCam = this.inShaft(feet) || this.inLantern(feet);
    if (this.towerCam) { this.towerView(t, feet, pos, look); return; }
    this.houseView(t, pos, follow);
    look.copy(t);
  }
  // in the room it orbits, held inside the walls. The passage to the tower is narrow: there it draws in close behind him, and when
  // he comes out of it into the room it may stand in the passage at his back
  houseView(t, pos, follow) {
    pos.copy(follow || t); const [tx, tz] = this.local(t), st = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
    let [lx, lz] = this.local(pos); const p = st(HOUSE.z1 - 0.8, HOUSE.z1 + 0.2, tz) * (Math.abs(tx) < 0.8 ? 1 : 0), d0 = Math.hypot(lx - tx, lz - tz) || 1, m = d0 + (Math.min(d0, 1.75) - d0) * p; lx = tx + (lx - tx) / d0 * m; lz = tz + (lz - tz) / d0 * m;
    const inl = Math.max(p, st(0.95, 0.5, Math.abs(lx)) * st(1.0, 0.6, Math.abs(tx))), zm = HOUSE.z1 - 0.3; lz = clamp(lz, HOUSE.z0 + 0.35, zm + (1.05 - zm) * inl);
    const nar = Math.max(p, st(zm - 0.1, zm + 0.25, lz)), xm = HOUSE.x1 - 0.35 + (0.34 - (HOUSE.x1 - 0.35)) * nar; lx = clamp(lx, -xm, xm);
    const w = this.W(lx, 0, lz); pos.set(w.x, clamp(pos.y, this.padY + HOUSE.floor + 1.1, this.padY + (nar > 0.3 ? 2.35 : HOUSE.ceil - 0.3)), w.z);
    const d = Math.hypot(pos.x - t.x, pos.z - t.z); if (d < 1.6) pos.y = Math.min(this.padY + (nar > 0.3 ? 2.5 : HOUSE.ceil - 0.25), Math.max(pos.y, t.y + 1.6 - d * 0.5));
  }
  // a step or two round the stair behind him on the way up, ahead of him (and above) on the way down: it swings
  // over close by the newel when he turns about. In the lantern it stands across the floor from him.
  towerView(t, feet, pos, look) {
    const tl = this.towerLocal(feet), lantern = tl.h > DECK - 0.4;
    const w = this.camSideW, sgn = Math.sign(w) || 1;
    // out by the wall, a good way round: the upper turn's tread over the camera is ~2.4 m above his feet there
    const du = (lantern ? 62 : 60) * (0.25 + 0.75 * Math.abs(w)) * sgn;
    const r = lantern ? 1.25 : Math.min(1.32, R_IN(tl.h) - 0.24) * (0.4 + 0.6 * Math.abs(w));
    const a = (tl.u + du) * Math.PI / 180;
    let ch = tl.h + (lantern ? 1.78 : w > 0 ? 1.95 : 2.1) + 0.3 * (1 - Math.abs(w));
    if (!lantern) ch = Math.min(ch, tl.h > WATCH - 0.3 ? DECK - 0.4 : ch);
    pos.copy(this.W(TW.x + r * Math.cos(a), ch, TW.z + r * Math.sin(a)));
    look.copy(t);
  }

  async load(loader) {
    const base = import.meta.env.BASE_URL;
    const [doors, gltf, room, tower, props] = await Promise.all([loader.loadAsync(base + 'models/lh_doors.glb'), loader.loadAsync(base + 'models/lighthouse.glb'), loader.loadAsync(base + 'models/keeper_room.glb').catch(() => null),
      loader.loadAsync(base + 'models/tower_interior.glb').catch(() => null), loader.loadAsync(base + 'models/tower_props.glb').catch(() => null)]);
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
      tex(base + 'textures/factory/brick.jpg', { rep: 1 / 0.9 }), tex(base + 'textures/factory/brick_n.png', { srgb: false, rep: 1 / 0.9 }),
      tex(base + 'textures/factory/concrete.jpg', { srgb: false, rep: 0.5 }), tex(base + 'textures/room/grain.jpg', { srgb: false, rep: 1.2 }), tex(base + 'textures/room/grain_n.png', { srgb: false, rep: 1.2 }),
    ]);
    // lights and glass that the time of day drives
    this.lampMat = new THREE.MeshBasicMaterial({ color: '#fff0c8', toneMapped: false });
    this.glowMat = new THREE.MeshBasicMaterial({ color: '#ffd79a' });
    this.fireMat = new THREE.MeshBasicMaterial({ color: '#ff7a24', toneMapped: false });
    this.winMat = new THREE.MeshStandardMaterial({ color: '#b9c8cc', roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.32, depthWrite: false, emissive: '#ffb066', emissiveIntensity: 0, side: THREE.DoubleSide });
    this.lanternGlass = new THREE.MeshStandardMaterial({ color: '#d4e2e4', roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.18, depthWrite: false, emissive: '#ffd59a', emissiveIntensity: 0, side: THREE.DoubleSide });
    this.lensMat = new THREE.MeshStandardMaterial({ color: '#e4efe9', roughness: 0.02, metalness: 0.2, transparent: true, opacity: 0.5, depthWrite: false, emissive: '#ffe0a0', emissiveIntensity: 0, side: THREE.DoubleSide });
    const bases = new Map();
    const baseFor = (src, glazing) => {
      const key = (src.name || '').replace(/^MI_YG_|^LH_/, '');
      const k2 = glazing ? 'Glazing' : key;
      if (bases.has(k2)) return bases.get(k2);
      let m;
      if (glazing) m = this.lanternGlass;
      else if (key === 'Lamp') m = this.lampMat;
      else if (key === 'Glow' || key === 'Bulb') m = this.glowMat;
      else if (key === 'Fire') m = this.fireMat;
      else if (key === 'Glass') m = this.winMat;
      else if (key === 'Lens') m = this.lensMat;
      else {
        m = src.clone();
        if (/^(Granite|GraniteDark|Stone|Stone2)$/.test(key) && concrete) { m.map = concrete; m.roughness = 0.92; }
        if (/^(Plaster|White)$/.test(key) && concrete) { m.map = concrete; m.color.multiplyScalar(1.12); m.roughness = 0.95; }
        if (key === 'Brick' && brick) { m.map = brick; if (brickN) { m.normalMap = brickN; m.normalScale.set(0.9, 0.9); } m.color.set('#d8c4b8'); m.roughness = 0.92; }
        if (/^(Wood|Floor|Floor1|Floor2|Floor3|DarkWood|PaleWood|Beam|Timber)$/.test(key) && grain) { m.map = grain; if (grainN) { m.normalMap = grainN; m.normalScale.set(0.4, 0.4); } }
        // no environment map to reflect, so bare metal would go black: painted iron, and metals kept half-dielectric
        if (/^(Iron|Steel|Brass|Copper)$/.test(key)) { m.metalness = Math.min(m.metalness, 0.5); m.roughness = Math.max(0.38, m.roughness); }
        if (key === 'Iron') { m.color.set('#2b302e'); m.metalness = 0.25; m.roughness = 0.5; }
        if (key === 'Tile') { m.metalness = 0.15; m.roughness = 0.45; }
        if (key === 'Oilskin' || key === 'Oilcloth') m.roughness = 0.42;
      }
      m.userData.key = k2;
      bases.set(k2, m);
      return m;
    };
    const aoDirect = (m) => {
      m.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
          #ifdef USE_AOMAP
            reflectedLight.directDiffuse *= mix(1.0, ambientOcclusion, 0.55);
            reflectedLight.directSpecular *= mix(1.0, ambientOcclusion, 0.55);
          #endif`);
      };
      m.customProgramCacheKey = () => 'ao-direct';
    };
    const floatAttrs = (o) => {     // meshopt quantized → float, so the AO uv1 and the normals behave
      for (const k of Object.keys(o.geometry.attributes)) {
        const a = o.geometry.attributes[k];
        if (a.normalized || !(a.array instanceof Float32Array)) {
          const f = new Float32Array(a.count * a.itemSize);
          for (let i = 0; i < a.count; i++) for (let cc = 0; cc < a.itemSize; cc++) f[i * a.itemSize + cc] = a.getComponent(i, cc);
          o.geometry.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize));
        }
      }
    };
    const attachAO = async (pieces, names, prefix, strength = 1) => {
      const maps = await Promise.all(names.map((k) => (pieces.has(k) ? tex(`${base}textures/ao/${prefix}${k}.jpg`, { srgb: false, flip: false, channel: 1 }) : null)));
      names.forEach((k, i) => {
        const ao = maps[i]; if (!ao) return;
        const own = new Map();
        for (const o of pieces.get(k)) {
          const b = o.material;
          if (b.isMeshBasicMaterial || b.transparent || !o.geometry.attributes.uv1) continue;
          let m = own.get(b);
          if (!m) { m = b.clone(); m.aoMap = ao; m.aoMapIntensity = strength; aoDirect(m); own.set(b, m); }
          o.material = m;
        }
      });
    };
    // the Blender model: house, tower, lantern, terrace
    const g = gltf.scene, pieces = new Map(), nodes = {};
    this.far = [];                                   // hidden from afar (the stair inside the tower, the room)
    g.traverse((o) => {
      if (/^LH_/.test(o.name || '') && !nodes[o.name]) nodes[o.name] = o;
      if (!o.isMesh) return;
      // the piece is the LH_<Name> node: a Blender object with several materials loads as that node over meshes
      // named LH_<Name>_1, LH_<Name>_2 …, which are not pieces of their own
      let n = o; while (n && !/^LH_[A-Za-z]+$/.test(n.name || '')) n = n.parent;
      const piece = n ? n.name.slice(3) : null;
      if (piece) { if (!pieces.has(piece)) pieces.set(piece, []); pieces.get(piece).push(o); }
      floatAttrs(o);
      o.material = baseFor(o.material, piece === 'Glazing');
      if (o.material.userData.key === 'Floor') o.visible = false;      // the Unreal room brings its own boards
      o.castShadow = /^(Tower|House|HouseWalls|Roof|Lantern|Gallery|Site)$/.test(piece || '') && !o.material.transparent;
      o.receiveShadow = true;
    });
    // the walls came out of Blender with corners shared round every opening, so light slid across them in strips: give the tower the
    // roundness it was turned with, and the house its flat faces
    const square = (o, round) => {
      const g2 = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, P = g2.attributes.position, N = new Float32Array(P.count * 3), M = new THREE.Matrix4(); let up = o; const chain = []; while (up && up !== g) { up.updateMatrix(); chain.unshift(up.matrix); up = up.parent; } for (const m of chain) M.multiply(m);
      const back = new THREE.Matrix3().getNormalMatrix(M).invert(), v = [0, 1, 2].map(() => new THREE.Vector3()), f = new THREE.Vector3(), e = new THREE.Vector3(), n = new THREE.Vector3();
      for (let i = 0; i < P.count; i += 3) {
        for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(P, i + k).applyMatrix4(M); f.subVectors(v[1], v[0]).cross(e.subVectors(v[2], v[0])).normalize();
        for (let k = 0; k < 3; k++) {
          n.copy(f);
          if (round && Math.abs(f.y) < 0.35) { const dx = v[k].x - TW.x, dz = v[k].z - TW.z, r = Math.hypot(dx, dz), d = (f.x * dx + f.z * dz) / r; if (Math.abs(d) > 0.8 && (Math.abs(r - R_OUT(v[k].y)) < 0.05 || Math.abs(r - R_IN(v[k].y)) < 0.05)) n.set(dx / r * Math.sign(d), 0.033 * Math.sign(d), dz / r * Math.sign(d)); }
          n.applyMatrix3(back).normalize(); N[(i + k) * 3] = n.x; N[(i + k) * 3 + 1] = n.y; N[(i + k) * 3 + 2] = n.z;
        }
      }
      g2.setAttribute('normal', new THREE.BufferAttribute(N, 3)); if (g2.attributes.tangent) g2.deleteAttribute('tangent'); o.geometry = g2;
    };
    for (const o of pieces.get('Tower') || []) if (o.material.userData.key === 'White') square(o, true);
    for (const o of pieces.get('HouseWalls') || []) square(o, false);
    // the corner stones stood a hand's breadth out of the plaster like drawers left open: let them into the wall, two fingers proud
    for (const o of (pieces.get('House') || []).filter((o) => o.material.userData.key === 'Granite')) {
      const P = o.geometry.attributes.position, M = new THREE.Matrix4(), v = new THREE.Vector3(); for (let up = o; up && up !== g; up = up.parent) { up.updateMatrix(); M.premultiply(up.matrix); } const back = M.clone().invert(); let n = 0;
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(M); const x = Math.abs(v.x) - 4.3, z = Math.abs(v.z + 3.7) - 2.9; if (v.y < 0.48 || x < -0.6 || z < -0.6 || (x < 0.06 && z < 0.06)) continue;
        v.x = Math.sign(v.x) * (4.3 + Math.min(x, 0.04)); v.z = -3.7 + Math.sign(v.z + 3.7) * (2.9 + Math.min(z, 0.04)); v.applyMatrix4(back); P.setXYZ(i, v.x, v.y, v.z); n++;
      }
      if (n) { P.needsUpdate = true; o.geometry.computeBoundingSphere(); o.geometry.computeBoundingBox(); }
    }
    // two doorways cut open: one through the tower's wall from the yard, and the front door, which had been drawn shut
    const inModel = (o, top) => { const M = new THREE.Matrix4(); for (let up = o; up && up !== top; up = up.parent) { up.updateMatrix(); M.premultiply(up.matrix); } return M; };
    const arch = (w, y0) => { const h = YARD.rise * w / YARD.hw, R = (w * w + h * h) / (2 * h), a = Math.asin(w / R), L = [[-w, y0]]; for (let i = 0; i <= 14; i++) { const q = -a + 2 * a * i / 14; L.push([R * Math.sin(q), YARD.spring + h - R + R * Math.cos(q)]); } L.push([w, y0]); return L; };
    const opening = this.opening = doorway(arch(YARD.hw + 0.05, Z0 + 0.002), TW.x, TW.z, YDIR[0], YDIR[1], 1.4, 3.2);
    for (const o of pieces.get('Tower') || []) cutPrism(o, inModel(o, g), opening);
    for (const o of pieces.get('House') || []) if (/^(Paint|Wood|Brass)$/.test(o.material.userData.key)) cutPrism(o, inModel(o, g), [[1, 0, 0, 4.31], [-1, 0, 0, -4.05], [0, 0, 1, -3.608], [0, 0, -1, 4.592], [0, 1, 0, 2.597], [0, -1, 0, -0.455]]);
    // the bench before the house had its back to the sea side: round with it, so that one leans against the back and looks out
    for (const o of pieces.get('Site') || []) {
      const M = inModel(o, g), back = M.clone().invert(), geo = o.geometry, P = geo.attributes.position, N = geo.attributes.normal, ix = geo.index?.array, v = new THREE.Vector3(), c = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(M), nb = nm.clone().invert(), hit = new Set(), T = ix ? ix.length : P.count;
      for (let i = 0; i < T; i += 3) { c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(P, ix ? ix[i + k] : i + k).applyMatrix4(M)); c.divideScalar(3); if (Math.abs(c.x - 0.4) < 1.0 && Math.abs(c.z + 7.62) < 0.34 && c.y > 0.02 && c.y < 1.0) for (let k = 0; k < 3; k++) hit.add(ix ? ix[i + k] : i + k); }
      for (const i of hit) { v.fromBufferAttribute(P, i).applyMatrix4(M); v.x = 0.8 - v.x; v.z = -15.24 - v.z; v.applyMatrix4(back); P.setXYZ(i, v.x, v.y, v.z); if (N) { v.fromBufferAttribute(N, i).applyMatrix3(nm); v.x = -v.x; v.z = -v.z; v.applyMatrix3(nb).normalize(); N.setXYZ(i, v.x, v.y, v.z); } }
      if (hit.size) { P.needsUpdate = true; if (N) N.needsUpdate = true; }
    }
    await attachAO(pieces, AO_LH, 'LH_', 0.7);
    this.hangDoors(doors.scene, baseFor);
    // the passage stood clear of the ground: a granite footing under each of its walls
    { const stone = (pieces.get('House') || []).find((o) => o.material.userData.key === 'Granite'); if (stone) { const b = bases.get('Granite') || stone.material; for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 2.0), b); m.position.set(s * 0.83, 0.12, 0.05); m.castShadow = m.receiveShadow = true; m.name = 'LH_Footing'; g.add(m); } } }
    if (nodes.LH_Step) nodes.LH_Step.visible = false;
    this.root.add(g);
    this.model = g;
    this.lens = nodes.LH_Lens || null;
    this.lensQ0 = this.lens ? this.lens.quaternion.clone() : null;
    // the pennant streams in the wind: keep its rest shape
    this.flagNode = nodes.LH_Flag || null; const flagMesh = []; nodes.LH_Flag?.traverse((o) => { if (o.isMesh) { o.geometry = o.geometry.clone(); o.material = o.material.clone(); o.material.side = THREE.DoubleSide; flagMesh.push(o); } });
    this.flag = flagMesh.map((o) => ({ o, rest: o.geometry.attributes.position.array.slice() }));
    // granite treads down the stone stair at the top of the path (instanced copies of the Blender tread)
    if (nodes.LH_Step) this.layTreads(nodes.LH_Step);
    // the keeper's room (Unreal)
    if (room) {
      const r = room.scene, rp = new Map(), rn = {};
      r.traverse((o) => {
        if (/^YL_/.test(o.name || '') && !rn[o.name]) rn[o.name] = o;
        if (!o.isMesh) return;
        let n = o; while (n && !/^YL_/.test(n.name || '')) n = n.parent;
        const piece = n ? n.name.slice(3) : null;
        if (piece) { const k = piece.replace(/^(Desk)Chair$|^Chair[EW]$/, 'Chair'); if (!rp.has(k)) rp.set(k, []); rp.get(k).push(o); }
        floatAttrs(o);
        // the tower's meshes have no tangents: shared materials would switch shader variant at every draw
        if (o.geometry.attributes.tangent) o.geometry.deleteAttribute('tangent');
        o.material = baseFor(o.material, false);
        o.castShadow = false; o.receiveShadow = true;
      });
      for (const o of rp.get('Telescope') || []) o.parent.remove(o); rp.delete('Telescope');      // the glass is up on the gallery, where there is something to see
      await attachAO(rp, AO_YL, 'SM_YL_');
      r.position.copy(ROOM_OFF);
      this.root.add(r); this.far.push(r);
      const spinner = (name) => { const o = rn[name]; return o ? { o, q0: o.quaternion.clone() } : null; };
      this.hands = { h: spinner('YL_HandH'), m: spinner('YL_HandM') };
    }
    // the tower inside (Unreal): stair, dado, landing and ladder, the watch room's desk, the ground floor's bench and
    // rack, laid on the tower's axis at its floor (the Unreal frame: X → x, Y → z, Z → y, centimetres)
    if (tower) {
      const tg = tower.scene, tp = new Map();
      tg.traverse((o) => {
        if (!o.isMesh) return;
        let n = o; while (n && !/^YT_/.test(n.name || '')) n = n.parent;
        const piece = n ? n.name.slice(3) : null;
        if (piece) { if (!tp.has(piece)) tp.set(piece, []); tp.get(piece).push(o); }
        floatAttrs(o);
        if (o.geometry.attributes.tangent) o.geometry.deleteAttribute('tangent');
        o.material = baseFor(o.material, false);
        if (o.material.userData.key === 'Iron' && piece !== 'Ground') {       // the stair's iron: a grey-green paint that
          if (!this.stairIron) { this.stairIron = o.material.clone(); this.stairIron.color.set('#56645d'); this.stairIron.roughness = 0.55; this.stairIron.userData.key = 'StairIron'; }
          o.material = this.stairIron;                                          // reads in the lamp and window light
        }
        o.castShadow = false; o.receiveShadow = true;
      });
      // the workbench and the oil rack stand along the wall where the yard door is: each goes round the axis a little to make room
      const inTower = (o) => new THREE.Matrix4().makeTranslation(TW.x, Z0, TW.z).multiply(inModel(o, tg));
      for (const o of tp.get('Ground') || []) {
        const M = inTower(o), back = M.clone().invert(), geo = o.geometry = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, Q = geo.attributes.position, N = geo.attributes.normal, v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(M), nb = nm.clone().invert(), up = new THREE.Vector3(0, 1, 0);
        for (let i = 0; i < Q.count; i += 3) { let u = 0; for (let k = 0; k < 3; k++) { v.fromBufferAttribute(Q, i + k).applyMatrix4(M); u += Math.atan2(v.z - TW.z, v.x - TW.x) * 60 / Math.PI; } const turn = -(u < -30 ? YARD.bench : YARD.rack) * Math.PI / 180;
          for (let k = 0; k < 3; k++) { v.fromBufferAttribute(Q, i + k).applyMatrix4(M); v.x -= TW.x; v.z -= TW.z; v.applyAxisAngle(up, turn); v.x += TW.x; v.z += TW.z; v.applyMatrix4(back); Q.setXYZ(i + k, v.x, v.y, v.z); n.fromBufferAttribute(N, i + k).applyMatrix3(nm).applyAxisAngle(up, turn).applyMatrix3(nb).normalize(); N.setXYZ(i + k, n.x, n.y, n.z); } }
        geo.computeBoundingBox(); geo.computeBoundingSphere();
      }
      for (const o of tp.get('Dado') || []) cutPrism(o, inTower(o), opening);
      await attachAO(tp, AO_YT, 'SM_YT_', 0.9);
      tg.position.set(TW.x, Z0, TW.z);
      this.root.add(tg); this.far.push(tg);
      this.towerModel = tg;
    }
    // the keeper's small things (Blender): lamps, oil cans, the cask, the log, the clock and glass, and the telescope
    if (props) {
      const src = {};
      props.scene.traverse((o) => {
        if (/^TP_/.test(o.name || '') && !src[o.name]) src[o.name] = o;
        if (!o.isMesh) return;
        floatAttrs(o);
        o.material = baseFor(o.material, false);
        o.castShadow = false; o.receiveShadow = true;
      });
      const wallYaw = (u) => Math.atan2(-Math.cos(u * Math.PI / 180), -Math.sin(u * Math.PI / 180));   // facing the axis
      const put = (name, u, r, y, yaw = wallYaw(u), far = true) => {
        const o = src[name]; if (!o) return null;
        // a holder at the spot: the copy keeps its own transform (the compressed mesh's scale and offset)
        const c = new THREE.Group(), [lx, , lz] = uAt(u, r);
        c.add(o.clone(true)); c.position.set(lx, y, lz); c.rotation.set(0, yaw, 0); c.name = name;
        this.root.add(c); if (far) this.far.push(c);
        return c;
      };
      // ground floor: the lamp on the workbench, oil cans and the feeder on the rack, the cask, the fire bucket by
      // the door, rope under the stair, the tide table by the door
      put('TP_Lamp', -46 + YARD.bench, 1.58, Z0 + 0.86);
      { const K = YARD.rack; put('TP_OilCan', K, 1.7, Z0 + 0.105); put('TP_OilCan', 10 + K, 1.68, Z0 + 0.105, wallYaw(10 + K) + 0.3);
      put('TP_Feeder', 2 + K, 1.66, Z0 + 0.645); put('TP_OilCan', 9 + K, 1.66, Z0 + 0.645, wallYaw(9 + K) - 0.2);
      put('TP_Lamp', 4 + K, 1.66, Z0 + 1.185); }
      put('TP_Cask', 47, 1.42, Z0);
      put('TP_Bucket', 68, 1.55, Z0);
      put('TP_Rope', 75, 1.2, Z0);
      put('TP_Notice', -72, R_IN(Z0 + 1.5) - 0.005, Z0 + 1.5);
      // up the stair: lamps on two window sills
      put('TP_Lamp', 160, R_IN(2.62) + 0.14, 2.62); put('TP_Lamp', -80, R_IN(8.42) + 0.14, 8.42);
      // the watch room: log and lamp on the desk, the clock and the barometer on the wall, glasses on the sill
      put('TP_Logbook', 72, 1.3, WATCH + 0.775);
      put('TP_Lamp', 62, 1.36, WATCH + 0.775);
      put('TP_Clock', 56, R_IN(WATCH + 1.8) - 0.005, WATCH + 1.8);
      put('TP_Barometer', 118, R_IN(WATCH + 1.5) - 0.005, WATCH + 1.5);
      put('TP_Binoculars', 40, R_IN(WATCH + 0.4) + 0.1, WATCH + 0.4, wallYaw(40) + 0.5);
      // the lantern: the brass feeder by the pedestal
      put('TP_Feeder', 170, 1.42, DECK, 0.4);
      // the gallery telescope, pointed out over the ship lanes (activities.telescope swings it onto a ship)
      const T = this.telescope;
      const tel = put('TP_Telescope', T.u, 2.36, DECK, T.yaw, false);
      if (tel) { T.obj = tel; T.yaw0 = T.yaw; }
    }
    this.makeBeams();
    return g;
  }

  // both doors on their hinges, and the stone round the new one
  hangDoors(src, baseFor) {
    const mats = new Map(), of = (key) => { if (!mats.has(key)) { const like = baseFor({ name: 'LH_' + (key === 'Bulb' ? 'Lamp' : key), clone: () => new THREE.MeshStandardMaterial({ color: '#777' }) }, false); let m = like; if (!like.isMeshBasicMaterial && !like.transparent) { m = like.clone(); m.vertexColors = true; m.aoMap = null; } mats.set(key, m); } return mats.get(key); };
    const lay = (name, into) => { const by = new Map(); for (const { g, key } of partsOf(src, name)) { const m = of(key), k = m.uuid; if (!by.has(k)) by.set(k, [m, []]); by.get(k)[1].push(g); } for (const [m, gs] of by.values()) { const o = new THREE.Mesh(gs.length > 1 ? mergeGeometries(gs) : gs[0], m); o.name = name; o.castShadow = !m.transparent && !m.isMeshBasicMaterial; o.receiveShadow = true; into.add(o); } };
    const P = new THREE.Group(); P.position.set(TW.x, 0, TW.z); P.rotation.y = Math.atan2(YDIR[0], YDIR[1]); this.root.add(P); lay('LD_Portal', P);
    const hinge = (name, into, x, y, z, shut, swing, at, r) => { const h = new THREE.Group(); h.position.set(x, y, z); h.rotation.y = shut; h.name = name; into.add(h); lay(name, h); this.doors.push({ h, shut, swing, at, r, a: 0, was: false }); };
    hinge('LD_Leaf', P, -YARD.hw + 0.015, Z0 + 0.012, YARD.face - 0.012, 0, -1.86, this.yard(0, Z0, 2.6), 1.75);      // out into the yard
    hinge('LD_Front', this.root, 4.13, HOUSE.floor - 0.002, -3.62, Math.PI / 2, 1.5, this.W(4.1, HOUSE.floor, -4.1), 1.7);      // into the house
  }

  // On the stair the steps lead: whatever way he is sent along it he goes up it or down it, an arm from the newel, never into the wall.
  // (ix: which keys; the sense is kept while they are held, for the camera swings round as he turns.) Returns the way to go, or null.
  guide(pos, dx, dz, key, yaw) {
    const t = this.towerLocal(pos); if (t.r > R_IN(t.h) + 0.1 || t.h < Z0 + 0.12 || t.h > WATCH - 0.04) { this.sense = 0; return null; }
    const a = t.u * Math.PI / 180, ux = Math.sin(a), uz = -Math.cos(a), wx = ux * this.c + uz * this.s, wz = -ux * this.s + uz * this.c;      // up the stair, in the world
    if (!this.sense || key !== this.senseKey) { const d = dx * wx + dz * wz; this.sense = Math.abs(d) > 0.3 ? Math.sign(d) : Math.sign(Math.sin(yaw) * wx + Math.cos(yaw) * wz) || 1; this.senseKey = key; }
    const rx = Math.cos(a) * this.c + Math.sin(a) * this.s, rz = -Math.cos(a) * this.s + Math.sin(a) * this.c, k = clamp((GROOVE - t.r) * 2.2, -0.6, 0.6), X = wx * this.sense + rx * k, Z = wz * this.sense + rz * k, l = Math.hypot(X, Z); return [X / l, Z / l];
  }
  // whatever happens, he does not leave the tower through its wall: only by a door
  guard(from, to) {
    const f = this.towerLocal(from); if (f.r > R_IN(f.h) - 0.1 || f.h < Z0 - 0.3 || f.h > ZT + 0.6) return; const t = this.towerLocal(to), lim = R_IN(clamp(t.h, Z0, ZT)) - 0.26; if (t.r <= lim) return;
    if (t.h < Z0 + 0.7) for (const u of [-90, YARD.u]) if (Math.abs(((t.u - u) % 360 + 540) % 360 - 180) < 19) return;
    const k = lim / t.r, X = t.X * k + TW.x, Z = t.Y * k + TW.z; const w = this.W(X, 0, Z); to.x = w.x; to.z = w.z;
  }
  // the way from the yard to the gallery, for him to take by himself (activities.tower): points on the flat, the stair, the ladder
  get levels() { return { floor: Z0, watch: WATCH, deck: DECK }; }
  onStair(p) { const t = this.towerLocal(p); return t.r < R_IN(t.h) + 0.05 && t.h > Z0 + 0.12 && t.h < WATCH - 0.04; }
  stairAhead(p, up) { const t = this.towerLocal(p); return this.W(...uAt(t.u + (up ? -24 : 24), GROOVE)); }
  galleryAt(u, r = 2.17) { return this.W(...uAt(u, r, DECK)); }

  layTreads(stepNode) {
    const B = lighthousePath(), total = B.along[B.along.length - 1];
    const at = (a) => {        // position and height a metres along the path
      let i = 1; while (i < B.along.length - 1 && B.along[i] < a) i++;
      const t = clamp((a - B.along[i - 1]) / Math.max(1e-6, B.along[i] - B.along[i - 1]), 0, 1);
      const p = B.s[i - 1], q = B.s[i];
      return { x: p[0] + (q[0] - p[0]) * t, z: p[1] + (q[1] - p[1]) * t, h: B.h[i - 1] + (B.h[i] - B.h[i - 1]) * t, dx: q[0] - p[0], dz: q[1] - p[1] };
    };
    const list = [];
    for (let a = B.stairFrom + 0.3; a < total - 0.7; a += 0.42) {
      const p = at(a), up = at(a + 0.21);
      list.push({ x: p.x, z: p.z, y: up.h - 0.04, yaw: Math.atan2(p.dx, p.dz) });
    }
    const meshes = []; stepNode.traverse((o) => { if (o.isMesh) meshes.push(o); });
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    for (const src of meshes) {
      const im = new THREE.InstancedMesh(src.geometry, src.material, list.length);
      list.forEach((t, i) => { q.setFromAxisAngle(up, t.yaw); m4.compose(new THREE.Vector3(t.x, t.y, t.z), q, one); im.setMatrixAt(i, m4); });
      im.castShadow = false; im.receiveShadow = true; im.frustumCulled = false; im.name = 'lh_treads';
      this.root.parent.add(im);
    }
    this.treadCount = list.length;
  }

  // the lens throws two beams (its two bull's-eye panels face ±x); a glow at the lamp swells as a beam sweeps by
  makeBeams() {
    const geo = new THREE.CylinderGeometry(16, 0.35, BEAM_LEN, 28, 1, true);
    geo.rotateZ(-Math.PI / 2); geo.translate(BEAM_LEN / 2, 0, 0);
    this.beamMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      uniforms: { uI: { value: 0 }, uCol: { value: new THREE.Color('#ffe7b8') } },
      vertexShader: `varying float vT; varying vec3 vN; varying vec3 vV;
        void main(){ vT = uv.y; vec4 wp = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: `uniform float uI; uniform vec3 uCol; varying float vT; varying vec3 vN; varying vec3 vV;
        // clamp before pow: the interpolated uv can land a hair past 1, and pow(negative) is NaN under Direct3D,
        // a NaN pixel the bloom spread over the whole screen (black frames looking up at the light from the hill path)
        void main(){ float edge = pow(clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), 1.6); float a = pow(clamp(1.0 - vT, 0.0, 1.0), 1.7) * edge * uI * 0.16;
          gl_FragColor = vec4(uCol * a, a); }`,
    });
    const pivot = this.beamPivot = new THREE.Group();
    pivot.position.set(TW.x, FOCAL, TW.z);
    for (const sgn of [1, -1]) { const b = new THREE.Mesh(geo, this.beamMat); b.rotation.y = sgn > 0 ? 0 : Math.PI; b.frustumCulled = false; b.renderOrder = 5; pivot.add(b); }
    pivot.visible = false;
    this.root.add(pivot);
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const cx = cv.getContext('2d'), gr = cx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,245,220,1)'); gr.addColorStop(0.25, 'rgba(255,220,160,0.55)'); gr.addColorStop(1, 'rgba(255,200,120,0)');
    cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64);
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
    this.glow.position.set(TW.x, FOCAL, TW.z); this.glow.renderOrder = 6; this.glow.visible = false;
    this.root.add(this.glow);
  }

  update(env, dt, focus, camPos) {
    if (!this.model) return;
    const near = camPos ? camPos.distanceTo(this.root.position) : 0;
    for (const o of this.far) o.visible = near < 70;
    for (const D of this.doors) {      // the doors open for him, and fall to behind him
      const p = focus, want = p && Math.abs(p.y - D.at.y) < 1.2 && Math.hypot(p.x - D.at.x, p.z - D.at.z) < D.r + (D.a > 0.4 ? 0.5 : 0) ? 1 : 0, was = D.a; D.a = damp(D.a, want, want ? 4.2 : 1.9, dt);
      if ((was < 0.04 && D.a >= 0.04) || (was > 0.2 && D.a <= 0.2 && !want)) this.onDoor?.(want, D.at); const e = D.a * D.a * (3 - 2 * D.a); D.h.rotation.y = D.shut + D.swing * e;
    }
    this.insideW = damp(this.insideW, focus && this.isDark(focus) ? 1 : 0, 3, dt); this.towerW = damp(this.towerW || 0, focus && this.isInside(focus) && !this.inHouse(focus) ? 1 : 0, 3.2, dt);
    // which way round the stair he's going (up: the tower angle falls), for the stair camera
    if (focus) {
      const tl = this.towerLocal(focus);
      if (this.lastU != null && dt > 0) {
        const du = ((tl.u - this.lastU + 540) % 360) - 180;
        this.spin = damp(this.spin, Math.abs(du) < 30 ? du / dt : 0, 2.5, dt);
        if (this.spin < -12) this.camSide = 1; else if (this.spin > 12) this.camSide = -1;
      }
      this.lastU = tl.u;
    }
    this.camSideW = damp(this.camSideW, this.camSide, 1.6, dt);
    const lamp = env.lampFactor, t = env.elapsed;
    // the light: lit from dusk to dawn; the lens makes a turn every 20 s (a flash every 10)
    this.lensAng += dt * (Math.PI * 2 / 20);
    if (this.lens) this.lens.quaternion.copy(this.lensQ0).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.lensAng));
    this.beamPivot.rotation.y = this.lensAng;
    this.lampMat.color.setRGB(1, 0.94, 0.78).multiplyScalar(0.35 + 2.4 * lamp);
    this.lensMat.emissiveIntensity = 0.9 * lamp;
    this.lanternGlass.emissiveIntensity = 0.35 * lamp;
    this.beamMat.uniforms.uI.value = lamp * (1 - 0.5 * env.rain);
    this.beamPivot.visible = this.glow.visible = lamp > 0.02;
    if (camPos && this.glow.visible) {
      // how squarely a beam points at us: the flash
      const wp = this.beamPivot.getWorldPosition(new THREE.Vector3());
      const dir = camPos.clone().sub(wp); const dist = dir.length(); dir.normalize();
      const a = this.lensAng + this.yaw, bx = Math.cos(a), bz = -Math.sin(a);      // the +x beam in world
      const k = Math.pow(Math.max(0, Math.abs(dir.x * bx + dir.z * bz)), 24);
      // from the gallery itself a beam going by is light on the far water, not a fog over the lens
      const unit = (v) => Math.min(1, Math.max(0, v)), at = unit((Math.abs(dir.x * bx + dir.z * bz) - 0.55) / 0.35), close = 1 - unit((dist - 8) / 32);
      this.beamMat.uniforms.uI.value *= 1 - close * at * at * (3 - 2 * at);
      const sz = (2.5 + 9 * k) * Math.max(1, dist / 120) * (1 - 0.5 * close);
      this.glow.scale.set(sz, sz, 1);
      this.glow.material.opacity = lamp * (0.5 + 0.5 * k);
    }
    this.beaconSpot.indoor = 0;
    // the house: lamps in the windows after dark, the stove's fire breathing
    this.glowMat.color.setRGB(1, 0.84, 0.6).multiplyScalar(0.3 + lamp * 1.1);
    this.winMat.emissiveIntensity = lamp * 0.45;
    const f = 0.82 + 0.12 * Math.sin(t * 2.1) + 0.08 * Math.sin(t * 6.7 + 1.1);
    this.fireMat.color.setRGB(1.0, 0.42, 0.12).multiplyScalar(0.9 * f);
    this.fireFlicker = f; this.fireSpot.flick = f;
    // the pennant: a travelling wave, bigger toward the fly end, stronger with the wind
    const wind = 0.4 + (env.wind || 0.5);
    for (const { o, rest } of this.flag) {
      const pos = o.geometry.attributes.position, arr = pos.array;
      for (let i = 0; i < arr.length; i += 3) {
        const u = clamp((rest[i] + 5.5) / 1.6, 0, 1);
        arr[i + 2] = rest[i + 2] + Math.sin(t * 7 * wind - u * 6) * 0.16 * u * wind;
        arr[i + 1] = rest[i + 1] - u * u * 0.12 * (1.3 - Math.min(1.2, wind));
      }
      pos.needsUpdate = true; o.geometry.computeVertexNormals();
    }
    // the clock on the passage wall keeps the island's time
    if (this.hands) {
      const q = new THREE.Quaternion(), ax = new THREE.Vector3(0, 0, 1), h = env.hour;
      const turn = (pt, ang) => { if (pt) pt.o.quaternion.copy(pt.q0).multiply(q.setFromAxisAngle(ax, ang)); };
      turn(this.hands.h, -((h % 12) / 12) * Math.PI * 2); turn(this.hands.m, -(h % 1) * Math.PI * 2);
    }
  }
}
