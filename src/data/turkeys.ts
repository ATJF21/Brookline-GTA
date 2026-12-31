/** Wild turkeys. Brookline really has them, and they really do stop traffic. */
export const TURKEYS = {
  birds: [{ name: 'tom', size: 1.12, tom: true }, { name: 'hen', size: .9, tom: false }, { name: 'hen', size: .86, tom: false }, { name: 'jake', size: .98, tom: true }],
  /** Where they turn up in the morning, day by day. */ haunts: [[12, 1.4], [-44, -30], [-20, -1.2], [60, -1.4], [-62, 92]] as [number, number][],
  /** Up with the sun, to bed on a branch. */ up: 6.2, bed: 18.6, /** Seconds spent in a road, and out of one. */ block: 38, graze: 30,
  /** What each insult is worth, and when it means war. */ horn: .2, blow: .45, bumper: .5, war: .38, /** How much of it is left after a night's sleep. */ forget: .82, sight: 15, peck: 3.5,
};
