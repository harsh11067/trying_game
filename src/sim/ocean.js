// The sea's waves: a spectral (FFT) ocean, solved every frame in WGSL compute shaders on WebGPU.
//
// A wind-sea spectrum (JONSWAP) is split over three square tiles of very different sizes, so long rollers, chop and
// cat's-paws each get their own grid and the repeat never lines up. Each frame the spectrum is moved on in time and
// brought back to space by inverse FFTs, giving for every texel: the sideways and upward displacement, the slope, how
// much the surface is being squeezed (which is what turns a crest white), and foam that builds there and dissolves.
//
// The world is drawn by WebGL, so the result comes back through a mapped buffer (a frame or two late, which nobody can
// see in a wave) and goes into two texture arrays. The same buffer gives the CPU wave heights: a swimmer, a boat and
// the ships ride the very waves that are drawn.
//
// Where WebGPU is missing the same equations run in JavaScript on a smaller grid. That path is also the reference the
// compute shaders are checked against (work/ocean_check.mjs).
import * as THREE from 'three';
import { mulberry32 } from '../core/noise.js';

const G = 9.81, TAU = Math.PI * 2;
export const TILES = [173, 41, 9.7];          // metres, deliberately without a common multiple
export const CHOP = 1.15;                      // how far crests are pulled together
const LOOP = 400;                              // s: every frequency is a multiple of 1/LOOP, so time can wrap exactly
const C = TILES.length;

// ---------------------------------------------------------------- spectrum
function gauss(r) { const u = Math.max(1e-9, r()), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v); }

// h0(k), conj h0(-k) and (kx, kz, 1/k, w) for every tile, N x N each
export function buildSpectrum(N, { wind = 7.5, fetch = 26000, dir = [0.28, -0.96], hs = 0.62 } = {}) {
  const h0 = new Float32Array(N * N * C * 4), wv = new Float32Array(N * N * C * 4);
  const wp = 22 * Math.cbrt((G * G) / (wind * fetch)), alpha = 0.076 * Math.pow((wind * wind) / (fetch * G), 0.22);
  const dl = Math.hypot(dir[0], dir[1]), dx = dir[0] / dl, dz = dir[1] / dl;
  const S = (kx, kz) => {
    const k = Math.hypot(kx, kz), w = Math.sqrt(G * k), sg = w <= wp ? 0.07 : 0.09;
    const r = Math.exp(-((w - wp) ** 2) / (2 * sg * sg * wp * wp));
    const J = (alpha * G * G) / w ** 5 * Math.exp(-1.25 * (wp / w) ** 4) * Math.pow(3.3, r);
    const c = (kx * dx + kz * dz) / k;                      // most of it runs with the wind, a little crosses it
    const spread = (0.86 * Math.pow(Math.max(0, 0.5 + 0.5 * c), 5) * 1.3 + 0.14) / TAU * 1.9;
    const damp = Math.exp(-((k / 95) ** 2));                // below ~7 cm it is ripple texture, not waves
    return J * spread * (0.5 * Math.sqrt(G / k)) / k * damp;
  };
  let m0 = 0;
  for (let c = 0; c < C; c++) {
    const rnd = mulberry32(9001 + c * 77), dk = TAU / TILES[c];
    const lo = c === 0 ? 0 : (TAU / TILES[c]) * 4, hi = c === C - 1 ? 1e9 : (TAU / TILES[c + 1]) * 4;
    const own = new Float32Array(N * N * 2);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const o = (c * N * N + j * N + i) * 4, q = (j * N + i) * 2;
      const kx = (i < N / 2 ? i : i - N) * dk, kz = (j < N / 2 ? j : j - N) * dk, k = Math.hypot(kx, kz);
      const a = gauss(rnd), b = gauss(rnd);
      const w0 = TAU / LOOP, w = Math.round(Math.sqrt(G * k + 7.4e-5 * k * k * k) / w0) * w0;
      wv[o] = kx; wv[o + 1] = kz; wv[o + 2] = k > 0 ? 1 / k : 0; wv[o + 3] = w;
      if (k < 1e-6 || k < lo || k >= hi || i === N / 2 || j === N / 2) continue;
      const s = Math.sqrt(S(kx, kz) * dk * dk) / 2;
      own[q] = a * s; own[q + 1] = b * s; m0 += 2 * s * s * 2;
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const o = (c * N * N + j * N + i) * 4, q = (j * N + i) * 2, m = (((N - j) % N) * N + ((N - i) % N)) * 2;
      h0[o] = own[q]; h0[o + 1] = own[q + 1]; h0[o + 2] = own[m]; h0[o + 3] = -own[m + 1];
    }
  }
  const k = hs / (4 * Math.sqrt(m0));                       // significant wave height = 4 sqrt(variance)
  for (let i = 0; i < h0.length; i++) h0[i] *= k;
  return { h0, wv };
}

