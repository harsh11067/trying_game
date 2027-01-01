import * as THREE from 'three';
import { oneLook, settle, oneShadow } from './render/still.js';       // first: what has not moved is not worked out again
import { SunRig } from './render/shadows.js';      // first: it changes three's light chunk
import { Film } from './render/film.js';
import { Environment } from './systems/environment.js';
import { Sky } from './world/sky.js';
import { Terrain } from './world/terrain.js';
import { Lake } from './world/water.js';
import { Mountains, loadAlps } from './world/mountains.js';
import { START, BLOSSOM_TREES } from './world/layout.js';
import { Grass } from './world/grass.js';
import { Flora } from './world/flora.js';
import { Props } from './world/props.js';
import { Forest } from './world/forest.js';
import { loadWoods } from './world/woods.js';
import { Tracks, Kick, Banks, weather, weatherU, bakeCover } from './render/ground.js';
import { Splash } from './systems/splash.js';
import { makeBlossomTree, treeUniforms } from './world/trees.js';
import { Colliders } from './core/colliders.js';
import { Treehouse } from './world/treehouse.js';
import { Finds } from './world/finds.js';
import { Parrots } from './actors/parrots.js';
import { tack, woven } from './systems/ride.js';
import { Loose } from './systems/loose.js';
import { buildOutside, stirOutside } from './world/treeout.js';
import { ageBuildings } from './world/patina.js';
import { Factory } from './world/factory.js';
import { HomeLife } from './world/homelife.js';
import { Places } from './systems/places.js';
import { Lighthouse } from './world/lighthouse.js';
import { Khata } from './world/khata.js';
import { loadLayers } from './world/layers.js';
import { Shoal } from './sim/shoal.js';
import { Nature } from './world/nature.js';
import { Boats } from './systems/boat.js';
import { CedarWood } from './world/cedarwood.js';
import { raiseShrine } from './world/shrine.js';
import { Barn } from './world/barn.js';
import { Shore } from './world/shore.js';
import { loadBridge } from './world/bridge.js';
import { Ships } from './world/ships.js';
import { Trail } from './world/trail.js';
import { Village } from './world/village.js';
import { Orchard } from './world/orchard.js';
import { solidify } from './core/solidify.js';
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
import { Story } from './story/story.js';
import { initPanels } from './ui/panels.js';
import { Routes } from './systems/route.js';
import { FarCull } from './systems/farcull.js';
import { Diorama } from './systems/diorama.js';
import { camFade } from './world/camfade.js';
import { Moves } from './systems/moves.js';
import { CharacterRig, heroU } from './actors/rig.js';
import { Activities } from './systems/activities.js';
import { Butterflies, FishJumps } from './systems/life.js';
import { lakeDist, forestDensity, coastDist, TREEHOUSE, LAKE, ORCHARD, CEDAR_WOOD, WATER_LEVEL } from './world/layout.js';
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
renderer.toneMapping = THREE.NoToneMapping;      // the print is made in render/film.js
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
const rig = new SunRig(scene), sun = rig.sun;
const hemi = new THREE.HemisphereLight(0xffffff, 0x334422, 1.0);
scene.add(hemi);

// ---------------------------------------------------------------- world
const loadMsg = document.getElementById('ld-msg');
const loadFill = document.getElementById('ld-fill');
const step = async (msg, pct) => { loadMsg.textContent = msg; loadFill.style.width = pct + '%'; await new Promise((r) => setTimeout(r, 16)); };

const app = { renderer, scene, camera, env, sun, hemi, shadows: rig, params, updaters: [], mode: 'title', shadeEye: 0 };
const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const input = new Input(canvas);
// the sound bank renders in a worker while the title screen is up
const audio = new Audio(loadBank());
app.audio = audio; app.input = input; audio.onFlash = (k) => env.bolt(k); app.ear = audioContext;
window.__app = app;

