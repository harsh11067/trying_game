// Quick map of the valley (N or the Map button). The land is painted once, lazily, from the same
// baked data the terrain uses (paths, forest, grass zones, shore, heights) plus the real tree
// positions, like a hand-tinted survey sheet. Only the small marker layer redraws while it is open.
import { WATER_LEVEL, TREEHOUSE, DOCK, CABINS, ORCHARD, BLOSSOM_TREES, BRANCH_TREE, PLAY_CENTER, FACTORY, HIKE, LIGHTHOUSE, KHATA, CEDAR_WOOD, COVE, ISLE, BARN, lighthouseYaw } from '../world/layout.js';
import { MILL_AT, OLD_TREE, BASIN_AT } from '../world/finds.js';
import { MAP_SIZE, MAP_RES, MAP_ORIGIN } from '../world/terrain.js';

// same pastures as terrain.js (kept in step by hand; that file doesn't export them)
const PASTURES = [[30, 62, 46], [-120, 38, 30], [111, 1, 24], [16, 118, 16]];
const VIEW = 800;                                            // metres shown edge to edge: the whole island and a rim of sea
const X0 = PLAY_CENTER.x - VIEW / 2, Z0 = PLAY_CENTER.z - VIEW / 2 + 10;
const $ = (id) => document.getElementById(id);

