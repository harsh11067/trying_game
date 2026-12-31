// Finding the way. Tap a place on the map and a dotted line runs to it by the way a walker would take: along the roads and
// trails where they help, round the lake, the walls and the steep ground, through gates and doors, over the bridges, up the
// steps; and across the ice when the lake is frozen. The same way is shown on the ground ahead of him as a string of small
// lights. With Auto on he takes it by himself, running, until a move key says otherwise.
//
// Two searches: A* over a two-metre grid of the whole island (built once, a slice at a time, while nothing else is going on),
// and for the first and last few metres, where there are stairs, decks and doorways, a fine one that feels its way as his own
// feet would.
import * as THREE from 'three';
import { WATER_LEVEL, PLAY_CENTER, playLimit, forestDensity } from '../world/layout.js';

const S = 2, N = 400, X0 = PLAY_CENTER.x - (N * S) / 2, Z0 = PLAY_CENTER.z - (N * S) / 2;
const NB = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];      // E, SE, S, SW, W, NW, N, NE; the first four are stored
const RAD = 0.36, V = THREE.Vector3, SPOTS = [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5], [0.85, 0], [-0.85, 0], [0, 0.85], [0, -0.85], [0.6, 0.6], [-0.6, 0.6], [0.6, -0.6], [-0.6, -0.6]];

class Heap {
  constructor() { this.k = []; this.v = []; }
  push(k, v) { const K = this.k, W = this.v; let i = K.length; K.push(k); W.push(v); while (i) { const p = (i - 1) >> 1; if (K[p] <= k) break; K[i] = K[p]; W[i] = W[p]; i = p; } K[i] = k; W[i] = v; }
  pop() { const K = this.k, W = this.v, out = W[0], k = K.pop(), v = W.pop(), n = K.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; W[i] = W[c]; i = c; } K[i] = k; W[i] = v; } return out; }
  get size() { return this.k.length; }
}

export class Routes {
  constructor(app) {
    this.app = app; this.path = null; this.goal = null; this.auto = false; this.len = 0; this.i = 0; this.done = 0; this.built = 0;
    this.H = new Float32Array(N * N); this.C = new Float32Array(N * N); this.E = new Uint8Array(N * N); this.F = new Uint8Array(N * N); this.PX = new Float32Array(N * N); this.PZ = new Float32Array(N * N);   // height, cost, closed edges, kind (0 no way, 1 ground, 2 deep water)
    this.g = new Float32Array(N * N); this.from = new Int32Array(N * N); this.seen = new Uint32Array(N * N); this.shut = new Uint32Array(N * N); this.run = 0;
    this._lights();
  }
  cell(x, z) { const i = Math.floor((x - X0) / S), j = Math.floor((z - Z0) / S); return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i; }
  at(c, out = {}) { out.x = this.PX[c]; out.z = this.PZ[c]; return out; }

  // the ground he would stand on there, coming along at ground level: the land, or a floor, a deck or a bridge over it
  floor(x, z, y = null) { const { terrain, colliders } = this.app, t = terrain.height(x, z), f = y ?? Math.max(t, WATER_LEVEL + 0.55), s = colliders.surfaceHeight(x, z, f, y == null ? (t < WATER_LEVEL ? 2.4 : 0.55) : 0.5).y; return Math.max(t, s); }
  free(x, z, y, r = RAD) { return this.app.colliders.blockTop(x, z, r, y, 0.32) === -Infinity; }

