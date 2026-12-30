// Ships in the open sea south of the island, seen from the lighthouse gallery and through its telescope: a coastal
// steamer trailing smoke, two topsail schooners and a fishing lugger working the grounds off the headland. Modelled
// in Unreal (work/unreal/ships.py: SM_YS_*, origin on the waterline amidships, bow +x). The big ships sail long
// arcs bowed toward the island, from over the southern horizon (beyond the haze, where nothing pops) past the
// headland and away again; the south is open sea all the way (mountains.js: no land where |bearing| > 2.3), so no
// arc runs into an island. They ride the swell the sea is drawn with (water.js swellJS), heel to the breeze under
// sail, and carry their lights after dark: white masthead and stern, red to port, green to starboard, each seen
// only from the side it shines on.
import * as THREE from 'three';
import { LIGHTHOUSE, PLAY_CENTER } from './layout.js';
import { damp } from '../core/noise.js';

const D2R = Math.PI / 180;
// arcs: centre far to the south, radius; the near point is radius north of the centre. period: every ship goes
// round in the same time, a third of it apart, so there is usually one passing near (the lugger never leaves)
const PERIOD = 1500;
const L = LIGHTHOUSE;
const ROUTES = [
  { kind: 'Steamer', name: 'the coastal steamer', cx: L.x - 10, cz: L.z + 5000, R: 4000, dir: -1, phase: 0.42, heel: 0 },
  { kind: 'Schooner', name: 'a topsail schooner', cx: L.x - 130, cz: L.z + 4700, R: 4050, dir: 1, phase: 0.36, heel: 6 },
  { kind: 'Schooner', name: 'a second schooner, hull down', cx: L.x + 90, cz: L.z + 6000, R: 4400, dir: -1, phase: 0.78, heel: 5, scale: 0.9 },
];
const VOC = { kind: 'Voc', name: 'an old East Indiaman, a long way from her century', cx: L.x + 60, cz: L.z + 4800, R: 3900, dir: 1, phase: 0.485, heel: 4, scale: 1.55 };
ROUTES.push(VOC);
const SPAN = 75 * D2R;                      // the arc runs ±75° from its near point
// the lugger's grounds: an ellipse half a kilometre off the headland
const GROUND = { x: L.x - 190, z: L.z + 520, a: 230, b: 120, turn: -0.35, speed: 1.6 };
// lights in each hull's frame (metres): masthead, port, starboard, stern; all-round for the lugger
const LIGHTS = {
  Steamer: [['mast', 12.0, 18.0, 0], ['port', 4.3, 7.7, -3.8], ['stbd', 4.3, 7.7, 3.8], ['stern', -18.6, 4.2, 0]],
  Schooner: [['port', 4.2, 2.9, -3.15], ['stbd', 4.2, 2.9, 3.15], ['stern', -13.0, 2.8, 0]],
  Voc: [['stern', -11.0, 6.2, 0], ['port', 4.0, 3.0, -2.8], ['stbd', 4.0, 3.0, 2.8]],
  Lugger: [['round', 3.9, 7.0, 0]],
};
const COL = { mast: '#fff4dc', stern: '#fff4dc', round: '#fff1d0', port: '#ff4a3a', stbd: '#5dff8a' };

function glowTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,0.85)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}

export class Ships {
  constructor(scene, lake) {
    this.scene = scene; this.lake = lake;
    this.group = new THREE.Group(); this.group.name = 'ships';
    scene.add(this.group);
    this.t = 0;
    this.list = [];
    // the steamer's smoke (particles.js Smoke reads pos every frame; scale makes the puffs ship-sized)
    this.smoke = { pos: new THREE.Vector3(0, -500, 0), smoking: true, dynamic: true, scale: 3.2 };
    this.tex = glowTex();
  }

