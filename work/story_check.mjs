// The story as a player meets it: new game, opening, skip, the works, the lantern, the beacon, the last page, save and reload.
// node work/story_check.mjs [http://127.0.0.1:8137/]   (needs a Chrome on CDP port 9333, or CDP=…; PART=1 the opening and the works, PART=2 the ridge and the ending)
import { chromium } from 'playwright';
const base = process.argv[2] || 'http://127.0.0.1:8137/', b = await chromium.connectOverCDP(process.env.CDP || 'http://127.0.0.1:9333'), ctx = await b.newContext({ viewport: { width: 960, height: 540 } }), page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/404|X3577|X4000/.test(m.text())) errs.push(m.text().slice(0, 300)); });
let ok = 0, bad = 0; const say = (n, v, x = '') => { v ? ok++ : bad++; console.log(`${v ? 'ok  ' : 'FAIL'} ${n}${x !== '' ? '  ' + JSON.stringify(x) : ''}`); };
const open = async (q = '') => { await page.goto(base + '?debugapp&frames=2&fixed=0.05&noprewarm&keepsave' + q, { waitUntil: 'domcontentloaded' }); await Promise.race([page.waitForFunction(() => window.__ready === true && window.__still === true, null, { timeout: 80000 }), new Promise((_, no) => page.on('pageerror', (e) => setTimeout(() => no(e), 300)))]); };
const step = (n, cond) => page.evaluate(({ n, cond }) => { window.__noRender = true; const f = cond ? new Function('a', 'return ' + cond) : null; let i = 0; for (; i < n; i++) { window.__frame(); if (f && f(window.__app)) break; } window.__noRender = false; return i; }, { n, cond });
const get = (e) => page.evaluate((e) => new Function('a', 'return ' + e)(window.__app), e);
const prompts = () => page.evaluate(() => window.__app.activities.candidates().map((c) => c.text));
const act = (re) => page.evaluate((re) => { const c = window.__app.activities.candidates().find((c) => new RegExp(re).test(c.text)); c?.go(); return c?.text || null; }, re);
const put = (x, z, yaw = 0) => page.evaluate(({ x, z, yaw }) => { const a = window.__app, p = a.player; p.pos.set(x, Math.max(a.terrain.height(x, z), a.colliders.surfaceHeight(x, z, 60, 0.4).y), z); p.yaw = yaw; p.vel.set(0, 0); }, { x, z, yaw });

