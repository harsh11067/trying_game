// Time of day, seasons and weather. Everything visual reads from here each frame.
import * as THREE from 'three';
import { sampleLight } from '../render/air.js';
import { clamp, smoothstep, lerp, mulberry32 } from '../core/noise.js';

export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
const DAY_SECONDS = 22 * 60;          // a full day takes 22 real minutes
const DAYS_PER_SEASON = 3;

const C = (hex) => new THREE.Color(hex);
const NIGHT = { zen: C('#0b1230').multiplyScalar(1.3), hor: C('#26345e'), amb: C('#2b3c6c'), sun: C('#8fa6e6') };      // starlight and moonlight, for when the sun has gone

// Season colour sets used by grass, foliage and ground.
export const SEASON_COLORS = [
  { grassA: C('#38491f'), grassB: C('#84944a'), ground: C('#59653a'), leaf: C('#f2cbd4'), leaf2: C('#fbecec'), fruitTree: C('#f3d2d9'), pine: C('#2a3c28'), petal: C('#fbd0da') },
  { grassA: C('#37441e'), grassB: C('#878b45'), ground: C('#565c33'), leaf: C('#46602b'), leaf2: C('#7c9447'), fruitTree: C('#50713a'), pine: C('#263824'), petal: C('#aebc78') },
  { grassA: C('#5a4f2a'), grassB: C('#b0925a'), ground: C('#6e5e3a'), leaf: C('#b4602a'), leaf2: C('#d9a04a'), fruitTree: C('#b8793a'), pine: C('#2f3b27'), petal: C('#c9813f') },
  { grassA: C('#5b5745'), grassB: C('#a99d82'), ground: C('#7d7868'), leaf: C('#e8eef2'), leaf2: C('#ffffff'), fruitTree: C('#e6ecef'), pine: C('#2b362c'), petal: C('#ffffff') },
];

const _w = new THREE.Color(), _g = new THREE.Color();

export class Environment {
  constructor() {
    this.hour = 18.5;                 // start in golden hour, like the picture
    this.day = 0;
    this.season = 0;
    this.seasonBlend = 0;              // eased toward season index
    this.timeScale = 1;
    this.rain = 0;                     // 0..1 actual
    this.rainTarget = 0;
    this.cloudCover = 0.45;
    this.cloudTarget = 0.45;
    this.wind = 0.5;
    this.forcedWeather = null;         // player override
    this.elapsed = 0;
    this.rng = mulberry32(42);
    this.plannedRain = null;
    this.sunDir = new THREE.Vector3();
    this.moonDir = new THREE.Vector3();
    this.pal = { zen: new THREE.Color(), hor: new THREE.Color(), sun: new THREE.Color(), amb: new THREE.Color(), glow: new THREE.Color() };
    this.light = {}; this.haze = 1; this.nightZen = new THREE.Color(); this.nightHor = new THREE.Color();
    this.fogColor = new THREE.Color();
    this.seasonCols = {};
    for (const k of Object.keys(SEASON_COLORS[0])) this.seasonCols[k] = new THREE.Color();
    this.snowCover = 0;
    this.nightFactor = 0;
    this.lampFactor = 0;
    this.listeners = [];
    this.planDay();
    this.update(0);
  }

  on(fn) { this.listeners.push(fn); }
  bolt(k) { if (!this.still) this.still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'yes' : 'no'; if (this.still === 'no') this.flash = { t: this.elapsed, k }; }      // lightning beyond the hills
  emit(ev, data) { for (const l of this.listeners) l(ev, data); }

  planDay() {
    // Roughly every other afternoon brings rain (snow in winter).
    if (this.rng() < 0.5) {
      const start = 12.5 + this.rng() * 2.5;
      this.plannedRain = { start, end: start + 1.5 + this.rng() * 2.2, strength: 0.55 + this.rng() * 0.45 };
    } else this.plannedRain = null;
  }

