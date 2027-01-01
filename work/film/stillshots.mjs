// The stills: posters, cover and screenshots. Same form as the film's shots (shots.mjs); drawn at twice the size and brought down.
import { SHOTS } from './shots.mjs';
const S = (name, sky, o) => ({ name, dur: 4, sky, ...o }), by = (n) => SHOTS.find((s) => s.name === n);
const TREE = (n, sky) => S(n, sky, { setup: async (K) => { K.stand(-30, 104, 2.4); K.see(false); K.cur.cam(K, 0, 0); await K.fastA(300); }, cam: (K) => K.v ? K.camG([-63.5, 2.4, 105], [-46, 12.5, 78], 62) : K.camG([-65, 2.5, 103.5], [-46.5, 9.4, 78], 46) });
export const STILLS = [
  TREE('tree_spring', [0, 7.3, { cloud: 0.4 }]), TREE('tree_summer', [1, 10.5, { cloud: 0.45 }]), TREE('tree_autumn', [2, 17.9, { cloud: 0.4 }]), TREE('tree_winter', [3, 19.05, { snow: 1, rain: 0.6, cloud: 0.5 }]),
  S('rider', [1, 18.95, { cloud: 0.45 }], { setup: async (K) => { const a = K.mount(36, 306, -1.6); K.h = a; await K.fastA(70); K.key('w', 1); await K.fastA(70); }, cam: (K) => { const P = K.p.pos; if (K.v) K.cam([P.x + 6.6, P.y - 0.55, P.z - 1.7], [P.x - 5, P.y + 2.6, P.z + 0.1], 62); else K.cam([P.x + 5.4, P.y - 0.25, P.z - 1.9], [P.x - 5, P.y + 0.75, P.z + 0.5], 50); } }),
  S('slab', [1, 10, {}], { setup: (K) => { K.stand(149, -54, 3.1); K.fast(20); }, cam: (K, u) => u < 0.3 ? K.cam([147.2, 4.3, -53], [147.2, 3.5, -60], 50) : u < 0.7 ? K.cam([149.5, 5.0, -56.5], [146.6, 3.6, -60.2], 50) : K.cam([147.2, 4.3, -66], [147.2, 3.5, -58], 50) }),
  ...['macaw', 'sunrow', 'belts', 'above_blossom', 'snowbison', 'campfire', 'gallery', 'row'].map(by),
];
