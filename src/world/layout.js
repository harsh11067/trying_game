// Single source of truth for where things are in the valley.
// Units are metres. +Z points toward the viewer at start (south), the lake and the
// big mountains lie to the north (-Z), like the dream picture.
import { fbm, noise2, smoothstep, clamp } from '../core/noise.js';
import { KG } from './khata_ground.js';

export const WATER_LEVEL = 0;

export const LAKE = { x: 10, z: -165, rx: 135, rz: 58 };

export const TREEHOUSE = { x: -46, z: 78 };
export const START = { x: -30, z: 104, yaw: Math.PI }; // facing north
export const BRANCH_TREE = { x: -58, z: -92 };          // shoreline tree with a sitting branch
// an islet in the lake, west of the dock, with an arched bridge out to it (bridge.js); a cherry, a log seat, a stone lantern
export const ISLE = { x: -52, z: -134, r: 4.4, top: 0.88, bridge: { x: -52, z0: -116.2, z1: -130.3, rise: 1.3, w: 1.9 } };
export const DOCK = { x: 18, z: -103, len: 22, width: 2.6 };

export const CABINS = [
  { x: 42, z: 26, yaw: 0.35, kind: 'farm', s: 1.0 },
  { x: -112, z: -6, yaw: -0.5, kind: 'hut', s: 0.8 },
  { x: 96, z: -52, yaw: 0.9, kind: 'farm', s: 1.0, flip: true },
  { x: -66, z: -58, yaw: 0.15, kind: 'hut', s: 0.8 },
  { x: 138, z: 22, yaw: -0.25, kind: 'hut', s: 0.8, flip: true },
  { x: -150, z: 58, yaw: 0.6, kind: 'farm', s: 1.0 },
  { x: 76, z: 92, yaw: -0.8, kind: 'farm', s: 1.0, flip: true },
];
// the cattle barn at the east edge of the western pasture, its open side to the morning
export const BARN = { x: -88, z: 36, yaw: 1.25, kind: 'barn', s: 1.0 };
const YARDS = [...CABINS, BARN];
// how far each kind reaches from its middle with its earthen floor: [half its width, back, front]
export const HOUSES = { farm: [3.64, -2.64, 3.7], hut: [2.86, -2.2, 2.56], barn: [5.3, -3.3, 4.2] };
// house → world, and how far (x, z) is from the house's floor (front: metres of yard before the door counted as floor)
export const houseAt = (c, lx, lz) => { const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw); return [c.x + lx * cs + lz * sn, c.z - lx * sn + lz * cs]; };
function houseGap(c, x, z, front = 0) {
  const dx = x - c.x, dz = z - c.z, cs = Math.cos(c.yaw), sn = Math.sin(c.yaw), lx = dx * cs - dz * sn, lz = dx * sn + dz * cs, [w, b, f] = HOUSES[c.kind];
  return Math.hypot(Math.max(0, Math.abs(lx) - w), Math.max(0, b - lz, lz - f - front));
}
// metres from the nearest house and the trodden earth before its door (nothing grows there)
export function houseBareDist(x, z) { let d = 1e9; for (const c of YARDS) if (Math.abs(x - c.x) < 16 && Math.abs(z - c.z) < 16) d = Math.min(d, houseGap(c, x, z, 1.7)); return d; }

// the little Jizo at the trailhead, the fishing things on the bank by the dock, the fire on the peak: where people stop, nothing grows
export const JIZO = { x: 211.5, z: -160.76 }, BANK = { x: 13.7, z: -101.2 };
export const BARE = [[JIZO.x + 0.55, JIZO.z, 0.95], [BANK.x, BANK.z + 0.1, 1.15], [BANK.x - 1.6, BANK.z + 0.2, 0.95], [49.25, -318.37, 1.5],
  [79, -222, 2.3], [78.6, -224, 1.6], [79.4, -220.4, 1.5], [38.0, 32.1, 1.5], [-14, 156, 1.0]];      // the mill, the first farm's well, the old tree on the knoll

