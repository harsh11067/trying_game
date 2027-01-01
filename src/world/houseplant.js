// A pothos in a pot: a crown of leaves, and stems that spill over the edge of what it stands on and hang, each leaf on its
// own stalk, turned to the light. One mesh, vertex colours.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const DEEP = new THREE.Color('#2f5a26'), FRESH = new THREE.Color('#6f9a3c'), PALE = new THREE.Color('#b9c77e'), STEM = new THREE.Color('#6b7a3a');
// a heart, folded a little along its rib and curled down at the tip
function leafGeo() {
  const NU = 8, NV = 3, pos = [], col = [], idx = [], c = new THREE.Color();
  for (let i = 0; i <= NU; i++) for (let j = -NV; j <= NV; j++) {
    const u = i / NU, v = j / NV, w = 0.47 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.62)), 0.8) * (1 - 0.25 * u), lobe = -0.13 * Math.abs(v) * (1 - u) ** 3;
    pos.push(v * w, 0.12 * Math.abs(v) * w * 2 - 0.34 * u * u + 0.015 * Math.sin(u * 19) * Math.abs(v), u + lobe);
    c.copy(DEEP).lerp(FRESH, 0.25 + 0.35 * Math.abs(v)).lerp(PALE, 0.55 * Math.max(0, 1 - Math.abs(v) * 5) + 0.14 * Math.max(0, Math.sin(u * 31 + v * 9))); col.push(c.r, c.g, c.b);
  }
  const R = 2 * NV + 1; for (let i = 0; i < NU; i++) for (let j = 0; j < 2 * NV; j++) { const a = i * R + j; idx.push(a, a + R, a + 1, a + 1, a + R, a + R + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// at: middle of the soil; out: the way it may spill (unit, level); edge: how far the edge is; drops: how far each stem hangs; side: along the edge
export function pothos({ at, out, edge, drops, r = 0.07, seed = 5 }) {
  let q = seed; const R = () => (q = (q * 16807) % 2147483647) / 2147483647, leaf = leafGeo(), parts = [], V = (...a) => new THREE.Vector3(...a), up = V(0, 1, 0), side = V().crossVectors(up, out), m = new THREE.Matrix4(), tint = new THREE.Color();
  const put = (p, dir, face, s) => {
    const z = dir.clone().normalize(), x = V().crossVectors(face, z).normalize(), y = V().crossVectors(z, x); m.makeBasis(x, y, z).scale(V(s, s, s)).setPosition(p); const g = leaf.clone().applyMatrix4(m), C = g.attributes.color, k = 0.78 + 0.5 * R(), w = R() * 0.3; for (let i = 0; i < C.count; i++) { tint.fromBufferAttribute(C, i).multiplyScalar(k).lerp(FRESH, w * 0.5); C.setXYZ(i, tint.r, tint.g, tint.b); } parts.push(g);
  };
  const stalk = (pts, rad) => { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.max(3, pts.length * (rad > 0.0015 ? 3 : 1)), rad, rad > 0.0015 ? 5 : 3); g.deleteAttribute('uv'); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) STEM.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); parts.push(g); };
  for (let i = 0; i < 17; i++) {
    const a = i * 2.4 + R() * 0.5, e = 0.25 + 0.75 * Math.sqrt(i / 17), d = V(Math.cos(a), 0, Math.sin(a)), p0 = at.clone().addScaledVector(d, r * 0.4 * e), p1 = at.clone().addScaledVector(d, r * (0.5 + 0.75 * e)).addScaledVector(up, 0.085 - 0.05 * e + 0.03 * R());
    stalk([p0, p0.clone().lerp(p1, 0.55).addScaledVector(up, 0.02), p1], 0.0014); put(p1, d.clone().addScaledVector(up, 0.15 - 0.5 * e), up.clone().addScaledVector(d, 0.3), 0.05 + 0.028 * R());
  }
  drops.forEach(([s, drop], k) => {
    const pts = [at.clone().addScaledVector(up, 0.005), at.clone().addScaledVector(out, r * 0.9).addScaledVector(side, s * 0.4).addScaledVector(up, 0.03), at.clone().addScaledVector(out, edge + 0.02).addScaledVector(side, s * 0.8).addScaledVector(up, -0.055)], n = Math.max(2, Math.round(drop / 0.09));
    for (let i = 1; i <= n; i++) pts.push(at.clone().addScaledVector(out, edge + 0.03 + 0.012 * Math.sin(i * 1.7 + k)).addScaledVector(side, s + 0.02 * Math.sin(i * 1.3 + k * 2)).addScaledVector(up, -0.07 - drop * i / n));
    stalk(pts, 0.0019); const c = new THREE.CatmullRomCurve3(pts), L = c.getLength(), N = Math.round(L / 0.046);
    for (let i = 2; i <= N; i++) { const u = i / N, p = c.getPointAt(u), t = c.getTangentAt(u), sg = i % 2 ? 1 : -1, hang = Math.min(1, Math.max(0, -t.y * 1.3)), d = side.clone().multiplyScalar(sg * (0.9 - 0.25 * R())).addScaledVector(t, 0.45).addScaledVector(out, 0.35 + 0.3 * R()).addScaledVector(up, 0.1 * (1 - hang) - 0.25 * hang), b = p.clone().addScaledVector(d.clone().normalize(), 0.014 + 0.008 * R()); stalk([p, p.clone().lerp(b, 0.5).addScaledVector(up, 0.003), b], 0.001); put(b, d, out.clone().multiplyScalar(0.35 + 0.8 * hang).addScaledVector(up, 1 - 0.6 * hang), (0.042 + 0.026 * R()) * (1 - 0.42 * u * u)); }
  });
  const g = mergeGeometries(parts), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide, name: 'pothos' }); mat.userData.noWeather = mat.userData.noAge = true;
  const o = new THREE.Mesh(g, mat); o.name = 'pothos'; o.receiveShadow = true; return o;
}