async function build() {
  await step('painting the sky…', 5);
  app.sky = new Sky(scene, renderer);
  await step('raising the hills…', 12);
  loadLayers(); const woods = loadWoods(loader); await loadAlps();
  app.terrain = new Terrain(scene, env);
  app.mountains = new Mountains(scene);
  await step('filling the lake…', 30);
  app.lake = new Lake(scene, renderer, app.terrain);
  app.colliders = new Colliders();
  await step('planting the forest…', 45);
  app.forest = new Forest(scene, app.terrain, env, app.colliders, renderer, app.mountains.uniforms, await woods);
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
  await app.treehouse.loadShell(loader).catch((e) => console.warn('the treehouse did not load', e));
  await buildOutside(app.treehouse, loader, app.colliders, app).catch((e) => console.warn('the outside of the treehouse did not load', e));
  await app.treehouse.loadInterior(loader).catch((e) => console.warn('treehouse interior did not load', e));
  if (app.treehouse.outside) app.treehouse.outside.boxOn = () => audio.boxOn;
  app.treehouse.onDoor = (open) => { if (open) audio.door(); };
  // the lantern works (Unreal) with its yard props (Blender), and the ridge trail with the lookout on its summit
  app.factory = new Factory(scene, app.terrain, app.colliders);
  app.trail = new Trail(scene, app.terrain, app.colliders);
  app.barn = new Barn(scene, app.terrain, app.colliders);
  // the lighthouse on the western headland (Blender) with the keeper's room furnished in Unreal
  app.lighthouse = new Lighthouse(scene, app.terrain, app.colliders);
  // grandma's house on the lake's north shore
  app.khata = new Khata(scene, app.terrain, app.colliders);
  app.khata.onDoor = (open) => { if (open) audio.door(); };
  app.lighthouse.onDoor = (open, at) => { if (at.distanceTo(app.camera.position) < 14) { if (open) audio.door(); else audio.fx('thud', { vol: 0.2, rate: 0.8 }); } };
  // the old cedar wood the path to it runs through
  app.cedar = new CedarWood(scene, app.terrain, app.colliders, env);
  await raiseShrine(app.cedar, loader).catch((e) => console.warn('the shrine did not load', e)); if (app.cedar.lanternSpot) app.lanternSpots.push(app.cedar.lanternSpot);
  // the island's edge: rocks, stacks, driftwood, the cove's boat and net, gulls
  app.shore = new Shore(scene, app.terrain, app.colliders);
  // ships passing in the open sea to the south (Unreal), seen from the lighthouse gallery and its telescope
  app.ships = new Ships(scene, app.lake); let homeProps = null, kilim = null;
  await Promise.all([
    loader.loadAsync(import.meta.env.BASE_URL + 'models/home_props.glb').then((g) => { homeProps = g.scene; }).catch((e) => console.warn('the clock and the washing did not load', e)),
    new THREE.TextureLoader().loadAsync(import.meta.env.BASE_URL + 'textures/khata/kilim.webp').then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; kilim = t; }).catch(() => {}),
    app.lighthouse.load(loader).catch((e) => console.warn('lighthouse did not load', e)),
    app.village.load(loader).catch((e) => console.warn('the village did not load', e)),
    app.khata.load(loader).catch((e) => console.warn('grandma’s house did not load', e)),
    app.factory.load(loader).catch((e) => console.warn('lantern works did not load', e)),
    loadBridge(app, loader).catch((e) => console.warn('the bridge did not load', e)),
    app.trail.load(loader).catch((e) => console.warn('ridge trail did not load', e)),
    app.barn.load(loader).catch((e) => console.warn('the barn did not load', e)),
    app.ships.load(loader).catch((e) => console.warn('ships did not load', e)),
  ]);
  app.updaters.push((dt) => app.ships.update(dt, env, camera), (dt) => app.barn.update(dt, camera.position));
  new Story(app); await app.story.load(loader);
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
  app.player.steer = (...a) => app.lighthouse?.model && app.lighthouse.guide(...a); app.player.guard = (a, b) => app.lighthouse?.model && app.lighthouse.guard(a, b);
  // the user's cowboy: Mixamo's rig of him with his motion clips (cowboy_anim.glb), dressed in the
  // textured materials of cowboy.glb; the procedural motion drives him between clips.
  // ?norig = old procedural body, ?rig=url = another rig (procedural motion only)
  if (!params.has('norig')) {
    app.rig = params.has('rig')
      ? new CharacterRig(scene, loader, app.player.w, params.get('rig'), { keepHat: true, player: app.player })
      : new CharacterRig(scene, loader, app.player.w, import.meta.env.BASE_URL + 'models/cowboy_anim.glb', { look: import.meta.env.BASE_URL + 'models/cowboy.glb', player: app.player, terrain: app.terrain, height: 1.83 });
    app.player.rig = app.rig;
    app.rig.ready.then(() => {
      if (!app.rig.has('swim')) return;
      app.player.canSwim = true;
      app.player.swimY = 1.34 * app.rig.model.scale.x * 100;   // the swim clip's waterline: ~134 cm up the rig (back just under the surface)
    });
  }
  app.player.onStep = (kind, sp) => { audio.step(app.places?.ground(kind, app.player.pos) || kind, sp); footfall(kind, sp); };
  app.player.onLand = (v) => audio.land(v);
  // pushing through a bough: it swings, gives up a few leaves or its snow, and he hears it
  app.player.onBrush = (kind, k, sp, p, o) => {
    const snow = env.snowCover > 0.45, fern = kind === 'fern', now = performance.now(); if (now - (app.brushedAt || 0) > (fern ? 620 : 380)) { app.brushedAt = now; audio.fx('rustle', { vol: (fern ? 0.035 : 0.1) * Math.min(1.2, 0.6 + sp * 0.14) * (0.5 + k * 0.5), rate: (fern ? 0.95 : kind === 'fir' ? 0.75 : 0.9) * (0.9 + Math.random() * 0.2), lp: fern ? 1900 : 3200 }); }
    if (o && !fern) app.forest.bump(o.x, o.z, Math.min(1, 0.35 + k * 0.4 + sp * 0.12)); if (fern) return;
    const at = p.clone(); at.y += 1.9; if (snow) app.particles.burst(at, 0.8, 14, { snow: true, spread: 0.4, vy: -0.5, size: 0.55 }); else if (kind === 'leaf' && env.autumnW > 0.3 && Math.random() < 0.7) app.particles.burst(at, 0.7, 5, { spread: 0.5 });
  };
  app.playerPos = app.player.pos;
  app.cam = new CameraRig(camera, app.terrain, app.colliders);
  app.cam.yaw = app.player.yaw + Math.PI;
  app.cam.target.copy(app.player.pos);

  await step('calling the animals home…', 84);
  // perches for robins: lantern caps, fence-side posts, the dock, limbs, the treehouse rail
  const perches = [];
  for (const l of app.lanternSpots) if (!l.noPerch) perches.push({ pos: l.clone().add(new THREE.Vector3(0, l.perch ?? 0.6, 0)) });
  for (const p of [...app.treehouse.perches, ...app.shoreTree.perches]) perches.push({ pos: p.clone() });
  for (const t of app.orchard.trees) { const tip = t.obj.tips[3]; if (tip) perches.push({ pos: tip.p.clone().multiplyScalar(1.15).add(t.pos) }); }
  app.birdPerches = perches;
  app.birds = new Birds(scene, loader, app.terrain, perches);
  app.birds.onFlap = (p) => { if (p.distanceTo(camera.position) < 25) audio.flap(); };
  app.birds.onSkim = (x, z) => app.lake?.addRipple(x, z, 0.35);   // swallows dipping to drink at dusk
  app.animals = new Animals(scene, loader, app.terrain, app.colliders); app.player.herd = app.animals;
  // a grey heron wading the shallows (modelled & rigged in Blender)
  app.heron = new Heron(scene, loader, app.terrain);
  app.heron.onStrike = (p) => { app.lake.addRipple(p.x, p.z, 0.8); if (p.distanceTo(camera.position) < 40) audio.plop(); };
  app.heron.onTakeOff = (p) => { app.lake.addRipple(p.x, p.z, 1.2); if (p.distanceTo(camera.position) < 45) { audio.flap(); setTimeout(() => audio.flap(), 380); } };
  app.heron.onLand = (p) => app.lake.addRipple(p.x, p.z, 0.7);
  // boulders, wildflowers, the two old trees and the pines, the fishing things by the dock
  app.props = new Props(scene, loader, app.terrain, app.colliders);
  await Promise.all([app.birds.ready, app.animals.ready, app.heron.ready, app.props.ready, app.rig?.ready]);
  // small props never show in the lake's mirror: skip them in the reflection pass
  app.lake.hiddenDuringReflection.push(...(app.props.fishing || []), ...(app.props.flowerMeshes || []));
  // The reflection keeps to the big shapes: hills, forest, mountains, sky, the lighthouse, the cabins and the dock, the
  // sea stacks, him. Things inland or small were drawn a second time there for nothing (400 draws by the lighthouse).
  app.lake.hiddenDuringReflection.push(app.cedar?.group, app.barn.root, app.factory?.root, app.trail?.group, app.props?.group, app.treehouse?.root,
    ...app.orchard.trees.map((t) => t.group), ...app.blossoms.map((b) => b.group),
    () => app.animals?.list.map((a) => a.holder) ?? [], () => app.lighthouse?.far ?? [], app.khata?.inner);
  app.finds = await new Finds(app, loader).load(); app.lake.hiddenDuringReflection.push(app.finds.treeG, app.finds.wellG, ...(app.finds.cornerG || []), () => (app.finds.moths ? [app.finds.moths] : []));
  app.parrots = await new Parrots(app, scene).load(loader).catch((e) => { console.warn('the parrots did not load', e); return null; });
  app.lake.hiddenDuringReflection.push(app.finds.basinG, () => app.parrots?.list.map((p) => p.holder) ?? []);
  app.tackMat = new THREE.MeshStandardMaterial({ color: '#7a3b2c', roughness: 0.96, side: THREE.DoubleSide, map: woven() }); app.ropeMat = new THREE.MeshStandardMaterial({ color: '#8a7350', roughness: 0.95 }); for (const m of [app.tackMat, app.ropeMat]) m.userData.noAge = m.userData.noWeather = true; for (const a of app.animals.list) if (a.sp === 'horse') tack(a, app.tackMat);
  app.loose = new Loose(app); app.lake.hiddenDuringReflection.push(app.loose.group);
  app.boats = new Boats(app, scene);
  app.nature = await loader.loadAsync(import.meta.env.BASE_URL + 'models/nature.glb').then((g) => new Nature(app, scene, g)).catch((e) => { console.warn('scanned rocks and plants did not load', e); return null; }); await app.nature?.lay(loader, scene);
  app.lake.hiddenDuringReflection.push(...(app.nature?.pools.flatMap((p) => p.meshes) || []));
  // small far things drop out of every pass (farcull.js)
  app.farCull = new FarCull();
  app.farCull.add(app.finds?.group, app.loose?.group);
  app.farCull.add(app.nature?.lakeside, app.factory?.root, app.barn.root, app.trail?.group, app.props?.group, app.village?.root, app.cedar?.group, app.treehouse?.root,
    app.lighthouse?.root, app.khata?.root, app.shore?.group, ...app.orchard.trees.map((t) => t.group), ...app.blossoms.map((b) => b.group),
    () => app.animals?.list.map((a) => a.holder) ?? []);

  await step('scattering petals…', 92);
  app.particles = new FallingBits(scene, app.terrain);
  app.rain = new Rain(scene);
  app.rain.setShelter(app.treehouse.shelter);
  app.particles.covered = (x, y, z) => app.treehouse.covered(x, y, z) || app.lighthouse.covered(x, y, z) || app.khata.covered(x, y, z);
  app.factory.chimney.dynamic = true; app.trail.smoke.dynamic = true;     // these two come and go
  app.smoke = new Smoke(scene, [...app.village.chimneys, app.treehouse.chimney, app.factory.chimney, app.trail.smoke, app.lighthouse.chimney, app.khata.chimney, app.ships.smoke, app.story.smoke]);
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
  app.lake.hiddenDuringReflection.push(app.particles.mesh, app.rain.mesh, app.butterflies.mesh);
  app.birds.ready?.then(() => app.lake.hiddenDuringReflection.push(...app.birds.robins.map((r) => r.holder)));
  // hummingbirds work the blossom and orchard crowns in spring and summer
  app.hummers = new Hummingbirds(scene, loader, app.petalEmitters.slice(0, app.blossoms.length + app.orchard.trees.length));
  app.hummers.ready.then(() => app.lake.hiddenDuringReflection.push(...app.hummers.holders));
  const camRight = new THREE.Vector3();
  {
    const pan = (p) => camRight.set(1, 0, 0).applyQuaternion(camera.quaternion).dot(_sv.copy(p).sub(camera.position).normalize()) * 0.8, heard = (p, r) => Math.max(0, 1 - p.distanceTo(camera.position) / r) ** 1.5, _sv = new THREE.Vector3();
    if (app.parrots) { app.parrots.onCry = (p, k, v) => { const h = heard(p, 75); if (h > 0.01) audio.fx('squawk', { vol: 0.2 * v * h, rate: (k === 'red' ? 0.9 : 1.02) + Math.random() * 0.1, pan: pan(p), rev: 0.3, lp: 2200 + 2600 * h }); }; app.parrots.onFlap = (p, v = 1) => { const h = heard(p, 26); if (h > 0.02) audio.fx('flap', { vol: 0.2 * v * h, rate: 0.72 + Math.random() * 0.1, pan: pan(p), lp: 2600 }); }; }
    app.animals.onMunch = (a) => { const h = heard(a.pos, 12); if (h > 0.02) audio.fx('rustle', { vol: 0.07 * h, rate: 0.55 + Math.random() * 0.15, pan: pan(a.pos), lp: 1500 }); };
    app.animals.onLap = (a, p) => { const h = heard(p, 14); if (h > 0.02) audio.fx('water', { vol: 0.09 * h, rate: 0.7 + Math.random() * 0.2, pan: pan(p), lp: 1700 }); };
    app.onBlow = app.animals.onBlow = (a) => { const h = heard(a.pos, 26); if (h > 0.02) audio.fx('snort', { vol: 0.3 * h, rate: 0.9 + Math.random() * 0.15, pan: pan(a.pos), lp: 2600 }); };
  }
  app.animals.onMoo = (a, d) => {
    camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
    const dir = a.pos.clone().sub(camera.position).normalize();
    if (a.sp === 'bison') return void audio.fx('rumble', { vol: 0.3 * Math.max(0, 1 - d / 60), rate: 0.85 + Math.random() * 0.15, pan: camRight.dot(dir) * 0.8, rev: 0.2 });
    audio.moo(camRight.dot(dir) * 0.8, 0.07 * Math.max(0.1, 1 - d / 70));
  };
  // soft hoof falls from the cows and the horse when you are close
  app.animals.onHoof = (a, p, front) => {
    const d = p.distanceTo(camera.position); hoof(a, p, d, front);
    if (d > 22 || audio.muted) return;
    camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
    const pan = camRight.dot(p.clone().sub(camera.position).normalize()) * 0.8;
    const hard = a.sp === 'horse' && env.snowCover < 0.4 && app.terrain.pathAt(p.x, p.z) > 0.5;      // a shod hoof rings on the road and thumps on the turf
    audio.hoof(hard ? 'clop' : 'hoof', (hard ? 0.2 : 0.34) * (1 - d / 22) ** 1.3 * (front ? 1 : 0.8), pan, a.sp === 'cow' ? 1.18 : a.sp === 'bear' ? 1.3 : 1);
  };
  app.colliders.settle((x, z) => app.terrain.height(x, z));
  {
    const flat = (o) => !/flower|lily|chamomile|lupin/i.test(o.name);
    app.solid = solidify(app.colliders, (x, z) => app.terrain.height(x, z), [{ root: app.shore.group }, { root: app.props.group, keep: flat }, { root: app.nature?.group || app.nature?.root }, { root: app.cedar.group, keep: (o) => !/thatch|rope|paper|shide|tuft/i.test(o.name) },
      ...app.forest.rockMeshes.map((root) => ({ root })), ...app.blossoms.map((b) => ({ root: b.group })), ...app.orchard.trees.map((t) => ({ root: t.obj?.group || t.group })), { root: app.shoreTree.group }, { root: app.finds.treeG }, { root: app.barn.root, keep: (o) => /thatch/i.test(o.name) }]);
    app.colliders.addCircle(108.5, -210.0, 0.5, 'trunk'); { const p = app.lighthouse.W(-3.43, 0, -3.59); app.colliders.addCircle(p.x, p.z, 0.2, 'bucket', p.y - 0.5, p.y + 1.4); }      // grandmother's willow; the keeper's scuttle
  }
  // prints, spray, snow banks, and snow and wet on whatever stands in the open
  app.tracks = new Tracks(renderer, app.terrain); app.kick = new Kick(scene, app.terrain); app.banks = new Banks(scene, app.terrain); app.splash = new Splash(scene, app.lake); app.player.onSplash = (p, v) => { const k = Math.min(1.4, v / 6.5); app.splash.at(p.x, app.lake.surfaceY(p.x, p.z), p.z, k); audio.splash(0.35 + 0.9 * Math.min(1, k)); };
  app.lake.hiddenDuringReflection.push(app.kick.mesh, app.banks.group);
  const outdoors = [app.village.root, app.khata.root, app.factory.root, app.treehouse.root, app.lighthouse.root, app.props.group, app.barn.root, app.trail.group, app.shore.group, app.cedar.group, app.bridge, app.woodpile, app.nature?.lakeside, app.story.group, app.finds.group, app.loose.group].filter(Boolean); bakeCover(renderer, scene, outdoors); if (!params.has('noage')) ageBuildings(app);
  // the mill's walls and floors, and the khata's: one shadow each. What turns, swings or comes and goes keeps its own
  { const F = app.factory, P = F.parts || {}, K = app.khata; for (const [r, no] of [[F.root, [F.works?.root, F.leverArm, P.hh?.o, P.hm?.o]], [K.root, [K.wheel, K.sway, ...(K.doors || []).map((d) => d.piv)]]]) oneShadow(r, (o) => no.includes(o) || /lantern/i.test(o.name)); }
  app.life = new HomeLife(app, homeProps, kilim); app.camera = camera; app.places = new Places(app, audio); if (homeProps && app.factory.works) app.factory.dryingBoards(homeProps, app.life.mat); weather(outdoors);
  app.activities = new Activities(app); app.diorama = new Diorama(app);
  app.routes = new Routes(app); app.routes.onArrive = (g, was) => { if (was) app.activities.toast(g.name.startsWith('Near') || g.name.startsWith('A spot') ? 'Here you are.' : `${g.name}. Here you are.`, 3); }; app.routes.onTake = () => app.activities.toast('You take it from here. F sends him on again.', 2.6);
  app.moves = new Moves(app);
  singlePassGlass();
}
// ---- what feet do to the ground they come down on
const _ft = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], lastPrint = { x: 0, z: 0, on: false }; let feet = null, breathT = 2;
function groundUnder(x, z) { const T = app.terrain, y = T.height(x, z); return env.snowCover > 0.55 ? 'snow' : y < 3.2 && Math.hypot(x, z + 20) > 250 ? 'sand' : T.pathAt(x, z) > 0.45 ? 'dust' : 'turf'; }
function footfall(kind, sp) {
  const P = app.player; if (!app.tracks || kind === 'wood' || kind === 'water' || P.surface || P.swimming) { lastPrint.on = false; return; }
  feet ||= app.rig?.model && ['LeftFoot', 'LeftToeBase', 'RightFoot', 'RightToeBase'].map((n) => app.rig.model.getObjectByName('mixamorig' + n)); let x = P.pos.x, z = P.pos.z, yaw = P.yaw;
  if (feet?.every(Boolean)) { feet.forEach((b, i) => b.getWorldPosition(_ft[i])); const i = _ft[0].y + _ft[1].y < _ft[2].y + _ft[3].y ? 0 : 2, a = _ft[i], t = _ft[i + 1]; if (Math.hypot(a.x - x, a.z - z) < 0.9) { x = a.x * 0.35 + t.x * 0.65; z = a.z * 0.35 + t.z * 0.65; yaw = Math.atan2(t.x - a.x, t.z - a.z); } }
  const g = groundUnder(x, z), ice = P.onIce, wet = env.rain > 0.25, dx = Math.sin(P.yaw), dz = Math.cos(P.yaw), y = ice ? P.pos.y : app.terrain.height(x, z);
  app.tracks.add(x, z, yaw, 0, g === 'snow' ? 1 : g === 'sand' ? 0.9 : g === 'dust' ? (wet ? 0.8 : 0.45) : 0.5);
  if (lastPrint.on && !ice && g !== 'dust') app.tracks.line(lastPrint.x, lastPrint.z, x, z, g === 'snow' ? 0.55 : g === 'sand' ? 0.12 : 0.8); lastPrint.x = x; lastPrint.z = z; lastPrint.on = true;
  if (g !== 'turf' && !(wet && g === 'dust')) app.kick.burst(g, x, y, z, dx, dz, sp, g === 'snow' && ice ? 0.4 : 1);
  else if (env.autumnW > 0.4 && Math.random() < 0.6) for (let i = 0; i < 3; i++) app.particles.spawn(x + (Math.random() - 0.5) * 0.4, y + 0.1, z + (Math.random() - 0.5) * 0.4, { spread: 1.4, vy: 0.8, life: 4 });
}
function hoof(a, p, d) {
  if (!app.tracks || d > 60) return; const g = groundUnder(p.x, p.z); app.tracks.add(p.x, p.z, a.yaw ?? a.holder?.rotation.y ?? 0, a.sp === 'horse' ? 1 : 3, g === 'snow' ? 1 : 0.6, a.sp === 'horse' ? 1 : 0.95);
  if (d < 30 && g !== 'turf' && env.rain < 0.25) app.kick.burst(g, p.x, p.y, p.z, Math.sin(a.yaw || 0), Math.cos(a.yaw || 0), 1.2, 0.5);
}
// three draws a transparent double-sided material twice (back faces, then front), flagging it for an update in
// between, which sends it through the whole shader look-up twice per object per frame. For thin glass and
// additive glows the order makes no visible difference: one pass.
function singlePassGlass() {
  scene.traverse((o) => { for (const m of [].concat(o.material || [])) if (m.transparent && m.side === THREE.DoubleSide) m.forceSinglePass = true; });
}

