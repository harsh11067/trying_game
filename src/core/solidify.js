// Nothing solid may be walked through. Most things are given a body by hand where they are made; this goes over what is
// left (long rocks, the limbs and roots of old trees, boulders) once the world stands: each mesh is cut at knee, chest and head
// height over the ground under it, and wherever the cut is not already behind a collider it gets a small one of its own.
import * as THREE from 'three';

const CUTS = [0.5, 0.95, 1.45], CELL = 0.36;
// (rocks that stand in the shallows are measured from the water he would be wading in)
const BED = -1.2;
// roots: [{ root, keep(mesh, material) }]. Returns how many bodies were added.
export function solidify(C, ground, roots, limit = 460) {
  const height = (x, z) => Math.max(BED, ground(x, z)), deep = (x, z) => ground(x, z) < -7;      // (he can swim out to the nearer rocks)
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], M = new THREE.Matrix4(), box = new THREE.Box3(), got = new Map();
  const cut = (geo, mw) => {
    if (!geo.boundingBox) geo.computeBoundingBox(); box.copy(geo.boundingBox).applyMatrix4(mw); const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2, wide = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
    if (Math.hypot(cx, cz) > limit) return; const g0 = height(cx, cz); if (wide < 8 && (deep(cx, cz) || box.max.y < g0 + 0.45 || box.min.y > g0 + 2.6)) return;
    const ix = geo.index, P = geo.attributes.position, nt = (ix ? ix.count : P.count) / 3;
    for (let t = 0; t < nt; t++) {
      for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(P, ix ? ix.getX(t * 3 + k) : t * 3 + k).applyMatrix4(mw);
      const lo = Math.min(v[0].y, v[1].y, v[2].y), hi = Math.max(v[0].y, v[1].y, v[2].y), g = height((v[0].x + v[1].x + v[2].x) / 3, (v[0].z + v[1].z + v[2].z) / 3); if (hi < g + 0.45 || lo > g + 1.5) continue;
      for (const h of CUTS) {
        const y = g + h; if (y < lo || y > hi) continue; let a = null, b = null;
        for (let k = 0; k < 3; k++) { const p = v[k], q = v[(k + 1) % 3]; if ((p.y < y) === (q.y < y)) continue; const u = (y - p.y) / (q.y - p.y), e = [p.x + (q.x - p.x) * u, p.z + (q.z - p.z) * u]; if (a) b = e; else a = e; }
        if (!b) continue; const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.min(24, Math.ceil(L / CELL));
        for (let i = 0; i <= n; i++) {
          const f = n ? i / n : 0.5, x = a[0] + (b[0] - a[0]) * f, z = a[1] + (b[1] - a[1]) * f, k = Math.round(x / CELL) * 73856093 ^ Math.round(z / CELL) * 19349663, o = got.get(k);
          if (o) { o.lo = Math.min(o.lo, h); o.hi = Math.max(o.hi, h); } else got.set(k, { x, z, g, lo: h, hi: h });
        }
      }
    }
  };
  for (const { root, keep } of roots) { if (!root) continue; root.updateMatrixWorld(true); root.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || o.isBatchedMesh || !o.geometry?.attributes?.position) return; const m = [].concat(o.material)[0]; if (m.transparent || m.alphaTest > 0 || m.isMeshDepthMaterial || (keep && !keep(o, m))) return;
    if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); M.premultiply(o.matrixWorld); cut(o.geometry, M); } else cut(o.geometry, o.matrixWorld);
  }); }
  // (all of them measured before any is added, so that one does not hide the next)
  const add = []; for (const o of got.values()) if (C.blockTop(o.x, o.z, 0.1, o.g + (o.lo > 1.2 ? 0.95 : 0.02), 0.3) === -Infinity) add.push(o);
  for (const o of add) { const c = C.addCircle(o.x, o.z, o.lo > 0.6 ? 0.16 : 0.2, 'solid', o.g - 1, o.g + o.hi + (o.hi < 0.6 ? 0.22 : o.hi < 1 ? 0.3 : 0.6)); c.auto = true; }
  return add.length;
}
