// The giant blossom tree with a little house in its trunk, a deck, twin staircases,
// a porch bench and a thick limb to sit on.
import * as THREE from 'three';
import { TREEHOUSE, LAKE } from './layout.js';
import { makeBlossomTree } from './trees.js';
import { woodBox, planksTexture, shinglesTexture, paperTexture, quiltTexture } from './materials.js';
import { batchStatic } from '../core/batch.js';

export const DECK_H = 4.4;

// The room inside the little house, in treehouse-local metres (x right, z toward the front wall, from the
// trunk). These match work/unreal/04_place.py, where the furniture was laid out and exported from Unreal.
// c = collider half sizes, ry = the piece's turn.
const ARM_RY = Math.atan2(-0.55, 1);
const INTERIOR = [
  { name: 'bed', x: -1.86, z: 1.56, c: [0.52, 1.04] },
  { name: 'nightstand', x: -1.08, z: 0.75, c: [0.21, 0.19] },
  { name: 'chest', x: -1.86, z: 2.95, c: [0.44, 0.24] },
  { name: 'guitar', x: -1.95, z: 3.62, c: [0.2, 0.12] },
  { name: 'table', x: 1.2, z: 3.3, c: [0.33, 0.33], ry: Math.PI / 4 },
  { name: 'chair', x: 1.2, z: 2.52, c: [0.21, 0.21] },
  { name: 'bookshelf', x: 2.27, z: 2.3, c: [0.15, 0.46] },
  { name: 'plant', x: 2.08, z: 3.5, c: [0.2, 0.2] },
  { name: 'armchair', x: 1.65, z: 1.08, c: [0.43, 0.41], ry: ARM_RY },
  { name: 'books', x: 2.2, z: 0.66, c: [0.14, 0.16] },
  { name: 'stove', x: 0.15, z: 0.8, c: [0.3, 0.3] },
  { name: 'logbasket', x: -0.55, z: 0.9, c: [0.26, 0.34], ry: Math.atan2(1, 0.15) },
];
const smooth = (t) => t * t * (3 - 2 * t);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// glTF attributes can arrive quantised (meshopt); the static batcher bakes transforms into plain floats
function floatAttributes(geo) {
  for (const k of Object.keys(geo.attributes)) {
    const a = geo.attributes[k];
    if (a.array instanceof Float32Array && !a.isInterleavedBufferAttribute && !a.normalized) continue;
    const n = a.count, size = a.itemSize, out = new Float32Array(n * size), get = [a.getX, a.getY, a.getZ, a.getW];
    for (let i = 0; i < n; i++) for (let c = 0; c < size; c++) out[i * size + c] = get[c].call(a, i);
    geo.setAttribute(k, new THREE.BufferAttribute(out, size));
  }
}