  async load(loader) {
    const [gltf, voc] = await Promise.all([loader.loadAsync(import.meta.env.BASE_URL + 'models/ships.glb'), loader.loadAsync(import.meta.env.BASE_URL + 'models/voc.glb').catch(() => null)]);
    const src = {}, mats = new Map();
    if (voc) { src.Voc = voc.scene; voc.scene.traverse((o) => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = false; for (const m of [].concat(o.material)) { m.metalness = Math.min(m.metalness, 0.2); m.roughness = Math.max(m.roughness, 0.6); m.side = THREE.DoubleSide; } }); }
    gltf.scene.traverse((o) => {
      if (/^YS_/.test(o.name || '') && !src[o.name.slice(3)]) src[o.name.slice(3)] = o;
      if (!o.isMesh) return;
      const key = (o.material.name || '').replace(/^MI_YG_/, '');
      let m = mats.get(key);
      if (!m) {
        m = o.material.clone();
        // no environment to reflect: keep metals half-dielectric so they don't go black; sails are thin, lit both sides
        m.metalness = Math.min(m.metalness, 0.3); m.roughness = Math.max(m.roughness, 0.45);
        if (key === 'Sail' || key === 'Tan') { m.side = THREE.DoubleSide; m.roughness = 0.95; }
        mats.set(key, m);
      }
      o.material = m;
      o.castShadow = false; o.receiveShadow = false;
      if (o.geometry.attributes.tangent) o.geometry.deleteAttribute('tangent');
    });
    const make = (kind, scale = 1) => {
      const s = src[kind]; if (!s) return null;
      // the copy keeps its own transform: the compressed mesh's scale and offset live on the node (meshopt quantization)
      const root = new THREE.Group(), sized = new THREE.Group(), hull = s.clone(true);
      sized.scale.setScalar(scale); sized.add(hull); root.add(sized); root.rotation.order = 'YZX';
      this.group.add(root);
      const lights = (LIGHTS[kind] || []).map(([k, x, y, z]) => {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, color: COL[k], blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, sizeAttenuation: false, fog: true }));
        sp.position.set(x * scale, y * scale, z * scale); sp.userData.kind = k; sp.visible = false; sp.renderOrder = 7;
        root.add(sp); return sp;
      });
      return { root, lights, scale };
    };
    for (const r of ROUTES) {
      const m = make(r.kind, r.scale); if (!m) continue;
      this.list.push({ ...m, ...r, len: r.R * 2 * SPAN, pitch: 0, roll: 0, heave: 0, pos: new THREE.Vector3(), head: 0, lenM: r.kind === 'Steamer' ? 38 : r.kind === 'Voc' ? 37 : 24 });
    }
    const lug = make('Lugger');
    if (lug) this.list.push({ ...lug, kind: 'Lugger', name: 'a fishing lugger', ground: true, heel: 4, pitch: 0, roll: 0, heave: 0, pos: new THREE.Vector3(), head: 0, lenM: 12, phase: 0.2 });
    this.ready = true;
    this.update(0, null, null);
  }

  // where a ship is at time t: position (x, z) and heading (radians, the bow's world direction atan2(dx, dz))
  place(s, t) {
    if (s.ground) {
      const g = GROUND, w = (g.speed / ((g.a + g.b) / 2)), ph = s.phase * Math.PI * 2 + t * w;
      const ex = Math.cos(ph) * g.a, ez = Math.sin(ph) * g.b, c = Math.cos(g.turn), sn = Math.sin(g.turn);
      const vx = -Math.sin(ph) * g.a, vz = Math.cos(ph) * g.b;
      return [g.x + ex * c - ez * sn, g.z + ex * sn + ez * c, Math.atan2(vx * c - vz * sn, vx * sn + vz * c)];
    }
    const u = ((t / PERIOD + s.phase) % 1 + 1) % 1;              // 0 → 1 along the arc
    const phi = s.dir * (-SPAN + 2 * SPAN * u);                  // angle from the near point (north of the centre)
    const x = s.cx + s.R * Math.sin(phi), z = s.cz - s.R * Math.cos(phi);
    const dx = Math.cos(phi) * s.dir, dz = Math.sin(phi) * s.dir;   // d/dphi of the point, signed by direction of travel
    return [x, z, Math.atan2(dx, dz)];
  }

  update(dt, env, camera) {
    if (!this.ready) return;
    this.t += dt;
    const lake = this.lake, lampF = env ? env.lampFactor : 0, wind = env ? env.wind : 0.5;
    const cam = camera?.position;
    // the lights hold a size on screen whatever the distance: a glow ~12 px tall (at 720 px) by eye, ~26 px through
    // the telescope (it narrows the view to a few degrees); a sprite of scale k is k / tan(fov/2) of the half-height
    const zoom = camera ? Math.min(1, Math.max(0, (50 - camera.fov) / 44.5)) : 0;
    const k = camera ? ((12 + 14 * zoom) / 360) * Math.tan(camera.fov * D2R / 2) : 0.0042;
    for (const s of this.list) {
      const [x, z, head] = this.place(s, this.t);
      s.pos.set(x, 0, z); s.head = head;
      const fx = Math.sin(head), fz = Math.cos(head);             // bow
      const half = s.lenM * 0.33, beam = s.kind === 'Steamer' ? 3.6 : 2.8;
      const sy = (px, pz) => (lake?.surfaceY ? lake.surfaceY(px, pz) : 0);
      const yc = sy(x, z), yb = sy(x + fx * half, z + fz * half), ys = sy(x - fx * half, z - fz * half);
      // starboard is the hull's +z: world (-fz, fx) once turned; port the other way
      const yp = sy(x + fz * beam, z - fx * beam), yst = sy(x - fz * beam, z + fx * beam);
      const kk = dt > 0 ? Math.min(1, dt * 1.6) : 1;              // a hull this big lags the waves a little
      s.heave += (yc * 0.8 - s.heave) * kk;
      s.pitch += (Math.atan2(yb - ys, 2 * half) * 0.8 - s.pitch) * kk;
      s.roll += (Math.atan2(yp - yst, 2 * beam) * 0.9 - s.roll) * kk;
      const heel = (s.heel || 0) * D2R * (0.6 + 0.6 * wind);
      s.root.position.set(x, s.heave - (s.kind === 'Steamer' ? 0.15 : s.kind === 'Voc' ? 2.7 : 0.08), z);      // the Indiaman is laden, and her hull was drawn from the keel up
      // model bow +x → world heading: yaw so that +x points along (fx, fz)
      s.root.rotation.set(s.roll + heel, Math.atan2(-fz, fx), s.pitch);
      // the steamer's funnel top (Unreal: 1.1 m aft of midships, 10.9 m up, raked)
      if (s.kind === 'Steamer') this.smoke.pos.set(x - fx * 1.2, s.heave + 10.9, z - fz * 1.2);
      // lights after dark, each over its arc
      const on = lampF > 0.05;
      for (const sp of s.lights) {
        sp.visible = on;
        if (!on || !cam) continue;
        const dx = cam.x - x, dz = cam.z - z, d = Math.hypot(dx, dz) || 1;
        const ahead = (dx * fx + dz * fz) / d, side = (dx * fz - dz * fx) / d;     // side > 0: the camera is to port
        const ang = Math.acos(Math.max(-1, Math.min(1, ahead)));
        let vis = 1;
        if (sp.userData.kind === 'mast') vis = ang < 112.5 * D2R ? 1 : 0;
        else if (sp.userData.kind === 'stern') vis = ang > 112.5 * D2R ? 1 : 0;
        else if (sp.userData.kind === 'port') vis = side > 0 && ang < 112.5 * D2R ? 1 : 0;
        else if (sp.userData.kind === 'stbd') vis = side < 0 && ang < 112.5 * D2R ? 1 : 0;
        sp.material.opacity = Math.min(1, lampF * 1.3) * vis;
        sp.scale.setScalar(k * (sp.userData.kind === 'round' ? 0.9 : 1));
      }
    }
  }

  // the ships the lighthouse glass can find, nearest first (within the haze)
  inView(from, maxD = 4800) {
    return this.list.map((s) => ({ s, d: Math.hypot(s.pos.x - from.x, s.pos.z - from.z) })).filter((e) => e.d < maxD).sort((a, b) => a.d - b.d).map((e) => e.s);
  }
  // a point to aim the glass at: a little above the waterline amidships, a touch ahead (it moves)
  aim(s, out) {
    const up = s.kind === 'Steamer' ? 6 : s.kind === 'Lugger' ? 3.5 : 7;
    return out.set(s.pos.x + Math.sin(s.head) * 1.5, s.heave + up * (s.scale || 1), s.pos.z + Math.cos(s.head) * 1.5);
  }
  describe(s, from, night) {
    const d = Math.hypot(s.pos.x - from.x, s.pos.z - from.z);
    const dist = d < 950 ? `about ${Math.round(d / 50) * 50} m out` : `about ${(d / 1000).toFixed(1)} km out`;
    const b = ((Math.atan2(Math.sin(s.head), -Math.cos(s.head)) / D2R) + 360) % 360;
    const dir = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(b / 45) % 8];
    if (night) {
      // the lights that show from here (as in update(): the masthead and sidelights forward, the stern light aft)
      const fx = Math.sin(s.head), fz = Math.cos(s.head), dx = from.x - s.pos.x, dz = from.z - s.pos.z, l = Math.hypot(dx, dz) || 1;
      const ang = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / l))) / D2R, side = (dx * fz - dz * fx) / l;
      const fwd = ang < 112.5, ahead = ang < 12, sides = ahead ? 'a red and a green' : side > 0 ? 'a red' : 'a green';
      let what;
      if (s.kind === 'Lugger') what = 'one white light bobbing: a fishing boat at work';
      else if (s.kind === 'Steamer') what = fwd ? `a white masthead light over ${sides}: a steamer` : 'a single white stern light, a steamer going away';
      else what = fwd ? `${sides === 'a red' ? 'a red light' : sides === 'a green' ? 'a green light' : 'a red light and a green'}, close down on the water: a sailing ship` : 'a white stern light low on the water: a sailing ship going away';
      return `In the dark, ${what}, ${dist}, heading ${dir}.`;
    }
    if (s.kind === 'Steamer') return `The coastal steamer: black hull, white deckhouse, a buff funnel trailing smoke. Heading ${dir}, ${dist}.`;
    if (s.kind === 'Lugger') return `A fishing lugger under tan lug sails, working the grounds off the headland, ${dist}.`;
    return `${s.name[0].toUpperCase() + s.name.slice(1)} under full sail, heeling to the breeze, ${dist}, heading ${dir}.`;
  }
}
