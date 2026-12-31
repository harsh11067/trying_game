// What makes the rooms feel lived in. Nothing here can be used; it only moves, very little, all the time: the lamps on their hooks,
// curtains and drying herbs in the draught, steam off the kettles, a clock with a pendulum, sunbeams with dust in them, washing on
// the lighthouse line. The soft things (washing, rug, sheepskin) and the clock were made in Blender (work/blender/home_props.py).
import * as THREE from 'three';
import { Wisps, SunBeams, dresser, putPieces, piecesOf, stir, airU } from './life.js';
import { trackU } from '../render/ground.js';
import { age } from '../render/aged.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

export class HomeLife {
  constructor(app, props, kilim) {
    this.app = app; this.props = props; this.swings = []; this.clocks = []; this.steam = []; this.beams = []; this.kilim = kilim;
    this.mat = dresser('home');
    if (app.treehouse?.interior) this.home(app.treehouse); if (app.khata?.inner) this.grandma(app.khata); if (app.lighthouse?.model) this.keeper(app.lighthouse); if (app.factory?.model) this.works(app.factory);
    this.wisps = new Wisps(app.scene, this.steam); this.light = new THREE.Color();
  }
  // hang `nodes` from a hook at (x, y, z) in `frame`, so that they can swing
  hang(frame, nodes, x, y, z, len, amp = 1) { const p = new THREE.Group(); p.position.set(x, y, z); frame.add(p); frame.updateWorldMatrix(true, true); for (const o of nodes) if (o) p.attach(o); this.swings.push({ p, w: Math.sqrt(9.8 / len), amp, ph: this.swings.length * 1.9 }); return p; }
  clock(frame, x, y, z, ry) {
    if (!this.props) return; const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.name = 'wall_clock'; frame.add(g); putPieces(this.props, 'HP_Clock', this.mat, g);
    const part = (n, dy, dz) => { const h = new THREE.Group(); h.position.set(0, dy, dz); g.add(h); putPieces(this.props, n, this.mat, h); return h; }; const c = { g, pend: part('HP_Pendulum', -0.03, 0.045), h: part('HP_HandH', 0, 0.069), m: part('HP_HandM', 0, 0.0715), at: V(0, 0, 0), side: 0 }; g.updateWorldMatrix(true, false); c.at.setFromMatrixPosition(g.matrixWorld); this.clocks.push(c); return g;
  }
  windows(frame, list, opt) { frame.updateWorldMatrix(true, false); const M = frame.matrixWorld, N = new THREE.Matrix3().setFromMatrix4(M); return new SunBeams(this.app.scene, list.map(([c, u, v, n]) => ({ c: V(...c).applyMatrix4(M), u: V(...u).applyMatrix3(N), v: V(...v).applyMatrix3(N), n: V(...n).applyMatrix3(N).normalize() })), opt); }
  each(root, re, fn) { root.traverse((o) => { if (!o.isMesh) return; let n = o; while (n && n !== root && !re.test(n.name || '')) n = n.parent; if (n && n !== root) fn(o, o.material.userData.key || o.material.name || '', n); }); }

