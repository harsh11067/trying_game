// Cloth painted on a canvas: what no scan covers.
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
