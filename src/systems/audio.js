// What you hear. Two sources, mixed as one place:
//   recordings (recordings.js): wind in grass, pines and broad leaves, rain, the sea, a dawn chorus, crickets, footsteps on nine kinds of
//   ground, hooves, creaking timber, thunder
//   sounds made in code (soundbank.js): the Japanese birds and insects no recording here has (uguisu, higurashi, kite, frogs, bell
//   crickets), snow, iron, wading, the machines, the music; and a stand-in for every recording, for as long as it is not there yet
// The mix follows the picture. The gust you hear is the gust that crosses the grass; walls take the top off what is outside; the lake
// and the sea are on the side they are on; thunder comes as long after its flash as it is far away. It is looked at some 12 times a
// second, and the context asks for a comfortable "playback" buffer, so busy frames never cause dropouts.
import { Music } from './music.js';
import { Recordings, Bed } from './recordings.js';
import { gustAt } from '../core/noise.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const clamp01 = (v) => Math.max(0, Math.min(1, v)), rnd = (a, b) => a + Math.random() * (b - a), ramp = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
// a step on each kind of ground: which recording, how loud, how bright when he walks (running is brighter), how fast it is played
const STEP = {
  grass: ['blade', 0.8, 17000, 1, 'bladerun'], leaves: ['leaves', 0.66, 17000], dirt: ['dirt', 0.46, 3000], sand: ['dirt', 0.56, 1300, 0.86], gravel: ['gravel', 0.4, 3200], mud: ['mud', 0.58, 2400], stone: ['stone', 0.38, 3000], wood: ['wood', 0.34, 2400],
  needles: ['blade', 0.68, 17000, 1, 'bladerun'], snow: ['snow', 0.27, 2800],
};
const MADE = { snow: 0.72, iron: 0.27, wool: 0.2, water: 0.27, stone: 0.35, wood: 0.45, dirt: 0.8, grass: 0.8 };      // and the ones made in code, to sit beside them
// recordings beside the made sounds of the same name: how much to take off or put on so that callers need not care which one plays
const TRIM = { creak: 1, dirt: 1, grass: 1, wood: 1, stone: 1, moo: 1, hoof: 1, clop: 1, stones: 1 };

const LOOSE = /^(snow|dirt|sand|gravel|mud)$/;
const VOICE = new WeakMap();                                   // buffer → what brings its loudest 0.4 s to −12 dB
const evenVoice = (b) => { let k = VOICE.get(b); if (k) return k; const d = b.getChannelData(0), w = Math.floor(b.sampleRate * 0.4); let m = 1e-9; for (let i = 0; i < d.length; i += w) { let e = 0; const n = Math.min(d.length, i + w); for (let j = i; j < n; j++) e += d[j] * d[j]; m = Math.max(m, e / w); } VOICE.set(b, k = Math.min(1.6, 0.251 / Math.sqrt(m))); return k; };

export class Audio {
  constructor(bank) {
    this.bank = bank;
    this.ctx = null; this.muted = false; this.started = false;
    this.settings = { master: 0.65, music: 0.65, ambience: 0.85, tempo: 1 };
    this.ducked = false;     // an external player (Spotify / YouTube) is playing
    this.acc = 0;
    this.env = { snow: 0 }; this.rec = new Recordings(); this.gust = 0; this.shut = 0; this.nextBolt = 20; this.snap = 0; this.lastKind = 'grass';
  }
  // the small recordings, fetched while the title is up
  prepare() { return this.rec.early(); }