// Fruit trees: the peach orchard round the treehouse, a mixed grove east of the cabins (apple,
// persimmon, plum and yuzu in loose rows), and a few strays about the valley.
const GROVE_KINDS = ['apple', 'persimmon', 'yuzu', 'apple', 'plum', 'apple', 'persimmon', 'yuzu', 'persimmon', 'plum', 'apple', 'yuzu'];
export const ORCHARD = [
  { x: -86, z: 52 }, { x: -96, z: 78 }, { x: -78, z: 104 }, { x: -14, z: 60 },
  { x: -6, z: 92 }, { x: 18, z: 112 }, { x: -110, z: 104 },
].map((o) => ({ ...o, kind: 'peach' })).concat(
  GROVE_KINDS.map((kind, i) => { const r = Math.floor(i / 4), c = i % 4; return { x: 97 + c * 9 + (r % 2) * 4, z: 51 + r * 10, kind }; }),
  [{ x: -60, z: 30, kind: 'persimmon' }, { x: 30, z: 140, kind: 'apple' }, { x: 118, z: 100, kind: 'yuzu' }, { x: -120, z: 80, kind: 'plum' }],
  // the old meadow road: peach trees on both sides, their branches meeting over it (the story opens under them)
  [[-97.7, 1.5], [-95.7, -7.7], [-87, -4.4], [-85.1, -13.5], [-76.3, -9.9], [-74.2, -18.8], [-65.7, -14.4]].map(([x, z]) => ({ x, z, kind: 'peach' })),
);
export const OLD_ROAD = { x0: -106, x1: -58 };           // that stretch of the lane is half grown over
export const GROVE = { x: 112, z: 61 };

// The lantern works: a small brick mill with a sawtooth kawara roof (src/world/factory.js), on the meadow where the
// east lake trail leaves the lane, its back to the ponderosa stand and its door to the lane.
// It stands on a level yard cut into the slope (pad height in m; the hall floor is 1.1 m above it on a stone
// plinth, with four steps down from the door), the yard gravelled from the north wall to the lane.
export const FACTORY = { x: 150, z: -66, pad: 2.55 };
export const FACTORY_YARD = { x0: -10.6, x1: 10.6, z0: -8.9, z1: 10.6 };
export function factoryYardDist(x, z) {
  const lx = x - FACTORY.x, lz = z - FACTORY.z, Y = FACTORY_YARD;
  return Math.hypot(Math.max(Y.x0 - lx, 0, lx - Y.x1), Math.max(Y.z0 - lz, 0, lz - Y.z1));
}

// A few big blossom trees dotted around the meadow purely for beauty.
export const BLOSSOM_TREES = [
  { x: -8, z: 130, s: 1.15 }, { x: 62, z: 56, s: 0.9 }, { x: -134, z: 22, s: 1.0 },
  { x: 118, z: -18, s: 0.85 }, { x: -30, z: -40, s: 0.75 }, { x: 160, z: 70, s: 1.0 },
  { x: ISLE.x - 1.9, z: ISLE.z - 1.3, s: 0.62 },
];

// Paths as polylines; smoothed with Catmull-Rom when rasterised.
export const PATHS = [
  // treehouse -> meadow -> dock
  [[-46, 66], [-40, 40], [-22, 10], [-4, -24], [10, -60], [16, -92], [18, -100]],
  // main meadow lane east-west (like the lane in the picture)
  [[-240, 36], [-160, 30], [-110, 4], [-60, -20], [-4, -24], [50, -12], [100, -40], [160, -30], [250, -44]],
  // lane to cabins in the south east
  [[-22, 10], [20, 24], [42, 22]],
  [[50, -12], [70, 40], [76, 84]],
  // a lane out to the fruit grove
  [[70, 40], [86, 52], [100, 60], [124, 62]],
  // forest trail west, through the old cedar wood, then up the lighthouse mount (MOUNT_TRAIL)
  'MOUNT',
  // a gravel lane from the meadow lane to the lantern works' door
  [[152, -33], [150, -45], [147, -57.5]],
  // forest trail east along the lake
  [[160, -30], [200, -90], [215, -150]],
  // the ridge trail up the hill north of the lake (HIKE)
  'HIKE',
  // off the ridge trail down to grandma's house on the lake, round by the west side to the front ledge
  [[108, -251], [98, -243], [89, -233], [86, -222], [88.5, -213], [95.5, -209.4]],
  // south from the treehouse through the woods, slanting down the dune bank to the cove's beach
  [[-46, 66], [-36, 104], [-28, 150], [-19, 188], [-11, 224], [-6, 248], [-16, 262], [-4, 276], [2, 296]],
  // from the dock along the shore to the arched bridge
  [[16, -92], [1, -96.5], [-16, -100], [-34, -104.5], [-46, -109.5], [-52, -115.5]],
];

