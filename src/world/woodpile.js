// Split logs stacked for the winter between two stakes, under boards held down with stones, and a cedar cask or two for the rain
// (WS_Stack and WS_Cask in work/blender/wayside.py).
import * as THREE from 'three';
import { at } from './craft.js';

// [x, z, turn]: by grandma's wall, and in the yard of the lantern works
const STACKS = [[90.55, -217.75, 0.115], [159.98, -69.5, 0], [160.02, -66.55, 0]], CASKS = [[154.4, -58.98, 0.4, 1], [155.36, -58.9, 2.1, 0.94], [90.95, -215.75, 1.1, 0.92]];
export function placeWood(app, kit) {
  const { scene, terrain: T, colliders: C } = app, group = app.woodpile = new THREE.Group(), items = []; group.name = 'woodpiles'; scene.add(group);
  for (const [x, z, yaw] of STACKS) {
    const s = Math.sin(yaw), c = Math.cos(yaw), y = Math.min(T.height(x, z), T.height(x + s * 1.2, z + c * 1.2), T.height(x - s * 1.2, z - c * 1.2)) - 0.03;
    items.push(['WS_Stack', at(x, y, z, yaw)]); C.addBox(x, z, 0.27, 1.32, yaw, 'woodpile', -1e9, y + 1.24);
  }
  for (const [x, z, yaw, k] of CASKS) { const y = T.height(x, z) - 0.02; items.push(['WS_Cask', at(x, y, z, yaw).scale(new THREE.Vector3(k, k, k))]); C.addCircle(x, z, 0.36 * k, 'cask', -1e9, y + 0.87 * k); }
  kit.join(items, 'winterwood', group, true);
}
