// The giant blossom tree with a little house in its trunk, a deck, twin staircases,
// a porch bench and a thick limb to sit on.
import { pothos, broadleaf, sprays } from './houseplant.js';
import * as THREE from 'three';
import { TREEHOUSE, LAKE } from './layout.js';
import { makeBlossomTree } from './trees.js';
import { quiltTexture } from './materials.js';
import { buildShell, furnish, stirHouse } from './treehome.js';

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
      cardsPerTip: 17, cardSize: 1.5, cardSpread: 1.6, barkColor: '#4d3a2e', fork: { R: 2.5, blend: 0.6, cell: 0.1, up: -0.1 },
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

    // ---------------- the house itself is modelled in Blender and laid on in loadShell (treehome.js); here is what of it is solid
    this.deckH = DECK_H; const add = (m, lx, ly, lz) => { m.position.set(lx, ly, lz); root.add(m); return m; };
    const wbox = (lx, lz, hx, hz, tag, ry = 0, y0 = deckY - 0.4, y1 = deckY + 3) => { const w = toW(lx, lz); colliders.addBox(w.x, w.z, hx, hz, yaw + ry, tag, y0, y1); };
    const wcirc = (lx, lz, r, h, tag) => { const w = toW(lx, lz); colliders.addCircle(w.x, w.z, r, tag, deckY - 0.4, deckY + h); };
    const DX = 5.2, DZ0 = -2.6, DZ1 = 6.6;
    for (const [lx, lz] of [[-DX + 0.3, DZ0 + 0.3], [DX - 0.3, DZ0 + 0.3], [-DX + 0.3, DZ1 - 0.3], [DX - 0.3, DZ1 - 0.3], [-DX + 0.3, 2.2], [DX - 0.3, 2.2]]) { const w = toW(lx, lz); colliders.addCircle(w.x, w.z, 0.25, 'post', -1e9, deckY - 0.3); }
    colliders.addSurface(toW(0, (DZ0 + DZ1) / 2).x, toW(0, (DZ0 + DZ1) / 2).z, DX, (DZ1 - DZ0) / 2, yaw, () => deckY, 'deck');
    // the rails are as high as they look: he can vault one and drop to the grass
    const rail = (lx0, lz0, lx1, lz1) => wbox((lx0 + lx1) / 2, (lz0 + lz1) / 2, 0.09, Math.hypot(lx1 - lx0, lz1 - lz0) / 2, 'rail', Math.atan2(lx1 - lx0, lz1 - lz0), deckY - 0.4, deckY + 1.02);
    rail(-DX, DZ1, DX, DZ1); rail(-DX, DZ0, DX, DZ0); rail(-DX, DZ0, -DX, 4.2); rail(-DX, 5.8, -DX, DZ1); rail(DX, DZ0, DX, 4.2); rail(DX, 5.8, DX, DZ1);

    const HX = 2.5, HZ0 = 0.4, HZ1 = 3.9, DOOR = { x0: -1.375, x1: -0.425, h: 1.97 }, WIN = { x: 1.2, y: 1.55, r: 0.55 };
    this.room = { HX, HZ0, HZ1, DOOR, WIN };
    // the door swings out onto the deck as you come near
    this.door = new THREE.Group(); root.add(this.door); this.doorOpen = 0;
    this.doorPos = this.toWorld((DOOR.x0 + DOOR.x1) / 2, DECK_H, HZ1 + 0.9);
    // round window: old glass that glows warm from outside at dusk, clear from inside
    this.windowMat = new THREE.MeshStandardMaterial({ color: '#cfe0e8', emissive: '#ffb060', emissiveIntensity: 0, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.2, depthWrite: false });
    add(new THREE.Mesh(new THREE.CircleGeometry(WIN.r, 40), this.windowMat), WIN.x, DECK_H + WIN.y, HZ1 + 0.02);
    // walls, the door gap, and the room's furniture are solid; the trunk is solid below the deck and at deck height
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

    // out on the porch: a bench facing the view, split wood along the wall, a rain barrel and its pail, morning glories in a pot
    this.benchSeat = this.toWorld(2.9, DECK_H + 0.52, 5.62);
    this.benchShot = { pos: this.toWorld(0.2, DECK_H + 1.6, 4.15), look: this.toWorld(6.0, DECK_H - 0.2, 13), fov: 56 };
    wbox(2.9, 5.6, 0.93, 0.27, 'bench', 0, deckY - 0.4, deckY + 1); wbox(-2.8, 2.1, 0.2, 1.52, 'woodstack', 0, deckY - 0.4, deckY + 0.86); wcirc(-3.5, -0.32, 0.27, 0.66, 'raintub'); wcirc(-3.02, -0.62, 0.13, 0.36, 'pail'); wcirc(-2.9, 4.4, 0.22, 1.16, 'pot');
    // the stovepipe comes out through the boards; it smokes (particles.js Smoke)
    this.chimney = { pos: this.toWorld(0.15, DECK_H + 5.12, 0.7), smoking: true };
    lights.push(this.toWorld(0.35, DECK_H + 2.3, HZ1 + 0.6));

    // ---------------- twin staircases (left and right), like the dream picture
    this.stairs = []; const L = 8.2, SW = 1.5, SZ = 5.0;
    for (const side of [-1, 1]) {
      const topLX = side * DX, botLX = side * (DX + L), wb = toW(botLX, SZ), yb = terrain.height(wb.x, wb.z), rise = deckY - yb, steps = Math.max(6, Math.round(rise / 0.23)), along = (lx) => (side < 0 ? (lx + L / 2) / L : (L / 2 - lx) / L);   // 0 at the bottom, 1 at the top
      // the hand rails follow the slope in short lengths; where the stairs are high enough you can walk under them
      for (const dz of [-SW / 2 - 0.02, SW / 2 + 0.02]) for (let k = 0; k < 8; k++) {
        const t = (k + 0.5) / 8, lx = botLX + (topLX - botLX) * t, y0 = yb + rise * (k / 8), y1 = yb + rise * ((k + 1) / 8), w = toW(lx, SZ + dz);
        colliders.addBox(w.x, w.z, L / 16 + 0.02, 0.07, yaw, 'stairrail', y0 - terrain.height(w.x, w.z) > 2.3 ? y0 - 0.3 : -1e9, (y0 + y1) / 2 + 1.02);
      }
      const c = toW((topLX + botLX) / 2, SZ), f = toW(botLX + side * 0.36, SZ);
      colliders.addSurface(c.x, c.z, L / 2 + 0.05, SW / 2, yaw, (lx) => yb + rise * Math.min(1, Math.ceil(Math.max(1e-4, along(lx)) * steps + 0.08) / steps), 'stairs');      // tread by tread
      colliders.addSurface(f.x, f.z, 0.34, 0.6, yaw, () => yb + 0.09, 'stairs');
      this.stairs.push({ bottom: new THREE.Vector3(wb.x, yb, wb.z), steps, rise });
    }
  }
  async loadShell(loader) { return buildShell(this, loader); }

  // ---------------------------------------------------------------- the room
  interiorSpots() {
    const T = (lx, ly, lz) => this.toWorld(lx, DECK_H + ly, lz), y = this.yaw;
    this.spots = {
      home: T(0.1, 0, 2.35),                               // where the Home button puts him, looking into the room
      bedSide: T(-0.98, 0, 1.75),
      // the lying clips stretch him out behind his root: root near the foot board puts his head on the pillow
      bedRoot: T(-1.86, 0.57, 2.4), bedYaw: y,
      bedShot: { pos: T(-0.5, 1.75, 2.45), look: T(-1.85, 0.68, 1.15), fov: 50 },
      chair: { back: 0.21, seat: T(1.2, 0.51, 2.52), facing: y, approach: T(0.62, 0, 2.5), shot: { pos: T(0.12, 1.75, 3.7), look: T(1.15, 0.95, 2.7), fov: 54 } },   // across the table, the lamp in the foreground
      armchair: { back: 0.3, seat: T(1.62, 0.462, 1.13), facing: y + ARM_RY, approach: T(1.15, 0, 1.85), shot: { pos: T(0.2, 1.5, 2.65), look: T(1.6, 0.8, 1.1), fov: 50 } },
    };
    // warm lights the lamp pool hands out when you are inside (lantern on the beam, oil lamp on the table)
    // the candle on the nightstand by the bed, and the fire in the wood stove (orange, and it flickers more)
    this.lampSpots = [T(0, 2.12, 2.0), T(0.15, 0.34, 1.05), T(1.08, 0.95, 3.39), T(-1.12, 0.9, 0.72)];
    this.lampSpots[0].indoor = 3.4; this.lampSpots[2].indoor = 1.7; this.lampSpots[3].indoor = 1.1;
    for (const [i, c] of [[0, '#ffc48c'], [2, '#ffbd80'], [3, '#ffb878']]) this.lampSpots[i].color = new THREE.Color(c);      // oil and wax burn yellow-white; only the stove is orange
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
    const pieces = new Map(), gone = [];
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
      if ((/^(Bookshelf|Plant)$/.test(piece) && o.material.name === 'MI_YG_Leaf') || (piece === 'TableSet' && /Leaf|Blossom|DarkWood/.test(o.material.name))) { o.visible = false; gone.push(o); return; }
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
    // the plant on the bookshelf, spilling over its front; the big one on the floor; and the vase, which goes with the year
    for (const o of gone) o.removeFromParent();
    g.add(pothos({ at: new THREE.Vector3(2.27, 1.6, 2.56), out: new THREE.Vector3(-1, 0, 0), edge: 0.155, drops: [[-0.13, 0.34], [-0.05, 0.58], [0.06, 0.24], [0.13, 0.46]] }));
    g.add(broadleaf({ at: new THREE.Vector3(2.08, 0.285, 3.5) })); this.vase = sprays({ at: new THREE.Vector3(0.984, 0.874, 3.183) }); this.vase.forEach((o, i) => { o.visible = i === 0; g.add(o); });
    this.root.add(g);
    this.interior = g;
    await furnish(this, loader).catch((e) => console.warn('the furniture did not load', e));
    return g;
  }

  update(env, dt = 1 / 60, focus = null, camPos = null) {
    const lamp = env.lampFactor;
    this.windowMat.emissiveIntensity = lamp * 1.8;   // lamplight in the glass after dark
    this.windowMat.opacity = 0.18 + lamp * 0.5;
    if (this.lanternMat) this.lanternMat.emissiveIntensity = lamp * 2.4;
    stirHouse(this, env, dt, camPos);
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
      this.interior.visible = !camPos || camPos.distanceTo(this.root.position) < 34; if (this.things) this.things.visible = this.interior.visible;
      this.bulbMat.color.setRGB(1, 0.81, 0.54).multiplyScalar(0.35 + lamp * 0.9);
      // the fire breathes: a slow glow with quick licks on top
      const t = env.elapsed, f = 0.82 + 0.12 * Math.sin(t * 2.3) + 0.08 * Math.sin(t * 7.1 + 1.3) + 0.05 * Math.sin(t * 13.7);
      this.fireU.uTime.value = t; this.fireU.uF.value = 0.75 + 0.3 * f;
      this.fireFlicker = f;
    }
  }
}
