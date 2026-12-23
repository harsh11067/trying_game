// Merge many small static meshes that share a material into one mesh per material,
// so a hut made of forty planks costs one draw call instead of forty.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export function batchStatic(root, { keep = () => false } = {}) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const groups = new Map();
  const victims = [];
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || keep(o)) return;
    // skip anything that sits under a kept ancestor
    for (let p = o.parent; p && p !== root; p = p.parent) if (keep(p)) return;
    const g = o.geometry;
    const sig = [o.material.uuid, o.castShadow, o.receiveShadow, Object.keys(g.attributes).sort().join(',')].join('|');
    let list = groups.get(sig);
    if (!list) { list = []; groups.set(sig, list); }
    list.push(o);
    victims.push(o);
  });
  let merged = 0;
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const geos = list.map((o) => {
      const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone());
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      for (const k of Object.keys(g.morphAttributes)) delete g.morphAttributes[k];
      return g;
    });
    const geo = mergeGeometries(geos, false);
    if (!geo) continue;
    geo.computeBoundingSphere(); geo.computeBoundingBox();
    const m = new THREE.Mesh(geo, list[0].material);
    m.castShadow = list[0].castShadow; m.receiveShadow = list[0].receiveShadow;
    m.name = 'batched';
    root.add(m);
    for (const o of list) o.parent.remove(o);
    merged += list.length;
    geos.forEach((g) => g.dispose());
  }
  return merged;
}
