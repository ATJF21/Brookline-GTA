/** The year goes by in eight days, one for each kind of trouble. Then it starts again. */
export interface Day { name: string; title: string; season: 'fall' | 'winter' | 'spring' | 'summer' | 'october'; /** Coldest and warmest, in Celsius. */ temp: [number, number]; sun: [number, number]; high: number; /** From each hour: rain, snow and cloud, 0 to 1. */ sky: [number, number, number, number][]; /** Centimetres of snow that melt in an hour. */ melt: number; }
export const YEAR: Day[] = [
  { name: 'November', title: 'Late November. Cold hands, bare trees.', season: 'fall', temp: [2, 9], sun: [6.67, 16.58], high: .6, sky: [[0, 0, 0, .1]], melt: 0 },
  { name: 'December rain', title: 'December. Rain by afternoon.', season: 'winter', temp: [1, 6], sun: [7, 16.25], high: .5, sky: [[0, 0, 0, .2], [9, 0, 0, .8], [13, .7, 0, 1], [20, .25, 0, .9], [22, 0, 0, .6]], melt: 0 },
  { name: 'Nor\'easter', title: 'January. A nor\'easter is due at noon. Every shovel in town is sold out.', season: 'winter', temp: [-6, -2], sun: [7.1, 16.6], high: .52, sky: [[0, 0, 0, .5], [9, 0, 0, .95], [11.5, 0, .35, 1], [13, 0, 1, 1], [23, 0, .8, 1]], melt: 0 },
  { name: 'The day after', title: 'The day after the storm. Dig out, and guard what you dug.', season: 'winter', temp: [-11, -4], sun: [7.1, 16.7], high: .52, sky: [[0, 0, .7, 1], [5, 0, .25, .9], [7, 0, 0, .3], [9, 0, 0, 0]], melt: .35 },
  { name: 'February', title: 'February. Black ice and old snow.', season: 'winter', temp: [-7, 1], sun: [6.7, 17.2], high: .62, sky: [[0, 0, 0, .1], [15, 0, 0, .5]], melt: .9 },
  { name: 'Marathon Monday', title: 'Marathon Monday. Beacon Street belongs to the runners until three.', season: 'spring', temp: [6, 14], sun: [6, 19.4], high: .85, sky: [[0, 0, 0, .25]], melt: 9 },
  { name: 'July', title: 'July. Hot already.', season: 'summer', temp: [21, 32], sun: [5.3, 20.3], high: 1.12, sky: [[0, 0, 0, 0]], melt: 9 },
  { name: 'October', title: 'October. The leaves are showing off.', season: 'october', temp: [7, 15], sun: [6.9, 18.1], high: .75, sky: [[0, 0, 0, .15]], melt: 9 },
];
/** Metres of snow in an hour of the heaviest fall. */
export const HEAVY = .031;
