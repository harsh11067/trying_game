// The valley's music: a small generative composer.
// It writes short pieces from the hour, season and weather, plays them with the sampled koto,
// bamboo flute, bell and pad from the sound bank, then leaves long silences between them so the
// birds and the wind get their turn. Notes are scheduled ahead on the audio clock, so a slow
// frame never makes the music stumble.

const SCALES = {
  yo: [0, 2, 5, 7, 9],      // bright folk pentatonic (mornings)
  ryo: [0, 2, 4, 7, 9],     // major pentatonic (summer days)
  in: [0, 1, 5, 7, 8],      // miyako-bushi: the sunset sound
  minyo: [0, 3, 5, 7, 10],  // minor pentatonic (rain, winter)
};
// chords as pitch classes above the key, bass first; four progressions per scale. No chord holds two notes a half-step apart: that is unrest
const CHORDS = {
  yo: { A: [0, 7, 9, 14], B: [5, 12, 9, 14], C: [2, 9, 5, 12], D: [7, 14, 9, 17], prog: ['ABAD', 'ACBD', 'BACD', 'ADCB'] },
  ryo: { A: [0, 7, 4, 9], B: [9, 16, 12, 19], C: [2, 9, 4, 7], D: [7, 14, 9, 16], prog: ['ADBC', 'ABCD', 'BCAD', 'ACDA'] },
  in: { A: [0, 7, 5, 12], B: [5, 12, 8, 17], C: [1, 8, 5, 13], D: [7, 12, 5, 19], prog: ['ABCD', 'ACAD', 'BCAD', 'ABAD'] },
  minyo: { A: [0, 7, 10, 15], B: [5, 12, 15, 10], C: [3, 10, 5, 7], D: [10, 17, 7, 15], prog: ['ABCD', 'ACBA', 'CDAB', 'ABAD'] },
};
const ARP = { 8: [0, 1, 2, 1, 3, 2, 1, 2], 6: [0, 1, 2, 3, 2, 1] };
const RHYTHMS = {
  8: [[2, 2, 4, 4, 4], [3, 1, 2, 2, 8], [2, 1, 1, 4, 6, 2], [4, 2, 2, 8], [1, 1, 2, 4, 8]],
  6: [[3, 3, 2, 1, 3], [1, 2, 3, 6], [2, 1, 3, 3, 3], [3, 2, 1, 6]],
};

const SOFT = { koto: 0.022, bell: 0.03, flute: 0.11, pad: 0.35 };      // seconds for a note to come in

const R = Math.random;
const pickOf = (a) => a[Math.floor(R() * a.length)];

export class Music {
  constructor(audio) {
    this.audio = audio;
    this.ctx = audio.ctx;
    this.tempo = 1;              // user setting, 0.5 – 2
    this.piece = null;
    this.nextTime = this.ctx.currentTime + 5;   // the first piece starts a few seconds in
    this.resting = false;
    // one bus per instrument (pan + level), all through one soft curtain into the music bus
    const veil = this.ctx.createBiquadFilter(); veil.type = 'lowpass'; veil.frequency.value = 3200; veil.Q.value = 0.3; veil.connect(audio.musicBus);
    this.inst = {};
    const mk = (name, pan, level, rev) => {
      const g = this.ctx.createGain(); g.gain.value = level;
      const p = this.ctx.createStereoPanner(); p.pan.value = pan;
      g.connect(p); p.connect(veil);
      const r = this.ctx.createGain(); r.gain.value = rev; p.connect(r); r.connect(audio.reverbIn);
      this.inst[name] = g;
    };
    mk('koto', -0.18, 0.42, 0.5);
    mk('flute', 0.22, 0.25, 0.7);
    mk('bell', 0.1, 0.15, 0.8);
    mk('pad', 0, 0.24, 0.5);
  }

