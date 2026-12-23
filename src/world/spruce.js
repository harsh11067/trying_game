// Near-range spruce built from branch cards: a dark opaque inner core (what you see between the
// branches) wrapped in drooping, alpha-tested needle sprays whose tips curl up, plus a crossed
// leader at the top. Same normalised space as forest.js (height ≈ 1.1, crown from CROWN_BASE),
// so it swaps one-for-one with the cone LODs. Normals point out and up like a soft canopy
// rather than along each flat card, which is what makes card trees read as volume.
import * as THREE from 'three';
import { mulberry32 } from '../core/noise.js';

const TEX = 512;
const STRIP = 64 / TEX;            // bottom strip of the atlas: opaque inner-core texture
const V0 = STRIP + 0.004, V1 = 0.992;

// ---- texture: two needle-spray variants side by side, core strip underneath
export function spruceTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = TEX;
  const g = c.getContext('2d');
  g.clearRect(0, 0, TEX, TEX);
  const sprayH = TEX - 64;
  const spray = (ox, seed) => {
    const rnd = mulberry32(seed);
    const w = TEX / 2, cx = ox + w / 2;
    // main twig from the base (bottom) to the tip (top), slightly bent
    const bend = (rnd() - 0.5) * 22;
    const main = (t) => [cx + bend * Math.sin(t * Math.PI * 0.9), sprayH - 4 - t * (sprayH - 12)];
    const needle = (x, y, dx, dy, len, light) => {
      const h = 95 + rnd() * 30, s = 18 + rnd() * 22, l = light * (62 + rnd() * 30);
      g.strokeStyle = `hsl(${h},${s}%,${Math.min(96, l)}%)`;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx * len, y + dy * len); g.stroke();
    };
    const twig = (pts, thick, density) => {
      g.strokeStyle = 'rgb(70,58,44)'; g.lineWidth = thick; g.lineCap = 'round';
      g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
      g.lineWidth = 1.7;
      for (let i = 1; i < pts.length; i++) {
        const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
        const sl = Math.hypot(x1 - x0, y1 - y0) || 1, tx = (x1 - x0) / sl, ty = (y1 - y0) / sl;
        const along = i / (pts.length - 1);
        for (let d = 0; d < sl; d += density) {
          const x = x0 + tx * d, y = y0 + ty * d;
          for (const side of [-1, 1]) {
            // needles sweep forward at 45–70° and shorten toward the tip; new growth is paler
            const a = side * (0.8 + rnd() * 0.45);
            const ca = Math.cos(a), sa = Math.sin(a);
            const len = (10 + rnd() * 7) * (1 - along * 0.3);
            needle(x, y, tx * ca - ty * sa, tx * sa + ty * ca, len, 0.82 + along * 0.3);
          }
        }
      }
    };
    const N = 26, mainPts = [];
    for (let i = 0; i <= N; i++) mainPts.push(main(i / N));
    // side twigs, alternating, longest a third of the way out, angled toward the tip
    for (let t = 0.04, k = 0; t < 0.94; t += 0.042 + rnd() * 0.016, k++) {
      const side = k % 2 ? 1 : -1;
      const [bx, by] = main(t);
      const L = w * 0.46 * Math.sin(Math.PI * (0.25 + 0.75 * (1 - t)) * 0.62 + 0.25) * (0.75 + rnd() * 0.3) * (1 - t * 0.55);
      const ang = side * (0.75 + rnd() * 0.35);
      const pts = [];
      for (let j = 0; j <= 6; j++) {
        const s = j / 6, a = ang * (1 - 0.25 * s);
        pts.push([bx + Math.sin(a) * L * s, by - Math.cos(a) * L * s - s * s * 6]);
      }
      twig(pts, 2.2 * (1 - t * 0.6), 1.6);
    }
    twig(mainPts, 4.2, 1.9);
  };
  spray(0, 11);
  spray(TEX / 2, 29);
  // core strip: dense, dark, opaque needle mass
  const rnd = mulberry32(5);
  g.fillStyle = 'rgb(150,160,138)';
  g.fillRect(0, sprayH, TEX, 64);
  g.lineWidth = 2;
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * TEX, y = sprayH + rnd() * 64, a = rnd() * Math.PI;
    g.strokeStyle = `hsl(${95 + rnd() * 30},${15 + rnd() * 20}%,${45 + rnd() * 35}%)`;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 8, y + Math.sin(a) * 8); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