const noise = (seed) => { let q = seed; return () => (q = (q * 16807) % 2147483647) / 2147483647; };
const paint = (g, c, f) => { for (const k of ['uv']) g.deleteAttribute(k); const n = g.attributes.position.count, a = new Float32Array(n * 3), t = new THREE.Color(), p = g.attributes.position; for (let i = 0; i < n; i++) { t.set(c); f?.(t, p.getX(i), p.getY(i), p.getZ(i)); t.toArray(a, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const tube = (pts, r0, c) => { const thin = r0 < 0.0009, g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), thin ? 2 : pts.length * (r0 > 0.002 ? 3 : 2), r0, thin ? 3 : 5); return paint(g, c); };
const solid = (parts, name, rough = 0.6) => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, side: THREE.DoubleSide, name }); m.userData.noWeather = m.userData.noAge = true; const o = new THREE.Mesh(mergeGeometries(parts.map((g) => (g.index ? g : g.setIndex([...Array(g.attributes.position.count).keys()])))), m); o.name = name; o.receiveShadow = true; return o; };
// turn a small flat thing (lying in xz, growing along +z, its face up) to stand at p, pointing along dir, looking at face
const stand = (g, p, dir, face, s) => { const z = dir.clone().normalize(), x = new THREE.Vector3().crossVectors(face, z).normalize(), y = new THREE.Vector3().crossVectors(z, x); return g.clone().applyMatrix4(new THREE.Matrix4().makeBasis(x, y, z).scale(new THREE.Vector3(s, s, s)).setPosition(p)); };

// the big one on the floor: long blades on arching stalks, a pale rib down each
export function broadleaf({ at, R: rad = 0.31, H = 0.56, n = 19, seed = 11 }) {
  const R = noise(seed), parts = [], V = (...a) => new THREE.Vector3(...a), up = V(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + R() * 0.4, e = Math.sqrt((i + 0.5) / n), d = V(Math.cos(a), 0, Math.sin(a)), side = V().crossVectors(up, d), h = H * (1.02 - 0.52 * e) * (0.88 + 0.24 * R()), L = 0.2 + 0.1 * R(), W = 0.046 + 0.018 * R(), c0 = at.clone().addScaledVector(d, 0.02 + 0.05 * e);
    const arc = new THREE.CubicBezierCurve3(c0, c0.clone().addScaledVector(up, h * 0.6).addScaledVector(d, rad * 0.1 * e), c0.clone().addScaledVector(up, h * 1.02).addScaledVector(d, rad * 0.42 * e + 0.02), c0.clone().addScaledVector(up, h * (1.0 - 0.38 * e)).addScaledVector(d, rad * (0.35 + 0.6 * e))), total = arc.getLength(), u0 = Math.max(0.3, 1 - L / total);
    parts.push(tube([0, 0.25, 0.5, 0.75, 1].map((t) => arc.getPointAt(t * (u0 + 0.03))), 0.0034, '#5c7434'));
    const NU = 14, NV = 4, pos = [], col = [], idx = [], t = new THREE.Color(), dark = new THREE.Color('#23451f').lerp(new THREE.Color('#3c6a2a'), R()), light = new THREE.Color('#8fae58'), roll = (R() - 0.5) * 0.9;
    for (let k = 0; k <= NU; k++) { const u = k / NU, p = arc.getPointAt(u0 + (1 - u0) * u), tg = arc.getTangentAt(u0 + (1 - u0) * u), nn = V().crossVectors(tg, side).normalize(), sd = side.clone().applyAxisAngle(tg, roll), nr = nn.applyAxisAngle(tg, roll), w = W * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, u * 0.985 + 0.015), 0.8)), 0.75);
      for (let j = -NV; j <= NV; j++) { const v = j / NV, q = p.clone().addScaledVector(sd, v * w).addScaledVector(nr, -(0.30 * Math.abs(v) * w) + 0.05 * w * Math.sin(u * 23 + v * 2) * Math.abs(v)); pos.push(q.x, q.y, q.z); t.copy(dark).lerp(light, 0.75 * Math.max(0, 1 - Math.abs(v) * 7) + 0.16 * Math.max(0, Math.sin(u * 46 - Math.abs(v) * 7)) * (1 - Math.abs(v)) + 0.1 * (Math.abs(v) > 0.9 ? 1 : 0)); col.push(t.r, t.g, t.b); } }
    const S = 2 * NV + 1; for (let k = 0; k < NU; k++) for (let j = 0; j < 2 * NV; j++) { const o = k * S + j; idx.push(o, o + 1, o + S, o + 1, o + S + 1, o + S); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); parts.push(g);
  }
  return solid(parts, 'broadleaf', 0.42);
}