const PART = process.env.PART || '12';
if (PART.includes('1')) {
await open(); say('a new game has not seen the opening', await get('!a.story.seen && a.story.step === 0')); say('no "watch again" yet', await page.locator('#replay').isHidden());
await page.click('#enter'); await step(3); say('the first step in opens the film', await get('a.mode === "film" && a.cinema.on')); say('a Skip button is there to press', await page.locator('#film-skip').isVisible());
const n = await get('a.cinema.film.shots.length'), secs = await get('a.cinema.film.shots.reduce((t, s) => t + a.cinema.time(s).dur, 0)'); say('its length', secs > 120 && secs < 240, { shots: n, seconds: Math.round(secs) });
const i0 = await get('a.cinema.i'); await step(14); for (let k = 0; k < 4; k++) { await page.keyboard.press('Space'); await step(6); } say('Space moves on', (await get('a.cinema.i')) > i0, await get('a.cinema.i'));
await page.keyboard.press('Escape'); await step(60, '!a.cinema.on'); say('Escape leaves the film for the valley', await get('a.mode === "play" && !document.body.classList.contains("filming")')); say('he has the broken frame', await get('a.story.step === 1')); say('the evening is as it was', Math.abs((await get('a.env.hour')) - 18.5) < 0.6, await get('a.env.hour')); say('the map has somewhere to go', (await get('a.story.goal()?.name')) || false, await get('a.story.goal()?.name'));
say('the frame is in his bag, not his hand', await get('!a.story.lanterns.broken.visible && !a.rig.reach'));
// the works
const B = await get('(() => { const F = a.factory.spots, q = F.benches[0].approach, l = F.lever; return { q: [q.x, q.z], l: [l.x, l.z] }; })()');
say('the mill is at work when he comes', await get('a.factory.running')); await put(...B.l); await step(3); await act('Stop the machines'); await step(3);
await put(...B.q); await step(3); say('a bench offers the mending', (await prompts()).includes('Mend the lantern frame'), await prompts()); await act('Mend the lantern'); await step(3); say('not while the hall is cold', await get('a.story.step === 1 && !a.activities.active'));
await put(...B.l); await step(3); await act('Start the machines'); await step(30); say('the engine is running', await get('a.factory.running')); await put(...B.q); await step(3); await act('Mend the lantern'); await step(10); say('he sits down to it, the frame on the bench', await get('!!a.activities.active && a.story.lanterns.broken.visible'));
const m = await step(600, 'a.story.step === 2'); say('the lantern is mended', await get('a.story.step === 2'), { seconds: Math.round(m * 0.05) }); await step(20); await page.keyboard.press('e'); await step(80); say('and he gets up with it', await get('!a.activities.active && a.story.lanterns.mended.visible && !!a.rig.reach'));
}
if (PART.includes('2')) {
if (!PART.includes('1')) { await open('&play&story=2'); await step(20); }
// carried
await put(-30, 104, Math.PI); await step(80); const h = await page.evaluate(() => { const a = window.__app, p = a.rig.rt.bones.handR.getWorldPosition(a.player.pos.clone()); return { hand: p.distanceTo(a.rig.reach.R.p), lamp: a.story.heldAt.distanceTo(p), lit: a.story.spots.length }; }); say('carried in his right hand', h.hand < 0.06 && h.lamp < 0.5 && h.lit > 0, h);
await page.evaluate(() => { const a = window.__app; a.env.hour = 22; a.env.update(0); }); await step(20); say('and it lights his way', await get('a.lampLights.some((l) => l.intensity > 0.5 && l.position.distanceTo(a.story.heldAt) < 0.6)'));
// the ridge
const G = await get('a.story.goal()'); await put(G.x + 0.6, G.z + 1.7, Math.PI); await step(6); say('the beacon can be lit', (await prompts()).includes('Light the beacon'), await prompts()); await act('Light the beacon'); await step(4); say('the last page opens', await get('a.cinema.on && a.cinema.film.id === "last"')); const secs2 = await get('a.cinema.film.shots.reduce((t, s) => t + a.cinema.time(s).dur, 0)'); say('its length', secs2 > 50 && secs2 < 120, Math.round(secs2));
const i1 = await step(3600, '!a.cinema.on'); say('it plays to its end by itself', await get('!a.cinema.on && a.mode === "play"'), { seconds: Math.round(i1 * 0.05) }); say('the beacon burns, the lantern hangs beside it', await get('a.story.step === 3 && a.story.beaconW === 1 && a.story.hung && a.story.lanterns.mended.visible')); say('his hand is free again', await get('!a.rig.reach')); await step(120); say('he stands on the ground by the fire', await get('Math.abs(a.player.pos.y - a.terrain.height(a.player.pos.x, a.player.pos.z)) < 0.12 && Math.hypot(a.player.pos.x - a.story.beaconAt.x, a.player.pos.z - a.story.beaconAt.z) > 1.1'));
await page.evaluate(() => window.__app.save()); await open(); say('the save remembers', await get('a.story.step === 3 && a.story.seen && a.story.beaconK === 1')); say('and offers the opening again', await page.locator('#replay').isVisible()); await page.click('#enter'); await step(4); say('a returning player goes straight in', await get('a.mode === "play" && !a.cinema.on'));
}
say('no errors', !errs.length, errs.slice(0, 4)); console.log(`${ok} of ${ok + bad}`); await ctx.close(); process.exit(bad ? 1 : 0);
