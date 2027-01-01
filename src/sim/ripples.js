// Living water around the walker: a wave equation solved on the GPU in a 48 m window that travels with him. Anything
// that touches the water pushes on it (a step, a stroke, a dive, a fish, the heron, an oar, a boat's hull) and the waves
// really spread: they slow and bunch up in the shallows, bounce off the shore, cross each other, and a hull that
// outruns them drags a proper V behind it. Works on the lake and out at sea.
// texel: r height (m), g vertical speed (m/s), b churned-up foam
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { WATER_LEVEL } from '../world/layout.js';

export const RIPPLE_N = 384, RIPPLE_SIZE = 48;
const CELL = RIPPLE_SIZE / RIPPLE_N, MAX = 16, DT = 1 / 60;

export class Ripples {
  constructor(renderer, heightTex, map) {
    this.renderer = renderer;
    const mk = () => new THREE.WebGLRenderTarget(RIPPLE_N, RIPPLE_N, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
    this.a = mk(); this.b = mk();
    this.ox = 0; this.oz = 0; this.acc = 0; this.quiet = 99; this.queue = [];
    this.mat = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: {
        tPrev: { value: null }, uShift: { value: new THREE.Vector2() }, uOrigin: { value: new THREE.Vector2() },
        uHeight: { value: heightTex }, uMap: { value: map }, uCount: { value: 0 }, uFreeze: { value: 0 },
        uPos: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) },   // x, z, radius, kind (0 drop, 1 hull)
        uPush: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) },  // drop: strength, foam; hull: dir x, dir z, speed, length
      },
      vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */`
        uniform sampler2D tPrev, uHeight; uniform vec2 uShift, uOrigin; uniform vec3 uMap; uniform int uCount; uniform float uFreeze;
        uniform vec4 uPos[${MAX}], uPush[${MAX}];
        const float N = ${RIPPLE_N.toFixed(1)}, CELL = ${CELL};
        float depthAt(vec2 w){ return ${WATER_LEVEL.toFixed(2)} - texture2D(uHeight, (w - uMap.xy) / uMap.z).r; }
        vec4 prev(vec2 px){ px += uShift; if (px.x < 0.5 || px.y < 0.5 || px.x > N - 0.5 || px.y > N - 0.5) return vec4(0.0); return texture2D(tPrev, px / N); }
        void main(){
          vec2 px = gl_FragCoord.xy, w = uOrigin + px * CELL;
          float d = depthAt(w);
          vec4 c = prev(px);
          if (d < 0.0) { gl_FragColor = vec4(0.0, 0.0, c.b * 0.96, 1.0); return; }
          // Laplacian on nine points; a neighbour on dry land mirrors this one, so waves bounce off the bank
          float lap = 0.0;
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            if (i == 0 && j == 0) continue;
            vec2 o = vec2(float(i), float(j));
            float h = depthAt(w + o * CELL) < 0.0 ? c.r : prev(px + o).r;
            lap += (h - c.r) * (i * j == 0 ? 0.6667 : 0.1667);
          }
          lap /= CELL * CELL;
          float c2 = 4.6 * clamp(d / 1.1, 0.06, 1.0);             // shallow-water speed, capped at ~2.1 m/s
          float v = c.g + c2 * lap * ${DT.toFixed(6)}, h = c.r, foam = c.b * 0.9925;
          v *= 0.9955; h = h * 0.9992 + v * ${DT.toFixed(6)};
          for (int k = 0; k < ${MAX}; k++) {
            if (k >= uCount) break;
            vec4 P = uPos[k], Q = uPush[k]; vec2 r = w - P.xy;
            if (P.w < 0.5) {
              float q = dot(r, r) / (P.z * P.z);
              if (q < 9.0) { float g = exp(-q); h += Q.x * (q - 1.0) * g; foam += Q.y * g; }   // a dent with the water it displaced round it
            } else {
              // a moving hull: water heaped up at the bow, drawn down along it and at the stern
              // (she outruns her own waves, and they would pile up into a wall: a rowing boat only draws a low V and a few curls of foam)
              float big = step(1.5, Q.w), sp = mix(Q.z, Q.z / (1.0 + 0.5 * Q.z), big); vec2 f = Q.xy; float al = dot(r, f) / Q.w, ac = dot(r, vec2(-f.y, f.x)) / P.z;
              float m = exp(-ac * ac * 1.6) * exp(-al * al * 1.6);
              v += mix(1.0, 0.07, big) * m * al * 2.6 * sp * ${DT.toFixed(6)} * 6.0;
              foam += mix(1.0, 0.62, big) * sp * 0.012 * exp(-ac * ac * 3.0) * exp(-pow(al + 1.0, 2.0) * 6.0) + mix(1.0, 0.8, big) * sp * 0.008 * exp(-pow(abs(ac) - 0.9, 2.0) * 9.0) * exp(-pow(al - 0.5, 2.0) * 3.0);
            }
          }
          vec2 e = min(px, N - px); float edge = smoothstep(0.0, 26.0, min(e.x, e.y));   // the window's rim swallows waves
          h *= mix(0.9, 1.0, edge); v *= mix(0.9, 1.0, edge);
          h *= 1.0 - uFreeze; v *= 1.0 - uFreeze;
          gl_FragColor = vec4(clamp(h, -0.6, 0.6), clamp(v, -6.0, 6.0), clamp(foam, 0.0, 1.5), 1.0);
        }`,
    });
    this.quad = new FullScreenQuad(this.mat);
    this._clear();
  }
  _clear() {
    const r = this.renderer, prev = r.getRenderTarget(), col = new THREE.Color(), al = r.getClearAlpha(); r.getClearColor(col);
    r.setClearColor(0x000000, 0);
    for (const t of [this.a, this.b]) { r.setRenderTarget(t); r.clear(true, false, false); }
    r.setRenderTarget(prev); r.setClearColor(col, al);
  }
  // build the solver's program behind the loading screen, not at the first thing that touches the water
  warm() { const r = this.renderer, p = r.getRenderTarget(); this.mat.uniforms.tPrev.value = this.a.texture; r.setRenderTarget(this.b); this.quad.render(r); r.setRenderTarget(p); this._clear(); }
  get texture() { return this.a.texture; }
  // something falls in or pushes the surface at a point: strength in metres of dent
  drop(x, z, strength, radius = 0.3, foam = 0) { if (this.queue.length < 64) this.queue.push([x, z, radius, 0, strength, foam, 0, 1]); }
  // a body moving through the water, called every frame while it moves
  hull(x, z, dx, dz, speed, width, length) { if (this.queue.length < 64) this.queue.push([x, z, width, 1, dx, dz, speed, length]); }
  within(x, z, pad = 2) { return Math.abs(x - this.ox - RIPPLE_SIZE / 2) < RIPPLE_SIZE / 2 - pad && Math.abs(z - this.oz - RIPPLE_SIZE / 2) < RIPPLE_SIZE / 2 - pad; }

  update(dt, cx, cz, freeze = 0) {
    const u = this.mat.uniforms;
    // the window follows in whole texels, its contents shifted to stay where they are in the world
    const ox = Math.round((cx - RIPPLE_SIZE / 2) / CELL) * CELL, oz = Math.round((cz - RIPPLE_SIZE / 2) / CELL) * CELL;
    let sx = Math.round((ox - this.ox) / CELL), sz = Math.round((oz - this.oz) / CELL);
    this.quiet = this.queue.length ? 0 : this.quiet + dt;
    if (this.quiet > 14) { this.ox = ox; this.oz = oz; this.active = false; if (this.quiet < 14.5 || Math.abs(sx) + Math.abs(sz) > 0) this.wiped = false; if (!this.wiped) { this._clear(); this.wiped = true; } return; }
    this.active = true; this.wiped = false;
    this.acc = Math.min(this.acc + dt, DT * 3);
    let n = Math.floor(this.acc / DT); if (!n && !sx && !sz) return;
    n = Math.max(1, n); this.acc = Math.max(0, this.acc - n * DT);
    this.ox = ox; this.oz = oz; u.uOrigin.value.set(ox, oz); u.uFreeze.value = freeze;
    const r = this.renderer, prev = r.getRenderTarget(), auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    const drops = this.queue.filter((q) => q[3] === 0), hulls = this.queue.filter((q) => q[3] === 1); this.queue.length = 0;
    for (let i = 0; i < n; i++) {
      const list = (i === 0 ? hulls.concat(drops) : hulls).slice(0, MAX);     // a hull pushes all the time, a drop once
      list.forEach((q, k) => { u.uPos.value[k].set(q[0], q[1], q[2], q[3]); u.uPush.value[k].set(q[4], q[5], q[6], q[7]); });
      u.uCount.value = list.length; u.uShift.value.set(sx, sz); sx = sz = 0; u.tPrev.value = this.a.texture;
      r.setRenderTarget(this.b); this.quad.render(r); [this.a, this.b] = [this.b, this.a];
    }
    r.setRenderTarget(prev); r.shadowMap.autoUpdate = auto;
  }
}
