// The hamlet by the lake: thatched farmhouses with paper screens and a veranda, smaller huts under boards weighted with stones, ricks
// of rice straw, lanterns along the road, a pole fence tied with rope, and the landing stage. Modelled in Blender the way a village
// carpenter would have built them (work/blender/hamlet.py; the .blend is beside it); here each stands on its level yard, dressed in
// worn wood, earth and thatch, with the light of a lamp behind its screens.
import * as THREE from 'three';
import { CABINS, DOCK, HOUSES, PATH_SAMPLES, WATER_LEVEL, houseAt } from './layout.js';
import { mulberry32 } from '../core/noise.js';
import { oneShadow } from '../render/still.js';
import { Kit, at, houseSurfaces } from './craft.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), I = new THREE.Matrix4(), UP = V(0, 1, 0);
const FENCE = [[-24, 92], [-6, 95], [12, 99], [30, 106], [44, 116]], DECK = WATER_LEVEL + 0.62;

export class Village {
  constructor(scene, terrain, colliders, lights) {
    this.windowMats = []; this.lanternMats = []; this.chimneys = []; this.lanterns = []; this.seats = [];
    this.terrain = terrain; const root = this.root = new THREE.Group(); root.name = 'village'; scene.add(root); const rnd = mulberry32(55), H = (x, z) => terrain.height(x, z);

    // ---------------- where the houses stand, and what of them is in the way
    this.houses = CABINS.map((c, i) => {
      const y = c.y, m = c.flip ? -1 : 1, P = (x, yy, z) => { const [wx, wz] = houseAt(c, x * m, z); return V(wx, y + yy, wz); }, farm = c.kind === 'farm';
      const box = (x, z, hx, hz, tag, top, from = -2) => { const p = P(x, 0, z); return colliders.addBox(p.x, p.z, hx, hz, c.yaw, tag, y + from, y + top); }, round = (x, z, r, tag, top) => { const p = P(x, 0, z); return colliders.addCircle(p.x, p.z, r, tag, y - 2, y + top); };
      if (farm) {
        box(0, 0, 3.08, 2.08, 'cabin', 4.9); box(1.05, 2.5, 1.98, 0.42, 'veranda', 0.47); box(-3.3, -1.0, 0.2, 0.9, 'woodpile', 1.12); round(3.34, 2.36, 0.29, 'barrel', 2); round(-1.22, 2.42, 0.23, 'bucket', 0.34); round(-2.9, 2.38, 0.24, 'bucket', 0.4); box(-3.68, 0.84, 0.3, 0.26, 'ladder', 2.9);
        this.seats.push({ seat: P(0.35, 0.47, 2.58), facing: c.yaw, approach: P(0.35, 0.1, 3.35), shot: { pos: P(-2.6, 1.75, 6.3), look: P(0.9, 1.0, 2.2), fov: 50 }, veranda: i });
      } else {
        box(0, 0, 2.43, 1.78, 'cabin', 3.6); box(0.95, 2.09, 0.92, 0.15, 'bench', 0.43); box(2.58, -0.2, 0.2, 1.4, 'woodpile', 0.95); round(3.35, 2.2, 0.2, 'stump', 0.42); box(-2.65, -1.05, 0.2, 0.55, 'sheaves', 1.1);
        this.seats.push({ seat: P(0.75, 0.43, 2.1), facing: c.yaw, approach: P(0.75, 0.05, 2.75), shot: { pos: P(-1.9, 1.7, 5.4), look: P(0.9, 1.0, 1.7), fov: 50 } });
      }
      // smoke finds its own way out: by the lattice in one gable, or under the little roof on the ridge
      this.chimneys.push({ pos: farm ? P(2.55, 4.75, 0) : P(0, 3.75, 0), smoking: rnd() < 0.8 }); const h = { c, y, m, P, farm, i };
      // rice straw for the winter, stacked beside most of them
      h.lit = i === 0 || rnd() < 0.8; if (h.lit) { const l = farm ? P(0.55, 1.25, 3.15) : P(0.85, 1.55, 2.35); l.noPerch = true; lights.push(l); }      // what comes through the paper
      if (farm || i === 1) { const p = P(farm ? 5.4 : 4.9, 0, -1.2), g = H(p.x, p.z); h.rick = V(p.x, g - 0.08, p.z); colliders.addCircle(p.x, p.z, 1.12, 'rick', g - 1, g + 2.4); }
      return h;
    });
    // a bench in the evening cool before the nearest farmhouse, the tea just poured
    { const h = this.houses[0], p = h.P(3.1, 0, 5.3), ry = h.c.yaw + 0.22, y = H(p.x, p.z) + 0.02; this.bench = { p: V(p.x, y, p.z), ry }; colliders.addBox(p.x, p.z, 0.9, 0.42, ry, 'bench', y - 1, y + 0.43);
      const B = (x, yy, z) => V(x, yy, z).applyAxisAngle(UP, ry).add(this.bench.p); this.seats.push({ seat: B(0.4, 0.43, 0.12), facing: ry, approach: B(0.4, 0, 0.85), shot: { pos: B(-2.5, 1.55, 3.0), look: B(0.2, 0.75, -0.3), fov: 48 }, tea: true }); }

    // ---------------- lanterns along the road from the treehouse to the lake, one side and then the other
    this.lampAt = []; const lamp = (x, z, ry = 0) => { const y = H(x, z); this.lampAt.push([x, y, z, ry]); colliders.addCircle(x, z, 0.24, 'lantern'); lights.push(V(x, y + 1.36, z)); };
    const p0 = PATH_SAMPLES[0]; let acc = 0, side = 1;
    for (let i = 1; i < p0.length; i++) {
      acc += Math.hypot(p0[i][0] - p0[i - 1][0], p0[i][1] - p0[i - 1][1]); if (acc <= 24) continue; acc = 0; side = -side;
      const dx = p0[i][0] - p0[i - 1][0], dz = p0[i][1] - p0[i - 1][1], l = Math.hypot(dx, dz) || 1; lamp(p0[i][0] - (dz / l) * 2.2 * side, p0[i][1] + (dx / l) * 2.2 * side, Math.atan2(dx, dz) + (rnd() - 0.5) * 0.12);
    }
    lamp(FENCE[0][0] - 1.2, FENCE[0][1] - 0.6, 0.15); lamp(DOCK.x + DOCK.width / 2 + 0.4, DOCK.z + 3.5, 0.06);

    // ---------------- the pole fence: a collider a bay, each with the ground's own height, so it can be jumped anywhere along a slope
    this.bays = [];
    for (let i = 0; i < FENCE.length - 1; i++) {
      const [ax, az] = FENCE[i], [bx, bz] = FENCE[i + 1], len = Math.hypot(bx - ax, bz - az), ang = Math.atan2(bx - ax, bz - az), n = Math.ceil(len / 2.6), p = (k) => { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n; return V(x, H(x, z), z); };
      for (let k = 0; k < n; k++) { const a = p(k), b = p(k + 1); this.bays.push([a, b, ang]); colliders.addBox((a.x + b.x) / 2, (a.z + b.z) / 2, 0.12, len / n / 2 + 0.04, ang, 'fence'); } if (i === FENCE.length - 2) this.bays.push([p(n), null, ang]);
    }

    // ---------------- the landing stage: down two steps from the bank, then out over the water
    const z0 = -1.05, z1 = -18.75, L = z0 - z1, mid = DOCK.z + (z0 + z1) / 2; this.dockEnd = V(DOCK.x, DECK, DOCK.z + z1 + 1.2);
    colliders.addSurface(DOCK.x, mid, DOCK.width / 2, L / 2, 0, (lx, lz) => { const z = (z0 + z1) / 2 + lz; return z > -1.55 ? 0.98 : z > -1.95 ? 0.8 : DECK; }, 'dock');
    for (const s of [-1, 1]) colliders.addBox(DOCK.x + s * (DOCK.width / 2 + 0.1), DOCK.z + (z1 - 1.9) / 2, 0.08, (-1.9 - z1) / 2, 0, 'dockedge', DECK - 0.3, DECK + 2);
    colliders.addBox(DOCK.x, DOCK.z + z1 - 0.06, DOCK.width / 2, 0.08, 0, 'dockedge', DECK - 0.3, DECK + 2);
  }

