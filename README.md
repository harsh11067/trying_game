# Yūgure — a valley at dusk

A small place to live in for a while. A cherry-blossom treehouse on a knoll, a mirror lake under
alpine peaks, thatched farmhouses with smoke over the ridge, lanterns along the paths, cows in the meadow.
Everything runs in the browser with three.js. There is no game engine.

It opens with a story, **A light left burning**: Ren comes home after fifteen years with a broken lantern frame in his bag.
The film can be skipped at any moment (**Esc**, or Skip), and what it begins you finish by playing: start the old engine
in the lantern works, mend Nao's lantern at the bench, and carry it up the ridge to light the beacon. That opens the last
page of his notebook, and the beacon stays lit in your valley. Both films can be seen again from **B** (About).

## Run it

```bash
npm install        # once
npm run dev        # then open http://localhost:5173
```

`npm run build` writes a static build to `dist/`. You can host it anywhere.

Your progress is saved in the browser: the time, day, season, journal and where you stand.

## Things to do

| | |
|---|---|
| Wander | WASD to walk, Shift to run, **Space** to jump, drag the mouse to look, wheel to zoom |
| The map | **N** or the Map button. Tap anywhere: a dotted route is drawn along the paths, on the map and on the ground ahead of him. **Auto** (or **F**) and he runs it himself; any move key takes over |
| Moves | Number keys **1–9, 0, -, =** do a move straight away (**1** jumps). **G** (or the Moves button) lists them all: sit in the grass, kneel, stretch, strut, stick tricks, trip, flop and play dead. Walk to stop. These are your Mixamo clips |
| Swim | Walk to the end of the dock and **E** dives in, or wade out past your depth. WASD to swim, Shift to go faster; head for the shore to climb out |
| The lantern works | A Meiji-style brick mill with a sawtooth tiled roof, up the gravel lane off the meadow lane east of the village. It is at work when you come: the steam engine turns the flywheel and the line shaft, belts drive four timber stamps, the beater vat and the calender that presses the wet paper, and finished lanterns travel round the hall on hooks. The lever by the engine (**E**) stops and starts it. **E** at a workbench to sit and make a paper lantern (it goes in your journal). The wall clock keeps the valley's time |
| Hike the ridge | The trail leaves the east lake path and climbs the hill north of the lake in switchbacks, with waymark stakes, guide posts brushed with the names of the paths, stone lanterns and a little Jizō in his board shelter. **E** at the trailhead and he walks it himself (any move key takes over). On top: a thatched resting place on a terrace of field stones (sit and take in the view; time drifts), a brass scope that looks across to the treehouse, a cairn, a campfire to light and sit by, and at night **E** to lie back and watch the stars. **E** at the top to hike back down |
| Nao's lantern | The story's thread, shown at the top right: the works, then the bench, then the beacon on the ridge |
| The islet | An arched bridge leaves the lake path west of the dock. A log to sit on, a stone lantern, a blossom tree and water on every side; swim under the arch, or walk round it on the ice |
| Pet the animals | Walk up to the horse or a cow that is standing still and press **E** |
| Lie in the grass | The Lie down button. He lies back, stretches his arms over his head after a while, and dozes off if you leave him; he stretches when he gets up |
| Sit on a branch and watch birds | Climb the treehouse stairs and walk out by the big limb, or go to the old tree leaning over the lake shore. Robins come to land beside you |
| Fish | Walk to the end of the dock, or stand on any bank facing deep water. **E** casts. Wait for the bobber to dip, **E** hooks the fish, then **hold E** to reel. Ease off when the line strains |
| Grandma’s house | On the north shore of the lake, with a round tower and a smoking chimney; the footpath leaves the ridge trail. Walk in: a tiled stove, a laid table, a settle, a spinning wheel that turns, a bedroom with a bed to sleep in, and a terrace over the water. **E** at each |
| Row a boat | One lies in the shed below grandma’s house, one by the dock. **E** gets in, **W/S** row, **A/D** turn, **Shift** pulls harder, **E** steps ashore, on to the dock, or over the side |
| Sit by the lake | A plank table and a ring of fire stones on the bank by the dock. Koi keep near the dock; shoals gather under a float and scatter from a swimmer |
| Shake trees, gather peaches | **E** next to a peach tree. Blossoms burst out, peaches drop and roll, and you pick them up with **E**. Blossom trees can be shaken too, just for the petals |
| Rest | The porch bench on the treehouse deck. Time drifts by while you sit |
| The treehouse room | Walk in through the door (it swings open as you come near). Inside: a patchwork-quilt bed, a round table with an oil lamp and a mug of tea, a chair, an armchair with a wool throw, a bookshelf, a chest, a rug, your hat on the peg rail, a guitar, fairy lights, a wood stove with a flickering fire (its chimney smokes outside), a log basket, curtains, a shelf of jars, a sheepskin and drying herbs. **I** or the Home button takes you straight in. The camera frames the room from inside. **E** by the chair or the armchair to sit |
| Sleep | **E** beside the bed, or in the straw of the cattle barn when the rain or the dark catches him out. He climbs under the quilt and dozes off; he wakes in the morning light from the round window. Every 3 days the season turns |
| Weather & time | **R** toggles rain. **Y** jumps to the next season. Hold **T** to make time pass faster |
| Music & sound | **P** opens the Music & sound panel (also the ♪ Music button, bottom right): volume, music and nature levels, music speed (0.5–2×), how fast the day passes (0.5–4×), and a box for your own Spotify or YouTube Music link |
| Other | **M** sound on/off, **B** about & credits, **H** hide help, **Esc** closes a panel. Add `?fps` to the address for a frame-rate meter |

