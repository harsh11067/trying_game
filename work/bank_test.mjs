import { _inst, _mtof, _SR } from '../src/systems/soundbank.js';
const pitch = (d, sr, f0) => { // autocorrelation peak near expected period, on a slice after attack
  const s = d.subarray(Math.floor(sr * 0.3), Math.floor(sr * 0.3) + 4096);
  let best = 0, bl = 0; const lo = Math.floor(sr / (f0 * 1.15)), hi = Math.ceil(sr / (f0 * 0.87));
  for (let l = lo; l <= hi; l++) { let c = 0; for (let i = 0; i < s.length - l; i++) c += s[i] * s[i + l]; if (c > best) { best = c; bl = l; } }
  // parabolic refine
  const ac = (l) => { let c = 0; for (let i = 0; i < s.length - l; i++) c += s[i] * s[i + l]; return c; };
  const a = ac(bl - 1), b = ac(bl), c = ac(bl + 1), off = 0.5 * (a - c) / (a - 2 * b + c);
  return sr / (bl + off);
};
let rnd = () => Math.random();
for (const m of [45, 57, 69, 81]) {
  const t0 = performance.now(); const d = _inst.koto(m, rnd); const dt = performance.now() - t0;
  const f = pitch(d, _SR, _mtof(m)); const cents = 1200 * Math.log2(f / _mtof(m));
  console.log(`koto midi ${m}: want ${_mtof(m).toFixed(1)} got ${f.toFixed(1)} Hz (${cents.toFixed(1)} cents) ${dt.toFixed(1)}ms`);
}
for (const k of ['bell', 'flute', 'pad']) { const t0 = performance.now(); _inst[k](64, rnd); console.log(k, (performance.now() - t0).toFixed(1), 'ms'); }
