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

/** Carmody's pink slips, dropped all over town by a man who never looks back: where one is, and what it says. */
export const SLIPS: { at: [number, number, number]; hint: string; says: string }[] = [
  { at: [-2, 8.08, -18], hint: 'On top of Number 14', says: 'One wagon. Towed from its own driveway. Reason: "driveway unclear."' },
  { at: [-28, 13.9, -30], hint: 'On the roof of the flats', says: 'One bicycle. Storage: $50. Handling: $35. Bell: extra.' },
  { at: [7, .13, -40.6], hint: 'At the dead end of the alley', says: 'One hatchback. Owner asleep inside. Billed as a passenger.' },
  { at: [4.5, .15, -34], hint: 'By a back fence off Larkin Street', says: 'One wheelbarrow, mistaken for a compact.' },
  { at: [38.4, .15, 57.4], hint: 'In a corner of the tow yard', says: 'One tow truck. Towed by a second tow truck. Do not discuss.' },
  { at: [-57.4, .15, -14.5], hint: 'Inside the picture house', says: 'One sedan. Film ran long. So did the bill.' },
  { at: [-92, .32, 71.5], hint: 'On a trolley platform', says: 'One van. Left for four minutes. Found in four weeks.' },
  { at: [-52, .15, -118], hint: 'Up at Babcock Street', says: 'One hearse. In use.' },
  { at: [-6, .32, 128], hint: 'On the other trolley platform', says: 'One convertible. Roof open. Filled with leaves, at cost.' },
  { at: [112, .15, 60], hint: 'In the grass along John Street', says: 'One police cruiser. Returned. Apology attached. Bill also attached.' },
  { at: [116.4, .15, -20], hint: 'Beside the police station', says: 'One motorcycle. Taken from under a "No Parking" sign put up that morning.' },
  { at: [80, .15, -29], hint: 'Behind the clinic', says: 'One ambulance bay cone. Impounded for loitering.' },
  { at: [71, .15, -29], hint: 'Behind the bank', says: 'One armored car. Now that is ambition.' },
  { at: [42, .17, -14], hint: 'In the bakery', says: 'One bread van. Loaves held as evidence. Evidence eaten.' },
  { at: [47, .17, -14], hint: 'In the pawn shop', says: 'One trumpet. It was on a car.' },
  { at: [-322, 9.1, 377], hint: 'On the high school roof', says: 'One driver\'s ed car. Student was still parallel parking.' },
  { at: [-299, 1.05, 367], hint: 'Backstage at the high school', says: 'One prop chariot. "Overnight street use."' },
  { at: [-278.5, 4.57, 411], hint: 'High up in the school gym', says: 'One team bus. They won anyway. They walked.' },
  { at: [-167, .15, 384], hint: 'Out on Cypress Field', says: 'One lawn mower. Exceeded one hour on grass.' },
  { at: [-118, .32, 449], hint: 'At Brookline Hills', says: 'One trolley. Attempted. See hospital records.' },
];
/** Parts of town, each with three of his signs. Take them all down and it is off his map. */
export const PATCHES: { id: string; name: string; box: [number, number, number, number]; signs: [number, number, number][] }[] = [
  { id: 'larkin', name: 'Larkin Street', box: [-38, -10, 92, 10], signs: [[-26, 5.7, 180], [20.5, -5.7, 0], [60, 5.7, 180]] },
  { id: 'north', name: 'Harvard Street, north end', box: [-64, -142, -36, -10], signs: [[-38.4, -30, -90], [-53, -60, 90], [-38.4, -100, -90]] },
  { id: 'corner', name: 'Coolidge Corner', box: [-66, 10, -32, 62], signs: [[-38.6, 18, -90], [-53.6, 24, 90], [-39.6, 48, -90]] },
  { id: 'beacon', name: 'Beacon Street', box: [-140, 62, 62, 206], signs: [[-92, 69, 0], [-6, 126, 0], [18.3, 167.2, 180]] },
  { id: 'john', name: 'John and Pleasant Streets', box: [62, 10, 128, 132], signs: [[108.6, 60, -90], [91, 40, 90], [80, 114, 0]] },
  { id: 'hill', name: 'Tappan Street', box: [-335, 380, -66, 474], signs: [[-243, 409, 180], [-210, 409, 180], [-165, 394.2, 0]] },
];
/** What two careful people might own by spring. Takings are by the day, and wait for a week at most. */
export const PLACES: { id: string; name: string; price: number; day: number; at: [number, number, number]; turn: number; about: string; perk: string; /** Only after this mission. */ after?: string }[] = [
  { id: 'cart', name: 'Half of Tomas\'s coffee cart', price: 250, day: 35, at: [14.6, .15, 7.6], turn: 180, about: 'Tomas keeps the other half, and the recipe.', perk: '$35 a day' },
  { id: 'bay', name: 'The space behind the flats', price: 300, day: 0, at: [-31.4, .13, -36.7], turn: 0, about: 'Eleven feet of alley and a man who beats out dents.', perk: 'your car mended for nothing' },
  { id: 'ninth', name: 'A quarter of The Short Ninth', price: 600, day: 80, at: [-36, .15, 36.9], turn: -90, about: 'Ray says a quarter. He has said it to six people.', perk: '$80 a day' },
  { id: 'yard', name: 'The tow yard', price: 1500, day: 150, at: [53.4, .15, 87.4], turn: 0, about: 'Under new management. The trucks stay. The habits do not.', perk: '$150 a day, and nobody tows your car again', after: 'dawn' },
];
