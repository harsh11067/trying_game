// Years of use, laid over the models of the mill, the lighthouse and the home. Every surface gets a photographed material
// (Poly Haven, packed by work/aged_textures.py): its grain, its hollows and its shine; the model keeps its own colour, which the
// photograph is laid over. On top comes what time does to a room:
//   paint     flakes where the photographed paint has flaked, down to the rust or the bare wood
//   soot      gathers toward the ceiling, damp and dirt climb from the floor, rain and rust run down the walls
//   grime     sits in the corners (the baked occlusion says where they are), dust on whatever faces up
// A material is asked for by the name the models give it (Iron, Timber, Plaster …): LOOKS below. Everything is worked out in the
// building's own frame, in metres, so a wall and the post against it age as one.
import * as THREE from 'three';
import { trackU } from './ground.js';

// what the packer measured: metres a tile covers, mean linear colour, mean brightness of its paint
const SCAN = {
  brick: { m: 1.5, mean: [0.2535, 0.1614, 0.1025] }, rust: { m: 2.0, mean: [0.1057, 0.0739, 0.0567], paint: 0.13 }, plate: { m: 2.0, mean: [0.0879, 0.0655, 0.0475] }, flags: { m: 1.8, mean: [0.1281, 0.0883, 0.0613] },
  wood: { m: 0.55, mean: [0.086, 0.0287, 0.0076] }, timber: { m: 0.5, mean: [0.1274, 0.1072, 0.084] }, lime: { m: 1.0, mean: [0.1757, 0.1652, 0.0745], grey: 0.78 }, stone: { m: 1.9, mean: [0.1884, 0.1754, 0.1511], grey: 0.2 },
  slates: { m: 3.0, mean: [0.2344, 0.2006, 0.155] }, paintwood: { m: 0.762, mean: [0.0756, 0.0598, 0.0437], paint: 0.037 }, thatch: { m: 2.5, mean: [0.0987, 0.0882, 0.0752], grey: 0.35 },
};
// name → t the scan, c the colour (else the model's own), s metres a tile (else its real size), k how strongly the photograph shows,
// n its relief, r [least, most] roughness, flake 0..1 how much of the paint has gone, box: laid on by the wall's direction, not the model's own mapping
export const LOOKS = {
  Brick: { t: 'brick', c: '#7d5a49', k: 1, n: 1.15, r: [0.72, 1] }, BrickDark: { t: 'brick', c: '#4d3a32', k: 1, n: 1.1, r: [0.6, 1] },
  Stone: { t: 'stone', c: '#8b857a', k: 1, n: 0.9, r: [0.75, 1], box: 1 }, Stone2: { t: 'stone', c: '#77716a', k: 1, n: 0.9, r: [0.75, 1], box: 1 },
  Granite: { t: 'lime', c: '#928e86', k: 0.75, n: 1.3, r: [0.7, 0.98], s: 1.7, box: 1 }, GraniteDark: { t: 'lime', c: '#6d6a65', k: 0.75, n: 1.3, r: [0.7, 0.98], s: 1.7, box: 1 },
  Concrete1: { t: 'flags', c: '#6f665b', k: 1, n: 0.9, r: [0.55, 0.95], box: 1 }, Concrete2: { t: 'flags', c: '#6f665b', k: 1, n: 0.9, r: [0.55, 0.95], box: 1 },
  Plaster: { t: 'lime', c: '#e0d9ca', k: 0.6, n: 0.8, r: [0.82, 1], s: 1.6, box: 1 }, White: { t: 'lime', c: '#e4dece', k: 0.55, n: 0.8, r: [0.8, 1], s: 1.8, box: 1 }, PlasterIn: { t: 'lime', c: '#d3c8b2', k: 0.42, n: 0.55, r: [0.84, 1], s: 1.5, box: 1 },
  Paint: { t: 'paintwood', c: '#34524a', flake: 0.42, n: 0.9 }, Red: { t: 'rust', c: '#8a3226', flake: 0.36, n: 0.5, s: 0.9 }, Dark: { t: 'plate', c: '#2a2724', k: 0.9, n: 0.6, r: [0.45, 0.85], metal: 0.3, s: 0.9 }, Verdigris: { t: 'rust', c: '#5c8a78', flake: 0.3, n: 0.5, s: 1.6 },
  Kawara: { t: 'lime', c: '#474a4c', k: 0.8, n: 0.5, r: [0.5, 0.9], s: 1.9, box: 1 }, Tile: { t: 'slates', c: '#5d6064', k: 1, n: 1, r: [0.55, 0.9], s: 2.2 },
  Steel: { t: 'rust', c: '#3b403d', flake: 0.42, n: 0.7, s: 1.1 }, SteelDark: { t: 'rust', c: '#2c2e2d', flake: 0.4, n: 0.7, s: 1.1 },
  Iron: { t: 'plate', c: '#4a423b', k: 0.95, n: 0.8, r: [0.38, 0.86], metal: 0.55, s: 1.3 }, StairIron: { t: 'rust', c: '#56645d', flake: 0.34, n: 0.6, s: 1.3 }, HouseIron: { t: 'plate', c: '#2e2a27', k: 0.9, n: 0.7, r: [0.42, 0.85], metal: 0.4, s: 0.9 },
  PaintGreen: { t: 'rust', c: '#3d5a4c', flake: 0.45, n: 0.8, s: 1.2 }, PaintRed: { t: 'rust', c: '#7a2a20', flake: 0.45, n: 0.8, s: 0.9 }, SeaPaint: { t: 'paintwood', c: '#41564f', flake: 0.5, n: 0.8 }, PaintWood: { t: 'paintwood', c: '#3f5a50', flake: 0.45, n: 0.9 },
  Door: { t: 'paintwood', c: '#37514a', flake: 0.42, n: 0.9 }, Shutter: { t: 'paintwood', c: '#3b564d', flake: 0.46, n: 0.9 },
  Enamel: { t: 'rust', c: '#38554c', flake: 0.24, n: 0.35, s: 0.9 }, EnamelIn: { t: 'rust', c: '#d3cab4', flake: 0.16, n: 0.3, s: 0.9 },
  Brass: { t: 'plate', c: '#9a7a3e', k: 0.9, n: 0.4, r: [0.3, 0.72], metal: 0.75, s: 0.7 }, Copper: { t: 'plate', c: '#8a5236', k: 1, n: 0.45, r: [0.36, 0.8], metal: 0.65, s: 0.9 },
  Timber: { t: 'timber', c: '#6d5b48', k: 1, n: 1, r: [0.7, 1], s: 0.8 }, DarkWood: { t: 'wood', c: '#4a3324', k: 0.95, n: 0.8, r: [0.5, 0.92] }, Wood: { t: 'wood', c: '#6b4a33', k: 0.95, n: 0.8, r: [0.48, 0.92] }, PaleWood: { t: 'wood', c: '#8d6c4c', k: 0.85, n: 0.8, r: [0.5, 0.94] },
  Beam: { t: 'timber', c: '#4b3a2c', k: 1, n: 1, r: [0.7, 1], s: 0.7 }, Floor: { t: 'wood', along: 1, c: '#5b422e', k: 1, n: 1, r: [0.42, 0.95] }, Floor1: { t: 'wood', along: 1, c: '#5b422e', k: 1, n: 1, r: [0.42, 0.95] }, Floor2: { t: 'wood', along: 1, c: '#654a33', k: 1, n: 1, r: [0.42, 0.95] }, Floor3: { t: 'wood', along: 1, c: '#4c3727', k: 1, n: 1, r: [0.42, 0.95] },
  Board1: { t: 'timber', along: 1, c: '#7a6048', k: 1, n: 0.9, r: [0.72, 1], s: 0.75 }, Board2: { t: 'timber', along: 1, c: '#6b533d', k: 1, n: 0.9, r: [0.72, 1], s: 0.75 }, Board3: { t: 'timber', along: 1, c: '#866b50', k: 1, n: 0.9, r: [0.72, 1], s: 0.75 },
  Bark: { t: 'timber', k: 0.8, n: 1.2, r: [0.85, 1] }, Leather: { t: 'plate', c: '#4d3524', k: 0.7, n: 0.3, r: [0.5, 0.85], s: 0.6 }, Wicker: { t: 'timber', c: '#80633f', k: 0.6, n: 0.4, r: [0.8, 1] }, Clay: { t: 'lime', c: '#8a5138', k: 0.6, n: 0.5, r: [0.75, 1], s: 0.7, box: 1 },
  Grout: { t: 'lime', k: 0.6, n: 0.6, r: [0.85, 1] }, Paper: { t: 'lime', c: '#cdbf9f', k: 0.34, n: 0.15, r: [0.85, 1], s: 0.8 }, Chart: { t: 'lime', c: '#bda97c', k: 0.4, n: 0.1, r: [0.8, 1], s: 0.9 }, Sack: { t: 'lime', c: '#8b7756', k: 0.55, n: 0.5, r: [0.9, 1], s: 0.6, box: 1 }, Canvas: null,
  Book1: { t: 'plate', c: '#5a2f28', k: 0.7, n: 0.25, r: [0.6, 0.95], s: 0.4 }, Book2: { t: 'plate', c: '#2f3d35', k: 0.7, n: 0.25, r: [0.6, 0.95], s: 0.4 }, Book3: { t: 'plate', c: '#6d5a33', k: 0.7, n: 0.25, r: [0.6, 0.95], s: 0.4 }, Book4: { t: 'plate', c: '#28323f', k: 0.7, n: 0.25, r: [0.6, 0.95], s: 0.4 },
  // the house in the tree (Blender, world/treehome.js)
  Deck: { t: 'timber', c: '#8a745a', k: 1, n: 1, r: [0.7, 1], s: 0.75 }, Cedar: { t: 'timber', c: '#7d6a55', k: 1, n: 1, r: [0.72, 1], s: 0.75 }, Hewn: { t: 'timber', c: '#6a5238', k: 1, n: 1.1, r: [0.66, 1], s: 0.6 }, Charred: { t: 'timber', c: '#3b332c', k: 0.85, n: 1.5, r: [0.5, 0.92], s: 0.45 },
  Shake: { t: 'timber', c: '#625c53', k: 1, n: 1.25, r: [0.76, 1], s: 0.55 }, Bamboo: { t: 'timber', c: '#8f7c4c', k: 0.35, n: 0.2, r: [0.38, 0.72], s: 0.9 }, BambooOld: { t: 'timber', c: '#75694c', k: 0.5, n: 0.35, r: [0.5, 0.85], s: 0.9 }, Straw: { t: 'timber', c: '#94794a', k: 0.7, n: 0.8, r: [0.9, 1], s: 0.22 },
  TBark: { t: 'timber', c: '#6b5843', k: 0.9, n: 1.6, r: [0.85, 1], s: 0.35 }, Glaze: { t: 'lime', c: '#4b5047', k: 0.5, n: 0.25, r: [0.22, 0.55], s: 0.9, box: 1 }, RiverStone: { t: 'lime', c: '#6d6a62', k: 0.85, n: 1.5, r: [0.66, 0.97], s: 0.9, box: 1 }, Earth: { t: 'lime', c: '#e6bd88', k: 0.6, n: 0.8, r: [0.88, 1], s: 1.5, box: 1 }, Cut: { t: 'timber', c: '#9a7850', k: 0.8, n: 0.8, r: [0.8, 1], s: 0.4 }, Oak: { t: 'wood', c: '#5a3e29', k: 0.95, n: 0.7, r: [0.42, 0.85] }, Spruce: { t: 'wood', c: '#a8783c', k: 0.7, n: 0.3, r: [0.22, 0.5] },
  Rope: { t: 'timber', c: '#8a7350', k: 0.5, n: 0.4, r: [0.9, 1] }, Ceramic: { t: 'lime', c: '#c3b699', k: 0.3, n: 0.15, r: [0.32, 0.6], s: 0.4, box: 1 }, Oilcloth: { t: 'lime', c: '#7f8f7f', k: 0.35, n: 0.2, r: [0.4, 0.75], box: 1 },
};
// woven things: no photograph, just worn, faded and dirty
const CLOTH = /^(Linen|Wool|Upholstery|Curtain|CurtainB|Quilt|QuiltB|Felt|Rug[ABC]|Fleece|Navy|Noren|NorenCrest|Oilskin)$/;

