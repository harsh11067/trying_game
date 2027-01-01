// The sound bank: every sound in the valley is synthesised once, in small chunks, at start-up,
// into plain AudioBuffers. At run time a sound is then just one buffer source and a gain:
// no feedback loops, no oscillator swarms, nothing that can make the audio thread stutter.
import { mulberry32 } from '../core/noise.js';

const TAU = Math.PI * 2;
const SR = 32000;          // bank rate: plenty for birds and instruments (Nyquist 16 kHz)
const SR_LOW = 22050;      // pads and low beds

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// ---------------------------------------------------------------- small DSP kit
class Biquad {
  constructor(type, f, q, sr) { this.sr = sr; this.x1 = this.x2 = this.y1 = this.y2 = 0; this.set(type, f, q); }
  set(type, f, q) {
    const w = TAU * Math.min(f, this.sr * 0.45) / this.sr, cs = Math.cos(w), a = Math.sin(w) / (2 * q);
    let b0, b1, b2;
    if (type === 'lp') { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; }
    else if (type === 'hp') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; }
    else { b0 = a; b1 = 0; b2 = -a; }
    const a0 = 1 + a;
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = (-2 * cs) / a0; this.a2 = (1 - a) / a0;
  }
  p(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

function normalize(d, peak = 0.9) {
  let m = 0;
  for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i]));
  if (m > 0) { const k = peak / m; for (let i = 0; i < d.length; i++) d[i] *= k; }
  // 4 ms fades so no sample ever starts or stops with a click
  const f = Math.min(d.length >> 2, 128);
  for (let i = 0; i < f; i++) { d[i] *= i / f; d[d.length - 1 - i] *= i / f; }
  return d;
}

// a pure whistle: frequency glides f0→f1 (shape u→u'), smooth envelope, optional vibrato/AM/harmonics
function whistle(out, sr, t0, dur, f0, f1, amp, o = {}) {
  const n0 = Math.floor(t0 * sr), n = Math.floor(dur * sr);
  const att = o.att ?? 0.12, rel = o.rel ?? 0.3;
  let ph = o.phase ?? 0;
  for (let i = 0; i < n; i++) {
    const k = n0 + i; if (k >= out.length) break;
    const u = i / n, cu = o.curve ? o.curve(u) : u;
    let f = f0 * Math.pow(f1 / f0, cu);
    if (o.vib) f *= 1 + o.vib[1] * Math.sin(TAU * o.vib[0] * i / sr);
    ph += TAU * f / sr;
    let e = Math.min(1, u / att) * Math.min(1, (1 - u) / rel); e *= e;
    let s = Math.sin(ph) + (o.h2 || 0) * Math.sin(2 * ph) + (o.h3 || 0) * Math.sin(3 * ph);
    if (o.am) s *= 1 - o.am[1] * (0.5 + 0.5 * Math.sin(TAU * o.am[0] * i / sr));
    out[k] += s * e * amp;
  }
}

// filtered noise grain
function grain(out, sr, t0, dur, type, f, q, amp, rnd, o = {}) {
  const n0 = Math.floor(t0 * sr), n = Math.floor(dur * sr);
  const bq = new Biquad(type, f, q, sr);
  const att = o.att ?? 0.05;
  for (let i = 0; i < n; i++) {
    const k = n0 + i; if (k >= out.length) break;
    const u = i / n;
    if (o.sweep && (i & 31) === 0) bq.set(type, f * Math.pow(o.sweep, u), q);
    const e = Math.min(1, u / att) * Math.pow(1 - u, o.decay ?? 2);
    out[k] += bq.p(rnd() * 2 - 1) * e * amp;
  }
}

