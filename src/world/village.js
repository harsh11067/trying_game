// Little wooden huts scattered across the meadow, stone-and-wood lanterns along the paths,
// a split-rail fence, and the fishing dock with a rowing boat.
import * as THREE from 'three';
import { CABINS, DOCK, PATH_SAMPLES, WATER_LEVEL } from './layout.js';
import { woodBox, planksTexture, shinglesTexture, windowTexture, paperTexture } from './materials.js';
import { mulberry32 } from '../core/noise.js';
import { batchStatic } from '../core/batch.js';

// ---- round hay bale: lathed so the edges are rolled, not a hard-edged cylinder; the texture
// carries wrapped straw on the sides and the rolled-up rings on the ends (v runs from one
// end's centre, over the side, to the other end's centre)
const BALE_R = 0.6, BALE_L = 1.1, CAP_PTS = 6, CORNER_PTS = 5, SIDE_PTS = 8;
let _baleGeo = null, _baleMat = null;
function baleGeometry() {
  if (_baleGeo) return _baleGeo;
  const pts = [], rc = 0.13, h = BALE_L / 2;
  for (let i = 0; i < CAP_PTS; i++) pts.push(new THREE.Vector2(((BALE_R - rc) * i) / CAP_PTS + 1e-3, -h));
  for (let i = 0; i < CORNER_PTS; i++) { const a = -Math.PI / 2 + (i / (CORNER_PTS - 1)) * Math.PI / 2; pts.push(new THREE.Vector2(BALE_R - rc + Math.cos(a) * rc, -h + rc + Math.sin(a) * rc)); }
  for (let i = 1; i < SIDE_PTS; i++) { const t = i / SIDE_PTS; pts.push(new THREE.Vector2(BALE_R + 0.03 * Math.sin(Math.PI * t), -h + rc + (BALE_L - 2 * rc) * t)); }
  for (let i = 0; i < CORNER_PTS; i++) { const a = (i / (CORNER_PTS - 1)) * Math.PI / 2; pts.push(new THREE.Vector2(BALE_R - rc + Math.cos(a) * rc, h - rc + Math.sin(a) * rc)); }
  for (let i = CAP_PTS - 1; i >= 0; i--) pts.push(new THREE.Vector2(((BALE_R - rc) * i) / CAP_PTS + 1e-3, h));
  _baleGeo = new THREE.LatheGeometry(pts, 28);
  return _baleGeo;
}
function baleMaterial() {
  if (_baleMat) return _baleMat;
  const W = 256, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), rnd = mulberry32(77);
  g.fillStyle = '#a88a4c'; g.fillRect(0, 0, W, H);
  const total = 2 * CAP_PTS + 2 * CORNER_PTS + SIDE_PTS - 2;   // lathe v = point index / (n - 1)
  const capV = (CAP_PTS - 1 + 0.6) / total;
  const straw = () => { const l = 120 + rnd() * 90; return `rgba(${l + 60},${l + 35},${l - 30},${0.35 + rnd() * 0.5})`; };
  // ends: concentric rolled layers (rows of constant v = rings of constant radius)
  for (const [y0, y1] of [[0, capV * H], [H - capV * H, H]]) {
    for (let y = y0; y < y1; y += 2 + rnd() * 3) {
      g.fillStyle = rnd() < 0.3 ? 'rgba(70,52,26,0.55)' : straw();
      g.fillRect(0, y, W, 1 + rnd() * 1.5);
    }
    for (let i = 0; i < 500; i++) { g.fillStyle = straw(); g.fillRect(rnd() * W, y0 + rnd() * (y1 - y0), 4 + rnd() * 14, 1); }
  }
  // sides: straw wrapped round the bale (strokes run along u), a little crossing chaff
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * W, y = capV * H + rnd() * (H - 2 * capV * H), len = 10 + rnd() * 40, a = (rnd() - 0.5) * 0.35;
    g.strokeStyle = rnd() < 0.18 ? 'rgba(80,62,30,0.6)' : straw(); g.lineWidth = 0.8 + rnd() * 1.4;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.wrapS = THREE.RepeatWrapping; t.repeat.set(3, 1);
  _baleMat = new THREE.MeshStandardMaterial({ map: t, roughness: 1, color: '#e6d8b8' });
  return _baleMat;
}