Rain comes on its own on some days. In winter the lake freezes from bank to bank (walk out on it, but it takes a while to stop), the boats are locked in, and **R** brings snow instead of rain.

## How it's made

- `src/sim/`: the water, and what lives in it.
  - `ocean.js`: a spectral ocean (JONSWAP, three tiles, 128² FFTs) solved each frame by **WGSL compute shaders on
    WebGPU**, with a JavaScript version for browsers without it. Swimmer, boats and ships ride the same waves.
  - `shoal.js`: 420 fish, each looking at every other, also a WGSL compute shader (160 in JavaScript).
  - `ripples.js`: a wave equation around the wanderer: steps, strokes, oars and hulls push on it.
  - The picture itself is still drawn by WebGL 2: the world's materials are GLSL patches, which three's WebGPU renderer
    cannot run. WebGPU does the simulation, and its results are read back into textures and buffers.
- Scanned surfaces and models from Poly Haven: `layers.js` (sand, trail, rock and forest floor for the ground, the
  boulders and the mountains), `nature.js` (rocks, stumps, trunks, plants), `khata.js` (grandma's house).
- `src/story/`: the two films. `cinema.js` is a small film engine (shots, cuts, words, lens) that uses the real valley as its
  set; `films.js` holds the shots and the words; `story.js` is the arc you play; `props.js` the lantern and the beacon.
- `src/render/`: the light. Twelve things, kept in every season:
  1. layered noise shapes snow banks along the lanes and lays patches on roofs, trees, horses and the wanderer;
  2. normal maps for tread: his prints, hoof prints and cart lanes press into snow, mud and grass (`ground.js`);
  3. roughness by material: wet ice about 0.2, loose snow 0.9;
  4. soft blue-grey contact shade under everything that stands on something (`film.js`);
  5. one painted evening sky lights the world and is what it reflects (`skymap.js`);
  6. shadows that soften with distance from what casts them, near and far (`shadows.js`);
  7. the lake, and in winter the ice, as a true mirror with cracks and thin snow (`water.js`);
  8. light through snow crests, petals, leaves and grass;
  9. kicked-up snow and dust with weight and air drag (`particles.js`, `ground.js`);
  10. haze that lies near the ground, sun shafts cut by trees, halos round lamps (`air.js`);
  11. motion blur along each pixel's own path, the wanderer kept sharp;
  12. a film print: warm lights, blue shadows, bloom, vignette, grain.
- `woods.js`: ten kinds of tree from scanned branches; past the near ones each is one lit picture, two triangles.
- `src/world/`: the land.
  - Heightfield terrain with baked path, forest and shore masks.
  - A procedural sky dome with clouds, stars and moon.
  - A reflective lake with ripples and rain rings, and ice in winter.
  - The Hotaka range above Kamikochi, from survey data, with snow couloirs and alpenglow.
  - 170k instanced grass blades with wind and trampling, and wildflowers.
  - A recursive tree generator for the blossom and peach trees.
  - The fence and the dock.
  - The treehouse room (`public/models/treehouse_interior.glb`) was modelled in Unreal Engine 5.9 with Geometry
    Script, from Python driven over the Unreal MCP connection. `work/unreal/` holds the scripts:
    - materials;
    - 16 furniture pieces;
    - the room's own lining: beveled floorboards in three tones, plank walls with the door and round window cut
      out, sloped ceiling boards with rafters, a ridge and tie beams, and trim;
    - a wood stove with a fire behind its grill, a copper kettle, a stone hearth with a brick heat shield, a log
      basket, curtains, a wall shelf of jars and a teapot, a sheepskin and drying herbs;
    - a preview level with Lumen lighting, the layout, and the glTF export.
  - Unreal also made two kinds of maps for the room:
    - It baked each piece's ambient occlusion against the whole furnished room (`06_bake_ao.py`, into
      `public/textures/ao/`, on a second UV set).
    - It rendered tiling wood-grain, wood and cloth normal maps and the quilt's patchwork from material graphs
      (`07_textures.py`, into `public/textures/room/`).
  - None of it uses Epic or Fab content, only procedural shapes, colours and noise. The game keeps Unreal's
    colours by material name, adds those maps, and lets the occlusion dim direct lamp and fire light too.
  - The lantern works (`public/models/factory.glb`, `src/world/factory.js`) was also modelled in Unreal (`work/unreal/factory.py`): brick walls in stretcher bond with sawtooth gables, a kawara-tiled sawtooth roof over steel trusses, a stone plinth and steps, an entrance canopy with chōchin and a noren, a boiler and chimney, a steam engine and flywheel, a line shaft with belts to a paper press and a conveyor, drying racks, a glazed office, a wall clock, lamps, pipes and stock. Its brick and concrete were rendered from Unreal material graphs and its occlusion baked against the whole hall. It stands on a levelled yard cut into the meadow slope.
  - The hamlet (`public/models/hamlet.glb`, `work/blender/hamlet.py`) and everything along the ways (`public/models/wayside.glb`, `work/blender/wayside.py`: the azumaya on the ridge, a kasuga-style and a snow-viewing stone lantern, guide posts, the Jizō, hearth, beacon, cattle barn, wood stacks, casks, fishing things) were modelled in Blender for the valley's own period, with occlusion baked there; `src/world/craft.js` joins and dresses them. The .blend files are kept in `work/blender/blend/`. The peak is levelled for it and a vista is cut through the trees below.
  - The same file holds the works' yard (a daihachi handcart with the day's paper, rain tubs with their fire pails, bamboo for the hoops, coal) and the tea bench under its paper umbrella by the lake; `props_factory.glb` has the lantern-makers' benches and stools.
  - `src/render/aged.js` and `patina.js` wear the buildings: scanned surfaces laid over the models in the shader (the grain runs along each board), then soot under roofs, damp at floors, rain runs, dust, and paint that has peeled where it would. `?noage` turns it off.
  - `millworks.js`: the machines of the works, built from `life.js`'s small kit of bevelled boxes, lathed parts, gears, wheels and belts, all geared to one crank angle.
  - `homelife.js`: what stirs in the rooms by itself. Lamps swing on their hooks, curtains, herbs and washing move in the air, kettles steam, clocks keep the valley's time, and sunbeams stand in the windows with dust in them. The clock, washing, rug, sheepskin and drying boards come from Blender (`work/blender/home_props.py`).
