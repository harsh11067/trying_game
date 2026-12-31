// end-to-end: real clicks and keys on the frozen build; prints a JSON report
import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell', env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/chromelibs/root/usr/lib/x86_64-linux-gnu' }, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
page.setDefaultTimeout(240000);
const errors = [], warns = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'warning' || m.type() === 'error') warns.push(m.text().slice(0, 160)); });
const out = {};
try {
  await page.goto(`${process.env.BASE}/?play&noprewarm&grass=0.3&pr=0.4&hour=15&debugapp`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 400000 });
  await page.waitForFunction(() => !document.getElementById('hud').classList.contains('hidden'), null, { timeout: 300000 });
  // logic at full speed: the frame loop keeps running (input, activities, UI) but skips drawing
  if (!process.env.SHOTS) await page.evaluate(() => { window.__noRender = true; });
  await page.waitForTimeout(2000);
  const shot = (o) => (process.env.SHOTS ? page.screenshot(o) : Promise.resolve());
  const txt = (id) => page.evaluate((i) => document.getElementById(i)?.textContent.trim(), id);
  const vis = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; return !e.classList.contains('hidden') && !e.hidden; }, sel);
  out.aboutButtonGone = !(await page.$('#btn-about'));
  out.speed0 = await txt('speed-label');
  await page.click('#btn-speed'); await page.waitForTimeout(400); out.speed1 = await txt('speed-label');
  await page.click('#btn-speed'); await page.click('#btn-speed'); await page.click('#btn-speed'); await page.waitForTimeout(400); out.speedWrap = await txt('speed-label');
  const until = async (name, fn, arg) => { const t = Date.now(); try { await page.waitForFunction(fn, arg, { timeout: 90000 }); out[name] = `ok ${((Date.now() - t) / 1000).toFixed(1)}s`; } catch { out[name] = 'FAIL (90s)'; } };
  const shown = (sel) => { const e = document.querySelector(sel); return !!e && !e.classList.contains('hidden'); };
  const hiddenP = (sel) => { const e = document.querySelector(sel); return !!e && e.classList.contains('hidden'); };
  const label = ([id, t]) => document.getElementById(id)?.textContent.trim() === t;
  out.lie0 = await txt('lie-label');
  await page.click('#btn-lie'); await until('lieDown→GetUp', label, ['lie-label', 'Get up']);
  await page.waitForTimeout(5000); await shot({ path: 'work/e2e_lie.png' });
  await page.click('#btn-lie'); await until('getUp→LieDown', label, ['lie-label', 'Lie down']);
  await page.keyboard.press('n'); await until('N opens map', shown, '#map');
  await shot({ path: 'work/e2e_map.png' });
  await page.keyboard.press('n'); await until('N closes map', hiddenP, '#map');
  await page.keyboard.press('b'); await until('B opens about', shown, '#about');
  await page.keyboard.press('b'); await until('B closes about', hiddenP, '#about');
  await page.keyboard.press('p'); await until('P opens music', shown, '#music');
  await shot({ path: 'work/e2e_music.png' });
  await page.keyboard.press('p'); await until('P closes music', hiddenP, '#music');
  await page.click('#btn-map'); await until('Map button opens map', shown, '#map');
  await page.keyboard.press('Escape'); await until('Esc closes map', hiddenP, '#map');
  // moves: G opens the list, a number does the move, walking stops it, Space jumps
  const rigState = () => page.evaluate(() => { const a = window.__app; return { playing: a.rig?.playing || null, active: a.activities.active?.kind || null, locked: a.player.locked, clips: a.rig?.clips ? Object.keys(a.rig.clips).length : 0, canSwim: a.player.canSwim }; });
  out.rig = await rigState();
  await page.keyboard.press('g'); await until('G opens moves', shown, '#moves');
  out.movesListed = await page.evaluate(() => document.querySelectorAll('#moves-list .move').length);
  await shot({ path: 'work/e2e_moves.png' });
  await page.keyboard.press('4'); await until('4 → stretch plays', () => window.__app.rig?.playing === 'stretch');
  out.movesClosedAfterPick = await page.evaluate(() => document.getElementById('moves').classList.contains('hidden'));
  await page.waitForTimeout(1500);
  await page.keyboard.down('w'); await until('W cancels the move', () => !window.__app.activities.active && !window.__app.player.locked); await page.keyboard.up('w');
  await page.click('#btn-moves'); await until('Moves button opens', shown, '#moves');
  await page.click('[data-move="kneel"]'); await until('click Kneel', () => window.__app.rig?.playing === 'kneel');
  await page.waitForTimeout(2500);
  await page.keyboard.press('Escape'); await until('Esc stands up (crouchToStand)', () => !window.__app.activities.active);
  await page.waitForTimeout(800);
  await page.keyboard.press(' '); await until('Space jumps', () => !!window.__app.player.air);
  await until('jump ends, unlocked', () => !window.__app.player.locked && !window.__app.activities.active);
  // the treehouse room: E beside the bed tucks him in and W gets him up; E at the chair sits, E stands
  await page.click('#btn-home'); await until('Home button → inside the treehouse', () => window.__app.treehouse.isInside(window.__app.player.pos) && window.__app.treehouse.insideW > 0.9);
  out.home = await page.evaluate(() => { const a = window.__app, [x, z] = a.treehouse.local(a.player.pos); return { lx: +x.toFixed(2), lz: +z.toFixed(2), toast: document.querySelector('#toast')?.textContent?.slice(0, 60) || null }; });
  const toSpot = (k) => page.evaluate((key) => { const a = window.__app, S = a.treehouse.spots, q = key === 'bed' ? S.bedSide : S[key].approach; a.player.pos.copy(q); a.player.vel.set(0, 0); }, k);
  await toSpot('bed'); await until('bed prompt', () => /bed|Nap/.test(window.__app.activities.prompt?.text || ''));
  out.inRoom = await page.evaluate(() => ({ inside: window.__app.treehouse.isInside(window.__app.player.pos), roomCam: +(window.__app.cam.roomW || 0).toFixed(2) }));
  await page.keyboard.press('e'); await until('E → into bed', () => window.__app.activities.active?.kind === 'bed');
  await page.waitForTimeout(3000);
  await page.keyboard.down('w'); await until('W → out of bed', () => !window.__app.activities.active && !window.__app.player.locked); await page.keyboard.up('w');
  await toSpot('chair'); await until('chair prompt', () => window.__app.activities.prompt?.text === 'Sit at the table');
  await page.keyboard.press('e'); await until('E → sits at the table', () => window.__app.player.w.mode === 'sit' && window.__app.player.locked);
  await page.waitForTimeout(2000);
  await page.keyboard.press('e'); await until('E → stands from the chair', () => !window.__app.activities.active && !window.__app.player.locked);
  await toSpot('armchair'); await until('armchair prompt', () => window.__app.activities.prompt?.text === 'Sink into the armchair');
  out.rigAfter = await rigState();
  // teleport helper: stand at a world point (on whatever surface is there), still, nothing active
  const goTo = (expr) => page.evaluate((src) => { const a = window.__app, p = a.player; a.activities.active = null; p.locked = false; p.auto = null; a.rig?.stop(0); a.cam.clearShot();
    const q = (0, eval)(`(a) => ${src}`)(a); p.pos.copy(q); p.vel.set(0, 0); }, expr);
  const promptIs = (re) => until(`prompt ${re}`, (r) => new RegExp(r).test(window.__app.activities.prompt?.text || ''), re);
  // number keys fire a move straight away, with the moves panel closed
  await goTo('a.village.dockEnd.clone().setZ(a.village.dockEnd.z + 30).setY(a.terrain.height(a.village.dockEnd.x, a.village.dockEnd.z + 30))');
  await page.waitForTimeout(800);
  out.movesPanelClosed = await page.evaluate(() => document.getElementById('moves').classList.contains('hidden'));
  await page.keyboard.press('4'); await until('4 (panel closed) → stretch', () => window.__app.rig?.playing === 'stretch');
  await page.waitForTimeout(1200);
  await page.keyboard.down('s'); await until('S cancels', () => !window.__app.activities.active && !window.__app.player.locked); await page.keyboard.up('s');
  // the dock: dive in and swim
  await goTo('a.village.dockEnd.clone()');
  await page.waitForTimeout(600);
  await promptIs('Dive in');
  await page.keyboard.press('e'); await until('E → dives and swims', () => window.__app.player.swimming === true, null);
  // the lantern works: the lever, then a lantern at the bench
  await goTo('a.factory.spots.lever.clone()'); await page.waitForTimeout(600);
  await promptIs('Stop the machines');       // (the works are running when he comes)
  await page.keyboard.press('e'); await until('E → machines stop', () => window.__app.factory.spin < 0.3);
  await page.waitForTimeout(600); await promptIs('Start the machines');
  await page.keyboard.press('e'); await until('E → machines run', () => window.__app.factory.spin > 0.3);
  await goTo('a.factory.spots.benches[0].approach.clone()'); await page.waitForTimeout(600);
  await promptIs('Make a paper lantern');
  await page.keyboard.press('e'); await until('E → sits at the bench', () => window.__app.player.w.mode === 'sit');
  await until('a lantern is made', () => window.__app.activities.journal.lanterns >= 1);
  await page.keyboard.press('e'); await until('E → up from the bench', () => !window.__app.activities.active && !window.__app.player.locked);
  // the ridge trail: set off from the trailhead, then take over with a move key
  await goTo('a.trail.spots.trailhead.clone()'); await page.waitForTimeout(600);
  await promptIs('Hike up to the ridge');
  await page.keyboard.press('e'); await until('E → hiking', () => window.__app.activities.active?.kind === 'hike' && !!window.__app.player.auto);
  await page.waitForTimeout(4000);
  out.hikeMoved = await page.evaluate(() => +window.__app.player.pos.distanceTo(window.__app.trail.spots.trailhead).toFixed(1));
  await page.keyboard.down('d'); await until('D hands the walk back', () => !window.__app.activities.active && !window.__app.player.auto); await page.keyboard.up('d');
  // the lookout: the scope and the campfire
  await goTo('a.trail.spots.scope.stand.clone()'); await page.waitForTimeout(600);
  await promptIs('Look through the scope');
  await page.keyboard.press('e'); await until('E → scope view', () => window.__app.activities.active?.kind === 'scope');
  await page.waitForTimeout(5000);      // (it minds the keys only after a second of the valley's own time, and this browser is slow)
  await page.keyboard.press('Escape'); await until('Esc → steps back', () => !window.__app.activities.active && !window.__app.cam.shot);
  await goTo('a.trail.fire.pos.clone().add(new a.player.pos.constructor(1.7, 0, 0)).setY(a.terrain.height(a.trail.fire.pos.x + 1.7, a.trail.fire.pos.z))'); await page.waitForTimeout(600);
  await promptIs('Light the campfire');
  await page.keyboard.press('e'); await until('E → fire lit', () => window.__app.trail.fire.lit === true);
  out.journal = await page.evaluate(() => document.querySelector('#journal')?.textContent?.replace(/\s+/g, ' ').slice(0, 240) || null);
} catch (e) { out.ERR = e.message.split('\n')[0]; }
out.errors = errors; out.warnings = [...new Set(warns)].slice(0, 12);
console.log(JSON.stringify(out, null, 1));
await browser.close().catch(() => {});