export class Village {
  constructor(scene, terrain, colliders, lights) {
    this.windowMats = [];
    this.lanternMats = [];
    this.chimneys = [];
    this.lanterns = [];
    const rnd = mulberry32(55);
    const root = this.root = new THREE.Group(); root.name = 'village';
    scene.add(root);

    const wallMat = new THREE.MeshStandardMaterial({ map: planksTexture('#6b4c36'), roughness: 0.9 });
    const wallMat2 = new THREE.MeshStandardMaterial({ map: planksTexture('#7a5a3f'), roughness: 0.9 });
    const darkWood = new THREE.MeshStandardMaterial({ map: planksTexture('#4a3426'), roughness: 0.92 });
    const roofMat = new THREE.MeshStandardMaterial({ map: shinglesTexture(), roughness: 0.92 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#7d766e', roughness: 0.95 });
    const winTex = windowTexture();

    // ---------------- huts
    for (const c of CABINS) {
      const g = new THREE.Group();
      const s = c.s;
      const W = 5.2 * s, D = 4.2 * s, H = 2.4 * s, RH = 1.7 * s;
      const y = Math.min(terrain.height(c.x - W / 2, c.z), terrain.height(c.x + W / 2, c.z), terrain.height(c.x, c.z - D / 2), terrain.height(c.x, c.z + D / 2));
      g.position.set(c.x, y, c.z); g.rotation.y = c.yaw;
      const mat = rnd() < 0.5 ? wallMat : wallMat2;
      // stone footing
      const foot = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, 0.8, D + 0.3), stoneMat);
      foot.position.y = 0.1; foot.receiveShadow = true; g.add(foot);
      const walls = woodBox(W, H, D, mat); walls.position.y = 0.5 + H / 2; g.add(walls);
      // corner logs
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const p = woodBox(0.28, H + 0.1, 0.28, darkWood); p.position.set(sx * W / 2, 0.5 + H / 2, sz * D / 2); g.add(p);
      }
      // roof: ridge along x
      const rw = D / 2 + 0.7, slope = Math.hypot(rw, RH);
      for (const sd of [-1, 1]) {
        const r = new THREE.Mesh(new THREE.BoxGeometry(W + 1.1, 0.18, slope), roofMat);
        r.position.set(0, 0.5 + H + RH / 2, sd * rw / 2);
        r.rotation.x = sd * Math.atan2(RH, rw);
        r.castShadow = true; r.receiveShadow = true; g.add(r);
      }
      // gables
      const tri = new THREE.Shape(); tri.moveTo(-D / 2, 0); tri.lineTo(D / 2, 0); tri.lineTo(0, RH); tri.closePath();
      for (const sx of [-1, 1]) {
        const gb = new THREE.Mesh(new THREE.ShapeGeometry(tri), mat);
        gb.rotation.y = sx * Math.PI / 2; gb.position.set(sx * (W / 2 + 0.01), 0.5 + H, 0); gb.castShadow = true; g.add(gb);
      }
      // glowing windows (front + side) — each gets its own flicker phase
      const wm = new THREE.MeshStandardMaterial({ map: winTex, emissive: '#ffb066', emissiveMap: winTex, emissiveIntensity: 0, roughness: 0.4 });
      wm.userData.phase = rnd() * 10; wm.userData.lit = rnd() < 0.85;
      this.windowMats.push(wm);
      const wf = new THREE.Mesh(new THREE.PlaneGeometry(1.0 * s, 0.85 * s), wm);
      wf.position.set(W * 0.18, 0.5 + H * 0.55, D / 2 + 0.02); g.add(wf);
      const ws = wf.clone(); ws.position.set(W / 2 + 0.02, 0.5 + H * 0.55, -D * 0.1); ws.rotation.y = Math.PI / 2; g.add(ws);
      for (const w of [wf, ws]) {
        const fr = woodBox(1.2 * s, 0.1, 0.1, darkWood); fr.position.copy(w.position); fr.position.y -= 0.48 * s; fr.rotation.y = w.rotation.y; g.add(fr);
      }
      // door
      const door = woodBox(0.9 * s, 1.8 * s, 0.08, darkWood); door.position.set(-W * 0.22, 0.5 + 0.9 * s, D / 2 + 0.04); g.add(door);
      // chimney
      const ch = woodBox(0.5, 1.5, 0.5, stoneMat); ch.position.set(W * 0.3, 0.5 + H + RH * 0.6, -D * 0.12); g.add(ch);
      root.add(g);
      g.updateMatrixWorld(true);
      const top = new THREE.Vector3(W * 0.3, 0.5 + H + RH * 0.6 + 0.8, -D * 0.12).applyMatrix4(g.matrixWorld);
      this.chimneys.push({ pos: top, smoking: rnd() < 0.75 });
      colliders.addBox(c.x, c.z, W / 2 + 0.25, D / 2 + 0.25, c.yaw, 'cabin');
      // little woodpile / hay bale beside some huts
      if (rnd() < 0.7) {
        const bale = new THREE.Mesh(baleGeometry(), baleMaterial());
        bale.rotation.z = Math.PI / 2;
        bale.rotation.y = rnd() * 0.6 - 0.3;
        const bx = c.x + Math.cos(c.yaw) * (W / 2 + 2), bz = c.z - Math.sin(c.yaw) * (W / 2 + 2);
        bale.position.set(bx, terrain.height(bx, bz) + 0.55, bz); bale.castShadow = true; bale.receiveShadow = true;
        root.add(bale);
        colliders.addCircle(bx, bz, 0.7, 'bale');
      }
    }

