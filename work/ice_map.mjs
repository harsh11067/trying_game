// node work/ice_map.mjs <the Mesh project> — runs work/mesh/lake.world (Mesh: a small language for worlds you can question)
// over the lake's own depths and keeps, for every spot, when it freezes (red) and when it thaws (green): public/textures/land/ice.png
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url'; import sharp from 'sharp'; import { createServer } from 'vite';
const { World } = await import(pathToFileURL(path.resolve(process.argv[2], 'src/index.ts')));
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' }), { LAKE, lakeDist, heightAt } = await vite.ssrLoadModule('/src/world/layout.js');
const W = 384, H = 192, w = new World(fs.readFileSync('work/mesh/lake.world', 'utf8')), n = w.space.n, name = (s) => w.mod.slots.findIndex((q) => (q.name ?? q) === s), I = Object.fromEntries(['depth', 'warm', 'ice', 'snow', 'land'].map((s) => [s, name(s)]));
if (Object.values(I).some((i) => i < 0)) throw new Error('slots: ' + JSON.stringify(w.mod.slots));
// the world is 1 wide; its (0, 0) is the north-west corner of a 384 × 192 m sheet laid over the lake
const depth = Float64Array.from({ length: n }, (_, i) => -heightAt(LAKE.x + (w.space.X[i] - 0.5) * W, LAKE.z + (w.space.Y[i] - 0.25) * W)), lake = Array.from(depth, (d, i) => d > 0 && lakeDist(LAKE.x + (w.space.X[i] - 0.5) * W, LAKE.z + (w.space.Y[i] - 0.25) * W) < 1.4);
const fill = (S, shut) => { for (let i = 0; i < n; i++) { S[I.depth][i] = Math.max(0.05, depth[i]); S[I.land][i] = depth[i] > 0 ? 0 : 1; if (shut) { S[I.ice][i] = 1; S[I.warm][i] = 0; S[I.snow][i] *= 1; } } };
const when = (sun) => { const at = new Float64Array(n).fill(Infinity), P = w.P.slice(); P[w.prog.params.findIndex((p) => p.name === 'sun')] = sun; let prev = null, D = w.prog.duration;
  const r = w.run(P, { edit: (S) => fill(S, sun > 0), onStep: (q, steps, S) => { const t = q / steps, a = S[I.ice]; if (q === 0) at.fill(Infinity); for (let i = 0; i < n; i++) if (at[i] === Infinity && (sun ? a[i] < 0.5 : a[i] > 0.5)) at[i] = prev && q ? t - (1 / steps) * Math.abs((a[i] - 0.5) / (a[i] - prev[i] || 1)) : t; prev = a.slice(); } });
  const v = [...at].filter((t, i) => lake[i] && t < Infinity).sort((a, b) => a - b), all = lake.filter(Boolean).length; console.log(sun ? 'thaw' : 'freeze', r.steps, 'steps', `${v.length}/${all} of the lake`, 'from', v[0]?.toFixed(3), 'to', v.at(-1)?.toFixed(3));
  // told as the share of the lake that has turned before this spot does
  return at.map((t) => { if (t === Infinity) return 1; let lo = 0, hi = v.length; while (lo < hi) { const m = (lo + hi) >> 1; if (v[m] < t) lo = m + 1; else hi = m; } return lo / v.length; }); };
const f = when(0), th = when(1), px = Buffer.alloc(n * 3); for (let i = 0; i < n; i++) { px[i * 3] = 255 * f[i]; px[i * 3 + 1] = 255 * th[i]; px[i * 3 + 2] = lake[i] ? 255 : 0; }
await sharp(px, { raw: { width: 192, height: 96, channels: 3 } }).png().toFile('public/textures/land/ice.png'); console.log('ice.png', fs.statSync('public/textures/land/ice.png').size); await vite.close(); process.exit(0);
