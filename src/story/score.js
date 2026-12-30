// The film's music: written out, not improvised. One theme, 'the light', a five-note phrase on the bamboo flute that
// leans on the half-step above the fifth and falls home. It is heard whole only when he decides to stay, and in the
// last scene the same shape comes back with its flattened notes raised.
// Sections loop until the picture moves on; a change waits for the next bar line, so a cut never breaks a phrase.
const E = 64;
// [beat, semitones above E4, length in beats, loudness]
const LIGHT = [[0, 7, 1.5, 0.8], [1.5, 8, 0.5, 0.6], [2, 7, 1, 0.75], [3, 5, 1, 0.65], [4, 1, 1.5, 0.7], [5.5, 5, 0.5, 0.5], [6, 0, 2, 0.75]];
const LIGHT2 = [[0, 7, 1.5, 0.8], [1.5, 8, 0.5, 0.65], [2, 12, 1.5, 0.85], [3.5, 8, 0.5, 0.55], [4, 7, 1, 0.75], [5, 5, 1, 0.6], [6, 7, 2, 0.7]];
const HOME = [[0, 7, 1.5, 0.8], [1.5, 9, 0.5, 0.65], [2, 12, 1.5, 0.85], [3.5, 9, 0.5, 0.6], [4, 7, 1, 0.75], [5, 4, 1, 0.65], [6, 2, 1, 0.65], [7, 4, 1, 0.6]];
const HOME2 = [[0, 7, 1.5, 0.8], [1.5, 9, 0.5, 0.65], [2, 14, 1.5, 0.85], [3.5, 12, 0.5, 0.65], [4, 9, 1, 0.75], [5, 7, 1, 0.65], [6, 12, 2, 0.8]];
const roll = (tones, step = 0.5, v = 0.4) => tones.map((n, i) => [i * step, n, step * 2, v * (i % 4 === 0 ? 1.15 : 0.8 + 0.1 * (i % 3))]);
const shift = (l, b) => l.map(([t, ...r]) => [t + b, ...r]);
// each: bpm, bars of four beats, and what every instrument plays (notes in semitones from E4)
export const SECTIONS = {
  hush: { bpm: 52, bars: 2, pad: [[0, -24, 8, 0.4]], bell: [[2, 19, 2, 0.16]] },
  road: { bpm: 56, bars: 8, pad: [[0, -24, 8, 0.45], [0, -17, 8, 0.3], [8, -19, 8, 0.45], [8, -12, 8, 0.25], [16, -23, 8, 0.4], [16, -16, 8, 0.28], [24, -24, 8, 0.45], [24, -17, 8, 0.3]],
    koto: [...roll([-12, -5, 0, 1, 5, 1, 0, -5], 1), ...shift(roll([-7, 0, 5, 8, 7, 5, 0, -4], 1), 8), ...shift(roll([-11, -4, 1, 5, 8, 5, 1, -4], 1), 16), ...shift(roll([-12, -5, 0, 5, 7, 5, 1, 0], 1), 24)], flute: [...shift(LIGHT, 8), ...shift(LIGHT2, 24)] },
  valley: { bpm: 60, bars: 8, pad: [[0, -19, 8, 0.5], [0, -12, 8, 0.32], [0, -3, 8, 0.2], [8, -24, 8, 0.5], [8, -17, 8, 0.3], [16, -26, 8, 0.45], [16, -14, 8, 0.3], [24, -24, 8, 0.5], [24, -12, 8, 0.3]],
    koto: [...roll([-7, 0, 2, 7, 9, 7, 2, 0, -7, 0, 2, 7, 9, 12, 9, 7]), ...shift(roll([-12, -5, 0, 4, 7, 4, 0, -5, -12, -5, 0, 4, 7, 9, 7, 4]), 8), ...shift(roll([-14, -7, -2, 2, 5, 2, -2, -7, -14, -7, -2, 2, 5, 7, 5, 2]), 16), ...shift(roll([-12, -5, 0, 4, 7, 4, 0, -5, -12, -5, 0, 4, 7, 12, 7, 4]), 24)], flute: [...shift(HOME, 8), ...shift([[0, 5, 1.5, 0.7], [1.5, 7, 0.5, 0.55], [2, 9, 2, 0.75], [4, 7, 1, 0.65], [5, 5, 1, 0.55], [6, 4, 2, 0.6]], 16)] },
  house: { bpm: 54, bars: 8, pad: [[0, -27, 8, 0.38], [0, -12, 8, 0.24], [8, -24, 8, 0.38], [8, -9, 8, 0.2], [16, -19, 8, 0.38], [16, -12, 8, 0.22], [24, -17, 8, 0.36], [24, -10, 8, 0.2]],
    koto: [[0, -3, 3, 0.5], [2, 4, 2, 0.4], [3, 7, 2, 0.35], [4, 9, 3, 0.5], [6, 7, 2, 0.35], [8, 4, 3, 0.45], [10, 0, 2, 0.35], [12, 2, 4, 0.45], [16, 0, 3, 0.5], [18, 5, 2, 0.4], [19, 9, 2, 0.4], [20, 12, 3, 0.5], [22, 9, 2, 0.35], [24, 7, 4, 0.5], [28, 2, 2, 0.35], [30, 4, 2, 0.3]], bell: [[7, 16, 2, 0.14], [15, 19, 2, 0.12], [31, 12, 2, 0.12]] },
  works: { bpm: 88, bars: 8, pad: [[0, -19, 8, 0.32], [8, -21, 8, 0.32], [16, -24, 8, 0.32], [24, -17, 8, 0.32]],
    koto: [0, 8, 16, 24].flatMap((b, i) => shift(roll([[-7, 5, 0, 9, 5, 0, 12, 0], [-9, 3, 0, 7, 3, 0, 12, 0], [-12, 0, -5, 7, 4, -5, 12, 0], [-5, 7, 2, 11, 7, 2, 14, 2]][i].flatMap((n) => [n]).concat([[-7, 5, 0, 9, 12, 9, 5, 0], [-9, 3, 0, 7, 12, 7, 3, 0], [-12, 0, -5, 7, 12, 7, 4, 0], [-5, 7, 2, 11, 14, 11, 7, 2]][i]), 0.5, 0.42), b)), bell: [[0, 21, 1, 0.13], [4, 24, 1, 0.1], [8, 19, 1, 0.13], [16, 16, 1, 0.13], [20, 19, 1, 0.1], [24, 23, 1, 0.13]],
    flute: [...shift([[0, 9, 0.5, 0.55], [0.5, 12, 0.5, 0.6], [1, 14, 1, 0.65], [2, 12, 1, 0.55], [3, 9, 1, 0.5], [4, 7, 1.5, 0.6], [5.5, 9, 0.5, 0.45], [6, 7, 2, 0.5]], 8), ...shift([[0, 4, 0.5, 0.55], [0.5, 7, 0.5, 0.6], [1, 12, 1.5, 0.65], [2.5, 11, 0.5, 0.5], [3, 7, 1, 0.5], [4, 9, 3, 0.55]], 20)] },
  ridge: { bpm: 44, bars: 4, pad: [[0, -24, 16, 0.55], [0, -23, 16, 0.22], [8, -12, 8, 0.24], [8, -11, 8, 0.12]], bell: [[0, 12, 3, 0.2], [7, 13, 3, 0.16], [12, 7, 3, 0.14]], koto: [[4, -12, 4, 0.4], [12, -11, 4, 0.34]] },
  snow: { bpm: 44, bars: 4, pad: [[0, -24, 16, 0.42]], bell: [[1, 19, 1, 0.24], [2.5, 20, 0.5, 0.18], [3, 19, 1, 0.22], [4, 17, 1, 0.18], [5, 13, 2, 0.2], [8, 12, 4, 0.2]] },
  stay: { bpm: 56, bars: 8, pad: [[0, -24, 8, 0.55], [0, -17, 8, 0.36], [0, -9, 8, 0.2], [8, -19, 8, 0.55], [8, -12, 8, 0.34], [16, -23, 8, 0.5], [16, -16, 8, 0.34], [16, -7, 8, 0.2], [24, -24, 8, 0.55], [24, -12, 8, 0.36], [24, -5, 8, 0.22]],
    koto: [...roll([-12, -5, 0, 1, 7, 5, 1, 0, -12, -5, 0, 5, 7, 12, 8, 7]), ...shift(roll([-7, 0, 5, 8, 12, 8, 5, 0, -7, 0, 5, 8, 12, 13, 12, 8]), 8), ...shift(roll([-11, -4, 1, 5, 8, 5, 1, -4, -11, -4, 1, 5, 8, 13, 8, 5]), 16), ...shift(roll([-12, -5, 0, 4, 7, 4, 0, -5, -12, -5, 0, 4, 7, 12, 11, 7]), 24)], flute: [...LIGHT, ...shift(LIGHT2, 8), ...shift([[0, 13, 1.5, 0.8], [1.5, 12, 0.5, 0.6], [2, 8, 2, 0.75], [4, 7, 1, 0.7], [5, 5, 1, 0.6], [6, 1, 2, 0.65]], 16), ...shift([[0, 0, 6, 0.75]], 24)], bell: [[24, 19, 2, 0.18], [26, 23, 2, 0.14], [28, 28, 4, 0.14]] },
  page: { bpm: 54, bars: 8, pad: [[0, -24, 8, 0.4], [0, -12, 8, 0.22], [8, -27, 8, 0.4], [8, -12, 8, 0.22], [16, -19, 8, 0.4], [16, -12, 8, 0.22], [24, -17, 8, 0.4], [24, -10, 8, 0.22]],
    koto: [[0, -12, 4, 0.5], [2, -5, 2, 0.36], [3, 0, 2, 0.36], [4, 4, 4, 0.46], [8, -15, 4, 0.5], [10, -3, 2, 0.36], [11, 0, 2, 0.36], [12, 4, 4, 0.46], [16, -7, 4, 0.5], [18, 0, 2, 0.36], [19, 5, 2, 0.36], [20, 9, 4, 0.46], [24, -5, 4, 0.5], [26, 2, 2, 0.36], [27, 7, 2, 0.36], [28, 11, 2, 0.42], [30, 9, 2, 0.34]] },
  dawn: { bpm: 58, bars: 16, pad: [0, 32].flatMap((b) => shift([[0, -24, 8, 0.6], [0, -17, 8, 0.4], [0, -8, 8, 0.24], [8, -27, 8, 0.6], [8, -20, 8, 0.4], [8, -12, 8, 0.24], [16, -19, 8, 0.6], [16, -12, 8, 0.4], [16, -3, 8, 0.24], [24, -17, 8, 0.6], [24, -10, 8, 0.4], [24, -1, 8, 0.24]], b)),
    koto: [0, 32].flatMap((b) => shift([...roll([-12, -5, 0, 4, 7, 4, 0, -5, -12, -5, 0, 4, 7, 12, 9, 7]), ...shift(roll([-15, -8, -3, 0, 4, 0, -3, -8, -15, -8, -3, 0, 4, 9, 7, 4]), 8), ...shift(roll([-7, 0, 5, 9, 12, 9, 5, 0, -7, 0, 5, 9, 12, 16, 14, 12]), 16), ...shift(roll([-5, 2, 7, 11, 14, 11, 7, 2, -5, 2, 7, 11, 14, 12, 11, 7]), 24)], b)),
    flute: [...HOME, ...shift(HOME2, 8), ...shift([[0, 16, 2, 0.85], [2, 14, 1, 0.7], [3, 12, 1, 0.65], [4, 9, 2, 0.75], [6, 12, 2, 0.7]], 16), ...shift([[0, 14, 3, 0.8], [3, 12, 1, 0.6], [4, 11, 1, 0.65], [5, 9, 1, 0.6], [6, 7, 2, 0.7]], 24), ...shift(HOME, 32), ...shift(HOME2, 40), ...shift([[0, 9, 2, 0.75], [2, 7, 1, 0.6], [3, 4, 1, 0.6], [4, 2, 2, 0.65], [6, 4, 2, 0.6]], 48), ...shift([[0, 0, 7, 0.7]], 56)], bell: [[0, 16, 2, 0.14], [16, 21, 2, 0.14], [32, 16, 2, 0.14], [48, 24, 2, 0.12], [56, 28, 4, 0.16]] },
};