    // ---------------- lanterns (tōrō style: post, lit paper box, little roof)
    const paper = paperTexture();
    const lanternGeo = {
      post: new THREE.BoxGeometry(0.16, 1.3, 0.16),
      box: new THREE.BoxGeometry(0.42, 0.42, 0.42),
      roof: new THREE.ConeGeometry(0.46, 0.28, 4, 1),
      cap: new THREE.SphereGeometry(0.06, 6, 4),
    };
    const placeLantern = (x, z, rot = 0) => {
      const y = terrain.height(x, z);
      const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rot;
      const post = new THREE.Mesh(lanternGeo.post, darkWood); post.position.y = 0.65; post.castShadow = true; g.add(post);
      if (!this.sharedLantern) {
        this.sharedLantern = new THREE.MeshStandardMaterial({ map: paper, emissive: '#ffb064', emissiveMap: paper, emissiveIntensity: 0, roughness: 0.6 });
        this.sharedLantern.userData.phase = 0;
        this.lanternMats.push(this.sharedLantern);
      }
      const lm = this.sharedLantern;
      const box = new THREE.Mesh(lanternGeo.box, lm); box.position.y = 1.5; g.add(box);
      const roof = new THREE.Mesh(lanternGeo.roof, darkWood); roof.position.y = 1.86; roof.rotation.y = Math.PI / 4; roof.castShadow = true; g.add(roof);
      const cap = new THREE.Mesh(lanternGeo.cap, darkWood); cap.position.y = 2.02; g.add(cap);
      root.add(g);
      colliders.addCircle(x, z, 0.25, 'lantern');
      lights.push(new THREE.Vector3(x, y + 1.5, z));
      this.lanterns.push(g);
    };
    // along the treehouse -> dock path, alternating sides
    const p0 = PATH_SAMPLES[0];
    let acc = 0, side = 1;
    for (let i = 1; i < p0.length; i++) {
      acc += Math.hypot(p0[i][0] - p0[i - 1][0], p0[i][1] - p0[i - 1][1]);
      if (acc > 24) {
        acc = 0; side = -side;
        const dx = p0[i][0] - p0[i - 1][0], dz = p0[i][1] - p0[i - 1][1], l = Math.hypot(dx, dz) || 1;
        placeLantern(p0[i][0] - (dz / l) * 2.2 * side, p0[i][1] + (dx / l) * 2.2 * side);
      }
    }
    // the fence-corner lantern from the dream picture
    const FENCE = [[-24, 92], [-6, 95], [12, 99], [30, 106], [44, 116]];
    placeLantern(FENCE[0][0] - 1.2, FENCE[0][1] - 0.6);