// ---- geometry
export function spruceCardGeometry(crownBase, seed = 3) {
  const pos = [], nor = [], uv = [], col = [], idx = [];
  const rnd = mulberry32(seed);
  const push = (p, n, u, v, c) => {
    pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(u, v); col.push(c, c, c);
    return pos.length / 3 - 1;
  };
  const V = THREE.Vector3, up = new V(0, 1, 0);
  const crownR = (f) => 0.27 * Math.pow(Math.max(0, 1 - f * 0.93), 1.1) + 0.015;

  // trunk, tapering to the leader
  const tr = 0.018;
  for (let k = 0; k < 6; k++) {
    const a0 = (k / 6) * Math.PI * 2, a1 = ((k + 1) / 6) * Math.PI * 2;
    const n0 = new V(Math.cos(a0), 0, Math.sin(a0)), n1 = new V(Math.cos(a1), 0, Math.sin(a1));
    const b0 = push(n0.clone().multiplyScalar(tr).setY(-0.05), n0, 0.01, 0.01, 0.22);
    const b1 = push(n1.clone().multiplyScalar(tr).setY(-0.05), n1, 0.02, 0.01, 0.22);
    const t1 = push(n1.clone().multiplyScalar(tr * 0.25).setY(0.95), n1, 0.02, 0.05, 0.2);
    const t0 = push(n0.clone().multiplyScalar(tr * 0.25).setY(0.95), n0, 0.01, 0.05, 0.2);
    idx.push(b0, t1, b1, b0, t0, t1);
  }

  // inner core: narrow stacked cones in the opaque strip of the atlas
  const layers = 8, radial = 8;
  for (let i = 0; i < layers; i++) {
    const f = i / (layers - 1);
    const yb = crownBase + 0.02 + (0.88 - crownBase) * Math.pow(f, 0.92);
    const hs = 0.2 + 0.05 * (1 - f);
    const r = crownR(f) * 0.6;
    const rot = rnd() * Math.PI;
    const top = push(new V(0, yb + hs, 0), up, 0.5, STRIP * 0.9, 0.3);
    const rim = [];
    for (let k = 0; k <= radial; k++) {
      const a = rot + (k / radial) * Math.PI * 2;
      const rr = r * (0.85 + 0.25 * rnd());
      const n = new V(Math.cos(a), 0.6, Math.sin(a)).normalize();
      rim.push(push(new V(Math.cos(a) * rr, yb - rr * 0.25, Math.sin(a) * rr), n, k / radial, STRIP * 0.1, 0.6 + 0.15 * f));
    }
    for (let k = 0; k < radial; k++) idx.push(top, rim[k + 1], rim[k]);
  }

  // branch whorls: drooping sprays with up-curled tips
  const whorls = 15;
  let rot = rnd() * Math.PI * 2;
  for (let i = 0; i < whorls; i++) {
    const f = Math.min(1, Math.max(0, i / (whorls - 1) + (rnd() - 0.5) * 0.03));
    const y = crownBase - 0.01 + (0.97 - crownBase) * Math.pow(f, 0.9);
    const L = crownR(f) * (1.08 + 0.12 * rnd()) + 0.02;
    const k = Math.max(5, Math.round(9.5 - 3.5 * f));
    rot += 2.39996;            // golden angle between whorls
    const shade = 0.82 + 0.28 * f;
    for (let j = 0; j < k; j++) {
      const a = rot + (j / k) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
      const d = new V(Math.cos(a), 0, Math.sin(a));
      const t = new V(-Math.sin(a), 0, Math.cos(a));
      const tilt = (j % 2 ? 1 : -1) * (0.3 + rnd() * 0.35);
      const w = t.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(up, Math.sin(tilt));
      const W = L * (0.68 + rnd() * 0.14);
      const droop = 0.42 + 0.25 * (1 - f), curl = 0.24 + 0.1 * rnd();
      const u0 = rnd() < 0.5 ? 0 : 0.5;
      const c0 = (0.9 + rnd() * 0.2) * shade;
      const segs = 3;
      let prevL = -1, prevR = -1;
      for (let s = 0; s <= segs; s++) {
        const q = s / segs;
        const ctr = d.clone().multiplyScalar(0.012 + L * q).setY(y - L * (droop * q - curl * q * q));
        const n = d.clone().multiplyScalar(0.85).addScaledVector(up, 0.55 + 0.2 * q).normalize();
        const v = V0 + (V1 - V0) * q;
        const cc = c0 * (0.75 + 0.4 * q);
        const lft = push(ctr.clone().addScaledVector(w, -W / 2), n.clone().addScaledVector(t, -0.2).normalize(), u0, v, cc);
        const rgt = push(ctr.clone().addScaledVector(w, W / 2), n.clone().addScaledVector(t, 0.2).normalize(), u0 + 0.5, v, cc);
        if (s) idx.push(prevL, prevR, rgt, prevL, rgt, lft);
        prevL = lft; prevR = rgt;
      }
    }
  }
  // leader: two crossed upright sprays on the very top
  for (const a of [0.3, 0.3 + Math.PI / 2]) {
    const t = new V(Math.cos(a), 0, Math.sin(a));
    const W = 0.07, y0 = 0.9, y1 = 1.13;
    const n0 = new V(t.z, 0.8, -t.x).normalize();
    const p = [
      push(new V(0, y0, 0).addScaledVector(t, -W / 2), n0, 0, V0, 0.7),
      push(new V(0, y0, 0).addScaledVector(t, W / 2), n0, 0.5, V0, 0.7),
      push(new V(0, y1, 0).addScaledVector(t, W / 2), n0, 0.5, V1, 1.05),
      push(new V(0, y1, 0).addScaledVector(t, -W / 2), n0, 0, V1, 1.05),
    ];
    idx.push(p[0], p[1], p[2], p[0], p[2], p[3]);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

// Extra shader for the card material on top of forest.js's shared spruce shader: keep needle
// coverage through the mip chain (alpha-to-coverage), let the branch tips flutter, and give
// backlit crowns a warm translucent rim.
export function patchCardShader(sh) {
  sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    {
      float rr = length(transformed.xz);
      vec3 ipc = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
      float phc = ipc.x * 0.37 + ipc.z * 0.23;
      transformed.y += sin(uTime * 2.4 + phc + transformed.y * 23.0 + rr * 31.0) * 0.012 * rr * (0.4 + uWind);
    }`);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <map_fragment>', `#include <map_fragment>
      #ifdef USE_MAP
        vec2 tsz = vMapUv * ${TEX.toFixed(1)};
        vec2 ddx = dFdx(tsz), ddy = dFdy(tsz);
        float mip = max(0.0, 0.5 * log2(max(dot(ddx, ddx), dot(ddy, ddy))));
        diffuseColor.a *= 1.0 + mip * 0.3;
      #endif`)
    // the normals already point out and up; three turns them round on the back of a card, which left half of every
    // crown black in full sun
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(vNormal);')
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        {
          float back = max(dot(-normalize(vViewPosition), directionalLights[0].direction), 0.0);
          back = back * back * back * back;
          reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * back * 0.45 * smoothstep(0.35, 0.9, vColor.r);
        }
      #endif`);
}