// ---------------------------------------------------------------- birds & insects
// Each returns a Float32Array; several variants are rendered per species.
const BIRDS = {
  // Japanese bush warbler: a long rising "hoooo" then a quick "ho-ke-kyo"
  uguisu(rnd) {
    const d = new Float32Array(SR * 2.6), p = 0.92 + rnd() * 0.16;
    whistle(d, SR, 0.02, 1.15, 820 * p, 1180 * p, 0.7, { att: 0.35, rel: 0.15, vib: [5.5, 0.004], h2: 0.12 });
    whistle(d, SR, 1.32, 0.11, 1900 * p, 1750 * p, 0.6, { att: 0.2, rel: 0.4, h2: 0.08 });
    whistle(d, SR, 1.48, 0.1, 2700 * p, 2250 * p, 0.6, { att: 0.15, rel: 0.4 });
    whistle(d, SR, 1.63, 0.42, 1650 * p, 2900 * p, 0.75, { att: 0.12, rel: 0.5, curve: (u) => Math.sin(u * Math.PI * 0.5), vib: [24, 0.02] });
    return d;
  },
  // European-robin-like warble: tumbling clear notes and a trill
  robin(rnd) {
    const d = new Float32Array(SR * 2.2);
    let t = 0.02;
    const n = 6 + Math.floor(rnd() * 6);
    for (let i = 0; i < n && t < 1.9; i++) {
      const f = 2400 + rnd() * 2800, dur = 0.05 + rnd() * 0.1;
      if (rnd() < 0.2) { for (let j = 0; j < 5; j++) whistle(d, SR, t + j * 0.035, 0.03, f, f * 0.92, 0.45, { att: 0.2, rel: 0.5 }); t += 0.2; }
      else whistle(d, SR, t, dur, f, f * (0.75 + rnd() * 0.6), 0.55, { att: 0.15, rel: 0.4, h2: 0.05 });
      t += dur + 0.03 + rnd() * 0.08;
    }
    return d;
  },
  // cuckoo: "kak-koo", soft, two falling notes
  cuckoo(rnd) {
    const d = new Float32Array(SR * 2.4), p = 0.95 + rnd() * 0.1;
    for (let r = 0; r < 2; r++) {
      const t = 0.05 + r * 1.1;
      whistle(d, SR, t, 0.22, 700 * p, 660 * p, 0.7, { att: 0.25, rel: 0.4, h2: 0.18, h3: 0.05 });
      whistle(d, SR, t + 0.34, 0.38, 580 * p, 540 * p, 0.6, { att: 0.2, rel: 0.6, h2: 0.15, h3: 0.04 });
    }
    return d;
  },
  // turtle dove: "de-de-po-po", low hoots
  dove(rnd) {
    const d = new Float32Array(SR * 2.4), p = 0.95 + rnd() * 0.1;
    const pat = [[0.0, 0.32], [0.45, 0.16], [0.68, 0.16], [0.95, 0.42]];
    for (const [t, dur] of pat) whistle(d, SR, 0.05 + t, dur, 520 * p, 470 * p, 0.6, { att: 0.3, rel: 0.5, h2: 0.25, am: [32, 0.25] });
    return d;
  },
  // great tit: bright "tsu-pii, tsu-pii"
  tit(rnd) {
    const d = new Float32Array(SR * 1.6), p = 0.94 + rnd() * 0.12;
    for (let r = 0; r < 3; r++) {
      const t = 0.03 + r * 0.42;
      whistle(d, SR, t, 0.09, 6200 * p, 6000 * p, 0.5, { att: 0.15, rel: 0.4 });
      whistle(d, SR, t + 0.13, 0.15, 4700 * p, 4500 * p, 0.55, { att: 0.15, rel: 0.4 });
    }
    return d;
  },
  // black kite circling over the water: "piiii-hyororo"
  kite(rnd) {
    const d = new Float32Array(SR * 2.4), p = 0.95 + rnd() * 0.1;
    whistle(d, SR, 0.03, 0.75, 2300 * p, 2550 * p, 0.6, { att: 0.25, rel: 0.25, h2: 0.06 });
    whistle(d, SR, 0.82, 1.3, 2500 * p, 1500 * p, 0.55, { att: 0.08, rel: 0.4, vib: [9, 0.07] });
    return d;
  },
  // jungle crow: two or three hoarse "kaa"
  crow(rnd) {
    const d = new Float32Array(SR * 2.0), n = 2 + Math.floor(rnd() * 2), p = 0.9 + rnd() * 0.2;
    for (let c = 0; c < n; c++) {
      const t0 = 0.03 + c * 0.55, len = 0.32 + rnd() * 0.1, f0 = 520 * p;
      const bp1 = new Biquad('bp', 1250, 3, SR), bp2 = new Biquad('bp', 2600, 4, SR);
      const n0 = Math.floor(t0 * SR), N = Math.floor(len * SR);
      let ph = 0;
      for (let i = 0; i < N; i++) {
        const u = i / N, f = f0 * (1 + 0.1 * Math.sin(u * Math.PI) - 0.12 * u);
        ph += f / SR; const saw = 2 * (ph % 1) - 1;
        const src = saw * 0.8 + (rnd() * 2 - 1) * 0.5;
        const e = Math.min(1, u / 0.08) * Math.pow(1 - u, 0.8);
        d[n0 + i] += (bp1.p(src) * 1.2 + bp2.p(src) * 0.6) * e;
      }
    }
    return d;
  },
  // woodpecker drumming on a dead spruce
  woodpecker(rnd) {
    const d = new Float32Array(SR * 1.3), n = 14 + Math.floor(rnd() * 8), tone = 700 + rnd() * 500;
    for (let i = 0; i < n; i++) {
      const t = 0.02 + i * (0.052 + i * 0.0009);
      grain(d, SR, t, 0.025, 'bp', tone, 5, 0.8 * (1 - i / n * 0.5), rnd, { att: 0.02, decay: 4 });
    }
    return d;
  },
  // ural owl at night: "hoo... ho-hoo"
  owl(rnd) {
    const d = new Float32Array(SR * 2.4), p = 0.93 + rnd() * 0.14;
    const pat = [[0.0, 0.5], [0.95, 0.22], [1.25, 0.5]];
    for (const [t, dur] of pat) {
      whistle(d, SR, 0.05 + t, dur, 400 * p, 370 * p, 0.6, { att: 0.35, rel: 0.5, h2: 0.08 });
      grain(d, SR, 0.05 + t, dur, 'bp', 420 * p, 2, 0.05, rnd, { att: 0.3, decay: 1 });
    }
    return d;
  },
  // evening cicada (higurashi): the falling "kana-kana-kana" of summer dusk
  higurashi(rnd) {
    const d = new Float32Array(SR * 3.6), n = 11 + Math.floor(rnd() * 5), p = 0.96 + rnd() * 0.08;
    for (let i = 0; i < n; i++) {
      const t = 0.03 + i * 0.27, a = 0.7 * Math.pow(1 - i / n, 0.7);
      whistle(d, SR, t, 0.2, 4400 * p * (1 - i * 0.004), 4150 * p, a, { att: 0.1, rel: 0.6, am: [55, 0.9], h2: 0.12 });
    }
    return d;
  },
  // big summer cicada (minmin-zemi): "miiin-min-min-min-miii"
  minmin(rnd) {
    const d = new Float32Array(SR * 3.4);
    whistle(d, SR, 0.02, 0.9, 3300, 3700, 0.55, { att: 0.3, rel: 0.2, am: [120, 0.7], h2: 0.3, h3: 0.12 });
    for (let i = 0; i < 5; i++) whistle(d, SR, 1.0 + i * 0.32, 0.26, 3700, 3400, 0.5, { att: 0.2, rel: 0.5, am: [120, 0.7], h2: 0.3 });
    return d;
  },
};