// The lighthouse path: from the end of the west forest trail it climbs the mount in two long legs, out along the
// north side toward the sea cliffs, back in a hairpin, and up to the terrace from the east (work/mount_trail.mjs,
// walked on the real ground). It is cut into the slope as a bench with an even grade (see benchAt).
const MOUNT_TRAIL = [[-262, 170], [-266, 176], [-270, 181], [-277, 184], [-281, 189], [-285, 194], [-291, 196], [-298, 199], [-303, 203], [-309, 206], [-312, 212], [-310, 218], [-312, 225], [-311, 230], [-306, 227], [-301, 222], [-296, 225], [-290, 228], [-283, 229], [-281, 235], [-278, 241], [-278, 247], [-283, 246.3]];
export const WEST_TRAIL = [[-160, 30], [-205, 70], [-240, 120], ...MOUNT_TRAIL];

// The ridge north of the lake, toward the big mountains: a forested hill you can hike up. The trail
// leaves the east lake trail, follows the north shore, then climbs the south face in switchbacks
// (made by walking the real ground: each 1 m step takes the heading closest to a 10% climb, legs
// turning at the edges of the south face; see work/hike_trail.mjs) to a lookout on top.
export const HILL = { x: 35, z: -318, h: 40, s: 48 };
const SWITCHBACKS = [[86, -252], [79, -249], [72, -245], [65, -241], [58, -238], [50, -238], [42, -237], [35, -240], [28, -243], [21, -247], [15, -251], [9, -256], [2, -260], [-3, -266], [-3, -274], [-7, -281], [-14, -285], [-16, -289], [-9, -286], [-2, -286], [2, -279], [7, -275], [14, -279], [21, -277], [26, -280], [29, -286], [36, -286], [44, -285], [50, -291], [52, -297], [52, -305], [53, -309], [48, -302], [41, -303], [35, -305], [28, -307], [21, -311], [26, -305], [32, -306], [39, -307], [45, -324]];
export const HIKE = {
  trail: [[215, -150], [208, -196], [182, -232], [134, -250], ...SWITCHBACKS.slice(0, -1), [45.1, -319.6]],
  trailhead: { x: 213, z: -160 },
  summit: { x: 45.1, z: -319.6 },                  // the foot of the lookout's steps, where the trail ends
  lookout: { x: 46, z: -324, pad: 41.6, r: 5 },    // the pavilion on the peak, on a terrace levelled into its top
};
export const PLAY_CENTER = { x: 0, z: -20 };
export const PLAY_RADIUS = 330;