// flat little shapes, one unit long: petals round a middle; a maple leaf; a plain small leaf
function flower(petals, wide, c, heart, cup) {
  const g = []; for (let i = 0; i < petals; i++) { const a = i / petals * Math.PI * 2, P = new THREE.PlaneGeometry(wide, 1, 2, wide > 0.6 ? 3 : 4); P.rotateX(-Math.PI / 2); P.translate(0, 0, 0.5); const p = P.attributes.position; for (let k = 0; k < p.count; k++) { const u = p.getZ(k), x = p.getX(k) / wide * 2; p.setXYZ(k, x * wide * 0.5 * Math.pow(Math.sin(Math.PI * Math.min(0.97, 0.12 + 0.78 * u)), 0.6), cup * u * u + 0.14 * x * x * u + 0.01, u * (1 - (Math.abs(x) < 0.2 && u > 0.9 ? 0.12 : 0) - 0.08 * x * x)); } P.rotateY(a); P.computeVertexNormals(); g.push(paint(P, c, (t, x, y, z) => t.lerp(new THREE.Color(heart), 0.75 * Math.max(0, 1 - Math.hypot(x, z) * 2.6)))); }
  return g;
}
const maple = (() => { const s = new THREE.Shape(), pts = []; for (let i = 0; i <= 42; i++) { const a = -Math.PI * 0.93 + i / 42 * Math.PI * 1.86, lob = Math.pow(Math.abs(Math.cos(a * 7 / 3.72)), 2.2), r = (0.3 + 0.7 * lob * (1 - 0.35 * Math.abs(a) / Math.PI)) * (1 + 0.035 * Math.sin(i * 2.9)); pts.push([Math.sin(a) * r, Math.cos(a) * r]); } s.moveTo(0, 0); for (const [x, y] of pts) s.lineTo(x, y); const g = new THREE.ShapeGeometry(s); g.rotateX(Math.PI / 2); g.scale(1, 1, 1); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, -0.22 * (p.getX(i) ** 2 + p.getZ(i) ** 2)); g.computeVertexNormals(); return g; });
const small = () => { const g = new THREE.PlaneGeometry(0.46, 1, 2, 4); g.rotateX(-Math.PI / 2); g.translate(0, 0, 0.5); const p = g.attributes.position; for (let k = 0; k < p.count; k++) { const u = p.getZ(k), x = p.getX(k) / 0.23; p.setXYZ(k, x * 0.23 * Math.pow(Math.sin(Math.PI * Math.min(0.99, 0.03 + 0.96 * u)), 0.8), 0.09 * Math.abs(x) - 0.2 * u * u, u); } g.computeVertexNormals(); return g; };