  get seasonName() { return SEASONS[this.season]; }
  get isNight() { return this.sunDir.y < -0.05; }
  get clock() {
    const h = Math.floor(this.hour), m = Math.floor((this.hour - h) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  nextSeason() {
    this.season = (this.season + 1) % 4;
    this.emit('season', this.season);
  }

  toggleRain() {
    const raining = this.rainTarget > 0.3;
    this.forcedWeather = raining ? 'clear' : 'rain';
    this.emit('weather', this.forcedWeather);
  }

  skipTo(hour) {
    if (hour <= this.hour) this.newDay();
    this.hour = hour;
  }

  newDay() {
    this.day++;
    if (this.day % DAYS_PER_SEASON === 0) this.nextSeason();
    this.forcedWeather = null;
    this.planDay();
  }

  update(dt) {
    this.elapsed += dt;
    this.hour += (dt * this.timeScale * 24) / DAY_SECONDS;
    if (this.hour >= 24) { this.hour -= 24; this.newDay(); }

    // --- sun path: rises east (+x) around 6:30, sets west around 19:05, arcs over the south
    const a = ((this.hour - 6.4) / 12.7) * Math.PI;
    const el = Math.sin(a);
    this.sunDir.set(Math.cos(a) * 0.9, el * 0.78, 0.42 + 0.25 * Math.max(0, el)).normalize();
    // moon roughly opposite
    const ma = a + Math.PI;
    this.moonDir.set(Math.cos(ma) * 0.7, Math.sin(ma) * 0.75 + 0.05, -0.3).normalize();

    // --- weather
    let rainWanted = 0;
    if (this.forcedWeather === 'rain') rainWanted = 0.85;
    else if (this.forcedWeather === 'clear') rainWanted = 0;
    else if (this.plannedRain && this.hour > this.plannedRain.start && this.hour < this.plannedRain.end) rainWanted = this.plannedRain.strength;
    this.rainTarget = rainWanted;
    const k = 1 - Math.exp(-dt * 0.35);
    this.rain += (this.rainTarget - this.rain) * k;
    this.cloudTarget = 0.35 + this.rainTarget * 0.65 + 0.12 * Math.sin(this.elapsed * 0.01);
    this.cloudCover += (this.cloudTarget - this.cloudCover) * (1 - Math.exp(-dt * 0.25));
    this.wind = 0.45 + 0.25 * Math.sin(this.elapsed * 0.05) + 0.12 * Math.sin(this.elapsed * 0.31) + this.rain * 0.6;

    // --- seasons blend smoothly (index blending wraps winter -> spring)
    let target = this.season;
    let cur = this.seasonBlend;
    if (target === 0 && cur > 2.5) cur -= 4;
    cur += (target - cur) * (1 - Math.exp(-dt * 0.6));
    if (cur < 0) cur += 4;
    this.seasonBlend = cur;
    const i0 = Math.floor(cur) % 4, i1 = (i0 + 1) % 4, f = cur - Math.floor(cur);
    for (const key of Object.keys(this.seasonCols)) this.seasonCols[key].copy(SEASON_COLORS[i0][key]).lerp(SEASON_COLORS[i1][key], f);
    const winterW = (i0 === 3 ? 1 - f : 0) + (i1 === 3 ? f : 0);
    this.snowCover = clamp(winterW, 0, 1);
    this.springW = (i0 === 0 ? 1 - f : 0) + (i1 === 0 ? f : 0);
    this.autumnW = (i0 === 2 ? 1 - f : 0) + (i1 === 2 ? f : 0);
    this.summerW = (i0 === 1 ? 1 - f : 0) + (i1 === 1 ? f : 0);
    this.winterW = winterW;

    // --- palette: what the air makes of the sun at this height (render/air.js). pal.sun is how bright a white wall facing the
    // sun looks, pal.amb the same wall in the shade.
    this.nightFactor = smoothstep(0.02, -0.18, this.sunDir.y);
    this.haze = 1 + 0.9 * Math.exp(-((this.hour - 6.3) ** 2) / 2) + this.rain * 2 - 0.35 * this.snowCover;
    const L = sampleLight(this.sunDir.y, this.light), p = this.pal, n = this.nightFactor * (1 - this.rain * 0.5), white = (c, k) => { const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; c.lerp(_w.setRGB(l * 1.06, l, l * 0.96), k); };
    this.nightZen.copy(NIGHT.zen).multiplyScalar(n); this.nightHor.copy(NIGHT.hor).multiplyScalar(n * 0.55);
    p.zen.copy(L.zen).add(this.nightZen); p.hor.copy(L.hor).add(this.nightHor); p.glow.copy(L.glow).sub(L.hor).multiplyScalar(0.35); p.glow.r = Math.max(0, p.glow.r); p.glow.g = Math.max(0, p.glow.g); p.glow.b = Math.max(0, p.glow.b);
    p.sun.copy(L.sun).multiplyScalar(3.7); p.sun.r += 0.02 * n; p.amb.copy(L.amb); white(p.amb, 0.3 + 0.3 * this.cloudCover); p.amb.multiplyScalar(1.3); p.amb.r += NIGHT.amb.r * n * 0.42; p.amb.g += NIGHT.amb.g * n * 0.42; p.amb.b += NIGHT.amb.b * n * 0.42;
    this.moonLight = (this.moonLight || new THREE.Color()).copy(NIGHT.sun).multiplyScalar(0.34 * n);
    // under a storm the light goes grey and low
    const day = clamp(this.sunDir.y * 3 + 0.4, 0, 1), rk = this.rain * 0.85; _w.setRGB(0.33, 0.37, 0.43).multiplyScalar(0.12 + 0.88 * day);
    p.zen.lerp(_g.copy(_w).multiplyScalar(0.62), rk); p.hor.lerp(_g.copy(_w).multiplyScalar(1.1), rk); p.amb.lerp(_g.copy(_w).multiplyScalar(0.95), rk); p.sun.lerp(_w, rk * 0.6); p.glow.multiplyScalar(1 - rk);
    if (this.flash) { const t = this.elapsed - this.flash.t, k = t > 0.9 ? 0 : this.flash.k * (Math.exp(-t * 14) + (t > 0.13 ? 0.75 * Math.exp(-(t - 0.13) * 7) : 0)); if (t > 0.9 || t < 0) this.flash = null; else { _w.setRGB(0.5, 0.56, 0.68).multiplyScalar(k * 0.5); p.hor.add(_w); p.zen.add(_g.copy(_w).multiplyScalar(0.7)); p.amb.add(_g.copy(_w).multiplyScalar(0.8)); } }
    this.fogColor.copy(p.hor).lerp(p.zen, 0.22);

    this.lampFactor = Math.max(smoothstep(0.1, -0.02, this.sunDir.y), this.rain * 0.6);
  }
}