// ---------------------------------------------------------------- the island
// The valley is the heart of a small island: the forest that wraps it runs down to the sea on every side. The
// coast (a radius from PLAY_CENTER that wanders with the bearing) is cliffs under the ridge and round the
// lighthouse headland in the south-west, a sandy cove to the south and a shingle beach on the east, rocky
// shore in between. Bearings: 0 north (-z), +pi/2 east (+x).
export const ISLAND = { r: 372, swim: 46 };            // mean coast radius; how far out you may swim
// The lighthouse stands on a small steep mountain at the end of the headland; the west forest trail climbs it.
export const MOUNT = { x: -290, z: 243, h: 30, s: 27 };
// Grandma's house (khata.js): on a point of the lake's north shore, its front and its boat shed to the water. x, z the
// middle of the house, y its floor. The ground about it is the diorama's own (KG), let into the hillside.
export const KHATA = { x: 98, z: -216, y: 3.2, yaw: 0.1153 };
const KC = Math.cos(KHATA.yaw), KS = Math.sin(KHATA.yaw);
export const khataLocal = (x, z) => { const dx = x - KHATA.x, dz = z - KHATA.z; return [dx * KC - dz * KS, dx * KS + dz * KC]; };
export const khataWorld = (lx, lz) => [KHATA.x + lx * KC + lz * KS, KHATA.z - lx * KS + lz * KC];
const boxD = (x, z, x0, x1, z0, z1) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
const CHANNEL = [[6.2, 10.5], [9.2, 12.4], [10, 15], [8, 20], [4, 27]];
export function khataChannelDist(lx, lz) {
  let best = 99;
  for (let i = 0; i < CHANNEL.length - 1; i++) {
    const [ax, az] = CHANNEL[i], [bx, bz] = CHANNEL[i + 1], vx = bx - ax, vz = bz - az, t = clamp(((lx - ax) * vx + (lz - az) * vz) / (vx * vx + vz * vz), 0, 1);
    best = Math.min(best, Math.hypot(lx - ax - vx * t, lz - az - vz * t) - 2.2 * smoothstep(12.2, 16, az + vz * t));      // it opens out beyond the shed
  }
  return Math.max(0, best);
}
function khataGround(x, z, h) {
  const [lx, lz] = khataLocal(x, z), d = boxD(lx, lz, -7.5, 11, -6, 12.5);
  if (d > 13) return h;
  const u = clamp(lx - KG.x0, 0, KG.n - 1.001), v = clamp(lz - KG.z0, 0, KG.n - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
  let g = ((KG.h[j][i] * (1 - a) + KG.h[j][i + 1] * a) * (1 - b) + (KG.h[j + 1][i] * (1 - a) + KG.h[j + 1][i + 1] * a) * b) / 100;
  g = Math.min(g, -0.12 - 0.35 * (1 - smoothstep(0, 1.6, boxD(lx, lz, -6.9, 8.2, -4, 5.2))));       // never up through the floors
  g = Math.max(g, -0.3 - 3 * smoothstep(1.4, 4.5, Math.hypot(lx + 2.2, lz - 6.2)));                  // an easy step up to the front ledge
  h = KHATA.y + g + (h - KHATA.y - g) * smoothstep(0, 13, d);
  // water enough to float the boat: under its shed and out to the open lake
  const c = khataChannelDist(lx, lz);
  return c < 4.6 ? Math.min(h, -0.62 + 3.4 * smoothstep(1.3, 4.6, c)) : h;
}
// metres from anything of the house that stands on the ground (nothing grows there)
export function khataBareDist(x, z) {
  const [lx, lz] = khataLocal(x, z);
  return Math.min(boxD(lx, lz, -7, 7.9, -4, 5.3), Math.max(0, Math.hypot(lx + 4.9, lz - 9.93) - 3.1), boxD(lx, lz, 6.3, 9.6, -4, 2.6));
}
// a table and a ring of fire stones on the bank by the dock, the grass trodden short round them
export const LAKE_TABLE = { x: DOCK.x + 14, z: DOCK.z + 11 };
export const LIGHTHOUSE = { x: -291, z: 245, pad: 44.5, r: 9 };  // pad: the levelled summit terrace
export const COVE = { x: 2, z: 300 };                  // the top of the beach in the south cove
// the old cedar wood: giant mossy sugi along the west forest trail, on the way to the lighthouse
export const CEDAR_WOOD = { x: -222, z: 118, r: 78 };
const TH_LIGHT = Math.atan2(MOUNT.x - PLAY_CENTER.x, -(MOUNT.z - PLAY_CENTER.z));
const angD = (a, b) => { const d = a - b; return Math.atan2(Math.sin(d), Math.cos(d)); };
const bump = (th, c, w) => { const d = angD(th, c) / w; return Math.exp(-d * d); };
// the coast's broad shape (also what the sea floor shelves away from, so the shelf has no streaks)
function coastBaseAt(th) {
  const c = Math.cos(th), s = Math.sin(th);
  return ISLAND.r + 26 * noise2(c * 1.5 + 7.3, s * 1.5 - 3.1) + 20 * Math.cos(2 * (th - 0.6));
}
function coastRAt(th) {
  const c = Math.cos(th), s = Math.sin(th);
  let r = coastBaseAt(th) + 9 * noise2(c * 4.6 + 2.2, s * 4.6 + 9.4) + 3 * noise2(c * 13 - 4, s * 13 + 1);
  r += 58 * bump(th, TH_LIGHT, 0.17);          // the lighthouse headland
  r += 16 * bump(th, 0.15, 0.35);              // room for the ridge's north flank
  r -= 30 * bump(th, Math.PI, 0.2);            // the south cove
  r -= 12 * bump(th, 1.95, 0.14);              // a small bay with a shingle beach on the east
  return r;
}
// 0 = beach, 1 = cliff
function cliffAtAt(th) {
  const c = Math.cos(th), s = Math.sin(th);
  let k = smoothstep(-0.25, 0.3, noise2(c * 2.2 + 4.1, s * 2.2 - 1.7));
  k = Math.max(k, bump(th, TH_LIGHT, 0.26), bump(th, 0.15, 0.32));
  k *= (1 - bump(th, Math.PI, 0.3)) * (1 - 0.92 * bump(th, 1.95, 0.2));
  return k;
}
// Everything above depends on the bearing alone, and the ground, the grass mask and the forest ask it millions of
// times while the island is built: so it is worked out once, round the whole coast every 0.04° (about 0.3 m of
// shoreline), and read back by interpolation. Also the cliff's height and lean noise, which coastShape needs.
const COAST_N = 8192;
let coastTab = null;
function coastTables() {
  coastTab = { base: new Float64Array(COAST_N + 1), r: new Float64Array(COAST_N + 1), k: new Float64Array(COAST_N + 1), tall: new Float64Array(COAST_N + 1), wide: new Float64Array(COAST_N + 1) };
  for (let i = 0; i <= COAST_N; i++) {
    const th = -Math.PI + (i / COAST_N) * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th);
    coastTab.base[i] = coastBaseAt(th); coastTab.r[i] = coastRAt(th); coastTab.k[i] = cliffAtAt(th);
    coastTab.tall[i] = 0.5 + 0.5 * noise2(c * 3.1 + 11, sn * 3.1 - 5);
    coastTab.wide[i] = 3 + 12 * (0.5 + 0.5 * noise2(c * 5.3 - 2, sn * 5.3 + 7));
  }
}
function coastLook(tab, th) {
  let u = (th + Math.PI) / (Math.PI * 2); u -= Math.floor(u);
  const f = u * COAST_N, i = Math.min(COAST_N - 1, Math.floor(f)), t = f - i;
  return tab[i] + (tab[i + 1] - tab[i]) * t;
}
const coastBase = (th) => { if (!coastTab) coastTables(); return coastLook(coastTab.base, th); };
export function coastR(th) { if (!coastTab) coastTables(); return coastLook(coastTab.r, th); }
export function cliffAt(th) { if (!coastTab) coastTables(); return coastLook(coastTab.k, th); }
export const bearingOf = (x, z) => Math.atan2(x - PLAY_CENTER.x, -(z - PLAY_CENTER.z));
// metres inland from the waterline (negative out at sea)
export function coastDist(x, z) {
  return coastR(bearingOf(x, z)) - Math.hypot(x - PLAY_CENTER.x, z - PLAY_CENTER.z);
}
// keep a swimmer within reach of the shore: returns the point pulled back inside the limit
export function playLimit(x, z) {
  const dx = x - PLAY_CENTER.x, dz = z - PLAY_CENTER.z, r = Math.hypot(dx, dz);
  const R = coastR(bearingOf(x, z)) + ISLAND.swim;
  return r > R ? [PLAY_CENTER.x + (dx / r) * R, PLAY_CENTER.z + (dz / r) * R] : null;
}
const smin = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h); };
// the island's edge: land is brought down to a beach or held up to a cliff, and beyond the waterline the sea
// floor shelves away (gently off beaches, steeply under cliffs) to about 28 m
function coastShape(x, z, h) {
  const th = bearingOf(x, z), r = Math.hypot(x - PLAY_CENTER.x, z - PLAY_CENTER.z);
  const d = coastR(th) - r;
  if (d > 110) return h;
  const k = cliffAt(th);
  const n = noise2(x * 0.06, z * 0.06), n2 = noise2(x * 0.17 + 3, z * 0.17 - 8);
  // far out: the sea floor, with sand ripples of shoals and a few reefs
  const out = Math.min(Math.max(0, -d), 45), outS = Math.max(0, r - coastBase(th));
  const floor = -2.2 - 25 * smoothstep(10, 240, outS) + 1.6 * n + 1.8 * smoothstep(0.55, 0.8, n2) * (1 - smoothstep(60, 110, outS));
  // beach: 6 % sand down to the water, the dune bank behind, the shelf out to sea
  const ramp = d * 0.06 + Math.max(0, d - 28) * 0.22;
  let beach = d >= 0 ? smin(h, ramp, 2.5) : Math.max(ramp - out * 0.05, floor);
  if (d < 0) beach = smin(beach, -0.1, 0.3) ;
  // cliff: the land holds up near the edge (anything from a 3 m bank to a 20 m crag, changing along the coast),
  // then falls to deep water: sheer in places, a steep broken slope in others, with rocks at the foot
  const tall = coastLook(coastTab.tall, th);
  const top = 3 + 17 * tall * tall + 2.5 * n + 1.2 * n2;
  const held = Math.max(h, top * (1 - smoothstep(4, 40, d)));
  const wide = coastLook(coastTab.wide, th);   // how far the face leans back
  const edge = d + 2.2 * n2 + 1.2 * noise2(x * 0.3, z * 0.3);
  const foot = Math.min(-3.5 - 0.22 * out + 1.2 * n2, floor);
  const cliff = foot + (held - foot) * smoothstep(-3, wide, edge);
  return beach + (cliff - beach) * k;
}

