import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { Environment } from './systems/environment.js';
import { Sky } from './world/sky.js';
import { Terrain } from './world/terrain.js';
import { Lake } from './world/water.js';
import { Mountains } from './world/mountains.js';
import { START, BLOSSOM_TREES } from './world/layout.js';
import { Grass } from './world/grass.js';
import { Flora } from './world/flora.js';
import { Props } from './world/props.js';
import { Forest } from './world/forest.js';
import { makeBlossomTree, treeUniforms } from './world/trees.js';
import { Colliders } from './core/colliders.js';
import { Treehouse } from './world/treehouse.js';
import { Factory } from './world/factory.js';
import { Lighthouse } from './world/lighthouse.js';
import { Khata } from './world/khata.js';
import { loadLayers } from './world/layers.js';
import { Shoal } from './sim/shoal.js';
import { Nature } from './world/nature.js';
import { Boats } from './systems/boat.js';
import { CedarWood } from './world/cedarwood.js';
import { Shore } from './world/shore.js';
import { Ships } from './world/ships.js';
import { Trail } from './world/trail.js';
import { Village } from './world/village.js';
import { Orchard } from './world/orchard.js';
import { ShoreTree } from './world/shoretree.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { Input, CameraRig, Player } from './actors/player.js';
import { Birds } from './actors/birds.js';
import { Animals } from './actors/animals.js';
import { Hummingbirds } from './actors/hummingbirds.js';
import { Heron } from './actors/heron.js';
import { FallingBits, Rain, Smoke, Fireflies } from './systems/particles.js';
import { Audio } from './systems/audio.js';
import { loadBank } from './systems/soundbank.js';
import { initPanels } from './ui/panels.js';
import { FarCull } from './systems/farcull.js';
import { camFade } from './world/camfade.js';
import { Moves } from './systems/moves.js';
import { AtmospherePass } from './systems/atmosphere.js';
import { DofPass } from './systems/dof.js';
import { CharacterRig } from './actors/rig.js';
import { Activities } from './systems/activities.js';
import { Butterflies, FishJumps } from './systems/life.js';
import { lakeDist, forestDensity, coastDist, TREEHOUSE, LAKE, ORCHARD, CEDAR_WOOD } from './world/layout.js';
import { mulberry32 } from './core/noise.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
// the picture's quality is settled once and remembered (see adaptQuality); the first visit starts at 1:1 CSS pixels
const Q_KEY = 'yugure-quality-v1';
const savedQ = (() => { try { return params.has('fixed') || params.has('pr') ? null : JSON.parse(localStorage.getItem(Q_KEY) || 'null'); } catch (e) { return null; } })();
const maxPR = Math.min(window.devicePixelRatio, params.has('pr') ? parseFloat(params.get('pr')) : 1.25);
renderer.setPixelRatio(params.has('pr') ? maxPR : Math.min(maxPR, savedQ?.pr ?? 1));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.matrixWorldAutoUpdate = false;   // updated once a frame in frame(): the reflection and the view both draw it
const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 9000);
scene.fog = new THREE.FogExp2(0xffffff, 0.00055);

const env = new Environment();
if (params.has('hour')) env.hour = parseFloat(params.get('hour'));
if (params.has('season')) { env.season = parseInt(params.get('season')); env.seasonBlend = env.season; }
if (params.has('rain')) { env.forcedWeather = 'rain'; env.rain = 0.9; }
env.update(0);

// ---------------------------------------------------------------- lights
const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const SH = 60;
Object.assign(sun.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 1, far: 600 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.6;
sun.shadow.radius = 3;
sun.shadow.camera.layers.enable(1);   // tree shadow stand-ins live on layer 1
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xffffff, 0x334422, 1.0);
scene.add(hemi);

// ---------------------------------------------------------------- world
const loadMsg = document.getElementById('ld-msg');
const loadFill = document.getElementById('ld-fill');
const step = async (msg, pct) => { loadMsg.textContent = msg; loadFill.style.width = pct + '%'; await new Promise((r) => setTimeout(r, 16)); };

const app = { renderer, scene, camera, env, sun, hemi, params, updaters: [], mode: 'title', shadeEye: 0 };
const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const input = new Input(canvas);
// the sound bank renders in a worker while the title screen is up
const audio = new Audio(loadBank());
app.audio = audio; app.input = input;
window.__app = app;