// longer loops for night beds (each variant ~8 s, loopable because sound decays to silence at the ends)
function frogChorus(rnd) {
  const d = new Float32Array(SR * 8);
  for (let k = 0; k < 26; k++) {
    const t = rnd() * 7.4, f = 420 + rnd() * 380, pulses = 2 + Math.floor(rnd() * 3), a = 0.25 + rnd() * 0.5;
    for (let j = 0; j < pulses; j++) whistle(d, SR, t + j * 0.11, 0.07, f, f * 0.94, a, { att: 0.2, rel: 0.5, am: [70, 0.95], h2: 0.5, h3: 0.25 });
  }
  return d;
}
function crickets(rnd) {
  const d = new Float32Array(SR * 8);
  for (let k = 0; k < 40; k++) {
    const t = rnd() * 7.6, f = 4300 + rnd() * 700, n = 3 + Math.floor(rnd() * 3), a = 0.15 + rnd() * 0.3;
    for (let j = 0; j < n; j++) whistle(d, SR, t + j * 0.075, 0.045, f, f, a, { att: 0.2, rel: 0.4, h2: 0.1 });
  }
  return d;
}
// autumn bell cricket (suzumushi): long silvery "riiiin"
function bellCrickets(rnd) {
  const d = new Float32Array(SR * 8);
  for (let k = 0; k < 9; k++) {
    const t = rnd() * 6.8, f = 4500 + rnd() * 300, a = 0.3 + rnd() * 0.3;
    whistle(d, SR, t, 0.7 + rnd() * 0.5, f, f * 1.01, a, { att: 0.08, rel: 0.3, am: [34, 0.8] });
  }
  return d;
}

