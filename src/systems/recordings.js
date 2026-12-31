// Real places, recorded (see CREDITS.md; cut and levelled by work/build_sounds.py). Two kinds:
//   shots  one boot on a board, one hoof, an owl: a sheet of takes in one file, never the same take twice running
//   beds   a minute of wind, rain, sea or a dawn chorus. A Bed never simply loops: every half minute or so it melts into itself from
//          somewhere else, so the ear finds no pattern. Beds are fetched when the place first calls for them and let go when it has been quiet.
// Whatever is missing or cannot be decoded here is simply not offered, and the synthesised sound in soundbank.js is used in its place.
import SHEET from '../data/sounds.json';

const url = (n) => `${import.meta.env.BASE_URL}sounds/${n}.ogg`;
const EARLY = ['grass', 'leaves', 'gravel', 'dirt', 'wood', 'mud', 'stone', 'hoof', 'clop', 'creak', 'stones'];      // small, and wanted at once
const PLAIN = /^(pines|open|howl|foliage|rain|sea|lap|stream|high)$/;                                               // nothing above 14 kHz worth the room it takes
const curve = (up) => Float32Array.from({ length: 33 }, (_, i) => (up ? Math.sin((i / 32) * Math.PI / 2) : Math.cos((i / 32) * Math.PI / 2)));
const UP = curve(true), DOWN = curve(false);

export class Recordings {
  constructor() { this.shots = {}; this.last = {}; this.beds = new Map(); this.asked = new Map(); this.dead = false; }

  // fetched and decoded without waiting for the first click: an OfflineAudioContext may do that
  async load(name, rate = 48000) {
    const r = await fetch(url(name)); if (!r.ok) throw new Error(`${name}: ${r.status}`);
    const b = await r.arrayBuffer(); return new OfflineAudioContext(1, 1, rate).decodeAudioData(b);
  }
  async early() { for (const n of EARLY) { if (this.dead) return; await this.shot(n); } }
  forget(name) { if (this.shots[name]) { delete this.shots[name]; this.asked.delete(name); } }
  shot(name, rate = 48000) {
    if (!SHEET.shots[name] || this.dead) return Promise.resolve(null); let p = this.asked.get(name);
    if (!p) this.asked.set(name, p = this.load(name, rate).then((b) => (this.shots[name] = b), (e) => { if (/decode|Encoding/i.test(e.name + e.message)) this.dead = true; return null; }));
    return p;
  }
  // a take of it: any but the last two; null (and it is sent for) if it is not here yet
  take(name) {
    const T = SHEET.shots[name], b = this.shots[name]; if (!T) return null; if (!b) { if (name !== 'thunder') this.shot(name); return null; }
    const L = this.last[name] || (this.last[name] = []); let i; do i = Math.floor(Math.random() * T.length); while (T.length > 3 && L.includes(i)); L.push(i); if (L.length > 2) L.shift();
    return { buf: b, from: T[i][0], len: T[i][1] };
  }
  bed(name) {
    let e = this.beds.get(name); if (e || this.dead) return e?.buf || null; this.beds.set(name, e = { buf: null });
    this.load(name, PLAIN.test(name) ? 32000 : 48000).then((b) => { e.buf = b; }, () => { e.failed = true; }); return null;
  }
  drop(name) { if (this.beds.get(name)?.buf) this.beds.delete(name); }
}

export class Bed {
  constructor(ctx, rec, name, bus, rev = null, tone = 0) {
    this.ctx = ctx; this.rec = rec; this.name = name; this.g = ctx.createGain(); this.g.gain.value = 0; this.p = ctx.createStereoPanner(); if (tone) { this.f = ctx.createBiquadFilter(); this.f.type = 'lowpass'; this.f.Q.value = 0.2; this.f.frequency.value = tone; this.g.connect(this.f).connect(this.p); } else this.g.connect(this.p); this.p.connect(bus);
    if (rev) { const r = ctx.createGain(); r.gain.value = rev[1]; this.p.connect(r).connect(rev[0]); } this.want = 0; this.quiet = 0; this.v = null;
  }
  get on() { return !!this.v; }                                 // really sounding (else the synthesised one still has to)
  set(level, tau = 0.5, pan = 0) { this.want = level; const t = this.ctx.currentTime; this.g.gain.setTargetAtTime(this.v ? level : 0, t, tau); this.p.pan.setTargetAtTime(Math.max(-0.8, Math.min(0.8, pan)), t, Math.max(0.2, tau)); }
  tone(hz, tau = 0.5) { this.f?.frequency.setTargetAtTime(Math.min(15500, hz), this.ctx.currentTime, tau); }      // a stronger wind is a brighter one
  tick(step) {
    if (this.want < 0.002) { this.quiet += step; if (this.v && this.quiet > 6) { this.end(this.v, 1); this.v = null; } if (this.quiet > 100 && this.quiet - step <= 100) this.rec.drop(this.name); return; }
    this.quiet = 0; const t = this.ctx.currentTime; if (this.v && t < this.v.till) return; const b = this.rec.bed(this.name); if (!b) return;
    const old = this.v, D = b.duration, xf = old ? 4 : 1.5, s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.loop = true;
    let at = Math.random() * D; if (old) at = (old.at + (t - old.t0) + D * (0.3 + 0.4 * Math.random())) % D;                 // somewhere well away from where it is now
    g.gain.value = 0; g.gain.setValueCurveAtTime(UP, t, xf); s.connect(g).connect(this.g); s.start(t, at); this.v = { s, g, at, t0: t, till: t + Math.max(10, D * (0.45 + 0.5 * Math.random())) }; if (old) this.end(old, xf);
  }
  end(v, xf) { const t = this.ctx.currentTime; v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(1, t); v.g.gain.setValueCurveAtTime(DOWN, t + 0.001, xf); v.s.stop(t + xf + 0.05); }
}
