// node work/check_all.mjs [base-url] — plays through the whole game in the screenshot Chrome (CDP on :9333) and
// reports what works and what doesn't:
//   1. a real start: title, "Step into the meadow", walking, every key and every button
//   2. every activity prompt at every place it can appear (stepped frames, drawing off): started, run, left again,
//      and afterwards the wanderer is free, unlocked and somewhere real
//   3. swimming in the sea and the swim limit, the map, rain/season/time, and frame time at the main places
import { chromium } from 'playwright';
const BASE = (process.argv[2] || 'http://127.0.0.1:5173/').replace(/\/?$/, '/');
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
const results = [];
const check = (group, name, pass, info = '') => { results.push({ group, name, pass, info }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${group.padEnd(10)} ${name}${info ? '  — ' + info : ''}`); };
const watch = (page, bag) => {
  page.on('pageerror', (e) => bag.push('pageerror: ' + e.message + ' @ ' + (e.stack || '').split('\n')[1]?.trim()));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource.*404/.test(m.text())) bag.push('console: ' + m.text().slice(0, 240)); });
  page.on('response', (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) bag.push(`http ${r.status()}: ${r.url()}`); });
};

// ------------------------------------------------------------------------------------------- 1. a real start
// PART=1 this alone, PART=2 the rest alone (to run them side by side or again)
if (process.env.PART !== '2') {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }), page = await ctx.newPage(), errs = [];
  watch(page, errs);
  const t0 = Date.now();
  await page.goto(BASE + '?debugapp', { waitUntil: 'domcontentloaded' });
  const enter = page.locator('#enter');
  await enter.waitFor({ state: 'visible', timeout: 150000 });
  check('start', 'title screen and start button', true, `${((Date.now() - t0) / 1000).toFixed(1)} s to the button`);
  await page.waitForTimeout(800); await enter.click(); await page.waitForTimeout(3500);
  { // a first start opens with the film; Skip hands over to play
    const film = await page.evaluate(() => ({ on: window.__app.cinema.on, mode: window.__app.mode, skip: document.getElementById('film-skip').getBoundingClientRect().width }));
    check('start', 'the opening film plays, with Skip in sight', film.on && film.mode === 'film' && film.skip > 40, `mode ${film.mode}`);
    await page.click('#film-skip'); await page.waitForTimeout(3000);
    check('start', 'Skip ends it', await page.evaluate(() => !window.__app.cinema.on && window.__app.mode === 'play'));
  }
  const st = await page.evaluate(() => ({ mode: window.__app.mode, t: window.__app.env.elapsed }));
  await page.waitForTimeout(1500);
  const t2 = await page.evaluate(() => window.__app.env.elapsed);
  check('start', 'into play, the world running', st.mode === 'play' && t2 > st.t, `mode ${st.mode}, clock ${st.t.toFixed(1)} → ${t2.toFixed(1)}`);
  const pos = () => page.evaluate(() => { const p = window.__app.player.pos; return [p.x, p.y, p.z]; });
  await page.mouse.click(640, 420);
  const p0 = await pos(); await page.keyboard.down('w'); await page.waitForTimeout(2500); await page.keyboard.up('w'); const p1 = await pos();
  check('start', 'walking (W)', Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) > 3, `moved ${Math.hypot(p1[0] - p0[0], p1[2] - p0[2]).toFixed(1)} m`);
  await page.keyboard.down('Shift'); await page.keyboard.down('w'); await page.waitForTimeout(1500); await page.keyboard.up('w'); await page.keyboard.up('Shift');
  const p2 = await pos(); check('start', 'running (Shift+W)', Math.hypot(p2[0] - p1[0], p2[2] - p1[2]) > 4, `${Math.hypot(p2[0] - p1[0], p2[2] - p1[2]).toFixed(1)} m in 1.5 s`);
  await page.waitForTimeout(800);
  await page.evaluate(() => { const p = window.__app.player; window.__top = 0; const y = p.pos.y, t = setInterval(() => { window.__top = Math.max(window.__top, p.pos.y - y); }, 15); setTimeout(() => clearInterval(t), 1500); });
  await page.keyboard.press('Space'); await page.waitForTimeout(1600);
  { const top = await page.evaluate(() => window.__top); check('start', 'jump (Space)', top > 0.4 && top < 2, `rose ${top.toFixed(2)} m`); }
  await page.waitForTimeout(2500);

  const state = () => page.evaluate(() => { const a = window.__app; return {
    map: a.panels.map.open, moves: a.moves.open, about: a.panels.about.open, music: a.panels.music.open,
    help: document.getElementById('help')?.classList.contains('hidden'), rain: a.env.forcedWeather, season: a.env.seasonName,
    muted: a.audio.muted, lying: a.activities.isLying, inside: a.treehouse.isInside(a.player.pos), speed: a.panels.settings.timeSpeed, active: a.activities.active?.kind ?? null }; });
  const key = async (k, wait = 500) => { await page.keyboard.press(k); await page.waitForTimeout(wait); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));      
    /* (keys are read once a frame: a slow frame must not be overtaken by the next key) */ return state(); };
  let s = await key('n', 1500); check('keys', 'N opens the map', s.map); s = await key('Escape'); check('keys', 'Esc closes the map', !s.map);
  s = await key('g'); check('keys', 'G opens the moves list', s.moves); s = await key('Escape'); check('keys', 'Esc closes the moves list', !s.moves);
  s = await key('b'); check('keys', 'B opens about & credits', s.about); s = await key('Escape'); check('keys', 'Esc closes about', !s.about);
  s = await key('p'); check('keys', 'P opens music & sound', s.music); s = await key('Escape'); check('keys', 'Esc closes music', !s.music);
  const h0 = (await state()).help; s = await key('h'); check('keys', 'H toggles the help', s.help !== h0); await key('h');
  const w0 = (await state()).rain; s = await key('r'); check('keys', 'R brings rain / clears it', s.rain !== w0, `${w0} → ${s.rain}`); await key('r');
  const se0 = (await state()).season; s = await key('y'); check('keys', 'Y turns the season', s.season !== se0, `${se0} → ${s.season}`);
  for (let i = 0; i < 3; i++) await key('y', 200);          // round the year back to where it was
  const m0 = (await state()).muted; s = await key('m'); check('keys', 'M sound on/off', s.muted !== m0); await key('m');
  for (const k of ['2', '5', '9']) {                     // a few moves by their keys; part 2 plays every move to the end
    await page.keyboard.press(k); await page.waitForTimeout(1600); const a1 = (await state()).active;
    await page.keyboard.down('w'); await page.waitForTimeout(400); await page.keyboard.up('w'); await page.waitForTimeout(2600);
    const a2 = (await state()).active;
    check('keys', `move ${k} starts, walking cancels it`, !!a1 && !a2, `${a1} → ${a2}`);
  }
  const h1 = await page.evaluate(() => window.__app.env.hour); await page.keyboard.down('t'); await page.waitForTimeout(1500); await page.keyboard.up('t');
  const h2 = await page.evaluate(() => window.__app.env.hour);
  check('keys', 'T (held) passes time', ((h2 - h1 + 24) % 24) > 0.1, `${h1.toFixed(2)} → ${h2.toFixed(2)} h`);
  s = await key('i', 2500); check('keys', 'I goes home into the treehouse', s.inside);
  // the buttons along the bottom
  await page.locator('#btn-map').click(); await page.waitForTimeout(1200); s = await state(); check('buttons', 'Map', s.map); await key('Escape');
  await page.locator('#btn-moves').click(); await page.waitForTimeout(500); s = await state(); check('buttons', 'Moves', s.moves); await key('Escape');
  await page.locator('#btn-music').click(); await page.waitForTimeout(500); s = await state(); check('buttons', 'Music', s.music); await key('Escape');
  const sp0 = (await state()).speed; await page.locator('#btn-speed').click(); await page.waitForTimeout(300); s = await state();
  check('buttons', 'Time speed', s.speed !== sp0, `${sp0} → ${s.speed}`); while ((await state()).speed !== sp0) { await page.locator('#btn-speed').click(); await page.waitForTimeout(150); }
  await page.evaluate(() => { const a = window.__app, th = a.treehouse; a.player.pos.set(th.doorPos.x + 8, a.terrain.height(th.doorPos.x + 8, th.doorPos.z + 8), th.doorPos.z + 8); a.treehouse.insideW = 0; });
  await page.waitForTimeout(600);
  await page.locator('#btn-lie').click(); await page.waitForTimeout(1500); s = await state(); check('buttons', 'Lie down', s.lying);
  await page.keyboard.press('e'); await page.waitForTimeout(2500); s = await state(); check('buttons', 'get up again (E)', !s.lying && !s.active, `active ${s.active}`);
  await page.locator('#btn-home').click(); await page.waitForTimeout(2500); s = await state(); check('buttons', 'Home', s.inside);
  await page.locator('#help-about').click(); await page.waitForTimeout(500); s = await state(); check('buttons', 'About & credits link', s.about); await key('Escape');
  check('start', 'no errors in real play', !errs.length, errs.slice(0, 3).join(' | '));
  await page.close(); await ctx.close();
}

if (process.env.PART === '1') { console.log(`\n${results.filter((r) => r.pass).length}/${results.length} passed`); process.exit(0); }
// -------------------------------------------------------------------------------- 2. every activity, everywhere
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }), page = await ctx.newPage(), errs = [];
watch(page, errs);
await page.goto(BASE + '?debugapp&play&frames=2&fixed=0.033&noprewarm&hour=15', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready === true && window.__still === true, null, { timeout: 150000 });
await page.evaluate(() => {
  const a = window.__app;
  window.__step = (n) => { for (let i = 0; i < n; i++) window.__frame(); };
  window.__tp = (v) => { const p = a.player; p.pos.set(v.x, v.y, v.z); p.vel?.set?.(0, 0); p.vy = 0; p.swimming = false; p.surface = null; a.cam.target.set(v.x, v.y + 1.55, v.z); };
  window.__places = () => {
    const th = a.treehouse, L = a.lighthouse, S = L.spots, tr = a.trail, F = a.factory.spots, cw = a.cedar.spots, K = a.khata?.spots, T = a.orchard.trees[0];
    const g = (x, z) => ({ x, y: a.terrain.height(x, z), z });
    return [
      ['treehouse', 'branch', th.branchApproach], ['treehouse', 'bench', th.benchSeat], ['treehouse', 'door', th.doorPos],
      ['treehouse', 'bed', th.spots.bedSide], ['treehouse', 'table', th.spots.chair.approach], ['treehouse', 'armchair', th.spots.armchair.approach],
      ['lake', 'shore tree', a.shoreTree.approach], ['lake', 'dock end', a.village.dockEnd],
      ['works', 'lever', F.lever], ['works', 'lantern bench', F.benches[0].approach],
      ['ridge', 'trailhead', tr.spots.trailhead], ['ridge', 'summit', tr.spots.summit], ['ridge', 'view seat', tr.spots.view.approach],
      ['ridge', 'scope', tr.spots.scope.stand], ['ridge', 'campfire', tr.fire.pos],
      ['lighthouse', 'hill trailhead', L.route.spots.trailhead], ['lighthouse', 'terrace (summit)', L.route.spots.summit],
      ['lighthouse', 'ladder foot (watch room)', S.ladderFoot], ['lighthouse', 'watch desk', S.watchDesk.approach], ['lighthouse', 'lantern (beside the hatch)', S.lanternExit],
      ['lighthouse', 'gallery telescope', L.telescope.stand], ['lighthouse', 'gallery, island side', S.island.stand], ['lighthouse', 'gallery, sea side', S.sea.stand],
      ['lighthouse', 'stove', S.rocker.approach], ['lighthouse', 'desk', S.desk.approach], ['lighthouse', 'telescope', S.scope.stand],
      ['lighthouse', 'bench', S.bench.approach], ['lighthouse', 'fog bell', S.bell],
      ['coast', 'cove boat', a.shore.spots.boat.approach], ['cedars', 'great cedar', cw.stand], ['cedars', 'rest', cw.rest.approach],
      ...(K ? [['grandma', 'supper table', K.table.approach], ['grandma', 'settle', K.settle.approach], ['grandma', 'terrace bench', K.bench.approach], ['grandma', 'spinning wheel', K.wheel], ['grandma', 'stove', K.stove], ['grandma', 'bed', K.bed.side]] : []),
      ...(a.nature ? [['lake', 'plank table', a.nature.spots.table.approach]] : []),
      ['orchard', 'fruit tree', g(T.pos.x + 1.2, T.pos.z)], ['meadow', 'blossom tree', g(a.blossoms[0].group.position.x + 1.2, a.blossoms[0].group.position.z)],
    ].map(([area, name, v]) => ({ area, name, v: { x: v.x, y: v.y, z: v.z } }));
  };
  window.__runAct = async (v, text) => {
    const A = a.activities, p = a.player, out = { text };
    __tp(v); __step(4);
    const c = A.candidates().find((c) => c.text === text);
    if (!c) return { ...out, missing: true };
    try { c.go(); } catch (e) { return { ...out, threw: e.message }; }
    __step(2); out.kind = A.active?.kind ?? '(instant)';
    let i = 0;
    for (; i < 3000 && A.active; i++) {
      if (i === 150 || i === 400) a.input.pressed.add('escape');
      if (i === 260 || i === 520) a.input.pressed.add('e');
      if (i === 700) a.input.keys.add('w');
      if (i === 740) a.input.keys.delete('w');
      window.__frame();
      if (i % 25 === 0) await new Promise((r) => setTimeout(r, 4));     // let timers (fades, travel) run
    }
    a.input.keys.delete('w');
    out.frames = i; out.ended = !A.active; out.stillActive = A.active?.kind ?? null;
    out.finite = [p.pos.x, p.pos.y, p.pos.z, a.camera.position.x, a.camera.position.y].every(Number.isFinite);
    out.free = !p.locked && !a.cam.shot;
    out.y = +p.pos.y.toFixed(2);
    if (A.active) { A.active = null; p.locked = false; a.cam.clearShot(); }
    __step(3);
    return out;
  };
});
await page.evaluate(() => { window.__noRender = true; });
// every move in the list, played to its end (falls included: he picks himself up)
const mv = await page.evaluate(async () => {
  const a = window.__app, out = [], ids = [...document.querySelectorAll('#moves [data-move]')].map((b) => b.dataset.move);
  const x = -20, z = 60;
  for (const id of ids) {
    __tp({ x, y: a.terrain.height(x, z), z }); for (let k = 0; k < 90 && (k < 10 || a.player.air); k++) __step(1);      // landed from the move before
    const ok = a.moves.perform(id); __step(2); const kind = a.activities.active?.kind ?? a.rig?.playing ?? null;
    // held poses (sitting, kneeling) last until he walks: a player would press W after a moment
    let i = 0; for (; i < 900 && (a.activities.active || a.rig?.playing); i++) {
      if (i === 90) a.input.keys.add('w'); if (i === 100) a.input.keys.delete('w');
      window.__frame(); if (i % 30 === 0) await new Promise((r) => setTimeout(r, 2));
    }
    a.input.keys.delete('w');
    out.push({ id, ok, kind, frames: i, done: !a.activities.active && !a.player.locked, y: a.player.pos.y });
    if (a.activities.active) { a.activities.active = null; a.player.locked = false; }
  }
  return out;
});
for (const m of mv) check('moves', m.id, m.ok && m.done && Number.isFinite(m.y), `${m.kind}, over in ${m.frames} frames`);
const places = await page.evaluate(() => window.__places());
const seen = new Set();
for (const pl of places) {
  const texts = await page.evaluate((v) => { __tp(v); __step(6); return window.__app.activities.candidates().map((c) => c.text); }, pl.v);
  if (!texts.length) { check(pl.area, `${pl.name}: a prompt appears`, false, 'no prompt here'); continue; }
  for (const t of texts) {
    if (/Hike/.test(t) && seen.has(t)) continue;           // the long walks once each
    seen.add(t);
    const n = errs.length;
    const r = await page.evaluate(([v, t]) => window.__runAct(v, t), [pl.v, t]);
    const fail = r.missing ? 'prompt vanished' : r.threw ? 'threw: ' + r.threw : !r.ended ? `still "${r.stillActive}" after ${r.frames} frames` : !r.finite ? 'position became invalid' : !r.free ? 'left locked / camera stuck' : errs.length > n ? errs[n] : '';
    check(pl.area, `${pl.name}: “${t}”`, !fail, fail || `${r.kind}, done in ${r.frames} frames`);
  }
}

// ---------------------------------------------------------------- 3. the sea, the map, the weather, frame time
{
  const r = await page.evaluate(() => {
    const a = window.__app, p = a.player, C = { x: 2, z: 300 };
    __tp({ x: C.x, y: 0, z: C.z + 40 }); __step(60);
    const swimming = p.swimming, depth = a.terrain.height(p.pos.x, p.pos.z);
    __tp({ x: C.x, y: 0, z: C.z + 260 }); p.swimming = true; __step(30);
    const out = Math.hypot(p.pos.x - C.x, p.pos.z - (C.z + 260));
    return { swimming, depth: +depth.toFixed(1), pulledBack: +out.toFixed(1), finite: Number.isFinite(p.pos.x + p.pos.y + p.pos.z) };
  });
  check('sea', 'swimming off the cove', r.swimming, `sea floor ${r.depth} m`);
  check('sea', 'the swim limit brings you back', r.pulledBack > 20 && r.finite, `pulled back ${r.pulledBack} m`);
  const m = await page.evaluate(async () => {
    const a = window.__app; await a.panels.map.show(); await new Promise((r) => setTimeout(r, 400));
    const cv = document.querySelector('#map canvas'), ok = a.panels.map.open && cv && cv.width > 100;
    const items = [...document.querySelectorAll('#map li .mn-name')].map((e) => e.textContent);
    a.panels.map.hide(); return { ok, items };
  });
  check('map', 'the map paints and lists places', m.ok && m.items.length > 3, m.items.slice(0, 4).join(', '));
  const w = await page.evaluate(() => {
    const a = window.__app, e = a.env; const r0 = e.forcedWeather; e.toggleRain(); __step(90); const rain = e.rain;
    e.toggleRain(); for (let k = 0; k < 4; k++) { e.nextSeason(); __step(10); } __step(10);
    return { rain: +rain.toFixed(2), r0 };
  });
  check('weather', 'rain comes in', w.rain > 0.05, `rain ${w.rain}`);
}
await page.evaluate(() => { window.__noRender = false; });
for (const [name, x, z] of [['meadow', -20, 60], ['treehouse', -40, 86], ['lake shore', 10, -120], ['old cedar wood', -222, 118], ['lighthouse terrace', -283, 246], ['south cove', 2, 296], ['lantern works', 150, -40]]) {
  const ms = await page.evaluate(([x, z]) => {
    const a = window.__app; __tp({ x, y: a.terrain.height(x, z), z }); __step(20);
    const gl = a.renderer.getContext(); gl.finish(); const t0 = performance.now(); __step(40); gl.finish(); return (performance.now() - t0) / 40;
  }, [x, z]);
  check('frame time', name, ms < 60, `${ms.toFixed(1)} ms a frame (${(1000 / ms).toFixed(0)} fps) at full quality; play lowers quality on its own when slow`);
}
check('stepped', 'no errors through all of it', !errs.length, errs.slice(0, 3).join(' | '));
await page.close(); await ctx.close();
const bad = results.filter((r) => !r.pass);
console.log(`\n${results.length - bad.length}/${results.length} passed`);
for (const b of bad) console.log(`  FAIL ${b.group}: ${b.name} — ${b.info}`);
process.exit(0);
