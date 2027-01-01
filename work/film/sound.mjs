// node sound.mjs dir [names]            : each shot's sound from its log, through the game's own mixer → <name>.wav
// node sound.mjs dir --score out.wav section:times …  : the written score, end to end
import { open } from './lib.mjs'; import fs from 'node:fs';
const [dir, ...rest] = process.argv.slice(2), P = await open({ w: 320, h: 180, port: 8141 }); let id = 0;
await P.page.waitForFunction(() => window.__app.audio.bank.done, null, { timeout: 90000 });
const wav = (b, f) => { const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + b.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(3, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(48000, 24); h.writeUInt32LE(384000, 28); h.writeUInt16LE(8, 32); h.writeUInt16LE(32, 34); h.write('data', 36); h.writeUInt32LE(b.length, 40); fs.writeFileSync(f, Buffer.concat([h, b])); };
await P.page.evaluate(() => {
  const a0 = A.audio, Cls = a0.constructor, PRE = 1.5; window.send = async (buf, from, n, url) => { const L = buf.getChannelData(0), R = buf.getChannelData(1), o = new Float32Array(n * 2); for (let i = 0; i < n; i++) { o[2 * i] = L[from + i] || 0; o[2 * i + 1] = R[from + i] || 0; } await fetch(url, { method: 'POST', body: new Blob([o.buffer]) }); };
  const make = async (ctx) => { const au = new Cls(a0.bank); au.rec = a0.rec; au.offline = true; await a0.prepare(); au.start(ctx); au.nextBolt = 1e9; const g = au.master.gain; g.cancelScheduledValues(0); g.setValueAtTime(0.9, 0); return au; }; window.make = make;
  window.scene = async (log, dur, url) => {
    const go = async (dry) => {
      const sec = dur + PRE, ctx = new OfflineAudioContext(2, Math.ceil(48000 * sec), 48000), au = await make(ctx), Bed = au.beds.open.constructor, spots = {}; au.musicBus.disconnect(); au.cut?.(); const ev = {}; for (const e of log.ev) (ev[Math.round(e[0] * 30)] ||= []).push(e); const envAt = {}; for (const e of log.env) envAt[Math.round(e[0] * 30)] = e;
      const world = (e) => { if (!e) return; const [, env, ear, beds] = e; au.update(0.1, env, ear); for (const i in spots) if (!beds[i]) spots[i].set(0, 0.3, 0); for (const i in beds) { const [name, v, pan, hz] = beds[i], b = (spots[i] ||= new Bed(ctx, au.rec, name, name === 'hearth' ? au.ambBus : au.outBus, null, 9000)); b.set(v, 0.25, pan); b.tone(hz, 0.3); } for (const i in spots) spots[i].tick(0.1); };
      const act = ([, m, a, d]) => { try { if (m === 'step') au.step(a[0], a[1], (a[2] ?? 1) * Math.max(0.1, Math.min(1, 3.2 / d)) * 1.15); else if (m === 'reel') au.reel(a[0]); else au[m]?.(...a); } catch (e) { console.log('film: sound', m, String(e).slice(0, 90)); } };
      for (let n = -Math.round(PRE * 30); n < dur * 30; n++) { const t = n / 30 + PRE, tick = n % 3 === 0, es = n >= 0 && ev[n]; if (!tick && !es) continue; ctx.suspend(Math.min(sec - 0.01, t)).then(async () => { if (tick) world(envAt[Math.max(0, n)] || envAt[Math.max(...Object.keys(envAt).map(Number))]); if (n === -Math.round(PRE * 30)) { for (let i = 0; i < 160 && [...au.rec.beds.values()].some((e) => !e.buf && !e.failed); i++) await new Promise((r) => setTimeout(r, 50)); world(envAt[0]); } for (const e of es || []) act(e); ctx.resume(); }); }
      const buf = await ctx.startRendering(); if (!dry) await send(buf, Math.round(PRE * 48000), Math.round(dur * 48000), url);
    };
    await go(true); await new Promise((r) => setTimeout(r, 1200)); await go(false);      // once for the recordings to be fetched, once for real
  };
  window.score = async (parts, url) => {
    const { SECTIONS } = await import('/src/story/score.js'); let sec = 0.02; for (const [n, k] of parts) sec += n === 'rest' ? k : SECTIONS[n].bars * 240 / SECTIONS[n].bpm * k; const ctx = new OfflineAudioContext(2, Math.ceil(48000 * (sec + 5)), 48000), au = await make(ctx); au.ambBus.disconnect(); au.sfxBus.disconnect(); au.musicBus.gain.cancelScheduledValues(0); au.musicBus.gain.value = 1; au.musicBus.gain.setValueAtTime(1, 0);
    let t = 0.02, seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; for (const [n, k] of parts) { if (n === 'rest') { t += k; continue; } const S = SECTIONS[n], beat = 60 / S.bpm, L = S.bars * 4; for (let j = 0; j < Math.ceil(k); j++) for (const inst of ['pad', 'koto', 'flute', 'bell']) for (const [b, m0, len, v] of S[inst] || []) { if (b >= L || j + b / L >= k) continue; let m = 64 + m0; if (inst === 'flute' && m < 62) m += 12; au.music.play(inst, m, t + (j * L + b) * beat + (inst === 'pad' ? 0 : rnd() * 0.016), v * (0.94 + rnd() * 0.12), len * beat * (inst === 'flute' ? 0.98 : 1.04)); } t += k * L * beat; }
    await send(await ctx.startRendering(), 0, Math.ceil(48000 * (sec + 4.5)), url);
  };
});
const url = () => `/wav/${id++}`, get = (u) => new Promise((ok) => P.waits.set(u, ok)), full = (u) => 'http://127.0.0.1:8141' + u;
if (rest[0] === '--score') { const u = url(), g = get(u); await P.page.evaluate(([p, u]) => window.score(p, u), [rest.slice(2).map((s) => [s.split(':')[0], Number(s.split(':')[1] || 1)]), full(u)]); wav(await g, rest[1]); console.log('score', rest[1]); }
else for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json') && (!rest.length || rest.includes(f.slice(0, -5))))) { const J = JSON.parse(fs.readFileSync(`${dir}/${f}`)), u = url(), g = get(u), o = `${dir}/${f.slice(0, -5)}.wav`; if (!rest.length && fs.existsSync(o) && fs.statSync(o).mtimeMs > fs.statSync(`${dir}/${f}`).mtimeMs) continue; await P.page.evaluate(([l, d, u]) => window.scene(l, d, u), [J.log, J.dur, full(u)]); wav(await g, o); console.log(f.slice(0, -5), J.dur.toFixed(1), 's', J.log.ev.length, 'sounds'); }
await P.close(); process.exit(0);