    // ---------------- split-rail fence
    for (let i = 0; i < FENCE.length - 1; i++) {
      const [ax, az] = FENCE[i], [bx, bz] = FENCE[i + 1];
      const len = Math.hypot(bx - ax, bz - az), ang = Math.atan2(bx - ax, bz - az);
      const n = Math.ceil(len / 2.6);
      for (let k = 0; k <= n; k++) {
        const t = k / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        const post = woodBox(0.14, 1.25, 0.14, darkWood);
        post.position.set(x, terrain.height(x, z) + 0.52, z); post.rotation.y = ang + (rnd() - 0.5) * 0.2; post.rotation.z = (rnd() - 0.5) * 0.06;
        root.add(post);
      }
      for (let k = 0; k < n; k++) {
        const t0 = k / n, t1 = (k + 1) / n;
        const x0 = ax + (bx - ax) * t0, z0 = az + (bz - az) * t0, x1 = ax + (bx - ax) * t1, z1 = az + (bz - az) * t1;
        const y0 = terrain.height(x0, z0), y1 = terrain.height(x1, z1);
        for (const hgt of [0.5, 0.95]) {
          const r = woodBox(0.08, 0.1, Math.hypot(x1 - x0, z1 - z0, y1 - y0) + 0.1, darkWood);
          r.position.set((x0 + x1) / 2, (y0 + y1) / 2 + hgt, (z0 + z1) / 2);
          r.rotation.y = ang;
          r.rotation.x = -Math.atan2(y1 - y0, Math.hypot(x1 - x0, z1 - z0));
          r.rotation.order = 'YXZ';
          root.add(r);
        }
      }
      colliders.addBox((ax + bx) / 2, (az + bz) / 2, 0.12, len / 2, ang, 'fence');
    }