  mood(env, ctx) {
    const h = env.hour, winter = env.snowCover > 0.5;
    let m;
    if (env.rain > 0.35) m = { name: 'rain', scale: 'minyo', key: 57, bpm: 56, meter: 8, arp: 'bell', mel: 'koto', pad: 0.9, arpD: 0.4, melD: 0.45, rest: [18, 40] };
    else if (h >= 5 && h < 10.5) m = { name: 'morning', scale: 'yo', key: 62, bpm: 74, meter: 6, arp: 'koto', mel: winter ? 'bell' : 'flute', pad: 0.45, arpD: 0.75, melD: 0.65, rest: [20, 45] };
    else if (h >= 10.5 && h < 16.5) m = { name: 'day', scale: env.summerW > 0.5 ? 'ryo' : 'yo', key: 65, bpm: 82, meter: 8, arp: 'koto', mel: env.summerW > 0.5 ? 'bell' : 'flute', pad: 0.35, arpD: 0.6, melD: 0.55, rest: [30, 70] };
    else if (h >= 16.5 && h < 20.2) m = { name: 'dusk', scale: 'in', key: 64, bpm: 60, meter: 8, arp: 'koto', mel: 'flute', pad: 1, arpD: 0.6, melD: 0.75, rest: [14, 30] };
    else m = { name: 'night', scale: 'in', key: 57, bpm: 50, meter: 6, arp: 'bell', mel: 'koto', pad: 0.75, arpD: 0.3, melD: 0.3, rest: [35, 80] };
    if (winter && m.name !== 'rain') { m.scale = m.name === 'dusk' || m.name === 'night' ? 'in' : 'minyo'; m.arp = 'bell'; m.arpD *= 0.8; }
    if (env.autumnW > 0.5 && m.name === 'day') m.scale = 'in';
    // at dusk and by night mostly the warm scales; the old sunset one, with its half-steps, now and then
    if (!winter && /^(dusk|night)$/.test(m.name) && R() < 0.75) m.scale = pickOf(['yo', 'ryo']);
    m.bpm *= 0.85; m.arpD *= 0.75;      // unhurried, and with air between the notes
    if (ctx.resting) { m.arpD = Math.min(1, m.arpD + 0.15); m.rest = [m.rest[0] * 0.6, m.rest[1] * 0.6]; }
    return m;
  }

  // a motif: a two-bar rhythm and a contour on the scale, reused with variations
  motif(meter) {
    const rhythm = pickOf(RHYTHMS[meter]);
    let deg = 5 + Math.floor(R() * 3);
    const notes = [];
    for (let i = 0; i < rhythm.length; i++) {
      deg = Math.max(2, Math.min(11, deg + pickOf([-2, -1, -1, 0, 1, 1, 2])));
      notes.push({ dur: rhythm[i], deg, rest: i > 0 && R() < 0.12 });
    }
    return notes;
  }

  startPiece(env, ctx) {
    const m = this.mood(env, ctx);
    const ch = CHORDS[m.scale];
    const prog = pickOf(ch.prog).split('').map((c) => ch[c]);
    const barsPerChord = m.bpm < 51 ? 1 : pickOf([1, 2]);
    const a = this.motif(m.meter), b = this.motif(m.meter);
    // form: A A' B A, sometimes with a silent phrase for the melody
    const form = [a, this.vary(a), b, a].map((p) => (R() < 0.15 ? null : p));
    this.piece = {
      m, prog, barsPerChord, form,
      bars: prog.length * barsPerChord * (m.bpm < 51 ? 3 : 4),
      bar: 0, step: 0, melIdx: 0, melStep: 0, phrase: 0, nextMel: 0,
    };
  }
  vary(p) {
    const q = p.map((n) => ({ ...n }));
    const last = q[q.length - 1]; last.deg = Math.max(2, last.deg + pickOf([-1, 1, -2]));
    if (R() < 0.5 && q.length > 2) q[1].deg += pickOf([-1, 1]);
    return q;
  }

  pitch(m, deg) {
    const sc = SCALES[m.scale];
    const oct = Math.floor(deg / 5), d = ((deg % 5) + 5) % 5;
    return m.key - 12 + sc[d] + 12 * oct;
  }

