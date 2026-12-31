// The cattle barn of the western pasture (work/blender/wayside.py): a store behind boards, a threshing floor open to the morning, a
// stall with bars across it, and next winter's straw overhead. He can walk in out of the rain, and sleep in the straw.
import * as THREE from 'three';
import { BARN, houseAt } from './layout.js';
import { clamp, damp } from '../core/noise.js';
import { oneShadow } from '../render/still.js';
import { wayside } from './craft.js';

const FLOOR = 0.1, X = 4.6, Z = 2.6, A = -1.6, B = 1.5;      // its frame, and the posts between store, floor and stall
export class Barn {
  constructor(scene, terrain, colliders) {
    const y = this.y = terrain.height(BARN.x, BARN.z), root = this.root = new THREE.Group(); root.name = 'barn'; root.position.set(BARN.x, y, BARN.z); root.rotation.y = BARN.yaw; scene.add(root);
    const P = this.P = (x, yy, z) => { const [wx, wz] = houseAt(BARN, x, z); return new THREE.Vector3(wx, y + yy, wz); };
    const box = (x, z, hx, hz, tag, top) => { const p = P(x, 0, z); colliders.addBox(p.x, p.z, hx, hz, BARN.yaw, tag, y - 2, y + top); }, round = (x, z, r, tag, top) => { const p = P(x, 0, z); colliders.addCircle(p.x, p.z, r, tag, y - 2, y + top); };
    { const p = P(0, 0, 0.45); colliders.addSurface(p.x, p.z, 5.12, 3.55, BARN.yaw, () => y + FLOOR, 'barnfloor'); }
    box(0, -Z, X + 0.09, 0.1, 'barnwall', 3.2); box(X, 0, 0.1, Z, 'barnwall', 3.2); box((A - X) / 2, 0, (A + X) / 2 + 0.05, Z + 0.1, 'barnwall', 3.2);      // (the store is shut)
    round(B, Z, 0.13, 'post', 3.2); round(X, Z, 0.13, 'post', 3.2); round(B, 0, 0.12, 'post', 3.2);
    box((B + X) / 2, Z + 0.02, (X - B) / 2, 0.07, 'stall', 1.75); box(B, 0, 0.07, Z, 'stall', 1.75);
    box(2.25, Z + 0.62, 0.68, 0.25, 'trough', 0.44); box(3.8, Z + 0.62, 0.85, 0.24, 'plough', 0.75); box(-X - 0.32, -0.6, 0.24, 1.98, 'woodpile', 1.42);
    box(A + 0.27, 0.85, 0.17, 0.78, 'sheaves', 1.1); box(0.55, 0.1, 0.55, 0.32, 'sheaves', 0.5); round(-0.05, Z - 0.25, 0.32, 'basket', 0.46);
    this.bed = { bedRoot: P(-0.25, FLOOR + 0.31, -0.38), bedSide: P(0.15, FLOOR, 0.75), bedYaw: BARN.yaw, bedShot: { pos: P(1.0, 1.65, 0.45), look: P(-0.4, 0.5, -1.3), fov: 52 }, straw: true };
    this.orbit = true; this.fovAdd = 5; this.insideW = 0;
  }
  local(p) { const dx = p.x - BARN.x, dz = p.z - BARN.z, c = Math.cos(BARN.yaw), s = Math.sin(BARN.yaw); return [dx * c - dz * s, dx * s + dz * c]; }
  isInside(p) { const [x, z] = this.local(p); return x > A && x < X && z > -Z && z < Z - 0.1 && p.y < this.y + 3; }
  // the orbit held between its walls and under the straw; out in front it may stand off, below the eaves
  roomView(t, pos, look, follow) {
    const [x, z] = this.local(follow || t), q = this.P(clamp(x, A + 0.35, X - 0.35), 0, clamp(z, -Z + 0.4, 7)); pos.set(q.x, clamp((follow || t).y, this.y + 1.1, this.y + 2.2), q.z); look.copy(t);
  }
  update(dt, eye) { this.insideW = damp(this.insideW, this.isInside(eye) ? 1 : 0, 3, dt); }      // the eye gets used to the shade in here
  async load(loader) {
    const { house } = await wayside(loader), I = new THREE.Matrix4(); house.join([['WB_Roof', I], ['WB_Body', I], ['WB_Yard', I]], 'barn', this.root); oneShadow(this.root);
  }
}