export function lakeDist(x, z) {
  const dx = (x - LAKE.x) / LAKE.rx, dz = (z - LAKE.z) / LAKE.rz;
  // wobbly shoreline
  const wob = 0.075 * noise2(x * 0.012, z * 0.012) + 0.035 * noise2(x * 0.04, z * 0.04);
  return Math.sqrt(dx * dx + dz * dz) + wob;
}

// ---------------------------------------------------------------- paths
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}
PATHS[PATHS.indexOf('HIKE')] = HIKE.trail;
PATHS[PATHS.indexOf('MOUNT')] = WEST_TRAIL;
export const PATH_SAMPLES = PATHS.map((pts) => {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const seg = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const n = Math.max(2, Math.ceil(seg / 1.5));
    for (let k = 0; k < n; k++) out.push(catmull(p0, p1, p2, p3, k / n));
  }
  out.push(pts[pts.length - 1]);
  return out;
});

// distance to nearest path (slow-ish, used for baking only)
export function pathDist(x, z) {
  let best = 1e9;
  for (const s of PATH_SAMPLES) {
    for (let i = 0; i < s.length - 1; i++) {
      const ax = s[i][0], az = s[i][1], bx = s[i + 1][0], bz = s[i + 1][1];
      const vx = bx - ax, vz = bz - az; const wx = x - ax, wz = z - az;
      const t = clamp((wx * vx + wz * vz) / (vx * vx + vz * vz + 1e-6), 0, 1);
      const dx = wx - vx * t, dz = wz - vz * t; const d = dx * dx + dz * dz;
      if (d < best) best = d;
    }
  }
  return Math.sqrt(best);
}