// what stands in the vase: cherry in spring, white cosmos in summer, maple in autumn, red berries in winter
export function sprays({ at, seed = 3 }) {
  return [0, 1, 2, 3].map((season) => {
    const R = noise(seed + season * 97), V = (...a) => new THREE.Vector3(...a), up = V(0, 1, 0), parts = [], tips = [];
    if (season === 1) {
      for (let i = 0; i < 7; i++) { const a = i * 2.4 + 0.4, h = 0.15 + 0.12 * R(), e = 0.03 + 0.07 * R(), top = at.clone().add(V(Math.cos(a) * e, h, Math.sin(a) * e)), face = up.clone().multiplyScalar(0.75).add(V(Math.cos(a) * 0.8, 0, Math.sin(a) * 0.8)).normalize(); parts.push(tube([at.clone().add(V(Math.cos(a) * 0.006, -0.06, Math.sin(a) * 0.006)), at.clone().add(V(Math.cos(a) * e * 0.3, h * 0.55, Math.sin(a) * e * 0.3)), top], 0.0011, '#5f7a3c'));
        const s = 0.019 + 0.006 * R(), dir = V().crossVectors(face, V(R(), R(), R())).normalize(); for (const g of flower(9, 0.5, i % 3 ? '#f1ede6' : '#e6b9c8', '#cfc49a', 0.1)) parts.push(stand(g, top, dir, face, s)); parts.push(stand(paint(new THREE.SphereGeometry(0.2, 8, 6).scale(1, 0.55, 1), '#d2a02e'), top.clone().addScaledVector(face, 0.0012), dir, face, s));
        for (let k = 0; k < 3; k++) { const q = at.clone().lerp(top, 0.3 + 0.2 * k), b = a + R() * 6; parts.push(paint(stand(small(), q, V(Math.cos(b), 0.7, Math.sin(b)), up, 0.03), '#64883f')); } }
      return solid(parts, 'vase-1');
    }
    const bark = season === 0 ? '#4a3128' : season === 2 ? '#5b3a2a' : '#3f2c24', twig = (p, d, len, r, lv) => {
      const pts = [p]; let q = p.clone(), v = d.clone().normalize(); const n = 5; for (let i = 0; i < n; i++) { if (lv || i) v.add(V((R() - 0.5) * 0.42, 0.10 * (R() - 0.35), (R() - 0.5) * 0.42)).normalize(); q = q.clone().addScaledVector(v, len / n); pts.push(q); tips.push([q, v.clone(), (i + 1) / n, lv]); if (lv < 2 && i > 0 && i < n && R() < (lv ? 0.34 : 0.9)) twig(q, v.clone().add(V((R() - 0.5) * 1.7, 0.25 * R(), (R() - 0.5) * 1.7)), len * (0.42 + 0.2 * R()), r * 0.6, lv + 1); } parts.push(tube(pts, r, bark)); };
    for (const [a, l] of [[0.5, 0.33], [2.9, 0.25]]) twig(at.clone().add(V(0, -0.06, 0)), V(Math.cos(a) * 0.13, 1, Math.sin(a) * 0.13), l, 0.0026, 0);
    for (const [p, v, , lv] of tips) { if (p.y < at.y + 0.05) continue; const n = season === 0 ? (lv ? 3 : 2) : season === 2 ? (lv ? 2 : 1) : lv ? 3 : 1;
      for (let i = 0; i < n; i++) { const o = V(R() - 0.5, R() - 0.35, R() - 0.5).normalize(), b = p.clone().addScaledVector(o, season === 2 ? 0.014 : 0.011 + 0.006 * R()), dir = V().crossVectors(o, V(R(), R(), R())).normalize(); parts.push(tube([p, p.clone().lerp(b, 0.5), b], 0.0006, season === 3 ? '#5a3a2c' : '#7d8a4c'));
        if (season === 0) { if (R() < 0.84) for (const g of flower(5, 0.74, R() < 0.5 ? '#f3d9df' : '#eec3cf', '#c9748c', 0.16)) parts.push(stand(g, b, dir, o, 0.0125 + 0.003 * R())); else parts.push(paint(new THREE.SphereGeometry(0.0042, 6, 4).scale(1, 1.3, 1).translate(b.x, b.y, b.z), '#cf7d95')); }
        else if (season === 2) parts.push(paint(stand(maple(), b, o.clone().add(V(0, -0.5, 0)), up.clone().add(V(R() - 0.5, 0, R() - 0.5)), 0.021 + 0.012 * R()), ['#a8321c', '#c4501f', '#d07a26', '#8f2618'][Math.floor(R() * 4)]));
        else parts.push(paint(new THREE.SphereGeometry(0.0046 + 0.0012 * R(), 7, 5).translate(b.x, b.y, b.z), '#a3161a')); }
      if (season === 0 && lv && R() < 0.4) parts.push(paint(stand(small(), p, v.clone().add(V(R() - 0.5, 0.3, R() - 0.5)), up, 0.018), '#8b9a4c')); if (season === 3 && R() < 0.3) parts.push(paint(stand(small(), p, v.clone().add(V(R() - 0.5, 0, R() - 0.5)), up, 0.03), '#3d5530')); }
    return solid(parts, 'vase-' + season);
  });
}
