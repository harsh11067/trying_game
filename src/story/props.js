// The things the story is told with: the broken lantern frame he carried for fifteen years, the same lantern mended,
// the beacon on the ridge, two cups, a folded blanket. All built here, in metres.
import * as THREE from 'three';
import { mulberry32 } from '../core/noise.js';
import { fuse } from '../render/still.js';

const V = THREE.Vector3;
const base = import.meta.env.BASE_URL;
const load = (() => { const tl = new THREE.TextureLoader(); return (p, srgb = true) => { const t = tl.load(base + p); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }; })();

// a split-bamboo or cedar stick from a to b, a little bent and never quite round
function stick(a, b, r, rnd, bend = 0.004, seg = 6) {
  const d = new V().subVectors(b, a), n = new V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(d).normalize().multiplyScalar(bend);
  const c = new THREE.CatmullRomCurve3([a.clone(), a.clone().lerp(b, 0.33).add(n), a.clone().lerp(b, 0.7).addScaledVector(n, 0.6), b.clone()]);
  const g = new THREE.TubeGeometry(c, seg, r, 5, false), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, uv.getY(i) * 0.12 + a.x * 3, uv.getX(i) * d.length() * 2.2);
  return g;
}
const mesh = (g, m, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; return o; };

// washi: long kozo fibres in thin paper, brighter where the flame stands behind it
function washi() {
  const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d'), rnd = mulberry32(77);
  g.fillStyle = '#efe2c6'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 1500; i++) { const x = rnd() * S, y = rnd() * S, a = rnd() * 6.28, l = 12 + rnd() * 46; g.strokeStyle = rnd() < 0.55 ? `rgba(255,250,236,${0.1 + rnd() * 0.25})` : `rgba(150,118,76,${0.05 + rnd() * 0.14})`; g.lineWidth = 0.5 + rnd() * 1.1; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 0.6) * l * 0.5, y + Math.sin(a + 0.6) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(120,86,50,${0.05 + rnd() * 0.08})`; g.beginPath(); g.arc(rnd() * S, rnd() * S, 1 + rnd() * 3, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}

// A six-sided hand lantern, 34 cm tall, hanging from the top of its wire handle (the origin). Broken: one rib gone, one
// snapped, the hoops sprung, a shred of paper left. Mended: a pale new rib among the old ones, fresh washi, a flame.
export function makeLantern({ broken = false } = {}) {
  const g = new THREE.Group(), rnd = mulberry32(broken ? 5 : 5), R = 0.092, H = 0.235, TOP = -0.15, BOT = TOP - H;
  const grain = load('textures/room/grain.jpg'), old = new THREE.MeshStandardMaterial({ map: grain, color: '#6d4d34', roughness: 0.86 }), fresh = new THREE.MeshStandardMaterial({ map: grain, color: '#d8b078', roughness: 0.7 });
  const cane = new THREE.MeshStandardMaterial({ map: grain, color: '#8d6e42', roughness: 0.8 }), wire = new THREE.MeshStandardMaterial({ color: '#3b3531', roughness: 0.55, metalness: 0.6 });
  const at = (k, r, y) => new V(Math.cos((k / 6) * Math.PI * 2 + 0.26) * r, y, Math.sin((k / 6) * Math.PI * 2 + 0.26) * r);
  // the two hexagons, each side its own piece, ends crossing a little like real joinery
  for (const [y, r, th] of [[TOP, R, 0.0052], [TOP - 0.018, R, 0.0036], [BOT, R * 1.03, 0.0056], [BOT + 0.02, R * 1.03, 0.0036]]) for (let k = 0; k < 6; k++) {
    const a = at(k, r, y), b = at(k + 1, r, y), e = b.clone().sub(a).multiplyScalar(0.07); g.add(mesh(stick(a.sub(e), b.add(e), th, rnd, 0.0008, 2), old));
  }
  // the floor and its candle spike
  for (let k = 0; k < 3; k++) g.add(mesh(stick(at(k, R, BOT), at(k + 3, R, BOT), 0.0036, rnd, 0.0005, 2), old));
  const pan = mesh(new THREE.CylinderGeometry(0.026, 0.02, 0.006, 14), wire); pan.position.y = BOT + 0.008; g.add(pan);
  // the six ribs
  const MISSING = 2, SNAPPED = 4;
  for (let k = 0; k < 6; k++) {
    const a = at(k, R, TOP + 0.012), b = at(k, R * 1.03, BOT - 0.012);
    if (broken && k === MISSING) { g.add(mesh(stick(b, b.clone().lerp(a, 0.1).add(new V(0.004, 0, 0.003)), 0.0042, rnd, 0.001, 2), old)); continue; }
    if (broken && k === SNAPPED) {
      const m = a.clone().lerp(b, 0.46); g.add(mesh(stick(a, m.clone().add(new V(-0.012, 0, -0.016)), 0.0042, rnd, 0.002), old), mesh(stick(b, m.clone().add(new V(0.014, -0.012, 0.008)), 0.0042, rnd, 0.002), old)); continue;
    }
    g.add(mesh(stick(a, b, 0.0043, rnd, broken ? 0.003 : 0.0012), !broken && (k === MISSING || k === SNAPPED) ? fresh : old));
  }
  // thin bamboo hoops round the ribs
  for (let h = 0; h < 5; h++) {
    const y = TOP - 0.036 - h * 0.0405, r = R * 1.045, pts = [], open = broken && (h === 1 || h === 3), n = 40, end = open ? 27 : n;
    for (let i = 0; i <= end; i++) { const u = (i / n) * Math.PI * 2 + 1.2, k6 = 1 - 0.045 * (0.5 - 0.5 * Math.cos(u * 6 - 1.56)), loose = open ? Math.max(0, i - 19) / 8 : 0; pts.push(new V(Math.cos(u) * r * k6 * (1 + loose * 0.35), y - loose * loose * 0.05 + (broken ? Math.sin(u * 2 + h) * 0.003 : 0), Math.sin(u) * r * k6 * (1 + loose * 0.35))); }
    g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, !open), 60, 0.0016, 4, !open), cane));
  }
  // the bail: wire up from two corners to a turned wooden grip under his fingers
  const bail = new THREE.CatmullRomCurve3([at(0, R, TOP), at(0, R * 0.9, TOP + 0.05), new V(0.05, -0.022, 0.012), new V(0, -0.004, 0), new V(-0.05, -0.022, -0.012), at(3, R * 0.9, TOP + 0.05), at(3, R, TOP)]);
  g.add(mesh(new THREE.TubeGeometry(bail, 40, 0.0017, 5), wire));
  const gr = mesh(new THREE.CapsuleGeometry(0.0085, 0.07, 4, 10), old); gr.rotation.z = Math.PI / 2; gr.rotation.y = -0.25; gr.position.y = -0.004; g.add(gr);
  const paper = washi();
  if (broken) {
    // what is left of the paper: a torn, yellowed strip along one rib
    const sh = new THREE.Shape(); sh.moveTo(0, 0); for (const [x, y] of [[0.03, 0.004], [0.036, -0.02], [0.022, -0.034], [0.031, -0.052], [0.013, -0.075], [0.017, -0.098], [0.002, -0.118]]) sh.lineTo(x, y); sh.lineTo(0, 0);
    const m = new THREE.MeshStandardMaterial({ map: paper, color: '#b89c6c', roughness: 1, side: THREE.DoubleSide }); paper.repeat.set(5, 5);
    for (const [k, y, s] of [[0, TOP - 0.02, 1], [5, TOP - 0.1, 0.8]]) { const o = mesh(new THREE.ShapeGeometry(sh), m); const a = at(k, R * 1.01, y), b = at(k + 1, R, y); o.position.copy(a); o.scale.setScalar(s); o.rotation.y = Math.atan2(-(b.z - a.z), b.x - a.x) + 0.12; g.add(o); }
  } else {
    // paper round all six sides, lit from the flame inside
    const geo = new THREE.CylinderGeometry(R * 1.03, R * 1.06, H - 0.004, 6, 10, true, Math.PI / 2 - 0.26 - Math.PI / 3); paper.repeat.set(2, 1);
    const m = new THREE.MeshStandardMaterial({ map: paper, emissiveMap: paper, emissive: new THREE.Color('#ff9a45'), emissiveIntensity: 1, color: '#e9d9b8', roughness: 1, side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vLy;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLy = position.y;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLy;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n float fl = exp(-pow((vLy + 0.045) / 0.075, 2.0)); totalEmissiveRadiance *= 0.28 + 1.5 * fl; totalEmissiveRadiance = mix(totalEmissiveRadiance, totalEmissiveRadiance * vec3(1.0, 1.25, 1.5), fl * 0.5);');
    };
    m.customProgramCacheKey = () => 'nao-washi';
    const o = mesh(geo, m, false); o.position.y = (TOP + BOT) / 2; g.add(o); g.userData.paper = m;
    const candle = mesh(new THREE.CylinderGeometry(0.009, 0.01, 0.05, 10), new THREE.MeshStandardMaterial({ color: '#f1e3c4', roughness: 0.6 })); candle.position.y = BOT + 0.036; g.add(candle);
  }
  g.userData.centre = new V(0, (TOP + BOT) / 2, 0);
  return g;
}

// A soft round glow that keeps its size in the world.
export function glow(size, color = '#ffb060', k = 1) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.07, 'rgba(255,246,226,0.8)'); gr.addColorStop(0.2, 'rgba(255,214,160,0.24)'); gr.addColorStop(0.5, 'rgba(255,170,90,0.05)'); gr.addColorStop(1, 'rgba(255,150,70,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), color: new THREE.Color(color).multiplyScalar(k), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
  s.scale.setScalar(size); s.renderOrder = 7; return s;
}

const FLAME = `uniform float uTime, uF; varying vec2 vUv; varying float vS;
  float h(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
  float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
  void main(){
    vec2 u = vec2(vUv.x * 2.0 - 1.0, vUv.y); float t = uTime * 1.5 + vS * 17.0;
    // tongues: the noise climbs, and the higher it gets the more it tears the flame apart
    float w = n(vec2(u.x * 1.7 + vS * 9.0, u.y * 2.2 - t * 1.5)) * 0.62 + n(vec2(u.x * 4.3, u.y * 5.0 - t * 2.9)) * 0.28 + n(vec2(u.x * 9.0, u.y * 11.0 - t * 4.6)) * 0.1;
    u.x += (n(vec2(u.y * 2.0 - t * 1.2, vS * 5.0)) - 0.5) * 0.7 * u.y;
    float body = 1.0 - abs(u.x) / (0.82 * pow(max(1.0 - u.y, 0.0), 0.62) + 0.02);
    float f = body * 1.25 + (w - 0.5) * (0.9 + 1.9 * u.y) - u.y * 0.62 * (1.6 - uF * 0.6);
    f *= smoothstep(0.0, 0.09, u.y) * smoothstep(1.0, 0.8, abs(vUv.x * 2.0 - 1.0));
    float a = smoothstep(0.02, 0.5, f), hot = smoothstep(0.35, 1.05, f);
    vec3 c = mix(vec3(1.7, 0.32, 0.03), vec3(3.4, 1.75, 0.5), hot); c = mix(c, vec3(4.2, 3.0, 1.6), smoothstep(0.75, 1.25, f) * (1.0 - u.y));
    gl_FragColor = vec4(c * a * uF, a * uF * 0.6);
  }`;
export function makeFlames(w, h, n = 5) {
  const mat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uF: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, toneMapped: false,
    // cards that always turn to the eye about their own upright, so the fire is never seen edge on
    vertexShader: `attribute float aS; varying vec2 vUv; varying float vS; void main(){ vUv = uv; vS = aS; vec4 c = modelMatrix * vec4(cos(aS * 6.28) * ${(w * 0.17).toFixed(3)}, 0.0, sin(aS * 6.28) * ${(w * 0.17).toFixed(3)}, 1.0); vec3 r = normalize(cross(vec3(0, 1, 0), cameraPosition - c.xyz)); vec4 q = vec4(c.xyz + r * position.x + vec3(0, position.y, 0), 1.0); gl_Position = projectionMatrix * viewMatrix * q; }`, fragmentShader: FLAME });
  const g = new THREE.Group(); mat.forceSinglePass = true;
  for (let i = 0; i < n; i++) { const k = 1 - i * 0.09, q = new THREE.PlaneGeometry(w * k, h * k).translate(0, h * k * 0.5, 0); q.setAttribute('aS', new THREE.Float32BufferAttribute(new Array(q.attributes.position.count).fill((i + 0.3) / n), 1)); const o = new THREE.Mesh(q, mat); o.frustumCulled = false; o.renderOrder = 5; g.add(o); }
  g.userData.mat = mat; return g;
}

// The beacon: an iron fire basket on three legs over a ring of stones, the kind that marked a pass at night.
export function makeBeacon(firewood) {
  const g = new THREE.Group(), rnd = mulberry32(19), iron = new THREE.MeshStandardMaterial({ color: '#4a3f38', roughness: 0.78, metalness: 0.55 });
  iron.userData.rust = true;
  const tube = (pts, r, closed = false, n = 24) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), n, r, 6, closed), iron);
  const ring = (y, r, t) => { const o = mesh(new THREE.TorusGeometry(r, t, 6, 36), iron); o.rotation.x = Math.PI / 2; o.position.y = y; g.add(o); };
  const Y = 1.12;                                              // the basket's floor
  for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), P = (r, y) => new V(c * r, y, s * r); g.add(tube([P(0.1, Y - 0.02), P(0.24, Y + 0.03), P(0.35, Y + 0.2), P(0.42, Y + 0.44), P(0.5 + rnd() * 0.02, Y + 0.62)], 0.012)); }
  ring(Y - 0.01, 0.12, 0.014); ring(Y + 0.12, 0.31, 0.012); ring(Y + 0.32, 0.395, 0.013); ring(Y + 0.54, 0.462, 0.016);
  for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + 0.4, c = Math.cos(a), s = Math.sin(a), P = (r, y) => new V(c * r, y, s * r); g.add(tube([P(0.3, Y + 0.1), P(0.22, Y - 0.25), P(0.3, Y - 0.62), P(0.52, -0.06)], 0.024)); }
  ring(Y - 0.42, 0.235, 0.012);
  // stones round its feet
  const rock = new THREE.MeshStandardMaterial({ color: '#8b867d', roughness: 0.96, map: load('textures/khata/plaster.webp') });
  for (let k = 0; k < 13; k++) {
    const q = new THREE.IcosahedronGeometry(0.17 + rnd() * 0.09, 2), p = q.attributes.position, sx = 1 + rnd() * 0.5, sy = 0.6 + rnd() * 0.3, o1 = rnd() * 9;
    for (let i = 0; i < p.count; i++) { const v = new V().fromBufferAttribute(p, i), n = 1 + 0.13 * Math.sin(v.x * 17 + o1) * Math.cos(v.z * 13 + o1) + 0.08 * Math.sin(v.y * 29 + o1); v.multiplyScalar(n); v.x *= sx; v.y *= sy; p.setXYZ(i, v.x, v.y, v.z); }
    q.computeVertexNormals(); const o = mesh(q, rock), a = (k / 13) * Math.PI * 2; o.position.set(Math.cos(a) * (0.66 + rnd() * 0.09), 0.04, Math.sin(a) * (0.66 + rnd() * 0.09)); o.rotation.y = rnd() * 6; g.add(o);
  }
  // split logs in the basket
  const logs = new THREE.Group(); logs.position.y = Y + 0.03; g.add(logs);
  if (firewood) for (let k = 0; k < 2; k++) { const f = firewood.clone(true); f.scale.multiplyScalar(k ? 0.8 : 1); f.rotation.y = 0.5 + k * 1.5; f.position.y = 0.02 + k * 0.17; logs.add(f); }
  const flames = makeFlames(0.95, 1.55, 6); flames.position.y = Y + 0.16; g.add(flames);
  const ember = glow(1.5, '#ff6a20', 0.7); ember.position.y = Y + 0.3; g.add(ember);
  const halo = glow(26, '#ff9a48', 0.55); halo.position.y = Y + 0.8; g.add(halo);
  fuse(g, (o) => o === flames || o === ember || o === halo);      // forty hoops and stones, drawn as three things
  Object.assign(g.userData, { flames, ember, halo, y: Y }); return g;
}

// Two cups for the table: thrown, a little uneven, ash glaze running down over iron slip.
export function makeCups() {
  const g = new THREE.Group();
  for (const [x, z, r, c, s] of [[-0.075, 0.02, 0.4, '#8fa39a', 1], [0.08, -0.03, 2.1, '#b7a58a', 0.94]]) {
    const pr = [[0, 0.004], [0.021, 0], [0.023, 0.005], [0.03, 0.013], [0.0355, 0.032], [0.0375, 0.06], [0.0385, 0.082], [0.0372, 0.0835], [0.0355, 0.081], [0.0345, 0.06], [0.032, 0.03], [0.022, 0.015], [0, 0.013]].map(([a, b]) => new THREE.Vector2(a, b));
    const q = new THREE.LatheGeometry(pr, 40), p = q.attributes.position, col = []; const A = new THREE.Color(c), B = new THREE.Color('#5a3c2a'), t = new THREE.Color();
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), y = p.getY(i), w = 1 + 0.018 * Math.sin(a * 2 + r) + 0.006 * Math.sin(y * 260); p.setX(i, p.getX(i) * w); p.setZ(i, p.getZ(i) * w); const run = 0.021 + 0.007 * Math.sin(a * 3 + r) + 0.004 * Math.sin(a * 7); t.copy(B).lerp(A, THREE.MathUtils.smoothstep(y, run - 0.004, run + 0.006)).multiplyScalar(0.9 + 0.1 * Math.sin(a * 11 + y * 90)); col.push(t.r, t.g, t.b); }
    q.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); q.computeVertexNormals();
    const o = mesh(q, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.25 })); o.position.set(x, 0, z); o.rotation.y = r; o.scale.setScalar(s * 1.12); g.add(o);
  }
  return g;
}

// A woollen blanket folded over a chair back. Origin on the top rail; it hangs in front (+z) and behind.
export function makeBlanket(w = 0.4, front = 0.3, back = 0.36) {
  const S = 256, cv = document.createElement('canvas'); cv.width = S; cv.height = S * 2; const c = cv.getContext('2d'), rnd = mulberry32(9);
  c.fillStyle = '#d9cdb6'; c.fillRect(0, 0, S, S * 2);
  for (const [y, h, col] of [[40, 26, '#8d3a30'], [72, 8, '#2f4858'], [88, 14, '#8d3a30'], [S * 2 - 66, 26, '#8d3a30'], [S * 2 - 82, 8, '#2f4858'], [S * 2 - 104, 14, '#8d3a30'], [S - 22, 6, '#6b7c62'], [S - 6, 12, '#2f4858'], [S + 16, 6, '#6b7c62']]) { c.fillStyle = col; c.fillRect(0, y, S, h); }
  for (let y = 0; y < S * 2; y += 2) for (let x = (y / 2) % 2 ? 0 : 2; x < S; x += 4) { c.fillStyle = `rgba(${rnd() < 0.5 ? '255,248,232' : '44,34,26'},${0.05 + rnd() * 0.13})`; c.fillRect(x, y, 2 + rnd() * 2, 2); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const n = load('textures/room/weave_n.png', false); n.repeat.set(5, 8);
  const m = new THREE.MeshPhysicalMaterial({ map: t, normalMap: n, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 1, sheen: 1, sheenRoughness: 0.55, sheenColor: new THREE.Color('#cbb79a'), side: THREE.DoubleSide }), g = new THREE.Group();
  // two layers, the fold showing at the edge; it falls in shallow pleats and swells over the rail
  for (let L = 0; L < 2; L++) {
    const NX = 26, NY = 44, q = new THREE.PlaneGeometry(1, 1, NX, NY), p = q.attributes.position, r = 0.022 + L * 0.013, F = front - L * 0.02, B = back - L * 0.014, tot = F + B + Math.PI * r;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) + 0.5, v = p.getY(i) + 0.5; let s = v * tot, y, z, nz;
      if (s < F) { y = -(F - s); z = r; nz = 1; } else if (s < F + Math.PI * r) { const a = (s - F) / r; y = Math.sin(a) * r; z = Math.cos(a) * r; nz = Math.cos(a); } else { y = -(s - F - Math.PI * r); z = -r; nz = -1; }
      const drop = Math.max(0, -y), pl = Math.sin(u * 13) * 0.55 + Math.sin(u * 23 + 1.3) * 0.3;
      p.setXYZ(i, (u - 0.5) * w * (1 - drop * 0.12) + Math.sin(drop * 9) * 0.004 + L * 0.006, y - 0.006 * Math.sin(u * 5 + 1) * drop * 6, z + nz * (pl * 0.026 * Math.min(1, drop * 5) + drop * 0.05));
    }
    q.computeVertexNormals(); g.add(mesh(q, m));
  }
  return g;
}
