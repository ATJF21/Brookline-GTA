import type { MissionText } from './missions';

/**
 * What there is to do between missions: races, errands, tow slips to find, signs to take down, and places to buy.
 * How they play is in src/missions/race.ts, src/missions/errand.ts and src/town/town.ts.
 */
export interface Course { text: MissionText; /** Lap round these corners, in order. The first is the start. */ by: [number, number][]; laps: number; /** How hard the others try. 1 is an ordinary driver. */ hurry: number[]; /** Seconds for a good run. */ par: number; car: [string, number]; rivals: [string, number, string][]; }
const race = (id: string, title: string, start: [number, number], day: number, hour: number, pay: number, brief: string[]): MissionText => ({ id, title, hint: '', start, day, hour, pay, brief, tune: 'drive', stages: { race: ['Come first', 'Through every gate, in order. Brake before the corner, not in it.'] }, extras: { par: 'Under the good time', clean: 'Not a scratch on the car' }, after: '' });
export const COURSES: Course[] = [
  { text: race('race1', 'Round the Yard', [-54.4, 57], 0, 23, 80, ['Once round the block, past Carmody\'s own gate. Two others, both of them sure of themselves.', 'They lend you the car. First over the line takes the money.']), by: [[-49.3, 56], [-20, 135], [30, 144], [95, 121], [104, 60], [40, -1.5], [-48.3, 36]], laps: 1, hurry: [1.25, 1.12], par: 47, car: ['hatch', 0xc4552d], rivals: [['sedan', 0x2f3d57, 'race.a'], ['hatch', 0xdad7cd, 'race.b']] },
  { text: race('race2', 'Leaves on the Line', [-54.2, 45], 7, 5.4, 120, ['Twice round, at first light, with wet leaves on every corner. Nobody is awake to complain.', 'They lend you the car. First over the line takes the money.']), by: [[-49.3, 45], [-20, 135], [30, 144], [95, 121], [104, 60], [40, -1.5], [-48.3, 30]], laps: 2, hurry: [1.35, 1.25], par: 92, car: ['sedan', 0x8d2f2a], rivals: [['hatch', 0x32594a, 'race.a'], ['sedan', 0xc8c2b2, 'race.b']] },
  { text: race('race3', 'Snow Emergency', [-54, 33], 3, 22, 160, ['Once round on packed snow. Everything takes three times as long to stop, and so do they.', 'They lend you the car. First over the line takes the money.']), by: [[-49, 33], [-20, 135], [30, 144], [95, 121], [104, 60], [40, -1.5], [-48.3, 20]], laps: 1, hurry: [1.4, 1.3], par: 50, car: ['suv', 0x35566e], rivals: [['suv', 0x6d6a62, 'race.a'], ['sedan', 0x9b3d33, 'race.b']] },
];
export const SOUP: MissionText = {
  id: 'soup', title: 'Hot Soup', hint: '', start: [37.4, -5.4], day: 4, hour: 18, pay: 45, tune: 'halls',
  brief: ['Feldman\'s has three quarts of soup and nobody to carry them. Three doors, on foot, before it goes cold.', 'Run and it slops over the side. Walk and it cools. Somewhere between the two is a living.'],
  stages: { carry: ['Deliver the soup', 'Running spills it. Stop for a moment and it settles.'] }, extras: { full: 'Not a drop spilled', quick: 'With half a minute to spare' }, after: '',
};
export const FAVOR: MissionText = {
  id: 'favor', title: 'Ten to Two', hint: '', start: [14.2, 6.2], day: 0, hour: 1.8, pay: 60, tune: 'drive',
  brief: ['It is ten to two, and three neighbors are asleep with their cars on the street. They left the keys on the front tires.', 'Get all three into the alley behind the flats before the truck starts its round.'],
  stages: { move: ['Get three cars off the street', 'Any space in the alley will do. All four wheels off the street.'] }, extras: { whole: 'Not a scratch on any of them', quick: 'With half a minute to spare' }, after: '',
};
