// What is cut to what, in bars of the game's own score. ~ before a name: it melts in instead of cutting; @2.2 after it: it is joined 2.2 s in.
import { BAR } from './shots.mjs';
const sec = (m, list) => list.split(' ').map((s) => { const [q, k = 1] = s.split(':'), [n, from = 0] = q.split('@'); return { n: n.replace('~', ''), melt: n.startsWith('~'), len: BAR[m] * k, from: +from }; });
export const CUTS = {
  long: { kind: 'w', w: 1920, h: 1080, tail: 3.2, music: 'hush valley:2 works stay snow dawn', clips: [
    ...sec('hush', 'firstlight:2'),
    ...sec('valley', '~title:2 ~door macaw:2 above_blossom:2 orchard ~hay meadow row mill tea dive ridge:2'),
    ...sec('works', 'gallop run jump swing belts stairs bellows canter_lake'),
    ...sec('stay', '~sunrow:2 gold bison lightfan gallery ~campfire:2'),
    ...sec('snow', '~snowhouse snowbison snowwalk ~stove'),
    ...sec('dawn', '~year_spring ~year_summer ~year_autumn ~year_winter ~dawnseat:2 macawfly ridehome ~rise:2 ~stillwater:2 ~fireflies:2 ~end:2')],
    titles: [['title', 1.4, 6.4, 'mark', 'Yūgure', 'a valley at dusk'], ['door', 0.7, 3.2, 'season', 'Spring'], ['hay', 0.7, 3.2, 'season', 'Summer'], ['sunrow', 1, 4, 'season', 'Autumn'], ['snowhouse', 0.9, 4.2, 'season', 'Winter'],
      ['dawnseat', 1.2, 6.6, 'line', 'Nothing to win.'], ['stillwater', 1.2, 6.8, 'line', 'No clock but the sun.'], ['fireflies', 1.2, 6.8, 'line', 'Stay as long as you like.'], ['end', 1.6, 99, 'mark', 'Yūgure', 'Free to play, in your browser']] },
  // one place through the year
  seasons: { kind: 'v', w: 1080, h: 1920, tail: 2.4, music: 'dawn:0.5', clips: sec('dawn', 'title ~year_spring ~year_summer row ~year_autumn sunrow ~snowhouse ~end'),
    titles: [['title', 0.15, 3.6, 'mark', 'One valley,', 'four seasons'], ['year_spring', 0.5, 3.6, 'season', 'Spring'], ['year_summer', 0.5, 3.6, 'season', 'Summer'], ['year_autumn', 0.5, 3.6, 'season', 'Autumn'], ['snowhouse', 0.5, 3.6, 'season', 'Winter'], ['end', 0.9, 99, 'mark', 'Yūgure', 'Free to play, in your browser']] },
  // and what there is to do in it
  doing: { kind: 'v', w: 1080, h: 1920, tail: 2.6, music: 'works:1.5', clips: sec('works', 'gallop run macaw@2.2 dive belts swing canter_lake stairs lightfan ~campfire ~end:2'),
    titles: [['gallop', 0.1, 2.5, 'mark', 'Things to do', 'before dark'], ['run', 0.25, 2.5, 'season', 'Run'], ['macaw', 0.25, 2.5, 'season', 'Hold out an arm'], ['dive', 0.25, 2.5, 'season', 'Dive in'], ['belts', 0.25, 2.5, 'season', 'Make a lantern'], ['swing', 0.25, 2.5, 'season', 'Swing'], ['canter_lake', 0.25, 2.5, 'season', 'Ride the beach'], ['stairs', 0.25, 2.5, 'season', 'Climb the lighthouse'], ['campfire', 0.3, 2.6, 'season', 'Light a fire'], ['end', 0.7, 99, 'mark', 'Yūgure', 'Free to play, in your browser']] },
};
