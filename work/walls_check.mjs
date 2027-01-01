// node work/walls_check.mjs — can he get through anything? On the warm page (see shot.mjs), no rendering, about a minute.
//  1. every collider that is not a surface: run at it from 6 sides at full speed, straight and with jumps, 1.2 s each; he must
//     never end a step with his middle inside something that blocks at his height
//  2. visible walls: after each run, a ray at hip height along the path he took must not pass through a building's mesh
//  3. rocks by the water: wherever he falls among them, he can get out again
//  4. fences, rocks, bales, benches: a running jump gets him over or on top
import { chromium } from 'playwright';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333');
const page = b.contexts().flatMap((c) => c.pages()).find((p) => /debugapp&warm/.test(p.url()));
if (!page) { console.log('no warm page: run shot.mjs first'); process.exit(1); }
await page.waitForFunction(() => window.__ready === true && window.__still === true, null, { timeout: 90000 });
page.on('pageerror', (e) => console.log('pageerror', e.message));
const r = await page.evaluate(async ({ LIMIT, SCALE, MAPS }) => {
  const a = window.__app, p = a.player, C = a.colliders, T = a.terrain, t0 = performance.now(), dt = 1 / 30;
  const all = new Set(); for (const arr of C.map.values()) for (const o of arr) all.add(o);
  const byTag = {}; for (const o of all) (byTag[o.tag || '?'] ||= []).push(o);
  const w = p.w, upd = w.update; w.update = () => {}; const keep = p.pos.clone();        // physics only: the body's pose is not needed
  const quiet = [p.onStep, p.onLand, p.onSplash]; p.onStep = p.onLand = p.onSplash = null;
  const reset = (x, y, z, yaw) => { Object.assign(p, { locked: false, auto: null, vy: 0, air: null, windup: null, surface: null, swimming: false, swimW: 0, yaw }); p.pos.set(x, y, z); p.vel.set(0, 0); };
  const inside = () => { for (const o of C.near(p.pos.x, p.pos.z)) if (!C._clears(o, p.pos.x, p.pos.z, 0, p.pos.y, p.air ? 0.04 : 0.3) && C._touches(o, p.pos.x, p.pos.z, 0)) return o; return null; };
  const out = { colliders: all.size, tags: {}, stuck: [], over: {}, runs: 0 };
  const input = a.input; input.keys.clear();
  const tags = Object.keys(byTag), per = {};
  for (const tag of tags) {
    const list = byTag[tag], n = list.length, want = ['wall', 'cabin', 'fence', 'drywall', 'rock', 'log'].includes(tag) ? 600 : 160;
    let bad = 0, runs = 0, over = 0, tries = 0, on = 0;
    for (let i = 0; i < n; i++) {
      if (performance.now() - t0 > LIMIT) { out.timedOut = tag; break; }
      if (runs >= want) break;
      const o = list[(i * 97) % n];
      const R = (o.r || (o.rad ? o.rad(0)[1] : Math.hypot(o.hx, o.hz)));
      for (let k = 0; k < 6; k++) for (const jump of [false, true]) {
        const an = k * 1.047 + i * 0.37, x = o.x + Math.sin(an) * (Math.min(R, 6) + 1.6), z = o.z + Math.cos(an) * (Math.min(R, 6) + 1.6);
        let y = T.height(x, z); const s = C.surfaceHeight(x, z, o.maxY < 1e8 ? Math.min(o.maxY, (o.minY > -1e8 ? o.minY + 0.6 : y)) : y, 0.6); y = Math.max(y, s.y);
        if (y < o.minY - 0.6 || y > o.maxY || y < -0.6 || C.blockTop(x, z, 0.34, y) > -Infinity || C.surfaceHeight(x, z, y + 1.4, 0).y > y + 0.35) continue;      // (not from under a floor)
        reset(x, y, z, an + Math.PI); const dx = -Math.sin(an), dz = -Math.cos(an); runs++;
        let hit = null, held = 0, landed = false;
        for (let f = 0; f < 38; f++) {
          p.auto = { dx, dz, speed: 5.4 };
          if (jump && f === 5) p.jump();
          p.update(dt, input, 0, 0, {});
          const h = inside(), deep = h && (h.type !== 'c' || h.r - Math.hypot(p.pos.x - h.x, p.pos.z - h.z) > Math.max(0.05, h.r * 0.03)); held = deep ? held + 1 : 0; if (held > 2) { hit = h; break; }      // (a graze of one or two frames, as he drops off a ledge on to a stone, is pushed out again)
          if (!p.air && p.surface === o.tag) landed = true;
        }
        if (hit) { bad++; if (out.stuck.length < 14) out.stuck.push([tag, 'in', hit.tag, jump ? 'jump' : 'run', p.pos.x.toFixed(1), p.pos.y.toFixed(1), p.pos.z.toFixed(1), 'from', x.toFixed(1), z.toFixed(1)].join(' ')); }
        if (jump) { tries++; const side = (p.pos.x - o.x) * dx + (p.pos.z - o.z) * dz; if (landed) on++; else if (side > 0.3) over++; }
      }
    }
    if (runs) out.tags[tag] = { n: list.length, runs, bad, ...(tries ? { jumped: `${over} over, ${on} on, of ${tries}` } : {}) };
    out.runs += runs;
    await new Promise((r) => setTimeout(r, 0));
  }
  // ---- 2. random walks about every building, with rays at knee and chest height along his way against what can be seen
  const THREE = a.THREE, V = THREE.Vector3, ray = new THREE.Raycaster(), solid = [], skip = /grass|flower|leaf|leaves|foliage|canopy|smoke|glass|flame|glow|plume|fern|water|cloth|curtain|rope|vine|beam|halo|ivy|sail|steam|dust|web|petal|reed|cattail|willow|card|plants|door|LD_|mixamo|one-shadow/i;
  a.scene.updateMatrixWorld(true);
  a.scene.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.geometry?.attributes.position) return;
    let q = o, vis = true, nm = ''; while (q) { nm += '/' + q.name; q = q.parent; }
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (skip.test(nm + m.name) || m.transparent || m.isShaderMaterial || o === a.terrain.mesh || /terrain|player|wanderer|animal|sky|mountain/i.test(nm)) return;
    solid.push(o); o.__path = nm;
  });
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  out.walk = {}; out.through = [];
  const flat = (o, d = 0) => !o || d > 2 ? [] : Object.values(o).flatMap((v) => (v && typeof v === 'object' ? (Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z) ? [v] : flat(v, d + 1)) : []));
  const mid = (tag) => { const l = byTag[tag] || []; return l.length ? { x: l.reduce((q, o) => q + o.x, 0) / l.length, z: l.reduce((q, o) => q + o.z, 0) / l.length } : null; };
  const sites = [];
  const add = (name, at, r, starts, ms) => at && sites.push({ name, x: at.x, z: at.z, r, starts: starts?.length ? starts : null, ms: ms * SCALE * 0.6 });
  add('treehouse', a.treehouse?.spots?.home, 9, flat(a.treehouse?.spots), 5000); add('factory', mid('boiler'), 14, flat(a.factory?.spots), 5000);
  add('lighthouse', { x: -291, z: 245 }, 11, flat(a.lighthouse?.spots), 7000); add('khata', a.khata?.at, 13, flat(a.khata?.spots), 7000);
  add('ridge', mid('terrace'), 7, flat(a.trail?.spots), 2500); add('barn', mid('barnwall'), 11, null, 2000); add('boat', mid('boat'), 6, null, 1500);
  (byTag.cabin || []).forEach((c, i) => add('cabin' + i, c, 5, null, 700));
  for (const S of sites) {
    const near = solid.filter((o) => { const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const c = g.boundingSphere.center.clone().applyMatrix4(o.matrixWorld), k = g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis(); return Math.hypot(c.x - S.x, c.z - S.z) < k + S.r + 3; });
    // the triangles about here, in a grid of half-metre columns
    const G = new Map(), CELL = 0.5, tri = [], v0 = new V(), v1 = new V(), v2 = new V();
    for (const o of near) {
      const P = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : P.count;
      for (let i = 0; i < n; i += 3) {
        v0.fromBufferAttribute(P, ix ? ix.getX(i) : i).applyMatrix4(o.matrixWorld); v1.fromBufferAttribute(P, ix ? ix.getX(i + 1) : i + 1).applyMatrix4(o.matrixWorld); v2.fromBufferAttribute(P, ix ? ix.getX(i + 2) : i + 2).applyMatrix4(o.matrixWorld);
        const x0 = Math.min(v0.x, v1.x, v2.x), x1 = Math.max(v0.x, v1.x, v2.x), z0 = Math.min(v0.z, v1.z, v2.z), z1 = Math.max(v0.z, v1.z, v2.z);
        if (x1 < S.x - S.r - 6 || x0 > S.x + S.r + 6 || z1 < S.z - S.r - 6 || z0 > S.z + S.r + 6) continue;
        const e1 = v1.clone().sub(v0), e2 = v2.clone().sub(v0); if (Math.abs(e1.clone().cross(e2).normalize().y) > 0.8) continue;      // floors and lids are not walls
        const id = tri.length; tri.push([v0.clone(), v1.clone(), v2.clone(), o]);
        for (let a = Math.floor(x0 / CELL); a <= Math.floor(x1 / CELL); a++) for (let b = Math.floor(z0 / CELL); b <= Math.floor(z1 / CELL); b++) { const k = a * 8192 + b; (G.get(k) || G.set(k, []).get(k)).push(id); }
      }
    }
    const cast = (A, D, len) => {
      ray.ray.set(A, D); const seen = new Set(), pt = new V(); let best = null, bd = len;
      for (let t = 0; t <= len + 0.2; t += 0.2) { const u = Math.min(t, len); for (const id of G.get(Math.floor((A.x + D.x * u) / CELL) * 8192 + Math.floor((A.z + D.z * u) / CELL)) || []) { if (seen.has(id)) continue; seen.add(id); const q = tri[id]; if (ray.ray.intersectTriangle(q[0], q[1], q[2], false, pt)) { const d = pt.distanceTo(A); if (d < bd) { bd = d; best = { object: q[3], point: pt.clone() }; } } } }
      return best;
    };
    const pts = []; let rays = 0, hits = 0, t1 = performance.now(), walks = 0;
    while (performance.now() - t1 < S.ms) {
      const an = rnd() * 6.28, q = S.starts && rnd() < 0.6 ? S.starts[Math.floor(rnd() * S.starts.length)] : { x: S.x + Math.sin(an) * (S.r + 2), z: S.z + Math.cos(an) * (S.r + 2) };
      let y = Math.max(T.height(q.x, q.z), 0); if (q.y != null) y = Math.max(y, C.surfaceHeight(q.x, q.z, q.y, 0.6).y); if (C.blockTop(q.x, q.z, 0.33, y) > -Infinity || C.surfaceHeight(q.x, q.z, y + 1.4, 0).y > y + 0.35) continue;
      reset(q.x, y, q.z, 0); walks++;
      let px = q.x, pz = q.z, py = y, was = false, dir = Math.atan2(S.x - q.x, S.z - q.z);
      for (let f = 0; f < 150; f++) {
        if (f % 15 === 0) { dir = rnd() < 0.5 ? Math.atan2(S.x - p.pos.x, S.z - p.pos.z) + (rnd() - 0.5) * 2 : rnd() * 6.28; if (rnd() < 0.35) p.jump(); }
        p.auto = { dx: Math.sin(dir), dz: Math.cos(dir), speed: rnd() < 0.5 ? 5.4 : 2.5 }; p.update(dt, input, 0, 0, {});
        if (f % 3 === 2) {
          const L = Math.hypot(p.pos.x - px, p.pos.z - pz);
          const air = !!p.air || was || p.surface === 'drywall'; was = !!p.air;
          if (L > 0.06 && Math.abs(p.pos.y - py) < 0.5 && !(air && C.blockTop(px, pz, 0.6, py) < py + 1.6 && C.blockTop(px, pz, 0.6, py) > -Infinity)) for (const h of [0.75, 1.3]) {
            const A = new V(px, py + h, pz), D = new V(p.pos.x - px, p.pos.y - py, p.pos.z - pz), len = D.length(); rays++;
            const I = cast(A, D.normalize(), len);
            if (I) { hits++; pts.push(I.point); const id = S.name + ' ' + I.object.__path.replace(/^\/|\/+$/g, '').slice(0, 60) + ' [' + (I.object.material.name || '') + ']'; const e = out.through.find((e) => e.id === id); if (e) { e.n++; if (e.more.length < 3) e.more.push(I.point.toArray().map((v) => +v.toFixed(1)).join('/')); } else out.through.push({ id, n: 1, more: [], at: I.point.toArray().map((v) => +v.toFixed(1)) }); }
          }
          px = p.pos.x; pz = p.pos.z; py = p.pos.y;
        }
      }
    }
    if (MAPS && hits) {      // a plan: meshes cut at the height most hits are at (black), colliders (red), the hits (blue)
      const ys = pts.map((q) => q.y).sort((x, y) => x - y), Y = ys[ys.length >> 1], N = 620, R = S.r + 3, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'), X = (x) => (x - S.x) / R * N / 2 + N / 2, Z = (z) => (z - S.z) / R * N / 2 + N / 2, k = N / 2 / R;
      g.fillStyle = '#fff'; g.fillRect(0, 0, N, N); g.strokeStyle = '#000'; g.lineWidth = 1;
      for (const yy of [Y - 0.25, Y, Y + 0.25]) for (const q of tri) { const P = []; for (let i = 0; i < 3; i++) { const a = q[i], b = q[(i + 1) % 3]; if ((a.y - yy) * (b.y - yy) < 0) { const t = (yy - a.y) / (b.y - a.y); P.push([a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t]); } } if (P.length === 2) { g.beginPath(); g.moveTo(X(P[0][0]), Z(P[0][1])); g.lineTo(X(P[1][0]), Z(P[1][1])); g.stroke(); } }
      g.strokeStyle = 'rgba(230,30,30,.9)';
      for (const o of all) { if (Y - 0.75 > o.maxY || Y < o.minY || Math.hypot(o.x - S.x, o.z - S.z) > R * 1.5) continue; g.save(); g.translate(X(o.x), Z(o.z)); g.beginPath(); if (o.type === 'c') g.arc(0, 0, o.r * k, 0, 7); else if (o.type === 'b') { g.rotate(-Math.atan2(o.sin, o.cos)); g.rect(-o.hx * k, -o.hz * k, 2 * o.hx * k, 2 * o.hz * k); } else if (o.rad) { g.arc(0, 0, o.rad(0)[0] * k, 0, 7); g.moveTo(o.rad(0)[1] * k, 0); g.arc(0, 0, o.rad(0)[1] * k, 0, 7); } g.stroke(); g.restore(); }
      g.fillStyle = 'rgba(20,60,255,.6)'; for (const q of pts) if (Math.abs(q.y - Y) < 2) g.fillRect(X(q.x) - 2, Z(q.z) - 2, 4, 4);
      g.fillStyle = '#000'; g.font = '14px sans-serif'; g.fillText(`${S.name} y=${Y.toFixed(1)}  x ${S.x.toFixed(1)}±${R}  z ${S.z.toFixed(1)}`, 6, 16); (out.maps ||= []).push([S.name, cv.toDataURL('image/png')]);
    }
    out.walk[S.name] = { walks, rays, hits, meshes: near.length }; await new Promise((r) => setTimeout(r, 0));
  }
  // ---- 3. can he be trapped? Falls and runs among the rocks (most by the water, where they stand closest), then tries to leave in every direction
  {
    const L = [...all].filter((o) => o.type === 'c' && /^(rock|log|stump)$/.test(o.tag)), wet = L.filter((o) => T.height(o.x, o.z) < 1.2), dry = L.filter((o) => T.height(o.x, o.z) >= 1.2), t1 = performance.now(), lim = p.onLimit; p.onLimit = null;
    const go = (an, n) => { for (let f = 0; f < n; f++) { p.auto = { dx: Math.sin(an), dz: Math.cos(an), speed: 5.4 }; p.update(dt, input, 0, 0, {}); } }, t = out.trap = { tries: 0, held: [] };
    while (performance.now() - t1 < 15000 * SCALE) {
      const l = rnd() < 0.7 ? wet : dry, o = l[Math.floor(rnd() * l.length)], an = rnd() * 6.283, x = o.x + Math.sin(an) * (o.r + 2), z = o.z + Math.cos(an) * (o.r + 2), y = T.height(x, z); if (C.blockTop(x, z, 0.34, y) > -Infinity) continue;
      p.placeAt(new THREE.Vector3(x, Math.max(y, -1.6) + (rnd() < 0.4 ? rnd() * 4 : 0), z), 0); if (y < -1.3) p.swimming = true; t.tries++; go(an + Math.PI + rnd() - 0.5, 50); if (rnd() < 0.3) { p.jump(); go(an + Math.PI + (rnd() - 0.5) * 2, 30); }
      const q = p.pos.clone(); let far = 0; for (let k = 0; k < 24 && far < 0.5; k++) for (let f = 0; f < 26; f++) { go(k * 0.5236, 1); far = Math.max(far, Math.hypot(p.pos.x - q.x, p.pos.z - q.z)); }
      if (far < 0.5) t.held.push(q.toArray().map((v) => v.toFixed(1)).join('/'));
    }
    p.onLimit = lim;
  }
  w.update = upd; [p.onStep, p.onLand, p.onSplash] = quiet; p.auto = null; reset(keep.x, keep.y, keep.z, 0);
  out.secs = ((performance.now() - t0) / 1000).toFixed(1); return out;
}, { LIMIT: 20000, SCALE: +(process.env.SCALE || 1), MAPS: !!process.env.MAPS });
if (process.env.MAPS) for (const [n, u] of r.maps || []) (await import('node:fs')).writeFileSync(`${process.env.MAPS}/map_${n}.png`, Buffer.from(u.split(',')[1], 'base64'));
console.log(`${r.colliders} colliders, ${r.runs} runs, ${r.secs} s${r.timedOut ? ', stopped at ' + r.timedOut : ''}`);
for (const [t, v] of Object.entries(r.tags)) console.log(v.bad ? 'BAD ' : 'ok  ', t.padEnd(12), `${v.runs} runs of ${v.n}`, v.bad ? `${v.bad} got inside` : '', v.jumped || '');
r.stuck.forEach((s) => console.log('   ', s)); for (const [n, v] of Object.entries(r.walk)) console.log(v.hits ? 'look' : 'ok  ', n.padEnd(14), `${v.walks} walks, ${v.rays} rays, ${v.hits} through ${v.meshes} meshes`);
r.through.sort((a, b) => b.n - a.n).slice(0, 40).forEach((t) => console.log('   ', t.n, t.id, t.at.join('/'), ...t.more));
console.log(r.trap.held.length ? 'BAD ' : 'ok  ', 'trapped'.padEnd(12), `${r.trap.held.length} of ${r.trap.tries} tries among the rocks`, r.trap.held.slice(0, 6).join(' '));
process.exit(Object.values(r.tags).some((v) => v.bad) || r.trap.held.length ? 1 : 0);
