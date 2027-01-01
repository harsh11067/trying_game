# Credits

Yūgure is a personal project, free to play (the store page may take donations). This file lists every third-party asset in it. The
same list appears in the game: press **B** for About. The list lives in `src/data/credits.js`, so add
an entry there and here whenever a new asset goes in.

## 3D models

| Asset | Author | Licence | Notes |
|---|---|---|---|
| Realistic cow | iRahulRajput | CC-BY 4.0 | Sketchfab. Animated with the model's own clips, plus procedural leg bones in code |
| Painted horse (rigged) | kenchoo ("Horse") | CC-BY | <https://sketchfab.com/3d-models/041e84c8a0c34944a38b948a2c58fc0f>. Modified: rigged to this project’s own gait, textures packed |
| Deer & Stag (animated) | Quaternius | CC0 | From the Ultimate Animated Animals pack |
| Cowboy (player character) | cowboy.zip you supplied ("Perso", made in Blender, French texture names), author unknown | unconfirmed | No rig in the original: a Mixamo-style skeleton, region-gated skin weights and 1–2K textures were added in Blender. The procedural gait drives it through `src/actors/retarget.js` |
| Cowboy motions (22 clips) | Adobe Mixamo: its auto-rig of the cowboy plus 22 animations, which you downloaded as FBX | Mixamo terms of use (royalty-free in projects; the raw files may not be redistributed on their own) | `work/build_motions.mjs` turns them into `public/models/cowboy_anim.glb`; `src/actors/rig.js` blends them over the procedural gait |
| Black bear (animated) | WildMesh_3D ("Bear Animated Cel Shading 3D Model") | CC-BY | <https://sketchfab.com/3d-models/3befd34f44924848a75c3217c0bf3d3e>. Modified: converted to glTF with its walk/run/idle clips, decimated and given 1K textures in Blender |
| Hummingbird (flying) | upierce (jackie glade) ("Flying Hummingbird") | CC-BY | <https://sketchfab.com/3d-models/4c308142b6e146e892582b9c6025a92d>. Modified: converted and decimated in Blender; hovers at the blossom and orchard trees in spring and summer |
| Grey heron | Made for this project | — | Modelled and rigged in Blender (`work/blender/heron_build.py`) |
| Treehouse room: furniture, lining, stove, hearth, curtains… with baked occlusion and detail textures | Made for this project | — | Modelled by script in Unreal Engine 5.9 with Geometry Script (`work/unreal/`), exported to glTF; Unreal baked the occlusion maps and rendered the grain, weave and quilt textures from procedural material graphs. No Epic or Fab content. The painting on the wall is your image "Cozy Japanese Countryside at Sunset" |
| The lantern works (brick mill, machines, roof, yard), with baked occlusion and brick and concrete textures | Made for this project | — | Modelled by script in Unreal Engine 5.9 with Geometry Script (`work/unreal/factory.py`), exported to glTF. No Epic or Fab content |
| The hamlet: two thatched farmhouses and a hut, with verandas, ricks, wood and tools | Made for this project | — | Modelled by script in Blender 5.3 (`work/blender/hamlet.py`, `th_lib.py`), occlusion baked there; the thatch is Poly Haven's scan `riet_01` |
| The wayside: resting place on the ridge, stone lanterns, guide posts, Jizō in his shelter, hearth, beacon, cattle barn, wood stacks, casks, fishing things, tea under a paper umbrella by the lake; the works' yard (handcart, rain tubs with their fire pails, bamboo, coal) | Made for this project | — | Modelled by script in Blender 5.3 (`work/blender/wayside.py`), occlusion baked there. The words on the guide posts are set in Shippori Mincho (`work/signs.py`) |
| The lantern-makers' benches and stools | Made for this project | — | Modelled by script in Blender 5.3 over the Blender MCP connection, weathered in vertex colours |
| Eurasian robin | Nestaeric | CC-BY 4.0 | Sketchfab |
| The grain mill below grandmother's house ("Water Mill") | denj666 | CC-BY 4.0 | <https://sketchfab.com/3d-models/cd95a56862524df288ce75ace57c19ee>. Modified: taken into its moving parts, simplified, textures packed into one sheet (`work/blender/finds.py`). The flume, footing and water are this project's own |
| The well at the first farmhouse ("well wooden Village - 13MB") | ahmagh2e | CC-BY | <https://sketchfab.com/3d-models/d631c9a4fe304a2eb53a1a08854e0939>. Modified: simplified, textures packed, tinted. The bucket, rope and curb stones are this project's own |
| The old bare tree on the knoll ("Winter Old Tree 150k 3d model free") | iGauravRajput | CC-BY | <https://sketchfab.com/3d-models/fe66688cc59146ffb10390a8df406e81>. Modified: simplified, textures packed |
| Moths at the lanterns ("Lunamoth - Stylized animated model") | Meleagors | CC-BY | <https://sketchfab.com/3d-models/c28c7a2239c743b58e3ce55d0ad5eaeb>. Modified: simplified; the wing beat is this project's own |
| The treehouse from outside: braces, lookout, ladder, hoist, wisteria, swing; the lighthouse's doors | Made for this project | — | Modelled by script in Blender 5.3 (`work/blender/treehouse_out.py`, `lh_doors.py`) |
| The bison in the meadow ("Animated Free Bison") | AneesAnimates | CC-BY | Sketchfab. Modified: simplified, recoloured (`work/blender/beasts.py`) |
| The macaws ("Parrot") | sdpm | CC-BY | <https://sketchfab.com/3d-models/eedf3a271ae742129282ff74ab8603f9>. Modified: simplified, one of them recoloured. The skeleton, the feathered wings and all movement are this project's own (`work/blender/macaw.py`, `src/actors/parrots.js`) |
| The horses' stone basin ("Pompeii Fountain I 4 15") | artfletch | CC-BY | <https://sketchfab.com/3d-models/4a7388b8d00d41f8a021fb90640c001e>. Modified: simplified, recoloured (`work/blender/beasts.py`); the water is this project's own |
| The horses' corner (rail, hay rack, saddle, buckets, salt) and the miller's sacks and tools | Made for this project | — | Modelled by script in Blender 5.3 (`work/blender/stable.py`) |
| Boulders, wildflower atlas | dotatdat80 ("DAE Diorama - FOREST LONER") | CC-BY | <https://sketchfab.com/3d-models/a0430ad032f6431ba4bc346acfe69903>. Modified: pieces cut from the diorama in Blender. The boulders were subdivided and displaced |
| Big old tree | iGauravRajput ("Low poly big old tree 3d model free") | CC-BY | <https://sketchfab.com/3d-models/0fa336169ce544cd9125cb8103cc228c>. Modified: trunk decimated from 28.5k to 4.2k triangles in Blender. The leaf cards are recoloured by season in the shader |
| Ponderosa pines | Jagobo ("Pine Forest at Sunset") | CC-BY | <https://sketchfab.com/3d-models/bef89be6b189456095db79107045d726>. Modified: three mature trees and two young ones were taken from the stand. Their branches were decimated in Blender |
| Photo grass clumps (field grass, sedges, rushes) | dotatdat80 ("DAE Diorama - FOREST LONER") | CC-BY | <https://sketchfab.com/3d-models/a0430ad032f6431ba4bc346acfe69903>. Modified: its grass sprite atlas, recombined with the opacity map into `public/textures/grass_atlas.webp` (`work/build_grass_atlas.py`) and re-tinted per season in the shader |
| Grass blades, strands and lush ground texture | Jagobo ("Pine Forest at Sunset") | CC-BY | <https://sketchfab.com/3d-models/bef89be6b189456095db79107045d726>. Modified: blade textures packed into the same atlas; its grass photo is tiled (anti-tiling, re-tinted) under the meadows as `public/textures/grass_ground.jpg` |
| Grandma’s house: the building, tower, boat, boat shed, terrace and garden | ArtKosik ("DAE Diorama - Grandma's House") | CC-BY | <https://sketchfab.com/3d-models/39c87aee367943c48b0fd351a6bcc4bf>. Modified: taken apart in Blender (`work/blender/khata.py`): real walls, floors, doors that swing, two rooms, a clay stove, and the boat made rowable. Packed by `work/khata_pack.mjs` |
| Birch, beech, oak, poplar, willow, pine, hazel and thicket | deni_spa ("Gravel Rally tree pack (27 trees, 3 seasons)") | CC-BY | <https://sketchfab.com/3d-models/65da19fc1a4449a988f8dbaf2513ae59>. Modified: `work/rally_pack.mjs` makes one piece of each tree, turns the leaf normals outward and keeps only light and dark; the season colours them in the shader |
| The East Indiaman out at sea | jungle_jim ("Dutch VOC Ship") | CC-BY | <https://sketchfab.com/3d-models/5d61edab882b48b29f60ac73d15fd03b>. Modified: simplified and repacked by `work/new_pack.mjs`; sails far out beyond the lighthouse |
| The arched bridge to the islet | HappyMorgan ("Japanese Bridge") | CC-BY | <https://sketchfab.com/3d-models/34319c40a3324283828ef2def097dbc7>. Modified: its shape, dressed in Poly Haven's scanned planks and beams; `src/world/bridge.js` |