async function build() {
  await step('painting the sky…', 5);
  app.sky = new Sky(scene);
  await step('raising the hills…', 12);
  loadLayers();
  app.terrain = new Terrain(scene, env);
  app.mountains = new Mountains(scene);
  await step('filling the lake…', 30);
  app.lake = new Lake(scene, renderer, app.terrain);
  app.colliders = new Colliders();
  await step('planting the forest…', 45);
  app.forest = new Forest(scene, app.terrain, env, app.colliders, renderer, app.mountains.uniforms);
  if (!params.has('nocanopy')) app.terrain.stampCanopy(app.forest.treeSpots.filter((t) => !t.far));   // ?nocanopy: compare without
  // the lake reflects coarser copies of the land: same look in the rippled mirror, a fraction of the cost
  app.lake.onReflect = (on) => {
    if (on) app.forest.beginReflection(); else app.forest.endReflection();
    app.terrain.reflect(on); app.mountains.reflect(on);
  };
  await step('growing the meadow…', 60);
  app.grass = new Grass(scene, app.terrain, env);
  app.grass.camera = camera;
  // tall plumes in the wild patches, reeds around the lake, ferns under the trees
  app.flora = new Flora(scene, app.terrain, app.grass);
  app.grass.flora = app.flora;
  if (params.has('grass')) app.grass.setDensity(parseFloat(params.get('grass')));
  app.lake.hiddenDuringReflection.push(...app.grass.layers, app.grass.flowers, app.flora.plumes, app.flora.ferns);
  await step('building the treehouse…', 66);
  app.lanternSpots = [];
  app.treehouse = new Treehouse(scene, app.terrain, app.colliders, app.lanternSpots);
  app.village = new Village(scene, app.terrain, app.colliders, app.lanternSpots);
  // the room inside the treehouse: furniture modelled in Unreal Engine (work/unreal/), loaded as one glTF
  await app.treehouse.loadInterior(loader).catch((e) => console.warn('treehouse interior did not load', e));
  app.treehouse.onDoor = (open) => { if (open) audio.door(); };
  // the lantern works (Unreal) with its yard props (Blender), and the ridge trail with the lookout on its summit
  app.factory = new Factory(scene, app.terrain, app.colliders);
  app.trail = new Trail(scene, app.terrain, app.colliders);
  // the lighthouse on the western headland (Blender) with the keeper's room furnished in Unreal
  app.lighthouse = new Lighthouse(scene, app.terrain, app.colliders);
  // grandma's house on the lake's north shore
  app.khata = new Khata(scene, app.terrain, app.colliders);
  app.khata.onDoor = (open) => { if (open) audio.door(); };
  // the old cedar wood the path to it runs through
  app.cedar = new CedarWood(scene, app.terrain, app.colliders, env);
  // the island's edge: rocks, stacks, driftwood, the cove's boat and net, gulls
  app.shore = new Shore(scene, app.terrain, app.colliders);
  // ships passing in the open sea to the south (Unreal), seen from the lighthouse gallery and its telescope
  app.ships = new Ships(scene, app.lake);
  await Promise.all([
    app.lighthouse.load(loader).catch((e) => console.warn('lighthouse did not load', e)),
    app.khata.load(loader).catch((e) => console.warn('grandma’s house did not load', e)),
    app.factory.load(loader).catch((e) => console.warn('lantern works did not load', e)),
    app.trail.load(loader).catch((e) => console.warn('ridge trail did not load', e)),
    app.ships.load(loader).catch((e) => console.warn('ships did not load', e)),
  ]);
  app.updaters.push((dt) => app.ships.update(dt, env, camera));
  app.lanternSpots.push(...(app.factory.yardLanterns || []), ...app.trail.lanternSpots);
  app.lampLights = [];
  const LAMP_COL = new THREE.Color('#ffad5e');
  app.LAMP_COL = LAMP_COL;
  for (let i = 0; i < 6; i++) {
    const l = new THREE.PointLight('#ffad5e', 0, 16, 1.6);
    scene.add(l); app.lampLights.push(l);
  }
  await step('blossoming…', 70);
  app.blossoms = [];
  BLOSSOM_TREES.forEach((b, i) => {
    const t = makeBlossomTree(100 + i, { trunkLen: 3.0 * b.s, trunkRad: 0.3 * b.s, cardSize: 2.0 * b.s, cardSpread: 1.1 * b.s, lenRatio: 0.74 });
    t.group.position.set(b.x, app.terrain.height(b.x, b.z), b.z);
    t.group.scale.setScalar(1.25 * b.s);
    scene.add(t.group);
    app.colliders.addCircle(b.x, b.z, 0.5 * b.s, 'tree');
    app.blossoms.push(t);
  });
  app.orchard = new Orchard(scene, app.terrain, app.colliders);
  app.orchard.onLand = (f) => { if (f.pos.distanceTo(camera.position) < 30) audio.thud(); };
  app.shoreTree = new ShoreTree(scene, app.terrain, app.colliders);

  await step('waking the wanderer…', 78);
  app.player = new Player(scene, app.terrain, app.colliders, app.lake);
  // the user's cowboy: Mixamo's rig of him with his motion clips (cowboy_anim.glb), dressed in the
  // textured materials of cowboy.glb; the procedural motion drives him between clips.
  // ?norig = old procedural body, ?rig=url = another rig (procedural motion only)
  if (!params.has('norig')) {
    app.rig = params.has('rig')
      ? new CharacterRig(scene, loader, app.player.w, params.get('rig'), { keepHat: true, player: app.player })
      : new CharacterRig(scene, loader, app.player.w, import.meta.env.BASE_URL + 'models/cowboy_anim.glb', { look: import.meta.env.BASE_URL + 'models/cowboy.glb', player: app.player, terrain: app.terrain, height: 1.83 });
    app.rig.ready.then(() => {
      if (!app.rig.has('swim')) return;
      app.player.canSwim = true;
      app.player.swimY = 1.34 * app.rig.model.scale.x * 100;   // the swim clip's waterline: ~134 cm up the rig (back just under the surface)
    });
  }
  app.player.onStep = (kind, sp) => audio.step(kind, sp);
  app.playerPos = app.player.pos;
  app.cam = new CameraRig(camera, app.terrain, app.colliders);
  app.cam.yaw = app.player.yaw + Math.PI;
  app.cam.target.copy(app.player.pos);

  await step('calling the animals home…', 84);
  // perches for robins: lantern caps, fence-side posts, the dock, limbs, the treehouse rail
  const perches = [];
  for (const l of app.lanternSpots) perches.push({ pos: l.clone().add(new THREE.Vector3(0, 0.6, 0)) });
  for (const p of [...app.treehouse.perches, ...app.shoreTree.perches]) perches.push({ pos: p.clone() });
  for (const t of app.orchard.trees) { const tip = t.obj.tips[3]; if (tip) perches.push({ pos: tip.p.clone().multiplyScalar(1.15).add(t.pos) }); }
  app.birdPerches = perches;
  app.birds = new Birds(scene, loader, app.terrain, perches);
  app.birds.onFlap = (p) => { if (p.distanceTo(camera.position) < 25) audio.flap(); };
  app.birds.onSkim = (x, z) => app.lake?.addRipple(x, z, 0.35);   // swallows dipping to drink at dusk
  app.animals = new Animals(scene, loader, app.terrain, app.colliders);
  // a grey heron wading the shallows (modelled & rigged in Blender)
  app.heron = new Heron(scene, loader, app.terrain);
  app.heron.onStrike = (p) => { app.lake.addRipple(p.x, p.z, 0.8); if (p.distanceTo(camera.position) < 40) audio.plop(); };
  app.heron.onTakeOff = (p) => { app.lake.addRipple(p.x, p.z, 1.2); if (p.distanceTo(camera.position) < 45) { audio.flap(); setTimeout(() => audio.flap(), 380); } };
  app.heron.onLand = (p) => app.lake.addRipple(p.x, p.z, 0.7);
  // set pieces prepared in Blender: the old barn by the western pasture
  app.props = new Props(scene, loader, app.terrain, app.colliders);
  await Promise.all([app.birds.ready, app.animals.ready, app.heron.ready, app.props.ready, app.rig?.ready]);
  // small props never show in the lake's mirror: skip them in the reflection pass
  app.lake.hiddenDuringReflection.push(...[app.props.camp, app.props.bucket, ...(app.props.flowerMeshes || [])].filter(Boolean));
  // The reflection keeps to the big shapes: hills, forest, mountains, sky, the lighthouse, the cabins and the dock, the
  // sea stacks, him. Things inland or small were drawn a second time there for nothing (400 draws by the lighthouse).
  app.lake.hiddenDuringReflection.push(app.cedar?.group, app.factory?.root, app.trail?.group, app.props?.group, app.treehouse?.root,
    ...app.orchard.trees.map((t) => t.group), ...app.blossoms.map((b) => b.group),
    () => app.animals?.list.map((a) => a.holder) ?? [], () => app.lighthouse?.far ?? [], app.khata?.inner);
  app.boats = new Boats(app, scene);
  app.nature = await loader.loadAsync(import.meta.env.BASE_URL + 'models/nature.glb').then((g) => new Nature(app, scene, g)).catch((e) => { console.warn('scanned rocks and plants did not load', e); return null; });
  app.lake.hiddenDuringReflection.push(...(app.nature?.pools.flatMap((p) => p.meshes) || []));
  // small far things drop out of every pass (farcull.js)
  app.farCull = new FarCull();
  app.farCull.add(app.factory?.root, app.trail?.group, app.props?.group, app.village?.root, app.cedar?.group, app.treehouse?.root,
    app.lighthouse?.root, app.khata?.root, app.shore?.group, ...app.orchard.trees.map((t) => t.group), ...app.blossoms.map((b) => b.group),
    () => app.animals?.list.map((a) => a.holder) ?? []);

  await step('scattering petals…', 92);
  app.particles = new FallingBits(scene, app.terrain);
  app.rain = new Rain(scene);
  app.rain.setShelter(app.treehouse.shelter);
  app.particles.covered = (x, y, z) => app.treehouse.covered(x, y, z) || app.lighthouse.covered(x, y, z) || app.khata.covered(x, y, z);
  app.factory.chimney.dynamic = true; app.trail.smoke.dynamic = true;     // these two come and go
  app.smoke = new Smoke(scene, [...app.village.chimneys, app.treehouse.chimney, app.factory.chimney, app.trail.smoke, app.lighthouse.chimney, app.khata.chimney, app.ships.smoke]);
  const rnd = mulberry32(9);
  const ff = [];
  for (let i = 0; i < 260; i++) {
    // fireflies over the meadow near the treehouse, the orchard and along the lake shore
    const zone = rnd();
    let x, z;
    if (zone < 0.4) { x = TREEHOUSE.x + (rnd() - 0.5) * 90; z = TREEHOUSE.z + (rnd() - 0.5) * 70; }
    else if (zone < 0.7) { const o = ORCHARD[Math.floor(rnd() * ORCHARD.length)]; x = o.x + (rnd() - 0.5) * 20; z = o.z + (rnd() - 0.5) * 20; }
    else { const a = rnd() * Math.PI * 2; x = LAKE.x + Math.cos(a) * LAKE.rx * (1.05 + rnd() * 0.12); z = LAKE.z + Math.sin(a) * LAKE.rz * (1.05 + rnd() * 0.15); }
    ff.push(new THREE.Vector3(x, app.terrain.height(x, z) + 0.6 + rnd() * 1.6, z));
  }
  app.fireflies = new Fireflies(scene, ff);
  app.petalEmitters = [
    ...app.blossoms.map((b) => ({ pos: b.group.position.clone().add(new THREE.Vector3(0, 4 * b.group.scale.x, 0)), r: 3 * b.group.scale.x, h: 2 })),
    ...app.orchard.trees.map((t) => ({ pos: t.pos.clone().add(new THREE.Vector3(0, 2.4, 0)), r: 1.8, h: 1 })),
    { pos: new THREE.Vector3(TREEHOUSE.x, app.treehouse.ground + 12, TREEHOUSE.z), r: 8, h: 6 },
    { pos: app.shoreTree.center.clone(), r: 3, h: 2 },
  ];
  app.butterflies = new Butterflies(scene, app.terrain);
  app.fishJumps = new FishJumps(scene, app.lake, audio);
  app.shoal = new Shoal(app, scene); app.lake.hiddenDuringReflection.push(app.shoal.mesh);
  app.lake.hiddenDuringReflection.push(app.particles.mesh, app.rain.mesh, app.butterflies.mesh, app.forest.bushes);
  app.birds.ready?.then(() => app.lake.hiddenDuringReflection.push(...app.birds.robins.map((r) => r.holder)));
  // hummingbirds work the blossom and orchard crowns in spring and summer
  app.hummers = new Hummingbirds(scene, loader, app.petalEmitters.slice(0, app.blossoms.length + app.orchard.trees.length));
  app.hummers.ready.then(() => app.lake.hiddenDuringReflection.push(...app.hummers.holders));
  const camRight = new THREE.Vector3();
  app.animals.onMoo = (a, d) => {
    camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
    const dir = a.pos.clone().sub(camera.position).normalize();
    audio.moo(camRight.dot(dir) * 0.8, 0.07 * Math.max(0.1, 1 - d / 70));
  };
  // soft hoof falls from the cows and the horse when you are close
  app.animals.onHoof = (a, p, front) => {
    const d = p.distanceTo(camera.position);
    if (d > 22 || audio.muted) return;
    camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
    const pan = camRight.dot(p.clone().sub(camera.position).normalize()) * 0.8;
    audio.fx?.('dirt', { vol: 0.16 * (1 - d / 22) * (front ? 1 : 0.8), rate: a.sp === 'horse' ? 0.75 : 0.62, pan });
  };
  app.colliders.settle((x, z) => app.terrain.height(x, z));
  app.activities = new Activities(app);
  app.moves = new Moves(app);
  singlePassGlass();
}
// three draws a transparent double-sided material twice (back faces, then front), flagging it for an update in
// between, which sends it through the whole shader look-up twice per object per frame. For thin glass and
// additive glows the order makes no visible difference: one pass.
function singlePassGlass() {
  scene.traverse((o) => { for (const m of [].concat(o.material || [])) if (m.transparent && m.side === THREE.DoubleSide) m.forceSinglePass = true; });
}