    // ---------------- dock
    const deckY = WATER_LEVEL + 0.62;
    const dockMat = new THREE.MeshStandardMaterial({ map: planksTexture('#6d5440'), roughness: 0.85 });
    const dg = new THREE.Group();
    dg.position.set(DOCK.x, 0, DOCK.z);
    const landY = terrain.height(DOCK.x, DOCK.z + 3);
    const nPl = Math.round(DOCK.len / 0.55);
    for (let i = 0; i < nPl; i++) {
      const z = 3 - i * 0.55;
      const t = Math.min(1, i / 6);
      const y = landY + (deckY - landY) * t;
      const pl = woodBox(DOCK.width + (rnd() - 0.5) * 0.1, 0.08, 0.5, dockMat);
      pl.position.set((rnd() - 0.5) * 0.05, Math.max(y, deckY) - 0.04, z); pl.rotation.y = (rnd() - 0.5) * 0.03;
      dg.add(pl);
    }
    for (let i = 0; i <= DOCK.len / 3; i++) {
      for (const sx of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3, 8), darkWood);
        post.position.set(sx * (DOCK.width / 2 - 0.05), deckY - 1.58, 1 - i * 3); post.castShadow = true;
        dg.add(post);
      }
    }
    // end bollards
    for (const sx of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.9, 8), darkWood);
      b.position.set(sx * (DOCK.width / 2 - 0.05), deckY + 0.4, 3 - (nPl - 1) * 0.55); dg.add(b);
    }
    root.add(dg);
    this.dockEnd = new THREE.Vector3(DOCK.x, deckY, DOCK.z + 3 - (nPl - 1) * 0.55 + 0.9);
    const dockLen = (nPl - 1) * 0.55 + 0.3;
    colliders.addSurface(DOCK.x, DOCK.z + 3 - dockLen / 2, DOCK.width / 2, dockLen / 2, 0, (lx, lz) => {
      const fromLand = (dockLen / 2 - lz); // 0 at land end
      const t = Math.min(1, fromLand / 3.3);
      return Math.max(landY + (deckY - landY) * t, deckY);
    }, 'dock');
    // stop walking off the sides of the dock into the water
    colliders.addBox(DOCK.x - DOCK.width / 2 - 0.1, DOCK.z + 3 - dockLen / 2 - 2, 0.08, dockLen / 2 - 2, 0, 'dockedge', deckY - 0.3, deckY + 2);
    colliders.addBox(DOCK.x + DOCK.width / 2 + 0.1, DOCK.z + 3 - dockLen / 2 - 2, 0.08, dockLen / 2 - 2, 0, 'dockedge', deckY - 0.3, deckY + 2);
    colliders.addBox(DOCK.x, this.dockEnd.z - 0.75, DOCK.width / 2, 0.08, 0, 'dockedge', deckY - 0.3, deckY + 2);
    placeLantern(DOCK.x + DOCK.width / 2 + 0.4, DOCK.z + 3.5);

    // rowing boat tied to the dock
    const boat = new THREE.Group();
    const hullShape = new THREE.Shape();
    hullShape.moveTo(-0.7, 0.35); hullShape.quadraticCurveTo(-0.75, -0.25, 0, -0.32); hullShape.quadraticCurveTo(0.75, -0.25, 0.7, 0.35);
    hullShape.lineTo(0.62, 0.35); hullShape.quadraticCurveTo(0.62, -0.17, 0, -0.24); hullShape.quadraticCurveTo(-0.62, -0.17, -0.62, 0.35); hullShape.closePath();
    const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(hullShape, { depth: 3.2, bevelEnabled: false, steps: 1 }), new THREE.MeshStandardMaterial({ color: '#5d3f2b', roughness: 0.8 }));
    hull.position.z = -1.6; hull.castShadow = true; boat.add(hull);
    const seat = woodBox(1.25, 0.06, 0.3, dockMat); seat.position.set(0, 0.15, 0); boat.add(seat);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(0.72, 0.9, 4, 1, false, Math.PI / 4), hull.material);
    bow.rotation.x = Math.PI / 2; bow.position.set(0, 0.04, 2.05); bow.scale.set(1, 1, 0.55); boat.add(bow);
    boat.position.set(DOCK.x + DOCK.width / 2 + 1.2, WATER_LEVEL + 0.05, DOCK.z - 8);
    boat.rotation.y = 0.12;
    scene.add(boat);
    this.boat = boat;
    this.batched = batchStatic(root);
  }

  update(env, dt) {
    const lamp = env.lampFactor;
    const t = env.elapsed;
    for (const m of this.windowMats) {
      const flick = 0.9 + 0.1 * Math.sin(t * 7 + m.userData.phase) * Math.sin(t * 3.1 + m.userData.phase * 2);
      m.emissiveIntensity = m.userData.lit ? (0.25 + lamp * 2.2) * flick : 0.05;
    }
    for (const m of this.lanternMats) {
      const flick = 0.92 + 0.08 * Math.sin(t * 9 + m.userData.phase) * Math.sin(t * 4.3 + m.userData.phase);
      m.emissiveIntensity = lamp * 3.2 * flick;
    }
    // boat bobs gently
    this.boat.position.y = 0.05 + Math.sin(t * 1.1) * 0.04;
    this.boat.rotation.z = Math.sin(t * 0.9) * 0.025;
    this.boat.rotation.x = Math.sin(t * 0.7 + 1) * 0.015;
  }
}