const maps = new Map(); let loader = null;
function scan(name) {
  if (!maps.has(name)) {
    loader ||= new THREE.TextureLoader(); const b = import.meta.env.BASE_URL + 'textures/aged/' + name;
    const get = (f, srgb) => { const t = loader.load(f); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
    maps.set(name, { a: { value: get(b + '.webp', true) }, b: { value: get(b + '_n.webp', false) } });
  }
  return maps.get(name);
}

const VERT = [`varying vec3 vAgP, vAgN; varying vec2 vAgU; uniform mat4 uAgF; uniform vec2 uAgOff;
  #ifdef AG_GRAIN
    attribute vec2 agW;
  #endif`, `
  { vec4 agq = vec4(transformed, 1.0); vec3 agn = objectNormal;
    #ifdef USE_INSTANCING
      agq = instanceMatrix * agq; agn = mat3(instanceMatrix) * agn;
    #endif
    #ifdef AG_LOCAL
      vAgP = agq.xyz; vAgN = agn;
    #else
      vAgP = (uAgF * modelMatrix * agq).xyz; vAgN = mat3(uAgF) * mat3(modelMatrix) * agn;
    #endif
    vAgU = vec2(0.0);
    #ifdef AG_GRAIN
      vAgU = agW;
    #elif defined(AG_UV)
      vAgU = uv + uAgOff;
    #endif
  }`];
const FRAG = /* glsl */`
  varying vec3 vAgP, vAgN; varying vec2 vAgU; uniform sampler2D uAgA, uAgB, uAgZ;
  uniform vec4 uAgK;   // tiles a metre, strength, relief, flake
  uniform vec4 uAgR;   // roughness from, to; metal; brightness of the paint
  uniform vec3 uAgM;   // 1 / mean colour
  uniform vec4 uAgG;   // soot, damp, runs, dust
  uniform vec4 uAgY;   // floor, ceiling, crevice grime, how much of the scan's own tint to take out
  vec3 agC, agD; float agR, agRo, agMe;
  // the shared lattice of the snow's noise, read here for slow stains
  float agN2(vec2 p){ vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); vec4 c = texelFetch(uAgZ, ivec2(i) & 255, 0); vec2 a = mix(c.xz, c.yw, f.x); return mix(a.x, a.y, f.y); }
  float gvA(vec3 p){ return agN2(p.xz + p.y * 7.13) * 0.5 + agN2(p.xy * 1.3 + 3.1) * 0.25 + agN2(p.zy * 1.3 - 5.7) * 0.25; }
  void agTap(vec2 u, vec2 dx, vec2 dy, float w, vec3 N, vec3 px, vec3 py) {
    vec3 a = textureGrad(uAgA, u, dx, dy).rgb, b = textureGrad(uAgB, u, dx, dy).rgb; agC += a * w; agR += b.b * w;
    vec3 q1 = cross(py, N), q0 = cross(N, px), t = q1 * dx.x + q0 * dy.x, bt = q1 * dx.y + q0 * dy.y; float s = max(dot(t, t), dot(bt, bt)); s = s <= 0.0 ? 0.0 : inversesqrt(s); vec2 n = b.xy * 2.0 - 1.0; agD += (t * n.x + bt * n.y) * s * w;
  }`;
const MAIN = /* glsl */`
  { float face = gl_FrontFacing ? 1.0 : -1.0; vec3 an = normalize(vAgN) * face, aw = pow(abs(an), vec3(5.0)); aw /= aw.x + aw.y + aw.z; vec3 agN = normalize(vNormal) * face, px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); agC = vec3(0.0); agD = vec3(0.0); agR = 0.0;
    float hor = 1.0 - smoothstep(0.35, 0.75, abs(an.y)); vec2 au = abs(an.x) > abs(an.z) ? vec2(vAgP.z, vAgP.y) : vec2(vAgP.x, vAgP.y); if (abs(an.y) > 0.7) au = vAgP.xz;
    #ifdef AG_CLOTH
      agC = vec3(1.0); agR = 0.9;
    #else
      #ifdef AG_UV
        vec2 du0 = dFdx(vAgU) * uAgK.x, dv0 = dFdy(vAgU) * uAgK.x; agTap(vAgU * uAgK.x, du0, dv0, 1.0, agN, px, py);
      #else
        // (derivatives are taken before the branches, so a tile's edge does not sparkle)
        vec3 q = vAgP * uAgK.x, qx = dFdx(q), qy = dFdy(q);
        if (aw.x > 0.02) agTap(q.zy, qx.zy, qy.zy, aw.x, agN, px, py); if (aw.y > 0.02) agTap(q.xz, qx.xz, qy.xz, aw.y, agN, px, py); if (aw.z > 0.02) agTap(q.xy, qx.xy, qy.xy, aw.z, agN, px, py);
      #endif
    #endif
    // slow changes across a whole wall
    float b1 = gvA(vAgP * 0.62), b2 = gvA(vAgP * 2.3 + 11.0), b3 = gvA(vAgP * 9.0 + 5.0), big = b1 * 0.6 + b2 * 0.4;
    agRo = mix(uAgR.x, uAgR.y, clamp((agR - 0.35) * 1.5, 0.0, 1.0)); agMe = uAgR.z;
    #ifdef AG_PAINT
      // where the photographed paint still holds (cold grey) and where it has gone (rust, or warm bare wood)
      float ratio = agC.r / max(agC.b, 0.004), hold = 1.0 - smoothstep(0.0, 0.22, (ratio / (ratio + 4.0)) - (1.02 - uAgK.w * 0.95) + (big - 0.5) * 0.5 + (b3 - 0.5) * 0.12), lum = dot(agC, vec3(0.3333));
      vec3 bare = agC * mix(1.0, 0.72, big), paint = diffuseColor.rgb * mix(0.72, 1.18, clamp(lum / uAgR.w * 0.6, 0.0, 1.0)) * mix(0.84, 1.1, big); diffuseColor.rgb = mix(bare, paint, hold); agRo = mix(0.86, mix(0.38, 0.66, agR), hold); agD *= mix(1.0, 0.55, hold); agMe = 0.0;
    #elif !defined(AG_CLOTH)
      diffuseColor.rgb *= mix(vec3(1.0), clamp(mix(agC * uAgM, vec3(dot(agC * uAgM, vec3(0.34, 0.46, 0.2))), uAgY.w), 0.0, 3.2), uAgK.y) * mix(0.8, 1.16, big);
    #else
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.34, 0.5, 0.16))) * vec3(1.04, 0.95, 0.8), 0.46) * mix(0.56, 0.98, big * 0.7 + b3 * 0.3);
    #endif
    float y = vAgP.y - uAgY.x, top = clamp((vAgP.y - uAgY.x) / max(0.5, uAgY.y - uAgY.x), 0.0, 1.5);
    // soot under the roof and over the lamps; damp and boot-dirt along the floor; rain and rust down the walls
    float soot = uAgG.x * smoothstep(0.45, 1.15, top + (big - 0.5) * 0.7); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.3, 0.27, 0.25), clamp(soot, 0.0, 0.9));
    float damp = uAgG.y * (1.0 - smoothstep(0.05, 0.75, y + (big - 0.5) * 0.9)) * step(-0.6, y); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.5, 0.46, 0.38), clamp(damp, 0.0, 0.9));
    if (uAgG.z > 0.0) { float rn = gvA(vec3(au.x * 5.0, vAgP.y * 0.32, 3.0)), rf = gvA(vec3(au.x * 17.0, vAgP.y * 0.5, 9.0)), run = uAgG.z * hor * smoothstep(0.52, 0.86, rn * 0.7 + rf * 0.3) * smoothstep(0.1, 0.5, big + 0.1); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.5, 0.43, 0.34), run); }
    if (uAgG.w > 0.0) { float du = uAgG.w * smoothstep(0.55, 0.95, an.y) * smoothstep(0.25, 0.7, big * 0.6 + b3 * 0.4); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.27, 0.235, 0.185), du * 0.55); agRo = mix(agRo, 1.0, du * 0.8); agMe *= 1.0 - du; }
    #ifdef USE_AOMAP
      { float oc = texture2D(aoMap, vAoMapUv).r; diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.42, 0.36, 0.3), vec3(1.0), smoothstep(0.2, 0.9, oc + (b3 - 0.5) * 0.3)), uAgY.z); }
    #endif
  }`;

export function age(m, look, { frame, soot = 0.5, damp = 0.5, runs = 0.3, dust = 0.3, crevice = 0.8, floor = 0, ceil = 3, local = false, off = null, uv = true } = {}) {
  if (m.userData.aged || !look && !CLOTH.test(m.userData.key || '')) return m;
  m.userData.aged = 1; const cloth = !look, S = cloth ? null : SCAN[look.t], tx = cloth ? scan('lime') : scan(look.t), paint = !!(S && S.paint && look.flake != null), useUv = !cloth && uv && !look.box && !!m.userData.hasUv;
  if (!cloth) { m.map = null; m.normalMap = null; m.roughnessMap = null; if (look.c) m.color.set(look.c); }
  const U = { uAgA: tx.a, uAgB: tx.b, uAgF: frame || { value: new THREE.Matrix4() }, uAgOff: off || { value: new THREE.Vector2() },
    uAgK: { value: new THREE.Vector4(cloth ? 1 : 1 / (look.s || S.m), look?.k ?? 1, look?.n ?? 0, look?.flake ?? 0) }, uAgR: { value: new THREE.Vector4(look?.r?.[0] ?? 0.9, look?.r?.[1] ?? 1, look?.metal ?? 0, S?.paint || 0.1) },
    uAgM: { value: cloth ? new THREE.Vector3(1, 1, 1) : new THREE.Vector3(1 / S.mean[0], 1 / S.mean[1], 1 / S.mean[2]) }, uAgG: { value: new THREE.Vector4(soot, damp, runs, look?.t === 'flags' ? 0 : dust) }, uAgY: { value: new THREE.Vector4(floor, ceil, crevice, S?.grey || 0) }, uAgZ: trackU.uNz };
  const inner = m.onBeforeCompile, key = m.customProgramCacheKey(), defs = `${paint ? '#define AG_PAINT\n' : ''}${cloth ? '#define AG_CLOTH\n' : ''}${useUv ? '#define AG_UV\n' : ''}${useUv && m.userData.grain ? '#define AG_GRAIN\n' : ''}${local ? '#define AG_LOCAL\n' : ''}`;
  if (m.metalness !== undefined) m.metalness = 1; m.roughness = 1;
  m.onBeforeCompile = function (sh, r) {
    inner?.call(this, sh, r); Object.assign(sh.uniforms, U);
    sh.vertexShader = defs + sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT[0]).replace('#include <fog_vertex>', '#include <fog_vertex>' + VERT[1]);
    sh.fragmentShader = defs + sh.fragmentShader.replace('#include <common>', '#include <common>' + FRAG)
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + MAIN)
      .replace('#include <roughnessmap_fragment>', '#define roughness agRo\n#include <roughnessmap_fragment>\n#undef roughness')
      .replace('#include <metalnessmap_fragment>', '#define metalness agMe\n#include <metalnessmap_fragment>\n#undef metalness')
      .replace('#include <normal_fragment_maps>', cloth ? '#include <normal_fragment_maps>' : 'normal = normalize(normal + agD * uAgK.z);\n#include <normal_fragment_maps>');
  };
  m.customProgramCacheKey = () => key + '|aged' + (paint ? 'p' : '') + (cloth ? 'c' : '') + (useUv ? 'u' : '') + (useUv && m.userData.grain ? 'g' : '') + (local ? 'l' : ''); m.needsUpdate = true; return m;
}

