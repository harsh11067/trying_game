// A fir built from branch cards of scanned twigs (work/tree_atlas.py): a dark opaque inner core (what you see between the
// branches) wrapped in drooping, alpha-tested needle sprays whose tips curl up, plus a crossed
// leader at the top. Same normalised space as forest.js (height ≈ 1.1, crown from CROWN_BASE),
// so it swaps one-for-one with the cone LODs. Normals point out and up like a soft canopy
// rather than along each flat card, which is what makes card trees read as volume.
import * as THREE from 'three';
import { mulberry32 } from '../core/noise.js';

const STRIP = 1 / 8;                // bottom strip of the atlas: opaque inner-core texture
const V0 = STRIP + 0.004, V1 = 0.992;

// ---- geometry
// wide: how broad the crown is; whorls: how many rings of branches; gaps: how many boughs an old tree has lost
export function spruceCardGeometry(crownBase, seed = 3, { wide = 1, whorls = 17, gaps = 0.04 } = {}) {
  const pos = [], nor = [], uv = [], col = [], kin = [], idx = []; let kind = 0;
  const rnd = mulberry32(seed);
  const push = (p, n, u, v, c) => {
    pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(u, v); col.push(Math.min(1, c)); kin.push(kind);
    return pos.length / 3 - 1;
  };
  const V = THREE.Vector3, up = new V(0, 1, 0);
  const crownR = (f) => wide * 0.27 * Math.pow(Math.max(0, 1 - f * 0.93), 1.1) + 0.015;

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

  kind = 1;
  // inner core: narrow stacked cones in the opaque strip of the atlas
  const layers = 8, radial = 8;
  for (let i = 0; i < layers; i++) {
    const f = i / (layers - 1);
    const yb = crownBase + 0.02 + (0.88 - crownBase) * Math.pow(f, 0.92);
    const hs = 0.2 + 0.05 * (1 - f);
    const r = crownR(f) * 0.42;
    const rot = rnd() * Math.PI;
    const top = push(new V(0, yb + hs, 0), up, 0.5, STRIP * 0.9, 0.16);
    const rim = [];
    for (let k = 0; k <= radial; k++) {
      const a = rot + (k / radial) * Math.PI * 2;
      const rr = r * (0.85 + 0.25 * rnd());
      const n = new V(Math.cos(a), 0.6, Math.sin(a)).normalize();
      rim.push(push(new V(Math.cos(a) * rr, yb - rr * 0.25, Math.sin(a) * rr), n, k / radial, STRIP * 0.1, 0.3 + 0.1 * f));
    }
    for (let k = 0; k < radial; k++) idx.push(top, rim[k + 1], rim[k]);
  }

  // branch whorls: drooping sprays with up-curled tips
  let rot = rnd() * Math.PI * 2;
  for (let i = 0; i < whorls; i++) {
    const f = Math.min(1, Math.max(0, i / (whorls - 1) + (rnd() - 0.5) * 0.04));
    const y = crownBase - 0.01 + (0.97 - crownBase) * Math.pow(f, 0.9);
    const L0 = crownR(f) * 1.12 + 0.02;
    const k = Math.max(4, Math.round(8.5 - 3.5 * f));
    rot += 2.39996;            // golden angle between whorls
    const shade = 0.82 + 0.28 * f;
    for (let j = 0; j < k; j++) {
      if (rnd() < gaps) continue;
      const L = L0 * (0.74 + 0.42 * rnd());        // no two boughs of a length: the outline of a real tree is ragged
      const a = rot + (j / k) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
      const d = new V(Math.cos(a), 0, Math.sin(a));
      const t = new V(-Math.sin(a), 0, Math.cos(a));
      const tilt = (j % 2 ? 1 : -1) * (0.3 + rnd() * 0.35);
      const w = t.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(up, Math.sin(tilt));
      const W = L * (0.62 + rnd() * 0.16) + 0.01;
      const droop = 0.30 + 0.34 * (1 - f) + 0.16 * (rnd() - 0.5), curl = 0.2 + 0.14 * rnd();
      const u0 = rnd() < 0.5 ? 0 : 0.5;
      const c0 = (0.66 + rnd() * 0.42) * shade;
      const segs = 3;
      const own = new V(rnd() - 0.5, (rnd() - 0.35) * 0.9, rnd() - 0.5).multiplyScalar(1.05);    // each bough catches the light its own way
      let prevL = -1, prevR = -1;
      for (let s = 0; s <= segs; s++) {
        const q = s / segs;
        const ctr = d.clone().multiplyScalar(0.012 + L * q).setY(y - L * (droop * q - curl * q * q));
        const n = d.clone().multiplyScalar(0.62).addScaledVector(up, 0.5 + 0.2 * q).add(own).normalize();
        const v = V0 + (V1 - V0) * q;
        const cc = c0 * (0.34 + 0.66 * Math.pow(q, 0.8));   // dark in by the trunk, where little light gets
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
  g.setAttribute('aShade', new THREE.Float32BufferAttribute(col, 1)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(kin, 1));
  g.setIndex(idx);
  return g;
}