export class Treehouse {
  constructor(scene, terrain, colliders, lights) {
    const x0 = TREEHOUSE.x, z0 = TREEHOUSE.z;
    const g0 = terrain.height(x0, z0);
    this.ground = g0;
    const dirX = LAKE.x - x0, dirZ = LAKE.z - z0;
    const yaw = Math.atan2(dirX, dirZ);
    this.yaw = yaw;
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    const toW = (lx, lz) => ({ x: x0 + lx * cos + lz * sin, z: z0 - lx * sin + lz * cos });
    this.toWorld = (lx, ly, lz) => { const w = toW(lx, lz); return new THREE.Vector3(w.x, g0 + ly, w.z); };
    const deckY = g0 + DECK_H;
    this.deckY = deckY;

    const root = new THREE.Group();
    root.position.set(x0, g0, z0);
    root.rotation.y = yaw;
    scene.add(root);
    this.root = root;

    // ---------------- the tree
    const BR_Y = DECK_H + 2.2;
    this.tree = makeBlossomTree(777, {
      trunkLen: 9, trunkRad: 1.3, maxDepth: 5, trunkSplits: 4, lenRatio: 0.66, radRatio: 0.58,
      spread: [0.8, 0.72, 0.78, 0.85, 0.9], wobble: 0.28, upTend: 0.05, lean: 0.02,
      cardsPerTip: 6, cardSize: 2.6, cardSpread: 1.45, barkColor: '#4d3a2e',
      extraBranches: [
        { pts: [[0.6, BR_Y - 0.2, 0.9], [2.6, BR_Y + 0.05, 1.2], [4.6, BR_Y + 0.25, 1.4], [6.6, BR_Y + 0.6, 1.2], [8.4, BR_Y + 1.4, 0.6]], radii: [0.62, 0.46, 0.36, 0.25, 0.14], smallTip: true },
        { pts: [[-0.5, BR_Y + 1.2, -0.6], [-3.0, BR_Y + 1.8, -1.0], [-5.6, BR_Y + 2.6, -0.8], [-7.6, BR_Y + 3.8, -0.2]], radii: [0.55, 0.4, 0.27, 0.15] },
      ],
    });
    root.add(this.tree.group);
    // sitting spot on the first limb (local coords, top of branch)
    this.branchSeat = this.toWorld(4.4, BR_Y + 0.22 + 0.36, 1.38);
    this.branchApproach = this.toWorld(4.3, DECK_H, 2.2);
    this.branchFacing = yaw; // look out over the valley
    // where robins like to land while you sit on the limb
    this.perches = [this.toWorld(6.1, BR_Y + 0.6 + 0.25, 1.22), this.toWorld(7.5, BR_Y + 1.05 + 0.18, 0.85), this.toWorld(3.2, BR_Y + 0.1 + 0.42, 1.25)];
    this.branchShot = { pos: this.toWorld(3.6, DECK_H + 1.65, -1.9), look: this.toWorld(5.2, DECK_H + 0.6, 22), fov: 58 };

    const wood = new THREE.MeshStandardMaterial({ map: planksTexture('#7d5b40'), roughness: 0.85 });
    const darkWood = new THREE.MeshStandardMaterial({ map: planksTexture('#5a3f2c'), roughness: 0.9 });
    const add = (m, lx, ly, lz, ry = 0) => { m.position.set(lx, ly, lz); m.rotation.y = ry; root.add(m); return m; };

    // ---------------- deck
    const DX = 5.2, DZ0 = -2.6, DZ1 = 6.6;
    const deck = woodBox(DX * 2, 0.22, DZ1 - DZ0, wood);
    add(deck, 0, DECK_H - 0.11, (DZ0 + DZ1) / 2);
    // beams + posts
    for (const lx of [-DX + 0.3, 0, DX - 0.3]) add(woodBox(0.25, 0.35, DZ1 - DZ0, darkWood), lx, DECK_H - 0.38, (DZ0 + DZ1) / 2);
    const postGeo = new THREE.CylinderGeometry(0.16, 0.2, 1, 8);
    for (const [lx, lz] of [[-DX + 0.3, DZ0 + 0.3], [DX - 0.3, DZ0 + 0.3], [-DX + 0.3, DZ1 - 0.3], [DX - 0.3, DZ1 - 0.3], [-DX + 0.3, 2.2], [DX - 0.3, 2.2]]) {
      const w = toW(lx, lz);
      const gy = terrain.height(w.x, w.z) - g0;
      const h = DECK_H - gy;
      const p = new THREE.Mesh(postGeo, darkWood); p.scale.y = h; p.castShadow = true; p.receiveShadow = true;
      add(p, lx, gy + h / 2 - 0.2, lz);
      colliders.addCircle(w.x, w.z, 0.25, 'post');
    }
    colliders.addSurface(toW(0, (DZ0 + DZ1) / 2).x, toW(0, (DZ0 + DZ1) / 2).z, DX, (DZ1 - DZ0) / 2, yaw, () => deckY, 'deck');

    // ---------------- railings
    const railMat = darkWood;
    const rail = (lx0, lz0, lx1, lz1) => {
      const len = Math.hypot(lx1 - lx0, lz1 - lz0), ang = Math.atan2(lx1 - lx0, lz1 - lz0);
      const cx = (lx0 + lx1) / 2, cz = (lz0 + lz1) / 2;
      add(woodBox(0.12, 0.1, len, railMat), cx, DECK_H + 1.0, cz, ang);
      add(woodBox(0.08, 0.07, len, railMat), cx, DECK_H + 0.55, cz, ang);
      const n = Math.max(1, Math.round(len / 1.3));
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        add(woodBox(0.12, 1.05, 0.12, railMat), lx0 + (lx1 - lx0) * t, DECK_H + 0.5, lz0 + (lz1 - lz0) * t);
      }
      const w = toW(cx, cz);
      colliders.addBox(w.x, w.z, 0.12, len / 2, yaw + ang, 'rail', deckY - 0.4, deckY + 2.5);
    };
    rail(-DX, DZ1, DX, DZ1);
    rail(-DX, DZ0, DX, DZ0);
    rail(-DX, DZ0, -DX, 4.2); rail(-DX, 5.8, -DX, DZ1);
    rail(DX, DZ0, DX, 4.2); rail(DX, 5.8, DX, DZ1);