Other models added later by the wildlife work (more birds and animals) are listed in
`src/data/credits.js` as they go in. Mirror them here.

## Poly Haven (CC0)

These come from [Poly Haven](https://polyhaven.com) under CC0. No credit is required; it is given gladly. Models were
simplified and packed by `work/khata_pack.mjs`, ground surfaces by `work/ground_pack.py`.

**Grandma’s house: furniture and kitchen things**

| Author | Assets |
|---|---|
| Aron Łyczek | Vintage Day Bed |
| Balen | Wooden Broom |
| James Ray Cock | Antique Ceramic Vase 01, Wooden Bucket 01, Wooden Lantern 01 |
| Jan Martens | Carved Wooden Plate |
| Kirill Sannikov | Painted Wooden Bench, Painted Wooden Cabinet, Painted Wooden Cabinet 02, Painted Wooden Chair 02, Painted Wooden Nightstand, Painted Wooden Shelves, Painted Wooden Sofa, Painted Wooden Stool, Painted Wooden Table |
| Kuutti Siitonen | Jug 01, Pot Enamel 01, Wicker Basket 01, Wicker Basket 02, Wooden Bowl 02, Yellow Onion |
| Monsta3D | Vintage Oil Lamp |
| Oliver Harries | Food Apple 01, Wooden Bowl 01 |
| PierreB3D | Fishermans Hat |
| Rico Cilliers | Brass Pot 01, Brass Pot 02, Treasure Chest |
| Rico Cilliers & Yann Kervran | Mantel Clock 01 |
| Sofia Pahaoja | Spinning Wheel 01 |

**Rocks, stumps, fallen trunks, wild plants, the fire ring by the lake**

| Author | Assets |
|---|---|
| Jenelle van Heerden & Rico Cilliers | Dead Tree Trunk 02 |
| Kless Gyzen | Rock Moss Set 01, Rock Moss Set 02 |
| Rico Cilliers & Rob Tuytel | Celandine 01, Dandelion 01, Nettle Plant |
| Rob Tuytel | Tree Stump 01 |
| Sebastian Platen | Stone Fire Pit |

**Fir boughs**

| Author | Assets |
|---|---|
| Rico Cilliers & Rob Tuytel | Fir Tree 01 (its scanned twigs, put together into branches by `work/tree_atlas.py`: the firs, the spruces and the great cedars) |

**Surfaces: sand, trail, rock face, forest floor, plaster, floorboards, planks, beams**

| Author | Assets |
|---|---|
| Amal Kumar | Rocky Trail |
| Charlotte Baglioni & Jenelle van Heerden | Old Wooden Floor 02 |
| Dario Barresi & Rico Cilliers | Rock Face 03 |
| Rob Tuytel | Brown Planks 03, Coast Sand 01, Forest Ground 01, Rough Wood, White Plaster Rough 01 |

**Worn surfaces** (`public/textures/aged/`, packed by `work/aged_textures.py`, used by `src/render/aged.js`): [factory_brick](https://polyhaven.com/a/factory_brick), [rusty_metal_04](https://polyhaven.com/a/rusty_metal_04), [metal_plate_02](https://polyhaven.com/a/metal_plate_02), [monastery_stone_floor](https://polyhaven.com/a/monastery_stone_floor), [wood_table_worn](https://polyhaven.com/a/wood_table_worn), [rough_wood](https://polyhaven.com/a/rough_wood), [white_plaster_rough_02](https://polyhaven.com/a/white_plaster_rough_02), [japanese_stone_wall](https://polyhaven.com/a/japanese_stone_wall), [roof_slates_02](https://polyhaven.com/a/roof_slates_02), [wood_peeling_paint_weathered](https://polyhaven.com/a/wood_peeling_paint_weathered), [riet_01](https://polyhaven.com/a/riet_01) (thatch, by Rob Tuytel). By Amal Kumar, Charlotte Baglioni, Dario Barresi, Dimitrios Savva, Rico Cilliers and Rob Tuytel.

## Land survey

The mountains across the water are a real place: the Hotaka range above Kamikochi in the Japanese Alps, at a little over
half its size (`work/alps_pack.py`). The heights come from [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/)
on AWS (Mapzen / [Tilezen Joerd](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)): global GMTED2010 and
SRTM terrain data courtesy of the U.S. Geological Survey.

## Type

| Font | Designer | Licence |
|---|---|---|
| [Shippori Mincho](https://github.com/fontdasu/ShipporiMincho) | FONTDASU (The Shippori Mincho Project Authors) | SIL Open Font License 1.1 |
| [Zen Kaku Gothic New](https://github.com/googlefonts/zen-kakugothic) | Yoshimichi Ohira | SIL Open Font License 1.1 |

Both are self-hosted through the `@fontsource` npm packages, and only the Latin subsets load. The 夕暮れ
on the title is a three-glyph subset of Shippori Mincho, made with fonttools and stored at
`src/ui/fonts/yugure-kanji.woff2`. Its licence is copied next to it. Under the OFL a subset is a
Modified Version, so it is served under a different family name ("Yugure Kanji") and not the reserved
name.

## Software

| | | |
|---|---|---|
| [three.js](https://threejs.org) | three.js authors | MIT |
| [cannon-es](https://github.com/pmndrs/cannon-es) | pmndrs, after cannon.js by Stefan Hedman | MIT |
| [Vite](https://vite.dev) | Vite team | MIT (build tool) |
| [Blender](https://www.blender.org) | Blender Foundation | GPL (a tool, used to prepare and convert models; none of its code ships) |
| [Unreal Engine 5.9](https://www.unrealengine.com) | Epic Games | Unreal Engine EULA (a tool, used to model and export the room's furniture and the lantern works; no engine code or Epic content ships) |
| Mesh | your own language (`mesh-lang.zip`) | MIT (a tool: `work/mesh/lake.world`, run by `work/ice_map.mjs`, works out where the lake freezes and thaws first; only the resulting picture ships) |
| glTF Transform, FBX2glTF | their authors | MIT / BSD (build tools) |

## Recordings

Real places, downloaded for this project. Each was cut, filtered, levelled and re-encoded by `work/build_sounds.py`; the originals are not in the
repository (`/sound/` is git-ignored).

| What it is in the game | Recorded by | Licence | From |
| --- | --- | --- | --- |
| Wind in pines, by a lake | Moonlight Dancer | CC0 1.0 | <https://freesound.org/s/264083/> |
| Open wind and winter gusts | WhiteNoiseSleeper | CC0 1.0 | <https://freesound.org/s/725604/> |
| Wind in leaves, and the tree house’s creaking boards (“TreeHouseDuringWindStorm”) | daveincamas | CC-BY 4.0 | <https://freesound.org/s/62056/> |
| Birds by day (“Rocky Mountain outdoors, wind and birds”) | petebuchwald | CC0 1.0 | <https://freesound.org/s/288899/> |
| Summer meadow | TRP | CC0 1.0 | <https://freesound.org/s/717573/> |
| Autumn crickets, and a far-off cow (“Barred owls, cow, wind, & fall field crickets”) | naturenutt | CC-BY 4.0 | <https://freesound.org/s/216135/> |
| Sea and lake water (“Sea, Bogatell dock”) | mcarrillomoreno | CC0 1.0 | <https://freesound.org/s/548274/> |
| Steps on a dusty road | tec_studio | CC-BY 4.0 | <https://freesound.org/s/362137/> |
| Steps on stone | Dengue800 | CC0 1.0 | <https://freesound.org/s/738035/> |
| A camp fire (“Campfire, close, long, crackling”) | newlocknew | CC-BY 4.0 | <https://freesound.org/s/730704/> |
| The boiler under the works (“Boiler room, three ambiences”) | be_a_hero_not_a_patriot | CC0 1.0 | <https://freesound.org/s/460789/> |
| Wading (“Footsteps in shallow beach water”) | nickcase | CC0 1.0 | <https://freesound.org/s/553159/> |
| Cows close by (“Cow moo 2”) | spurioustransients | CC0 1.0 | <https://freesound.org/s/513558/> |
| A train far off at night (“Steam train leaving Moor St station”) | keithpeter | CC0 1.0 | <https://freesound.org/s/125211/> |
| The music box (“Lost Diary (BGM)”) | christmaskrumble666 | CC0 1.0 | <https://freesound.org/s/763521/> |
| Dawn chorus, rain and thunder, a forest stream and a brook, mountain evening, tawny owl, horse, falling stones, a mill wheel, a hearth, and steps in snow, leaves, grass, gravel, mud and on boards | Joseph Sardin, BigSoundBank.com | CC0 1.0 | <https://bigsoundbank.com/> |

Some files that came with them are **not** used: `558659` (it mixes in non-commercial material), `107625` (Sampling+ 1.0), and `501730`, `647284`, the
WildMesh_3D horse and the AnimalMesh "Parrot-2" (all CC BY-NC, non-commercial).

## Your own music

The Spotify and YouTube players in the **P** panel are the services' official embeds. Nothing from
them is bundled. They load only when you paste a link, and their terms apply.

## Made in code for this project

Everything not listed above is generated procedurally: the terrain, sky, clouds, stars, lake and
ice, grass and flowers, the blossom and fruit trees, the cedars' trunks, the treehouse, huts, lanterns, fence and dock, the
wanderer and their animation, the birds' flocking, petals, rain, snow, smoke and fireflies. The
music is synthesised, and so is every sound that no recording covers: steps on iron and wool, the machines and clocks,
frogs, cicadas and some of the birds.

## Open questions

- **Cowboy (the player character): author and licence unconfirmed.** The archive (`Perso.fbx`) names nobody. Find the page it was
  downloaded from and fill it in here and in `src/data/credits.js`. Every other model's page was found on 1 January 2027 by name and triangle count.
- **The far ship and the hummingbird** were matched by name; the other looked-up models by name and by their exact triangle count as well, or by
  the author's name inside the file.
- Assets that were looked at but left out are not in the game and are not listed.
