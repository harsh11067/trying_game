// Plants that make each part of the valley read differently:
//  · plumes — tall wild grass with feathery seed heads (susuki-like) in the wild-grass zones
//  · reeds  — reeds and cattails standing in the shallows all around the lake (they reflect)
//  · ferns  — arching fronds on the forest floor
// All share the grass's baked maps, wind and foliage lighting; plumes and ferns wrap around
// the player like the grass, reeds are placed once along the real shoreline.
import * as THREE from 'three';
import { COMMON, SHADOW_VERT, SHADOW_FRAG, FOLIAGE_LIGHT } from './grass.js';
import { mulberry32, smoothstep } from '../core/noise.js';
import { LAKE, DOCK, WATER_LEVEL, khataLocal, khataChannelDist } from './layout.js';
import { GrassCards, shoreClumps } from './grasscards.js';

const FOG_FRAG = /* glsl */`
  vec3 applyFog(vec3 c, vec3 wp){
    float dist = length(cameraPosition - wp);
    float f = 1.0 - exp(-fogDensity * fogDensity * dist * dist);
    return mix(c, fogColor, f);
  }
`;
const FRAG_HEAD = /* glsl */`
  #include <common>
  #include <packing>

  ${SHADOW_FRAG}
  ${FOLIAGE_LIGHT}
  uniform vec3 uSunDir, uSunCol, uAmb, fogColor; uniform float fogDensity; uniform float uSnow;
  ${FOG_FRAG}
`;

// ---------------------------------------------------------------- geometry builders
function ribbon(out, pts, widths, side, part, tBase) {
  // a strip along pts (array of Vector3), width along `side` (Vector3 or fn(i))
  const start = out.pos.length / 3;
  pts.forEach((p, i) => {
    const w = widths[i], sd = typeof side === 'function' ? side(i) : side;
    const t = i / (pts.length - 1);
    out.pos.push(p.x - sd.x * w, p.y - sd.y * w, p.z - sd.z * w, p.x + sd.x * w, p.y + sd.y * w, p.z + sd.z * w);
    out.uv.push(0, t, 1, t);
    out.part.push(part, part);
    out.h.push(tBase ? tBase(p) : p.y, tBase ? tBase(p) : p.y);
  });
  for (let i = 0; i < pts.length - 1; i++) {
    const a = start + i * 2;
    out.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
}
function finish(out) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(out.part, 1));
  g.setAttribute('aH', new THREE.Float32BufferAttribute(out.h, 1));
  g.setIndex(out.idx);
  return g;
}
const newOut = () => ({ pos: [], uv: [], part: [], h: [], idx: [] });

function plumeGeometry() {
  // one stem (height 1) with eight drooping feathery strands at the top
  const o = newOut();
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const stem = [0, 0.25, 0.5, 0.75, 0.96].map((y) => V(0, y, 0));
  ribbon(o, stem, [0.011, 0.01, 0.009, 0.007, 0.005], V(1, 0, 0), 0);
  ribbon(o, stem, [0.011, 0.01, 0.009, 0.007, 0.005], V(0, 0, 1), 0);
  const rnd = mulberry32(5);
  for (let i = 0; i < 8; i++) {
    const phi = (i / 8) * Math.PI * 2 + rnd() * 0.5;
    const ts = 0.7 + i * 0.03;
    const len = 0.26 + rnd() * 0.08;
    const pts = [0, 0.33, 0.66, 1].map((u) => V(Math.cos(phi) * 0.075 * u * len / 0.3, ts + len * (0.85 * u - 0.55 * u * u), Math.sin(phi) * 0.075 * u * len / 0.3));
    const side = V(-Math.sin(phi), 0, Math.cos(phi));
    ribbon(o, pts, [0.006, 0.03, 0.026, 0.008], side, 1);
  }
  return finish(o);
}