    // ---------------- house: you can walk in now. The gable walls follow the roof line, the front one has the
    // door and a real round window cut out of it; inside there is a plank ceiling, two tie beams and the room
    // furniture (built in Unreal, see work/unreal/, loaded by loadInterior).
    const HX = 2.5, HZ0 = 0.4, HZ1 = 3.9, HH = 2.7;
    const RL = HZ1 - HZ0 + 1.6, RW = HX + 0.9, RH = 1.45;
    const HS = HH + RH * (1 - HX / RW) - 0.09;            // wall height where it meets the roof's underside
    const DOOR = { x0: -1.375, x1: -0.425, h: 1.97 }, WIN = { x: 1.2, y: 1.55, r: 0.55 };
    this.room = { HX, HZ0, HZ1, DOOR, WIN };
    const wall = new THREE.MeshStandardMaterial({ map: planksTexture('#8a6446'), roughness: 0.85 });
    const gable = (withOpenings) => {
      const sh = new THREE.Shape();
      sh.moveTo(-HX, 0);
      if (withOpenings) { sh.lineTo(DOOR.x0, 0); sh.lineTo(DOOR.x0, DOOR.h); sh.lineTo(DOOR.x1, DOOR.h); sh.lineTo(DOOR.x1, 0); }
      sh.lineTo(HX, 0); sh.lineTo(HX, HS); sh.lineTo(0, HH + RH - 0.06); sh.lineTo(-HX, HS); sh.closePath();
      if (withOpenings) { const hole = new THREE.Path(); hole.absarc(WIN.x, WIN.y, WIN.r, 0, Math.PI * 2, false); sh.holes.push(hole); }
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.18, bevelEnabled: false, curveSegments: 28 });
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.45, uv.getY(i) * 0.45);
      const m = new THREE.Mesh(g, wall); m.castShadow = true; m.receiveShadow = true;
      return m;
    };
    add(gable(true), 0, DECK_H, HZ1 - 0.09);
    add(gable(false), 0, DECK_H, HZ0 - 0.09);
    add(woodBox(0.18, HS, HZ1 - HZ0, wall), -HX, DECK_H + HS / 2, (HZ0 + HZ1) / 2);
    add(woodBox(0.18, HS, HZ1 - HZ0, wall), HX, DECK_H + HS / 2, (HZ0 + HZ1) / 2);
    // corner posts
    for (const lx of [-HX, HX]) for (const lz of [HZ0, HZ1]) add(woodBox(0.26, HH + 0.1, 0.26, darkWood), lx, DECK_H + HH / 2, lz);
    // gable roof along x
    const roofMat = new THREE.MeshStandardMaterial({ map: shinglesTexture(), roughness: 0.9 });
    roofMat.map.repeat.set(1.5, 1.2);
    const slope = Math.hypot(RW, RH), pitch = Math.atan2(RH, RW);
    for (const s of [-1, 1]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(slope, 0.16, RL), roofMat);
      r.castShadow = true; r.receiveShadow = true;
      r.position.set(s * RW / 2, DECK_H + HH + RH / 2, (HZ0 + HZ1) / 2 + 0.3);
      r.rotation.z = -s * pitch;
      root.add(r);
    }
    // the room inside is lined with Unreal-made boards, beams and trim (loadInterior); out here, the door frame
    for (const dz of [HZ1 + 0.1]) {
      add(woodBox(1.15, 0.12, 0.05, darkWood), (DOOR.x0 + DOOR.x1) / 2, DECK_H + DOOR.h + 0.05, dz);
      for (const jx of [DOOR.x0, DOOR.x1]) add(woodBox(0.09, DOOR.h, 0.05, darkWood), jx, DECK_H + DOOR.h / 2, dz);
    }
    // the door swings out onto the deck as you come near (kept out of the static batch: it moves)
    this.door = new THREE.Group();
    this.door.position.set(DOOR.x0 + 0.04, DECK_H, HZ1 + 0.12);
    const leaf = woodBox(DOOR.x1 - DOOR.x0 - 0.06, DOOR.h - 0.03, 0.06, darkWood); leaf.position.set((DOOR.x1 - DOOR.x0) / 2 - 0.03, (DOOR.h - 0.03) / 2, 0);
    const knobMat = new THREE.MeshStandardMaterial({ color: '#c9a24a', metalness: 0.8, roughness: 0.3 });
    for (const kz of [0.05, -0.05]) { const k = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), knobMat); k.position.set(DOOR.x1 - DOOR.x0 - 0.13, 1.0, kz); this.door.add(k); }
    this.door.add(leaf); root.add(this.door);
    this.doorOpen = 0;
    this.doorPos = this.toWorld((DOOR.x0 + DOOR.x1) / 2, DECK_H, HZ1 + 0.9);
    // round window: glass that glows warm from outside at dusk, clear from inside; a cross of glazing bars
    this.windowMat = new THREE.MeshStandardMaterial({ color: '#cfe0e8', emissive: '#ffb060', emissiveIntensity: 0, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.2, depthWrite: false });
    const pane = new THREE.Mesh(new THREE.CircleGeometry(WIN.r, 28), this.windowMat);
    add(pane, WIN.x, DECK_H + WIN.y, HZ1 + 0.02);
    add(new THREE.Mesh(new THREE.TorusGeometry(WIN.r + 0.03, 0.06, 8, 28), darkWood), WIN.x, DECK_H + WIN.y, HZ1 + 0.12);
    add(woodBox(0.05, WIN.r * 2, 0.06, darkWood), WIN.x, DECK_H + WIN.y, HZ1);
    add(woodBox(WIN.r * 2, 0.05, 0.06, darkWood), WIN.x, DECK_H + WIN.y, HZ1);
    // walls, the door gap, and the room's furniture are solid; the trunk is solid below the deck and at deck height
    const wbox = (lx, lz, hx, hz, tag, ry = 0, y0 = deckY - 0.4, y1 = deckY + 3) => { const w = toW(lx, lz); colliders.addBox(w.x, w.z, hx, hz, yaw + ry, tag, y0, y1); };
    wbox(-HX, (HZ0 + HZ1) / 2, 0.12, (HZ1 - HZ0) / 2 + 0.12, 'wall'); wbox(HX, (HZ0 + HZ1) / 2, 0.12, (HZ1 - HZ0) / 2 + 0.12, 'wall');
    wbox(0, HZ0, HX + 0.1, 0.12, 'wall');
    const dg = 0.08;   // a little slack at the jambs so he doesn't snag walking through
    wbox((-HX + DOOR.x0 - dg) / 2, HZ1, (DOOR.x0 - dg + HX) / 2, 0.12, 'wall'); wbox((DOOR.x1 + dg + HX) / 2, HZ1, (HX - DOOR.x1 - dg) / 2, 0.12, 'wall');
    colliders.addCircle(x0, z0, 1.75, 'trunk', -1e9, deckY - 1.0);
    { const t = toW(-0.3, -0.5); colliders.addCircle(t.x, t.z, 0.9, 'trunk', deckY - 0.5, 1e9); }
    for (const f of INTERIOR) {
      if (f.c) wbox(f.x, f.z, f.c[0], f.c[1], 'furniture', f.ry || 0);
    }
    this.interiorSpots();
    this.clipTreeFromRoom();

    // porch bench facing the view
    const bench = new THREE.Group();
    bench.add(woodBox(1.8, 0.1, 0.5, wood));
    const bl1 = woodBox(0.1, 0.45, 0.45, darkWood); bl1.position.set(-0.8, -0.25, 0); bench.add(bl1);
    const bl2 = bl1.clone(); bl2.position.x = 0.8; bench.add(bl2);
    const back = woodBox(1.8, 0.45, 0.08, wood); back.position.set(0, 0.3, -0.22); back.rotation.x = -0.15; bench.add(back);
    add(bench, 2.9, DECK_H + 0.47, 5.6);
    this.benchSeat = this.toWorld(2.9, DECK_H + 0.52, 5.62);
    this.benchShot = { pos: this.toWorld(0.2, DECK_H + 1.6, 4.15), look: this.toWorld(6.0, DECK_H - 0.2, 13), fov: 56 };
    colliders.addBox(toW(2.9, 5.6).x, toW(2.9, 5.6).z, 0.9, 0.3, yaw, 'bench', deckY - 0.4, deckY + 1);

    // the stove's chimney pipe through the roof, with a little rain cap; it smokes (particles.js Smoke)
    const ironMat = new THREE.MeshStandardMaterial({ color: '#2b2826', roughness: 0.6, metalness: 0.3 });
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.0, 14), ironMat); pipe.castShadow = true;
    add(pipe, 0.15, DECK_H + 4.35, 0.7);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.1, 14), ironMat); add(cap, 0.15, DECK_H + 4.96, 0.7);
    this.chimney = { pos: this.toWorld(0.15, DECK_H + 4.98, 0.7), smoking: true };
    // hanging paper lantern by the door
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.42, 12), new THREE.MeshStandardMaterial({ map: paperTexture(), emissive: '#ffaa55', emissiveMap: paperTexture(), emissiveIntensity: 0 }));
    add(lantern, 0.35, DECK_H + 2.1, HZ1 + 0.55);
    this.lanternMat = lantern.material;
    lights.push(this.toWorld(0.35, DECK_H + 2.0, HZ1 + 0.7));
    // potted flowers + a little crate of fruit on the porch for life
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.35, 10), new THREE.MeshStandardMaterial({ color: '#8a4b33', roughness: 0.8 }));
    add(pot, -2.9, DECK_H + 0.18, 4.4);
    const bloom = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 1), new THREE.MeshStandardMaterial({ color: '#f39ab8', roughness: 0.8 }));
    add(bloom, -2.9, DECK_H + 0.55, 4.4);

    // ---------------- twin staircases (left and right), like the dream picture
    this.stairs = [];
    const stairMat = wood;
    const L = 8.2, SW = 1.5, SZ = 5.0;
    for (const side of [-1, 1]) {
      const topLX = side * DX, botLX = side * (DX + L);
      const wb = toW(botLX, SZ);
      const yb = terrain.height(wb.x, wb.z);
      const rise = deckY - yb;
      const steps = Math.max(6, Math.round(rise / 0.23));
      for (let i = 0; i < steps; i++) {
        const t0 = i / steps, t1 = (i + 1) / steps;
        const lx = botLX + (topLX - botLX) * ((t0 + t1) / 2);
        const y = yb + rise * t1 - g0;
        const st = woodBox(L / steps + 0.06, 0.09, SW, stairMat);
        add(st, lx, y - 0.045, SZ);
      }
      // stringers
      const ang = Math.atan2(rise, L);
      for (const dz of [-SW / 2, SW / 2]) {
        const s = woodBox(Math.hypot(L, rise) + 0.3, 0.3, 0.1, darkWood);
        s.position.set((topLX + botLX) / 2, (yb + deckY) / 2 - g0 - 0.2, SZ + dz);
        s.rotation.z = -side * ang;
        root.add(s);
        // handrail
        const hr = woodBox(Math.hypot(L, rise), 0.09, 0.09, darkWood);
        hr.position.set((topLX + botLX) / 2, (yb + deckY) / 2 - g0 + 0.95, SZ + dz);
        hr.rotation.z = -side * ang;
        root.add(hr);
        for (let k = 0; k <= 4; k++) {
          const t = k / 4;
          const px = botLX + (topLX - botLX) * t, py = yb + rise * t - g0;
          add(woodBox(0.09, 1.0, 0.09, darkWood), px, py + 0.5, SZ + dz);
        }
        const wc = toW((topLX + botLX) / 2, SZ + dz);
        colliders.addBox(wc.x, wc.z, L / 2, 0.08, yaw, 'stairrail', yb - 0.3, deckY + 2.5);
      }
      const c = toW((topLX + botLX) / 2, SZ);
      colliders.addSurface(c.x, c.z, L / 2 + 0.05, SW / 2, yaw, (lx) => {
        const t = side < 0 ? (lx + L / 2) / L : (L / 2 - lx) / L; // 0 at bottom, 1 at top
        return yb + rise * Math.min(1, Math.max(0, t));
      }, 'stairs');
      this.stairs.push({ bottom: new THREE.Vector3(wb.x, yb, wb.z) });
    }

    // decorative peaches hanging in the big tree
    const fruitMat = new THREE.MeshStandardMaterial({ color: '#ffae7a', roughness: 0.55, emissive: '#ff6a3a', emissiveIntensity: 0.06 });
    const fg = new THREE.SphereGeometry(0.16, 10, 8);
    const fr = new THREE.InstancedMesh(fg, fruitMat, 24);
    const m = new THREE.Matrix4();
    let n = 0;
    for (const t of this.tree.tips) {
      if (n >= 24 || t.p.y < DECK_H + 4) continue;
      if ((t.p.x * 7 + t.p.z * 3) % 1 > 0.4) continue;
      m.makeTranslation(t.p.x, t.p.y - 0.6, t.p.z); fr.setMatrixAt(n++, m);
    }
    fr.count = n; fr.castShadow = true;
    root.add(fr);
    this.fruitMat = fruitMat;
    this.batched = batchStatic(root, { keep: (o) => o === this.tree.group || o === this.door });
  }

  // ---------------------------------------------------------------- the room
  interiorSpots() {
    const T = (lx, ly, lz) => this.toWorld(lx, DECK_H + ly, lz), y = this.yaw;
    this.spots = {
      home: T(0.1, 0, 2.35),                               // where the Home button puts him, looking into the room
      bedSide: T(-0.98, 0, 1.75),
      // the lying clips stretch him out behind his root: root near the foot board puts his head on the pillow
      bedRoot: T(-1.86, 0.57, 2.4), bedYaw: y,
      bedShot: { pos: T(-0.5, 1.75, 2.45), look: T(-1.85, 0.68, 1.15), fov: 50 },
      chair: { seat: T(1.2, 0.51, 2.52), facing: y, approach: T(0.62, 0, 2.5), shot: { pos: T(0.12, 1.75, 3.7), look: T(1.15, 0.95, 2.7), fov: 54 } },   // across the table, the lamp in the foreground
      armchair: { seat: T(1.62, 0.49, 1.13), facing: y + ARM_RY, approach: T(1.15, 0, 1.85), shot: { pos: T(0.2, 1.5, 2.65), look: T(1.6, 0.8, 1.1), fov: 50 } },
    };
    // warm lights the lamp pool hands out when you are inside (lantern on the beam, oil lamp on the table)
    // the candle on the nightstand by the bed, and the fire in the wood stove (orange, and it flickers more)
    this.lampSpots = [T(0, 2.12, 2.0), T(0.15, 0.34, 1.05), T(1.08, 0.95, 3.39), T(-1.12, 0.9, 0.72)];
    this.lampSpots[0].indoor = 4.0; this.lampSpots[2].indoor = 1.8; this.lampSpots[3].indoor = 1.1;
    Object.assign(this.lampSpots[1], { indoor: 3.0, color: new THREE.Color('#ff7a2e'), fire: true });
    // rain and snow stop under the roof: its footprint and ridge line in world terms (see particles.js)
    const c = T(0, 0, 2.45);
    this.shelter = { x: c.x, z: c.z, cos: Math.cos(y), sin: Math.sin(y), hx: 3.4, hz: 2.55, eaveY: this.deckY + 2.7, rise: 1.45, floorY: this.deckY - 0.3 };
    this.insideW = 0;
  }

  // the big limb starts inside the trunk right where the room now is, and a few blossom cards hang through the
  // roof: the tree's own materials skip anything inside the room (from outside the limb still runs into the wall)
  clipTreeFromRoom() {
    const r = this.room, c = Math.cos(this.yaw), s = Math.sin(this.yaw), p = this.root.position;
    const uA = { value: new THREE.Vector4(p.x, p.z, c, s) }, uB = { value: new THREE.Vector4(r.HX - 0.08, r.HZ0 + 0.08, r.HZ1 - 0.08, this.deckY) };
    const done = new Set();
    this.tree.group.traverse((o) => {
      if (!o.isMesh || done.has(o.material)) return;
      const m = o.material, prev = m.onBeforeCompile;
      done.add(m);
      m.onBeforeCompile = (sh, rr) => {
        prev?.call(m, sh, rr);
        sh.uniforms.uRoomA = uA; sh.uniforms.uRoomB = uB;
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vRoomP;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvRoomP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vRoomP; uniform vec4 uRoomA, uRoomB;')
          .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
            { vec2 d = vRoomP.xz - uRoomA.xy; float lx = d.x * uRoomA.z - d.y * uRoomA.w, lz = d.x * uRoomA.w + d.y * uRoomA.z;
              float ceil = uRoomB.w + 2.62 + 1.45 * (1.0 - abs(lx) / 3.4);
              if (abs(lx) < uRoomB.x && lz > uRoomB.y && lz < uRoomB.z && vRoomP.y > uRoomB.w - 0.05 && vRoomP.y < ceil) discard; }`);
      };
      m.customProgramCacheKey = () => (prev ? prev.toString() : '') + '|roomclip';
      m.needsUpdate = true;
    });
  }

  local(p) {
    const dx = p.x - this.root.position.x, dz = p.z - this.root.position.z, c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    return [dx * c - dz * s, dx * s + dz * c];
  }
  isInside(p) {
    const [lx, lz] = this.local(p), r = this.room;
    return Math.abs(lx) < r.HX && lz > r.HZ0 && lz < r.HZ1 - 0.05 && p.y > this.deckY - 0.6 && p.y < this.deckY + 3;
  }
  covered(x, y, z) {
    const sh = this.shelter, dx = x - sh.x, dz = z - sh.z;
    const lx = dx * sh.cos - dz * sh.sin, lz = dx * sh.sin + dz * sh.cos;
    if (Math.abs(lx) > sh.hx || Math.abs(lz) > sh.hz) return false;
    return y > sh.floorY && y < sh.eaveY + sh.rise * (1 - Math.abs(lx) / sh.hx) + 0.1;
  }
  // the orbit camera would sit outside the walls in here, so frame him from inside the room: from the
  // front corners while he is in the back half, from the back (clear of the big limb) when he nears the front
  roomView(t, pos, look) {
    const [lx, lz] = this.local(t);
    const back = smooth(clamp((lz - 2.55) / 0.8, 0, 1));
    const cx = THREE.MathUtils.lerp(clamp(-lx * 1.1, -1.85, 1.85), clamp(-lx * 0.6 - 0.45, -1.05, 0.25), back);
    const cz = THREE.MathUtils.lerp(3.45, 0.85, back);
    pos.copy(this.toWorld(cx, DECK_H + 2.2, cz));
    look.set(t.x, t.y - 0.35, t.z);
  }

  // The room: furniture, lining (floorboards, plank walls, ceiling, beams, trim) and the stove, all modelled in
  // Unreal (work/unreal/). Unreal also baked each piece's ambient occlusion against the whole furnished room
  // (public/textures/ao/, on the pieces' second UV set) and rendered the wood grain, fabric weave and quilt
  // textures from its material graphs (public/textures/room/). Materials keep Unreal's colours by name.
  async loadInterior(loader, url = import.meta.env.BASE_URL + 'models/treehouse_interior.glb') {
    const gltf = await loader.loadAsync(url);
    const g = gltf.scene;
    g.position.set(0, DECK_H, 0);
    const tl = new THREE.TextureLoader();
    const tex = async (path, { srgb = true, rep = 1, flip = true, channel = 0 } = {}) => {
      try {
        const t = await tl.loadAsync(path);
        t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.flipY = flip; t.channel = channel; t.anisotropy = 4;
        if (srgb) t.colorSpace = THREE.SRGBColorSpace;
        t.needsUpdate = true;
        return t;
      } catch { return null; }
    };
    const [grain, grainN, weaveN, quiltT, painting] = await Promise.all([
      tex(import.meta.env.BASE_URL + 'textures/room/grain.jpg', { srgb: false, rep: 1.5 }), tex(import.meta.env.BASE_URL + 'textures/room/grain_n.png', { srgb: false, rep: 1.5 }),
      tex(import.meta.env.BASE_URL + 'textures/room/weave_n.png', { srgb: false, rep: 3 }), tex(import.meta.env.BASE_URL + 'textures/room/quilt.jpg', { rep: 1.2 }), tex(import.meta.env.BASE_URL + 'textures/painting.webp'),
    ]);
    this.bulbMat = new THREE.MeshBasicMaterial({ color: '#ffcf8a' });
    // the flames: yellow-white at the roots to deep orange at the tips, licking and swaying (world-space, so it
    // doesn't care how the glTF's nodes are scaled)
    this.fireMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
    const fu = this.fireU = { uTime: { value: 0 }, uF: { value: 1 }, uY0: { value: this.deckY } };
    this.fireMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, fu);
      sh.vertexShader = 'uniform float uTime, uY0;\nvarying float vH;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp = modelMatrix * vec4(transformed, 1.0);
        vH = smoothstep(uY0 + 0.25, uY0 + 0.39, wp.y);
        float ph = wp.x * 41.0 + wp.z * 23.0;
        wp.x += sin(uTime * 9.0 + wp.y * 38.0 + ph) * 0.007 * vH;
        wp.z += cos(uTime * 7.3 + wp.y * 31.0 + ph) * 0.004 * vH;
        wp.y += (0.5 + 0.5 * sin(uTime * 5.1 + ph)) * 0.014 * vH;
        mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;`);
      sh.fragmentShader = 'uniform float uF;\nvarying float vH;\n' + sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );',
        'vec4 diffuseColor = vec4(mix(vec3(1.0, 0.55, 0.1), vec3(0.8, 0.09, 0.006), vH) * uF, opacity);');   // linear: amber roots, red-orange tips
    };
    this.fireMat.customProgramCacheKey = () => 'yg-fire';
    const WOOD = /^(Wood|DarkWood|PaleWood|Floor\d|Board\d|Beam|Wicker)$/, FABRIC = /^(Linen|Wool|Upholstery|Curtain|CurtainB|QuiltB|Felt|Rug[ABC]|Fleece|Quilt)$/;
    // one material per Unreal material name, with the detail maps added
    const bases = new Map();
    const baseFor = (src) => {
      const key = (src.name || '').replace(/^MI_YG_/, '');
      if (bases.has(key)) return bases.get(key);
      let m;
      if (key === 'Glow') m = new THREE.MeshBasicMaterial({ color: '#ffe2a8' });
      else if (key === 'Bulb') m = this.bulbMat;
      else if (key === 'Fire') m = this.fireMat;
      else if (key === 'Glass') m = new THREE.MeshStandardMaterial({ color: '#e8f0f2', roughness: 0.05, transparent: true, opacity: 0.22, depthWrite: false });
      else {
        m = src.clone();
        if (key === 'Canvas' && painting) { m.map = painting; m.color.set('#ffffff'); }
        if (key === 'Quilt') {   // Unreal's patchwork, or the canvas one if that file is missing
          let q = quiltT;
          if (!q) { q = quiltTexture().clone(); q.wrapS = q.wrapT = THREE.RepeatWrapping; q.repeat.set(1.2, 1.2); q.needsUpdate = true; }
          m.map = q; m.color.set('#ffffff');
        }
        if (WOOD.test(key) && grain) { m.map = grain; if (grainN) { m.normalMap = grainN; m.normalScale.set(0.45, 0.45); } }
        if (FABRIC.test(key) && weaveN) { m.normalMap = weaveN; m.normalScale.set(0.9, 0.9); m.roughness = Math.max(m.roughness, 0.92); }
        if (/^(Brass|Iron|Copper)$/.test(key)) { m.metalness = 0.35; m.roughness = Math.min(0.55, m.roughness + 0.1); }
      }
      m.userData.key = key;
      bases.set(key, m);
      return m;
    };
    // each piece gets its own copies carrying its occlusion map; the occlusion also dims direct light a little,
    // so things sit in their corners and on the floor under any lamp
    const aoDirect = (m) => {
      m.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
          #ifdef USE_AOMAP
            reflectedLight.directDiffuse *= mix(1.0, ambientOcclusion, 0.7);
            reflectedLight.directSpecular *= mix(1.0, ambientOcclusion, 0.7);
          #endif`);
      };
      m.customProgramCacheKey = () => 'ao-direct';
    };
    const pieces = new Map();
    g.traverse((o) => {
      if (!o.isMesh) return;
      let n = o; while (n && !/^YG_Furn_/.test(n.name || '')) n = n.parent;
      const piece = n ? n.name.replace(/^YG_Furn_/, '') : null;
      if (piece) { if (!pieces.has(piece)) pieces.set(piece, []); pieces.get(piece).push(o); }
      floatAttributes(o.geometry);
      if (o.material.name === 'MI_YG_Canvas') {   // fit the painting to the canvas face
        o.geometry.computeBoundingBox();
        const b = o.geometry.boundingBox, pa = o.geometry.attributes.position, uv = o.geometry.attributes.uv;
        for (let i = 0; i < pa.count; i++) uv.setXY(i, (pa.getX(i) - b.min.x) / (b.max.x - b.min.x), (pa.getY(i) - b.min.y) / (b.max.y - b.min.y));
      }
      o.material = baseFor(o.material);
      o.castShadow = false; o.receiveShadow = true;
    });
    const aoMaps = await Promise.all([...pieces.keys()].map((k) => tex(`${import.meta.env.BASE_URL}textures/ao/SM_YG_${k}.jpg`, { srgb: false, flip: false, channel: 1 })));
    [...pieces.keys()].forEach((k, i) => {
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
    this.interior = g;
    return g;
  }

  update(env, dt = 1 / 60, focus = null, camPos = null) {
    const lamp = env.lampFactor;
    this.windowMat.emissiveIntensity = lamp * 1.8;   // lamplight in the glass after dark
    this.windowMat.opacity = 0.18 + lamp * 0.5;
    this.lanternMat.emissiveIntensity = lamp * 3.0;
    this.fruitMat.visible = env.snowCover < 0.5;
    // the door opens for anyone near it, inside or out
    let want = 0;
    if (focus) {
      const [lx, lz] = this.local(focus), d = this.room.DOOR;
      if (Math.abs(lx - (d.x0 + d.x1) / 2) < 1.7 && lz > this.room.HZ1 - 1.5 && lz < this.room.HZ1 + 1.9 && Math.abs(focus.y - this.deckY) < 1.2) want = 1;
      this.insideW = damp(this.insideW, this.isInside(focus) ? 1 : 0, 3, dt);
    }
    const was = this.doorOpen;
    this.doorOpen = damp(this.doorOpen, want, want ? 3.2 : 1.7, dt);
    if ((was < 0.05 && this.doorOpen >= 0.05) || (was > 0.25 && this.doorOpen <= 0.25 && !want)) this.onDoor?.(want);
    this.door.rotation.y = -1.5 * smooth(this.doorOpen);
    if (this.interior) {
      this.interior.visible = !camPos || camPos.distanceTo(this.root.position) < 60;
      this.bulbMat.color.setRGB(1, 0.81, 0.54).multiplyScalar(0.35 + lamp * 0.9);
      // the fire breathes: a slow glow with quick licks on top
      const t = env.elapsed, f = 0.82 + 0.12 * Math.sin(t * 2.3) + 0.08 * Math.sin(t * 7.1 + 1.3) + 0.05 * Math.sin(t * 13.7);
      this.fireU.uTime.value = t; this.fireU.uF.value = 0.75 + 0.3 * f;
      this.fireFlicker = f;
    }
  }
}
