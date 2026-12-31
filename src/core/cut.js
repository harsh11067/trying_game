// Cuts a straight-sided hole through finished geometry: every triangle that enters a convex prism is split along its faces and the part
// inside thrown away; positions, normals and UVs along the cut are carried over, so the light and the baked shading do not notice.
import * as THREE from 'three';

// planes: [nx, ny, nz, d], inside where n·p <= d, in the frame that `M` takes the mesh into. Returns how many triangles were touched.
export function cutPrism(mesh, M, planes) {
  const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry, names = Object.keys(g.attributes), P = g.attributes.position, v = new THREE.Vector3(), out = Object.fromEntries(names.map((n) => [n, []])), W = new Float32Array(P.count * 3); let hit = 0;
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); W[i * 3] = v.x; W[i * 3 + 1] = v.y; W[i * 3 + 2] = v.z; }
  const A = names.map((n) => g.attributes[n]), get = (i) => ({ w: [W[i * 3], W[i * 3 + 1], W[i * 3 + 2]], a: A.map((at) => Array.from({ length: at.itemSize }, (_, k) => at.getComponent(i, k))) });
  const mix = (p, q, t) => ({ w: p.w.map((x, k) => x + (q.w[k] - x) * t), a: p.a.map((x, j) => x.map((y, k) => y + (q.a[j][k] - y) * t)) });
  const emit = (poly) => { for (let i = 2; i < poly.length; i++) for (const q of [poly[0], poly[i - 1], poly[i]]) names.forEach((n, j) => out[n].push(...q.a[j])); };
  for (let i = 0; i < P.count; i += 3) {
    const far = planes.some(([x, y, z, d]) => { for (let k = 0; k < 3; k++) if (x * W[(i + k) * 3] + y * W[(i + k) * 3 + 1] + z * W[(i + k) * 3 + 2] < d - 1e-6) return false; return true; });
    if (far) { names.forEach((n, j) => { for (let k = 0; k < 3; k++) for (let c = 0; c < A[j].itemSize; c++) out[n].push(A[j].getComponent(i + k, c)); }); continue; }
    let poly = [get(i), get(i + 1), get(i + 2)]; const kept = [];
    for (const [x, y, z, d] of planes) {
      const o = [], inn = [], D = poly.map((p) => x * p.w[0] + y * p.w[1] + z * p.w[2] - d);
      poly.forEach((p, k) => { const n = (k + 1) % poly.length, a = D[k], b = D[n]; (a > 0 ? o : inn).push(p); if ((a > 0) !== (b > 0)) { const c = mix(p, poly[n], a / (a - b)); o.push(c); inn.push(c); } });
      if (o.length > 2) kept.push(o); poly = inn; if (poly.length < 3) break;
    }
    if (poly.length > 2) { hit++; kept.forEach(emit); } else emit([get(i), get(i + 1), get(i + 2)]);      // (it only touched the prism's neighbourhood: leave it whole)
  }
  if (!hit) return 0;
  const r = new THREE.BufferGeometry(); names.forEach((n, j) => r.setAttribute(n, new THREE.BufferAttribute(new Float32Array(out[n]), A[j].itemSize))); mesh.geometry = r; return hit;
}
// the prism of a doorway: an outline [(side, y)…] going round it, from `near` to `far` along the unit vector (cx, cz) out of the origin (ox, oz)
export function doorway(outline, ox, oz, cx, cz, near, far) {
  const sx = -cz, sz = cx, P = [], mid = outline.reduce((a, p) => [a[0] + p[0] / outline.length, a[1] + p[1] / outline.length], [0, 0]);
  outline.forEach((p, i) => { const q = outline[(i + 1) % outline.length]; let a = q[1] - p[1], b = p[0] - q[0]; const l = Math.hypot(a, b); if (l < 1e-6) return; a /= l; b /= l; let d = a * p[0] + b * p[1]; if (a * mid[0] + b * mid[1] > d) { a = -a; b = -b; d = -d; } P.push([a * sx, b, a * sz, d + a * (sx * ox + sz * oz)]); });
  P.push([cx, 0, cz, far + cx * ox + cz * oz], [-cx, 0, -cz, -near - cx * ox - cz * oz]); return P;
}