// ---------------------------------------------------------------- WGSL
const wgsl = (N) => /* wgsl */`
const N = ${N}u; const H = ${N / 2}u; const LOG = ${Math.log2(N)}u; const TILE = ${N * N}u; const TAU = 6.28318530718;
struct P { t: f32, dt: f32, amp: f32, chop: f32 };
@group(0) @binding(0) var<uniform> p: P;
@group(0) @binding(1) var<storage, read> h0: array<vec4f>;
@group(0) @binding(2) var<storage, read> wv: array<vec4f>;
@group(0) @binding(3) var<storage, read_write> a: array<vec4f>;      // two complex fields a texel: xy, zw
@group(0) @binding(4) var<storage, read_write> b: array<vec4f>;
@group(0) @binding(5) var<storage, read_write> foam: array<f32>;
@group(0) @binding(6) var<storage, read_write> outp: array<vec4u>;   // half floats: (Dx, h, Dz, foam) (sx, sz, Dxx, Dzz)

fn cmul(x: vec2f, y: vec2f) -> vec2f { return vec2f(x.x * y.x - x.y * y.y, x.x * y.y + x.y * y.x); }

// the spectrum at time t; eight real fields ride in four complex ones (one in the real part, one in the imaginary)
@compute @workgroup_size(8, 8, 1) fn evolve(@builtin(global_invocation_id) id: vec3u) {
  let q = id.z * TILE + id.y * N + id.x;
  let s = h0[q]; let w = wv[q]; let ph = w.w * p.t; let e = vec2f(cos(ph), sin(ph));
  let h = (cmul(s.xy, e) + cmul(s.zw, vec2f(e.x, -e.y))) * p.amp;
  let ih = vec2f(-h.y, h.x); let kx = w.x; let kz = w.y; let ik = w.z;
  let dx = ih * (kx * ik); let dz = ih * (kz * ik);                       // pulled toward the crests
  let sx = ih * kx; let sz = ih * kz;
  let xx = -h * (kx * kx * ik); let zz = -h * (kz * kz * ik); let xz = -h * (kx * kz * ik);
  a[q] = vec4f(dx.x - dz.y, dx.y + dz.x, h.x - xz.y, h.y + xz.x);
  b[q] = vec4f(sx.x - sz.y, sx.y + sz.x, xx.x - zz.y, xx.y + zz.x);
}

// one inverse FFT line per workgroup: Stockham radix-2 in workgroup memory, a butterfly per invocation
var<workgroup> l0: array<vec4f, ${N}>; var<workgroup> l1: array<vec4f, ${N}>;
var<workgroup> m0: array<vec4f, ${N}>; var<workgroup> m1: array<vec4f, ${N}>;
fn rot(v: vec4f, w: vec2f) -> vec4f { return vec4f(cmul(v.xy, w), cmul(v.zw, w)); }
fn line(j: u32, base: u32, stride: u32) {
  l0[j] = a[base + j * stride]; l0[j + H] = a[base + (j + H) * stride];
  m0[j] = b[base + j * stride]; m0[j + H] = b[base + (j + H) * stride];
  workgroupBarrier();
  for (var s = 0u; s < LOG; s++) {
    let n = 1u << s; let k = j & (n - 1u); let ang = TAU * f32(k) / f32(n * 2u); let w = vec2f(cos(ang), sin(ang));
    let o = (j - k) * 2u + k;
    if ((s & 1u) == 0u) {
      let x = l0[j]; let y = rot(l0[j + H], w); l1[o] = x + y; l1[o + n] = x - y;
      let u = m0[j]; let v = rot(m0[j + H], w); m1[o] = u + v; m1[o + n] = u - v;
    } else {
      let x = l1[j]; let y = rot(l1[j + H], w); l0[o] = x + y; l0[o + n] = x - y;
      let u = m1[j]; let v = rot(m1[j + H], w); m0[o] = u + v; m0[o + n] = u - v;
    }
    workgroupBarrier();
  }
  if ((LOG & 1u) == 1u) {
    a[base + j * stride] = l1[j]; a[base + (j + H) * stride] = l1[j + H];
    b[base + j * stride] = m1[j]; b[base + (j + H) * stride] = m1[j + H];
  } else {
    a[base + j * stride] = l0[j]; a[base + (j + H) * stride] = l0[j + H];
    b[base + j * stride] = m0[j]; b[base + (j + H) * stride] = m0[j + H];
  }
}
@compute @workgroup_size(${N / 2}, 1, 1) fn rows(@builtin(workgroup_id) g: vec3u, @builtin(local_invocation_index) j: u32) { line(j, g.z * TILE + g.y * N, 1u); }
@compute @workgroup_size(${N / 2}, 1, 1) fn cols(@builtin(workgroup_id) g: vec3u, @builtin(local_invocation_index) j: u32) { line(j, g.z * TILE + g.y, N); }

// what the picture needs: displacement, slope, and foam where the surface folds over itself
@compute @workgroup_size(8, 8, 1) fn finish(@builtin(global_invocation_id) id: vec3u) {
  let q = id.z * TILE + id.y * N + id.x; let u = a[q]; let v = b[q];
  let jac = (1.0 + p.chop * v.z) * (1.0 + p.chop * v.w) - p.chop * p.chop * u.w * u.w;
  let f = max(foam[q] * exp(-p.dt * 0.55), clamp((0.80 - jac) * 2.4, 0.0, 1.0)); foam[q] = f;
  outp[q] = vec4u(pack2x16float(vec2f(u.x * p.chop, u.z)), pack2x16float(vec2f(u.y * p.chop, f)),
                  pack2x16float(v.xy), pack2x16float(v.zw * p.chop));
}`;