// ---------------------------------------------------------------- terrain height
export function rawHeight(x, z) {
  const cx = x - PLAY_CENTER.x, cz = z - PLAY_CENTER.z;
  const r = Math.hypot(cx, cz);
  // gentle meadow swells
  let h = 1.4 + 3.2 * fbm(x * 0.0065 + 11, z * 0.0065 - 3, 4) + 0.9 * fbm(x * 0.022, z * 0.022, 3);
  // whole valley tilts down toward the lake
  h += clamp((z + 110) * 0.045, -2, 9);
  // knoll for the treehouse
  const tdx = x - TREEHOUSE.x, tdz = z - TREEHOUSE.z;
  h += 2.2 * Math.exp(-(tdx * tdx + tdz * tdz) / (2 * 26 * 26));
  // wooded hills round the valley, falling to the coast
  const rim = smoothstep(215, 330, r);
  h += rim * (7 + 9 * fbm(x * 0.006, z * 0.006, 4));
  // the lighthouse mount on the south-west headland: steep, a little craggy
  const mx = (x - MOUNT.x) / MOUNT.s, mz = (z - MOUNT.z) / MOUNT.s;
  h += MOUNT.h * Math.exp(-0.5 * Math.pow(mx * mx + mz * mz, 0.85)) * (0.9 + 0.2 * fbm(x * 0.05 - 3, z * 0.05 + 6, 2));
  // across the lake the forest climbs gently
  h += smoothstep(-230, -480, z) * 12 * (0.6 + 0.4 * fbm(x * 0.01, z * 0.01, 3));
  // the ridge you can hike up (a little lumpy so it reads as a real hill)
  const hx = (x - HILL.x) / HILL.s, hz = (z - HILL.z) / HILL.s;
  h += HILL.h * Math.exp(-0.5 * (hx * hx + hz * hz)) * (0.92 + 0.16 * fbm(x * 0.03 + 5, z * 0.03 - 2, 2));
  return h;
}

