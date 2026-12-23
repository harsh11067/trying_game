// Canvas-painted textures for wood, shingles, paper and stone so props feel hand-made.
import * as THREE from 'three';
import { mulberry32 } from '../core/noise.js';

const cache = {};
function canvasTex(key, w, h, draw, repeat = true) {
  if (cache[key]) return cache[key];
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  cache[key] = t;
  return t;
}

export function planksTexture(base = '#7b5a40') {
  return canvasTex('planks' + base, 512, 512, (g, w, h) => {
    const rnd = mulberry32(5);
    const rows = 8, rh = h / rows;
    const col = new THREE.Color(base);
    for (let r = 0; r < rows; r++) {
      let x = -rnd() * 200;
      while (x < w) {
        const len = 140 + rnd() * 220;
        const c = col.clone().multiplyScalar(0.75 + rnd() * 0.4);
        g.fillStyle = `#${c.getHexString()}`;
        g.fillRect(x, r * rh, len, rh);
        // grain
        for (let k = 0; k < 14; k++) {
          g.strokeStyle = `rgba(30,18,10,${0.08 + rnd() * 0.12})`;
          g.lineWidth = 1 + rnd() * 1.5;
          g.beginPath();
          const y = r * rh + rnd() * rh;
          g.moveTo(x, y);
          g.bezierCurveTo(x + len * 0.3, y + (rnd() - 0.5) * 6, x + len * 0.7, y + (rnd() - 0.5) * 6, x + len, y + (rnd() - 0.5) * 4);
          g.stroke();
        }
        // knot
        if (rnd() < 0.35) { g.fillStyle = 'rgba(40,24,14,0.45)'; g.beginPath(); g.ellipse(x + rnd() * len, r * rh + rh * 0.5, 4 + rnd() * 5, 3, 0, 0, 7); g.fill(); }
        g.fillStyle = 'rgba(20,12,6,0.65)'; g.fillRect(x, r * rh, 2, rh);
        x += len;
      }
      g.fillStyle = 'rgba(15,9,5,0.75)'; g.fillRect(0, r * rh, w, 2.5);
    }
  });
}

export function shinglesTexture() {
  return canvasTex('shingles', 512, 512, (g, w, h) => {
    const rnd = mulberry32(9);
    g.fillStyle = '#3c2c24'; g.fillRect(0, 0, w, h);
    const rows = 12, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      let x = (r % 2) * -20 - rnd() * 10;
      while (x < w) {
        const sw = 26 + rnd() * 22;
        const v = 0.55 + rnd() * 0.5;
        g.fillStyle = `rgb(${Math.floor(110 * v)},${Math.floor(78 * v)},${Math.floor(62 * v)})`;
        g.beginPath();
        g.moveTo(x + 1, r * rh); g.lineTo(x + sw - 1, r * rh); g.lineTo(x + sw - 2, r * rh + rh * 1.15); g.lineTo(x + 2, r * rh + rh * 1.1);
        g.fill();
        g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x + sw - 2, r * rh, 2, rh);
        x += sw;
      }
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, r * rh + rh - 3, w, 3);
    }
    // moss
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(70,95,40,${0.1 + rnd() * 0.2})`; g.beginPath(); g.arc(rnd() * w, rnd() * h, 4 + rnd() * 16, 0, 7); g.fill(); }
  });
}

// patchwork for the treehouse bed quilt: squares of warm cloth, a few patterned, with running stitches
export function quiltTexture() {
  return canvasTex('quilt', 384, 384, (g, w, h) => {
    const rnd = mulberry32(17), n = 6, cs = w / n;
    const cloth = ['#b5523b', '#efe2c8', '#7f9a7a', '#d39b3a', '#c97f7a', '#5f7490', '#9c4a3a', '#e8d2a8'];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const c = cloth[(i * 3 + j * 5 + Math.floor(rnd() * 3)) % cloth.length], x = i * cs, y = j * cs;
      g.fillStyle = c; g.fillRect(x, y, cs, cs);
      const kind = Math.floor(rnd() * 4);
      g.fillStyle = 'rgba(255,248,230,0.35)'; g.strokeStyle = 'rgba(60,30,20,0.18)';
      if (kind === 0) for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) { g.beginPath(); g.arc(x + (a + 0.5) * cs / 5, y + (b + 0.5) * cs / 5, 2.2, 0, 7); g.fill(); }
      else if (kind === 1) { g.lineWidth = 3; for (let a = 1; a < 6; a++) { g.beginPath(); g.moveTo(x, y + a * cs / 6); g.lineTo(x + cs, y + a * cs / 6); g.stroke(); } }
      else if (kind === 2) { g.fillRect(x + cs * 0.3, y + cs * 0.3, cs * 0.4, cs * 0.4); }
    }
    g.strokeStyle = 'rgba(255,240,215,0.55)'; g.lineWidth = 1.6; g.setLineDash([5, 4]);
    for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * cs - 3, 0); g.lineTo(i * cs - 3, h); g.stroke(); g.beginPath(); g.moveTo(0, i * cs - 3); g.lineTo(w, i * cs - 3); g.stroke(); }
    g.setLineDash([]); g.strokeStyle = 'rgba(40,20,10,0.35)'; g.lineWidth = 2;
    for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * cs, 0); g.lineTo(i * cs, h); g.stroke(); g.beginPath(); g.moveTo(0, i * cs); g.lineTo(w, i * cs); g.stroke(); }
  });
}

export function paperTexture() {
  return canvasTex('paper', 128, 128, (g, w, h) => {
    g.fillStyle = '#ffe4b8'; g.fillRect(0, 0, w, h);
    const grd = g.createRadialGradient(64, 64, 10, 64, 64, 80);
    grd.addColorStop(0, 'rgba(255,255,230,0.9)'); grd.addColorStop(1, 'rgba(255,170,90,0.2)');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(70,40,20,0.85)'; g.lineWidth = 5;
    g.strokeRect(2, 2, w - 4, h - 4);
    g.lineWidth = 3;
    for (let i = 1; i < 3; i++) { g.beginPath(); g.moveTo((w / 3) * i, 0); g.lineTo((w / 3) * i, h); g.stroke(); g.beginPath(); g.moveTo(0, (h / 3) * i); g.lineTo(w, (h / 3) * i); g.stroke(); }
  }, false);
}

export function windowTexture() {
  return canvasTex('window', 128, 128, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#ffd59a'); grd.addColorStop(1, '#ff9a4a');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(90,50,30,0.35)';
    g.fillRect(14, 70, 40, 58); // silhouette of furniture
    g.fillStyle = 'rgba(255,255,220,0.6)'; g.beginPath(); g.arc(90, 40, 16, 0, 7); g.fill();
    g.strokeStyle = '#3a2416'; g.lineWidth = 8; g.strokeRect(0, 0, w, h);
    g.lineWidth = 6; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
  }, false);
}

export const woodColor = new THREE.Color('#6e5038');

export function woodMaterial(repeat = [1, 1], tint = '#ffffff') {
  const t = planksTexture().clone();
  t.repeat.set(repeat[0], repeat[1]); t.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ map: t, color: tint, roughness: 0.88 });
}

// Box with UVs scaled to world size so textures don't stretch.
export function woodBox(w, h, d, mat) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
    let sx, sy;
    if (nx > 0.5) { sx = d; sy = h; } else if (ny > 0.5) { sx = w; sy = d; } else { sx = w; sy = h; }
    uv.setXY(i, uv.getX(i) * sx * 0.45, uv.getY(i) * sy * 0.45);
  }
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