// ---------------------------------------------------------------- the same thing in JavaScript
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
export function toHalf(v) {
  f32[0] = v; const x = u32[0], s = (x >>> 16) & 0x8000; let e = ((x >>> 23) & 255) - 112, m = x & 0x7fffff;
  if (e <= 0) return e < -10 ? s : s | (((m | 0x800000) >> (1 - e)) + 0x1000 >> 13);
  return e >= 31 ? s | 0x7bff : s | (e << 10) + ((m + 0x1000) >> 13);
}
const HALF = new Float32Array(65536);
for (let i = 0; i < 65536; i++) { const e = (i >> 10) & 31, m = i & 1023, s = i & 0x8000 ? -1 : 1; HALF[i] = s * (e === 0 ? m * 2 ** -24 : (1 + m / 1024) * 2 ** (e - 15)); }

class JsSolver {
  constructor(N, spec) {
    this.N = N; this.spec = spec; this.re = Array.from({ length: 4 }, () => new Float32Array(N * N)); this.im = Array.from({ length: 4 }, () => new Float32Array(N * N));
    this.foam = new Float32Array(N * N * C); this.lr = new Float32Array(N); this.li = new Float32Array(N); this.mr = new Float32Array(N); this.mi = new Float32Array(N);
    this.disp = new Uint16Array(N * N * C * 4); this.slope = new Uint16Array(N * N * C * 4);
    this.cs = Float32Array.from({ length: N }, (_, i) => Math.cos((TAU * i) / N)); this.sn = Float32Array.from({ length: N }, (_, i) => Math.sin((TAU * i) / N));
  }
  fft(R, I, base, stride) {
    const N = this.N, H = N / 2; let r = this.lr, i = this.li, r2 = this.mr, i2 = this.mi;
    for (let j = 0; j < N; j++) { r[j] = R[base + j * stride]; i[j] = I[base + j * stride]; }
    for (let n = 1; n < N; n *= 2) {
      for (let j = 0; j < H; j++) {
        const k = j & (n - 1), t = k * (H / n), c = this.cs[t], s = this.sn[t], o = (j - k) * 2 + k;
        const yr = r[j + H] * c - i[j + H] * s, yi = r[j + H] * s + i[j + H] * c;
        r2[o] = r[j] + yr; i2[o] = i[j] + yi; r2[o + n] = r[j] - yr; i2[o + n] = i[j] - yi;
      }
      [r, r2] = [r2, r]; [i, i2] = [i2, i];
    }
    for (let j = 0; j < N; j++) { R[base + j * stride] = r[j]; I[base + j * stride] = i[j]; }
  }
  solve(t, dt, amp, only = -1) {
    const { N, re, im, spec: { h0, wv } } = this, NN = N * N;
    for (let c = 0; c < C; c++) {
      if (only >= 0 && c !== only) continue;
      for (let q = 0; q < NN; q++) {
        const o = (c * NN + q) * 4, w = wv[o + 3] * t, co = Math.cos(w), si = Math.sin(w);
        const hr = ((h0[o] * co - h0[o + 1] * si) + (h0[o + 2] * co + h0[o + 3] * si)) * amp, hi = ((h0[o] * si + h0[o + 1] * co) + (h0[o + 3] * co - h0[o + 2] * si)) * amp;
        const kx = wv[o], kz = wv[o + 1], ik = wv[o + 2], ax = kx * ik, az = kz * ik, xx = -kx * ax, zz = -kz * az, xz = -kx * az;
        re[0][q] = -hi * ax - hr * az; im[0][q] = hr * ax - hi * az;
        re[1][q] = hr - hi * xz; im[1][q] = hi + hr * xz;
        re[2][q] = -hi * kx - hr * kz; im[2][q] = hr * kx - hi * kz;
        re[3][q] = hr * xx - hi * zz; im[3][q] = hi * xx + hr * zz;
      }
      for (let f = 0; f < 4; f++) { for (let j = 0; j < N; j++) this.fft(re[f], im[f], j * N, 1); for (let i = 0; i < N; i++) this.fft(re[f], im[f], i, N); }
      const D = this.disp, S = this.slope, dec = Math.exp(-dt * 0.55);
      for (let q = 0; q < NN; q++) {
        const o = (c * NN + q) * 4, xx = re[3][q] * CHOP, zz = im[3][q] * CHOP, xz = im[1][q] * CHOP, jac = (1 + xx) * (1 + zz) - xz * xz;
        const fo = this.foam[c * NN + q] = Math.max(this.foam[c * NN + q] * dec, Math.min(1, Math.max(0, (0.80 - jac) * 2.4)));
        D[o] = toHalf(re[0][q] * CHOP); D[o + 1] = toHalf(re[1][q]); D[o + 2] = toHalf(im[0][q] * CHOP); D[o + 3] = toHalf(fo);
        S[o] = toHalf(re[2][q]); S[o + 1] = toHalf(im[2][q]); S[o + 2] = toHalf(xx); S[o + 3] = toHalf(zz);
      }
    }
  }
}

