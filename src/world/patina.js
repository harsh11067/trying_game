// How each building has aged (render/aged.js does the ageing): the lantern works is sooty and oiled, the lighthouse salted and
// rust-streaked, the treehouse smoked by its stove.
import { ageAll } from '../render/aged.js';

export function ageBuildings(app) {
  const F = app.factory, L = app.lighthouse, T = app.treehouse, inside = /^YF_(Floor|Boiler|Engine|Press|Cutter|Racks|Office|Lamps|Pipes|Stock|Hangers|Shaft|Flywheel)$/;
  if (F?.model) ageAll(F.root, { soot: 0.75, damp: 0.7, runs: 0.55, dust: 0.45, ceil: 5.2, floor: 0,
    pick: (key, piece) => {
      if (piece === 'YF_Chimney') return { id: 'stack', opt: { soot: 0.95, ceil: 15, floor: 0, runs: 0.5 } };
      if (piece === 'YF_Roof' && key === 'Kawara') return { opt: { soot: 0.25, runs: 0.5, damp: 0 } };
      if (!inside.test(piece) && key === 'Stone') return { id: 'plinth', opt: { floor: -1.1, soot: 0, damp: 0.9 } };
      if (/^YF_(Walls|Doors|Entrance)$/.test(piece)) return { id: 'wall', opt: { floor: -1.1, ceil: 6.6 } };
    } });
  if (L?.model) ageAll(L.root, { soot: 0.3, damp: 0.6, runs: 0.55, dust: 0.25, ceil: 3.4, floor: 0.45,
    pick: (key, piece) => {
      if (key === 'Copper' && piece === 'LH_Lantern') return { look: 'Verdigris', id: 'dome', opt: { soot: 0, damp: 0, runs: 0.6 } };
      if (piece === 'LH_Tower') return { id: 'tower', opt: { soot: 0, damp: 0.6, runs: 0.75, floor: 0.1, ceil: 40 } };
      if (/^YT_|^TP_/.test(piece)) return { id: 'tower-in', opt: { soot: 0, damp: 0.5, runs: 0.35, ceil: 40 } };
      if (/^YL_/.test(piece)) return { id: 'room', opt: { runs: 0.1 } };
      return { id: 'out', opt: { floor: 0, soot: 0.1 } };
    } });
  if (T?.interior) { const y = T.interior.position.y; ageAll(T.interior, { soot: 0.62, damp: 0.35, runs: 0.12, dust: 0.3, ceil: 3.3, floor: 0,
    pick: (key) => (key === 'Iron' ? { look: 'HouseIron' } : null) }); }
}