// ---------------------------------------------------------------- save / load
const SAVE_KEY = 'yugure-save-v1';
const debugRun = ['at', 'hour', 'season', 'act', 'cam', 'rain', 'frames'].some((k) => params.has(k)) && !params.has('keepsave');
function saveGame() {
  if (debugRun || app.mode !== 'play' || app.activities.active) return;
  const p = app.player;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      hour: env.hour, day: env.day, season: env.season, journal: app.activities.journal, story: app.story.state(),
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
    Object.assign(app.activities.journal, s.journal); app.story.restore(s.story); app.activities.renderJournal();
    app.player.pos.set(...s.pos); app.player.yaw = s.yaw;
    app.cam.yaw = s.yaw + Math.PI; app.cam.target.copy(app.player.pos);
    env.update(0);
    return true;
  } catch (e) { return false; }
}

// ---------------------------------------------------------------- post
const film = new Film(renderer, scene, camera, rig, params), rt = film.rt;
app.film = film;
let dofAmt = 0;
const _dofFocus = new THREE.Vector3();

// ---------------------------------------------------------------- frame
// How long the last picture stood. Taken from the screen's own clock (the time the browser hands to the frame), not from whenever this
// script got its turn, and evened out: the eye sees an uneven step far sooner than a slow one. What is held back is paid out over
// the next few frames, so time as a whole stays true.
const pace = { last: 0, step: 1 / 60, owed: 0, raw: 0 };
function evenStep(ts) {
  const now = typeof ts === 'number' ? ts : performance.now(), raw = pace.raw = Math.max(0, (now - pace.last) / 1000); pace.last = now;
  if (raw > 0.12) { pace.owed = 0; return Math.min(raw, 0.05); }
  const r = Math.min(raw, 0.05); pace.step += (r - pace.step) * (Math.abs(r - pace.step) > pace.step * 0.6 ? 0.35 : 0.12); pace.owed += r - pace.step;
  const pay = Math.max(-0.2, Math.min(0.2, pace.owed * 0.15 / pace.step)) * pace.step; pace.owed -= pay; return pace.step + pay;
}
const tmpV = new THREE.Vector3();
const MOON_COL = new THREE.Color('#9fb0ff'), tmpC = new THREE.Color();
const lampOrder = [];