// ---------------------------------------------------------------- WebGPU
class GpuSolver {
  static async create(N, spec) {
    if (!navigator.gpu) return null;
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter || adapter.limits.maxComputeInvocationsPerWorkgroup < N / 2) return null;
    const dev = await adapter.requestDevice();
    const s = new GpuSolver(); s.N = N; s.dev = dev; s.name = [adapter.info?.vendor, adapter.info?.architecture].filter(Boolean).join(' ');
    const mod = dev.createShaderModule({ code: wgsl(N) });
    const info = await mod.getCompilationInfo?.();
    const bad = info?.messages.filter((m) => m.type === 'error') || [];
    if (bad.length) throw new Error('ocean WGSL: ' + bad.map((m) => `${m.lineNum}: ${m.message}`).join('; '));
    const U = GPUBufferUsage, NN = N * N * C;
    const buf = (size, usage, data) => { const b = dev.createBuffer({ size, usage }); if (data) dev.queue.writeBuffer(b, 0, data); return b; };
    s.uni = buf(16, U.UNIFORM | U.COPY_DST);
    s.out = buf(NN * 16, U.STORAGE | U.COPY_SRC);
    const bufs = [s.uni, buf(NN * 16, U.STORAGE | U.COPY_DST, spec.h0), buf(NN * 16, U.STORAGE | U.COPY_DST, spec.wv), buf(NN * 16, U.STORAGE), buf(NN * 16, U.STORAGE), buf(NN * 4, U.STORAGE), s.out];
    const layout = dev.createBindGroupLayout({ entries: bufs.map((_, i) => ({ binding: i, visibility: GPUShaderStage.COMPUTE, buffer: { type: i === 0 ? 'uniform' : i < 3 ? 'read-only-storage' : 'storage' } })) });
    s.bind = dev.createBindGroup({ layout, entries: bufs.map((buffer, i) => ({ binding: i, resource: { buffer } })) });
    const pl = dev.createPipelineLayout({ bindGroupLayouts: [layout] });
    [s.evolve, s.rows, s.cols, s.finish] = await Promise.all(['evolve', 'rows', 'cols', 'finish'].map((entryPoint) => dev.createComputePipelineAsync({ layout: pl, compute: { module: mod, entryPoint } })));
    // three buffers in rotation: one being written, one being mapped, one spare, so nothing ever waits
    s.ring = Array.from({ length: 3 }, () => ({ b: buf(NN * 16, U.MAP_READ | U.COPY_DST), busy: false }));
    s.param = new Float32Array(4);
    s.disp = new Uint16Array(NN * 4); s.slope = new Uint16Array(NN * 4);
    dev.lost.then((i) => { s.lost = true; if (i.reason !== 'destroyed') console.warn('WebGPU device lost, the sea carries on in JavaScript', i.message); });
    return s;
  }
  // start a solve; onDone when its waves have come back
  solve(t, dt, amp, onDone) {
    const slot = this.ring.find((r) => !r.busy); if (!slot || this.lost) return false;
    const { dev, N } = this;
    this.param[0] = t; this.param[1] = dt; this.param[2] = amp; this.param[3] = CHOP;
    dev.queue.writeBuffer(this.uni, 0, this.param);
    const e = dev.createCommandEncoder(), c = e.beginComputePass();
    c.setBindGroup(0, this.bind);
    c.setPipeline(this.evolve); c.dispatchWorkgroups(N / 8, N / 8, C);
    c.setPipeline(this.rows); c.dispatchWorkgroups(1, N, C);
    c.setPipeline(this.cols); c.dispatchWorkgroups(1, N, C);
    c.setPipeline(this.finish); c.dispatchWorkgroups(N / 8, N / 8, C);
    c.end(); e.copyBufferToBuffer(this.out, 0, slot.b, 0, slot.b.size);
    dev.queue.submit([e.finish()]);
    slot.busy = true; const seq = this.seq = (this.seq || 0) + 1;
    slot.b.mapAsync(GPUMapMode.READ).then(() => {
      if (seq > (this.done || 0)) {
        this.done = seq;
        // interleaved pairs of half floats: split into the two textures
        const src = new Uint32Array(slot.b.getMappedRange()), d = this.d32 ||= new Uint32Array(this.disp.buffer), s = this.s32 ||= new Uint32Array(this.slope.buffer);
        for (let i = 0, j = 0; i < src.length; i += 4, j += 2) { d[j] = src[i]; d[j + 1] = src[i + 1]; s[j] = src[i + 2]; s[j + 1] = src[i + 3]; }
        onDone();
      }
      slot.b.unmap(); slot.busy = false;
    }).catch(() => { slot.busy = false; });
    return true;
  }
}

