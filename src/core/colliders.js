// What a thing's top is like, by tag: how high it stands over the ground at its middle (m), and whether he can stand on
// it. Anything not listed is as tall as it was given (most walls: endless). Lets him jump over a fence, up on a bale.
const TOPS = {
  bale: [1.16, 'flat'], table: [0.78, 'flat'], stool: [0.46, 'flat'], bucket: [0.36, null], campfire: [0.4, null], logbench: [0.48, 'flat'],
  cart: [0.95, 'flat'], woodpile: [1.0, 'flat'], coal: [0.7, 'dome'], barrel: [0.95, 'flat'], cairn: [1.1, null], marker: [1.0, null], fence: [1.08, null],
  canes: [0, 'flat'], shafts: [0, 'flat'], sack: [0.85, 'dome'], boat: [0, 'flat'], bench: [0, 'flat'], drywall: [0, 'flat'], terrace: [0, 'flat'], crates: [0, 'flat'], crate: [0.6, 'flat'], log: [0, 'flat'], plinth: [0, 'flat'], stump: [0, 'flat'], rock: [0, 'dome'],
};
// round walls and big trunks the camera must not look through from the inside
const OPAQUE = new Set(['cabin', 'barnwall', 'wall', 'trunk', 'chimney', 'store', 'khata', 'tower', 'stack', 'cedar', 'rick']);
// Tiny spatial hash of circle/box colliders + raised walkable surfaces (stairs, decks, dock), and two kinds for round
// buildings: a ring (a round wall, kept out of from inside and from outside, with doorways through it) and a sector
// (a wedge of an annulus to keep out of: the void beside a spiral stair, the low space under it).
export class Colliders {
  constructor(cell = 8) {
    this.cell = cell;
    this.map = new Map();
    this.surfaces = [];
    this.brush = new Map();
  }
  key(i, j) { return i * 73856093 ^ j * 19349663; }
  addCircle(x, z, r, tag = null, minY = -1e9, maxY = 1e9) {
    const c = { type: 'c', x, z, r, tag, minY, maxY };
    this.insert(c, x - r, z - r, x + r, z + r);
    return c;
  }
  // boughs, ferns, a willow's curtain: not a wall, but he has to push through it (r0: clear inside, near a willow's trunk)
  addBrush(x, z, r, kind, r0 = 0) { const o = { x, z, r, kind, r0 }; const m = this.map; this.map = this.brush; this.insert(o, x - r, z - r, x + r, z + r); this.map = m; return o; }
  // how deep in the greenery is this? { k: 0..1, kind, o } or null
  brushAt(x, z) {
    let best = null, k = 0; const c = this.cell, L = this.brush.get(this.key(Math.floor(x / c), Math.floor(z / c))); if (!L) return null;
    for (const o of L) { const d = Math.hypot(x - o.x, z - o.z); if (d > o.r || d < o.r0) continue; const q = Math.min(1, (o.r - d) / (o.r * 0.35)); if (q > k) { k = q; best = o; } }
    return best && { k, kind: best.kind, o: best };
  }
  remove(c) { for (const l of this.map.values()) { const i = l.indexOf(c); if (i >= 0) l.splice(i, 1); } }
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
  // the height of a collider's top above (d = how far from its middle a dome is touched)
  topOf(o, x, z, r = 0) {
    if (o.stand !== 'dome') return o.maxY;
    const d = Math.max(0, Math.hypot(x - o.x, z - o.z) - r) / (o.r || Math.max(o.hx, o.hz));
    return o.base + (o.maxY - o.base) * Math.sqrt(Math.max(0, 1 - 0.8 * Math.min(1, d) ** 2));
  }
  // once the ground is known: give every obstacle its real height, so it can be stepped on, jumped over or stood upon
  settle(height) {
    const seen = new Set();
    for (const arr of this.map.values()) for (const o of arr) {
      if (seen.has(o)) continue; seen.add(o);
      o.cam = OPAQUE.has(o.tag);
      const T = TOPS[o.tag]; if (!T || (o.type !== 'c' && o.type !== 'b')) continue;
      const g = height(o.x, o.z);
      if (o.maxY > 1e8 && T[0]) o.maxY = g + T[0];
      if (o.maxY < 1e8 && T[1]) { o.stand = T[1]; o.base = Math.min(g, o.maxY - 0.05); }
    }
  }
  // is o in the way of feet at height y (he steps up on low tops by himself)
  _clears(o, x, z, r, y, step) { return y < o.minY || (o.stand ? y + step >= this.topOf(o, x, z, r) : y > o.maxY); }
  _touches(o, x, z, r) {
    const dx = x - o.x, dz = z - o.z;
    if (o.type === 'c') return dx * dx + dz * dz < (o.r + r) ** 2;
    if (o.type === 'b') return Math.abs(dx * o.cos - dz * o.sin) < o.hx + r && Math.abs(dx * o.sin + dz * o.cos) < o.hz + r;
    const X = dx * o.cos - dz * o.sin, Y = dx * o.sin + dz * o.cos, d = Math.hypot(X, Y);
    if (o.type === 'r') { const [ri, ro] = o.rad(0); if (d < ri - r || d > ro + r) return false; return !o.doors.some((g) => X * g.c + Y * g.s > 0 && Math.abs(-X * g.s + Y * g.c) < g.half - r * 0.5); }
    return false;
  }
  // the highest thing in the way of a body of radius r standing at (x, z) with feet at y: -Infinity if it is clear
  blockTop(x, z, r, y, step = 0.3) {
    let top = -Infinity;
    for (const o of this.near(x, z)) if (!this._clears(o, x, z, r, y, step) && this._touches(o, x, z, r)) top = Math.max(top, o.type === 'c' || o.type === 'b' ? this.topOf(o, x, z, r) : Infinity);
    return top;
  }
  // look along (dx, dz) for something to jump: { near, far, top } distances to its near and far side, or null
  ahead(x, z, dx, dz, reach, r, y) {
    let hit = null;
    for (let s = 0; s <= reach + 3.2; s += 0.07) {
      const top = this.blockTop(x + dx * s, z + dz * s, r, y, 0.05);
      if (top > -Infinity) { if (!hit) { if (s > reach) return null; hit = { near: s, far: s, top }; } hit.far = s; hit.top = Math.max(hit.top, top); }
      else if (hit && s - hit.far > 0.25) break;
    }
    return hit;
  }
  insert(o, x0, z0, x1, z1) {
    const c = this.cell, m = 0.5;
    for (let i = Math.floor((x0 - m) / c); i <= Math.floor((x1 + m) / c); i++)
      for (let j = Math.floor((z0 - m) / c); j <= Math.floor((z1 + m) / c); j++) {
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
  resolve(p, r, y = 0, step = 0.3) {
    for (let iter = 0; iter < 4; iter++) {
      const x0 = p.x, z0 = p.z;
      {
        const arr = this.near(p.x, p.z);
        for (const o of arr) {
          if (o.type === 'c') {
            if (this._clears(o, p.x, p.z, r, y, step)) continue;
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
            if (this._clears(o, p.x, p.z, r, y, step)) continue;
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
      if (Math.abs(p.x - x0) + Math.abs(p.z - z0) < 1e-5) break;     // settled: nothing pushed him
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
    // the tops of things he has climbed or jumped on to
    for (const o of this.near(x, z)) {
      if (!o.stand || feetY + stepUp < o.base || !this._touches(o, x, z, o.type === 'c' ? 0 : 0.08)) continue;
      const h = this.topOf(o, x, z);
      if (h <= feetY + Math.min(stepUp, 0.36) && h > best) { best = h; hit = o; }
    }
    return { y: best, surface: hit };
  }
}