function heightBase(x, z) {
  let h = rawHeight(x, z);
  // lake basin
  const e = lakeDist(x, z);
  const land = smoothstep(0.86, 1.1, e);
  const bed = -0.9 - 5.5 * clamp(1 - e * e, 0, 1);
  h = bed + (h - bed) * land;
  // keep all land outside the lake above the water (no stray flooded hollows),
  // with a soft floor so low ground still rolls instead of going flat
  if (e > 1.0) {
    const floor = 0.35 + Math.min(e - 1.0, 0.25) * 4, k = 1.4;
    h = floor + Math.log1p(Math.exp((h - floor) * k)) / k;
  }
  // the island's edge and the sea floor
  const id = Math.hypot(x - ISLE.x, z - ISLE.z); if (id < 11) h = Math.max(h, h + (ISLE.top - h) * smoothstep(8.6, 2.7, id + 0.7 * Math.sin(Math.atan2(z - ISLE.z, x - ISLE.x) * 3 + 1)));
  h = coastShape(x, z, h);
  h = khataGround(x, z, h);
  // the lantern works' yard: level, blended back into the slope over 9 m
  const fy = factoryYardDist(x, z);
  if (fy < 9) h = FACTORY.pad + (h - FACTORY.pad) * smoothstep(0, 9, fy);
  // the summit terrace the lookout stands on
  const L = HIKE.lookout, ld = Math.hypot(x - L.x, z - L.z) - L.r;
  if (ld < 6) h = L.pad + (h - L.pad) * smoothstep(0, 6, ld);
  // the lighthouse terrace on the mount's top
  const LH = LIGHTHOUSE, lhd = Math.hypot(x - LH.x, z - LH.z) - LH.r;
  if (lhd < 9) h = LH.pad + (h - LH.pad) * smoothstep(0, 9, lhd);
  return h;
}

// The lighthouse path's bench: the ground along it follows a smoothed profile of the hillside, its grade held under
// 20 %, blended back into the slope 1.6–4.5 m either side (a cut on the uphill side, a little fill on the other).
let BENCH = null;
function bench() {
  if (BENCH) return BENCH;
  const pts = MOUNT_TRAIL, s = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1])));
    for (let k = 0; k < n; k++) s.push(catmull(p0, p1, p2, p3, k / n));
  }
  s.push(pts[pts.length - 1]);
  const raw = s.map(([x, z]) => heightBase(x, z)), N = s.length;
  let h = raw.map((_, i) => { let a = 0, w = 0; for (let j = Math.max(0, i - 5); j <= Math.min(N - 1, i + 5); j++) { a += raw[j]; w++; } return a / w; });
  const ds = s.map((p, i) => (i ? Math.hypot(p[0] - s[i - 1][0], p[1] - s[i - 1][1]) : 0));
  // the last stretch below the terrace is a flight of stone steps: steeper allowed there, and it ends level with the terrace
  const along = []; let acc = 0; for (let i = 0; i < N; i++) { acc += ds[i]; along.push(acc); }
  const stairFrom = acc - 22;
  const cap = (i) => (along[i] > stairFrom ? 0.4 : 0.2);
  h[N - 1] = LIGHTHOUSE.pad; h[N - 2] = LIGHTHOUSE.pad;
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 1; i < N - 2; i++) h[i] = clamp(h[i], h[i - 1] - cap(i) * ds[i], h[i - 1] + cap(i) * ds[i]);
    for (let i = N - 3; i >= 0; i--) h[i] = clamp(h[i], h[i + 1] - cap(i + 1) * ds[i + 1], h[i + 1] + cap(i + 1) * ds[i + 1]);
  }
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const [x, z] of s) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  BENCH = { s, h, along, stairFrom, box: [x0 - 5, x1 + 5, z0 - 5, z1 + 5] };
  return BENCH;
}
export const lighthousePath = () => bench();
// the lighthouse model turns on its terrace so the gate in its wall (at 15.3° in models/lighthouse.glb, measured) meets the
// top of the stone stair; lighthouseLocal gives a world point in the model's frame (x across the house, z seaward)
export const LH_GATE = (15.3 * Math.PI) / 180;
let LH_YAW = null;
export function lighthouseYaw() {
  if (LH_YAW === null) {
    const B = bench(), e = B.s[B.s.length - 1];
    LH_YAW = Math.atan2(e[0] - LIGHTHOUSE.x, e[1] - LIGHTHOUSE.z) - Math.atan2(Math.cos(LH_GATE), -Math.sin(LH_GATE));
  }
  return LH_YAW;
}
export function lighthouseLocal(x, z) {
  const a = lighthouseYaw(), c = Math.cos(a), s = Math.sin(a), dx = x - LIGHTHOUSE.x, dz = z - LIGHTHOUSE.z;
  return [dx * c - dz * s, dx * s + dz * c];
}
// how far a point is from bare ground on the terrace: the house, the passage, the tower's gravel apron, the oil
// store, the flags to the door (0 inside them)
export function lighthouseBareDist(x, z) {
  const [lx, lz] = lighthouseLocal(x, z);
  const rect = (cx, cz, hx, hz) => Math.hypot(Math.max(0, Math.abs(lx - cx) - hx), Math.max(0, Math.abs(lz - cz) - hz));
  return Math.min(rect(0, -3.7, 4.75, 3.25), rect(0, -0.3, 1.0, 1.0), Math.max(0, Math.hypot(lx, lz - 3.2) - 3.35),
    rect(5.1, 4.3, 1.3, 1.15), rect(5.9, -4.6, 1.0, 1.1));
}
export function benchAt(x, z) {
  const B = bench();
  if (x < B.box[0] || x > B.box[1] || z < B.box[2] || z > B.box[3]) return null;
  let best = 25, bh = 0;
  for (let i = 0; i < B.s.length - 1; i++) {
    const [ax, az] = B.s[i], [bx, bz] = B.s[i + 1];
    const vx = bx - ax, vz = bz - az, t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz + 1e-9), 0, 1);
    const d = (x - ax - vx * t) ** 2 + (z - az - vz * t) ** 2;
    if (d < best) { best = d; bh = B.h[i] + (B.h[i + 1] - B.h[i]) * t; }
  }
  return best < 25 ? { d: Math.sqrt(best), h: bh } : null;
}