// ---------------------------------------------------------------- foley
const FOLEY = {
  grass(rnd) { const d = new Float32Array(SR * 0.22); grain(d, SR, 0, 0.16, 'hp', 2600, 0.7, 0.6, rnd, { att: 0.12, decay: 2.5 }); grain(d, SR, 0.05, 0.12, 'bp', 5200, 1.2, 0.3, rnd, { decay: 3 }); for (let i = 0; i < 6; i++) grain(d, SR, rnd() * 0.12, 0.008, 'hp', 3500, 1, 0.6, rnd, { decay: 4 }); return d; },
  dirt(rnd) { const d = new Float32Array(SR * 0.18); grain(d, SR, 0, 0.1, 'lp', 900, 0.8, 0.9, rnd, { att: 0.05, decay: 3 }); whistle(d, SR, 0, 0.05, 95, 70, 0.4, { att: 0.05, rel: 0.8 }); for (let i = 0; i < 8; i++) grain(d, SR, 0.01 + rnd() * 0.09, 0.006, 'bp', 2200, 1, 0.5, rnd, { decay: 4 }); return d; },
  wood(rnd) { const d = new Float32Array(SR * 0.25); whistle(d, SR, 0, 0.12, 130, 85, 0.8, { att: 0.03, rel: 0.85 }); grain(d, SR, 0, 0.05, 'bp', 650 + rnd() * 200, 4, 0.9, rnd, { att: 0.03, decay: 3 }); grain(d, SR, 0.005, 0.15, 'bp', 240, 8, 0.4, rnd, { att: 0.05, decay: 2 }); return d; },
  water(rnd) { const d = new Float32Array(SR * 0.4); grain(d, SR, 0, 0.3, 'lp', 1300, 0.7, 0.8, rnd, { att: 0.15, decay: 2 }); for (let i = 0; i < 3; i++) { const t = 0.03 + rnd() * 0.2, f = 500 + rnd() * 600; whistle(d, SR, t, 0.04, f, f * 2.2, 0.25, { att: 0.1, rel: 0.6 }); } return d; },
  snow(rnd) { const d = new Float32Array(SR * 0.26); for (let i = 0; i < 45; i++) grain(d, SR, rnd() * 0.2, 0.01, 'hp', 2500 + rnd() * 2000, 0.8, 0.5, rnd, { decay: 3 }); grain(d, SR, 0, 0.2, 'lp', 700, 0.7, 0.4, rnd, { att: 0.3, decay: 2 }); return d; },
  rustle(rnd) { const d = new Float32Array(SR * 1.3); for (let i = 0; i < 70; i++) { const t = Math.pow(rnd(), 1.4) * 1.1; grain(d, SR, t, 0.05 + rnd() * 0.08, 'bp', 2500 + rnd() * 4000, 0.7, 0.4 * (1 - t / 1.3), rnd, { decay: 2 }); } return d; },
  splash(rnd) { const d = new Float32Array(SR * 0.9); grain(d, SR, 0, 0.6, 'lp', 3200, 0.6, 1, rnd, { att: 0.02, decay: 2.5, sweep: 0.2 }); for (let i = 0; i < 6; i++) { const t = 0.05 + rnd() * 0.5, f = 400 + rnd() * 700; whistle(d, SR, t, 0.05, f, f * 2.4, 0.2, { att: 0.1, rel: 0.6 }); } return d; },
  plop(rnd) { const d = new Float32Array(SR * 0.25); whistle(d, SR, 0, 0.07, 320, 1100, 0.8, { att: 0.05, rel: 0.7 }); grain(d, SR, 0, 0.08, 'bp', 1400, 2, 0.2, rnd, { decay: 3 }); return d; },
  thud(rnd) { const d = new Float32Array(SR * 0.3); whistle(d, SR, 0, 0.16, 120, 55, 1, { att: 0.03, rel: 0.8 }); grain(d, SR, 0, 0.07, 'lp', 700, 1, 0.5, rnd, { decay: 3 }); return d; },
  flap(rnd) { const d = new Float32Array(SR * 0.5); for (let i = 0; i < 5; i++) grain(d, SR, i * 0.075, 0.05, 'bp', 900 + rnd() * 300, 1.4, 0.8 * (1 - i * 0.12), rnd, { att: 0.3, decay: 2 }); return d; },
  // the steam engine's exhaust beat (src/world/factory.js) and a campfire's pops and hiss (src/world/trail.js)
  chug(rnd) { const d = new Float32Array(SR * 0.4); grain(d, SR, 0, 0.26, 'bp', 480 + rnd() * 80, 0.9, 0.9, rnd, { att: 0.04, decay: 2.4 }); whistle(d, SR, 0, 0.1, 85, 55, 0.55, { att: 0.03, rel: 0.8 }); grain(d, SR, 0.02, 0.2, 'hp', 2400, 0.7, 0.15, rnd, { att: 0.1, decay: 2 }); return d; },
  // a timber stamp dropping on wet bark in its mortar (src/world/millworks.js)
  stamp(rnd) { const d = new Float32Array(SR * 0.45); whistle(d, SR, 0, 0.2, 98 + rnd() * 10, 46, 1, { att: 0.02, rel: 0.85 }); grain(d, SR, 0, 0.09, 'lp', 620, 1, 0.6, rnd, { decay: 3 }); grain(d, SR, 0.02, 0.16, 'bp', 1500, 1.2, 0.12, rnd, { att: 0.1, decay: 3 }); return d; },
  // the rooms (src/systems/places.js): an eight-day clock's two beats, a kettle on the simmer, a boot on a cast-iron tread and on a
  // flagstone, sheepskin and rug underfoot, washing in the wind, a halyard against its pole, the lens clockwork's pawl, belts, timber
  tick(rnd) { const d = new Float32Array(SR * 0.09); grain(d, SR, 0, 0.012, 'bp', 3100 + rnd() * 200, 2.2, 1, rnd, { att: 0.02, decay: 4 }); whistle(d, SR, 0.001, 0.05, 1240, 1190, 0.22, { att: 0.03, rel: 0.9 }); grain(d, SR, 0.009, 0.03, 'bp', 760, 1.5, 0.5, rnd, { decay: 4 }); return d; },
  tock(rnd) { const d = new Float32Array(SR * 0.1); grain(d, SR, 0, 0.012, 'bp', 2300 + rnd() * 200, 2.2, 1, rnd, { att: 0.02, decay: 4 }); whistle(d, SR, 0.001, 0.06, 930, 890, 0.25, { att: 0.03, rel: 0.9 }); grain(d, SR, 0.01, 0.035, 'bp', 560, 1.5, 0.6, rnd, { decay: 4 }); return d; },
  simmer(rnd) { const d = new Float32Array(SR * 1.8); grain(d, SR, 0, 1.78, 'bp', 2700, 0.6, 0.16, rnd, { att: 0.45, decay: 0.9 }); for (let i = 0; i < 34; i++) { const f = 260 + rnd() * 520; whistle(d, SR, rnd() * 1.65, 0.025 + rnd() * 0.03, f, f * 1.9, 0.1 + rnd() * 0.16, { att: 0.2, rel: 0.6 }); } return d; },
  iron(rnd) { const d = new Float32Array(SR * 0.7), k = 0.94 + rnd() * 0.12; grain(d, SR, 0, 0.05, 'lp', 1500, 0.8, 0.8, rnd, { att: 0.03, decay: 3 }); for (const [f, a, t] of [[212, 0.5, 0.42], [447, 0.3, 0.5], [823, 0.16, 0.36], [1391, 0.09, 0.26], [2230, 0.04, 0.16]]) whistle(d, SR, 0.002, t, f * k, f * k * 0.996, a, { att: 0.012, rel: 0.98 }); grain(d, SR, 0.05, 0.05, 'hp', 2600, 0.7, 0.12, rnd, { decay: 3 }); return d; },
  stone(rnd) { const d = new Float32Array(SR * 0.22); grain(d, SR, 0, 0.03, 'bp', 1500 + rnd() * 300, 1, 1, rnd, { att: 0.03, decay: 4 }); whistle(d, SR, 0, 0.07, 168, 96, 0.55, { att: 0.03, rel: 0.85 }); grain(d, SR, 0.05, 0.09, 'hp', 2400, 0.7, 0.16, rnd, { att: 0.2, decay: 2.5 }); return d; },
  wool(rnd) { const d = new Float32Array(SR * 0.24); grain(d, SR, 0, 0.15, 'lp', 340, 0.7, 1, rnd, { att: 0.12, decay: 2.6 }); grain(d, SR, 0.02, 0.18, 'bp', 1900, 0.6, 0.1, rnd, { att: 0.3, decay: 2 }); return d; },
  sheet(rnd) { const d = new Float32Array(SR * 0.9); for (let i = 0; i < 4; i++) { const t = i * 0.16 + rnd() * 0.07; grain(d, SR, t, 0.14, 'bp', 420 + rnd() * 260, 0.8, 0.9 - i * 0.16, rnd, { att: 0.3, decay: 2.2 }); grain(d, SR, t + 0.02, 0.09, 'hp', 2600, 0.6, 0.12, rnd, { att: 0.3, decay: 2 }); } return d; },
  ting(rnd) { const d = new Float32Array(SR * 0.8), k = 0.97 + rnd() * 0.06; for (const [f, a, t] of [[1180, 0.5, 0.6], [2470, 0.22, 0.4], [3900, 0.1, 0.22]]) whistle(d, SR, 0, t, f * k, f * k, a, { att: 0.006, rel: 0.99 }); grain(d, SR, 0, 0.01, 'hp', 3000, 0.7, 0.4, rnd, { decay: 4 }); return d; },
  pawl(rnd) { const d = new Float32Array(SR * 0.16); grain(d, SR, 0, 0.02, 'bp', 1750 + rnd() * 160, 2, 1, rnd, { att: 0.03, decay: 4 }); whistle(d, SR, 0.002, 0.09, 612, 598, 0.3, { att: 0.02, rel: 0.95 }); grain(d, SR, 0.03, 0.05, 'bp', 900, 1.4, 0.35, rnd, { decay: 3 }); return d; },
  belt(rnd) { const d = new Float32Array(SR * 0.3); grain(d, SR, 0, 0.09, 'bp', 520 + rnd() * 90, 1.1, 1, rnd, { att: 0.12, decay: 3 }); grain(d, SR, 0.03, 0.2, 'bp', 1300, 0.6, 0.14, rnd, { att: 0.3, decay: 2 }); return d; },
  creak(rnd) { const d = new Float32Array(SR * 0.8), f = 190 + rnd() * 90; let t = 0.02; while (t < 0.62) { grain(d, SR, t, 0.02, 'bp', f * (4 + t * 1.6), 7, 0.5 * Math.sin(Math.PI * t / 0.64), rnd, { att: 0.05, decay: 3 }); t += 0.011 + 0.02 * (0.5 + 0.5 * Math.sin(t * 9)) * (0.7 + rnd() * 0.6); } return d; },
  swish(rnd) { const d = new Float32Array(SR * 0.22); grain(d, SR, 0, 0.19, 'bp', 2100 + rnd() * 500, 0.7, 1, rnd, { att: 0.4, decay: 1.8, sweep: 1.5 }); return d; },
  crackle(rnd) { const d = new Float32Array(SR * 0.7); for (let i = 0; i < 16; i++) grain(d, SR, rnd() * 0.62, 0.003 + rnd() * 0.01, 'hp', 1600 + rnd() * 4000, 1, 0.25 + rnd() * 0.7, rnd, { decay: 5 }); grain(d, SR, 0, 0.68, 'lp', 520, 0.7, 0.1, rnd, { att: 0.3, decay: 1 }); return d; },
  whoosh(rnd) { const d = new Float32Array(SR * 0.5); grain(d, SR, 0, 0.45, 'bp', 400, 1.2, 1, rnd, { att: 0.45, decay: 2, sweep: 6.5 }); return d; },
  door(rnd) {
    const d = new Float32Array(SR * 0.9), bp = new Biquad('bp', 1100, 3, SR); let ph = 0;
    for (let i = 0; i < SR * 0.7; i++) { const u = i / (SR * 0.7), f = 170 + 40 * Math.sin(u * 9) + 15 * (rnd() - 0.5); ph += f / SR; const s = (2 * (ph % 1) - 1) * 0.6 + (rnd() * 2 - 1) * 0.2; d[i] += bp.p(s) * Math.sin(u * Math.PI) * 0.8; }
    whistle(d, SR, 0.66, 0.15, 110, 70, 0.6, { att: 0.05, rel: 0.8 });
    return d;
  },
  moo(rnd) {
    const len = 1.4 + rnd() * 0.5, d = new Float32Array(Math.floor(SR * (len + 0.1)));
    const f0 = 95 + rnd() * 30, f1 = new Biquad('bp', 380, 4, SR), f2 = new Biquad('bp', 1100, 6, SR), lp = new Biquad('lp', 1500, 0.7, SR);
    let ph = 0;
    for (let i = 0; i < len * SR; i++) {
      const u = i / (len * SR);
      if ((i & 31) === 0) f1.set('bp', 380 + 320 * Math.sin(Math.min(1, u * 2.2) * Math.PI * 0.5) - 260 * Math.max(0, u - 0.5), 4);
      const f = f0 * (0.9 + 0.35 * Math.sin(Math.min(1, u * 2.6) * Math.PI * 0.5) - 0.4 * Math.max(0, u - 0.45));
      ph += f / SR; const saw = 2 * (ph % 1) - 1;
      const e = Math.min(1, u / 0.15) * Math.min(1, (1 - u) / 0.3);
      d[i] = lp.p(f1.p(saw) * 1.4 + f2.p(saw) * 0.5) * e;
    }
    return d;
  },
  // a macaw: a raw throat, two or three shouts run together; (only ever heard across a meadow, so it is filtered like one)
  squawk(rnd) {
    const n = 1 + Math.floor(rnd() * 2.2), d = new Float32Array(Math.floor(SR * (0.15 + n * 0.5))); let at = 0.01;
    for (let k = 0; k < n; k++) {
      const len = 0.26 + rnd() * 0.16, f0 = 560 + rnd() * 120, rough = 62 + rnd() * 26, a = new Biquad('bp', 1500, 2.2, SR), b = new Biquad('bp', 2900, 3, SR), lp = new Biquad('lp', 4300, 0.7, SR); let ph = 0, q = 0;
      for (let i = 0; i < len * SR; i++) { const u = i / (len * SR), f = f0 * (0.82 + 0.5 * Math.sin(Math.PI * Math.min(1, u * 1.25)) - 0.22 * u); ph += f * (1 + 0.05 * (rnd() - 0.5)) / SR; q += rough / SR; if ((i & 63) === 0) a.set('bp', 1150 + 900 * Math.sin(Math.PI * u), 2.2); const s = (2 * (ph % 1) - 1) * (0.5 + 0.5 * Math.sin(TAU * q)) + (rnd() * 2 - 1) * 0.22, e = Math.min(1, u / 0.07) * Math.min(1, (1 - u) / 0.28); d[Math.floor(at * SR) + i] += lp.p(a.p(s) + b.p(s) * 0.55) * e * (1 - k * 0.15); }
      at += len + 0.05 + rnd() * 0.06;
    }
    return d;
  },
  // a horse blowing through its nose: the lips flutter and slow down
  snort(rnd) { const len = 0.75, d = new Float32Array(SR * 0.85), a = new Biquad('bp', 620, 0.8, SR), lp = new Biquad('lp', 2300, 0.7, SR); let q = 0; for (let i = 0; i < len * SR; i++) { const u = i / (len * SR); q += (34 - 17 * u) / SR; const fl = 0.35 + 0.65 * Math.max(0, Math.sin(TAU * q)) ** 1.5; d[i] = lp.p(a.p(rnd() * 2 - 1)) * fl * Math.min(1, u / 0.05) * (1 - u) ** 1.3; } return d; },
  // and a bison: a long low rumble out of the chest
  rumble(rnd) { const len = 1.1 + rnd() * 0.5, d = new Float32Array(Math.floor(SR * (len + 0.1))), a = new Biquad('bp', 190, 2, SR), b = new Biquad('bp', 460, 3, SR), lp = new Biquad('lp', 900, 0.7, SR); let ph = 0; for (let i = 0; i < len * SR; i++) { const u = i / (len * SR), f = (44 + 7 * Math.sin(u * 3)) * (1 + 0.16 * (rnd() - 0.5)); ph += f / SR; const s = 2 * (ph % 1) - 1 + (rnd() - 0.5) * 0.9; d[i] = lp.p(a.p(s) * 1.3 + b.p(s) * 0.4) * Math.min(1, u / 0.18) * Math.min(1, (1 - u) / 0.45); } return d; },
  // two fingers in the mouth, to call a horse: up, and over
  whistle(rnd) { const d = new Float32Array(SR * 0.95); whistle(d, SR, 0.01, 0.26, 1500, 2450, 0.7, { att: 0.12, rel: 0.25 }); whistle(d, SR, 0.34, 0.46, 2500, 1650, 0.75, { att: 0.08, rel: 0.45 }); grain(d, SR, 0, 0.85, 'bp', 2200, 1.2, 0.05, rnd, { att: 0.2, decay: 1.2 }); return d; },
  // the reel's ratchet, looped while reeling
  reel(rnd) { const d = new Float32Array(SR * 0.5); for (let i = 0; i < 15; i++) grain(d, SR, i / 30, 0.012, 'bp', 2600 + rnd() * 300, 3, 0.7, rnd, { att: 0.05, decay: 4 }); return d; },
  drip(rnd) { const d = new Float32Array(SR * 0.12); const f = 1500 + rnd() * 1200; whistle(d, SR, 0, 0.05, f, f * 0.55, 0.7, { att: 0.05, rel: 0.7 }); return d; },
};