  // one slice of the survey: rows first for the ground, then for the way between neighbours. True when it is finished.
  build(ms = 4) {
    const t0 = performance.now(), { terrain } = this.app;
    while (this.built < N * 2) {
      if (performance.now() - t0 > ms) return false;
      const pass = this.built >= N, j = this.built % N; this.built++;
      for (let i = 0; i < N; i++) {
        const c = j * N + i; let x = X0 + (i + 0.5) * S, z = Z0 + (j + 0.5) * S;
        if (!pass) {
          // the best spot in the square to stand on: its middle, unless something is there (or a narrow deck runs beside it)
          const C = this.app.colliders; if (C.near(x, z).length) { let best = -1, bx = x, bz = z; for (const [ox, oz] of SPOTS) { const px = x + ox, pz = z + oz, h = terrain.height(px, pz), y = this.floor(px, pz); if (!this.free(px, pz, y)) continue; const q = 1 + (y > h + 0.01 ? 1 : 0) - Math.hypot(ox, oz) * 0.2; if (q > best) { best = q; bx = px; bz = pz; } } x = bx; z = bz; }
          this.PX[c] = x; this.PZ[c] = z;
          const y = this.floor(x, z), h = terrain.height(x, z), raised = y > h + 0.01; this.H[c] = y; if (playLimit(x, z)) continue;
          if (y < WATER_LEVEL - 0.42) { this.F[c] = 2; this.C[c] = 1; continue; }
          this.F[c] = raised ? 9 : 1; const wet = y < WATER_LEVEL - 0.03 ? 2.6 : 0, path = raised ? 1 : terrain.pathAt(x, z);
          this.C[c] = (1 + wet + Math.min(1, forestDensity(x, z)) * 0.55) * (1 - 0.42 * Math.min(1, path)) + (raised ? 0 : 0.12);
          if (!this.free(x, z, y)) this.F[c] |= 4;                                    // the middle is taken (a trunk, a post): passable only round it
        } else if (this.F[c]) {
          x = this.PX[c]; z = this.PZ[c];
          for (let k = 0; k < 4; k++) {
            const a = i + NB[k][0], b = j + NB[k][1]; if (a < 0 || a >= N || b >= N) { this.E[c] |= 1 << k; continue; } const d = b * N + a; if (!this.F[d]) { this.E[c] |= 1 << k; continue; }
            const vx = this.PX[d] - x, vz = this.PZ[d] - z, L = Math.hypot(vx, vz), ya = Math.max(this.H[c], WATER_LEVEL - 0.4), yb = Math.max(this.H[d], WATER_LEVEL - 0.4); if (Math.abs(yb - ya) / L > 1.05) { this.E[c] |= 1 << k; continue; }
            // on to a deck or a bridge only where his feet could: no step higher than one of his own, no drop off the side
            if ((this.F[c] | this.F[d]) & 8) { let y = this.H[c], ok = true; const n = Math.ceil(L / 0.25); for (let q = 1; q <= n && ok; q++) { const f = q / n, t = this.floor(x + vx * f, z + vz * f, y); if (t - y > 0.5 || y - t > 0.55 || t < WATER_LEVEL - 0.42) ok = false; y = t; } if (!ok || Math.abs(y - this.H[d]) > 0.4) { this.E[c] |= 1 << k; continue; } }
            if (this.app.colliders.near(x, z).length || this.app.colliders.near(x + vx, z + vz).length) for (let q = 1; q < 7; q++) { const f = q / 7; if (!this.free(x + vx * f, z + vz * f, ya + (yb - ya) * f)) { this.E[c] |= 1 << k; break; } }
          }
        }
      }
    }
    return true;
  }
  get ready() { return this.built >= N * 2; }
  finish() { while (!this.build(50)); }
  open(c, k) { const [dx, dz] = NB[k]; if (k < 4) return !(this.E[c] & (1 << k)); const d = c + dz * N + dx; return d >= 0 && d < N * N && !(this.E[d] & (1 << (k - 4))); }
  can(c) { const f = this.F[c]; if (!f || f & 4) return false; if (f & 2) { const p = this.at(c, this._p ||= {}); return !!this.app.lake.iceAt?.(p.x, p.z); } return true; }