  play(inst, midi, t, vel, dur) {
    const notes = this.audio.bank.inst[inst];
    if (!notes || !notes.length) return;
    let s = notes[0];
    for (const n of notes) if (Math.abs(n.midi - midi) < Math.abs(s.midi - midi)) s = n;
    const ctx = this.ctx, src = ctx.createBufferSource();
    src.buffer = s.buf; src.playbackRate.value = Math.pow(2, (midi - s.midi) / 12);
    const g = ctx.createGain();
    const sustained = inst === 'flute' || inst === 'pad';
    const life = s.buf.duration / src.playbackRate.value;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + SOFT[inst]);      // stroked, not struck
    let end = t + life;
    if (sustained) {
      const rel = inst === 'pad' ? 1.4 : 0.35;
      const hold = Math.max(SOFT[inst] + 0.01, Math.min(dur, life - rel));
      g.gain.setValueAtTime(vel, t + hold);
      g.gain.setTargetAtTime(0, t + hold, rel / 3);
      end = Math.min(end, t + hold + rel * 1.5);
    }
    src.connect(g); g.connect(this.inst[inst]);
    src.start(t); src.stop(end);
  }

  // called ~12×/s
  update(env, ctx) {
    const now = this.ctx.currentTime;
    if (this.hold || !this.audio.bank.inst.pad) return;       // the film is playing its own score, or the instruments are still rendering
    if (this.nextTime < now - 0.25) this.nextTime = now + 0.1; // tab was asleep: don't rush to catch up
    while (this.nextTime < now + 0.6) {
      if (!this.piece) this.startPiece(env, ctx);
      this.tick(this.nextTime);
      const p = this.piece;
      const stepDur = 60 / (p.m.bpm * this.tempo) / 2;
      if (++p.step >= p.m.meter) {
        p.step = 0;
        if (++p.bar >= p.bars) {
          // a held final chord, then silence until the next piece
          const [lo, hi] = p.m.rest;
          this.nextTime += stepDur * p.m.meter + (lo + R() * (hi - lo)) / Math.max(0.5, this.tempo);
          this.piece = null;
          continue;
        }
      }
      this.nextTime += stepDur;
    }
  }

  tick(t) {
    const p = this.piece, m = p.m;
    const stepDur = 60 / (m.bpm * this.tempo) / 2;
    const chordIdx = Math.floor(p.bar / p.barsPerChord) % p.prog.length;
    const chord = p.prog[chordIdx];
    const chordStart = p.bar % p.barsPerChord === 0 && p.step === 0;
    const last = p.bar === p.bars - 1;
    const hum = () => (R() - 0.5) * 0.016;
    const fadeIn = Math.min(1, (p.bar + 1) / 2), fadeOut = p.bars - p.bar <= 2 ? 0.7 : 1;
    const dyn = fadeIn * fadeOut;

    // pad + bass at each chord change
    if (chordStart) {
      const len = stepDur * m.meter * p.barsPerChord * (last ? 2 : 1) + 0.2;
      const base = m.key - 24;
      this.play('pad', base + chord[0], t, 0.55 * m.pad * dyn, len);
      this.play('pad', base + 12 + chord[1] % 12, t + 0.04, 0.4 * m.pad * dyn, len);
      this.play('pad', base + 12 + chord[2], t + 0.08, 0.35 * m.pad * dyn, len);
      this.play('koto', m.key - 24 + chord[0], t + hum(), 0.55 * dyn, 3);
    }
    // arpeggio (the last bar thins out)
    if (!last || p.step < 2) {
      const ai = ARP[m.meter][p.step];
      const tone = chord[ai % chord.length] + (ai >= chord.length ? 12 : 0);
      const accent = p.step === 0 ? 1 : p.step % (m.meter / 2) === 0 ? 0.8 : 0.6;
      if (p.step === 0 || R() < m.arpD) {
        const inst = m.arp === 'bell' ? 'bell' : 'koto';
        this.play(inst, m.key - 12 + tone + (inst === 'bell' ? 12 : 0), t + hum(), (0.35 + 0.25 * R()) * accent * dyn, stepDur * 2);
      }
      if (m.name === 'day' && p.step === m.meter - 1 && R() < 0.2) this.play('bell', m.key + 12 + chord[1] % 12, t + hum(), 0.25 * dyn, 1);
    }
    // melody: phrases of two bars following the form, after the first two bars
    if (p.bar >= 2 && !last) {
      const stepInPhrase = ((p.bar - 2) % 2) * m.meter + p.step;
      if (stepInPhrase === 0) { p.phrase = Math.floor((p.bar - 2) / 2) % p.form.length; p.melIdx = 0; p.nextMel = 0; }
      const phrase = p.form[p.phrase];
      if (phrase && R() < 0.98 && stepInPhrase === p.nextMel && p.melIdx < phrase.length && R() < m.melD + 0.35) {
        const n = phrase[p.melIdx];
        if (!n.rest) {
          let midi = this.pitch(m, n.deg) + (m.mel === 'bell' ? 12 : 0);
          if (m.mel === 'flute' && midi < 62) midi += 12;
          // phrase endings settle on a chord tone
          if (p.melIdx === phrase.length - 1) {
            let best = midi, bd = 99;
            for (const c of chord) for (const o of [0, 12, 24]) { const cand = m.key - 12 + c + o; if (Math.abs(cand - midi) < bd) { bd = Math.abs(cand - midi); best = cand; } }
            midi = best;
            if (m.mel === 'flute' && midi < 62) midi += 12;
          }
          const dur = n.dur * stepDur * (m.mel === 'flute' ? 1.05 : 1);
          this.play(m.mel, midi, t + hum(), (m.mel === 'flute' ? 0.6 : 0.5) * dyn, dur);
        }
        p.nextMel = stepInPhrase + n.dur;
        p.melIdx++;
      } else if (stepInPhrase === p.nextMel && phrase && p.melIdx < phrase.length) {
        p.nextMel = stepInPhrase + phrase[p.melIdx].dur; p.melIdx++;
      }
    }
  }

  // a short three-note flourish (caught a fish, new day)
  chime() {
    const t = this.ctx.currentTime + 0.02;
    [0, 4, 7, 12].forEach((s, i) => this.play('bell', 76 + s, t + i * 0.13, 0.4, 1));
  }
}