// ---------------------------------------------------------------- save / load
const SAVE_KEY = 'yugure-save-v1';
const debugRun = ['at', 'hour', 'season', 'act', 'cam', 'rain', 'frames'].some((k) => params.has(k));
function saveGame() {
  if (debugRun || app.mode !== 'play' || app.activities.active) return;
  const p = app.player;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      hour: env.hour, day: env.day, season: env.season, journal: app.activities.journal,
      pos: [p.pos.x, p.pos.y, p.pos.z], yaw: p.yaw,
    }));
  } catch (e) { /* private mode */ }
}
function loadGame() {
  if (debugRun) return false;
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (!s) return false;
    env.hour = s.hour; env.day = s.day; env.season = s.season; env.seasonBlend = s.season;
    Object.assign(app.activities.journal, s.journal); app.activities.renderJournal();
    app.player.pos.set(...s.pos); app.player.yaw = s.yaw;
    app.cam.yaw = s.yaw + Math.PI; app.cam.target.copy(app.player.pos);
    env.update(0);
    return true;
  } catch (e) { return false; }
}

// ---------------------------------------------------------------- post
const rt = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, { type: THREE.HalfFloatType, samples: 4 });
// depth is kept so the atmosphere pass can rebuild world positions (each ping-pong target gets its own copy)
rt.depthTexture = new THREE.DepthTexture(window.innerWidth, window.innerHeight);
const composer = new EffectComposer(renderer, rt);
composer.setPixelRatio(renderer.getPixelRatio());
composer.addPass(new RenderPass(scene, camera));
const atmos = new AtmospherePass(camera, sun);
atmos.enabled = !params.has('noatmos');
composer.addPass(atmos);
// depth of field for the activity shots (fishing, sitting, lying in the grass)
const dof = new DofPass(camera, atmos);
composer.addPass(dof);
let dofAmt = 0;
const _dofFocus = new THREE.Vector3();
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth / 2, window.innerHeight / 2), 0.32, 0.65, 0.92);
composer.addPass(bloom);
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uWarm: { value: 0.5 }, uVig: { value: 0.32 }, uRain: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uTime, uWarm, uVig, uRain; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      // gentle split tone: warm highlights, cool-violet shadows
      float l = dot(c.rgb, vec3(0.299,0.587,0.114));
      vec3 warm = vec3(1.05, 0.98, 0.9), cool = vec3(0.92, 0.95, 1.08);
      c.rgb *= mix(cool, warm, smoothstep(0.05, 0.6, l)) * (1.0 - uWarm*0.0) ;
      c.rgb = mix(c.rgb, vec3(l), uRain * 0.18);
      // vignette
      vec2 d = vUv - 0.5; float v = 1.0 - dot(d, d) * uVig * 2.2;
      c.rgb *= v;
      // fine film grain
      c.rgb += (h(vUv * 1000.0 + uTime) - 0.5) * 0.012;
      gl_FragColor = c;
    }`,
});
composer.addPass(grade);
composer.addPass(new OutputPass());

// ---------------------------------------------------------------- frame
const clock = new THREE.Timer();
const tmpV = new THREE.Vector3();
const MOON_COL = new THREE.Color('#9fb0ff');
const lampOrder = [];

function updateLighting(dt = 0) {
  const p = env.pal;
  const day = Math.max(0, env.sunDir.y);
  const night = env.nightFactor;
  // the sun (or moon at night) drives the key light
  const lightDir = night > 0.5 ? env.moonDir : env.sunDir;
  const focus = app.focus || camera.position;
  // snap shadow camera to texels to avoid shimmering
  const texel = (SH * 2) / sun.shadow.mapSize.x;
  const fx = Math.round(focus.x / texel) * texel, fz = Math.round(focus.z / texel) * texel;
  sun.target.position.set(fx, focus.y, fz);
  sun.position.copy(sun.target.position).addScaledVector(lightDir, 300);
  const sunI = THREE.MathUtils.smoothstep(env.sunDir.y, -0.04, 0.12) * (2.6 + day * 1.2) * (1 - env.rain * 0.7);
  const moonI = night * 1.15 * (1 - env.rain * 0.6);
  sun.intensity = Math.max(sunI, moonI);
  sun.color.copy(night > 0.5 ? MOON_COL : p.sun);
  hemi.color.copy(p.amb).lerp(p.zen, 0.3);
  hemi.groundColor.copy(env.seasonCols.ground).multiplyScalar(0.35 + 0.45 * day * (1 - env.snowCover)).lerp(p.amb, 0.3);   // sunlit ground throws light back up into the shade
  hemi.intensity = (1.05 + day * 1.15 + night * 1.0 - env.rain * 0.15) * (1 - 0.4 * Math.max(app.treehouse?.insideW || 0, 0.6 * (app.factory?.insideW || 0), 0.85 * (app.lighthouse?.insideW || 0), 0.8 * (app.khata?.insideW || 0)));   // under a roof the sky light is mostly shut out
  scene.fog.color.copy(env.fogColor);
  scene.fog.density = 0.00042 + env.rain * 0.0011 + night * 0.0001;
  // the eye opens under the trees: how much crown stands over the camera, followed over a second or so
  let crown = 0;
  for (const c of app.colliders?.near(camera.position.x, camera.position.z) || []) if (c.tag === 'tree' && c.w) crown += Math.max(0, 1 - Math.hypot(c.x - camera.position.x, c.z - camera.position.z) / (0.55 * c.w));
  const kh = app.khata, porch = kh?.model && kh.onDeck(...kh.local(app.player.pos)) && Math.abs(app.player.pos.y - kh.spots.terrace.y) < 0.6 ? 0.9 : 0;      // and under the thatch of the terrace
  app.shadeEye += (Math.max(Math.min(1, crown * 1.6), porch) * day - app.shadeEye) * (app.debugCam ? 1 : 1 - Math.exp(-dt * 1.1));
  renderer.toneMappingExposure = (1.0 + night * 0.55 + env.rain * 0.1) * (1 + 0.85 * app.shadeEye) * (1 - 0.38 * env.snowCover * Math.min(1, day * 2.5));   // and narrows on snow
  grade.uniforms.uRain.value = env.rain;
}

let fpsAcc = 0, fpsN = 0, frameCount = 0, uiT = 0;
// Quality, settled once and remembered. Changing the resolution reallocates every render target: the screen
// froze for up to 0.8 s and could flash dark, and the old ladder did that again and again on a busy GPU, then
// swapped even the spruces beside the path for bare cones. Now play only moves the cheap knobs (how many grass
// blades, how far the branch-card spruces reach); the resolution steps only when the frame rate stays really
// low (or high) for a long while. Whatever it settles on is the starting point next time.
let curPR = renderer.getPixelRatio(), prT = 0, prFrames = 0, prTime = 0, qInit = false;
function setPR(pr) {
  curPR = pr;
  renderer.setPixelRatio(pr); composer.setPixelRatio(pr);
  renderer.setSize(window.innerWidth, window.innerHeight); composer.setSize(window.innerWidth, window.innerHeight);
  app.lake?.resize(window.innerWidth, window.innerHeight, pr);
}
const CARD_STEPS = [75, 100, 135];
function saveQuality() {
  try { localStorage.setItem(Q_KEY, JSON.stringify({ pr: curPR, grass: app.grass?.density ?? 1, cards: app.forest?.cardDist ?? 135 })); } catch (e) { /* private mode */ }
}
let qLow = 0, qVeryLow = 0, qHigh = 0, qHold = 0;
function adaptQuality(rawDt) {
  if (params.has('fixed') || params.has('pr')) return;
  if (!qInit) {
    qInit = true;
    if (savedQ) { app.grass?.setDensity(Math.min(1, Math.max(0.55, savedQ.grass ?? 1))); if (app.forest) app.forest.cardDist = CARD_STEPS.includes(savedQ.cards) ? savedQ.cards : 135; }
  }
  if (rawDt > 0.25 || document.hidden) return;   // a hidden tab or a one-off hitch says nothing about the GPU
  prFrames++; prTime += rawDt; prT += rawDt; qHold -= rawDt;
  if (prT < 1.5) return;
  const fps = prFrames / prTime;
  prT = 0; prFrames = 0; prTime = 0;
  qLow = fps < 45 ? qLow + 1 : 0;
  qVeryLow = fps < 36 ? qVeryLow + 1 : 0;
  qHigh = fps > 57 ? qHigh + 1 : 0;
  const grass = app.grass?.density ?? 1, cards = app.forest?.cardDist ?? 135, ci = CARD_STEPS.indexOf(cards);
  let changed = false;
  if (qLow >= 2 && qHold <= 0) {
    qLow = 0;
    if (grass > 0.56) { app.grass.setDensity(Math.max(0.55, +(grass - 0.15).toFixed(2))); changed = true; }
    else if (ci > 0) { app.forest.cardDist = CARD_STEPS[ci - 1]; changed = true; }
    else if (qVeryLow >= 4 && curPR > 0.8) { qVeryLow = 0; setPR(Math.max(0.8, +(curPR - 0.1).toFixed(2))); changed = true; }
    if (changed) qHold = 4;
  } else if (qHigh >= 5 && qHold <= 0) {
    const longHigh = qHigh >= 12;                 // 18 s above 57 fps before paying for a resolution change
    if (ci < CARD_STEPS.length - 1 || grass < 1 || longHigh) qHigh = 0;
    if (ci >= 0 && ci < CARD_STEPS.length - 1) { app.forest.cardDist = CARD_STEPS[ci + 1]; changed = true; }
    else if (grass < 1) { app.grass.setDensity(Math.min(1, +(grass + 0.15).toFixed(2))); changed = true; }
    else if (curPR < maxPR && longHigh) { setPR(Math.min(maxPR, +(curPR + 0.1).toFixed(2))); changed = true; }
    if (changed) qHold = 20;
  }
  if (changed) saveQuality();
}
const maxFrames = params.has('frames') ? parseInt(params.get('frames')) : 0;
const fpsEl = params.has('fps') ? Object.assign(document.body.appendChild(document.createElement('div')), { id: 'fps-meter' }) : null;
if (fpsEl) renderer.info.autoReset = false;   // count every pass of a frame (reflection, shadows, post), not just the last
const ui = {
  hud: document.getElementById('hud'), title: document.getElementById('title'), time: document.getElementById('clock-time'),
  season: document.getElementById('clock-season'), weather: document.getElementById('clock-weather'), help: document.getElementById('help'),
  fade: document.getElementById('fade'),
};
let panels = null;   // About (B) and Music & sound (P), see src/ui/panels.js
const titleT0 = { t: 0 };

function handleKeys(dt) {
  if (app.mode !== 'play') return;
  if (input.hit('r')) { env.toggleRain(); app.activities.toast(env.forcedWeather === 'rain' ? 'Clouds roll in over the peaks…' : 'The sky begins to clear.', 3); }
  if (input.hit('y')) { env.nextSeason(); app.activities.toast(`${env.seasonName} comes to the valley.`, 3); }
  if (input.hit('m')) { audio.toggleMute(); app.activities.toast(audio.muted ? 'Sound off' : 'Sound on', 1.5); }
  if (input.hit('h')) ui.help.classList.toggle('hidden');
  if (input.hit('b')) panels?.about.toggle();
  if (input.hit('p')) panels?.music.toggle();
  if (input.hit('n')) panels?.map.toggle();
  if (input.hit('i') && app.mode === 'play') app.activities.goHome();
  if (!app.activities.active?.relax) env.timeScale = input.down('t') ? 70 : (panels?.settings.timeSpeed ?? 1);
}

function audioContext() {
  const p = app.player.pos;
  const ld = lakeDist(p.x, p.z);
  const metres = app.player.surface === 'dock' ? 0 : Math.max(0, (ld - 1) * 60);
  return {
    lakeDist: metres,
    seaDist: app.player.swimming && app.lake?.isSea?.(p.x, p.z) ? 0 : Math.max(0, coastDist(p.x, p.z)) + Math.max(0, p.y - 8) * 0.6,
    treeNear: Math.min(1, forestDensity(p.x, p.z) * 1.5 + (Math.hypot(p.x - TREEHOUSE.x, p.z - TREEHOUSE.z) < 14 ? 0.8 : 0)),
    cedar: Math.max(0, 1 - Math.hypot(p.x - CEDAR_WOOD.x, p.z - CEDAR_WOOD.z) / CEDAR_WOOD.r),
    indoor: Math.max(app.treehouse?.insideW || 0, app.factory?.insideW || 0, app.lighthouse?.insideW || 0, app.khata?.insideW || 0),
    height: Math.max(0, p.y - app.terrain.height(p.x, p.z)),
    resting: app.activities.resting,
    birdBoost: app.activities.active?.resting ? 1.8 : 1,
  };
}

function titleCamera(dt) {
  titleT0.t += dt;
  const t = titleT0.t;
  // a slow drift across the meadow, looking past the treehouse to the lake and the peaks
  const x = 16 + Math.sin(t * 0.03) * 10, z = 158 - t * 0.15;
  const y = app.terrain.height(x, z) + 6 + Math.sin(t * 0.05) * 1.2;
  camera.position.set(x, y, z);
  camera.lookAt(-38 + Math.sin(t * 0.025) * 6, 15, 36);
}

function frame() {
  clock.update(); const rawDt = clock.getDelta();
  if (fpsEl) renderer.info.reset();
  const dt = params.has('fixed') ? (parseFloat(params.get('fixed')) || 1 / 30) : Math.min(rawDt, 0.05);
  if (frameCount > 30) adaptQuality(rawDt);
  env.update(dt);
  handleKeys(dt);
  const player = app.player;

  if (app.mode === 'play') {
    app.activities.update(dt, input);
    app.moves.update(dt, input);
    player.update(dt, input, app.cam.yaw, env.elapsed, app.activities.gaze || {});
    // the first time he swims out of his depth, say how it works
    if (player.swimming && !app.toldSwim && !app.activities.active) { app.toldSwim = true; app.activities.toast('Swimming. WASD to swim, Shift to go faster; head for the shore to climb out.', 4.5); }
    else if (player.swimming) app.toldSwim = true;
    const extra = player.w.mode === 'dangle' || player.w.mode === 'sit' || player.w.mode === 'row' ? -0.45 : 0;
    app.cam.setRoom(app.treehouse.isInside(player.pos) ? app.treehouse : app.factory?.isInside(player.pos) ? app.factory : app.lighthouse?.isInside(player.pos) ? app.lighthouse : app.khata?.isInside(player.pos) ? app.khata : null);
    player.indoors = !!app.cam.room;
    if (!app.debugCam) app.cam.update(dt, input, player.pos, player.yaw, player.w.speed > 0.3, extra);
    // a mouse drag while seated hands the view back to the free camera
    if (app.cam.shot && (Math.abs(input.mdx) + Math.abs(input.mdy) > 2)) app.cam.clearShot();
  } else {
    player.update(dt, input, 0, env.elapsed, {});
    if (!app.debugCam) titleCamera(dt);
  }
  app.focus = app.debugCam ? app.focus : (app.mode === 'play' ? player.pos : camera.position);
  camFade.uFocus.value.copy(app.mode === 'play' ? player.pos : camera.position).y += app.mode === 'play' ? 1.3 : 0;   // trees between lens and him dissolve
  app.farCull?.update(camera.position, dt);

  updateLighting(dt);
  app.sky.update(env, camera);
  app.terrain.update(env);
  app.mountains.update(env);
  app.lake.update(env, dt, scene.fog, app.mode === 'play' && !app.debugCam ? player.pos : camera.position);
  const focus = app.focus;
  app.grass.update(env, focus, player.pos, scene.fog, app.terrain);
  app.forest.update(env, camera);
  app.treehouse.update(env, dt, app.mode === 'play' ? player.pos : null, camera.position);
  app.factory?.update(env, dt, app.mode === 'play' ? player.pos : null, camera.position, audio);
  app.trail?.update(env, dt, app.mode === 'play' ? player.pos : null, audio);
  app.lighthouse?.update(env, dt, app.mode === 'play' ? player.pos : null, camera.position);
  app.boats?.update(dt); app.nature?.update(env, camera.position);
  app.khata?.update(env, dt, app.mode === 'play' ? player.pos : null, camera.position);
  app.cedar?.update(env, dt, camera.position);
  app.shore?.update(env, dt, camera.position);
  app.village.update(env, dt);
  app.orchard.update(dt, env);
  app.birds.update(dt, env, player.pos, player.w.speed);
  app.hummers?.update(dt, env, player.pos, camera.position);
  app.heron?.update(dt, player.pos, player.w.speed, camera.position);
  app.animals.update(dt, env, player, camera.position);
  app.particles.update(dt, env, app.petalEmitters, camera.position);
  {   // rain knows one roof at a time: the nearer of the treehouse and the lighthouse keeper's house
    const sh = [app.treehouse.shelter, app.lighthouse.shelter, app.khata.shelter].reduce((a, b) => (Math.hypot(b.x - camera.position.x, b.z - camera.position.z) < Math.hypot(a.x - camera.position.x, a.z - camera.position.z) ? b : a));
    if (sh !== app.rainShelter) { app.rain.setShelter(sh); app.rainShelter = sh; }
  }
  app.rain.update(env, camera);
  app.smoke.update(dt, env, camera);
  app.fireflies.update(env);
  app.butterflies.update(dt, env, app.mode === 'play' ? player.pos : camera.position);
  app.shoal.update(dt, env);
  app.fishJumps.update(dt, env, app.mode === 'play' ? player.pos : camera.position);
  // give the real point lights to the lanterns closest to us. Inside the treehouse the hanging lantern and
  // the oil lamp on the table always get the first two, day or night (the room is dim with the door shut)
  // In the lantern works the boiler fire and the five hall lamps nearest you take them instead.
  const th = app.treehouse, fa = app.factory, lh = app.lighthouse, kh = app.khata;
  let room = fa && fa.insideW > th.insideW ? fa : th;
  if (lh && lh.insideW > room.insideW) room = lh;
  if (kh && kh.insideW > room.insideW) room = kh;
  const inside = room.insideW;
  let li = 0;
  if (inside > 0.01) {
    const spots = room === th ? th.lampSpots : room === lh || room === kh ? room.spotsFor(focus, app.lampLights.length)
      : [fa.fireSpot, ...fa.lampSpots.slice().sort((a, b) => a.distanceToSquared(focus) - b.distanceToSquared(focus))].slice(0, app.lampLights.length);
    for (const s of spots) {
      const l = app.lampLights[li++];
      l.position.copy(s);
      l.color.copy(s.color || app.LAMP_COL);
      const flick = s.day ? 1 : s.fire ? (s.flick || th.fireFlicker || 1) : 0.94 + 0.06 * Math.sin(env.elapsed * 9 + li * 2.1);
      const lvl = s.day ? Math.max(0, 1 - 1.4 * env.lampFactor) * (1 - env.rain * 0.4) : s.fire ? 1 : 0.55 + 0.7 * env.lampFactor;
      l.intensity = s.indoor * lvl * inside * flick;
    }
  }
  if (env.lampFactor > 0.02) {
    // re-pick the nearest lanterns a few times a second, not every frame
    if (!lampOrder.length || (frameCount & 15) === 0) {
      lampOrder.length = 0;
      for (const p of app.lanternSpots) lampOrder.push(p);
      if (inside <= 0.01) for (const p of th.lampSpots) lampOrder.push(p);
      if (lh?.model) { lampOrder.push(lh.beaconSpot); if (inside <= 0.01) for (const p of lh.lampSpots) lampOrder.push(p); }
      if (kh?.terraceSpot) lampOrder.push(kh.terraceSpot);
      if (kh?.model && inside <= 0.01) for (const p of kh.lampSpots) lampOrder.push(p);
      if (app.trail?.fireSpot.indoor > 0.05) lampOrder.push(app.trail.fireSpot);
      lampOrder.sort((a, b) => a.distanceToSquared(focus) - b.distanceToSquared(focus));
    }
    for (let i = 0; li < app.lampLights.length; i++) {
      const l = app.lampLights[li++], s = lampOrder[i];
      if (!s) { l.intensity = 0; continue; }
      l.position.copy(s); l.color.copy(s.color || app.LAMP_COL);
      l.intensity = env.lampFactor * (s.indoor ? s.indoor * 1.25 : 6) * (s.fire ? (s.flick || th.fireFlicker || 1) : 0.93 + 0.07 * Math.sin(env.elapsed * 8 + i * 3));
    }
  } else while (li < app.lampLights.length) app.lampLights[li++].intensity = 0;
  treeUniforms.uTime.value = env.elapsed;
  treeUniforms.uWind.value = env.wind;
  treeUniforms.uLeafA.value.copy(env.seasonCols.leaf);
  treeUniforms.uLeafB.value.copy(env.seasonCols.leaf2);
  treeUniforms.uLeafy.value = 1 - env.springW - env.snowCover;
  treeUniforms.uBare.value = env.snowCover > 0.5 ? (env.snowCover - 0.5) * 2 : 0;
  treeUniforms.uSnow.value = env.snowCover;
  treeUniforms.uLift.value.copy(env.pal.amb).lerp(env.pal.hor, 0.4).multiplyScalar(0.24 + env.nightFactor * 0.1);
  treeUniforms.uSunV.value.copy(env.sunDir);
  treeUniforms.uSunC.value.copy(env.pal.sun).multiplyScalar(THREE.MathUtils.smoothstep(env.sunDir.y, -0.05, 0.1) * (1 - env.rain * 0.7));
  app.props?.update?.(env);
  for (const u of app.updaters) u(dt);
  if (audio.started) audio.update(dt, env, audioContext());

  uiT -= dt;
  if (uiT <= 0) {
    uiT = 0.25;
    ui.time.textContent = env.clock;
    ui.season.textContent = `${env.seasonName} · day ${env.day + 1}`;
    ui.weather.textContent = env.rain > 0.3 ? (env.snowCover > 0.5 ? 'snowing' : 'raining') : env.cloudCover > 0.6 ? 'overcast' : env.timeScale > 2 * (panels?.settings.timeSpeed ?? 1) ? 'time drifting…' : '';
  }
  input.endFrame();

  grade.uniforms.uTime.value = env.elapsed;
  if (atmos.enabled) { camera.updateMatrixWorld(); atmos.update(env, scene.fog.color); }
  {
    const pl = app.player, want = (params.has('dof') || (app.activities?.active && pl?.shot)) && !params.has('nodof') ? 1 : 0;
    dofAmt += (want - dofAmt) * (1 - Math.exp(-(want ? 1.2 : 3) * dt));
    if (pl) _dofFocus.copy(pl.pos).y += 0.9;
    dof.set(dofAmt * dofAmt * (3 - 2 * dofAmt), pl ? camera.position.distanceTo(_dofFocus) : 5);
  }
  app.rig?.update(dt);
  scene.updateMatrixWorld(); camera.updateMatrixWorld();
  if (!window.__noRender) { app.lake.renderReflection(renderer, scene, camera); composer.render(dt); }
  fpsAcc += rawDt; fpsN++; window.__frames = frameCount;
  if (fpsAcc > 1) {
    window.__fps = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0;
    // ?fps: a small meter for checking a real GPU (frame rate, resolution scale, grass density, draw calls)
    if (fpsEl) fpsEl.textContent = `${window.__fps} fps · res ${curPR.toFixed(2)} · grass ${(app.grass?.density ?? 1).toFixed(2)} · ${renderer.info.render.calls} draws · ${(renderer.info.render.triangles / 1e6).toFixed(1)}M tris`;
  }
  frameCount++;
  if (maxFrames && frameCount >= maxFrames) { window.__still = true; return; }
  requestAnimationFrame(frame);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  app.lake?.resize(window.innerWidth, window.innerHeight, renderer.getPixelRatio());
});

function enterPlay() {
  if (app.mode === 'play') return;
  app.mode = 'play';
  try { audio.start(); } catch (e) { console.warn('audio', e); }
  ui.title.classList.add('hidden');
  ui.hud.classList.remove('hidden');
  app.cam.yaw = app.player.yaw + Math.PI; app.cam.pitch = 0.2;
  app.cam.target.copy(app.player.pos);
  // ease in from the title view
  const look = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).multiplyScalar(60).add(camera.position);
  app.cam.lastShot = { pos: camera.position.clone(), look, fov: 55 };
  app.cam.shotW = 1; app.cam.shot = null;
  const h = env.hour;
  const part = h < 5 || h >= 21 ? 'Night' : h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : 'Evening';
  setTimeout(() => app.activities.toast(resumed ? `Welcome back. ${env.seasonName}, day ${env.day + 1}.` : `${part} in the valley. The treehouse is just behind you.`, 5), 1800);
  canvas.focus();
}

await build();
const resumed = loadGame();
setInterval(saveGame, 20000);
addEventListener('beforeunload', saveGame);
await step('ready', 100);
// About (B) with credits, Music & sound (P) with the player's own Spotify / YouTube Music
panels = initPanels(app);
app.panels = panels;
document.getElementById('enter').onclick = enterPlay;
// debug camera from URL: ?cam=x,y,z,tx,ty,tz
if (params.has('cam')) {
  const v = params.get('cam').split(',').map(Number);
  const rel = params.has('rel');
  const gy = rel ? app.terrain.height(v[0], v[2]) : 0, ty = rel ? app.terrain.height(v[3], v[5]) : 0;
  camera.position.set(v[0], v[1] + gy, v[2]); camera.lookAt(v[3], v[4] + ty, v[5]);
  app.focus = camera.position.clone();
  app.debugCam = true;
}
// compile every shader now (rain, snow, lanterns, far forest…) so nothing hitches when it first appears
async function prewarm() {
  const hidden = [];
  scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
  // compile for the target the scene really draws into (the composer's linear buffer, tone-mapped later by the
  // output pass): compiled for the screen, every shader would come out in a screen-only variant never used
  try {
    loadMsg.textContent = 'Warming up the valley…';
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(rt);
    const done = renderer.compileAsync(scene, camera);      // the programs are chosen now, compiled in the background
    renderer.setRenderTarget(prev);
    await done;
  } catch (e) { console.warn('prewarm', e); }
  // upload every texture now, not the first time its object comes into view (a stall of a few hundred ms each
  // time: walking up to the lighthouse, stepping into the treehouse); in small batches so the page stays alive
  try {
    const texs = new Set();
    const grab = (v) => { if (v && v.isTexture && !v.isRenderTargetTexture && v.image) texs.add(v); };
    scene.traverse((o) => {
      for (const m of [].concat(o.material || [])) {
        for (const k in m) grab(m[k]);
        if (m.uniforms) for (const k in m.uniforms) grab(m.uniforms[k]?.value);
      }
    });
    let n = 0;
    for (const t of texs) { renderer.initTexture(t); if (++n % 6 === 0) await new Promise((r) => setTimeout(r, 0)); }
  } catch (e) { console.warn('texture upload', e); }
  singlePassGlass();   // models that arrived since the build
  for (const o of hidden) o.visible = false;
}
if (!params.has('noprewarm')) await prewarm();
document.getElementById('loading').classList.add('hidden');
if (params.has('clean')) document.body.classList.add('clean');
if (params.has('play')) { enterPlay(); } else ui.title.classList.remove('hidden');
// debug: ?at=x,z,yaw places the wanderer; ?act=bench|branch|shore|fish|sleep starts an activity
if (params.has('at')) {
  const [x, z, yaw] = params.get('at').split(',').map(Number);
  app.player.pos.set(x, app.terrain.height(x, z), z); app.player.yaw = yaw || 0;
  app.cam.yaw = app.player.yaw + Math.PI; app.cam.target.copy(app.player.pos);
}
// debug: ?room=lx,lz,face puts him inside the treehouse (house-local metres, facing in degrees from the front)
if (params.has('room')) {
  const [lx, lz, f = 0] = params.get('room').split(',').map(Number), th = app.treehouse;
  app.player.pos.copy(th.toWorld(lx, 4.4, lz)); app.player.yaw = th.yaw + f * Math.PI / 180;
  app.cam.yaw = app.player.yaw + Math.PI; app.cam.target.copy(app.player.pos);
}
if (params.has('camyaw')) app.cam.yaw = parseFloat(params.get('camyaw'));
if (params.has('walk')) input.keys.add('w');   // debug: hold W (renders of the walk)
if (params.has('run')) { input.keys.add('w'); input.keys.add('shift'); }
if (params.has('debugapp')) { window.__app = app; app.THREE = THREE; window.__frame = () => frame(); window.__post = { composer, rt, atmos, dof, bloom, grade, setPR }; }   // debug: tests inspect state, step frames (window.__noRender skips drawing)
if (params.has('act')) {
  const a = params.get('act'), A = app.activities, th = app.treehouse, st = app.shoreTree;
  if (a === 'bench') A.sit({ seat: th.benchSeat, facing: th.yaw, from: th.benchSeat.clone(), mode: 'sit', relax: true, shot: th.benchShot });
  if (a === 'branch') A.sit({ seat: th.branchSeat, facing: th.branchFacing, from: th.branchApproach, perches: th.perches, mode: 'dangle', shot: th.branchShot });
  if (a === 'shore') A.sit({ seat: st.seat, facing: st.facing, from: st.approach, perches: st.perches, mode: 'dangle', shot: st.shot });
  if (a === 'fish') { const e = app.village.dockEnd; app.player.pos.set(e.x, e.y, e.z + 2); app.player.surface = 'dock'; A.fish(true); }
  if (a === 'bankfish') A.fish(false);
  if (a === 'lie') A.lieDown();
  if (a === 'bed') { app.player.pos.copy(th.spots.bedSide); A.sleep(); }
  if (a === 'chair' || a === 'armchair') { const S = th.spots[a]; app.player.pos.copy(S.approach); A.sit({ ...S, from: S.approach, mode: 'sit', relax: a === 'armchair' }); }
  if (a === 'pet') {
    // beside the nearest horse (or ?sp=cow), then pet it
    const sp = params.get('sp') || 'horse', p = app.player.pos;
    const an = app.animals.list.filter((x) => x.sp === sp).sort((u, v) => u.pos.distanceTo(p) - v.pos.distanceTo(p))[0];
    if (an) {
      const sx = Math.cos(an.yaw), sz = -Math.sin(an.yaw);
      p.set(an.pos.x + sx * 2, 0, an.pos.z + sz * 2); p.y = app.terrain.height(p.x, p.z);
      an.state = 'idle'; an.t = 0; an.wait = 99; A.pet(an);
      app.cam.yaw = Math.atan2(sx, sz) + 0.9; app.cam.target.copy(p);
    }
  }
}
// debug: ?move=id does one of the moves (see src/systems/moves.js)
if (params.has('move')) app.moves.perform(params.get('move'));
// debug: ?hide=terrain,lake hides meshes by name (for isolating render problems)
if (params.has('hide')) {
  const names = params.get('hide').split(',');
  scene.traverse((o) => { if (names.includes(o.name)) o.visible = false; });
  if (names.includes('lake')) app.lake.visible = false;
}
window.__ready = true;
frame();
