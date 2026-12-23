// The lake's fish: shoals that keep together, keep apart, keep off the bank and the bed, follow a wandering lead, gather under
// a float and burst away from a swimmer or a hull. Every fish looks at every other one, each frame, in a WGSL compute
// shader; the result is read back and drawn by WebGL as one instanced mesh, under the water, so the surface bends and dims
// them like the bed. Without WebGPU a smaller company swims by the same rules in JavaScript (the reference for
// work/ocean_check.mjs).
import * as THREE from 'three';
import { mulberry32, clamp } from '../core/noise.js';
import { LAKE, DOCK, WATER_LEVEL } from '../world/layout.js';

const GW = 96, GH = 48, X0 = LAKE.x - LAKE.rx * 1.15, Z0 = LAKE.z - LAKE.rz * 1.15, SX = LAKE.rx * 2.3, SZ = LAKE.rz * 2.3;
const SCHOOLS = 14, THREATS = 6, PN = 8 + THREATS * 4 + SCHOOLS * 4;

const WGSL = (n) => /* wgsl */`
const N = ${n}u;
struct P { dt: f32, gx: f32, gz: f32, n: f32, x0: f32, z0: f32, sx: f32, sz: f32, threat: array<vec4f, ${THREATS}>, goal: array<vec4f, ${SCHOOLS}> };
struct F { p: vec4f, v: vec4f };                     // place and tail phase; speed and fright
@group(0) @binding(0) var<uniform> u: P;
@group(0) @binding(1) var<storage, read> bed: array<f32>;
@group(0) @binding(2) var<storage, read> kin: array<vec4f>;      // school, length, own pace, seed
@group(0) @binding(3) var<storage, read> a: array<F>;
@group(0) @binding(4) var<storage, read_write> b: array<F>;
fn deep(x: f32, z: f32) -> f32 {
  let g = clamp(vec2f((x - u.x0) / u.sx, (z - u.z0) / u.sz), vec2f(0.0), vec2f(0.9999)) * vec2f(u.gx - 1.0, u.gz - 1.0);
  let i = floor(g); let f = g - i; let q = u32(i.y) * u32(u.gx) + u32(i.x); let w = u32(u.gx);
  return mix(mix(bed[q], bed[q + 1u], f.x), mix(bed[q + w], bed[q + w + 1u], f.x), f.y);
}
@compute @workgroup_size(64) fn swim(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i >= N) { return; }
  let me = a[i]; let k = kin[i]; let p = me.p.xyz; let v = me.v.xyz;
  var sep = vec3f(0.0); var ali = vec3f(0.0); var coh = vec3f(0.0); var c = 0.0; var alarm = 0.0;
  for (var j = 0u; j < N; j++) {
    if (j == i) { continue; }
    let d = a[j].p.xyz - p; let d2 = dot(d, d) + 1e-5; let room = (k.y + kin[j].y) * 0.75;
    if (d2 < room * room) { sep -= d / d2 * (1.0 - sqrt(d2) / room); }
    if (kin[j].x == k.x && d2 < 9.0) { ali += a[j].v.xyz; coh += a[j].p.xyz; c += 1.0; if (d2 < 1.5) { alarm = max(alarm, a[j].v.w); } }
  }
  var f = sep * 0.22;
  if (c > 0.0) { f += (ali / c - v) * 1.1 + (coh / c - p) * 0.35; }
  let g = u.goal[u32(k.x)]; let to = g.xy - p.xz; let l = length(to) + 1e-4; f += vec3f(to.x, 0.0, to.y) / l * min(1.0, l * 0.3) * g.z;
  var fright = max(me.v.w * exp(-u.dt * 0.7), alarm * 0.85 - 0.12);
  for (var t = 0u; t < ${THREATS}u; t++) {
    let w = u.threat[t]; let d = p.xz - w.xy; let r = length(d) + 1e-4;
    if (r < w.z) { let s = 1.0 - r / w.z; f += vec3f(d.x, -0.4, d.y) / r * s * 14.0 * w.w; fright = max(fright, min(1.0, s * 2.0) * w.w); }
  }
  let h = deep(p.x, p.z); let e = vec2f(deep(p.x + 1.5, p.z) - deep(p.x - 1.5, p.z), deep(p.x, p.z + 1.5) - deep(p.x, p.z - 1.5));
  let shy = max(0.0, 0.95 - h); f += vec3f(e.x, 0.0, e.y) / (length(e) + 1e-3) * shy * 6.0;
  let lie = -clamp(h * (0.3 + 0.3 * k.w), 0.22 + k.y * 0.3, max(0.25, h - 0.12 - k.y * 0.2)); f.y += (lie - p.y) * 1.6 - v.y * 1.8;
  var nv = v + f * u.dt; let pace = k.z * (1.0 + fright * 5.0); let s = length(nv) + 1e-5;
  nv *= mix(1.0, clamp(s, pace * 0.6, pace * 1.35) / s, min(1.0, u.dt * 5.0)); nv.y = clamp(nv.y, -0.5, 0.5);
  var np = p + nv * u.dt; np.y = clamp(np.y, -max(0.2, deep(np.x, np.z) - 0.08), -0.12);
  b[i] = F(vec4f(np, me.p.w + u.dt * (3.0 + 11.0 * length(nv) / (0.4 + k.y))), vec4f(nv, fright));
}`;