// The grain of wood runs along each board. A model's parts are told apart by which of their corners touch; each gets its own direction
// (its longest) and its own stretch of the photograph, so no two boards are alike. Written once per geometry as metres across and along.
export function grain(g, M, along = false) {
  if (g.attributes.agW) return; const P = g.attributes.position, N = g.attributes.normal, n = P.count, ix = g.index?.array, p = new Float32Array(n * 3), v = new THREE.Vector3(), up = new Int32Array(n).map((_, i) => i);
  const find = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; }, seen = new Map();
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); p[i * 3] = v.x; p[i * 3 + 1] = v.y; p[i * 3 + 2] = v.z; const k = Math.round(v.x * 700) * 73856093 ^ Math.round(v.y * 700) * 19349663 ^ Math.round(v.z * 700) * 83492791, j = seen.get(k); if (j === undefined) seen.set(k, i); else up[find(i)] = find(j); }
  if (ix) for (let t = 0; t < ix.length; t += 3) { const a = find(ix[t]); up[find(ix[t + 1])] = a; up[find(ix[t + 2])] = a; } else for (let t = 0; t < n; t += 3) { const a = find(t); up[find(t + 1)] = a; up[find(t + 2)] = a; }
  const part = new Map(); for (let i = 0; i < n; i++) { const r = find(i); let q = part.get(r); if (!q) part.set(r, q = { n: 0, c: [0, 0, 0], m: [0, 0, 0, 0, 0, 0] }); q.n++; for (let a = 0; a < 3; a++) q.c[a] += p[i * 3 + a]; }
  for (const q of part.values()) for (let a = 0; a < 3; a++) q.c[a] /= q.n;
  for (let i = 0; i < n; i++) { const q = part.get(find(i)), x = p[i * 3] - q.c[0], y = p[i * 3 + 1] - q.c[1], z = p[i * 3 + 2] - q.c[2], m = q.m; m[0] += x * x; m[1] += y * y; m[2] += z * z; m[3] += x * y; m[4] += x * z; m[5] += y * z; }
  let seed = 1; for (const q of part.values()) { const m = q.m, d = q.d = new THREE.Vector3(m[0] >= m[1] && m[0] >= m[2] ? 1 : 0.02, m[1] > m[0] && m[1] >= m[2] ? 1 : 0.03, m[2] > m[0] && m[2] > m[1] ? 1 : 0.01); for (let k = 0; k < 24; k++) d.set(m[0] * d.x + m[3] * d.y + m[4] * d.z, m[3] * d.x + m[1] * d.y + m[5] * d.z, m[4] * d.x + m[5] * d.y + m[2] * d.z).normalize(); if (!(d.lengthSq() > 0.5)) d.set(0, 1, 0); seed = (seed * 16807) % 2147483647; q.u = (seed % 997) / 97; q.v = (seed % 1009) / 89; }
  const out = new Float32Array(n * 2), nm = new THREE.Matrix3().getNormalMatrix(M), w = new THREE.Vector3(), s = new THREE.Vector3();
  if (along && g.attributes.uv) { const U = g.attributes.uv; for (let i = 0; i < n; i++) { const q = part.get(find(i)); out[i * 2] = U.getY(i) + q.u; out[i * 2 + 1] = U.getX(i) + q.v; } g.setAttribute('agW', new THREE.BufferAttribute(out, 2)); return; }     // (floors and wall boards lie edge to edge; their own mapping already runs along them)
  for (let i = 0; i < n; i++) { const q = part.get(find(i)); w.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); s.crossVectors(q.d, w); const x = p[i * 3] - q.c[0], y = p[i * 3 + 1] - q.c[1], z = p[i * 3 + 2] - q.c[2]; if (s.lengthSq() < 0.12) { s.set(Math.abs(q.d.y) < 0.7 ? 0 : 1, Math.abs(q.d.y) < 0.7 ? 1 : 0, 0).cross(q.d).normalize(); w.crossVectors(q.d, s); out[i * 2] = q.u + x * s.x + y * s.y + z * s.z; out[i * 2 + 1] = q.v + (x * w.x + y * w.y + z * w.z) * 0.25; continue; } s.normalize(); out[i * 2] = q.u + x * s.x + y * s.y + z * s.z; out[i * 2 + 1] = q.v + x * q.d.x + y * q.d.y + z * q.d.z; }
  g.setAttribute('agW', new THREE.BufferAttribute(out, 2));
}
const WOODY = /^(wood|timber|paintwood)$/;