  start(given = null) {
    if (this.started) return;
    this.started = true;
    let ctx = given;
    if (!ctx) {
      try { ctx = new AudioContext({ latencyHint: 'playback' }); }
      catch (e) { ctx = new AudioContext(); }
    }
    this.ctx = ctx;
    if (!given && ctx.state !== 'running') ctx.resume();

    this.master = ctx.createGain(); this.master.gain.value = 0;
    this.master.gain.linearRampToValueAtTime(this.settings.master, ctx.currentTime + 3);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 2.5; comp.attack.value = 0.02; comp.release.value = 0.3;
    const makeup = ctx.createGain(); makeup.gain.value = 1.6;
    // the whole of it a little rounder at the top: nothing in the valley should prick the ear
    const round = ctx.createBiquadFilter(); round.type = 'highshelf'; round.frequency.value = 4200; round.gain.value = -3;
    this.master.connect(round).connect(comp).connect(makeup).connect(ctx.destination);
    // buses
    this.ambBus = ctx.createGain(); this.ambBus.connect(this.master);
    // everything that is out of doors goes through the walls of whatever room he is in
    this.outBus = ctx.createGain(); this.walls = ctx.createBiquadFilter(); this.walls.type = 'lowpass'; this.walls.frequency.value = 18000; this.walls.Q.value = 0.4; this.outBus.connect(this.walls).connect(this.ambBus);
    // and rain is heard on the roof
    this.roof = ctx.createBiquadFilter(); this.roof.type = 'lowpass'; this.roof.frequency.value = 1150; this.roof.Q.value = 0.3; const roofLow = ctx.createBiquadFilter(); roofLow.type = 'highpass'; roofLow.frequency.value = 180; this.roof.connect(roofLow).connect(this.ambBus);
    this.sfxBus = ctx.createGain(); this.sfxBus.connect(this.master);
    this.musicBus = ctx.createGain(); this.musicBus.gain.value = 0; this.musicBus.connect(this.master);
    // one shared room: a short (2.2 s) impulse is far lighter than the old 3.2 s one
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.impulse(2.2, 2.6);
    this.reverbIn = ctx.createGain(); this.reverbIn.gain.value = 0.45;
    this.reverbIn.connect(this.reverb).connect(this.master);
    // a small timbered room: short and dull
    this.roomIn = ctx.createGain(); this.roomIn.gain.value = 0.9; const small = ctx.createConvolver(), soft = ctx.createBiquadFilter(); small.buffer = this.impulse(0.42, 3.4); soft.type = 'lowpass'; soft.frequency.value = 3200; this.roomIn.connect(small).connect(soft).connect(this.master);

    // ---- continuous beds: noise loops through gentle filters
    this.noiseBuf = this.makeNoise(4, false);
    this.brownBuf = this.makeNoise(6, true);
    const bed = (buf, rate, type, freq, q) => {
      const s = this.loopSrc(buf, rate);
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0;
      s.connect(f).connect(g).connect(this.outBus);
      return { f, g };
    };
    this.wind = bed(this.brownBuf, 1, 'bandpass', 400, 0.6);
    this.leaves = bed(this.noiseBuf, 1, 'highpass', 3500, 0.7);
    this.rain = bed(this.noiseBuf, 0.7, 'bandpass', 2400, 0.4);
    this.rainLow = bed(this.brownBuf, 1.3, 'lowpass', 600, 0.7);
    this.water = bed(this.brownBuf, 0.9, 'lowpass', 500, 0.7);
    this.surf = bed(this.brownBuf, 0.55, 'lowpass', 320, 0.5);       // the sea round the island: the swell breaking
    this.wash = bed(this.noiseBuf, 0.8, 'bandpass', 1400, 0.35);     // and running back up the sand
    this.nightBeds = null;     // frogs / crickets, added once the bank has them
    // ---- and the recorded ones, each sent for when the mix first wants it
    this.beds = {}; for (const n of ['pines', 'open', 'howl', 'foliage', 'dawn', 'day', 'meadow', 'crickets', 'rain', 'sea', 'lap', 'high']) this.beds[n] = new Bed(ctx, this.rec, n, this.outBus, n === 'dawn' || n === 'day' ? [this.reverbIn, 0.12] : null, /^(pines|open|foliage|high)$/.test(n) ? 4000 : 0);
    this.placed = [];      // and those that belong to one spot (places.js): the mill wheel, a fire, the boiler
    this.beds.wade = new Bed(ctx, this.rec, 'wade', this.outBus);
    this.beds.roof = new Bed(ctx, this.rec, 'rain', this.roof); this.spring = new Bed(ctx, this.rec, 'stream', this.outBus);

    this.music = new Music(this);
    this.music.tempo = this.settings.tempo;
    this.nextBird = 2; this.nextInsect = 6; this.nextDrip = 0; this.t = 0;
    this.applyLevels();
  }