function stepJs(n, u, bed, kin, a, b) {
  const dt = u[0], deep = (x, z) => {
    const gx = clamp((x - X0) / SX, 0, 0.9999) * (GW - 1), gz = clamp((z - Z0) / SZ, 0, 0.9999) * (GH - 1), i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, q = j * GW + i;
    return (bed[q] * (1 - fx) + bed[q + 1] * fx) * (1 - fz) + (bed[q + GW] * (1 - fx) + bed[q + GW + 1] * fx) * fz;
  };
  for (let i = 0; i < n; i++) {
    const o = i * 8, m = i * 4, px = a[o], py = a[o + 1], pz = a[o + 2], vx = a[o + 4], vy = a[o + 5], vz = a[o + 6], sc = kin[m], len = kin[m + 1];
    let sx = 0, sy = 0, sz = 0, ax = 0, ay = 0, az = 0, cx = 0, cy = 0, cz = 0, c = 0, alarm = 0;
    for (let j = 0; j < n; j++) {
      if (j === i) continue; const w = j * 8, dx = a[w] - px, dy = a[w + 1] - py, dz = a[w + 2] - pz, d2 = dx * dx + dy * dy + dz * dz + 1e-5, room = (len + kin[j * 4 + 1]) * 0.75;
      if (d2 < room * room) { const s = (1 - Math.sqrt(d2) / room) / d2; sx -= dx * s; sy -= dy * s; sz -= dz * s; }
      if (kin[j * 4] === sc && d2 < 9) { ax += a[w + 4]; ay += a[w + 5]; az += a[w + 6]; cx += a[w]; cy += a[w + 1]; cz += a[w + 2]; c++; if (d2 < 1.5) alarm = Math.max(alarm, a[w + 7]); }
    }
    let fx = sx * 0.22, fy = sy * 0.22, fz = sz * 0.22;
    if (c) { fx += (ax / c - vx) * 1.1 + (cx / c - px) * 0.35; fy += (ay / c - vy) * 1.1 + (cy / c - py) * 0.35; fz += (az / c - vz) * 1.1 + (cz / c - pz) * 0.35; }
    const g = 8 + THREATS * 4 + sc * 4, tx = u[g] - px, tz = u[g + 1] - pz, l = Math.hypot(tx, tz) + 1e-4, k = Math.min(1, l * 0.3) * u[g + 2] / l; fx += tx * k; fz += tz * k;
    let fright = Math.max(a[o + 7] * Math.exp(-dt * 0.7), alarm * 0.85 - 0.12);
    for (let t = 0; t < THREATS; t++) { const w = 8 + t * 4, dx = px - u[w], dz = pz - u[w + 1], r = Math.hypot(dx, dz) + 1e-4; if (r < u[w + 2]) { const s = 1 - r / u[w + 2], q = s * 14 * u[w + 3] / r; fx += dx * q; fy -= 0.4 * q; fz += dz * q; fright = Math.max(fright, Math.min(1, s * 2) * u[w + 3]); } }
    const h = deep(px, pz), ex = deep(px + 1.5, pz) - deep(px - 1.5, pz), ez = deep(px, pz + 1.5) - deep(px, pz - 1.5), el = Math.max(0, 0.95 - h) * 6 / (Math.hypot(ex, ez) + 1e-3); fx += ex * el; fz += ez * el;
    const lo = 0.22 + len * 0.3, hi = Math.max(0.25, h - 0.12 - len * 0.2), lie = -Math.min(Math.max(h * (0.3 + 0.3 * kin[m + 3]), lo), hi); fy += (lie - py) * 1.6 - vy * 1.8;
    let nx = vx + fx * dt, ny = vy + fy * dt, nz = vz + fz * dt; const pace = kin[m + 2] * (1 + fright * 5), s = Math.hypot(nx, ny, nz) + 1e-5, r = 1 + (clamp(s, pace * 0.6, pace * 1.35) / s - 1) * Math.min(1, dt * 5);
    nx *= r; ny = clamp(ny * r, -0.5, 0.5); nz *= r;
    const X = px + nx * dt, Z = pz + nz * dt;
    b[o] = X; b[o + 1] = clamp(py + ny * dt, -Math.max(0.2, deep(X, Z) - 0.08), -0.12); b[o + 2] = Z; b[o + 3] = a[o + 3] + dt * (3 + 11 * Math.hypot(nx, ny, nz) / (0.4 + len));
    b[o + 4] = nx; b[o + 5] = ny; b[o + 6] = nz; b[o + 7] = fright;
  }
}

