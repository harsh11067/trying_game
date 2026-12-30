// Split logs stacked under the eaves for the winter, and a few old casks (the user's packs: work/new_pack.mjs).
import * as THREE from 'three';
const V = THREE.Vector3;

export function placeWood(app, firewood, barrel) {
  const { scene, terrain: T, colliders: C } = app, group = app.woodpile = new THREE.Group(); scene.add(group); const put = (src, spots, tag) => {
    src.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(src), c = box.getCenter(new V()), d = box.getSize(new V());
    src.traverse((o) => { if (!o.isMesh) return; const im = new THREE.InstancedMesh(o.geometry, o.material, spots.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ');
      spots.forEach((s, i) => { q.setFromEuler(e.set(s.tilt || 0, s.yaw || 0, 0)); m.compose(new V(s.x, s.y ?? T.height(s.x, s.z) - 0.03, s.z), q, new V(1, 1, 1).multiplyScalar(s.k)); m.multiply(new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z)).multiply(o.matrixWorld); im.setMatrixAt(i, m); });
      im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); im.name = tag; group.add(im); });
    return d;
  };
  if (firewood) {
    const L = 27.6, piles = []; const pile = (x, z, yaw, len, rows, ox = 0) => { const k = len / L, y0 = Math.min(T.height(x, z), T.height(x + Math.sin(yaw) * len / 2, z + Math.cos(yaw) * len / 2), T.height(x - Math.sin(yaw) * len / 2, z - Math.cos(yaw) * len / 2)) - 0.05; for (let r = 0; r < rows; r++) piles.push({ x: x + ox * r, z, y: y0 + r * 8.1 * k * 0.93, yaw: yaw + (r % 2 ? Math.PI : 0) + (r ? 0.015 : 0), k }); const hx = 5.6 * k + 0.02, hz = len / 2; C.addBox(x, z, hx, hz, yaw, 'woodpile', -1e9, y0 + rows * 8.1 * k); };
    pile(90.62, -217.75, 0.115, 2.3, 2); pile(159.98, -69.4, 0, 2.4, 2); pile(159.98, -66.6, 0, 2.4, 1);
    put(firewood, piles, 'woodpile');
  }
  if (barrel) {
    const spots = [{ x: 154.4, z: -58.98, yaw: 0.4, k: 1 }, { x: 155.36, z: -58.9, yaw: 2.1, k: 0.94 }, { x: 90.95, z: -215.75, yaw: 1.1, k: 0.92 }]; put(barrel, spots, 'cask');
    for (const s of spots) C.addCircle(s.x, s.z, 0.37 * s.k, 'cask', -1e9, T.height(s.x, s.z) + 0.9 * s.k);
  }
}