  impulse(sec, decay) {
    const ctx = this.ctx, len = Math.floor(ctx.sampleRate * sec);
    const b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay) * (i < 200 ? i / 200 : 1);
    }
    return b;
  }
  makeNoise(sec, brown) {
    const ctx = this.ctx, len = Math.floor(ctx.sampleRate * sec);
    const b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      if (brown) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
      else d[i] = Math.random() * 2 - 1;
    }
    // crossfade the ends so the loop has no seam
    const x = Math.floor(ctx.sampleRate * 0.05);
    for (let i = 0; i < x; i++) { const w = i / x; d[i] = d[i] * w + d[len - x + i] * (1 - w); }
    return b;
  }
  loopSrc(buf, rate = 1) {
    const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate;
    s.start(0, Math.random() * buf.duration);
    return s;
  }

  // ---------------------------------------------------------------- mixer & settings
  applyLevels() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, s = this.settings;
    this.master.gain.setTargetAtTime(this.muted ? 0 : s.master, t, 0.25);
    this.ambBus.gain.setTargetAtTime(s.ambience * (this.ducked ? 0.6 : this.filming ? 0.7 : 1), t, 0.4);
    this.musicBus.gain.setTargetAtTime(this.ducked || this.boxOn ? 0 : s.music * 0.76, t, 0.6);
    if (this.music) this.music.tempo = s.tempo;
  }
  set(key, v) { this.settings[key] = v; this.applyLevels(); }
  duck(on) { this.ducked = on; this.applyLevels(); }
  filmDuck(on) { this.filming = on; this.applyLevels(); }       // under a film the birds and the wind stand back a little
  toggleMute() { if (!this.ctx) return; this.muted = !this.muted; this.applyLevels(); }

  // ---------------------------------------------------------------- one-shots
  play(buf, { vol = 1, rate = 1, pan = 0, rev = 0, room = 0, bus = this.sfxBus, when = 0, from = 0, len = 0, lp = 0 } = {}) {
    if (!buf || !this.ctx) return null;
    const ctx = this.ctx, s = ctx.createBufferSource();
    s.buffer = buf; s.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = vol;
    if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.min(19000, lp); f.Q.value = 0.3; s.connect(f).connect(g); } else s.connect(g);
    if (bus === this.outBus) rev *= 1 - 0.8 * this.shut; let out = g;
    if (pan) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); out = p; }
    out.connect(bus);
    if (rev) { const r = ctx.createGain(); r.gain.value = rev; out.connect(r); r.connect(this.reverbIn); }
    if (room) { const r = ctx.createGain(); r.gain.value = room; out.connect(r); r.connect(this.roomIn); }
    if (len) s.start(when || ctx.currentTime, from, len); else s.start(when || ctx.currentTime);
    return s;
  }
  fx(name, opts = {}) { const t = this.rec.take(name); if (t) return this.play(t.buf, { ...opts, ...t, vol: (opts.vol ?? 1) * (TRIM[name] ?? 1) }); const l = this.bank.foley[name]; return l ? this.play(pick(l), opts) : null; }

  step(kind, speed, soft = 1) {
    if (!this.ctx || this.muted) return; this.lastKind = kind;
    if (this.env.snow > 0.5 && STEP[kind] && !/^(wood|stone)$/.test(kind)) kind = 'snow';
    const run = clamp01((speed - 1.7) / 3.4), side = this.foot = -(this.foot || 1), S = STEP[kind], t = S && (S[4] && run > 0.4 && this.rec.take(S[4]) || this.rec.take(S[0])), rev = this.roomRev || 0, room = this.roomSmall || 0;
    if (t) {
      this.play(t.buf, { ...t, vol: S[1] * (LOOSE.test(kind) ? 0.42 + 0.3 * run : 0.5 + 0.24 * run) * rnd(0.88, 1.06) * soft, rate: (S[3] || 1) * rnd(0.93, 1.06), pan: side * 0.06, lp: S[2] * (LOOSE.test(kind) ? 1 - 0.42 * run : 1 + 0.35 * run) * rnd(0.85, 1.15), rev, room });
      // the weight of him in the ground under it: without that a run through snow or sand is only hiss
      const e = LOOSE.test(kind) && this.rec.take('turfrun'); if (e) this.play(e.buf, { ...e, vol: (0.12 + 0.24 * run) * rnd(0.85, 1.1) * soft, rate: rnd(0.9, 1.02), pan: side * 0.06, lp: kind === 'snow' ? 420 : 620 });
      if (kind === 'gravel' && Math.random() < 0.05 + 0.08 * run) this.fx('stones', { vol: rnd(0.05, 0.13), rate: rnd(0.95, 1.2), pan: side * 0.25, when: this.ctx.currentTime + 0.09 });      // one got away down the slope
    } else {
      const v = 0.22 + Math.min(1, speed / 5) * 0.25, name = /^(iron|stone|wool|wood|water|snow|dirt)$/.test(kind) ? kind : /^(sand|gravel|mud)$/.test(kind) ? 'dirt' : 'grass';
      this.fx(name, { vol: v * soft * (MADE[name] ?? 1), rate: 0.9 + Math.random() * 0.2, rev, room });
    }
    if (Math.random() < 0.34 - 0.2 * run) this.fx('swish', { vol: 0.016, rate: 0.7 + Math.random() * 0.2, lp: 2600 });      // his coat
  }
  // coming down from a jump: the other foot, a moment after the first, and the weight of him
  land(v) { if (!this.ctx || this.muted || this.lastKind === 'water') return; const k = clamp01((v - 1.5) / 7); setTimeout(() => this.step(this.lastKind, 2.5 + 3 * k, 0.8), 45 + Math.random() * 30); this.fx('thud', { vol: 0.08 + 0.26 * k, rate: rnd(0.8, 0.95), room: this.roomSmall || 0, rev: this.roomRev || 0 }); }
  splash(big = 1) { this.fx('splash', { vol: 0.5 * big, rate: 1.1 - big * 0.2, rev: 0.2 }); }
  plop() { this.fx('plop', { vol: 0.35, rate: 0.9 + Math.random() * 0.3 }); }
  thud() { this.fx('thud', { vol: 0.5, rate: 0.9 + Math.random() * 0.2 }); }
  flap() { this.fx('flap', { vol: 0.3, rate: 0.9 + Math.random() * 0.25 }); }
  whoosh() { this.fx('whoosh', { vol: 0.35 }); }
  rustle(v = 1) { this.fx('rustle', { vol: 0.45 * v, rate: 0.9 + Math.random() * 0.2 }); }
  door() { this.fx('door', { vol: 0.35, rev: 0.15 }); }
  chime() { this.music?.chime(); }
  moo(pan = 0, vol = 0.05) { if (!this.muted) this.fx(vol > 0.045 ? 'moo2' : 'moo', { vol: Math.min(0.8, vol * 6), pan, rev: 0.35, rate: 0.92 + Math.random() * 0.16, bus: this.outBus }); }
  hoof(kind, vol, pan, heavy = 1) { const t = this.rec.take(kind); if (t) this.play(t.buf, { ...t, vol, pan, rate: rnd(0.93, 1.07) / heavy, bus: this.outBus }); else this.fx('dirt', { vol: vol * 0.8, rate: 0.72 / heavy, pan }); }
  reel(on) {
    if (!this.ctx) return;
    if (on && !this.reelSrc && this.bank.foley.reel) {
      this.reelSrc = this.play(this.bank.foley.reel[0], { vol: 0.25 });
      if (this.reelSrc) this.reelSrc.loop = true;
    } else if (!on && this.reelSrc) { try { this.reelSrc.stop(); } catch (e) {} this.reelSrc = null; }
  }

  // a gull's call: a nasal, falling "kyow" (a few gliding partials through a band-pass), sometimes a run of them
  gull(vol = 0.15, pan = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime, n = Math.random() < 0.4 ? 3 + Math.floor(Math.random() * 3) : 1;
    const out = ctx.createGain(); out.gain.value = vol;
    const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
    out.connect(p).connect(this.outBus);
    const r = ctx.createGain(); r.gain.value = 0.45 * (1 - 0.8 * this.shut); p.connect(r).connect(this.reverbIn);
    const f0 = 1450 + Math.random() * 250;
    for (let i = 0; i < n; i++) {
      const t = t0 + i * 0.3 + Math.random() * 0.04, d = i === 0 ? 0.45 : 0.24;
      for (const [m, g] of [[1, 0.55], [2.02, 0.25], [3.03, 0.1]]) {
        const o = ctx.createOscillator(); o.type = 'sawtooth';
        o.frequency.setValueAtTime(f0 * 0.5 * m, t); o.frequency.linearRampToValueAtTime(f0 * 0.6 * m, t + 0.05); o.frequency.exponentialRampToValueAtTime(f0 * 0.36 * m, t + d);
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1300; bp.Q.value = 1.3;
        const gg = ctx.createGain(); gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(g, t + 0.03); gg.gain.setTargetAtTime(0, t + d * 0.6, d * 0.2);
        o.connect(bp).connect(gg).connect(out); o.start(t); o.stop(t + d + 0.4);
      }
    }
  }

  // the fog bell on the lighthouse terrace: the music's bell, two octaves down, rung twice
  bellToll() {
    const n = this.bank?.inst?.bell; if (!n?.length || !this.ctx) return;
    const s = n.reduce((a, b) => (b.midi < a.midi ? b : a)), t = this.ctx.currentTime;
    for (const [dt, v] of [[0, 0.55], [1.6, 0.42]]) { this.play(s.buf, { vol: v, rate: 0.25, rev: 0.7, when: t + dt }); this.play(s.buf, { vol: v * 0.35, rate: 0.5, rev: 0.7, when: t + dt + 0.01 }); }
  }

  bird(name, vol, pan, rate = 1) {
    if (name === 'owl') { const t = this.rec.take('owl'); if (t) { this.play(t.buf, { ...t, vol: vol * 1.6, pan, rate: 0.94 + Math.random() * 0.1, rev: 0.5, bus: this.outBus }); return; } }
    const l = this.bank.birds[name]; if (!l) return; const b = pick(l), insect = name === 'minmin' || name === 'higurashi', d = insect ? 0.5 : Math.random();
    // (the bank levels them by their peaks, which makes a pure whistle far louder than a rattle: here they are matched by how loud they sound, and each sits at some distance)
    this.play(b, { vol: vol * (insect ? 1 : evenVoice(b) * (1.25 - 0.75 * d)), pan: pan * (1 - 0.4 * d), rate: rate * (0.96 + Math.random() * 0.08), rev: 0.22 + 0.4 * d, lp: insect ? undefined : 13000 - 8500 * d, bus: this.outBus });
  }

  // ---------------------------------------------------------------- mixer update (throttled)
  // the picture has jumped somewhere else: so does the sound, at once
  cut() { this.snap = 3; this.acc = 1; }

  // thunder in heavy rain: a flash (onFlash, if anyone shows it), and the sound of it at 340 m a second
  storm(step, env) {
    const h = env.snowCover < 0.35 ? clamp01((env.rain - 0.5) * 2.4) : 0; if (!h) { this.nextBolt = rnd(10, 30); if (env.rain < 0.1) this.rec.forget('thunder'); return; }
    this.rec.shot('thunder', 24000); if ((this.nextBolt -= step * h) > 0) return; this.nextBolt = rnd(24, 80); this.bolt(1.3 + 6 * Math.random());
  }
  // some still nights a train pulls out, far away over the water, and is gone. Not often
  nightTrain(step, env, ctx) {
    const ok = env.nightFactor > 0.8 && env.rain < 0.1 && env.wind < 0.9 && (ctx.indoor || 0) < 0.5; if (this.trainT === undefined) this.trainT = rnd(70, 200); if (!ok) return; if ((this.trainT -= step) > 0) return; const t = this.rec.take('train'); if (!t) { this.trainT = 4; return; }
    this.trainT = rnd(420, 900); this.train(t);
  }
  train(t = this.rec.take('train')) { return t && this.play(t.buf, { ...t, vol: 0.085, lp: 720, rate: 0.9, pan: Math.random() < 0.5 ? -0.55 : 0.55, rev: 0.5, bus: this.outBus }); }
  // the music box by the bed: a long tune, so it is streamed and not unpacked; the valley's own music waits for it to end
  musicBox(on) {
    if (!this.ctx) return false; const E = this.boxEl; if (!on) { if (E) { const g = this.boxG.gain, t = this.ctx.currentTime; g.setTargetAtTime(0, t, 0.5); setTimeout(() => E.pause(), 1800); } this.boxOn = false; this.applyLevels(); return false; }
    if (!E) { const e = this.boxEl = new window.Audio(`${import.meta.env.BASE_URL}sounds/diary.ogg`); e.preload = 'auto'; const s = this.ctx.createMediaElementSource(e), hp = this.ctx.createBiquadFilter(), g = this.boxG = this.ctx.createGain(), f = this.boxF = this.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 260; f.type = 'lowpass'; f.frequency.value = 7000; g.gain.value = 0; s.connect(hp).connect(g).connect(f).connect(this.ambBus); const r = this.ctx.createGain(); r.gain.value = 0.35; f.connect(r).connect(this.roomIn); e.addEventListener('ended', () => { this.boxOn = false; this.applyLevels(); this.fx('tick', { vol: 0.1 }); }); }
    this.boxEl.currentTime = 0; this.boxEl.play().catch(() => { this.boxOn = false; this.applyLevels(); }); this.boxOn = true; this.applyLevels(); return true;
  }
  bolt(km) {
    const pan = rnd(-0.6, 0.6); this.onFlash?.(clamp01(1.7 / km), pan); const t = this.rec.take('thunder'); if (!t || this.muted) return null; const near = 1.3 / km;
    // (some of the recordings wait a second or two before the clap: begin at the clap)
    const d = t.buf.getChannelData(0), sr = t.buf.sampleRate, a = Math.floor((t.from || 0) * sr), n = Math.min(d.length - a, 4 * sr); let pk = 0, i = 0; for (let k = 0; k < n; k += 7) pk = Math.max(pk, Math.abs(d[a + k])); while (i < n && Math.abs(d[a + i]) < pk * 0.12) i++;
    const lead = Math.max(0, i / sr - 0.05);
    return this.play(t.buf, { from: (t.from || 0) + lead, len: t.len ? t.len - lead : 0, vol: 0.6 * near ** 0.75, lp: 260 + 5200 * near ** 1.5, rate: rnd(0.9, 1.05), pan, rev: 0.2, bus: this.outBus, when: this.ctx.currentTime + Math.min(16, km / 0.343) });
  }

  // ctx: where the ear is (main.js audioContext), or a function that finds out
  update(dt, env, ctx) {
    if (!this.ctx || (this.ctx.state !== 'running' && !this.offline)) return;
    this.acc += dt;
    if (this.acc < 0.08) return; if (typeof ctx === 'function') ctx = ctx();
    const step = Math.min(this.acc, 0.5); this.acc = 0;
    this.t += step;
    const now = this.ctx.currentTime;
    const night = env.nightFactor, rain = env.rain, snow = env.snowCover, h = env.hour;
    this.env.snow = snow;

    // ---- the air. The gust that crosses the grass, at his left hand, where he stands and at his right
    const snap = this.snap > 0; if (snap) this.snap--; const q = snap ? 0.06 : 0.45, slow = snap ? 0.06 : 1.4, T = env.elapsed || 0, x = ctx.x || 0, z = ctx.z || 0, rx = (ctx.rx || 0) * 9, rz = (ctx.rz || 0) * 9;
    const gl = gustAt(x - rx, z - rz, T), gc = gustAt(x, z, T), gr = gustAt(x + rx, z + rz, T), gust = ramp(0.22, 0.95, gl * 0.25 + gc * 0.5 + gr * 0.25), lean = (gr - gl) * 0.45;
    const W = clamp01((env.wind - 0.08) / 0.95) * (1 + Math.min(1, (ctx.height || 0) * 0.03)) * (1 - 0.5 * night * (1 - rain)), alt = ramp(16, 52, ctx.alt || 0), tree = ctx.treeNear, cedar = ctx.cedar || 0, pine = Math.max(cedar, snow, 0.35 + 0.45 * alt), shut = this.shut = (ctx.indoor || 0) * (ctx.walls ?? 0.8); this.gust = gust * W;
    this.walls.frequency.setTargetAtTime(18000 * (400 / 18000) ** shut, now, snap ? 0.05 : 0.25); this.outBus.gain.setTargetAtTime(1 - 0.58 * shut, now, snap ? 0.05 : 0.25);
    const B = this.beds, air = 0.15 + 1.2 * gust, fresh = Math.min(1.3, W * air * 1.25); B.open.tone(900 + 7500 * fresh, q); B.pines.tone(1700 + 11000 * fresh, q); B.foliage.tone(2300 + 13000 * fresh, q); B.high.tone(1500 + 9000 * fresh, q);
    B.open.set((0.045 + 0.34 * W * air) * (1 - 0.6 * tree) * (1 - 0.7 * alt), q, lean);
    B.foliage.set((0.03 + 0.62 * W * air) * tree * (1 - pine) * (1 - snow), q, lean);
    B.pines.set((0.035 + 0.5 * W * air) * tree * pine, q, lean * 0.8);
    B.high.set((0.1 + 0.6 * W * air) * alt, q, lean);
    B.howl.set(ramp(0.7, 1.35, env.wind + (ctx.height || 0) * 0.01 + 0.15 * alt) * (0.12 + 0.3 * gust) * (0.35 + 0.65 * Math.max(ctx.indoor || 0, alt)), slow, 0);
    const wet = rain * (snow > 0.5 ? 0.05 : 1); B.rain.set(wet * (0.74 + 0.14 * tree), snap ? 0.06 : 0.8, 0); B.roof.set(wet * (ctx.indoor || 0) * 0.42, snap ? 0.06 : 0.5, 0);
    this.storm(step, env);
    // the made ones, for as long as the recorded one is not there
    const not = (b) => (b.on ? 0 : 1), windV = (0.05 + env.wind * 0.12 + gust * 0.06) * (1 + (ctx.height || 0) * 0.04);
    this.wind.g.gain.setTargetAtTime(windV * (B.open.on || B.pines.on || B.foliage.on || B.high.on ? 0.1 * (0.3 + gust) : 1), now, 1);      // (a little of it stays underneath: the low push of air)
    this.wind.f.frequency.setTargetAtTime((260 + gust * 420 + env.wind * 200) * (1 - 0.45 * cedar), now, 0.6);
    this.leaves.g.gain.setTargetAtTime((0.004 + gust * 0.014 * (1 - snow)) * tree * not(B.foliage), now, 0.6);
    this.rain.g.gain.setTargetAtTime(rain * 0.11 * (snow > 0.5 ? 0.15 : 1) * not(B.rain), now, 0.8);
    this.rainLow.g.gain.setTargetAtTime(rain * 0.08 * (snow > 0.5 ? 0.2 : 1) * (B.rain.on ? 0.3 : 1), now, 0.8);
    // the lake against its bank; the sea, louder near the waterline
    const lap = Math.max(0, 1 - ctx.lakeDist / 42) ** 1.6 * (snow > 0.7 ? 0.06 : 1), sea = Math.max(0, 1 - (ctx.seaDist ?? 999) / 120) ** 1.5 * (snow > 0.7 ? 0.7 : 1);
    const veil = 1 - 0.6 * tree * ramp(12, 50, ctx.seaDist ?? 999);      // trees between him and the shore take most of the surf away
    B.lap.set(lap * (0.17 + 0.26 * W), q, (ctx.lakePan || 0) * 0.6); B.sea.set(sea * veil * (0.37 + 0.2 * W), slow * 0.6, (ctx.seaPan || 0) * 0.45);
    this.water.g.gain.setTargetAtTime(lap * (0.05 + 0.04 * Math.sin(this.t * 0.7) ** 2) * not(B.lap), now, 0.4);
    this.water.f.frequency.setTargetAtTime(300 + 260 * Math.sin(this.t * 0.9) ** 2, now, 0.3);
    const wave = Math.pow(0.5 + 0.5 * Math.sin(this.t * 0.86), 3), back = Math.pow(0.5 + 0.5 * Math.sin(this.t * 0.86 - 1.3), 4);      // (the swell's period: water.js SWELL w1)
    this.surf.g.gain.setTargetAtTime(sea * veil * (0.04 + 0.13 * wave) * (1 + env.wind * 0.4) * (B.sea.on ? 0.22 : 1), now, 0.35);
    this.surf.f.frequency.setTargetAtTime(220 + 520 * wave, now, 0.4);
    this.wash.g.gain.setTargetAtTime(sea * sea * 0.045 * back * not(B.sea), now, 0.3);
    // ---- who else is about: real birds by morning and by day, the hum of a summer meadow, field crickets at night
    const warm0 = 1 - snow, dry0 = 1 - 0.92 * clamp01(rain * 1.6), calm = 1 - 0.5 * ramp(0.8, 1.3, env.wind), light = 1 - night, am = light * Math.exp(-(((h - 6.4) / 1.7) ** 2)), leafy = 0.35 + 0.65 * tree, inl = 1 - 0.7 * sea;
    const song = warm0 * dry0 * calm * inl * (0.5 + 0.5 * Math.min(1.6, ctx.birdBoost || 1));
    B.dawn.set(am * song * leafy * (env.springW + 0.75 * env.summerW + 0.3 * env.autumnW) * 0.34, slow, 0);
    B.day.set((light - am) * song * leafy * (1 - 0.8 * ramp(18, 20, h)) * (0.8 * env.springW + 0.5 * env.summerW + 0.5 * env.autumnW) * 0.22, slow, 0);
    B.meadow.set(light * song * (1 - 0.75 * tree) * (1 - alt) * ramp(8, 11, h) * (1 - ramp(17.5, 19.5, h)) * (env.summerW + 0.25 * env.springW) * 0.15, slow, 0);
    B.crickets.set(night * warm0 * dry0 * inl * (1 - alt) * (0.7 * env.summerW + env.autumnW + 0.12 * env.springW) * (1 - 0.45 * cedar) * 0.13, slow, 0);
    // the water round his legs, as fast as he goes
    B.wade.set(ctx.wade ? 0.5 * Math.min(1.2, ctx.wade / 1.6) : 0, 0.22, 0);
    for (const b of this.placed) b.mix(step, this); this.nightTrain(step, env, ctx);
    // the music box: small and near by the bed, dull through the wall, gone across the meadow (where the valley takes up its own music again)
    if (this.boxOn && ctx.box) { const [d, inn] = ctx.box, t = this.ctx.currentTime; this.boxG.gain.setTargetAtTime(0.75 / (1 + (d / (inn > 0.5 ? 3.2 : 1.6)) ** 2), t, 0.35); this.boxF.frequency.setTargetAtTime(inn > 0.5 ? 9000 : 1500, t, 0.3); if (d > 45) this.musicBox(false); }
    for (const k in B) B[k].tick(step); const heard = clamp01((B.dawn.on ? B.dawn.want : 0) * 6 + (B.day.on ? B.day.want : 0) * 8);
    // the bamboo spout by the great cedar
    const sp = ctx.spring; this.spring.set(sp ? (Math.max(0, 1 - sp.d / 26) ** 2.2) * 0.42 * (snow > 0.8 ? 0.5 : 1) : 0, q, sp ? sp.pan * Math.min(1, sp.d / 3) * 0.7 : 0); this.spring.tick(step);
    // gulls along the shore by day
    if (sea > 0.05 && night < 0.5 && Math.random() < step * 0.1 * sea) this.gull(0.05 + 0.12 * sea * Math.random(), (Math.random() - 0.5) * 1.6);

    // night insects & frogs: looping choruses that fade with time, season, rain and the lake
    if (!this.nightBeds && this.bank.loops.bells) {
      const mk = (buf, rate) => { const s = this.loopSrc(buf, rate); const g = this.ctx.createGain(); g.gain.value = 0; s.connect(g).connect(this.outBus); const r = this.ctx.createGain(); r.gain.value = 0.25; g.connect(r).connect(this.reverbIn); return g; };
      this.nightBeds = { frogs: mk(this.bank.loops.frogs, 1), crickets: mk(this.bank.loops.crickets, 1), bells: mk(this.bank.loops.bells, 1) };
    }
    if (this.nightBeds) {
      const warm = 1 - snow, dry = 1 - rain * 0.8;
      const frogs = night * warm * (env.springW + env.summerW) * Math.max(0.15, 1 - ctx.lakeDist / 90) * (1 - rain * 0.3);
      const crick = night * warm * dry * (0.35 + env.summerW * 0.65);
      const bells = night * dry * env.autumnW;
      this.nightBeds.frogs.gain.setTargetAtTime(frogs * 0.09, now, 1.5);
      this.nightBeds.crickets.gain.setTargetAtTime(crick * 0.05 * (B.crickets.on ? 0.25 : 1), now, 1.5);
      this.nightBeds.bells.gain.setTargetAtTime(bells * 0.06, now, 1.5);
    }

    // ---- birds: who sings depends on the hour, the season, the weather and where you stand
    const day = 1 - night, dawn = Math.max(0, 1 - Math.abs(h - 6.8) / 2.5), dusk = Math.max(0, 1 - Math.abs(h - 18) / 2);
    const quiet = (1 - rain * 0.85) * (snow > 0.5 ? 0.35 : 1) * (ctx.birdBoost || 1);
    const rate = (day * (0.3 + dawn * 1.2 + dusk * 0.4) + night * 0.12) * quiet;
    this.nextBird -= step * rate * (1 - 0.45 * heard);
    if (this.nextBird <= 0) {
      this.nextBird = 1.5 + Math.random() * 4.5;
      const w = {
        uguisu: day * (env.springW * 1.6 + env.summerW * 0.5) * (0.4 + ctx.treeNear),      // (when real birds are singing the made ones keep to what only Japan has)
        robin: day * (1 - snow) * 1.0 * (1 - heard),
        tit: day * 0.8 * (1 - heard),
        dove: day * (0.3 + dawn * 0.8) * (1 - snow * 0.5) * (1 - 0.7 * heard),
        cuckoo: day * env.summerW * (dawn + dusk + 0.2) * 0.9,
        kite: day * (1 - rain) * Math.max(0.1, 1 - ctx.lakeDist / 120) * 0.5,
        crow: day * (0.15 + dusk * 1.2) * 0.8,
        woodpecker: day * ctx.treeNear * 0.6 * (1 - snow * 0.5),
        owl: night * 1.4,
      };
      let sum = 0; for (const k in w) sum += w[k];
      if (sum > 0.01) {
        let r = Math.random() * sum, name = 'robin';
        for (const k in w) { r -= w[k]; if (r <= 0) { name = k; break; } }
        const far = name === 'cuckoo' || name === 'kite' || name === 'crow' || name === 'owl' || name === 'dove';
        const vol = (far ? 0.12 : 0.18) * (0.5 + Math.random() * 0.6) * (1 - 0.45 * heard) * 0.7;
        this.bird(name, vol, Math.random() * 1.6 - 0.8);
      }
    }
    // summer cicadas: minmin through the hot hours, higurashi at dusk
    const cicadaDay = env.summerW * day * (1 - rain) * Math.max(0, 1 - Math.abs(h - 13) / 4);
    const higurashi = env.summerW * (1 - rain) * Math.max(0, 1 - Math.abs(h - 18.3) / 1.2) + env.summerW * (1 - rain) * Math.max(0, 1 - Math.abs(h - 5.2) / 0.8);
    this.nextInsect -= step * (cicadaDay * 0.5 + higurashi * 0.6);
    if (this.nextInsect <= 0) {
      this.nextInsect = 4 + Math.random() * 7;
      if (higurashi > cicadaDay) this.bird('higurashi', 0.06 + Math.random() * 0.05, Math.random() * 1.6 - 0.8);
      else this.bird('minmin', 0.03 + Math.random() * 0.035, Math.random() * 1.6 - 0.8);
    }
    // drips under trees while it rains
    if (rain > 0.1 && ctx.treeNear > 0.3) {
      this.nextDrip -= step;
      if (this.nextDrip <= 0) { this.nextDrip = 0.15 + Math.random() * 0.5; this.fx('drip', { vol: 0.05 + Math.random() * 0.05, pan: Math.random() * 1.6 - 0.8, rate: 0.8 + Math.random() * 0.5 }); }
    }

    this.music.update(env, ctx);
  }
}
