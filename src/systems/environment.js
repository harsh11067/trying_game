// Time of day, seasons and weather. Everything visual reads from here each frame.
import * as THREE from 'three';
import { clamp, smoothstep, lerp, mulberry32 } from '../core/noise.js';

export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
const DAY_SECONDS = 22 * 60;          // a full day takes 22 real minutes
const DAYS_PER_SEASON = 3;

const C = (hex) => new THREE.Color(hex);
// Sky palettes keyed by sun height (sin of elevation).
const SKY_KEYS = [
  { e: -0.35, zen: C('#070c22'), hor: C('#1b2446'), sun: C('#8fa2e0'), amb: C('#2a3868'), glow: C('#000000') },
  { e: -0.14, zen: C('#111840'), hor: C('#34386a'), sun: C('#9aa2e0'), amb: C('#344078'), glow: C('#20152a') },
  { e: -0.04, zen: C('#2a2a68'), hor: C('#b46d86'), sun: C('#ff7f6a'), amb: C('#56619a'), glow: C('#ff6b5a') },
  { e: 0.03, zen: C('#4b4b98'), hor: C('#f39a7d'), sun: C('#ff9257'), amb: C('#9c93b4'), glow: C('#ff8a4a') },
  { e: 0.12, zen: C('#5f78c4'), hor: C('#f6c09a'), sun: C('#ffc78a'), amb: C('#b8a8c0'), glow: C('#ffb070') },
  { e: 0.30, zen: C('#4a86d4'), hor: C('#c9dcef'), sun: C('#fff0d6'), amb: C('#a9bdd6'), glow: C('#fff0c0') },
  { e: 0.80, zen: C('#3b78d0'), hor: C('#b9d6f0'), sun: C('#fff7ea'), amb: C('#b0c6e0'), glow: C('#fff8e0') },
];

function samplePalette(e, out) {
  let a = SKY_KEYS[0], b = SKY_KEYS[SKY_KEYS.length - 1];
  for (let i = 0; i < SKY_KEYS.length - 1; i++) {
    if (e >= SKY_KEYS[i].e && e <= SKY_KEYS[i + 1].e) { a = SKY_KEYS[i]; b = SKY_KEYS[i + 1]; break; }
  }
  if (e < SKY_KEYS[0].e) b = a;
  const t = b === a ? 0 : smoothstep(0, 1, (e - a.e) / (b.e - a.e));
  for (const k of ['zen', 'hor', 'sun', 'amb', 'glow']) out[k].copy(a[k]).lerp(b[k], t);
}

// Season colour sets used by grass, foliage and ground.
export const SEASON_COLORS = [
  { grassA: C('#3a6427'), grassB: C('#8db455'), ground: C('#55753a'), leaf: C('#f7a9bd'), leaf2: C('#ffe3e8'), fruitTree: C('#f8bccb'), pine: C('#24402c'), petal: C('#ffc2d6') },
  { grassA: C('#355f24'), grassB: C('#86b04a'), ground: C('#4b6e30'), leaf: C('#3d6b2c'), leaf2: C('#78a346'), fruitTree: C('#4e8135'), pine: C('#1f3b27'), petal: C('#b4dc7a') },
  { grassA: C('#6b6a2c'), grassB: C('#c9a24e'), ground: C('#7a6a36'), leaf: C('#d9762e'), leaf2: C('#f2b648'), fruitTree: C('#d68a36'), pine: C('#2b3f29'), petal: C('#e88a3a') },
  { grassA: C('#6d7563'), grassB: C('#b9bfae'), ground: C('#8b8f86'), leaf: C('#e8eef2'), leaf2: C('#ffffff'), fruitTree: C('#e6ecef'), pine: C('#2c3b33'), petal: C('#ffffff') },
];

export class Environment {
  constructor() {
    this.hour = 18.95;                 // start in golden hour, like the picture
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

    // --- sun path: rises east (+x) around 6:30, sets west around 19:30, arcs over the south
    const a = ((this.hour - 6.5) / 13) * Math.PI;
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

    // --- palette
    samplePalette(this.sunDir.y, this.pal);
    // storm greys
    const grey = new THREE.Color('#7d8794');
    const rainMix = this.rain * 0.75;
    this.pal.zen.lerp(grey.clone().multiplyScalar(0.55 + 0.45 * clamp(this.sunDir.y * 3 + 0.4, 0, 1)), rainMix);
    this.pal.hor.lerp(grey.clone().multiplyScalar(0.6 + 0.5 * clamp(this.sunDir.y * 3 + 0.4, 0, 1)), rainMix);
    this.pal.sun.lerp(grey, rainMix * 0.6);
    this.pal.glow.multiplyScalar(1 - rainMix);
    this.fogColor.copy(this.pal.hor).lerp(this.pal.zen, 0.18);

    this.nightFactor = smoothstep(0.02, -0.18, this.sunDir.y);
    this.lampFactor = Math.max(smoothstep(0.1, -0.02, this.sunDir.y), this.rain * 0.6);
  }
}