- `src/actors/`:
  - The wanderer, an original character built from primitives with procedural animation: walk, run, sit, dangle, fish, shake, pick, sleep.
  - The player's body is your cowboy, rigged by Mixamo, with your 22 Mixamo clips (`public/models/cowboy_anim.glb`, built by `work/build_motions.mjs`). `rig.js` blends them over the wanderer's procedural motion: fishing and branch sitting stay procedural, while walk, run, swim, jump, kneel, lying, sleeping, petting, the bench and the moves are clips. Add `?norig` to see the old body.
  - The third-person camera. Indoors each building says where it may stand; when that changes at once (another room, the tower stair) the difference is carried over and eased away, so it never cuts.
  - Animals: the cow and horse use model clips plus procedural leg bones, the deer and stag use clips, and the bear walks with a vertex-shader gait.
  - Robins and flocks of birds.
- `src/systems/`:
  - Day/night, weather and seasons.
  - `route.js`: a walking route to any point on the map (A* over paths, slopes, bridges and doors, then smoothed), drawn as dots.
  - `places.js`: the small sounds of each place, heard where they are made: clocks, kettles, stoves, belts, the lens clockwork, washing and a halyard in the wind; and what is underfoot indoors (iron, flagstone, boards, wool).
  - Activities: fishing, sitting, shaking, picking, resting and sleeping.
  - Particles: petals, rain, snow, chimney smoke, fireflies.
  - Butterflies and leaping fish.
  - `audio.js`: the mix. Recorded wind, birds, insects, rain, sea and footsteps, driven by the picture: the gust you hear is the gust that crosses the grass, walls take the top off what is outside, thunder follows its flash.
  - `recordings.js`: plays the recordings (`public/sounds/`, built by `work/build_sounds.py`) so that no loop can be heard; `soundbank.js` synthesises what no recording covers, and the plucked melody in the *in* scale. `work/sound_check.mjs` listens to sixteen places and measures them.