  // ---------------------------------------------------------------- the treehouse
  home(T) {
    const R = T.interior, find = (n) => R.getObjectByName('YG_Furn_' + n), list = []; R.updateWorldMatrix(true, true);
    this.hang(R, [find('HangingLantern')], 0, 2.57, 2.0, 0.5);
    this.each(R, /^YG_Furn_(Curtains|Herbs|FairyLights|Plant|TableSet|PegRail|WallShelf)$/, (o, key, n) => list.push([o, key, n.name.slice(8)]));
    for (const [o, key, piece] of list) {
      if (piece === 'Curtains' && /^Curtain/.test(key)) stir(o, R, { dir: [0.35, 0, -1], weight: (p) => 0.028 * Math.max(0, (2.16 - p.y) / 1.2) ** 1.4, phase: (p) => p.x * 6 - p.y * 2.4 });
      else if (piece === 'Herbs') stir(o, R, { dir: [1, 0, 0.4], weight: (p) => 0.05 * Math.max(0, 2.5 - p.y) / 0.4, phase: (p) => Math.round(p.x * 1.5) * 2.1 });
      else if (piece === 'FairyLights') stir(o, R, { dir: [0, 0.3, -1], weight: () => 0.006, phase: (p) => p.x * 3 });
      else if (piece === 'Plant' && key === 'Leaf') stir(o, R, { dir: [1, 0.2, 0.5], weight: (p) => 0.018 * Math.max(0, p.y - 0.32) / 0.4, phase: (p) => p.x * 9 + p.z * 7 });
      else if (piece === 'PegRail' && /^(Wool|Felt)$/.test(key)) stir(o, R, { dir: [1, 0, 0], weight: (p) => 0.008 * Math.max(0, 1.7 - p.y), phase: (p) => p.z * 3 });
    }
    if (this.props) {
      for (const n of ['Rug', 'Sheepskin']) { const o = find(n); if (o) o.visible = false; }
      const rug = putPieces(this.props, 'HP_Rug', (k) => (k === 'Weave' ? this.rugMat() : this.mat(k)), R); rug.position.set(0.24, 0.012, 2.42); rug.rotation.y = 0.06;
      this.fleece(R, -0.84, 0.02, 1.5, Math.PI / 2 + 0.12); this.clock(R, -2.385, 1.98, 2.3, Math.PI / 2);
    }
    this.steam.push({ pos: T.interior.localToWorld(V(0.33, 0.8, 0.86)), rise: 0.62, size: 0.075, life: 2.6, on: () => T.insideW });
    this.beams.push({ b: this.windows(R, [[[1.2, 1.55, 3.78], [0.5, 0, 0], [0, 0.5, 0], [0, 0, -1]]], { len: 4.4, motes: 90, strength: 1.5 }), of: T, y: () => T.deckY });
  }
  rugMat() { if (!this._rug) { const t = new THREE.TextureLoader().load(import.meta.env.BASE_URL + 'textures/room/sakiori.webp'); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = this._rug = new THREE.MeshStandardMaterial({ map: t, color: '#ffffff', roughness: 1 });      // sakiori: old clothes, torn in strips and woven again
    m.userData.key = 'RugA'; age(m, null, { local: true, soot: 0, damp: 0, runs: 0, dust: 0.5, crevice: 0 }); m.userData.noWeather = m.userData.noAge = true; } return this._rug; }
  // a sheepskin with real wool on it: thin shells of the hide, one above another, each keeping only the strands that reach it
  fleece(R, x, y, z, ry) {
    const src = piecesOf(this.props, 'HP_Fleece')[0]; if (!src) return; { const N = src.g.attributes.normal; let y = 0; for (let i = 0; i < N.count; i++) y += N.getY(i); if (y < 0) { const ix = src.g.index.array; for (let i = 0; i < ix.length; i += 3) { const a = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = a; } for (let i = 0; i < N.array.length; i++) N.array[i] *= -1; } } const n = 22, m = new THREE.MeshStandardMaterial({ color: '#e6dcc6', roughness: 1 }), g = src.g, H = new Float32Array(n); for (let i = 0; i < n; i++) H[i] = i / (n - 1); g.setAttribute('aH', new THREE.InstancedBufferAttribute(H, 1)); m.userData.noWeather = m.userData.noAge = true;
    m.onBeforeCompile = (sh) => { sh.uniforms.uNz = trackU.uNz;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aH; varying vec3 vFl; varying vec2 vFp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat fe = smoothstep(0.0, 0.22, uv.x); vFl = vec3(aH, uv.x, 0.0); vFp = position.xz; transformed.y += aH * mix(0.012, 0.052, fe); transformed.xz += (position.xz / max(0.05, length(position.xz))) * aH * aH * 0.03 * (1.0 - fe);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFl; varying vec2 vFp; uniform sampler2D uNz; float fn(vec2 p){ vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); vec4 c = texelFetch(uNz, ivec2(i) & 255, 0); vec2 a = mix(c.xz, c.yw, f.x); return mix(a.x, a.y, f.y); }')
        .replace('#include <color_fragment>', `#include <color_fragment>
          { float h = vFl.x; vec2 p = vFp + 300.0; float lock = fn(p * 21.0), w = fn(p * 9.0 + 4.0); vec2 q = p + (vec2(fn(p * 17.0 + 9.0), fn(p * 17.0 + 31.0)) - 0.5) * 0.05 * h; float curl = fn(q * 62.0) * 0.62 + fn(q * 150.0) * 0.38, reach = 0.34 + 0.75 * lock; if (h > 0.03 && curl * reach < h * 0.62) discard;
            diffuseColor.rgb *= mix(vec3(0.42, 0.34, 0.25), mix(vec3(0.93, 0.85, 0.7), vec3(1.04, 1.02, 0.98), lock), smoothstep(0.0, 0.85, h)) * (0.86 + 0.22 * w); }`); }; m.customProgramCacheKey = () => 'fleece';
    const s = new THREE.InstancedMesh(g, m, n), I = new THREE.Matrix4(); for (let i = 0; i < n; i++) s.setMatrixAt(i, I); s.position.set(x, y, z); s.rotation.y = ry; s.receiveShadow = true; s.name = 'fleece'; R.add(s);
  }

  // ---------------------------------------------------------------- grandma's house
  grandma(K) {
    const R = K.inner, near = [], c = V(3.4, 0, 1.3), b = new THREE.Box3(), F = K.root; F.updateWorldMatrix(true, true); const inv = F.matrixWorld.clone().invert();
    for (const o of [...R.children]) { if (/^K[FH]_/.test(o.name)) continue; b.setFromObject(o, true).applyMatrix4(inv); const m = b.getCenter(V()); if (Math.hypot(m.x - c.x, m.z - c.z) < 0.2 && b.min.y > 1.7 && b.max.y < 3) near.push(o); }
    if (near.length) this.hang(R, near, 3.4, 2.77, 1.3, 0.6);
    // the embroidered cloths over the windows: only their hanging ends stir
    for (const o of [...R.children]) if (o.isMesh && o.geometry.attributes.position.count > 200) { b.setFromObject(o, true).applyMatrix4(inv); if (b.min.y > 1.55 && b.max.y < 2.5 && b.max.y - b.min.y > 0.5) { const wx = b.max.x - b.min.x > b.max.z - b.min.z, m = b.getCenter(V()), s = wx ? -Math.sign(m.z) : -Math.sign(m.x); stir(o, F, { dir: wx ? [0.25, 0, s] : [s, 0, 0.25], weight: (p) => 0.03 * Math.max(0, 2.2 - p.y), phase: (p) => (p.x + p.z) * 4 - p.y * 3 }); } }
    this.clock(R, 1.6, 2.06, -2.985, 0);
    this.steam.push({ pos: K.toWorld(-1.2, 1.09, -1.12), rise: 0.7, size: 0.14, life: 3.4, on: () => K.insideW }, { pos: K.toWorld(-2.35, 1.16, -1.2), rise: 0.55, size: 0.1, life: 3, on: () => K.insideW * 0.7 });
    this.beams.push({ b: this.windows(F, [[[1.7, 1.62, 3.0], [0.4, 0, 0], [0, 0.5, 0], [0, 0, -1]], [[4.45, 1.62, 3.0], [0.4, 0, 0], [0, 0.5, 0], [0, 0, -1]], [[-4.34, 1.6, 3.0], [0.84, 0, 0], [0, 0.5, 0], [0, 0, -1]], [[5.95, 1.6, 1.8], [0, 0, 0.42], [0, 0.5, 0], [-1, 0, 0]]], { len: 4.5, motes: 50, strength: 1.15 }), of: K, y: () => K.toWorld(0, 0.05, 0).y });
  }

  // ---------------------------------------------------------------- the lighthouse
  keeper(L) {
    const R = L.root; R.updateWorldMatrix(true, true); let hl = null; const list = []; R.traverse((o) => { if (o.name === 'YL_HangLamp') hl ||= o; });
    if (hl) this.hang(hl.parent, [hl], 1.4 - hl.parent.position.x, 3.14 - hl.parent.position.y, -3.38 - hl.parent.position.z, 0.8);
    this.each(R, /^YL_Oilskins$/, (o, key) => { if (key === 'Oilskin') list.push(o); }); for (const o of list) stir(o, R, { dir: [-1, 0, 0.3], weight: (p) => 0.016 * Math.max(0, 1.95 - p.y), phase: (p) => p.z * 2 - p.y * 2 });
    this.steam.push({ pos: L.W(-2.82, 1.68, -4.72), rise: 0.6, size: 0.08, life: 2.7, on: () => (L.insideW > 0.02 ? L.insideW : 0) });
    // washing on the line, in the sea wind
    const old = []; this.each(R, /^LH_Laundry$/, (o) => old.push(o)); if (this.props) {
      for (const o of old) o.visible = false; const A = V(-6.85, 1.8, -3.93), B = V(-5.2, 1.8, -6.58), d = B.clone().sub(A), len = d.length(), ry = Math.atan2(-d.z, d.x), sag = (u) => 1.8 - 0.085 * 4 * u * (1 - u), cloth = (map, col) => { const m = new THREE.MeshStandardMaterial({ map, color: col, roughness: 1, side: THREE.DoubleSide }); m.userData.noAge = true; m.name = 'washing'; m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n#if NUM_DIR_LIGHTS > 0\n  reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * 0.075 * max(0.0, -dot(normal, directionalLights[0].direction));\n#endif'); }; m.customProgramCacheKey = () => 'washing'; return m; };
      const M = { Linen: cloth(null, '#ded8ca'), Indigo: cloth(tenugui(), '#ffffff') }, line = this.line = new THREE.Group(); line.position.copy(A).setY(0); line.rotation.y = ry; line.name = 'washing_line'; R.add(line);
      for (const [n, at, w, pins] of [['HP_TowelA', 0.42, 0.33, [0, 1]], ['HP_Sheet', 1.24, 1.03, [0, 0.33, 0.68, 1]], ['HP_Case', 2.15, 0.45, [0, 0.5, 1]], ['HP_TowelB', 2.68, 0.33, [0.03, 0.97]]]) {
        const g = putPieces(this.props, n, (k) => M[k] || M.Linen, line); g.position.set(at, sag(at / len) - 0.004, 0); g.rotation.z = Math.atan(0.34 * (2 * at / len - 1) / len); for (const q of pins) { const pg = putPieces(this.props, 'HP_Pegs', this.mat, line), px = at + (q - 0.5) * w; pg.position.set(px, sag(px / len) + 0.012, 0); }
        g.traverse((o) => { if (o.isMesh) { o.castShadow = true; stir(o, line, { out: true, dir: [0.12, 0.1, 1], weight: (p) => 0.24 * Math.max(0, 1.72 - p.y) ** 1.35, phase: (p) => (p.y - 1.8) * 4.6 + p.x * 1.7 }); } });
      }
    }
    const HW = [[[-2.6, 2.07, -1.22], [0.42, 0, 0], [0, 0.6, 0], [0, 0, -1]], [[2.6, 2.07, -1.22], [0.42, 0, 0], [0, 0.6, 0], [0, 0, -1]], [[-3.88, 2.07, -2.7], [0, 0, 0.42], [0, 0.6, 0], [1, 0, 0]]];
    this.beams.push({ b: this.windows(R, HW, { len: 4.6, motes: 50, strength: 0.75 }), of: L, y: () => L.padY + 0.45, w: (p) => (L.inHouse(p) ? 1 : 0) });
    const TWs = [[-1.98, 3.1, 3.92], [1.54, 6.0, 4.49], [0.33, 8.9, 1.32], [-1.7, 11.8, 3.82], [1.32, 14.1, 4.31]].map(([x, y, z]) => { const dx = -x, dz = 3.2 - z, r = Math.hypot(dx, dz); return [[x + dx / r * 0.25, y, z + dz / r * 0.25], [-dz / r * 0.2, 0, dx / r * 0.2], [0, 0.42, 0], [dx / r, 0, dz / r]]; });
    this.beams.push({ b: this.windows(R, TWs, { len: 3.2, motes: 40, strength: 1.5 }), of: L, y: () => L.padY - 5, w: (p) => (L.inShaft(p) ? 1 : 0) });
  }

  // ---------------------------------------------------------------- the lantern works
  works(F) {
    const W = F.toWorld, run = (k) => () => (F.nearW || 0) * k * F.spin; this.steam.push({ pos: W(-4.68, -2.5, 3.98), rise: 0.8, size: 0.16, life: 2.4, on: run(0.9) }, { pos: W(5.66, -2.42, 1.36), rise: 0.7, size: 0.12, life: 2.2, on: run(0.8) }, { pos: W(4.75, -2.2, 0.98), rise: 0.5, size: 0.12, life: 2.6, on: run(0.55) }, { pos: W(-0.85, 2.15, 0.76), rise: 0.8, size: 0.3, life: 4.2, on: run(0.5) }, { pos: W(-1.35, 1.0, 0.76), rise: 0.8, size: 0.3, life: 4.6, on: run(0.5) });
    const side = (x, z) => [[x * 9, 2.4, z], [0, 0, 0.7], [0, 1.25, 0], [-x, 0, 0]], south = (x, w = 0.7, y = 2.4, h = 1.25) => [[x, y, 5.98], [w, 0, 0], [0, h, 0], [0, 0, -1]];
    this.beams.push({ b: this.windows(F.root, [side(-1, -3.8), side(-1, 0), side(-1, 3.8), side(1, -3.8), side(1, 0), south(1.6), south(5.2), south(-3, 1.5, 1.5, 1.4)], { len: 7.5, motes: 60, strength: 1.25 }), of: F, y: () => F.floorY, w: () => F.nearW || 0 });
  }

  update(dt, env, focus) {
    const t = env.elapsed, app = this.app; airU.uAirT.value = t; airU.uAirW.value = 0.35 + 1.1 * (env.wind || 0.5) * (0.75 + 0.25 * Math.sin(t * 0.31) * Math.sin(t * 0.17 + 1)) + 0.5 * env.rain;
    for (const s of this.swings) { const g = 0.6 + 0.4 * Math.sin(t * 0.19 + s.ph); s.p.rotation.set(Math.sin(t * s.w * 0.97 + s.ph) * 0.012 * s.amp * g, 0, Math.sin(t * s.w + s.ph * 1.7) * 0.02 * s.amp * g); }
    const h = env.hour; for (const c of this.clocks) { const a = Math.sin(t * Math.PI * 1.4); c.pend.rotation.z = a * 0.12; c.h.rotation.z = -((h % 12) / 12) * Math.PI * 2; c.m.rotation.z = -(h % 1) * Math.PI * 2; const s = Math.cos(t * Math.PI * 1.4) > 0 ? 1 : -1; if (s !== c.side) { if (c.side) this.onTick?.(c.at, s); c.side = s; } }
    const p = env.pal, L = this.light.copy(p.amb).multiplyScalar(1.15); L.r += 0.32 + 0.3 * env.lampFactor; L.g += 0.24 + 0.2 * env.lampFactor; L.b += 0.16 + 0.1 * env.lampFactor; this.wisps.update(dt, t, L);
    for (const { b, of, y, w } of this.beams) b.update(env, t, y(), (w ? (focus ? w(focus) : 0) * (w.length ? of.insideW : 1) : of.insideW) || 0, p.sun);
  }
}
// a tenugui's print: white seigaiha waves on indigo
function tenugui() {
  const c = document.createElement('canvas'); c.width = 144; c.height = 336; const x = c.getContext('2d'); x.fillStyle = '#24365a'; x.fillRect(0, 0, 144, 336); x.lineWidth = 1.5;
  for (let j = 0, y = 340; y > -30; y -= 12, j++) for (let i = -1; i < 5; i++) { const cx = i * 36 + (j % 2 ? 18 : 0) + 9; x.fillStyle = '#24365a'; x.beginPath(); x.arc(cx, y + 6, 18, Math.PI, 0); x.fill(); x.strokeStyle = 'rgba(214,220,226,0.8)'; for (const r of [17, 12, 7]) { x.beginPath(); x.arc(cx, y + 6, r, Math.PI, 0); x.stroke(); } } x.fillStyle = 'rgba(214,220,226,0.75)'; x.fillRect(0, 0, 144, 5); x.fillRect(0, 331, 144, 5);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