export class Score {
  constructor(audio) { this.audio = audio; this.now = null; this.next = null; this.t = 0; this.bar = 0; }
  // section: a name in SECTIONS, or null for silence
  to(section) { if (section === (this.next ?? this.now)) return; this.next = section ?? 'none'; if (!this.now) this.start(); }
  start() { const c = this.audio.ctx; if (!c) return; this.now = this.next === 'none' ? null : this.next; this.next = null; this.bar = 0; this.t = Math.max(c.currentTime + 0.12, this.t || 0); this.audio.music.hold = !!this.now || this.active; }
  begin() { this.active = true; if (this.audio.music) { this.audio.music.hold = true; this.audio.music.piece = null; } }
  end() { this.active = false; this.now = this.next = null; const m = this.audio.music; if (m) { m.hold = false; m.piece = null; m.nextTime = this.audio.ctx.currentTime + 14; } }
  update() {
    const A = this.audio, c = A.ctx; if (!c || !A.music || !A.bank.inst.pad) return;
    if (!this.now) { if (this.next) this.start(); return; }
    if (this.t < c.currentTime - 0.3) this.t = c.currentTime + 0.1;
    while (this.t < c.currentTime + 0.5) {
      if (this.next) { this.now = this.next === 'none' ? null : this.next; this.next = null; this.bar = 0; if (!this.now) return; }
      const S = SECTIONS[this.now], beat = 60 / S.bpm, b0 = this.bar * 4;
      for (const inst of ['pad', 'koto', 'flute', 'bell']) for (const [b, n, len, v] of S[inst] || []) if (b >= b0 && b < b0 + 4) {
        let m = E + n; if (inst === 'flute' && m < 62) m += 12;
        A.music.play(inst, m, this.t + (b - b0) * beat + (inst === 'pad' ? 0 : Math.random() * 0.018), v * (0.94 + Math.random() * 0.12), len * beat * (inst === 'flute' ? 0.98 : 1.04));
      }
      this.t += 4 * beat; this.bar = (this.bar + 1) % S.bars;
    }
  }
}