- Performance:
  - Static props are merged per material, and the far forest is drawn in 20 big sectors.
  - The resolution adapts to keep the frame rate smooth.

## Dev helpers

URL flags for quick checks: `?play` skips the title, `?hour=18.5`, `?season=0..3`, `?rain`,
`?at=x,z,yaw` places the wanderer, `?room=x,z,deg` puts him inside the treehouse room,
`?act=bench|branch|shore|fish|bed|chair|armchair` starts an activity, and `?clean` hides the UI.
`?ocean=js` runs the water and fish without WebGPU. `work/walls_check.mjs` runs at every wall and object to see that
nothing can be walked through, `work/ocean_check.mjs` compares the WGSL solvers with the JavaScript ones, and
`work/check_all.mjs` plays through the whole game, `work/story_check.mjs` the story from the first step to the last page, and
`work/isle_check.mjs` the bridge, the islet and the ice. `work/living_check.mjs` measures the small things: how he
walks, that animals are solid, a tapped route run by itself, the works at work, clocks, lamps, the tower camera, the beacon's light
and the sounds of each place. `work/room_check.mjs` renders the room scenes in one headless session.

`work/shot.mjs` takes headless screenshots. `test/viewer.html` and `test/wanderer.html` show the models on their own.

## Your own music

Press **P**, paste a Spotify or YouTube / YouTube Music link (a track, album, playlist or video) and
press Play. The player sits in a small dock at the bottom right and stays there when you close the
panel. Minimise it with **–**, stop it with **×**.

With **Pause the valley's music while mine plays** on (the default), the valley's own music fades out
whenever your music is actually playing and comes back when you pause it. Wind, birds and rain stay on, a
little quieter. If the player's API can't load, the valley's music stays down while the dock is open.

The player needs an internet connection. Spotify plays whole songs only when you're logged in to
Spotify in the same browser; otherwise it plays 30-second previews. Some YouTube videos have embedding
turned off by their owner and won't play here.

Your sound settings and the last link are remembered in this browser (`localStorage`, key
`yugure-settings-v1`).

## Credits

Press **B** in the valley for the About panel and credits. The full list, with licences and the
open questions, is in [CREDITS.md](CREDITS.md). Entries live in `src/data/credits.js`.
