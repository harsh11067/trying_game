# How Yūgure is made

[Back to the front page](../README.md)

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
  - The player's body is a cowboy model rigged by Mixamo, with 22 Mixamo clips (`public/models/cowboy_anim.glb`, built by `work/build_motions.mjs`). `rig.js` blends them over the wanderer's procedural motion: fishing and branch sitting stay procedural, while walk, run, swim, jump, kneel, lying, sleeping, petting, the bench and the moves are clips. Add `?norig` to see the old body.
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