// ---------------------------------------------------------------- instruments
// band-limited single-cycle tables (read with linear interpolation)
function table(partials) {
  const N = 2048, t = new Float32Array(N + 1);
  for (let i = 0; i <= N; i++) { let s = 0; partials.forEach((a, k) => { if (a) s += a * Math.sin(TAU * (k + 1) * i / N); }); t[i] = s; }
  return t;
}
const SAW_SOFT = table(Array.from({ length: 14 }, (_, k) => (1 / (k + 1)) * Math.exp(-k * 0.16)));
const FLUTE_T = table([1, 0.2, 0.09, 0.035, 0.015]);

const INST = {
  // koto-like pluck: Karplus–Strong with a pluck-position comb and a small body resonance
  koto(m, rnd) {
    const f = mtof(m), sr = SR, len = Math.floor(sr * (m < 60 ? 4.0 : 3.0)), d = new Float32Array(len);
    // loop delay = ring length (minus the interpolation fraction) + half a sample from the damping average
    const Q = sr / f - 0.5, L = Math.floor(Q) + 1, fr = L - Q, buf = new Float32Array(L);
    const exc = new Biquad('lp', Math.min(9000, f * 9), 0.7, sr);
    for (let i = 0; i < L; i++) buf[i] = exc.p(rnd() * 2 - 1);
    const pos = Math.max(1, Math.floor(L * 0.16));
    for (let i = L - 1; i >= pos; i--) buf[i] -= buf[i - pos] * 0.85;          // pluck near the bridge
    const T60 = m < 55 ? 3.2 : m < 70 ? 2.4 : 1.6, rho = Math.exp(-6.9 / (T60 * f));
    const body = new Biquad('bp', 310, 1.4, sr);
    let idx = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const a = buf[idx], b = buf[idx + 1 === L ? 0 : idx + 1];
      const y = a * (1 - fr) + b * fr;
      buf[idx] = rho * (0.5 * y + 0.5 * last); last = y;
      idx = idx + 1 === L ? 0 : idx + 1;
      d[i] = y + body.p(y) * 0.25;
    }
    return d;
  },
  // celesta / small temple bell: two-operator FM with a decaying index plus a glassy partial
  bell(m, rnd) {
    const f = mtof(m), sr = SR, len = Math.floor(sr * 3.2), d = new Float32Array(len);
    let pc = 0, pm = 0, pp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr, I = 1.6 * Math.exp(-t / 0.45);
      pm += TAU * f * 3.5 / sr; pc += TAU * f / sr; pp += TAU * f * 2.76 / sr;
      const e = Math.min(1, t / 0.002) * Math.exp(-t / (m > 84 ? 0.8 : 1.3));
      d[i] = (Math.sin(pc + I * Math.sin(pm)) + 0.25 * Math.sin(pp) * Math.exp(-t / 0.35)) * e;
    }
    return d;
  },
  // breathy bamboo flute: soft tone with a breath "chiff", a little scoop into the pitch, late vibrato
  flute(m, rnd) {
    const f = mtof(m), sr = SR, len = Math.floor(sr * 3.2), d = new Float32Array(len);
    const bp = new Biquad('bp', f * 2, 2.5, sr), hp = new Biquad('hp', 1500, 0.7, sr);
    let ph = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const scoop = 1 - 0.022 * Math.exp(-t / 0.07);
      const vib = 1 + 0.007 * Math.min(1, Math.max(0, t - 0.45) / 0.5) * Math.sin(TAU * 5.2 * t);
      ph += f * scoop * vib / sr;
      const p = (ph % 1) * 2048, k = p | 0, w = p - k, tone = FLUTE_T[k] * (1 - w) + FLUTE_T[k + 1] * w;
      const e = Math.min(1, t / 0.12) * Math.min(1, (3.2 - t) / 0.5) * (0.92 + 0.08 * Math.sin(TAU * 0.7 * t));
      const n = rnd() * 2 - 1;
      const breath = bp.p(n) * 0.22 + hp.p(n) * 0.05 * (0.4 + 2 * Math.exp(-t / 0.08));
      d[i] = (tone * 0.9 + breath) * e;
    }
    return d;
  },
  // warm pad voice: three detuned soft saws, slow swell (rendered at a lower rate)
  pad(m, rnd) {
    const f = mtof(m), sr = SR_LOW, len = Math.floor(sr * 6.5), d = new Float32Array(len);
    const det = [1, 1.0042, 0.9961], ph = [rnd(), rnd(), rnd()];
    const lp1 = new Biquad('lp', 1100, 0.6, sr), lp2 = new Biquad('lp', 1600, 0.6, sr);
    for (let i = 0; i < len; i++) {
      const t = i / sr; let s = 0;
      for (let v = 0; v < 3; v++) { ph[v] += f * det[v] / sr; const p = (ph[v] % 1) * 2048, k = p | 0, w = p - k; s += SAW_SOFT[k] * (1 - w) + SAW_SOFT[k + 1] * w; }
      s += 0.5 * Math.sin(TAU * f * 0.5 * t);
      const e = Math.min(1, t / 1.6) * Math.min(1, (6.5 - t) / 1.6) * (0.85 + 0.15 * Math.sin(TAU * 0.23 * t));
      d[i] = lp2.p(lp1.p(s)) * e;
    }
    return d;
  },
};
const INST_RANGE = { koto: [41, 89], bell: [60, 100], flute: [58, 86], pad: [33, 69] };
const INST_SR = { koto: SR, bell: SR, flute: SR, pad: SR_LOW };