class GpuShoal {
  static async create(dev, n, bed, kin, start) {
    const s = new GpuShoal(), U = GPUBufferUsage, mod = dev.createShaderModule({ code: WGSL(n) }), bad = (await mod.getCompilationInfo?.())?.messages.filter((m) => m.type === 'error') || [];
    if (bad.length) throw new Error('shoal WGSL: ' + bad.map((m) => `${m.lineNum}: ${m.message}`).join('; '));
    const buf = (size, usage, data) => { const b = dev.createBuffer({ size, usage }); if (data) dev.queue.writeBuffer(b, 0, data); return b; };
    s.dev = dev; s.n = n; s.uni = buf(PN * 4, U.UNIFORM | U.COPY_DST); s.f = [0, 1].map(() => buf(n * 32, U.STORAGE | U.COPY_SRC | U.COPY_DST, start));
    const B = buf(bed.byteLength, U.STORAGE | U.COPY_DST, bed), K = buf(kin.byteLength, U.STORAGE | U.COPY_DST, kin);
    s.pipe = await dev.createComputePipelineAsync({ layout: 'auto', compute: { module: mod, entryPoint: 'swim' } });
    s.bind = [0, 1].map((i) => dev.createBindGroup({ layout: s.pipe.getBindGroupLayout(0), entries: [s.uni, B, K, s.f[i], s.f[1 - i]].map((buffer, binding) => ({ binding, resource: { buffer } })) }));
    s.ring = Array.from({ length: 3 }, () => ({ b: buf(n * 32, U.MAP_READ | U.COPY_DST), busy: false })); s.turn = 0; dev.lost.then(() => { s.lost = true; });
    return s;
  }
  step(u, take) {
    const slot = this.ring.find((r) => !r.busy); if (!slot || this.lost) return false;
    this.dev.queue.writeBuffer(this.uni, 0, u); const e = this.dev.createCommandEncoder(), c = e.beginComputePass();
    c.setPipeline(this.pipe); c.setBindGroup(0, this.bind[this.turn]); c.dispatchWorkgroups(Math.ceil(this.n / 64)); c.end(); this.turn = 1 - this.turn;
    e.copyBufferToBuffer(this.f[this.turn], 0, slot.b, 0, this.n * 32); this.dev.queue.submit([e.finish()]); slot.busy = true; const seq = this.seq = (this.seq || 0) + 1;
    slot.b.mapAsync(GPUMapMode.READ).then(() => { if (seq > (this.done || 0)) { this.done = seq; take(new Float32Array(slot.b.getMappedRange())); } slot.b.unmap(); slot.busy = false; }).catch(() => { slot.busy = false; });
    return true;
  }
}

