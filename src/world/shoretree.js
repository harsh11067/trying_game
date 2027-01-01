// An old tree leaning out over the water, with one low limb that's perfect for sitting.
import * as THREE from 'three';
import { BRANCH_TREE, LAKE } from './layout.js';
import { makeBlossomTree } from './trees.js';

export class ShoreTree {
  constructor(scene, terrain, colliders) {
    const x0 = BRANCH_TREE.x + 11, z0 = BRANCH_TREE.z - 12;   // nudged onto the bank
    const g0 = terrain.height(x0, z0);
    // local +x points at the lake
    const dx = LAKE.x - x0, dz = LAKE.z - z0, l = Math.hypot(dx, dz);
    const yaw = Math.atan2(-dz / l, dx / l);
    const LY = 2.35;
    this.tree = makeBlossomTree(4242, {
      trunkLen: 4.6, trunkRad: 0.55, maxDepth: 4, trunkSplits: 3, lenRatio: 0.72, radRatio: 0.6,
      spread: [0.85, 0.8, 0.85, 0.9], wobble: 0.3, lean: 0.35, cardsPerTip: 14, cardSize: 1.3, cardSpread: 1.4, barkColor: '#4a3a30',
      extraBranches: [
        { pts: [[0.2, LY - 0.35, 0], [1.6, LY - 0.05, 0.1], [3.2, LY + 0.05, 0.25], [4.8, LY + 0.25, 0.2], [6.3, LY + 0.8, -0.1], [7.4, LY + 1.6, -0.4]], radii: [0.42, 0.33, 0.27, 0.21, 0.14, 0.08] },
      ],
    });
    const g = this.tree.group;
    g.position.set(x0, g0, z0);
    g.rotation.y = yaw;
    scene.add(g);
    g.updateMatrixWorld(true);
    colliders.addCircle(x0, z0, 0.7, 'trunk');
    const toWorld = (lx, ly, lz) => new THREE.Vector3(lx, ly, lz).applyMatrix4(g.matrixWorld);
    this.seat = toWorld(3.0, LY + 0.05 + 0.27, 0.22);      // top of the limb
    this.approach = toWorld(0.0, 0, 1.6); this.approach.y = terrain.height(this.approach.x, this.approach.z);
    // legs over the side of the limb (local +z), turned a little toward the open water (local +x)
    this.facing = yaw + 0.45;
    this.perches = [toWorld(4.6, LY + 0.25 + 0.21, 0.2), toWorld(5.9, LY + 0.7 + 0.15, 0), toWorld(1.6, LY - 0.05 + 0.33, 0.1)];
    this.center = toWorld(1.5, 5, 0);
    const f = this.facing, fwd = new THREE.Vector3(Math.sin(f), 0, Math.cos(f)), side = new THREE.Vector3(Math.cos(f), 0, -Math.sin(f));
    this.shot = { pos: this.seat.clone().addScaledVector(fwd, -3.4).addScaledVector(side, -1.4).add(new THREE.Vector3(0, 0.9, 0)), look: this.seat.clone().addScaledVector(fwd, 14).add(new THREE.Vector3(0, -1.2, 0)), fov: 52 };
  }
}