const LANDMARKS = [
  { name: 'Treehouse', x: TREEHOUSE.x, z: TREEHOUSE.z, kind: 'treehouse' },
  { name: 'Dock', x: DOCK.x, z: DOCK.z - DOCK.len * 0.5, kind: 'dock' },
  { name: 'Mirror lake', x: 10, z: -168, kind: 'lake' },
  { name: 'Cattle barn', x: BARN.x, z: BARN.z, kind: 'barn' },
  { name: 'Old tree', x: 112, z: 60, kind: 'oldtree' },
  { name: 'Old tree', x: -152, z: 0, kind: 'oldtree', id: 'oldtree-w' },
  { name: 'Ponderosa pines', x: 146, z: -99, kind: 'pines' },
  { name: 'Sitting branch', x: BRANCH_TREE.x, z: BRANCH_TREE.z, kind: 'branch' },
  { name: 'Islet', x: ISLE.x, z: ISLE.z, kind: 'isle' },
  { name: 'Orchard', x: -88, z: 82, kind: 'orchard' },
  { name: 'Pasture', x: 30, z: 62, kind: 'pasture' },
  { name: 'Lantern works', x: FACTORY.x, z: FACTORY.z, kind: 'works' },
  { name: 'Ridge trailhead', x: HIKE.trailhead.x, z: HIKE.trailhead.z, kind: 'trailhead' },
  { name: 'Ridge lookout', x: HIKE.lookout.x, z: HIKE.lookout.z, kind: 'lookout' },
  { name: 'Lighthouse', x: LIGHTHOUSE.x, z: LIGHTHOUSE.z, kind: 'lighthouse' },
  { name: 'Grandma’s house', x: KHATA.x, z: KHATA.z, kind: 'khata' },
  { name: 'Old cedar wood', x: CEDAR_WOOD.x, z: CEDAR_WOOD.z, kind: 'cedars' },
  { name: 'South cove', x: COVE.x, z: COVE.z, kind: 'cove' },
  { name: 'Water mill', x: MILL_AT.x, z: MILL_AT.z, kind: 'mill' },
  { name: 'The horses\' basin', x: BASIN_AT.x, z: BASIN_AT.z, kind: 'basin' },
  { name: 'Bare tree on the knoll', x: OLD_TREE.x, z: OLD_TREE.z, kind: 'baretree' },
  ...CABINS.map((c, i) => ({ name: c.kind === 'farm' ? 'Farmhouse' : 'Hut', x: c.x, z: c.z, yaw: c.yaw, s: c.s, kind: 'hut', id: 'hut' + i })),
];
// where a walker heading for a place means to end up: its door, its steps, its bench
const arrive = (app, l) => {
  const at = (v) => (v ? { x: v.x, y: v.y, z: v.z } : null), s = { treehouse: () => app.treehouse.doorPos, works: () => app.factory.spots.benches[0].approach, khata: () => app.khata.spots.front, lighthouse: () => app.lighthouse.spots.yardOut, mill: () => app.finds.spots.sluice.at, lookout: () => app.trail.spots.summit, trailhead: () => app.trail.spots.trailhead, dock: () => app.village.dockEnd, branch: () => app.shoreTree.approach, cedars: () => app.cedar.spots.rest.approach, cove: () => app.shore.spots.boat.approach, isle: () => app.shore.isle && null }[l.kind];
  let p = null; try { p = at(s?.()); } catch { /* not built */ } return { name: l.kind === 'hut' ? 'The hut' : l.name, ...(p || { x: l.x, z: l.z }) };
};
const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
// bearing from (x,z) to (tx,tz): north is -z
const bearing = (x, z, tx, tz) => COMPASS[Math.round(((Math.atan2(tx - x, -(tz - z)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8];

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

export function initMap(app) {
  const el = $('map'), base = $('map-base'), over = $('map-over'), list = $('map-near'), closeBtn = $('map-close');
  const canvas = $('map-canvas'), rName = $('mr-name'), rFar = $('mr-far'), rAuto = $('mr-auto'), rClear = $('mr-clear');
  let painted = false, open = false, raf = 0, opener = null, lastList = 0, size = 0;

  const toPx = (x, z) => [((x - X0) / VIEW) * size, ((z - Z0) / VIEW) * size];

  function paint() {
    const css = Math.round(base.getBoundingClientRect().width) || 600;
    size = Math.min(1400, Math.round(css * Math.min(2, devicePixelRatio || 1)));
    for (const c of [base, over]) { c.width = size; c.height = size; }
    const ctx = base.getContext('2d');
    const terrain = app.terrain;
    // --- raster: land, water, paths, relief (at most 760 px, scaled up smoothly)
    const R = Math.min(size, 760);
    const img = ctx.createImageData(R, R), d = img.data;
    const gd = terrain.groundData, N = MAP_RES, cell = MAP_SIZE / N;
    const ground = (x, z, c) => {
      const k = Math.min(N - 1, Math.max(0, Math.floor((x - MAP_ORIGIN.x) / cell)));
      const j = Math.min(N - 1, Math.max(0, Math.floor((z - MAP_ORIGIN.z) / cell)));
      return gd[(j * N + k) * 4 + c] / 255;
    };
    const e = VIEW / R;
    const lawn = [176, 196, 128], meadow = [150, 178, 104], wild = [186, 174, 112], pasture = [190, 204, 142];
    const forestC = [70, 98, 74], path = [222, 198, 146], sand = [220, 208, 168];
    const shallow = [160, 198, 200], deep = [62, 108, 128];
    for (let j = 0; j < R; j++) {
      const z = Z0 + (j + 0.5) * e;
      for (let i = 0; i < R; i++) {
        const x = X0 + (i + 0.5) * e;
        const h = terrain.height(x, z);
        const dhx = terrain.height(x + e, z) - terrain.height(x - e, z);
        const dhz = terrain.height(x, z + e) - terrain.height(x, z - e);
        // light from the north-west, like an old relief map
        let shade = 1 + ((-dhx * -0.7) + (-dhz * -0.7)) / (2 * e) * 0.9;
        shade = Math.min(1.25, Math.max(0.62, shade));
        let c;
        if (h < WATER_LEVEL - 0.02) {
          const depth = WATER_LEVEL - h;
          c = mix(shallow, deep, smooth(0, 5, depth));
          // faint ripple lines on the water
          const rip = Math.sin(z * 0.55 + Math.sin(x * 0.03) * 3) > 0.96 ? 0.06 : 0;
          c = mix(c, [235, 242, 240], rip);
          shade = 1;
        } else {
          const zone = ground(x, z, 2), forest = ground(x, z, 1), pathM = ground(x, z, 0), shore = ground(x, z, 3);
          let past = 0;
          for (const [px, pz, pr] of PASTURES) past = Math.max(past, 1 - smooth(pr * 0.65, pr * 1.1, Math.hypot(x - px, z - pz)));
          c = zone < 0.5 ? mix(lawn, meadow, zone * 2) : mix(meadow, wild, (zone - 0.5) * 2);
          c = mix(c, pasture, past * 0.8);
          c = mix(c, [168, 160, 128], smooth(8, 40, h) * 0.35);                  // higher ground dries out
          c = mix(c, sand, smooth(0.2, 0.8, shore) * smooth(1.2, 0.1, h));
          c = mix(c, forestC, smooth(0.2, 0.7, forest) * 0.85);
          c = mix(c, path, smooth(0.3, 0.75, pathM));
          if (h < WATER_LEVEL + 0.08) c = mix(c, [120, 132, 108], 0.6);           // the wet waterline
        }
        const grain = (hash(i, j) - 0.5) * 10;
        const o = (j * R + i) * 4;
        d[o] = c[0] * shade + grain; d[o + 1] = c[1] * shade + grain; d[o + 2] = c[2] * shade + grain * 0.8; d[o + 3] = 255;
      }
    }
    const tmp = document.createElement('canvas'); tmp.width = tmp.height = R;
    tmp.getContext('2d').putImageData(img, 0, 0);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(tmp, 0, 0, size, size);
    const s = size / VIEW;   // px per metre

    // --- trees: the real forest positions as little inked crowns
    const spots = app.forest?.treeSpots || [];
    for (const t of spots) {
      const [px, py] = toPx(t.x, t.z);
      if (px < -4 || py < -4 || px > size + 4 || py > size + 4) continue;
      const r = Math.max(1.2, (0.9 + t.h * 0.05) * s * 1.1);
      ctx.fillStyle = 'rgba(28, 52, 40, 0.55)';
      ctx.beginPath(); ctx.arc(px + r * 0.25, py + r * 0.3, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(${52 + hash(t.x, t.z) * 20 | 0}, ${84 + hash(t.z, t.x) * 18 | 0}, 62, 0.9)`;
      ctx.beginPath(); ctx.arc(px, py, r * 0.85, 0, Math.PI * 2); ctx.fill();
    }
    const dot = (x, z, r, fill, ring) => {
      const [px, py] = toPx(x, z);
      ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
      if (ring) { ctx.strokeStyle = ring; ctx.lineWidth = Math.max(1, s * 0.4); ctx.stroke(); }
    };
    for (const o of ORCHARD) dot(o.x, o.z, 3.2 * s, '#7f9a52', 'rgba(60,70,30,0.6)');
    for (const b of BLOSSOM_TREES) dot(b.x, b.z, 4.2 * s * b.s, '#e8a7bd', 'rgba(140,70,90,0.55)');
    dot(TREEHOUSE.x, TREEHOUSE.z, 9 * s, '#f0b3c6', 'rgba(130,60,80,0.7)');
    // the old trees and the pine stand
    dot(112, 60, 6 * s, '#5f7f45', 'rgba(40,50,25,0.7)');
    dot(-152, 0, 6 * s, '#5f7f45', 'rgba(40,50,25,0.7)');
    for (let i = 0; i < 10; i++) { const a = i * 2.4, r = 3 + (i % 4) * 3; dot(146 + Math.cos(a) * r, -99 + Math.sin(a) * r, 2.2 * s, '#2f4f3a'); }

    // --- buildings: huts, barn, dock
    const house = (x, z, yaw, w, dpt, fill) => {
      const [px, py] = toPx(x, z);
      ctx.save(); ctx.translate(px, py); ctx.rotate(-yaw);
      ctx.fillStyle = 'rgba(40,24,16,0.35)'; ctx.fillRect(-w / 2 * s + 1.5, -dpt / 2 * s + 1.5, w * s, dpt * s);
      ctx.fillStyle = fill; ctx.fillRect(-w / 2 * s, -dpt / 2 * s, w * s, dpt * s);
      ctx.strokeStyle = 'rgba(60,34,22,0.9)'; ctx.lineWidth = Math.max(1, s * 0.35); ctx.strokeRect(-w / 2 * s, -dpt / 2 * s, w * s, dpt * s);
      ctx.beginPath(); ctx.moveTo(-w / 2 * s, 0); ctx.lineTo(w / 2 * s, 0); ctx.stroke();   // ridge line
      ctx.restore();
    };
    for (const c of CABINS) house(c.x, c.z, c.yaw, (c.kind === 'farm' ? 7.7 : 5.9) * c.s, (c.kind === 'farm' ? 5.7 : 4.9) * c.s, c.kind === 'farm' ? '#a08a5e' : '#7d7468');
    house(BARN.x, BARN.z, BARN.yaw, 11.1, 7.1, '#a08a5e');
    house(FACTORY.x, FACTORY.z, 0, 18.7, 12.7, '#9a4f3c');                    // the lantern works (brick)
    house(KHATA.x, KHATA.z, KHATA.yaw, 14.4, 8.8, '#c2a05a');                 // grandma's house (thatch) and its tower
    dot(KHATA.x - 3.7, KHATA.z + 10.4, 2.9 * s, 'rgba(150, 150, 146, 1)', 'rgba(70, 70, 70, 0.8)');
    {                                                                          // the lighthouse: walled terrace, keeper's house, the white tower
      const yaw = lighthouseYaw(), c = Math.cos(yaw), sn = Math.sin(yaw);
      const at = (lx, lz) => [LIGHTHOUSE.x + lx * c + lz * sn, LIGHTHOUSE.z - lx * sn + lz * c];
      dot(LIGHTHOUSE.x, LIGHTHOUSE.z, 9.2 * s, 'rgba(214, 206, 186, 0.9)', 'rgba(90, 84, 74, 0.8)');
      const [hx, hz] = at(0, -3.7); house(hx, hz, yaw, 9.5, 6.8, '#6b6f74');
      const [tx, tz] = at(0, 3.2), [px, py] = toPx(tx, tz), u = size / 700;
      // the light's beam fanned out over the sea, as a soft wedge seaward (local +z)
      const sea = Math.atan2(c, sn);                                       // seaward, in canvas angle
      const fan = ctx.createRadialGradient(px, py, 4 * u, px, py, 120 * u);
      fan.addColorStop(0, 'rgba(255, 226, 150, 0.55)'); fan.addColorStop(1, 'rgba(255, 226, 150, 0)');
      ctx.fillStyle = fan; ctx.beginPath(); ctx.moveTo(px, py); ctx.arc(px, py, 120 * u, sea - 0.55, sea + 0.55); ctx.closePath(); ctx.fill();
      // the chart sign for a light: a magenta flare from the tower
      ctx.save(); ctx.translate(px, py); ctx.rotate(sea + Math.PI / 2 - 0.5);
      ctx.fillStyle = 'rgba(196, 40, 140, 0.85)'; ctx.beginPath();
      ctx.moveTo(0, 0); ctx.quadraticCurveTo(-5 * u, -12 * u, 0, -24 * u); ctx.quadraticCurveTo(5 * u, -12 * u, 0, 0); ctx.fill();
      ctx.restore();
      // the tower: white with a dark ring and the lit lamp at its heart, big enough to see at map scale
      ctx.fillStyle = '#fbf8ef'; ctx.strokeStyle = '#2e2a26'; ctx.lineWidth = 1.6 * u;
      ctx.beginPath(); ctx.arc(px, py, Math.max(3.4 * s, 5.5 * u), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e8a83a'; ctx.beginPath(); ctx.arc(px, py, Math.max(1.4 * s, 2.4 * u), 0, Math.PI * 2); ctx.fill();
    }
    for (const t of app.cedar?.trees || []) dot(t.x, t.z, Math.max(2.2, t.R * 3.2) * s, t.great ? '#4f3a22' : '#5e4630', 'rgba(30,40,24,0.8)');   // the old cedars' crowns
    {                                                                          // the lookout: a little pavilion square and the peak mark
      const [px, py] = toPx(HIKE.lookout.x, HIKE.lookout.z);
      ctx.fillStyle = '#5a5f66'; ctx.fillRect(px - 2.6 * s, py - 2.6 * s, 5.2 * s, 5.2 * s);
      ctx.fillStyle = '#3a2a1e'; ctx.beginPath(); ctx.moveTo(px - 9 * s, py + 9 * s); ctx.lineTo(px - 5 * s, py + 3 * s); ctx.lineTo(px - 1 * s, py + 9 * s); ctx.fill();
    }
    {
      const [ax, ay] = toPx(DOCK.x, DOCK.z + 2), [bx, by] = toPx(DOCK.x, DOCK.z - DOCK.len + 2);
      ctx.strokeStyle = '#6b4a34'; ctx.lineWidth = Math.max(2, DOCK.width * s); ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    }

    // --- labels
    const label = (text, x, z, { size: fs = 15, italic = false, dy = -12, color = '#2b2018' } = {}) => {
      const [px, py] = toPx(x, z);
      const f = fs * (size / 700);
      ctx.font = `${italic ? 'italic ' : ''}500 ${f}px "Shippori Mincho", "Yu Mincho", Georgia, serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round'; ctx.lineWidth = f * 0.32; ctx.strokeStyle = 'rgba(246, 238, 220, 0.85)';
      ctx.strokeText(text, px, py + dy * (size / 700));
      ctx.fillStyle = color; ctx.fillText(text, px, py + dy * (size / 700));
    };
    label('Mirror Lake', 10, -170, { size: 22, italic: true, dy: 0, color: '#23485a' });
    label('Treehouse', TREEHOUSE.x, TREEHOUSE.z, { dy: -16 });
    label('Dock', DOCK.x + 10, DOCK.z - 12, { size: 13, dy: 0 });
    label('Barn', BARN.x, BARN.z, { dy: -13 });
    label('Old tree', 112, 60, { size: 13 });
    label('Old tree', -152, 0, { size: 13 });
    label('Ponderosa pines', 146, -99, { size: 13, dy: -18 });
    label('Orchard', -96, 90, { size: 13, dy: 0, color: '#3f4a22' });
    label('Pasture', 30, 62, { size: 13, dy: 0, color: '#4a5a2a' });
    label('Sitting branch', BRANCH_TREE.x, BRANCH_TREE.z, { size: 12, dy: 12 });
    label('islet', ISLE.x, ISLE.z, { size: 11, italic: true, dy: -10, color: '#23485a' });
    label('Lantern works', FACTORY.x, FACTORY.z, { size: 13, dy: 16 });
    label('Ridge lookout', HIKE.lookout.x, HIKE.lookout.z, { size: 13, dy: -16 });
    label('Grandma’s house', KHATA.x, KHATA.z, { size: 13, dy: -14 });
    label('trailhead', HIKE.trailhead.x, HIKE.trailhead.z, { size: 11, italic: true, dy: 12 });
    label('Lighthouse', LIGHTHOUSE.x, LIGHTHOUSE.z, { size: 16, dy: -24 });
    label('Fl 10s 62m', LIGHTHOUSE.x, LIGHTHOUSE.z, { size: 11, italic: true, dy: 20, color: '#8a1f66' });   // chart style: one flash every 10 s, 62 m up
    label('South cove', COVE.x, COVE.z + 14, { size: 13, italic: true, dy: 0, color: '#5a4630' });
    for (const [x, z] of [[-360, -300], [262, -372], [360, 300], [150, 360]]) label('the sea', x, z, { size: 17, italic: true, dy: 0, color: '#2f5a70' });
    const forestLabel = (x, z, text = 'the forest') => {
      const [px, py] = toPx(x, z), f = 16 * (size / 700);
      ctx.font = `italic 500 ${f}px "Shippori Mincho", Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round'; ctx.lineWidth = f * 0.3; ctx.strokeStyle = 'rgba(20, 36, 26, 0.75)'; ctx.strokeText(text, px, py);
      ctx.fillStyle = '#eef2e4'; ctx.fillText(text, px, py);
    };
    forestLabel(-235, -255); forestLabel(235, 255); forestLabel(CEDAR_WOOD.x + 8, CEDAR_WOOD.z - 6, 'old cedar wood');

    // --- border, compass, scale, vignette
    const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.36, size / 2, size / 2, size * 0.75);
    g.addColorStop(0, 'rgba(60,40,20,0)'); g.addColorStop(1, 'rgba(60,40,20,0.38)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
    const k = size / 700;
    // compass rose, top right
    ctx.save(); ctx.translate(size - 54 * k, 60 * k);
    ctx.fillStyle = 'rgba(246,238,220,0.75)'; ctx.beginPath(); ctx.arc(0, 0, 26 * k, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(60,40,28,0.7)'; ctx.lineWidth = 1 * k; ctx.stroke();
    ctx.fillStyle = '#6b2f22'; ctx.beginPath(); ctx.moveTo(0, -20 * k); ctx.lineTo(6 * k, 0); ctx.lineTo(-6 * k, 0); ctx.fill();
    ctx.fillStyle = '#3a2a1e'; ctx.beginPath(); ctx.moveTo(0, 20 * k); ctx.lineTo(6 * k, 0); ctx.lineTo(-6 * k, 0); ctx.fill();
    ctx.font = `500 ${13 * k}px "Shippori Mincho", Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f7efe0'; ctx.strokeStyle = '#3a2a1e'; ctx.lineWidth = 3 * k; ctx.strokeText('N', 0, -36 * k); ctx.fillText('N', 0, -36 * k);
    ctx.restore();
    // scale bar: 100 m, bottom left
    {
      const L = 100 * s, x = 26 * k, y = size - 28 * k;
      ctx.fillStyle = 'rgba(246,238,220,0.8)'; ctx.fillRect(x - 8 * k, y - 22 * k, L + 16 * k, 34 * k);
      ctx.fillStyle = '#3a2a1e'; ctx.fillRect(x, y, L / 2, 4 * k);
      ctx.strokeStyle = '#3a2a1e'; ctx.lineWidth = 1 * k; ctx.strokeRect(x, y, L, 4 * k);
      ctx.font = `500 ${11 * k}px "Zen Kaku Gothic New", system-ui, sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
      ctx.fillText('0', x - 2 * k, y - 3 * k); ctx.textAlign = 'right'; ctx.fillText('100 m', x + L + 2 * k, y - 3 * k);
    }
    ctx.strokeStyle = 'rgba(70,46,30,0.55)'; ctx.lineWidth = 2 * k; ctx.strokeRect(6 * k, 6 * k, size - 12 * k, size - 12 * k);
    painted = true;
  }

  // ---------------------------------------------------------------- live layer
  let t0 = performance.now(), lastHtml = '';
  function drawMarker() {
    const ctx = over.getContext('2d');
    ctx.clearRect(0, 0, size, size);
    const p = app.player?.pos; if (!p) return;
    const goal = app.story?.goal();
    if (goal) {                                                  // where the story waits: a small flame-coloured ring
      const [gx, gy] = toPx(goal.x, goal.z), q = size / 700, w = 0.5 + 0.5 * Math.sin((performance.now() - t0) / 420);
      ctx.strokeStyle = '#f08a3c'; ctx.lineWidth = 2.4 * q; ctx.beginPath(); ctx.arc(gx, gy, (11 + 2 * w) * q, 0, Math.PI * 2); ctx.stroke(); ctx.fillStyle = `rgba(255,190,110,${0.35 + 0.3 * w})`; ctx.beginPath(); ctx.arc(gx, gy, 5 * q, 0, Math.PI * 2); ctx.fill();
    }
    drawRoute(ctx);
    const [px, py] = toPx(p.x, p.z);
    const k = size / 700, yaw = app.player.yaw || 0;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);              // facing, in map space (x right, z down)
    const ang = Math.atan2(fz, fx);
    // the camera's view as a soft cone
    const cy = app.cam?.yaw;
    if (cy !== undefined) {
      const ca = Math.atan2(-Math.cos(cy), -Math.sin(cy));
      const g = ctx.createRadialGradient(px, py, 0, px, py, 70 * k);
      g.addColorStop(0, 'rgba(255,240,200,0.45)'); g.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(px, py); ctx.arc(px, py, 70 * k, ca - 0.45, ca + 0.45); ctx.closePath(); ctx.fill();
    }
    const pulse = ((performance.now() - t0) / 1600) % 1;
    ctx.strokeStyle = `rgba(255,120,80,${0.6 * (1 - pulse)})`; ctx.lineWidth = 2 * k;
    ctx.beginPath(); ctx.arc(px, py, (8 + 16 * pulse) * k, 0, Math.PI * 2); ctx.stroke();
    ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
    ctx.fillStyle = '#e0553a'; ctx.strokeStyle = '#fff6ea'; ctx.lineWidth = 2 * k;
    ctx.beginPath(); ctx.moveTo(12 * k, 0); ctx.lineTo(-7 * k, 7 * k); ctx.lineTo(-3 * k, 0); ctx.lineTo(-7 * k, -7 * k); ctx.closePath();
    ctx.fill(); ctx.stroke(); ctx.restore();
  }
  // the way: a dot every few metres from where he is, walking slowly toward the place, and a pin where it ends
  function drawRoute(ctx) {
    const R = app.routes; if (!R?.path) return; const P = R.path, q = size / 700, step = (9.5 * q) / (size / VIEW), drift = ((performance.now() - t0) / 1000 * 5) % step;
    const dots = (r, fill) => { ctx.fillStyle = fill; ctx.beginPath(); let next = P[Math.min(R.i, P.length - 1)].d + drift; for (let i = R.i; i < P.length; i++) if (P[i].d >= next) { const [x, y] = toPx(P[i].x, P[i].z); ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2); next += step; } ctx.fill(); };
    dots(3.5 * q, 'rgba(48, 22, 14, 0.85)'); dots(2.3 * q, '#fff3d6');
    const e = P[P.length - 1], [x, y] = toPx(e.x, e.z); ctx.fillStyle = '#e0553a'; ctx.strokeStyle = '#fff6ea'; ctx.lineWidth = 1.8 * q; ctx.beginPath(); ctx.arc(x, y - 13 * q, 6.2 * q, Math.PI * 0.86, Math.PI * 0.14); ctx.lineTo(x, y); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#fff6ea'; ctx.beginPath(); ctx.arc(x, y - 13.5 * q, 2.2 * q, 0, Math.PI * 2); ctx.fill();
  }
  const far = (m) => (m < 995 ? `${Math.max(5, Math.round(m / 5) * 5)} m` : `${(m / 1000).toFixed(1)} km`);
  function showRoute() {
    const R = app.routes, on = !!R?.path; rAuto.disabled = rClear.disabled = !on;
    if (on) { const s = R.left / 4.4; rName.textContent = R.goal.name; rFar.textContent = `${far(R.left)} on foot, about ${s < 40 ? 'half a minute' : s < 90 ? 'a minute' : `${Math.round(s / 60)} minutes`} at a run${R.short > 6 ? `. The way ends ${far(R.short)} short of it.` : '.'}`; }
  }
  function choose(to) {
    const R = app.routes; if (!R) return; rName.textContent = 'Looking for the way…'; rFar.textContent = '';
    requestAnimationFrame(() => setTimeout(() => { const r = R.set(to); if (r) showRoute(); else { rName.textContent = 'No way there from here'; rFar.textContent = app.player.swimming ? 'Swim ashore first, then try again.' : 'Come down to open ground first, or pick somewhere nearer.'; rAuto.disabled = rClear.disabled = true; } drawMarker(); }, 0));
  }
  canvas.addEventListener('click', (e) => {
    const r = canvas.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fz = (e.clientY - r.top) / r.height, x = X0 + fx * VIEW, z = Z0 + fz * VIEW, near = (20 / r.width) * VIEW;
    const goal = app.story?.goal(), all = [...(goal ? [{ ...goal, kind: 'goal' }] : []), ...LANDMARKS]; let best = null, bd = near; for (const l of all) { const d = Math.hypot(l.x - x, l.z - z); if (d < bd) { bd = d; best = l; } }
    choose(best ? arrive(app, best) : { x, z, name: placeName(x, z) });
  });
  // a spot on the open map is named by what it is near
  function placeName(x, z) { let best = null, bd = 1e9; for (const l of LANDMARKS) { const d = Math.hypot(l.x - x, l.z - z); if (d < bd) { bd = d; best = l; } } const n = best.kind === 'hut' ? 'a hut' : best.kind === 'pasture' || best.kind === 'dock' || best.kind === 'orchard' ? `the ${best.name.toLowerCase()}` : best.kind === 'treehouse' || best.kind === 'works' || best.kind === 'lighthouse' ? `the ${best.name.toLowerCase()}` : best.name; return bd < 60 ? `Near ${n}` : 'A spot in the open'; }
  rAuto.onclick = () => { if (!app.routes?.path) return; app.routes.go(true); api.hide(); $('c')?.focus?.({ preventScroll: true }); };
  rClear.onclick = () => { app.routes?.clear(); rName.textContent = 'Tap a place on the map'; rFar.textContent = 'A dotted line will show you the way.'; showRoute(); };
  let places = [];
  list.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) choose(arrive(app, places[+b.dataset.i])); });
  function updateList(force) {
    const now = performance.now();
    if (!force && now - lastList < 600) return;
    lastList = now;
    const p = app.player?.pos; if (!p) return;
    const seen = new Set();
    const goal = app.story?.goal();
    const items = [...(goal ? [{ ...goal, kind: 'goal' }] : []), ...LANDMARKS].map((l) => ({ ...l, d: Math.hypot(l.x - p.x, l.z - p.z) }))
      .sort((a, b) => (b.kind === 'goal') - (a.kind === 'goal') || a.d - b.d)
      .filter((l) => { if (l.kind === 'hut' || l.kind === 'oldtree') { if (seen.has(l.kind)) return false; seen.add(l.kind); } return true; })
      .slice(0, 7);
    places = items; showRoute();
    const html = items.map((l, i) => `<li><button type="button" data-i="${i}"><span class="mn-name">${l.kind === 'hut' ? 'Nearest hut' : l.name}</span><span class="mn-where">${l.d < 12 ? 'here' : `${Math.round(l.d / 5) * 5} m ${bearing(p.x, p.z, l.x, l.z)}`}</span></button></li>`).join('');
    if (lastHtml !== html) { const f = list.contains(document.activeElement) ? document.activeElement.dataset.i : null; lastHtml = list.innerHTML = html; if (f != null) list.querySelector(`[data-i="${f}"]`)?.focus({ preventScroll: true }); }
  }
  function loop() {
    if (!open) return;
    drawMarker(); updateList(false);
    raf = requestAnimationFrame(loop);
  }

  const api = {
    get open() { return open; },
    async show() {
      if (open) return;
      opener = document.activeElement;
      el.classList.remove('hidden'); open = true;
      $('btn-map')?.setAttribute('aria-expanded', 'true');
      if (!painted) {
        el.classList.add('painting');
        await document.fonts?.load?.('500 16px "Shippori Mincho"').catch(() => {});
        await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
        paint();
        el.classList.remove('painting');
      }
      // focus can't land while the visibility transition is at its first frame: retry for a few frames
      const focusClose = (n) => { if (!open) return; closeBtn.focus({ preventScroll: true }); if (document.activeElement !== closeBtn && n > 0) requestAnimationFrame(() => focusClose(n - 1)); };
      focusClose(8);
      updateList(true);
      cancelAnimationFrame(raf); loop();
    },
    hide() {
      if (!open) return;
      open = false; cancelAnimationFrame(raf);
      el.classList.add('hidden');
      $('btn-map')?.setAttribute('aria-expanded', 'false');
      const back = opener && document.contains(opener) && opener !== document.body ? opener : $('c');
      back?.focus?.({ preventScroll: true });
    },
    toggle() { open ? api.hide() : api.show(); },
  };

  closeBtn.onclick = () => api.hide();
  el.addEventListener('mousedown', (e) => { if (e.target === el) api.hide(); });
  // keys inside the map never reach the game; N / Esc close it; Tab stays inside the dialog
  el.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'escape' || (k === 'n' && !e.repeat)) { api.hide(); e.preventDefault(); }
    else if (k === 'tab') {
      const f = [...el.querySelectorAll('button, [href], [tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled);
      if (f.length) {
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); }
        else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
      }
    }
    e.stopPropagation();
  });
  addEventListener('resize', () => { if (painted) { painted = false; if (open) { paint(); drawMarker(); } } });
  return api;
}