// ---------------------------------------------------------------- what the game uses
export class Ocean {
  constructor({ N = 128, backend = 'auto' } = {}) {
    this.time = 0; this.backend = 'starting'; this.amp = 1; this.lodLimit = Math.log2(N);
    this._setup(64); this.js = new JsSolver(64, buildSpectrum(64));
    this.js.solve(0, 0.03, 1); this._take(this.js);
    this.ready = (backend === 'js' ? Promise.resolve(null) : GpuSolver.create(N, buildSpectrum(N)).catch((e) => { console.warn('WebGPU ocean unavailable:', e.message); return null; }))
      .then((g) => { this.gpu = g; this.backend = g ? 'webgpu' : 'js'; });
  }
  _setup(N) {
    this.N = N;
    const tex = () => {
      const t = new THREE.DataArrayTexture(new Uint16Array(N * N * C * 4), N, N, C);
      t.type = THREE.HalfFloatType; t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; return t;
    };
    this.dispTex?.dispose(); this.slopeTex?.dispose();
    this.dispTex = tex(); this.slopeTex = tex();
  }
  _take(s) {
    if (s.N !== this.N) this._setup(s.N);
    this.dispTex.image.data = s.disp; this.slopeTex.image.data = s.slope;
    this.dispTex.needsUpdate = this.slopeTex.needsUpdate = true; this.data = s.disp; this.solved = (this.solved || 0) + 1;
  }
  update(t, dt, amp) {
    this.amp = amp; this.time = t; const tt = t % LOOP;
    if (this.gpu && !this.gpu.lost) { this.gpu.solve(tt, dt, amp, () => this._take(this.gpu)); return; }
    if (this.gpu?.lost) this.backend = 'js';
    // without WebGPU: one tile a frame, in turn
    this.jsTurn = ((this.jsTurn ?? -1) + 1) % C; this.js.solve(tt, dt * C, amp, this.jsTurn); this._take(this.js);
  }
  _sample(c, u, v, ch) {
    const N = this.N, d = this.data; u = (u - Math.floor(u)) * N - 0.5; v = (v - Math.floor(v)) * N - 0.5;
    const i = Math.floor(u), j = Math.floor(v), fx = u - i, fy = v - j, m = N - 1, at = (a, b) => HALF[d[((c * N + (b & m)) * N + (a & m)) * 4 + ch]];
    return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy;
  }
  // height of the surface above (x, z): the two big tiles, undoing the sideways pull with a few fixed-point steps
  height(x, z) {
    let px = x, pz = z;
    for (let it = 0; it < 3; it++) {
      let dx = 0, dz = 0;
      for (let c = 0; c < 2; c++) { dx += this._sample(c, px / TILES[c], pz / TILES[c], 0); dz += this._sample(c, px / TILES[c], pz / TILES[c], 2); }
      px = x - dx; pz = z - dz;
    }
    return this._sample(0, px / TILES[0], pz / TILES[0], 1) + this._sample(1, px / TILES[1], pz / TILES[1], 1);
  }
}
export const __test = { JsSolver, GpuSolver, HALF };
