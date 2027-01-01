// Procedural broadleaf / blossom trees: recursive tapered branches + painterly canopy cards.
// One generator builds the cherry trees, the peach orchard, the shoreline sitting tree
// and the giant treehouse tree.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../core/noise.js';

const V3 = THREE.Vector3;

// ---------------------------------------------------------------- shared textures
let _tex = null;
export function canopyTextures() {
  if (_tex) return _tex;
  const make = (draw) => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d'); draw(g);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4;
    return t;
  };
  const rnd = mulberry32(3);
  // blossoms: lots of little 5-petal flowers; red channel = brightness, green = centre
  const petals = (() => {
    const N = 1024, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); g.clearRect(0, 0, N, N);
    // a flower seen from anywhere: five notched petals, paler to the rim, a deep eye and a spray of stamens; turned ones are squashed
    const flower = (x, y, s, tilt, az, b) => {
      g.save(); g.translate(x, y); g.rotate(az); g.scale(1, tilt); const r0 = rnd() * 6.28;
      for (let p = 0; p < 5; p++) {
        g.save(); g.rotate(r0 + p * 1.2566); const k = b * (0.86 + rnd() * 0.22), gr = g.createRadialGradient(0, 0, s * 0.08, 0, 0, s); gr.addColorStop(0, `rgb(${Math.floor(46 * k)},30,0)`); gr.addColorStop(0.3, `rgb(${Math.floor(140 * k)},14,0)`); gr.addColorStop(0.75, `rgb(${Math.floor(214 * k)},6,0)`); gr.addColorStop(1, `rgb(${Math.min(255, Math.floor(248 * k))},4,0)`);
        g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(s * 0.3, -s * 0.52, s * 0.86, -s * 0.5, s * 0.97, -s * 0.1); g.lineTo(s * 0.86, 0); g.lineTo(s * 0.97, s * 0.1); g.bezierCurveTo(s * 0.86, s * 0.5, s * 0.3, s * 0.52, 0, 0); g.fill();
        g.strokeStyle = `rgba(${Math.floor(110 * k)},8,0,0.5)`; g.lineWidth = 1; g.stroke(); g.restore();
      }
      g.lineWidth = 1.1; for (let q = 0; q < 9; q++) { const a = rnd() * 6.28, l = s * (0.25 + rnd() * 0.22), X = Math.cos(a) * l, Y = Math.sin(a) * l; g.strokeStyle = 'rgba(190,120,0,0.8)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(X, Y); g.stroke(); g.fillStyle = 'rgb(120,255,0)'; g.beginPath(); g.arc(X, Y, 1.7, 0, 6.29); g.fill(); }
      g.restore();
    };
    const spots = [];
    for (let t = 0; t < 10; t++) {                       // thin dark twigs, flowers in bunches along them
      let x = N / 2 + (rnd() - 0.5) * 120, y = N / 2 + (rnd() - 0.5) * 120, a = (t / 10) * 6.283 + rnd() * 0.5; g.strokeStyle = 'rgb(8,40,0)'; g.lineCap = 'round';
      for (let i = 0; i < 15; i++) { const X = x + Math.cos(a) * 29, Y = y + Math.sin(a) * 29; if (Math.hypot(X - N / 2, Y - N / 2) > N * 0.44) break; g.lineWidth = 5.5 - i * 0.3; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); x = X; y = Y; a += (rnd() - 0.5) * 0.6; if (i > 0) for (let q = 0; q < 3 + rnd() * 3; q++) spots.push([x + (rnd() - 0.5) * 78, y + (rnd() - 0.5) * 78]); }
    }
    for (let i = 0; i < 150; i++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * N * 0.41;      // and bunches between the twigs, so a spray is a round handful and not a star
      spots.push([N / 2 + Math.cos(a) * r, N / 2 + Math.sin(a) * r]); }
    spots.forEach(([x, y], i) => { const k = i / spots.length; flower(x, y, 19 + rnd() * 9, 0.45 + rnd() * 0.55, rnd() * 6.28, 0.55 + 0.45 * k + rnd() * 0.08); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; return t;
  })();
  // leaves: twigs of alternate, pointed leaves. Red = leaf brightness (picks between the two
  // season leaf colours), green = shading (darker at the leaf base, the midrib lighter, edges
  // darker), alpha = cut-out. Gaps between twigs let the sky through so crowns don't read as blobs.
  const leaves = (() => {
    const N = 512, c = document.createElement('canvas'); c.width = c.height = N;
    const g = c.getContext('2d');
    g.clearRect(0, 0, N, N);
    const leaf = (x, y, ang, len) => {
      const R = Math.floor(90 + rnd() * 165), w = len * (0.36 + rnd() * 0.1);
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const P = (u, v) => [x + ca * u - sa * v, y + sa * u + ca * v];
      const grad = g.createLinearGradient(x, y, ...P(len, 0));
      grad.addColorStop(0, `rgb(${R},120,0)`); grad.addColorStop(0.55, `rgb(${R},215,0)`); grad.addColorStop(1, `rgb(${R},255,0)`);
      g.fillStyle = grad;
      g.beginPath(); g.moveTo(...P(0, 0));
      g.bezierCurveTo(...P(len * 0.25, w * 0.9), ...P(len * 0.7, w * 0.75), ...P(len, 0));
      g.bezierCurveTo(...P(len * 0.7, -w * 0.75), ...P(len * 0.25, -w * 0.9), ...P(0, 0));
      g.fill();
      g.strokeStyle = `rgb(${R},95,0)`; g.lineWidth = 1; g.stroke();
      g.strokeStyle = `rgb(${Math.min(255, R + 30)},255,0)`; g.lineWidth = 1.1;
      g.beginPath(); g.moveTo(...P(len * 0.05, 0)); g.lineTo(...P(len * 0.9, 0)); g.stroke();
    };
    const twigs = 9;
    for (let t = 0; t < twigs; t++) {
      // twigs fan out from a point below the centre, curving as they go
      const a0 = -Math.PI / 2 + (t / (twigs - 1) - 0.5) * 2.6 + (rnd() - 0.5) * 0.25;
      let x = N / 2 + (rnd() - 0.5) * 30, y = N * 0.78 + (rnd() - 0.5) * 20, a = a0;
      const L = N * (0.3 + rnd() * 0.14), steps = 14;
      const pts = [[x, y]];
      for (let i = 0; i < steps; i++) { a += (rnd() - 0.5) * 0.18; x += Math.cos(a) * L / steps; y += Math.sin(a) * L / steps; pts.push([x, y]); }
      g.strokeStyle = 'rgba(60,70,0,1)'; g.lineWidth = 2.2; g.lineCap = 'round';
      g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py))); g.stroke();
      for (let i = 2; i < pts.length; i++) {
        const [px, py] = pts[i], side = i % 2 ? 1 : -1;
        const along = i / pts.length;
        const da = Math.atan2(py - pts[i - 1][1], px - pts[i - 1][0]);
        leaf(px, py, da + side * (0.55 + rnd() * 0.4), (26 + rnd() * 16) * (0.75 + 0.35 * Math.sin(along * Math.PI)));
      }
      const [ex, ey] = pts[pts.length - 1];
      leaf(ex, ey, a, 30 + rnd() * 10);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4;
    return t;
  })();
  // bark: vertical fibrous streaks
  const bark = make((g) => {
    g.fillStyle = '#7a6a5c'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 380; i++) {
      const x = rnd() * 256, w = 1 + rnd() * 3, l = 20 + rnd() * 90, y = rnd() * 256;
      const v = Math.floor(60 + rnd() * 90);
      g.fillStyle = `rgba(${v},${v * 0.88},${v * 0.78},0.55)`;
      g.fillRect(x, y, w, l); g.fillRect(x, y - 256, w, l);
    }
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(40,30,25,0.5)'; g.fillRect(0, rnd() * 256, 256, 1 + rnd() * 2); }
  });
  bark.colorSpace = THREE.SRGBColorSpace; bark.wrapS = bark.wrapT = THREE.RepeatWrapping;
  _tex = { petals, leaves, bark };
  return _tex;
}

