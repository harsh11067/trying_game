// node work/covers.mjs <stills dir> <cut-outs dir> <out dir> — the game's covers: itch.io (630x500 and twice that), a 2:3 poster, a 16:9 thumbnail
// and the repository's banner. One mark for all: yūgure is dusk, so the bar over the u is a horizon and half a sun stands on it. The title
// stands in the scene, behind the rider (the cut-outs are the same stills with their sky made clear).
import { chromium } from 'playwright'; import fs from 'node:fs'; import path from 'node:path';
const [P, C, O] = process.argv.slice(2).map((d) => path.resolve(d)), F = path.resolve('node_modules/@fontsource/shippori-mincho/files/shippori-mincho');
const css = `${['latin', 'latin-ext'].map((s) => `@font-face { font-family: 'SM ${s}'; font-weight: 700; src: url('file://${F}-${s}-700-normal.woff2'); }`).join('\n')}
* { margin: 0; box-sizing: border-box; } body { overflow: hidden; background: #2a1c36; width: var(--w); height: var(--h); position: relative; font-family: 'SM latin', 'SM latin-ext', serif; font-weight: 700; color: #fff3e2; }
.im { position: absolute; max-width: none; } .t { position: absolute; line-height: 1; white-space: nowrap; letter-spacing: -0.02em; } .u { position: relative; display: inline-block; }
.u::before { content: ''; position: absolute; left: 0.05em; right: 0.06em; top: 0.235em; height: 0.045em; background: #ffd9a0; }
.u::after { content: ''; position: absolute; left: 50%; top: 0.235em; width: 0.33em; height: 0.165em; transform: translate(-47%, -100%); border-radius: 0.165em 0.165em 0 0; background: linear-gradient(#ffe9b8, #ffb04a); box-shadow: 0 -0.02em 0.16em rgba(255, 170, 70, 0.75); }
.s { position: absolute; white-space: nowrap; letter-spacing: 0.01em; } .sh { position: absolute; inset: 0; }`;
const T = (x, y, size) => `<div class="t" style="left:${x}px;top:${y}px;font-size:${size}px">Y<span class="u">u</span>gure</div>`, im = (f, x, y, w, more = '') => `<img class="im" src="file://${f}" style="left:${x}px;top:${y}px;width:${w}px;${more}">`, S = (x, y, size, t, more = '') => `<div class="s" style="left:${x}px;top:${y}px;font-size:${size}px;${more}">${t}</div>`;
const warm = '<div class="sh" style="background:linear-gradient(rgba(58,28,74,.42),rgba(58,28,74,.06) 48%,transparent 60%)"></div>', floor = '<div class="sh" style="background:linear-gradient(transparent 72%,rgba(34,18,44,.78))"></div>';
const rider = (x, y, w, x1, y1, s) => im(`${P}/rider_0.jpg`, x, y, w) + warm + T(x1, y1, s) + im(`${C}/rider_cut.png`, x, y, w);
const year = ['spring', 'summer', 'autumn', 'winter'], cut = [0, 500, 700, 900, 1280];      // one tree, the four seasons of it
const art = {
  'itch-1260x1000': [1260, 1000, rider(-372, 0, 1860, 54, 60, 326) + floor],
  'poster-2000x3000': [2000, 3000, im(`${P}/rider_v_0.jpg`, 0, 0, 2000) + warm + T(92, 1050, 512) + im(`${C}/rider_v_cut.png`, 0, 0, 2000) + floor + S(0, 2770, 72, 'A valley at dusk. Free, in your browser.', 'width:2000px;text-align:center')],
  'thumbnail-1280x720': [1280, 720, year.map((y, i) => { const k = 62, L = i ? cut[i] + 4 : 0, R = i < 3 ? cut[i + 1] - 4 : 1280, t = (v, e) => (v === e ? e : v + k), d = (v, e) => (v === e ? e : v - k); return im(`${P}/near_${y}_0.jpg`, 0, 0, 1280, `clip-path:polygon(${t(L, 0)}px 0,${t(R, 1280)}px 0,${d(R, 1280)}px 720px,${d(L, 0)}px 720px)`); }).join('') + '<div class="sh" style="background:linear-gradient(transparent 46%,rgba(34,18,44,.85) 96%)"></div>' + T(44, 452, 224)],
  'banner-1600x640': [1600, 640, im(`${P}/gallery_0.jpg`, 0, -120, 1600) + '<div class="sh" style="background:linear-gradient(90deg,rgba(70,26,52,.5),rgba(70,26,52,.12) 62%,transparent)"></div>' + T(60, 130, 268)],
};
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell', env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/chromelibs/root/usr/lib/x86_64-linux-gnu' } });
const only = process.env.ONLY?.split(',');
for (const [n, [w, h, html]] of Object.entries(art)) { if (only && !only.some((o) => n.startsWith(o))) continue; const f = `${O}/_${n}.html`; fs.writeFileSync(f, `<!doctype html><meta charset="utf-8"><style>:root{--w:${w}px;--h:${h}px}${css}</style><body>${html}`); const c = await b.newContext({ viewport: { width: w, height: h } }), p = await c.newPage(); await p.goto('file://' + f); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(150); await p.screenshot({ path: `${O}/${n}.png` }); await c.close(); fs.unlinkSync(f); console.log(n); } await b.close();