export function heightAt(x, z) {
  let h = heightBase(x, z);
  const b = benchAt(x, z);
  if (b) h = b.h + (h - b.h) * smoothstep(1.6, 4.5, b.d);
  // every house stands on a yard dug and filled level
  for (const c of YARDS) {
    if (Math.abs(x - c.x) > 14 || Math.abs(z - c.z) > 14) continue; const d = houseGap(c, x, z, 1); if (d >= 6) continue;
    if (c.y === undefined) { let t = 0, n = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const [px, pz] = houseAt(c, i * 3, j * 2.6 + 0.8); t += heightBase(px, pz); n++; } c.y = t / n; }
    h = c.y + (h - c.y) * smoothstep(0.5, 6, d);
  }
  return h;
}

export function slopeAt(x, z) {
  const e = 0.8;
  const hx = heightAt(x + e, z) - heightAt(x - e, z);
  const hz = heightAt(x, z + e) - heightAt(x, z - e);
  return Math.hypot(hx, hz) / (2 * e);
}

// Where forest grows (0..1 density)
export function forestDensity(x, z) {
  const cx = x - PLAY_CENTER.x, cz = z - PLAY_CENTER.z;
  const r = Math.hypot(cx, cz);
  let d = smoothstep(175, 235, r + 40 * fbm(x * 0.008, z * 0.008, 3));
  // dense band across the lake
  d = Math.max(d, smoothstep(-230, -260, z + 20 * noise2(x * 0.01, 0)) * 1.0);
  // scattered copses in the meadow
  const copse = smoothstep(0.5, 0.68, fbm(x * 0.011 + 40, z * 0.011 - 7, 3));
  d = Math.max(d, copse * 0.75 * smoothstep(90, 150, Math.hypot(x - TREEHOUSE.x, z - TREEHOUSE.z)) * smoothstep(120, 170, r));
  // keep clear: lake, paths handled at placement, treehouse surroundings
  if (lakeDist(x, z) < 1.12) d = 0;
  // the coast: trees stand back from the beaches but cling to the cliff tops; none on the lighthouse's crown
  if (r > 240) {
    const cd = coastDist(x, z), k = cliffAt(bearingOf(x, z));
    const minD = 4 + 30 * (1 - k);
    d *= smoothstep(minD, minD + 14, cd);
    d *= smoothstep(20, 34, Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z));
  }
  d *= smoothstep(19, 32, Math.hypot(x - KHATA.x - 2, z - KHATA.z - 3));
  return clamp(d, 0, 1);
}