// ---------------------------------------------------------------- rendering jobs (run in a worker)
export function* renderJobs() {
  const rnd = mulberry32(777);
  for (const [k, fn] of Object.entries(FOLEY)) {
    const n = /^(moo|squawk|snort|rumble)$/.test(k) ? 3 : k === 'whistle' ? 1 : (k === 'door' || k === 'reel' || k === 'whoosh' || k === 'splash') ? 1 : 4;
    const data = [];
    for (let i = 0; i < n; i++) data.push(normalize(fn(rnd)));
    yield { group: 'foley', key: k, sr: SR, data };
  }
  for (const [k, fn] of Object.entries(BIRDS)) {
    const data = [];
    for (let i = 0; i < 3; i++) data.push(normalize(fn(rnd)));
    yield { group: 'birds', key: k, sr: SR, data };
  }
  yield { group: 'loops', key: 'frogs', sr: SR, data: [normalize(frogChorus(rnd), 0.7)] };
  yield { group: 'loops', key: 'crickets', sr: SR, data: [normalize(crickets(rnd), 0.7)] };
  yield { group: 'loops', key: 'bells', sr: SR, data: [normalize(bellCrickets(rnd), 0.7)] };
  for (const [k, fn] of Object.entries(INST)) {
    const [lo, hi] = INST_RANGE[k];
    for (let m = lo; m <= hi; m += 4) yield { group: 'inst', key: k, midi: m, sr: INST_SR[k], data: [normalize(fn(m, rnd), 0.8)] };
  }
}

