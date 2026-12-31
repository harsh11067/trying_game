// Everything you hear is synthesised in code (see soundbank.js): wind, rain, lapping water,
// birdsong of a dozen kinds, cicadas, frogs and crickets, footsteps, splashes, cows, and the
// generative music in music.js. Sounds are pre-rendered samples, so playing one costs a single
// buffer source; the mixer is updated ~12 times a second rather than every frame, and the
// context asks the system for a comfortable "playback" buffer so busy frames never cause dropouts.
import { Music } from './music.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const clamp01 = (v) => Math.max(0, Math.min(1, v));

export class Audio {
  constructor(bank) {
    this.bank = bank;
    this.ctx = null; this.muted = false; this.started = false;
    this.settings = { master: 1, music: 0.7, ambience: 1, tempo: 1 };
    this.ducked = false;     // an external player (Spotify / YouTube) is playing
    this.acc = 0;
    this.env = { snow: 0 };
  }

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
    this.master.connect(comp).connect(makeup).connect(ctx.destination);
    // buses
    this.ambBus = ctx.createGain(); this.ambBus.connect(this.master);
    this.sfxBus = ctx.createGain(); this.sfxBus.connect(this.master);
    this.musicBus = ctx.createGain(); this.musicBus.gain.value = 0; this.musicBus.connect(this.master);
    // one shared room: a short (2.2 s) impulse is far lighter than the old 3.2 s one
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.impulse(2.2, 2.6);
    this.reverbIn = ctx.createGain(); this.reverbIn.gain.value = 0.45;
    this.reverbIn.connect(this.reverb).connect(this.master);

    // ---- continuous beds: noise loops through gentle filters
    this.noiseBuf = this.makeNoise(4, false);
    this.brownBuf = this.makeNoise(6, true);
    const bed = (buf, rate, type, freq, q) => {
      const s = this.loopSrc(buf, rate);
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0;
      s.connect(f).connect(g).connect(this.ambBus);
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
    this.musicBus.gain.setTargetAtTime(this.ducked ? 0 : s.music * 0.9, t, 0.6);
    if (this.music) this.music.tempo = s.tempo;
  }
  set(key, v) { this.settings[key] = v; this.applyLevels(); }
  duck(on) { this.ducked = on; this.applyLevels(); }
  filmDuck(on) { this.filming = on; this.applyLevels(); }       // under a film the birds and the wind stand back a little
  toggleMute() { if (!this.ctx) return; this.muted = !this.muted; this.applyLevels(); }