function updateLighting(dt = 0) {
  const p = env.pal, day = Math.max(0, env.sunDir.y), night = env.nightFactor;
  // the sun, or the moon once it is dark, is the key light; pi turns 'how bright a white wall looks' into light
  const moon = env.sunDir.y < -0.05, lightDir = moon ? env.moonDir : env.sunDir;
  rig.update(dt, env, lightDir, app.lodAt || app.focus || camera.position, camera);
  const indoors = Math.max(app.treehouse?.insideW || 0, 0.7 * (app.factory?.insideW || 0), 0.9 * (app.lighthouse?.insideW || 0), 0.85 * (app.khata?.insideW || 0), 0.6 * (app.barn?.insideW || 0));
  sun.intensity = Math.PI; if (moon) sun.color.copy(env.moonLight).multiplyScalar(THREE.MathUtils.smoothstep(-env.sunDir.y, 0.05, 0.16) * (1 - env.rain * 0.6)); else sun.color.copy(p.sun).multiplyScalar(THREE.MathUtils.smoothstep(env.sunDir.y, -0.045, 0.02) * (1 - env.rain * 0.75));
  // the shade is lit by the whole sky (the environment map the sky is painted into); a little of it by the ground around
  scene.environmentIntensity = 1.15 * (1 - 0.72 * indoors); film.inside = Math.min(1, indoors * 1.15);
  hemi.color.copy(p.amb); hemi.groundColor.copy(env.seasonCols.ground).multiply(p.sun).multiplyScalar(0.5 * day).lerp(p.amb, 0.35);
  hemi.intensity = Math.PI * (0.16 + 0.3 * indoors);
  if (indoors > 0.01) { const l = p.amb.r * 0.3 + p.amb.g * 0.55 + p.amb.b * 0.15, k = 0.7 * indoors; hemi.color.lerp(tmpC.setRGB(l * 1.16, l * 0.98, l * 0.78), k); hemi.groundColor.lerp(tmpC.setRGB(l * 0.86, l * 0.62, l * 0.42), k); }      // under a roof the shade is what comes off brick, boards and lime
  { // the wanderer's edge light (rig.js): sky all round, the sun or moon when it stands behind him; none of it indoors
    const out = 1 - indoors, low = moon ? 1 : THREE.MathUtils.lerp(1, 0.35, Math.min(1, day * 1.6));
    heroU.uRimSky.value.copy(p.amb).lerp(p.hor, 0.4).multiplyScalar(0.9 * out); if (moon) heroU.uRimSky.value.add(tmpC.copy(env.moonLight).multiplyScalar(0.35 * out));
    heroU.uRimKey.value.copy(sun.color).multiplyScalar(1.7 * low * out * (1 - 0.8 * app.shadeEye)); heroU.uRimDir.value.copy(lightDir);
    const snow = env.snowCover > 0.5 ? 0.85 * out : 0; heroU.uSnowH.value += (snow - heroU.uSnowH.value) * (app.debugCam ? 1 : 1 - Math.exp(-dt * (snow ? 0.05 : 0.5)));      // it gathers over a minute outside, and melts by the stove
  }
  scene.fog.color.copy(env.fogColor);
  // the eye opens under the trees: how much crown stands over the camera, followed over a second or so
  let crown = 0;
  for (const c of app.colliders?.near(camera.position.x, camera.position.z) || []) if (c.tag === 'tree' && c.w) crown += Math.max(0, 1 - Math.hypot(c.x - camera.position.x, c.z - camera.position.z) / (0.55 * c.w));
  const kh = app.khata, porch = kh?.model && kh.onDeck(...kh.local(app.player.pos)) && Math.abs(app.player.pos.y - kh.spots.terrace.y) < 0.6 ? 0.9 : 0;      // and under the thatch of the terrace
  app.shadeEye += (Math.max(Math.min(1, crown * 1.6), porch) * Math.min(1, day * 2) - app.shadeEye) * (app.debugCam ? 1 : 1 - Math.exp(-dt * 1.1));
  film.exposure = (app.exposureK ?? 1) * (1.0 + night * 0.35 + env.rain * 0.12) * (1 + 0.55 * app.shadeEye) * (1 + 0.5 * indoors * Math.min(1, day * 2)) * (1 - 0.34 * env.snowCover * Math.min(1, day * 3 + 0.25));   // and narrows on snow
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
  renderer.setPixelRatio(pr); renderer.setSize(window.innerWidth, window.innerHeight); film.w = window.innerWidth; film.h = window.innerHeight; film.setPixelRatio(pr);
  app.lake?.resize(window.innerWidth, window.innerHeight, pr);
}
const CARD_STEPS = [75, 100, 135];
function saveQuality() {
  try { localStorage.setItem(Q_KEY, JSON.stringify({ mode: Q.mode, pr: curPR, grass: app.grass?.density ?? 1, cards: app.forest?.cardDist ?? 135 })); } catch (e) { /* private mode */ }
}
// The player's own word on it: 'smooth' and 'full' hold still, 'auto' finds its own level. Full also draws finer than the screen, so edges and far leaves are clean.
const Q = { mode: ['smooth', 'auto', 'full'].includes(savedQ?.mode) ? savedQ.mode : 'auto' };
function setQuality(mode) {
  Q.mode = mode; const full = mode === 'full', low = mode === 'smooth', pr = full ? Math.max(1.25, Math.min(window.devicePixelRatio, 1.5)) : low ? 0.75 : Math.min(maxPR, 1);
  if (params.has('fixed') || params.has('pr')) return; if (Math.abs(pr - curPR) > 0.01) setPR(pr); app.grass?.setDensity(low ? 0.55 : 1); if (app.forest) app.forest.cardDist = low ? 75 : 135; qInit = true; qLow = qVeryLow = qHigh = 0; qHold = 6; slow = 0; saveQuality();
}
app.quality = { get mode() { return Q.mode; }, set: setQuality };
let slow = 0, slowSaid = false;
function watchFull(dt) { if (Q.mode !== 'full' || slowSaid || dt > 0.25 || document.hidden || app.mode !== 'play') return; slow = dt > 1 / 26 ? slow + dt : Math.max(0, slow - dt * 2); if (slow > 8) { slowSaid = true; app.activities.toast('Full is heavy on this computer. Settings (P) has Automatic, which keeps it smooth.', 7); } }
let qLow = 0, qVeryLow = 0, qHigh = 0, qHold = 0;
function adaptQuality(rawDt) {
  if (params.has('fixed') || params.has('pr')) return;
  if (Q.mode !== 'auto') { watchFull(rawDt); return; }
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
// the chosen way, top right: where to, how far, and the Auto button
const chip = { el: document.getElementById('route'), name: document.getElementById('rt-name'), far: document.getElementById('rt-far'), auto: document.getElementById('rt-auto'), t: 0 };
chip.auto.onclick = () => { app.routes?.go(!app.routes.auto); canvas.focus(); }; document.getElementById('rt-clear').onclick = () => { app.routes?.clear(); canvas.focus(); };
function routeChip(dt) {
  const R = app.routes, on = !!R.path; if (on === chip.on && (chip.t -= dt) > 0 && R.auto === chip.was) return; chip.t = 0.25; chip.on = on; chip.was = R.auto; chip.el.classList.toggle('hidden', !on); if (!on) return;
  chip.name.textContent = R.goal.name; chip.far.textContent = `${Math.max(5, Math.round(R.left / 5) * 5)} m`; chip.auto.setAttribute('aria-pressed', String(R.auto));
}
let panels = null;   // About (B) and Music & sound (P), see src/ui/panels.js
const titleT0 = { t: 0 };

function handleKeys(dt) {
  if (app.mode !== 'play') return;
  if (input.hit('r')) { env.toggleRain(); app.activities.toast(env.forcedWeather === 'rain' ? 'Clouds roll in over the peaks…' : 'The sky begins to clear.', 3); }
  if (input.hit('y')) { env.nextSeason(); app.activities.toast(`${env.seasonName} comes to the valley.`, 3); }
  if (input.hit('m')) { audio.toggleMute(); app.activities.toast(audio.muted ? 'Sound off' : 'Sound on', 1.5); }
  if (input.hit('j') && app.activities.whistle) app.activities.whistle();
  if (input.hit('v')) app.diorama.toggle();
  if (input.hit('h')) ui.help.classList.toggle('hidden');
  if (input.hit('b')) panels?.about.toggle();
  if (input.hit('p')) panels?.music.toggle();
  if (input.hit('n')) panels?.map.toggle();
  if (input.hit('f') && app.mode === 'play') { if (app.routes.path) app.routes.go(!app.routes.auto); else app.activities.toast('Pick a place on the map (N) first; then F runs there.', 3); }
  if (input.hit('i') && app.mode === 'play') app.activities.goHome();
  if (!app.activities.active?.relax) env.timeScale = input.down('t') ? 70 : (panels?.settings.timeSpeed ?? 1);
}

const _er = new THREE.Vector3(), _ed = new THREE.Vector3(), ear = { spring: { d: 99, pan: 0 } };
// where the ear is and what is round it: at his head when we play, at the camera in a film
const boxAt = new THREE.Vector3();
function audioContext() {
  const film = app.mode !== 'play', p = film ? camera.position : app.player.pos, E = ear, side = (x, z) => { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 1; return (_er.x * dx + _er.z * dz) / d; };
  _er.set(1, 0, 0).applyQuaternion(camera.quaternion); E.x = p.x; E.z = p.z; E.rx = _er.x; E.rz = _er.z; const g = app.terrain.height(p.x, p.z), ld = lakeDist(p.x, p.z), cd = coastDist(p.x, p.z);
  E.lakeDist = app.player.surface === 'dock' && !film ? 0 : Math.max(0, (ld - 1) * 60) + (film ? Math.max(0, p.y - 6) * 0.7 : 0); E.lakePan = ld > 1 ? side(LAKE.x, LAKE.z) * Math.min(1, E.lakeDist / 12) : 0;
  E.seaDist = app.player.swimming && app.lake?.isSea?.(p.x, p.z) ? 0 : Math.max(0, cd) + Math.max(0, p.y - 8) * 0.6; E.seaPan = 0; if (cd > 2 && cd < 130) { const gx = coastDist(p.x + 6, p.z) - coastDist(p.x - 6, p.z), gz = coastDist(p.x, p.z + 6) - coastDist(p.x, p.z - 6), l = Math.hypot(gx, gz) || 1; E.seaPan = -((_er.x * gx + _er.z * gz) / l) * Math.min(1, cd / 15); }
  E.treeNear = Math.min(1, forestDensity(p.x, p.z) * 1.5 + (Math.hypot(p.x - TREEHOUSE.x, p.z - TREEHOUSE.z) < 14 ? 0.8 : 0)); E.cedar = Math.max(0, 1 - Math.hypot(p.x - CEDAR_WOOD.x, p.z - CEDAR_WOOD.z) / CEDAR_WOOD.r);
  // walls: thin boards in the tree, clay and thatch at the farm, brick at the mill, a metre of stone at the light. An open door lets some of it in
  E.indoor = 0; E.walls = 0.8; for (const [b, w, door] of [[app.treehouse, 0.62, app.treehouse?.doorOpen], [app.factory, 0.6, 0], [app.lighthouse, 0.95, 0], [app.khata, 0.85, app.khata?.doors ? Math.max(...app.khata.doors.map((d) => Math.abs(d.a) / (Math.abs(d.open) || 1))) : 0]]) { if (!b) continue; const k = film ? (b.isInside?.(p) ? 1 : 0) : b.insideW || 0; if (k > E.indoor) { E.indoor = k; E.walls = w * (1 - 0.4 * Math.min(1, door || 0)); } }
  { const m = app.treehouse.musicBox; if (m && audio.boxOn) E.box = [camera.position.distanceTo(m.getWorldPosition(boxAt)), app.treehouse.insideW]; }
  E.wade = !film && app.player.inWater && !app.player.swimming ? Math.hypot(app.player.vel.x, app.player.vel.y) : 0;
  E.height = Math.max(0, p.y - g); E.alt = Math.max(0, p.y - WATER_LEVEL); E.resting = app.activities.resting; E.birdBoost = app.activities.active?.resting ? 1.8 : 1;
  const s = app.cedar?.spout; if (s) { _ed.subVectors(s, p); E.spring.d = _ed.length(); E.spring.pan = side(s.x, s.z); } else E.spring.d = 99; return E;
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

function frame(ts) {
  const even = evenStep(ts), rawDt = pace.raw;
  if (fpsEl) renderer.info.reset();
  const dt = params.has('fixed') ? (parseFloat(params.get('fixed')) || 1 / 30) : even;
  if (frameCount > 30) adaptQuality(rawDt);
  env.update(dt);
  handleKeys(dt);
  const player = app.player;

  if (app.mode === 'play') {
    app.activities.update(dt, input);
    app.moves.update(dt, input);
    app.routes.update(dt, input); routeChip(dt);
    player.update(dt, input, app.cam.yaw, env.elapsed, app.activities.gaze || {});
    // the first time he swims out of his depth, say how it works
    if (player.swimming && !app.toldSwim && !app.activities.active) { app.toldSwim = true; app.activities.toast('Swimming. WASD to swim, Shift to go faster; head for the shore to climb out.', 4.5); }
    else if (player.swimming) app.toldSwim = true;
    const extra = player.w.mode === 'dangle' || player.w.mode === 'sit' || player.w.mode === 'row' ? -0.45 : player.w.mode === 'ride' ? -0.2 : 0;
    app.cam.setRoom(app.treehouse.isInside(player.pos) ? app.treehouse : app.factory?.isInside(player.pos) ? app.factory : app.lighthouse?.isInside(player.pos) ? app.lighthouse : app.khata?.isInside(player.pos) ? app.khata : app.barn.isInside(player.pos) ? app.barn : null);
    player.indoors = !!app.cam.room;
    if (!app.debugCam) app.cam.update(dt, input, player.pos, player.yaw, player.w.speed > 0.3 || !!app.activities.active?.moving, extra);
    if (!app.debugCam) app.diorama.update(dt, input);
    // a mouse drag while seated hands the view back to the free camera
    if (app.cam.shot && !app.activities.active?.holdShot && (Math.abs(input.mdx) + Math.abs(input.mdy) > 2)) app.cam.clearShot();
  } else if (app.mode === 'film') {
    app.cinema.update(dt);
  } else {
    player.update(dt, input, 0, env.elapsed, {});
    if (!app.debugCam) { if (!app.diorama.title(dt)) titleCamera(dt); ui.fade.style.transition = 'none'; ui.fade.style.opacity = app.diorama.veil > 0.001 ? app.diorama.veil : ''; }
  }
  const who = app.mode === 'play' ? player.pos : app.mode === 'film' ? app.cinema.focus : null;      // whose room is lit, whose forge is heard
  app.focus = app.debugCam ? app.focus : (app.mode === 'play' ? player.pos : app.mode === 'title' && app.lodAt || camera.position);
  camFade.uFocus.value.copy(app.mode === 'play' ? player.pos : camera.position).y += app.mode === 'play' ? 1.3 : 0;   // trees between lens and him dissolve
  const lodAt = app.lodAt || camera.position;      // through the telescope: the country it is pointed at
  app.farCull?.update(lodAt, dt);

  updateLighting(dt);
  app.sky.update(env, camera, dt);
  app.terrain.update(env);
  app.mountains.update(env);
  weatherU.uWxSnow.value = env.snowCover; weatherU.uWxWet.value = app.terrain.uniforms.uWet.value; app.tracks.update(dt, env, app.mode === 'play' && !app.debugCam ? player.pos : camera.position); app.banks.update(env, camera.position); app.kick.update(dt, env, renderer.domElement.height * 0.5 / Math.tan(camera.fov * Math.PI / 360)); app.splash.update(dt, env, renderer.domElement.height * 0.5 / Math.tan(camera.fov * Math.PI / 360));
  if ((breathT -= dt) < 0 && app.mode === 'play') { const run = player.w.speed > 2.5; breathT = run ? 1.5 : 3.4; const cold = env.snowCover > 0.5 || (env.nightFactor > 0.6 && env.summerW < 0.5); if (cold && !player.swimming && Math.max(app.treehouse.insideW, app.factory?.insideW ?? 0, app.lighthouse?.insideW ?? 0, app.khata?.insideW ?? 0) < 0.3) { const sx = Math.sin(player.yaw), sz = Math.cos(player.yaw); app.kick.breath(player.pos.x + sx * 0.2, player.pos.y + 1.58, player.pos.z + sz * 0.2, sx, sz); } }
  app.lake.update(env, dt, scene.fog, app.mode === 'play' && !app.debugCam ? player.pos : camera.position);
  const focus = app.focus;
  app.grass.update(env, focus, player.pos, scene.fog, app.terrain);
  app.forest.update(env, camera, app.lodAt);
  app.treehouse.update(env, dt, who, camera.position); stirOutside(app.treehouse, env, dt, camera.position);
  app.factory?.update(env, dt, who, camera.position, audio);
  app.trail?.update(env, dt, who, audio);
  app.lighthouse?.update(env, dt, who, camera.position);
  app.boats?.update(dt); app.nature?.update(env, lodAt); app.finds?.update(dt, env, camera.position); app.parrots?.update(dt, env, player, camera.position); app.loose?.update(dt, env);
  app.khata?.update(env, dt, who, camera.position); app.life?.update(dt, env, who);
  app.cedar?.update(env, dt, camera.position);
  app.shore?.update(env, dt, camera.position);
  app.village.update(env, dt);
  app.orchard.update(dt, env, camera.position);
  app.birds.update(dt, env, player.pos, player.w.speed, camera.position);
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
      : fa.spotsFor(focus, app.lampLights.length, env.lampFactor);
    for (const s of spots) {
      const l = app.lampLights[li++];
      l.position.copy(s);
      l.color.copy(s.color || app.LAMP_COL);
      const flick = s.day ? 1 : s.fire ? (s.flick || th.fireFlicker || 1) : 0.94 + 0.06 * Math.sin(env.elapsed * 9 + li * 2.1);
      const lvl = s.day ? Math.max(0, 1 - 1.4 * env.lampFactor) * (1 - env.rain * 0.4) : s.fire ? 1 : 0.6 + 0.42 * env.lampFactor;
      l.intensity = s.indoor * lvl * inside * flick;
    }
  }
  if (env.lampFactor > 0.02) {
    // re-pick the nearest lanterns a few times a second, not every frame
    if (!lampOrder.length || (frameCount & 15) === 0 || app.lampsDirty) {
      lampOrder.length = 0; app.lampsDirty = false; lampOrder.push(...app.story.spots);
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
      l.position.copy(s); l.color.copy(s.color || app.LAMP_COL); l.distance = s.range || 16;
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
  if (audio.started) { audio.update(dt, env, audioContext); app.places?.update(dt, who); }

  uiT -= dt;
  if (uiT <= 0) {
    uiT = 0.25;
    ui.time.textContent = env.clock;
    ui.season.textContent = `${env.seasonName} · day ${env.day + 1}`;
    ui.weather.textContent = env.rain > 0.3 ? (env.snowCover > 0.5 ? 'snowing' : 'raining') : env.cloudCover > 0.6 ? 'overcast' : env.timeScale > 2 * (panels?.settings.timeSpeed ?? 1) ? 'time drifting…' : '';
  }
  input.endFrame();

  {
    const pl = app.player, want = (params.has('dof') || (app.activities?.active && pl?.shot)) && !params.has('nodof') ? 1 : 0;
    dofAmt += (want - dofAmt) * (1 - Math.exp(-(want ? 1.2 : 3) * dt));
    if (pl) _dofFocus.copy(pl.pos).y += 0.9;
    if (!app.lensHeld) { film.dof.amount = dofAmt * dofAmt * (3 - 2 * dofAmt); film.dof.focus = pl ? camera.position.distanceTo(_dofFocus) : 5; }
  }
  app.story.pre(dt); app.rig?.update(dt); app.story.late(dt);
  settle(scene); camera.updateMatrixWorld();
  film.floor = app.player ? app.player.pos.y : 0; film.blurK = 1 - 0.8 * (app.lighthouse?.towerW || 0) * app.cam.roomW;      // (walls an arm's length from the lens would smear)
  if (!window.__noRender) { scene.fog.density = 0.0002; app.lake.renderReflection(renderer, scene, camera); scene.fog.density = 1e-7; film.update(env, app.sky, app.lampLights, app.player?.pos); film.render(dt); }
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
  film.setSize(window.innerWidth, window.innerHeight);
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
  setTimeout(() => app.activities.toast(resumed ? `Welcome back. ${env.seasonName}, day ${env.day + 1}.` : app.story.step === 1 ? 'You have Nao’s broken frame with you. The old lantern works still stands beyond the lake: open the map (N), tap it, and the way will show.' : `${part} in the valley. The treehouse is just behind you.`, app.story.step === 1 ? 7 : 5), 1800);
  canvas.focus();
}

await build(); oneLook(scene);
const resumed = loadGame();
setInterval(saveGame, 20000);
addEventListener('beforeunload', saveGame);
await step('ready', 100);
// About (B) with credits, Music & sound (P) with the player's own Spotify / YouTube Music
if (savedQ && Q.mode !== 'auto') setQuality(Q.mode);
panels = initPanels(app);
app.panels = panels;
// the first time in, the story opens the valley; after that only when asked
app.save = saveGame;
const enterBtn = document.getElementById('enter'), replayBtn = document.getElementById('replay');
const openWith = (film) => { app.diorama.leaveTitle(); ui.fade.style.opacity = ui.fade.style.transition = ''; try { audio.start(); } catch (e) { console.warn('audio', e); } ui.title.classList.add('hidden'); if (film) app.story.playOpening(() => enterPlay()); else enterPlay(); };
enterBtn.onclick = () => openWith(!app.story.seen); replayBtn.onclick = () => openWith(true); replayBtn.hidden = !app.story.seen;
if (params.has('story')) { const v = params.get('story'); if (/^\d$/.test(v)) { app.story.step = +v; app.story.seen = true; app.story.settle(); } }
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
  // (anything still on its way would bring its own shader later, in the middle of play)
  await Promise.race([Promise.allSettled([app.hummers?.ready]), new Promise((r) => setTimeout(r, 6000))]);
  const hidden = [];
  scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
  // compile for the target the scene really draws into (the composer's linear buffer, tone-mapped later by the
  // output pass): compiled for the screen, every shader would come out in a screen-only variant never used
  try {
    loadMsg.textContent = 'Warming up the valley…';
    // the sky first: until it is painted nothing has reflections, and every material would be compiled a second time in play
    env.update(0); updateLighting(0); app.sky.update(env, camera, 0);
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
  // and two real pictures, looking up at the sky: they bring in what a compile alone does not reach: the lens passes (blur, focus,
  // print) and the shadow of every kind of caster, one of each let through wherever it stands
  try {
    app.tracks?.warm(); app.lake?.rip?.warm();
    const kinds = new Set(), let_ = []; scene.traverse((o) => { if (!o.isMesh || !o.castShadow || !o.frustumCulled) return; for (const m of [].concat(o.material)) { const k = [o.isSkinnedMesh, o.isInstancedMesh, !!o.instanceColor, !!o.morphTargetInfluences, !!m.map, m.alphaTest > 0, !!m.alphaMap, m.shadowSide ?? m.side, o.customDepthMaterial?.uuid].join(); if (!kinds.has(k)) { kinds.add(k); let_.push(o); o.frustumCulled = false; } } });
    const q = camera.quaternion.clone(), d = film.dof.amount, m = film.hasPrev; camera.updateMatrixWorld(); for (let i = 0; i < 2; i++) { camera.quaternion.setFromEuler(new THREE.Euler(1.2, 0.02 * i, 0)); camera.updateMatrixWorld(); film.dof.amount = 0.5; renderer.shadowMap.needsUpdate = true; film.render(0.016); await new Promise((r) => setTimeout(r, 0)); }
    camera.quaternion.copy(q); camera.updateMatrixWorld(); film.dof.amount = d; film.hasPrev = m; for (const o of let_) o.frustumCulled = true;
  } catch (e) { console.warn('warm pictures', e); }
  singlePassGlass();   // models that arrived since the build
  oneLook(scene);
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
if (params.has('debugapp')) { window.__app = app; app.THREE = THREE; window.__frame = () => frame(); window.__post = { film, rt, setPR }; }   // debug: tests inspect state, step frames (window.__noRender skips drawing)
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
window.__ready = true; setTimeout(() => audio.prepare(), 1200);
frame();