// ---------------------------------------------------------------- main-thread client
// Returns the bank object at once; sounds appear on it as the worker finishes them.
export function loadBank() {
  const bank = { foley: {}, birds: {}, loops: {}, inst: {}, done: false };
  const toBuf = (d, sr) => { const b = new AudioBuffer({ length: d.length, numberOfChannels: 1, sampleRate: sr }); b.copyToChannel(d, 0); return b; };
  const take = (j) => {
    const bufs = j.data.map((d) => toBuf(d, j.sr));
    if (j.group === 'inst') (bank.inst[j.key] ||= []).push({ midi: j.midi, buf: bufs[0] });
    else if (j.group === 'loops') bank.loops[j.key] = bufs[0];
    else bank[j.group][j.key] = bufs;
  };
  try {
    const w = new Worker(new URL('./bankworker.js', import.meta.url), { type: 'module' });
    w.onmessage = (e) => { if (e.data.done) { bank.done = true; w.terminate(); } else take(e.data); };
    w.onerror = (e) => { console.warn('sound bank worker failed, rendering on main thread', e.message); w.terminate(); fallback(); };
  } catch (e) { fallback(); }
  async function fallback() {
    for (const j of renderJobs()) { take(j); await new Promise((r) => setTimeout(r, 0)); }
    bank.done = true;
  }
  return bank;
}

// for tests: render one instrument note offline
export const _inst = INST, _mtof = mtof, _SR = SR;

export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
