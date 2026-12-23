// Every third-party asset in the valley, shown in the About panel (B).
// Add one entry per asset as it goes in: { what, who, license, link?, note?, kind? }.
// kind groups the About list: 'model' (default when omitted), 'sound', 'font' or 'library'.
// Everything not listed here (terrain, sky, water, trees, treehouse, village, the wanderer,
// all sound and music) is made procedurally in code for this project.
export const CREDITS = [
  { what: 'Realistic cow', who: 'iRahulRajput', license: 'CC-BY 4.0' },
  { what: 'Painted horse (rigged)', who: 'Sketchfab upload — author to be confirmed', license: '' },
  { what: 'Deer & Stag (animated)', who: 'Quaternius', license: 'CC0' },
  { what: 'Cowboy (player character)', who: 'your cowboy.zip (“Perso”, Blender-made, French texture names) — author unknown', license: 'unconfirmed', note: 'rigged and skin-weighted for this project in Blender; textures resized to 1–2K' },
  { what: 'Cowboy motions (20 clips)', who: 'Adobe Mixamo — auto-rig and animations, downloaded by you as FBX', license: 'Mixamo terms (free to use in projects)', note: 'run, jump, swim, kneel, sit, lie, sleep, pet, stretch, falls, strut and stick moves; converted to cowboy_anim.glb' },
  { what: 'Black bear (animated)', who: 'Sketchfab upload “Bear Animated (cel shading)” — author unknown', license: 'unconfirmed', note: 'converted, decimated and re-textured in Blender' },
  { what: 'Hummingbird (flying)', who: 'Sketchfab upload “Flying hummingbird” — author unknown', license: 'unconfirmed', note: 'converted and decimated in Blender' },
  { what: 'Old barn (scan)', who: 'Sketchfab upload “The free cars barn” — author unknown', license: 'unconfirmed', note: 'decimated from 1M to 7.6k triangles in Blender' },
  { what: 'Grey heron', who: 'modelled and rigged for this project in Blender', license: '—' },
  { what: 'Treehouse room furniture', who: 'modelled by script for this project in Unreal Engine 5.9 (Geometry Script)', license: '—', note: 'bed, table, chairs, shelf, chest, rug, lantern, fairy lights, wood stove, hearth, curtains, the floorboards and plank walls and more, with occlusion baked and grain, weave and quilt textures rendered in Unreal; no Epic or Fab content. The painting is your “Cozy Japanese Countryside at Sunset”' },
  { what: 'The lantern works & the summit lookout', who: 'modelled by script for this project in Unreal Engine 5.9 (Geometry Script)', license: '—', note: 'brick mill with sawtooth kawara roof, boiler, steam engine, line shaft, press, conveyor, racks, office and clock; the azumaya pavilion on the ridge; occlusion baked and brick and concrete textures rendered in Unreal; no Epic or Fab content' },
  { what: 'Trail, summit & yard props', who: 'modelled by script for this project in Blender 5.3', license: '—', note: 'marker posts, signposts, stone tōrō, boulders, cairn, log bench, campfire, stepping stones; woodpile, handcart, fire buckets, bamboo rack, coal, rain tub, lantern-maker’s benches' },
  { what: 'Eurasian robin', who: 'Nestaeric', license: 'CC-BY 4.0' },
  { what: 'Grandma’s house (building, tower, boat, garden)', who: '“DAE Diorama – Grandma’s House” — author probably Artem Kosik (from the file names)', license: 'unconfirmed', note: 'taken apart in Blender: rooms, doors that open, a boat that rows' },
  { what: "Grandma’s house: furniture and kitchen things", who: "Poly Haven: Aron Łyczek, Balen, James Ray Cock, Jan Martens, Kirill Sannikov, Kuutti Siitonen, Monsta3D, Oliver Harries, PierreB3D, Rico Cilliers, Sofia Pahaoja, Yann Kervran", license: 'CC0', link: 'https://polyhaven.com' },
  { what: "Rocks, stumps, fallen trunks, wild plants, the lake table and fire ring", who: "Poly Haven: Jenelle van Heerden, Kless Gyzen, Rico Cilliers, Rob Tuytel, Sebastian Platen, Ulan Cabanilla", license: 'CC0', link: 'https://polyhaven.com' },
  { what: "Surfaces: sand, trail, rock face, forest floor, plaster, floorboards, planks, beams", who: "Poly Haven: Amal Kumar, Charlotte Baglioni, Dario Barresi, Jenelle van Heerden, Rico Cilliers, Rob Tuytel", license: 'CC0', link: 'https://polyhaven.com' },
  { kind: 'font', what: 'Shippori Mincho', who: 'FONTDASU (The Shippori Mincho Project Authors)', license: 'SIL OFL 1.1', link: 'https://github.com/fontdasu/ShipporiMincho' },
  { kind: 'font', what: 'Zen Kaku Gothic New', who: 'Yoshimichi Ohira', license: 'SIL OFL 1.1', link: 'https://github.com/googlefonts/zen-kakugothic' },
  { kind: 'library', what: 'three.js', who: 'three.js authors', license: 'MIT', link: 'https://threejs.org' },
  { kind: 'library', what: 'Blender', who: 'Blender Foundation', license: 'GPL (tool only, used to prepare models)', link: 'https://www.blender.org' },
  { what: 'Camp table, picnic, bucket, boulders & wildflower atlas', who: 'Sketchfab upload “DAE Diorama – Forest Loner” — author unknown (source file credits “Do Tat Dat”)', license: 'unconfirmed', note: 'pieces cut from the diorama in Blender; boulders subdivided and displaced, log stools modelled for this project' },
  { what: 'Big old tree', who: 'Sketchfab upload “Low poly big old tree” — author unknown', license: 'unconfirmed', note: 'trunk decimated 28.5k → 4.2k triangles in Blender; leaves recoloured by season in the shader' },
  { what: 'Ponderosa pines', who: 'Sketchfab upload “Pine forest at sunset” — author unknown (trees made with Florasynth)', license: 'unconfirmed', note: 'three mature trees and two young ones taken from the stand, branches decimated in Blender' },
  { what: 'Photo grass clumps (field grass, sedges and rushes)', who: 'Sketchfab upload “DAE Diorama – Forest Loner” — author unknown (source file credits “Do Tat Dat”)', license: 'unconfirmed', note: 'grass sprite atlas recombined into a texture atlas and re-tinted per season in the shader' },
  { what: 'Grass blades, strands and lush ground texture', who: 'Sketchfab upload “Pine forest at sunset” — author unknown', license: 'unconfirmed', note: 'blade textures packed into the grass atlas; the ground photo is tiled under the meadows' },
];