  // ---------------------------------------------------------------- one-shots
  play(buf, { vol = 1, rate = 1, pan = 0, rev = 0, bus = this.sfxBus, when = 0 } = {}) {
    if (!buf || !this.ctx) return null;
    const ctx = this.ctx, s = ctx.createBufferSource();
    s.buffer = buf; s.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = vol;
    s.connect(g);
    let out = g;
    if (pan) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); out = p; }
    out.connect(bus);
    if (rev) { const r = ctx.createGain(); r.gain.value = rev; out.connect(r); r.connect(this.reverbIn); }
    s.start(when || ctx.currentTime);
    return s;
  }
  fx(name, opts) { const l = this.bank.foley[name]; return l ? this.play(pick(l), opts) : null; }

  step(kind, speed) {
    if (!this.ctx || this.muted) return;
    const v = 0.22 + Math.min(1, speed / 5) * 0.25;
    if (this.env.snow > 0.5 && !/^(wood|water|iron|stone|wool)$/.test(kind)) kind = 'snow';
    const name = kind === 'iron' || kind === 'stone' || kind === 'wool' ? kind : kind === 'wood' ? 'wood' : kind === 'water' ? 'water' : kind === 'dirt' ? 'dirt' : kind === 'snow' ? 'snow' : 'grass';
    this.fx(name, { vol: v * (name === 'grass' ? 0.8 : name === 'iron' ? 0.62 : name === 'wool' ? 0.7 : 1), rate: 0.9 + Math.random() * 0.2, rev: this.roomRev || 0 });
    if (Math.random() < 0.55) this.fx('swish', { vol: 0.022 + Math.min(1, speed / 5) * 0.03, rate: 0.85 + Math.random() * 0.3 });      // his coat
  }
  splash(big = 1) { this.fx('splash', { vol: 0.5 * big, rate: 1.1 - big * 0.2, rev: 0.2 }); }
  plop() { this.fx('plop', { vol: 0.35, rate: 0.9 + Math.random() * 0.3 }); }
  thud() { this.fx('thud', { vol: 0.5, rate: 0.9 + Math.random() * 0.2 }); }
  flap() { this.fx('flap', { vol: 0.3, rate: 0.9 + Math.random() * 0.25 }); }
  whoosh() { this.fx('whoosh', { vol: 0.35 }); }
  rustle(v = 1) { this.fx('rustle', { vol: 0.45 * v, rate: 0.9 + Math.random() * 0.2 }); }
  door() { this.fx('door', { vol: 0.35, rev: 0.15 }); }
  chime() { this.music?.chime(); }
  moo(pan = 0, vol = 0.05) { if (!this.muted) this.fx('moo', { vol: Math.min(0.8, vol * 6), pan, rev: 0.35, rate: 0.92 + Math.random() * 0.16 }); }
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
    out.connect(p).connect(this.ambBus);
    const r = ctx.createGain(); r.gain.value = 0.45; p.connect(r).connect(this.reverbIn);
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
    const l = this.bank.birds[name];
    if (l) this.play(pick(l), { vol, pan, rate: rate * (0.96 + Math.random() * 0.08), rev: 0.35, bus: this.ambBus });
  }

  // ---------------------------------------------------------------- mixer update (throttled)
  update(dt, env, ctx) {
    if (!this.ctx || (this.ctx.state !== 'running' && !this.offline)) return;
    this.acc += dt;
    if (this.acc < 0.08) return;
    const step = this.acc; this.acc = 0;
    this.t += step;
    const now = this.ctx.currentTime;
    const night = env.nightFactor, rain = env.rain, snow = env.snowCover, h = env.hour;
    this.env.snow = snow;

    // ---- beds
    const gust = 0.5 + 0.5 * Math.sin(this.t * 0.23) * Math.sin(this.t * 0.11 + 1);
    const windV = (0.05 + env.wind * 0.12 + gust * 0.06) * (1 - ctx.indoor * 0.6) * (1 + ctx.height * 0.04);
    this.wind.g.gain.setTargetAtTime(windV, now, 0.5);
    this.wind.f.frequency.setTargetAtTime((260 + gust * 420 + env.wind * 200) * (1 - 0.45 * (ctx.cedar || 0)), now, 0.6);
    this.leaves.g.gain.setTargetAtTime((0.004 + gust * 0.014 * (1 - snow)) * ctx.treeNear, now, 0.4);
    this.rain.g.gain.setTargetAtTime(rain * 0.11 * (snow > 0.5 ? 0.15 : 1), now, 0.8);
    this.rainLow.g.gain.setTargetAtTime(rain * 0.08 * (snow > 0.5 ? 0.2 : 1), now, 0.8);
    const lap = Math.max(0, 1 - ctx.lakeDist / 40) * (snow > 0.7 ? 0.1 : 1);
    this.water.g.gain.setTargetAtTime(lap * (0.05 + 0.04 * Math.sin(this.t * 0.7) ** 2), now, 0.4);
    this.water.f.frequency.setTargetAtTime(300 + 260 * Math.sin(this.t * 0.9) ** 2, now, 0.3);
    // surf: louder near the waterline, rolling in on the swell's period (water.js SWELL w1), muffled indoors
    const sea = Math.max(0, 1 - (ctx.seaDist ?? 999) / 110) ** 1.5 * (snow > 0.7 ? 0.6 : 1) * (1 - 0.55 * (ctx.indoor || 0));
    const wave = Math.pow(0.5 + 0.5 * Math.sin(this.t * 0.86), 3), back = Math.pow(0.5 + 0.5 * Math.sin(this.t * 0.86 - 1.3), 4);
    this.surf.g.gain.setTargetAtTime(sea * (0.04 + 0.13 * wave) * (1 + env.wind * 0.4), now, 0.35);
    this.surf.f.frequency.setTargetAtTime(220 + 520 * wave, now, 0.4);
    this.wash.g.gain.setTargetAtTime(sea * sea * 0.045 * back, now, 0.3);
    // gulls along the shore by day
    if (sea > 0.05 && night < 0.5 && Math.random() < step * 0.1 * sea) this.gull(0.05 + 0.12 * sea * Math.random(), (Math.random() - 0.5) * 1.6);

    // night insects & frogs: looping choruses that fade with time, season, rain and the lake
    if (!this.nightBeds && this.bank.loops.bells) {
      const mk = (buf, rate) => { const s = this.loopSrc(buf, rate); const g = this.ctx.createGain(); g.gain.value = 0; s.connect(g).connect(this.ambBus); const r = this.ctx.createGain(); r.gain.value = 0.25; g.connect(r).connect(this.reverbIn); return g; };
      this.nightBeds = { frogs: mk(this.bank.loops.frogs, 1), crickets: mk(this.bank.loops.crickets, 1), bells: mk(this.bank.loops.bells, 1) };
    }
    if (this.nightBeds) {
      const warm = 1 - snow, dry = 1 - rain * 0.8;
      const frogs = night * warm * (env.springW + env.summerW) * Math.max(0.15, 1 - ctx.lakeDist / 90) * (1 - rain * 0.3);
      const crick = night * warm * dry * (0.35 + env.summerW * 0.65);
      const bells = night * dry * env.autumnW;
      this.nightBeds.frogs.gain.setTargetAtTime(frogs * 0.09, now, 1.5);
      this.nightBeds.crickets.gain.setTargetAtTime(crick * 0.05, now, 1.5);
      this.nightBeds.bells.gain.setTargetAtTime(bells * 0.06, now, 1.5);
    }

    // ---- birds: who sings depends on the hour, the season, the weather and where you stand
    const day = 1 - night, dawn = Math.max(0, 1 - Math.abs(h - 6.8) / 2.5), dusk = Math.max(0, 1 - Math.abs(h - 18) / 2);
    const quiet = (1 - rain * 0.85) * (snow > 0.5 ? 0.35 : 1) * (ctx.birdBoost || 1);
    const rate = (day * (0.3 + dawn * 1.2 + dusk * 0.4) + night * 0.12) * quiet;
    this.nextBird -= step * rate;
    if (this.nextBird <= 0) {
      this.nextBird = 1.5 + Math.random() * 4.5;
      const w = {
        uguisu: day * (env.springW * 1.6 + env.summerW * 0.5) * (0.4 + ctx.treeNear),
        robin: day * (1 - snow) * 1.0,
        tit: day * 0.8,
        dove: day * (0.3 + dawn * 0.8) * (1 - snow * 0.5),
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
        const vol = (far ? 0.12 : 0.18) * (0.5 + Math.random() * 0.6);
        this.bird(name, vol, Math.random() * 1.6 - 0.8);
      }
    }
    // summer cicadas: minmin through the hot hours, higurashi at dusk
    const cicadaDay = env.summerW * day * (1 - rain) * Math.max(0, 1 - Math.abs(h - 13) / 4);
    const higurashi = env.summerW * (1 - rain) * Math.max(0, 1 - Math.abs(h - 18.3) / 1.2) + env.summerW * (1 - rain) * Math.max(0, 1 - Math.abs(h - 5.2) / 0.8);
    this.nextInsect -= step * (cicadaDay * 0.5 + higurashi * 0.6);
    if (this.nextInsect <= 0) {
      this.nextInsect = 4 + Math.random() * 7;
      if (higurashi > cicadaDay) this.bird('higurashi', 0.1 + Math.random() * 0.06, Math.random() * 1.6 - 0.8);
      else this.bird('minmin', 0.06 + Math.random() * 0.05, Math.random() * 1.6 - 0.8);
    }
    // drips under trees while it rains
    if (rain > 0.1 && ctx.treeNear > 0.3) {
      this.nextDrip -= step;
      if (this.nextDrip <= 0) { this.nextDrip = 0.15 + Math.random() * 0.5; this.fx('drip', { vol: 0.05 + Math.random() * 0.05, pan: Math.random() * 1.6 - 0.8, rate: 0.8 + Math.random() * 0.5 }); }
    }

    this.music.update(env, ctx);
  }
}