function reedGeometry() {
  // a single long reed leaf, slightly twisted, height 1
  const o = newOut();
  const pts = [0, 0.3, 0.6, 0.85, 1].map((y) => new THREE.Vector3(0, y, 0));
  ribbon(o, pts, [0.018, 0.016, 0.012, 0.007, 0.001], (i) => new THREE.Vector3(Math.cos(i * 0.25), 0, Math.sin(i * 0.25)), 0);
  return finish(o);
}

function cattailGeometry() {
  // stem + brown seed head + thin spike, height 1
  const o = newOut();
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const stem = [0, 0.35, 0.7, 0.98].map((y) => V(0, y, 0));
  ribbon(o, stem, [0.008, 0.007, 0.006, 0.002], V(1, 0, 0), 0);
  ribbon(o, stem, [0.008, 0.007, 0.006, 0.002], V(0, 0, 1), 0);
  // head: a 6-sided closed tube from 0.68 to 0.86
  const start = o.pos.length / 3, N = 6, y0 = 0.68, y1 = 0.86, r = 0.024;
  for (let j = 0; j <= 2; j++) {
    const y = y0 + (y1 - y0) * (j / 2), rr = r * (j === 1 ? 1 : 0.85);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      o.pos.push(Math.cos(a) * rr, y, Math.sin(a) * rr); o.uv.push(i / N, j / 2); o.part.push(1); o.h.push(y);
    }
  }
  for (let j = 0; j < 2; j++) for (let i = 0; i < N; i++) {
    const a = start + j * N + i, b = start + j * N + (i + 1) % N, c = a + N, d = b + N;
    o.idx.push(a, c, b, b, c, d);
  }
  return finish(o);
}

function fernGeometry() {
  // nine arching frond cards of varied length around a crown; the frond shape and its shading
  // come from fernTexture (alpha + brightness)
  const o = newOut();
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const rnd = mulberry32(12);
  for (let i = 0; i < 9; i++) {
    const phi = (i / 9) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
    const L = 0.7 + rnd() * 0.4;
    const lift = 0.65 + rnd() * 0.35;          // some fronds stand up, some lie out flat
    const dir = V(Math.cos(phi), 0, Math.sin(phi));
    const side = V(-Math.sin(phi), 0, Math.cos(phi));
    const pts = [0, 0.25, 0.5, 0.75, 1].map((u) => dir.clone().multiplyScalar(L * 0.8 * u).add(V(0, L * lift * (0.8 * u - 0.68 * u * u) + 0.02, 0)));
    ribbon(o, pts, [0.03, 0.13, 0.15, 0.11, 0.03].map((w) => w * L), side, i / 9);
  }
  return finish(o);
}