// ---------------------------------------------------------------- shared materials (season-driven)
export const treeUniforms = {
  uTime: { value: 0 }, uWind: { value: 0.5 },
  uLeafA: { value: new THREE.Color('#f2a7c3') }, uLeafB: { value: new THREE.Color('#ffd6e4') },
  uLeafy: { value: 0 }, uBare: { value: 0 }, uSnow: { value: 0 },
  uLift: { value: new THREE.Color(0.2, 0.18, 0.2) }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 0.8, 0.6) },
};

function barkMaterial() {
  const tex = canopyTextures();
  if (!tex.scan) { tex.scan = new THREE.TextureLoader().load(import.meta.env.BASE_URL + 'textures/trees/bark_oak.webp'); tex.scan.colorSpace = THREE.SRGBColorSpace; tex.scan.wrapS = tex.scan.wrapT = THREE.RepeatWrapping; tex.scan.anisotropy = 8; }
  const m = new THREE.MeshStandardMaterial({ map: tex.scan, bumpMap: tex.scan, bumpScale: 2.2, vertexColors: true, roughness: 0.95 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, treeUniforms);
    sh.uniforms.uShake = m.userData.uShake;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime, uWind, uShake; varying vec3 vWN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float hgt = max(transformed.y - 2.0, 0.0);
        float sway = (sin(uTime * 0.9 + transformed.x * 0.15) * 0.02 * uWind + sin(uTime * 14.0) * uShake * 0.012) * hgt;
        transformed.x += sway; transformed.z += sway * 0.6;`)
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uSnow; varying vec3 vWN;')
      .replace('#include <color_fragment>', `diffuseColor.rgb *= vColor.rgb * 2.6 + 0.02; diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), diffuseColor.rgb, 0.75);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92,0.94,0.97), uSnow * smoothstep(0.35, 0.8, vWN.y));`);
  };
  m.userData.uShake = { value: 0 };
  return m;
}

function canopyMaterial(kind = 'blossom') {
  const tex = canopyTextures();
  const m = new THREE.MeshStandardMaterial({
    map: tex.petals, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85, transparent: false,
  });
  m.alphaToCoverage = true;
  m.userData.uShake = { value: 0 };
  m.userData.uTint = { value: new THREE.Color(1, 1, 1) };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, treeUniforms);
    sh.uniforms.uShake = m.userData.uShake;
    sh.uniforms.uTint = m.userData.uTint;
    sh.uniforms.tLeaves = { value: tex.leaves };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime, uWind, uShake, uBare; attribute float aPhase, aDeep; varying float vPhase, vDeep;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = aPhase * 6.2831;
        vec3 sway = vec3(sin(uTime * 1.7 + ph), sin(uTime * 2.3 + ph * 1.3) * 0.5, cos(uTime * 1.3 + ph)) * (0.06 + 0.14 * uWind);
        sway += vec3(sin(uTime * 23.0 + ph * 3.0), cos(uTime * 19.0 + ph * 2.0), sin(uTime * 17.0 + ph)) * uShake * 0.18;
        float hgt = max(transformed.y - 2.0, 0.0) * 0.05;
        transformed += sway * (0.6 + hgt);
        transformed.x += sin(uTime * 0.9 + transformed.x * 0.15) * 0.02 * uWind * max(transformed.y - 2.0, 0.0);
        transformed *= 1.0 - uBare;
        vPhase = aPhase; vDeep = aDeep;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uLeafA, uLeafB, uTint, uLift, uSunV, uSunC; uniform float uLeafy, uSnow; uniform sampler2D tLeaves; varying float vPhase, vDeep;')
      .replace('#include <map_fragment>', `
        vec4 tp = texture2D(map, vMapUv);
        vec4 tl = texture2D(tLeaves, vMapUv);
        float alphaC = mix(tp.a, tl.a, uLeafy);
        float bright = mix(tp.r, tl.r, uLeafy);
        vec3 c = mix(uLeafA, uLeafB, bright) * uTint;
        c *= 0.82 + 0.3 * vPhase; 
        c *= mix(1.0, 0.5 + 0.55 * tl.g, uLeafy);     // leaf shading baked in the green channel
        float bl = 1.0 - uLeafy, lum = smoothstep(0.16, 0.94, tp.r);
        // a petal: rose at the heart, nearly white at the rim, each flower a little apart from its neighbour
        c = mix(c, mix(uLeafA * vec3(0.92, 0.62, 0.68), mix(uLeafB, vec3(1.0, 0.94, 0.94), 0.45), pow(lum, 1.25)) * (0.42 + 0.62 * lum) * (0.86 + 0.24 * vPhase) * uTint, bl);
        c *= mix(mix(vec3(0.36, 0.40, 0.46), vec3(0.62, 0.45, 0.48), bl), vec3(1.0), vDeep);      // the inside of a crown is dim, and coloured by its own light
        c = mix(c, vec3(1.0, 0.8, 0.42), tp.g * bl * 0.7); c = mix(c, vec3(0.13, 0.07, 0.055), bl * smoothstep(0.16, 0.03, tp.r) * (1.0 - tp.g));
        c = mix(c, vec3(0.95,0.97,1.0), uSnow * 0.5);
        diffuseColor.rgb *= c;
        // keep crowns full in the distance: mip averaging would otherwise thin the cut-out
        vec2 tsz = vMapUv * mix(1024.0, 384.0, uLeafy);
        float mip = max(0.0, 0.5 * log2(max(dot(dFdx(tsz), dFdx(tsz)), dot(dFdy(tsz), dFdy(tsz)))));
        diffuseColor.a *= alphaC * (1.0 + mip * mix(0.13, 0.25, uLeafy));
        { vec3 gq = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); diffuseColor.a *= smoothstep(0.16, 0.46, abs(dot(gq, normalize(vViewPosition)))); }     // a card seen on its edge is not there`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { // relief: each flower catches the light by itself, each spray leans its own way
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), cg = normalize(cross(sx, sy)), N0 = normalize(mix(normal, cg, 0.38)), R1 = cross(sy, N0), R2 = cross(N0, sx); float dt = dot(sx, R1); vec2 dB = vec2(dFdx(bright), dFdy(bright)) * 0.022;
          normal = normalize(abs(dt) * N0 - sign(dt) * (dB.x * R1 + dB.y * R2)); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // petals are thin: light leaks through them, so the shaded side of a canopy never goes dead
        vec3 viewSun = normalize((viewMatrix * vec4(uSunV, 0.0)).xyz);
        float thru = pow(max(dot(-normalize(vViewPosition), viewSun), 0.0), 3.0) * (0.35 + 0.65 * vDeep);      // the sun behind the tree, seen through it
        totalEmissiveRadiance += diffuseColor.rgb * (uLift * mix(vec3(0.98, 0.66, 0.60), vec3(0.9), uLeafy) * (0.75 + 0.5 * vPhase) + uSunC * mix(vec3(1.0, 0.8, 0.78), vec3(1.0), uLeafy) * (thru + 0.10) * mix(0.85, 0.22, uLeafy));`);
  };
  return m;
}

let _depthMat = null;
function canopyDepthMaterial() {
  if (_depthMat) return _depthMat;
  _depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: canopyTextures().petals, alphaTest: 0.45, side: THREE.DoubleSide });
  // the shadow follows the year too: blossom, then leaves, then only the branches
  _depthMat.onBeforeCompile = (sh) => {
    sh.uniforms.uBare = treeUniforms.uBare; sh.uniforms.uLeafy = treeUniforms.uLeafy; sh.uniforms.tLeaves = { value: canopyTextures().leaves };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uBare;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed *= 1.0 - uBare;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLeafy; uniform sampler2D tLeaves;').replace('#include <map_fragment>', 'diffuseColor.a *= mix(texture2D(map, vMapUv).a, texture2D(tLeaves, vMapUv).a, uLeafy);');
  };
  _depthMat.customProgramCacheKey = () => 'canopy-depth';
  return _depthMat;
}

// ---------------------------------------------------------------- generator
export function growTree(seed, o) {
  const rnd = mulberry32(seed);
  const opts = Object.assign({
    trunkLen: 3.2, trunkRad: 0.28, maxDepth: 4, trunkSplits: 3, lenRatio: 0.72, radRatio: 0.62,
    spread: [0.55, 0.7, 0.75, 0.8, 0.8], wobble: 0.35, upTend: 0.08, droop: 0.0,
    cardsPerTip: 5, cardSize: 1.9, cardSpread: 1.1, lean: 0.12, extraBranches: [],
  }, o);
  const branches = [], tips = [];
  const up = new V3(0, 1, 0);

  function grow(start, dir, length, radius, depth) {
    const segs = depth === 0 ? 6 : depth === 1 ? 5 : 3;
    const pts = [start.clone()], radii = [radius];
    let p = start.clone(); const d = dir.clone();
    for (let i = 1; i <= segs; i++) {
      d.x += (rnd() - 0.5) * opts.wobble; d.z += (rnd() - 0.5) * opts.wobble;
      d.y += (rnd() - 0.5) * opts.wobble * 0.4 + opts.upTend - opts.droop * depth * 0.1;
      d.normalize();
      p = p.clone().addScaledVector(d, length / segs);
      pts.push(p); radii.push(radius * (1 - 0.45 * (i / segs)));
    }
    branches.push({ pts, radii, depth });
    if (depth >= opts.maxDepth) { tips.push({ p: p.clone(), d: d.clone(), depth }); return; }
    if (depth >= opts.maxDepth - 1) tips.push({ p: pts[Math.floor(segs / 2)].clone(), d: d.clone(), depth, small: true });
    const n = depth === 0 ? opts.trunkSplits : 2 + (rnd() < 0.55 ? 1 : 0);
    const az0 = rnd() * Math.PI * 2;
    for (let c = 0; c < n; c++) {
      const at = depth === 0 ? 1 : c === 0 ? 1 : 0.5 + rnd() * 0.45;
      const idx = Math.min(segs, Math.max(1, Math.round(at * segs)));
      const az = az0 + (c / n) * Math.PI * 2 + (rnd() - 0.5) * 0.7;
      const spread = opts.spread[Math.min(depth, opts.spread.length - 1)] * (0.75 + rnd() * 0.5);
      // build a perpendicular basis around the parent direction
      const t = d.clone();
      const a = Math.abs(t.y) < 0.9 ? up : new V3(1, 0, 0);
      const nn = new V3().crossVectors(t, a).normalize();
      const bb = new V3().crossVectors(t, nn).normalize();
      const side = nn.multiplyScalar(Math.cos(az)).add(bb.multiplyScalar(Math.sin(az)));
      const nd = t.multiplyScalar(Math.cos(spread)).add(side.multiplyScalar(Math.sin(spread))).normalize();
      if (depth === 0) nd.y = Math.max(nd.y, 0.35);
      grow(pts[idx], nd.normalize(), length * opts.lenRatio * (0.8 + rnd() * 0.4), radii[idx] * opts.radRatio, depth + 1);
    }
  }
  const lean = new V3((rnd() - 0.5) * opts.lean, 1, (rnd() - 0.5) * opts.lean).normalize();
  grow(new V3(0, -0.4, 0), lean, opts.trunkLen + 0.4, opts.trunkRad, 0);
  // explicit extra limbs (e.g. a sitting branch)
  for (const eb of opts.extraBranches) {
    const pts = eb.pts.map((p) => new V3(...p));
    branches.push({ pts, radii: eb.radii, depth: 1 });
    const last = pts[pts.length - 1];
    if (!eb.noTip) tips.push({ p: last.clone(), d: new V3().subVectors(last, pts[pts.length - 2]).normalize(), depth: 3, small: !!eb.smallTip });
  }
  return { branches, tips, rnd, opts };
}

function tubeGeometry(branches, colorFn) {
  const pos = [], nor = [], uv = [], col = [], idx = [];
  const up = new V3(0, 1, 0);
  for (const b of branches) {
    const radial = b.depth === 0 ? 12 : b.depth === 1 ? 8 : 5;
    const base = pos.length / 3;
    let vAcc = 0;
    for (let i = 0; i < b.pts.length; i++) {
      const p = b.pts[i];
      const t = i < b.pts.length - 1 ? new V3().subVectors(b.pts[i + 1], p) : new V3().subVectors(p, b.pts[i - 1]);
      if (i > 0) vAcc += b.pts[i].distanceTo(b.pts[i - 1]);
      t.normalize();
      const a = Math.abs(t.y) < 0.95 ? up : new V3(1, 0, 0);
      const n = new V3().crossVectors(t, a).normalize();
      const bn = new V3().crossVectors(t, n).normalize();
      let r = b.radii[i];
      if (b.depth === 0 && i === 0) r *= 1.55; // root flare
      for (let k = 0; k <= radial; k++) {
        const ang = (k / radial) * Math.PI * 2;
        const dir = n.clone().multiplyScalar(Math.cos(ang)).add(bn.clone().multiplyScalar(Math.sin(ang)));
        const bump = 1 + 0.08 * Math.sin(ang * 3 + i * 1.7);
        pos.push(p.x + dir.x * r * bump, p.y + dir.y * r * bump, p.z + dir.z * r * bump);
        nor.push(dir.x, dir.y, dir.z);
        uv.push(k / radial * Math.max(1, Math.round(r * 6)), vAcc * 0.6);
        const c = colorFn(b.depth, i / (b.pts.length - 1));
        col.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < b.pts.length - 1; i++) for (let k = 0; k < radial; k++) {
      const a = base + i * (radial + 1) + k, c = a + radial + 1;
      idx.push(a, a + 1, c, a + 1, c + 1, c);      // counter-clockwise from outside: the bark faces out
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

// Where a trunk divides, its limbs grow out of one another. A tube for each leaves a cut stump with poles stuck in it, so the fork
// is one skin instead: the distance to every limb there, blended (smooth minimum), and its zero surface walked cell by cell (surface nets).
function forkGeometry(tree, centre, R, blend, cell, colorFn) {
  const limbs = []; for (const b of tree.branches) { const cones = []; for (let i = 0; i < b.pts.length - 1; i++) { const p = b.pts[i], q = b.pts[i + 1]; const m = p.clone().lerp(q, 0.5); if (m.distanceTo(centre) < R + p.distanceTo(q) * 0.5 + b.radii[i]) { const d = q.clone().sub(p); cones.push({ p, d, l2: d.lengthSq(), r0: b.radii[i], r1: b.radii[i + 1] }); } } if (cones.length) limbs.push(cones); }
  const n = Math.ceil(2 * R / cell) + 1, F = new Float32Array(n * n * n), at = (i, j, k) => (k * n + j) * n + i, o = centre.clone().subScalar((n - 1) * cell / 2), edge = (x, y, z) => { const t = Math.min(1, Math.max(0, (R - Math.hypot(x - centre.x, y - centre.y, z - centre.z)) / (R * 0.4))); return t * t * (3 - 2 * t); };
  const field = (x, y, z) => {
    const e = edge(x, y, z), k = blend * e + 1e-4; let d = 1e9;
    for (const cones of limbs) { let s = 1e9; for (const c of cones) { const ax = x - c.p.x, ay = y - c.p.y, az = z - c.p.z, t = Math.min(1, Math.max(0, (ax * c.d.x + ay * c.d.y + az * c.d.z) / c.l2)), q = Math.hypot(ax - c.d.x * t, ay - c.d.y * t, az - c.d.z * t) - (c.r0 + (c.r1 - c.r0) * t) * 1.02; if (q < s) s = q; } const h = Math.max(k - Math.abs(d - s), 0) / k; d = Math.min(d, s) - h * h * k * 0.25; }
    const ang = Math.atan2(z - centre.z, x - centre.x); return d - 0.03 * e * (Math.sin(ang * 5 + y * 1.3) + 0.6 * Math.sin(ang * 9 - y * 2.1)) + (1 - e) * 0.16;    // it sinks into the plain limbs where it ends
  };
  for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) F[at(i, j, k)] = field(o.x + i * cell, o.y + j * cell, o.z + k * cell);
  const V = new Int32Array(n * n * n).fill(-1), pos = [], idx = [], C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], E = []; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) E.push([a, a | b]);
  for (let k = 0; k < n - 1; k++) for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { let x = 0, y = 0, z = 0, c = 0; const f = C.map(([a, b, d]) => F[at(i + a, j + b, k + d)]); for (const [a, b] of E) { if ((f[a] < 0) === (f[b] < 0)) continue; const t = f[a] / (f[a] - f[b]); x += C[a][0] + (C[b][0] - C[a][0]) * t; y += C[a][1] + (C[b][1] - C[a][1]) * t; z += C[a][2] + (C[b][2] - C[a][2]) * t; c++; } if (!c) continue; V[at(i, j, k)] = pos.length / 3; pos.push(o.x + (i + x / c) * cell, o.y + (j + y / c) * cell, o.z + (k + z / c) * cell); }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < n - 1; k++) for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const f = F[at(i, j, k)] < 0; if (f !== F[at(i + 1, j, k)] < 0) quad(V[at(i, j - 1, k - 1)], V[at(i, j, k - 1)], V[at(i, j, k)], V[at(i, j - 1, k)], !f); if (f !== F[at(i, j + 1, k)] < 0) quad(V[at(i - 1, j, k - 1)], V[at(i, j, k - 1)], V[at(i, j, k)], V[at(i - 1, j, k)], f); if (f !== F[at(i, j, k + 1)] < 0) quad(V[at(i - 1, j - 1, k)], V[at(i, j - 1, k)], V[at(i, j, k)], V[at(i - 1, j, k)], !f); }
  // normals from the field itself; bark wrapped round the trunk's axis (the seam doubled), as on the trunk below
  const N = pos.length / 3, nor = [], uv = [], col = [], c = colorFn(0, 0.8), turns = Math.max(1, Math.round(tree.branches[0].radii.at(-2) * 6)), h = cell * 0.5;
  for (let i = 0; i < N; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], g = new V3(field(x + h, y, z) - field(x - h, y, z), field(x, y + h, z) - field(x, y - h, z), field(x, y, z + h) - field(x, y, z - h)).normalize(); nor.push(g.x, g.y, g.z); uv.push((Math.atan2(z - centre.z, x - centre.x) / 6.28318 + 0.5) * turns, y * 0.6); col.push(c.r, c.g, c.b); }
  const twin = new Map(); for (let t = 0; t < idx.length; t += 3) { const u = [0, 1, 2].map((q) => uv[idx[t + q] * 2]); if (Math.max(...u) - Math.min(...u) < turns * 0.5) continue; for (let q = 0; q < 3; q++) { const v = idx[t + q]; if (uv[v * 2] > turns * 0.5) continue; let w = twin.get(v); if (w === undefined) { w = pos.length / 3; twin.set(v, w); pos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); nor.push(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]); uv.push(uv[v * 2] + turns, uv[v * 2 + 1]); col.push(c.r, c.g, c.b); } idx[t + q] = w; } }
  const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); g.setIndex(idx); return g;
}

function canopyGeometry(tree, center) {
  const { tips, rnd, opts } = tree;
  const pos = [], nor = [], uv = [], ph = [], dp = [], idx = []; let R = 0; for (const t of tips) R = Math.max(R, t.p.distanceTo(center));
  const tmp = new V3(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const corners = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
  for (const tip of tips) {
    const n = tip.small ? Math.ceil(opts.cardsPerTip * 0.5) : opts.cardsPerTip;
    for (let c = 0; c < n; c++) {
      const s = opts.cardSize * (0.7 + rnd() * 0.6) * (tip.small ? 0.8 : 1);
      const off = new V3((rnd() - 0.5), (rnd() - 0.35) * 0.8, (rnd() - 0.5)).multiplyScalar(opts.cardSpread * 2);
      const cp = tip.p.clone().add(off);
      e.set(rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI); q.setFromEuler(e);
      const outward = tmp.subVectors(cp, center).normalize();
      const nrm = outward.clone().multiplyScalar(0.75).add(new V3(0, 0.45, 0)).normalize();
      const base = pos.length / 3;
      const phase = rnd(), dd = Math.min(1, cp.distanceTo(center) / (R * 0.95 + 0.01)), s0 = Math.max(0, Math.min(1, (dd - 0.3) / 0.62)), deep = Math.min(1, 0.12 + 0.88 * s0 * s0 * (3 - 2 * s0)) * (0.8 + 0.2 * Math.max(-1, Math.min(1, (cp.y - center.y) / (R * 0.6 + 0.01))));
      for (const [x, y] of corners) {
        const v = new V3(x * s, y * s, 0).applyQuaternion(q).add(cp);
        pos.push(v.x, v.y, v.z); nor.push(nrm.x, nrm.y, nrm.z); uv.push(x + 0.5, y + 0.5); ph.push(phase); dp.push(deep);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aPhase', new THREE.Float32BufferAttribute(ph, 1)); g.setAttribute('aDeep', new THREE.Float32BufferAttribute(dp, 1));
  g.setIndex(idx);
  return g;
}

// Build a complete tree object. Returns { group, tips, bark, canopy, setShake(v) }.
export function makeBlossomTree(seed, opts = {}) {
  const tree = growTree(seed, opts);
  const barkCol = new THREE.Color(opts.barkColor || '#5a4636');
  const colorFn = (depth, t) => barkCol.clone().multiplyScalar(0.75 + 0.25 * Math.min(1, depth * 0.3 + t * 0.2));
  const bark = new THREE.Mesh(tubeGeometry(tree.branches, colorFn), opts.barkMaterial || barkMaterial());
  bark.castShadow = true; bark.receiveShadow = true;
  if (opts.fork) { const t = tree.branches[0].pts, top = t[t.length - 1].clone(); top.y += opts.fork.up || 0; bark.geometry = mergeGeometries([bark.geometry, forkGeometry(tree, top, opts.fork.R, opts.fork.blend, opts.fork.cell, colorFn)]); }
  // canopy centre = average of tips
  const center = new V3();
  for (const t of tree.tips) center.add(t.p);
  center.divideScalar(Math.max(1, tree.tips.length));
  const canopy = new THREE.Mesh(canopyGeometry(tree, center), opts.canopyMaterial || canopyMaterial());
  canopy.castShadow = true; canopy.receiveShadow = true;
  canopy.customDepthMaterial = canopyDepthMaterial();
  const group = new THREE.Group();
  group.add(bark, canopy);
  const obj = {
    group, bark, canopy, tips: tree.tips, center, tree,
    setShake(v) { bark.material.userData.uShake.value = v; canopy.material.userData.uShake.value = v; },
  };
  return obj;
}

export { barkMaterial, canopyMaterial };