// everything in a building at once: `pick(key, piece)` may name another look or settings for a piece; the frame is the building's own
export function ageAll(root, { pick = null, skip = null, ...opt } = {}) {
  root.updateMatrixWorld(true); const frame = { value: root.matrixWorld.clone().invert() }, done = new Map(), n = { aged: 0 };
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes.normal || [].concat(o.material).length !== 1 || skip?.(o)) return; const m = o.material; if (!m.isMeshStandardMaterial || m.transparent || m.userData.noAge) return;
    const key = m.userData.key || (m.name || '').replace(/^MI_YG_|^LH_/, ''); let p = o; while (p && !/^(YF|YG_Furn|YL|YT|LH|TP)_[A-Za-z]+$/.test(p.name || '')) p = p.parent;
    const got = pick?.(key, p?.name || '', o) || {}; if (got === 'none' || got.none) return; const look = got.look ? (typeof got.look === 'string' ? LOOKS[got.look] : got.look) : LOOKS[key]; if (!look && !CLOTH.test(key)) return;
    const id = m.uuid + (got.id || ''); let mm = done.get(id);
    if (!mm) { mm = got.id ? cloneWith(m) : m; mm.userData.key = key; mm.userData.hasUv = !!o.geometry.attributes.uv; mm.userData.grain = !!(look && WOODY.test(look.t) && !look.box); age(mm, look, { frame, ...opt, ...(got.opt || {}) }); done.set(id, mm); n.aged++; }
    if (mm.userData.grain && !o.isInstancedMesh) { if (o.geometry.userData.shared) o.geometry = o.geometry.clone(); grain(o.geometry, new THREE.Matrix4().multiplyMatrices(frame.value, o.matrixWorld), !!look.along); }
    o.material = mm;
  });
  return n.aged;
}
function cloneWith(m) { const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; return c; }