function featherTexture() {
  // a susuki seed-head strand: thin rachis with fine barbs sweeping toward the tip
  const c = document.createElement('canvas'); c.width = 64; c.height = 256;
  const g = c.getContext('2d'), rnd = mulberry32(21);
  g.strokeStyle = '#fff'; g.lineCap = 'round';
  g.lineWidth = 2.2; g.beginPath(); g.moveTo(32, 256); g.lineTo(32, 0); g.stroke();
  g.lineWidth = 1.3;
  for (let i = 0; i < 150; i++) {
    const y = 6 + rnd() * 244, t = 1 - y / 256, s = rnd() < 0.5 ? -1 : 1;
    const len = (10 + rnd() * 20) * Math.sin(Math.PI * Math.min(1, 0.15 + t)) ;
    g.beginPath(); g.moveTo(32, y); g.lineTo(32 + s * len, y - len * (0.9 + rnd() * 0.6)); g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace; tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

function fernTexture() {
  // a frond: rachis plus ~24 pairs of pinnae, each a row of rounded lobes (pinnules).
  // alpha = shape, red = brightness (midribs lighter, lobe edges darker)
  const W = 128, H = 512;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), rnd = mulberry32(8);
  g.clearRect(0, 0, W, H);
  const n = 24;
  for (let k = 0; k < n; k++) {
    const t = k / (n - 1), y = H - 8 - t * (H - 20);
    const len = 58 * Math.sin(Math.PI * (0.1 + 0.9 * t)) * (1 - t * 0.4) + 3;
    for (const s of [-1, 1]) {
      g.save(); g.translate(W / 2, y); g.rotate(s * (1.1 - t * 0.35));
      const lobes = Math.max(2, Math.round(len / 5));
      for (let j = 0; j < lobes; j++) {
        const u = j / lobes, r = (4.6 - u * 2.6) * (1 - t * 0.35);
        const yy = -u * len - 2;
        g.fillStyle = `rgb(${Math.round(120 + rnd() * 60)},0,0)`;
        g.beginPath(); g.ellipse(-r * 0.55, yy, r, r * 0.8, 0, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.ellipse(r * 0.55, yy, r, r * 0.8, 0, 0, Math.PI * 2); g.fill();
      }
      g.strokeStyle = 'rgb(235,0,0)'; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -len); g.stroke();
      g.restore();
    }
  }
  g.strokeStyle = 'rgb(200,0,0)'; g.lineWidth = 3.2;
  g.beginPath(); g.moveTo(W / 2, H); g.lineTo(W / 2, 6); g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 4;
  return tex;
}

// ---------------------------------------------------------------- the flora
export class Flora {
  constructor(scene, terrain, grass, opts = {}) {
    this.grass = grass;
    const U = grass.uniforms;
    this.shared = U;
    this.uPlume = { value: new THREE.Color('#d9c7b8') };
    this.uPlumeShow = { value: 1 };
    this.uFern = { value: new THREE.Color('#3f6b2a') };
    this.plumes = this.makePlumes(scene, opts.plumes ?? 7000, 52);
    this.ferns = this.makeFerns(scene, opts.ferns ?? 3600, 64);
    this.reeds = this.makeReeds(scene, terrain);
    // photo grass clumps over the blades; registered as grass layers so the reflection pass
    // skips them and grass.setDensity (adaptive quality) thins them with the blades
    this.cards = new GrassCards(scene, grass);
    grass.layers.push(...this.cards.layers);
    // sedges and rushes on the waterline (static; these do reflect)
    this.sedges = shoreClumps(scene, terrain, grass, { LAKE, DOCK, WATER_LEVEL });
  }

  wrapped(count, tile, seed) {
    const rnd = mulberry32(seed);
    const offs = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      offs[i * 4] = (rnd() - 0.5) * tile; offs[i * 4 + 1] = (rnd() - 0.5) * tile;
      offs[i * 4 + 2] = rnd() * Math.PI * 2; offs[i * 4 + 3] = rnd();
    }
    return offs;
  }

  makePlumes(scene, count, tile) {
    const geo = new THREE.InstancedBufferGeometry().copy(plumeGeometry());
    geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(this.wrapped(count, tile, 31), 4));
    geo.instanceCount = count; geo.userData.full = count;
    const uniforms = { ...this.shared, uTile: { value: tile }, uPlume: this.uPlume, uPlumeShow: this.uPlumeShow, uFeather: { value: featherTexture() } };
    const mat = new THREE.ShaderMaterial({
      uniforms, side: THREE.DoubleSide, lights: true,
      vertexShader: /* glsl */`
        ${COMMON}
        ${SHADOW_VERT}
        attribute vec4 aOff; attribute float aPart; attribute float aH;
        uniform vec3 uCamFwd; uniform float uSnow; uniform float uPlumeShow;
        varying float vPart; varying float vH; varying vec3 vWP; varying vec3 vN; varying float vVar; varying float vTip; varying vec2 vUv;
        void main(){
          vUv = uv;
          vec2 base = wrapPos(aOff.xy);
          vec2 toB = base - cameraPosition.xz;
          if (dot(toB, uCamFwd.xz) < -2.5) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
          vec4 gm = groundM(base);
          float h = groundH(base);
          float d = distance(base, uFocus.xz);
          float keep = smoothstep(0.66, 0.9, gm.b + aOff.w * 0.08) * (1.0 - gm.r) * (1.0 - gm.a) * (1.0 - gm.g * 0.8) * step(0.2, h);
          keep *= smoothstep(uTile * 0.5, uTile * 0.5 - 6.0, d);
          // clumps: plumes grow in tussocks, not evenly
          keep *= smoothstep(0.0, 0.35, snoise(base * 0.21 + 3.0) * 0.5 + 0.2 + aOff.w * 0.4);
          float H = (0.95 + 0.7 * aOff.w) * keep * (1.0 - uSnow * 0.35) * mix(1.0, step(fract(aOff.z * 2.77 + aOff.w * 5.1), 0.16), smoothstep(0.3, 0.8, uSnow));
          if (H < 0.05) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
          vec3 p = position * H; p.xz *= 1.0 - 0.5 * uSnow;      // dry stems, wasted by the frost
          // plumes only exist from late summer; in spring they're just tall leaves (no heads)
          if (aPart > 0.5) p = mix(vec3(0.0, p.y, 0.0), p, uPlumeShow);
          float a = aOff.z;
          mat2 rot = mat2(cos(a), -sin(a), sin(a), cos(a));
          p.xz = rot * p.xz;
          // heavy heads swing slowly and lean downwind
          float t = aH;
          float gust = snoise(base * 0.035 - vec2(uTime * 0.35, uTime * 0.12)) * 0.5 + 0.5;
          float sway = sin(uTime * 1.6 + aOff.z * 5.0 + base.x * 0.4) * 0.12 + sin(uTime * 3.7 + aOff.w * 9.0) * 0.03;
          vec2 windDir = normalize(vec2(0.8, 0.45));
          float bend = (gust * uWind * 0.9 + sway * (0.4 + uWind) + 0.08) * t * t * H;
          p.xz += windDir * bend;
          p.y -= bend * bend * 0.35;
          vec2 away = base - uPush.xy; float pd = length(away);
          float push = smoothstep(uPush.w + 0.3, 0.0, pd) * t * H;
          p.xz += normalize(away + 0.0001) * push * 0.8; p.y -= push * 0.3;
          // a bed pressed flat (grass.pushOverride, e.g. lying down): blades lie over, outward
          float flatK = uPush.z * smoothstep(uPush.w, uPush.w * 0.5, length(away));
          p.y *= mix(1.0, 0.1, flatK);
          p.xz += normalize(away + 0.0001) * flatK * t * H * 0.75;
          vec3 wp = vec3(base.x, h - 0.03, base.y) + p;
          vec3 nL = normalize(vec3((uv.x - 0.5), 0.6, 1.0)); nL.xz = rot * nL.xz;
          vN = nL; vPart = aPart; vH = t; vWP = wp; vVar = aOff.w; vTip = smoothstep(0.65, 1.0, t);
          setShadowCoord(wp + vec3(0.0, 0.06, 0.0));
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }`,
      fragmentShader: /* glsl */`
        ${FRAG_HEAD}
        uniform vec3 uBase, uTip, uPlume; uniform sampler2D uFeather;
        varying float vPart; varying float vH; varying vec3 vWP; varying vec3 vN; varying float vVar; varying float vTip; varying vec2 vUv;
        void main(){
          // seed heads are feathery: fine barbs cut from an alpha texture, not a solid ribbon
          if (vPart > 0.5 && texture2D(uFeather, vUv).a < 0.5) discard;
          vec3 stemC = mix(uBase * 0.5, uTip * vec3(1.1, 1.0, 0.72), smoothstep(0.0, 0.9, vH));
          vec3 plumeC = uPlume * (0.85 + 0.3 * vVar);
          vec3 col = mix(stemC, plumeC, step(0.5, vPart));
          col = mix(col, vec3(0.88, 0.9, 0.95), uSnow * 0.6 * step(0.5, vPart));
          vec3 N = normalize(gl_FrontFacing ? vN : -vN);
          N = normalize(mix(N, vec3(0.0, 1.0, 0.0), 0.3));
          // the feathery heads are thin and glow when the low sun is behind them
          vec3 lit = foliageLight(col, N, vWP, mix(vH, 1.0, vPart), mix(0.15, -0.6, vPart), uSunDir, uSunCol, uAmb * 0.95, 0.65 + 0.35 * vH);
          gl_FragColor = vec4(applyFog(lit, vWP), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.name = 'plumes';
    scene.add(mesh);
    return mesh;
  }

  makeFerns(scene, count, tile) {
    const geo = new THREE.InstancedBufferGeometry().copy(fernGeometry());
    geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(this.wrapped(count, tile, 47), 4));
    geo.instanceCount = count; geo.userData.full = count;
    const uniforms = { ...this.shared, uTile: { value: tile }, uFern: this.uFern, uMap: { value: fernTexture() } };
    const mat = new THREE.ShaderMaterial({
      uniforms, side: THREE.DoubleSide, lights: true,
      vertexShader: /* glsl */`
        ${COMMON}
        ${SHADOW_VERT}
        attribute vec4 aOff; attribute float aPart; attribute float aH;
        uniform vec3 uCamFwd; uniform float uSnow;
        varying vec2 vUv; varying vec3 vWP; varying vec3 vN; varying float vVar; varying float vH;
        void main(){
          vec2 base = wrapPos(aOff.xy);
          vec2 toB = base - cameraPosition.xz;
          if (dot(toB, uCamFwd.xz) < -3.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
          vec4 gm = groundM(base);
          float h = groundH(base);
          float d = distance(base, uFocus.xz);
          float keep = smoothstep(0.16, 0.42, gm.g + (aOff.w - 0.5) * 0.2) * (1.0 - gm.r) * (1.0 - gm.a) * step(0.3, h);
          keep *= smoothstep(uTile * 0.5, uTile * 0.5 - 7.0, d);
          keep *= smoothstep(-0.15, 0.2, snoise(base * 0.09 + 11.0) + aOff.w * 0.5 - 0.05);
          float S = (0.7 + 0.75 * aOff.w) * keep * (1.0 - uSnow * 0.6);
          if (S < 0.05) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
          vec3 p = position * S;
          float a = aOff.z; mat2 rot = mat2(cos(a), -sin(a), sin(a), cos(a));
          p.xz = rot * p.xz;
          // fronds bob gently; the tips more than the crown
          float r = length(position.xz);
          float sway = (sin(uTime * 1.3 + aOff.z * 4.0 + aPart * 6.28) * 0.5 + 0.5) * uWind * 0.06 * r * S;
          p.y += sway - 0.02;
          vec2 away = base - uPush.xy; float pd = length(away);
          float push = smoothstep(uPush.w + 0.4, 0.0, pd) * r * S;
          p.xz += normalize(away + 0.0001) * push * 0.5; p.y -= push * 0.2;
          // a bed pressed flat (grass.pushOverride, e.g. lying down): blades lie over, outward
          float flatK = uPush.z * smoothstep(uPush.w, uPush.w * 0.5, length(away));
          p.y *= mix(1.0, 0.1, flatK);
          p.xz += normalize(away + 0.0001) * flatK * r * S * 0.75;
          vec3 wp = vec3(base.x, h - 0.02, base.y) + p;
          vN = normalize(vec3(0.0, 1.0, 0.0) + vec3(position.x, 0.0, position.z) * 0.6);
          vN.xz = rot * vN.xz;
          vUv = uv; vWP = wp; vVar = aOff.w; vH = r;
          setShadowCoord(wp + vec3(0.0, 0.08, 0.0));
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }`,
      fragmentShader: /* glsl */`
        ${FRAG_HEAD}
        uniform sampler2D uMap; uniform vec3 uFern;
        varying vec2 vUv; varying vec3 vWP; varying vec3 vN; varying float vVar; varying float vH;
        void main(){
          vec4 fx = texture2D(uMap, vec2(vUv.x, 1.0 - vUv.y));
          if (fx.a < 0.5) discard;
          // deep green crowns, fresher yellow-green growth toward the tips, plant-to-plant variety
          vec3 col = uFern * (0.7 + 0.5 * vVar) * mix(0.62, 1.1, vUv.y) * (0.55 + 0.6 * fx.r);
          col = mix(col, col * vec3(1.15, 1.12, 0.7), smoothstep(0.6, 1.0, vUv.y) * 0.5);
          vec3 N = normalize(gl_FrontFacing ? vN : -vN);
          vec3 lit = foliageLight(col, N, vWP, vUv.y, 0.3, uSunDir, uSunCol, uAmb * 0.9, 0.4 + 0.6 * vUv.y);
          gl_FragColor = vec4(applyFog(lit, vWP), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.name = 'ferns';
    scene.add(mesh);
    return mesh;
  }

  makeReeds(scene, terrain) {
    // walk the shoreline once and plant clumps in the shallows (water depth 0 … 0.45 m)
    const rnd = mulberry32(73);
    const reeds = [], tails = [];
    for (let i = 0; i < 3800; i++) {
      const th = rnd() * Math.PI * 2;
      const ld = 0.93 + rnd() * 0.12;
      const x = LAKE.x + Math.cos(th) * LAKE.rx * ld, z = LAKE.z + Math.sin(th) * LAKE.rz * ld;
      const h = terrain.height(x, z);
      if (h > WATER_LEVEL + 0.12 || h < WATER_LEVEL - 0.5) continue;
      if (Math.abs(x - DOCK.x) < 6 && z > DOCK.z - DOCK.len - 6 && z < DOCK.z + 6) continue;   // keep the dock clear
      { const [lx, lz] = khataLocal(x, z); if (khataChannelDist(lx, lz) < 2.4) continue; }                      // and the way out of the boat shed
      // clumps: density follows slow noise around the shore
      const dens = 0.5 + 0.5 * Math.sin(th * 7.0 + 1.3) * Math.sin(th * 3.1 + 0.4);
      if (rnd() > dens * 0.9 + 0.1) continue;
      const n = 5 + Math.floor(rnd() * 10);
      for (let k = 0; k < n; k++) {
        const ox = x + (rnd() - 0.5) * 1.1, oz = z + (rnd() - 0.5) * 1.1;
        const oh = Math.max(terrain.height(ox, oz), WATER_LEVEL - 0.55);
        const deep = WATER_LEVEL - oh;
        if (rnd() < 0.12) tails.push(ox, oh, oz, rnd() * Math.PI * 2, 1.4 + rnd() * 0.6 + deep, rnd());
        else reeds.push(ox, oh, oz, rnd() * Math.PI * 2, (0.9 + rnd() * 1.3) * (rnd() < 0.2 ? 0.55 : 1) + deep, rnd());
      }
    }
    const mk = (geoSrc, data, name) => {
      const n = data.length / 6;
      const geo = new THREE.InstancedBufferGeometry().copy(geoSrc);
      const a = new Float32Array(n * 4), b = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        a[i * 4] = data[i * 6]; a[i * 4 + 1] = data[i * 6 + 1]; a[i * 4 + 2] = data[i * 6 + 2]; a[i * 4 + 3] = data[i * 6 + 3];
        b[i * 4] = data[i * 6 + 4]; b[i * 4 + 1] = data[i * 6 + 5];
      }
      geo.setAttribute('aPos', new THREE.InstancedBufferAttribute(a, 4));
      geo.setAttribute('aSize', new THREE.InstancedBufferAttribute(b, 4));
      geo.instanceCount = n;
      const mat = new THREE.ShaderMaterial({
        uniforms: { ...this.shared },
        side: THREE.DoubleSide, lights: true,
        vertexShader: /* glsl */`
          ${COMMON}
          ${SHADOW_VERT}
          attribute vec4 aPos; attribute vec4 aSize; attribute float aPart; attribute float aH;
          uniform float uSnow;
          varying float vPart; varying float vH; varying vec3 vWP; varying vec3 vN; varying float vVar;
          void main(){
            float H = aSize.x * (1.0 - uSnow * 0.3);
            vec3 p = position * H;
            float a = aPos.w; mat2 rot = mat2(cos(a), -sin(a), sin(a), cos(a));
            p.xz = rot * p.xz;
            float t = aH;
            float gust = snoise(aPos.xz * 0.03 - vec2(uTime * 0.3, uTime * 0.1)) * 0.5 + 0.5;
            float sway = sin(uTime * 1.9 + aPos.w * 4.0 + aPos.x * 0.3) * 0.1 + sin(uTime * 4.3 + aSize.y * 7.0) * 0.025;
            vec2 windDir = normalize(vec2(0.8, 0.45));
            float bend = (gust * uWind * 0.7 + sway * (0.4 + uWind) + 0.05) * t * t * H * 0.6;
            p.xz += windDir * bend; p.y -= bend * bend * 0.3;
            vec2 away = aPos.xz - uPush.xy; float pd = length(away);
            float push = smoothstep(uPush.w + 0.2, 0.0, pd) * t * H;
            p.xz += normalize(away + 0.0001) * push * 0.6;
            vec3 wp = aPos.xyz + p;
            vec3 nL = normalize(vec3(uv.x - 0.5, 0.3, 1.0)); nL.xz = rot * nL.xz;
            vN = nL; vPart = aPart; vH = t; vWP = wp; vVar = aSize.y;
            setShadowCoord(wp + vec3(0.0, 0.05, 0.0));
            gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
          }`,
        fragmentShader: /* glsl */`
          ${FRAG_HEAD}
          uniform vec3 uBase, uTip;
          varying float vPart; varying float vH; varying vec3 vWP; varying vec3 vN; varying float vVar;
          void main(){
            // below the waterline the stems are dark and muddy
            float wet = smoothstep(0.1, -0.05, vWP.y);
            vec3 leaf = mix(uBase * 0.55, uTip * vec3(0.95, 1.0, 0.7), smoothstep(0.0, 0.9, vH)) * (0.8 + 0.4 * vVar);
            leaf = mix(leaf, vec3(0.58, 0.5, 0.33), smoothstep(0.7, 1.0, vH) * 0.4 * vVar);
            vec3 head = vec3(0.3, 0.19, 0.11) * (0.85 + 0.3 * vVar);
            vec3 col = mix(leaf, head, step(0.5, vPart)) * (1.0 - wet * 0.55);
            vec3 N = normalize(gl_FrontFacing ? vN : -vN);
            vec3 lit = foliageLight(col, N, vWP, vH, mix(0.0, 0.9, step(0.5, vPart)), uSunDir, uSunCol, uAmb * 0.95, 0.6 + 0.4 * vH);
            gl_FragColor = vec4(applyFog(lit, vWP), 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false; mesh.name = name;
      scene.add(mesh);
      return mesh;
    };
    const group = [mk(reedGeometry(), reeds, 'reeds'), mk(cattailGeometry(), tails, 'cattails')];
    this.reedCount = reeds.length / 6 + tails.length / 6;
    return group;
  }

  setDensity(f) {
    for (const m of [this.plumes, this.ferns]) m.geometry.instanceCount = Math.round(m.geometry.userData.full * f);
  }

  update(env) {
    // susuki: no heads in spring, red-brown young plumes in summer, silver-white in autumn, dry in winter
    const spring = env.springW ?? 0, summer = env.summerW ?? 0, autumn = env.autumnW ?? 0, winter = env.winterW ?? 0;
    this.uPlumeShow.value = Math.min(1, summer * 0.85 + autumn + winter);
    this.uPlume.value.setRGB(0.46, 0.3, 0.25).multiplyScalar(summer)
      .add(_c.setRGB(0.93, 0.89, 0.84).multiplyScalar(autumn))
      .add(_c.setRGB(0.6, 0.52, 0.4).multiplyScalar(winter + spring));
    // ferns: fresh green, deep green, bronze, then brown under the snow
    this.uFern.value.setRGB(0.3, 0.52, 0.2).multiplyScalar(spring)
      .add(_c.setRGB(0.22, 0.4, 0.15).multiplyScalar(summer))
      .add(_c.setRGB(0.55, 0.32, 0.12).multiplyScalar(autumn))
      .add(_c.setRGB(0.34, 0.25, 0.15).multiplyScalar(winter));
  }
}
const _c = new THREE.Color();
