// Tiny spatial hash of circle/box colliders + raised walkable surfaces (stairs, decks, dock), and two kinds for round
// buildings: a ring (a round wall, kept out of from inside and from outside, with doorways through it) and a sector
// (a wedge of an annulus to keep out of: the void beside a spiral stair, the low space under it).
export class Colliders {
  constructor(cell = 8) {
    this.cell = cell;
    this.map = new Map();
    this.surfaces = [];
  }
  key(i, j) { return i * 73856093 ^ j * 19349663; }
  addCircle(x, z, r, tag = null, minY = -1e9, maxY = 1e9) {
    const c = { type: 'c', x, z, r, tag, minY, maxY };
    this.insert(c, x - r, z - r, x + r, z + r);
    return c;
  }
  // oriented box: centre, half sizes, yaw
  addBox(x, z, hx, hz, yaw = 0, tag = null, minY = -1e9, maxY = 1e9) {
    const b = { type: 'b', x, z, hx, hz, cos: Math.cos(yaw), sin: Math.sin(yaw), tag, minY, maxY };
    const r = Math.hypot(hx, hz);
    this.insert(b, x - r, z - r, x + r, z + r);
    return b;
  }
  // a round wall about (x, z): rad(y) → [inner, outer] radius at feet height y; frame (cos, sin) turns world offsets
  // into the wall's own (X, Y), angles measured atan2(Y, X); doors [{ ang, half }]: a gap of half-width half (m)
  addRing(x, z, rad, cos, sin, tag = null, minY = -1e9, maxY = 1e9, doors = []) {
    const o = { type: 'r', x, z, rad, cos, sin, tag, minY, maxY, doors: doors.map((d) => ({ c: Math.cos(d.ang), s: Math.sin(d.ang), half: d.half })) };
    const R = Math.max(...[minY, (minY + maxY) / 2, maxY].filter(Number.isFinite).map((y) => rad(y)[1]), rad(0)[1]) + 0.5;
    this.insert(o, x - R, z - R, x + R, z + R);
    return o;
  }
  // a wedge to keep out of: radii r0..r1, angles mid ± half (same frame as a ring); pad: how far the walker's
  // centre stays from its sides (smaller than his radius where he must pass close by, as at a stair's last tread)
  addSector(x, z, r0, r1, mid, half, cos, sin, tag = null, minY = -1e9, maxY = 1e9, pad = null) {
    const o = { type: 's', x, z, r0, r1, mid, half, cos, sin, tag, minY, maxY, pad };
    this.insert(o, x - r1 - 0.5, z - r1 - 0.5, x + r1 + 0.5, z + r1 + 0.5);
    return o;
  }
  insert(o, x0, z0, x1, z1) {
    const c = this.cell;
    for (let i = Math.floor(x0 / c); i <= Math.floor(x1 / c); i++)
      for (let j = Math.floor(z0 / c); j <= Math.floor(z1 / c); j++) {
        const k = this.key(i, j);
        let arr = this.map.get(k);
        if (!arr) { arr = []; this.map.set(k, arr); }
        arr.push(o);
      }
  }
  // every collider in the cells overlapping a square of half-size rad
  nearby(x, z, rad, out = []) {
    out.length = 0;
    const c = this.cell, seen = new Set();
    for (let i = Math.floor((x - rad) / c); i <= Math.floor((x + rad) / c); i++)
      for (let j = Math.floor((z - rad) / c); j <= Math.floor((z + rad) / c); j++) {
        const arr = this.map.get(this.key(i, j));
        if (arr) for (const o of arr) if (!seen.has(o)) { seen.add(o); out.push(o); }
      }
    return out;
  }
  near(x, z) {
    return this.map.get(this.key(Math.floor(x / this.cell), Math.floor(z / this.cell))) || [];
  }
  // push a circle of radius r at (x,z) out of colliders; y = feet height for boxes with vertical extent
  resolve(p, r, y = 0) {
    for (let iter = 0; iter < 2; iter++) {
      const seen = new Set();
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        const arr = this.map.get(this.key(Math.floor(p.x / this.cell) + di, Math.floor(p.z / this.cell) + dj));
        if (!arr) continue;
        for (const o of arr) {
          if (seen.has(o)) continue; seen.add(o);
          if (o.type === 'c') {
            if (y < o.minY || y > o.maxY) continue;
            const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), m = o.r + r;
            if (d < m && d > 1e-5) { p.x = o.x + (dx / d) * m; p.z = o.z + (dz / d) * m; }
          } else if (o.type === 'r' || o.type === 's') {
            if (y < o.minY || y > o.maxY) continue;
            const dx = p.x - o.x, dz = p.z - o.z;
            let X = dx * o.cos - dz * o.sin, Y = dx * o.sin + dz * o.cos;
            const d = Math.hypot(X, Y);
            if (d < 1e-5) continue;
            if (o.type === 'r') {
              const [ri, ro] = o.rad(y);
              if (d < ri - r || d > ro + r) continue;
              let door = null;
              for (const g of o.doors) { const al = X * g.c + Y * g.s, ac = -X * g.s + Y * g.c; if (al > 0 && Math.abs(ac) < g.half) { door = g; break; } }
              if (door) {
                // in the doorway: kept off its jambs (centred, if the opening is narrower than he is)
                const al = X * door.c + Y * door.s, ac = -X * door.s + Y * door.c, lim = Math.max(0.02, door.half - r);
                if (Math.abs(ac) <= lim) continue;
                const ac2 = Math.sign(ac) * lim; X = al * door.c - ac2 * door.s; Y = al * door.s + ac2 * door.c;
              } else {
                const k = d < (ri + ro) / 2 ? (ri - r) / d : (ro + r) / d;
                X *= k; Y *= k;
              }
            } else {
              const pad = o.pad ?? r;
              if (d < o.r0 - pad || d > o.r1 + pad) continue;
              const a = Math.atan2(Y, X), da = Math.atan2(Math.sin(a - o.mid), Math.cos(a - o.mid)), ex = o.half + Math.asin(Math.min(1, pad / d));
              if (Math.abs(da) >= ex) continue;
              // out by the shortest way: round to the nearer side, or in toward the axis / out past the rim
              const side = (ex - Math.abs(da)) * d, inn = d - (o.r0 - pad), out = o.r1 + pad - d;
              const m = Math.min(side, o.r0 > 0 ? inn : Infinity, out);
              if (m === side) { const na = o.mid + Math.sign(da || 1) * ex; X = d * Math.cos(na); Y = d * Math.sin(na); }
              else { const k = (m === inn ? o.r0 - pad : o.r1 + pad) / d; X *= k; Y *= k; }
            }
            p.x = o.x + X * o.cos + Y * o.sin;
            p.z = o.z - X * o.sin + Y * o.cos;
          } else {
            if (y < o.minY || y > o.maxY) continue;
            // to local
            const dx = p.x - o.x, dz = p.z - o.z;
            const lx = dx * o.cos - dz * o.sin, lz = dx * o.sin + dz * o.cos;
            const ex = o.hx + r, ez = o.hz + r;
            if (Math.abs(lx) < ex && Math.abs(lz) < ez) {
              const px = ex - Math.abs(lx), pz = ez - Math.abs(lz);
              let nx = lx, nz = lz;
              if (px < pz) nx = Math.sign(lx || 1) * ex; else nz = Math.sign(lz || 1) * ez;
              p.x = o.x + nx * o.cos + nz * o.sin;
              p.z = o.z - nx * o.sin + nz * o.cos;
            }
          }
        }
      }
    }
  }

  // Walkable surfaces: oriented rectangles with a height function in local coords.
  // heightFn(lx, lz, top) -> y, where top is the highest the walker can step to (his feet + the step): a spiral
  // stair has a tread at every turn above the same spot, and gives the one he can reach.
  // Rails/edges are handled by adding box colliders separately.
  addSurface(x, z, hx, hz, yaw, heightFn, tag = null) {
    const s = { x, z, hx, hz, cos: Math.cos(yaw), sin: Math.sin(yaw), heightFn, tag };
    this.surfaces.push(s);
    return s;
  }
  surfaceHeight(x, z, feetY, stepUp = 0.55) {
    let best = -Infinity, hit = null;
    for (const s of this.surfaces) {
      const dx = x - s.x, dz = z - s.z;
      const lx = dx * s.cos - dz * s.sin, lz = dx * s.sin + dz * s.cos;
      if (Math.abs(lx) > s.hx || Math.abs(lz) > s.hz) continue;
      const h = s.heightFn(lx, lz, feetY + stepUp);
      if (h <= feetY + stepUp && h > best) { best = h; hit = s; }
    }
    return { y: best, surface: hit };
  }
}