  async load(loader) {
    const src = (await loader.loadAsync(import.meta.env.BASE_URL + 'models/hamlet.glb')).scene, root = this.root, mats = this.mats = this.dress(), rnd = mulberry32(91), kit = new Kit(src, mats), join = (...a) => kit.join(...a);
    // ---- the houses: two kinds, each built once and stood wherever there is one
    const kinds = { farm: join([['HA_Roof', I], ['HA_Body', I], ['HA_Yard', I]], 'farm'), hut: join([['HB_Roof', I], ['HB_Body', I], ['HB_Yard', I]], 'hut') };
    const kaki = join([['HA_Kaki', I, 'small']], 'kaki'), daikon = join([['HA_Daikon', I, 'small']], 'daikon'); this.drying = { kaki: [], daikon: [] };
    for (const h of this.houses) {
      const g = new THREE.Group(); g.name = 'house-' + h.i; g.position.set(h.c.x, h.y, h.c.z); g.rotation.y = h.c.yaw; g.scale.x = h.m; root.add(g);
      const screens = mats.Paper.clone(); screens.userData = { ...mats.Paper.userData, phase: rnd() * 10, lit: h.lit }; this.windowMats.push(screens);
      for (const m of kinds[h.c.kind]) { const c = m.clone(); if (m.material === mats.Paper) c.material = screens; g.add(c); }
      if (h.farm) for (const [k, src] of [['kaki', kaki], ['daikon', daikon]]) for (const m of src) { const c = m.clone(); c.castShadow = false; c.visible = false; g.add(c); this.drying[k].push(c); }
      oneShadow(g);
    }
    // ---- everything smaller, each lot one mesh a surface
    const out = [];
    this.houses.forEach((h) => { if (h.rick) out.push(['HM_Rick', at(h.rick.x, h.rick.y, h.rick.z, h.i * 2.1)]); }); join(out, 'rick', root, true);
    join(this.lampAt.map(([x, y, z, ry]) => ['HM_Lamp', at(x, y, z, ry)]), 'lamp', root, true);
    const rails = []; this.bays.forEach(([a, b, ang], k) => {
      rails.push([`HM_Post${k % 3}`, at(a.x, a.y, a.z, ang + (rnd() - 0.5) * 0.14).multiply(new THREE.Matrix4().makeRotationZ((rnd() - 0.5) * 0.07))]);
      if (b) { const d = b.clone().sub(a), l = d.length(); rails.push([`HM_Rail${(k * 2 + 1) % 3}`, new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.asin(d.y / l), ang, 0, 'YXZ')), V(1, 1, l))]); }
    }); join(rails, 'fence', root, true); join([['HM_Dock', at(DOCK.x, WATER_LEVEL, DOCK.z)]], 'dock', root, true);
    { const M = at(this.bench.p.x, this.bench.p.y, this.bench.p.z, this.bench.ry); this.tea = join([['HM_Endai', M], ['HM_Tea', M, 'small']], 'endai', root, true).find((m) => /small/.test(m.name)); }
    this.ready = true;
  }

  dress() {
    // paper screens: the lamp stands low in the room, and the fibres show against it
    const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d'), r = mulberry32(12), g = x.createLinearGradient(0, 256, 0, 0); g.addColorStop(0, '#c08a4c'); g.addColorStop(0.36, '#ffe3b4'); g.addColorStop(0.6, '#d9a765'); g.addColorStop(0.85, '#8d5f36'); g.addColorStop(1, '#5c3d24'); x.fillStyle = g; x.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 420; i++) { const a = r() * 6.3, l = 3 + r() * 9, u = r() * 128, v = r() * 256; x.strokeStyle = r() < 0.5 ? 'rgba(90,50,20,0.10)' : 'rgba(255,240,205,0.13)'; x.beginPath(); x.moveTo(u, v); x.lineTo(u + Math.cos(a) * l, v + Math.sin(a) * l); x.stroke(); }
    const glow = new THREE.CanvasTexture(c); glow.colorSpace = THREE.SRGBColorSpace; glow.wrapS = glow.wrapT = THREE.RepeatWrapping; glow.repeat.set(0.8, -1 / 2.56); glow.offset.set(0, 1 / 2.56);      // (its corners carry metres along and above the floor)
    const Paper = new THREE.MeshStandardMaterial({ vertexColors: true, color: '#f1e2c2', roughness: 0.92, emissive: '#ffc48c', emissiveMap: glow, emissiveIntensity: 0 }), LampPaper = this.sharedLantern = Paper.clone(); LampPaper.color.set('#d6c8a6'); LampPaper.userData.phase = 0; Paper.userData.noAge = LampPaper.userData.noAge = true; this.lanternMats.push(LampPaper);
    return { ...houseSurfaces(), Paper, LampPaper };
  }
  update(env, dt) {
    const lamp = env.lampFactor, t = env.elapsed;
    for (const m of this.windowMats) m.emissiveIntensity = m.userData.lit ? (0.03 + lamp * 1.15) * (0.93 + 0.07 * Math.sin(t * 7 + m.userData.phase) * Math.sin(t * 3.1 + m.userData.phase * 2)) : 0.02;
    for (const m of this.lanternMats) m.emissiveIntensity = lamp * 2.6 * (0.92 + 0.08 * Math.sin(t * 9 + m.userData.phase) * Math.sin(t * 4.3 + m.userData.phase));
    // what hangs under the eaves: persimmons in autumn, radishes from the first snow
    if (this.drying) { const k = (env.autumnW ?? 0) > 0.5, d = (env.snowCover ?? 0) > 0.3 && !k; for (const m of this.drying.kaki) m.visible = k; for (const m of this.drying.daikon) m.visible = d; }
  }
}