// a fish a metre long, nose to +z: a round body flattened from the sides, forked tail, fins
function fishGeometry() {
  const R = 11, S = 8, pos = [], idx = [], prof = [0.012, 0.055, 0.085, 0.105, 0.112, 0.108, 0.094, 0.074, 0.052, 0.032, 0.022];
  for (let i = 0; i < R; i++) for (let k = 0; k < S; k++) { const a = k / S * Math.PI * 2, z = 0.5 - 0.8 * i / (R - 1); pos.push(Math.sin(a) * prof[i] * 0.62, Math.cos(a) * prof[i] * (Math.cos(a) < 0 ? 1.05 : 1), z); }
  for (let i = 0; i < R - 1; i++) for (let k = 0; k < S; k++) { const p = i * S + k, q = i * S + (k + 1) % S; idx.push(p, p + S, q, q, p + S, q + S); }
  const tri = (...v) => { const b = pos.length / 3; for (const p of v) pos.push(...p); for (let i = 2; i < v.length; i++) idx.push(b, b + i - 1, b + i, b, b + i, b + i - 1); };
  tri([0, 0, -0.27], [0, 0.13, -0.5], [0, 0.02, -0.42], [0, -0.13, -0.5]); tri([0, 0.09, 0.14], [0, 0.18, 0.02], [0, 0.12, -0.12], [0, 0.07, -0.1]); tri([0, -0.07, -0.08], [0, -0.14, -0.17], [0, -0.05, -0.18]);
  for (const s of [1, -1]) tri([s * 0.05, -0.04, 0.24], [s * 0.15, -0.1, 0.12], [s * 0.06, -0.06, 0.14]);
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

export class Shoal {
  constructor(app, scene) {
    this.app = app; const rnd = mulberry32(611), n = this.n = 420, lake = app.lake;
    this.bed = new Float32Array(GW * GH); for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) this.bed[j * GW + i] = lake.depthAt(X0 + i / (GW - 1) * SX, Z0 + j / (GH - 1) * SZ);
    const spot = (d = 1.1) => { for (let k = 0; k < 200; k++) { const x = X0 + rnd() * SX, z = Z0 + rnd() * SZ; if (lake.depthAt(x, z) > d && ((x - LAKE.x) / LAKE.rx) ** 2 + ((z - LAKE.z) / LAKE.rz) ** 2 < 0.9) return [x, z]; } return [LAKE.x, LAKE.z]; };
    this.spot = spot; this.kin = new Float32Array(n * 4); this.a = new Float32Array(n * 8); this.b = new Float32Array(n * 8); this.u = new Float32Array(PN); this.u.set([0.016, GW, GH, n, X0, Z0, SX, SZ]);
    // school 0: eighteen old koi that never go far from the dock; the rest roach and perch
    this.goals = Array.from({ length: SCHOOLS }, (_, s) => { const [x, z] = s ? spot() : [DOCK.x - 2.5, DOCK.z - DOCK.len + 4]; return { x, z, t: 5 + rnd() * 20 }; });
    for (let i = 0; i < n; i++) {
      // the first ones make the smaller company, so every school has some of them
      const s = i % 23 === 0 ? 0 : 1 + i % (SCHOOLS - 1), g = this.goals[s], len = s === 0 ? 0.5 + rnd() * 0.3 : s % 3 === 0 ? 0.24 + rnd() * 0.12 : 0.13 + rnd() * 0.08, a = rnd() * 6.28;
      this.kin.set([s, len, s === 0 ? 0.24 : 0.3 + rnd() * 0.12, rnd()], i * 4); this.a.set([g.x + (rnd() - 0.5) * 4, -0.6, g.z + (rnd() - 0.5) * 4, rnd() * 6, Math.sin(a) * 0.3, 0, Math.cos(a) * 0.3, 0], i * 8);
    }
    const geo = fishGeometry(); this.buf = new THREE.InstancedInterleavedBuffer(this.a.slice(), 8); this.buf.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aP', new THREE.InterleavedBufferAttribute(this.buf, 4, 0)); geo.setAttribute('aV', new THREE.InterleavedBufferAttribute(this.buf, 4, 4)); geo.setAttribute('aK', new THREE.InstancedBufferAttribute(this.kin, 4)); geo.instanceCount = 160;
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.15, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aP, aV, aK; varying vec3 vF; varying vec4 vK; mat3 fishM;')
        .replace('#include <beginnormal_vertex>', `
          vec3 fz = normalize(aV.xyz + vec3(1e-4, 0.0, 0.0)), fx = normalize(cross(vec3(0.0, 1.0, 0.0), fz)); fishM = mat3(fx, cross(fz, fx), fz);
          vec3 objectNormal = fishM * normal;`)
        .replace('#include <begin_vertex>', `vF = position; vK = aK;
          vec3 q = position; q.x += sin(aP.w - (0.5 - q.z) * 5.2) * (0.012 + 0.11 * pow(0.5 - q.z, 1.6)) * (0.8 + 0.7 * aV.w);
          vec3 transformed = aP.xyz + fishM * (q * aK.y); transformed.y += ${WATER_LEVEL.toFixed(3)};`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vF; varying vec4 vK; float fh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 4375.5); } float fn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fh(i), fh(i + vec2(1, 0)), f.x), mix(fh(i + vec2(0, 1)), fh(i + vec2(1, 1)), f.x), f.y); }')
        .replace('#include <color_fragment>', `#include <color_fragment>
          { float up = smoothstep(-0.06, 0.07, vF.y); vec3 c;
            if (vK.x < 0.5) { float k = smoothstep(0.42, 0.52, fn(vec2(vF.z * 5.0, vF.x * 9.0) + vK.w * 40.0)); vec3 ink = vK.w < 0.35 ? vec3(0.95, 0.32, 0.05) : vK.w < 0.7 ? vec3(0.8, 0.09, 0.03) : vec3(0.9, 0.55, 0.12); c = mix(vec3(0.92, 0.88, 0.8), ink, k * smoothstep(-0.05, 0.02, vF.y)); }
            else if (mod(vK.x, 3.0) < 0.5) { c = mix(vec3(0.55, 0.52, 0.36), vec3(0.13, 0.17, 0.07), up); c *= 1.0 - 0.5 * smoothstep(0.3, 0.8, sin(vF.z * 38.0)) * step(-0.25, vF.z); if (vF.y < -0.07 || vF.z < -0.32) c = vec3(0.6, 0.16, 0.05); }
            else { c = mix(vec3(0.75, 0.77, 0.76), vec3(0.16, 0.22, 0.24), up); if (vF.y < -0.09 || vF.z < -0.34) c = vec3(0.5, 0.2, 0.12); }
            if (abs(vF.z - 0.41) < 0.013 && abs(vF.y - 0.012) < 0.013) c = vec3(0.01);
            diffuseColor.rgb = c; }`);
    };
    const m = this.mesh = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.name = 'shoal'; scene.add(m);
    this.backend = 'js'; const o = lake.ocean; o?.ready.then(async () => { if (o.gpu && !o.gpu.lost) { this.gpu = await GpuShoal.create(o.gpu.dev, n, this.bed, this.kin, this.a); this.backend = 'webgpu'; geo.instanceCount = n; } }).catch((e) => console.warn(e.message));
  }
  update(dt, env) {
    const { player, camera, boats, activities } = this.app, c = camera.position, far = ((c.x - LAKE.x) / (LAKE.rx + 45)) ** 2 + ((c.z - LAKE.z) / (LAKE.rz + 45)) ** 2 > 1 || env.snowCover > 0.7;
    this.mesh.visible = !far; if (far || !dt) return;
    const u = this.u; u[0] = Math.min(dt, 0.05); let w = 8; u.fill(0, 8, 8 + THREATS * 4);
    const scare = (x, z, r, s) => { if (w < 8 + THREATS * 4) { u[w] = x; u[w + 1] = z; u[w + 2] = r; u[w + 3] = s; w += 4; } };
    const sp = Math.hypot(player.vel.x, player.vel.y); if (player.swimming) scare(player.pos.x, player.pos.z, 2.2 + sp * 1.4, 1); else if (player.inWater) scare(player.pos.x, player.pos.z, 1.6 + sp * 0.5, 0.8);
    for (const b of boats?.list || []) if (b.aboard || Math.abs(b.v) > 0.05) scare(b.x, b.z, 1.9 + Math.abs(b.v) * 1.1, 0.7);
    if (this.scareAt) { scare(this.scareAt.x, this.scareAt.z, 5, 1); if ((this.scareAt.t -= dt) < 0) this.scareAt = null; }
    const lure = activities?.bobber?.visible ? activities.bobber.position : null;
    this.goals.forEach((g, s) => {
      if ((g.t -= dt) < 0) { g.t = 14 + Math.random() * 30; if (s) [g.x, g.z] = this.spot(); else { g.x = DOCK.x + (Math.random() - 0.5) * 9; g.z = DOCK.z - DOCK.len * (0.35 + Math.random() * 0.75); } }
      const near = lure && Math.hypot(lure.x - g.x, lure.z - g.z) < 34, o = 8 + THREATS * 4 + s * 4; u[o] = near ? lure.x : g.x; u[o + 1] = near ? lure.z : g.z; u[o + 2] = near ? 0.5 : 0.16; u[o + 3] = 0;
    });
    if (this.gpu && !this.gpu.lost) { this.gpu.step(u, (d) => { this.buf.array.set(d); this.buf.needsUpdate = true; }); return; }
    stepJs(160, u, this.bed, this.kin, this.a, this.b); [this.a, this.b] = [this.b, this.a]; this.buf.array.set(this.a); this.buf.needsUpdate = true;
  }
}
// the two solvers side by side, from the same start: the largest difference after some steps
export async function compare(shoal, steps = 20) {
  const n = 160, g = await GpuShoal.create(shoal.gpu.dev, n, shoal.bed, shoal.kin.slice(0, n * 4), shoal.a.slice(0, n * 8)); let a = shoal.a.slice(0, n * 8), b = a.slice(), r; const u = shoal.u.slice(); u[0] = 0.02; u[3] = n;
  for (let i = 0; i < steps; i++) { stepJs(n, u, shoal.bed, shoal.kin, a, b); [a, b] = [b, a]; await new Promise((ok) => { if (!g.step(u, (d) => { r = d.slice(); ok(); })) ok(); }); }
  let e = 0, moved = 0; for (let i = 0; i < n * 8; i++) { if (i % 8 === 3) continue; e = Math.max(e, Math.abs(a[i] - r[i])); moved = Math.max(moved, Math.abs(a[i] - shoal.a[i])); } return { err: e, moved, nan: r.some((v) => !Number.isFinite(v)) };
}
export const __test = { stepJs };