  // A* from cell a towards (gx, gz); ends there, or at the place he can reach that is nearest to it
  coarse(a, gx, gz) {
    const run = ++this.run, { g, from, seen, shut, H, C } = this, heap = new Heap(), gi = (gx - X0) / S - 0.5, gj = (gz - Z0) / S - 0.5;
    const h = (c) => { const dx = Math.abs((c % N) - gi), dz = Math.abs(Math.floor(c / N) - gj); return (Math.max(dx, dz) + 0.414 * Math.min(dx, dz)) * S; };
    g[a] = 0; from[a] = -1; seen[a] = run; heap.push(h(a) * 0.6, a); let best = a, bh = h(a), n = 0;
    while (heap.size && n < 120000) {
      const c = heap.pop(); if (shut[c] === run) continue; shut[c] = run; n++; const hc = h(c); if (hc < bh) { bh = hc; best = c; } if (hc < S * 0.75) { best = c; break; }
      const i = c % N;
      for (let k = 0; k < 8; k++) {
        const [dx, dz] = NB[k], a2 = i + dx, d = c + dz * N + dx; if (a2 < 0 || a2 >= N || d < 0 || d >= N * N || shut[d] === run || !this.open(c, k) || !this.can(d)) continue;
        const L = (dx && dz ? 1.414 : 1) * S, up = Math.abs(H[d] - H[c]) / L, w = g[c] + L * ((C[c] + C[d]) / 2 + (up > 0.18 ? (up - 0.18) * 5.5 : 0));
        if (seen[d] !== run || w < g[d]) { g[d] = w; from[d] = c; seen[d] = run; heap.push(w + h(d) * 0.6, d); }
      }
    }
    const out = []; for (let c = best; c >= 0; c = from[c]) { const p = this.at(c); out.push(new V(p.x, H[c], p.z)); } out.reverse(); out.near = bh; return out;
  }
  // a short search with his own feet: from p (with its height) until ok(x, y, z), or as near `to` as it gets. Steps of 0.32 m.
  fine(p, to, ok, reach = 26, max = 26000) {
    const st = 0.32, heap = new Heap(), key = (i, j, y) => `${i},${j},${Math.round(y * 1.6)}`, nodes = [{ i: 0, j: 0, y: p.y, g: 0, from: -1 }], best = new Map([[key(0, 0, p.y), 0]]); heap.push(0, 0); let n = 0;
    const est = (x, y, z) => (to ? Math.hypot(to.x - x, to.z - z, (to.y ?? y) - y) : 0);
    while (heap.size && n++ < max) {
      const id = heap.pop(), a = nodes[id]; if (a.shut) continue; a.shut = true; const x = p.x + a.i * st, z = p.z + a.j * st;
      if (ok(x, a.y, z)) { const out = []; for (let q = a; q; q = nodes[q.from]) out.push(new V(p.x + q.i * st, q.y, p.z + q.j * st)); return out.reverse(); }
      for (const [dx, dz] of NB) {
        const i = a.i + dx, j = a.j + dz, nx = p.x + i * st, nz = p.z + j * st; if (Math.hypot(nx - p.x, nz - p.z) > reach) continue;
        const y = this.floor(nx, nz, a.y); if (y < a.y - 0.62 || y < WATER_LEVEL - 0.42 || y - a.y > 0.55) continue;
        const k = key(i, j, y), w = a.g + st * (dx && dz ? 1.414 : 1) + Math.abs(y - a.y) * 0.3, old = best.get(k); if (old !== undefined && old <= w) continue;
        if (!this.free(nx, nz, y, 0.31) || !this.free((x + nx) / 2, (z + nz) / 2, Math.max(y, a.y), 0.31)) continue;
        best.set(k, w); nodes.push({ i, j, y, g: w, from: id }); heap.push(w + est(nx, y, nz), nodes.length - 1);
      }
    }
    return null;
  }

  // the way from where he is to (x, z), or to a thing with a height of its own (a door up on a deck). { path, len, short }
  find(to) {
    this.finish(); const { player, terrain } = this.app, p = player.pos; let head = [p.clone()], start = p;
    // down from a deck, out of a house: first to the open ground
    const low = (x, y, z) => Math.abs(y - terrain.height(x, z)) < 0.25 && this._cellFor(x, y, z) >= 0;
    if (!player.swimming && this._cellFor(p.x, p.y, p.z) < 0) {
      if (to.y != null) { const all = this.fine(p, to, (x, y, z) => Math.hypot(x - to.x, z - to.z) < 0.5 && Math.abs(y - to.y) < 0.5, 14, 9000); if (all) return this._finish(all, to); }
      const out = this.fine(p, null, low); if (!out) return null; head = out; start = out[out.length - 1];
    }
    const c = this._cellFor(start.x, start.y, start.z, player.swimming ? 26 : 7); if (c < 0) return null;
    const mid = this.coarse(c, to.x, to.z), end = mid[mid.length - 1]; let tail = [], short = mid.near > 3.5 ? mid.near : 0;
    if (mid.near > 0.4 || (to.y != null && Math.abs(to.y - end.y) > 0.6)) {
      const D = Math.hypot(to.x - end.x, to.z - end.z), f = D < 24 ? this.fine(end, to, (x, y, z) => Math.hypot(x - to.x, z - to.z) < 0.45 && (to.y == null || Math.abs(y - to.y) < 0.6), D + 9, 16000) : null; if (f) { tail = f; short = 0; }
    }
    return this._finish([...head, ...this._pull(mid), ...tail], to, short);
  }
  _cellFor(x, y, z, r = 2.4) {
    let best = -1, bd = 1e9; const m = Math.ceil(r / S);
    for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) { const c = this.cell(x + i * S, z + j * S); if (c < 0 || !this.can(c)) continue; const q = this.at(c, {}), d = Math.hypot(q.x - x, q.z - z); if (d > r || d >= bd || (r < 10 && Math.abs(this.H[c] - y) > 0.9)) continue; if (r < 10 && !this._clear(new V(x, y, z), new V(q.x, this.H[c], q.z))) continue; bd = d; best = c; }
    return best;
  }
  // may he go straight from a to b?
  _clear(a, b) { const L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(L / 0.3)); let y = a.y; for (let i = 1; i <= n; i++) { const f = i / n, x = a.x + (b.x - a.x) * f, z = a.z + (b.z - a.z) * f, was = y; y = this.floor(x, z, was); if (Math.abs(y - was) > 0.55) return false; if (y < WATER_LEVEL - 0.42 && !this.app.lake.iceAt?.(x, z)) return false; if (!this.free(x, z, Math.max(y, WATER_LEVEL - 0.4))) return false; } return true; }
  // pull the string tight where the straight way is as good (it leaves neither the road nor the easy ground)
  _pull(P) {
    if (P.length < 3) return P; const cost = (a, b) => { const L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(L / 1.4)); let s = 0, py = null; for (let i = 0; i <= n; i++) { const f = i / n, c = this.cell(a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f); if (c < 0) return 1e9; const y = this.H[c], up = py == null ? 0 : Math.abs(y - py) / (L / n + 0.01); py = y; s += this.C[c] + (up > 0.25 ? (up - 0.25) * 4 : 0); } return (s / (n + 1)) * L; };
    const out = [P[0]]; let i = 0;
    while (i < P.length - 1) { let j = i + 1, run = cost(P[i], P[i + 1]), good = j; for (let k = i + 2; k < Math.min(P.length, i + 16); k++) { run += cost(P[k - 1], P[k]); if (cost(P[i], P[k]) <= run * 1.015 && this._clear(P[i], P[k])) good = k; } j = good; out.push(P[j]); i = j; }
    return out;
  }
  // evenly spaced and with the corners rounded off, wherever that leaves it clear
  _finish(P, to, short = 0) {
    let Q = P.filter((p, i) => !i || p.distanceTo(P[i - 1]) > 0.05);
    for (let r = 0; r < 2; r++) { const R = [Q[0]]; for (let i = 1; i < Q.length - 1; i++) { const a = Q[i - 1], b = Q[i], c = Q[i + 1], la = a.distanceTo(b), lc = c.distanceTo(b), t = Math.min(0.32, 1.5 / Math.max(la, lc)), u = b.clone().lerp(a, t), v = b.clone().lerp(c, t); const m = u.clone().add(v).multiplyScalar(0.5); if (la > 0.5 && lc > 0.5 && this.free(u.x, u.z, u.y) && this.free(v.x, v.z, v.y) && this.free(m.x, m.z, m.y)) R.push(u, v); else R.push(b); } R.push(Q[Q.length - 1]); Q = R; }
    const out = [Q[0].clone()]; let left = 0.7; for (let i = 1; i < Q.length; i++) { const a = Q[i - 1], b = Q[i]; let L = Math.hypot(b.x - a.x, b.z - a.z), s = left; while (s <= L) { const p = a.clone().lerp(b, s / L); out.push(p); s += 0.7; } left = s - L; } const e = Q[Q.length - 1]; if (out[out.length - 1].distanceTo(e) > 0.2) out.push(e.clone());
    let len = 0; for (let i = 0; i < out.length; i++) { const p = out[i], was = i ? out[i - 1] : p; if (i) len += Math.hypot(p.x - was.x, p.z - was.z); p.d = len; const y = this.floor(p.x, p.z, was.y); p.y = Math.abs(y - was.y) < 1.3 || Math.abs(y - p.y) < 1 ? y : p.y; }     // feet first: the height he would walk on, coming from the point before
    return { path: out, len, short, to };
  }

  // ---------------------------------------------------------------- the chosen way
  set(to) {
    const r = this.find(to); if (!r || r.path.length < 2) { this.clear(); return null; }
    this.path = r.path; this.goal = to; this.len = r.len; this.short = r.short; this.i = 0; this.auto = false; this.stuck = 0; this.onChange?.(); return r;
  }
  clear() { this._let(); this.path = this.goal = null; this.auto = false; this.onChange?.(); }
  _let() { if (this.mine) { this.app.player.auto = null; this.mine = false; } }
  go(on = true) { if (!this.path) return; this.auto = on; if (!on) this._let(); this.slowed = 0; this.stuck = 0; this.last = null; this.onChange?.(); }
  get left() { if (!this.path) return 0; const p = this.path[Math.min(this.i, this.path.length - 1)]; return this.len - p.d; }

  update(dt, input) {
    if (!this.ready && this.app.mode === 'play') this.build(1.2);
    this._draw(dt); if (!this.path) return; const { player, activities } = this.app, p = player.pos, P = this.path;
    // how far along he is: the nearest point a little either way of where he was
    let b = this.i, bd = 1e9; for (let k = Math.max(0, this.i - 6); k < Math.min(P.length, this.i + 26); k++) { const d = Math.hypot(P[k].x - p.x, P[k].z - p.z) + Math.abs(P[k].y - p.y) * 0.3 + Math.abs(k - this.i) * 0.004; if (d < bd) { bd = d; b = k; } } this.i = b; this.off = bd;
    if (this.left < 0.9 && bd < 1.3) { const g = this.goal, was = this.auto; this.clear(); if (was) player.vel.multiplyScalar(0.5); this.onArrive?.(g, was); return; }
    // wandered off it: look again from here (not more than once a second or so)
    if (bd > (this.auto ? 5 : 14) && (this.again = (this.again || 0) - dt) < 0) { this.again = 1.6; const a = this.auto; if (this.set(this.goal)) this.auto = a; else return; }
    if (!this.auto) return;
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown'].some((k) => input.down(k)) || input.hit('escape')) { this.go(false); this.onTake?.(); return; }
    if (activities.active || player.locked) { this._let(); return; }
    // steer for a point ahead on the line, nearer when he is slow; ease off for bends, steep ground, doorways and the end
    const v = player.vel.length(), ahead = Math.min(P.length - 1, b + Math.max(1, Math.round((0.75 + v * 0.42) / 0.7))), q = P[ahead], dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1;
    const far = P[Math.min(P.length - 1, b + 7)], a1 = Math.atan2(dx, dz), a2 = Math.atan2(far.x - q.x, far.z - q.z), bend = ahead < P.length - 3 ? Math.abs(Math.atan2(Math.sin(a2 - a1), Math.cos(a2 - a1))) : 0, hill = Math.abs(far.y - p.y) / Math.max(1, Math.hypot(far.x - p.x, far.z - p.z));
    const narrow = player.indoors || player.surface, want = this.left < 3.4 ? 1.5 : narrow ? 1.7 : bend > 1.1 ? 2.1 : hill > 0.42 ? 2.6 : bend > 0.55 ? 3.6 : 5.1; this.pace = (this.pace ?? 1.5) + (want - (this.pace ?? 1.5)) * Math.min(1, dt * (want < this.pace ? 5 : 1.8));
    player.auto = { dx: dx / d, dz: dz / d, speed: this.pace }; this.mine = true;
    // held up: hop over it if it can be hopped over, else look for another way round
    const e = this.last ||= { x: p.x, z: p.z, t: 0 }; e.t += dt; if (e.t > 0.7) { const moved = Math.hypot(p.x - e.x, p.z - e.z); e.x = p.x; e.z = p.z; e.t = 0; this.stuck = moved < 0.35 ? this.stuck + 1 : 0; if (this.stuck === 1) player.jump(); else if (this.stuck > 2) { const c = this.cell(q.x, q.z); if (c >= 0) this.C[c] += 6; this.stuck = 0; const g = this.goal; if (this.set(g)) this.auto = true; } }
  }

  // ---------------------------------------------------------------- the lights along it
  _lights() {
    const n = this.n = 46, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(n), 1));
    const m = this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.NormalBlending, uniforms: { uT: { value: 0 }, uK: { value: 0 }, uH: { value: 700 }, uDay: { value: 1 } },
      vertexShader: 'attribute float aK; varying float vK; uniform float uH, uK; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; vK = aK * uK * smoothstep(1.2, 3.2, -p.z); gl_PointSize = clamp(uH * 0.3 / -p.z, 3.0, 64.0); }',
      fragmentShader: 'varying float vK; uniform float uDay; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0 || vK < 0.004) discard; float c = smoothstep(0.34, 0.2, r), h = pow(1.0 - r, 2.6) * 0.5; vec3 col = mix(vec3(1.0, 0.62, 0.26), vec3(1.0, 0.93, 0.76), c); gl_FragColor = vec4(col * mix(1.15, 1.0, uDay) * (1.0 + 0.25 * c), (c * 0.92 + h) * vK); \n#include <colorspace_fragment>\n }' });
    this.pts = new THREE.Points(g, m); this.pts.name = 'route-lights'; this.pts.frustumCulled = false; this.pts.renderOrder = 6; this.pts.visible = true; g.setDrawRange(0, 0); this.app.scene.add(this.pts);
  }
  _draw(dt) {
    const m = this.mat, on = this.path && this.app.mode === 'play' ? 1 : 0, u = m.uniforms; u.uK.value += (on - u.uK.value) * Math.min(1, dt * 4); u.uT.value += dt; const g = this.pts.geometry; if (!on) { if (u.uK.value < 0.01) g.setDrawRange(0, 0); return; }
    u.uH.value = this.app.renderer.domElement.height; u.uDay.value = 1 - (this.app.env.lampFactor || 0);
    // every other metre and a half along the way from just ahead of him, bobbing a little, fading in and out at the ends
    const P = this.path, a = g.attributes.position.array, k = g.attributes.aK.array, st = 2, i0 = Math.ceil((this.i + 2) / st) * st; let n = 0;
    for (let i = i0; i < P.length && n < this.n; i += st, n++) { const p = P[i], t = u.uT.value, near = (i - this.i) / (this.n * st); a[n * 3] = p.x; a[n * 3 + 1] = Math.max(p.y, this.app.env ? -0.02 : 0) + 0.3 + 0.05 * Math.sin(t * 1.7 + i * 0.7); a[n * 3 + 2] = p.z; k[n] = (1 - near * near) * (0.62 + 0.38 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.6 - i * 0.42), 3)); }
    g.attributes.position.needsUpdate = g.attributes.aK.needsUpdate = true; g.setDrawRange(0, n);
  }
}
