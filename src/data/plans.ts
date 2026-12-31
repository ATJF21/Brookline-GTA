/** What everybody does with the day. Times are hours. The last entry before the current hour is the one they are on. */
export type Doing = 'talk' | 'phone' | 'sweep' | 'read' | 'drink' | 'play' | 'look' | 'tend' | 'sit';
/**
 * round: walk their usual way. seat, bed: at home in number 14. sit: on a bench. be: stand somewhere. gone: off the block, at work or at home.
 * `with` is somebody they mean to talk to there.
 */
export interface Plan { from: number; do: 'round' | 'seat' | 'bed' | 'sit' | 'be' | 'gone'; at?: string; seat?: number; act?: Doing; with?: string; way?: Way; lamps?: string[]; tv?: boolean; }
/** The four ways off the block, by corner. Each is out of sight of the street. */
export type Way = 'nw' | 'ne' | 'sw' | 'se' | 'bankway' | 'station' | 'filmway';
export const WAYS: Record<Way, [number, number]> = { nw: [-39.2, -12.4], ne: [39.2, -12.4], sw: [-39.2, 12.4], se: [39.2, 12.4], bankway: [0, 0], station: [0, 0], filmway: [0, 0] };
/** Places to stand: x, z, and which way to face in degrees, where 0 is towards the south side of the street. */
export const SPOTS: Record<string, [number, number, number]> = {
  cart: [13.35, 7.65, 180], cartA: [12.3, 6.35, 0], cartB: [11.2, 6.3, 20], gate: [1.2, -6.2, 180], gateB: [4.3, -6.3, 200], oakW: [-15, -6.5, 0], sweepW: [-14, -6.2, 90], sweepE: [-11, -6.3, 90], tow: [-14, 6.1, 180], towB: [-12.9, 6.4, 210], cornerE: [27.5, 6.2, 180], cornerEB: [28.7, 6.5, 240], westN: [-27, -6.4, 90], westNB: [-25.9, -6.4, 270], brick: [-6, 6.4, 0], june: [8.2, -6.3, 190], hydrant: [9.4, -6.2, 30],
};
const P = (from: number, d: Plan['do'], o: Omit<Plan, 'from' | 'do'> = {}): Plan => ({ from, do: d, ...o });
export const PLANS: Record<string, Plan[]> = {
  peg: [P(7, 'round'), P(15, 'sit', { at: 'porchBench', seat: 0, act: 'talk', with: 'bea' }), P(16.2, 'round'), P(17, 'seat', { at: 'sofa', lamps: ['living', 'hall'], tv: true }), P(22, 'bed', { at: 'bed1' })],
  imani: [P(6.5, 'round'), P(8.6, 'gone', { way: 'ne' }), P(12.5, 'round'), P(15.2, 'be', { at: 'westNB', act: 'talk', with: 'marcus' }), P(16.1, 'round'), P(17.5, 'seat', { at: 'kStool1', lamps: ['kitchen'] }), P(22.3, 'bed', { at: 'bed2' })],
  gus: [P(5, 'gone', { way: 'sw' }), P(9.5, 'be', { at: 'tow', act: 'talk', with: 'eddie' }), P(10.5, 'round'), P(17.5, 'sit', { at: 'bar.stool1', act: 'drink', with: 'frankie' }), P(20.5, 'gone', { way: 'sw' }), P(23, 'round')],
  tomas: [P(6.3, 'be', { at: 'cart', act: 'tend' }), P(16.6, 'gone', { way: 'se' })],
  roz: [P(5, 'be', { at: 'rozA', act: 'tend' }), P(9.8, 'be', { at: 'cartA', act: 'talk', with: 'tomas' }), P(10.8, 'be', { at: 'rozA', act: 'tend' }), P(15.2, 'be', { at: 'cartA', act: 'talk', with: 'tomas' }), P(16, 'be', { at: 'rozA', act: 'tend' }), P(18.2, 'gone', { way: 'ne' })],
  bea: [P(6, 'gone', { way: 'nw' }), P(9, 'sit', { at: 'benchS', seat: 0, act: 'read' }), P(12, 'gone', { way: 'nw' }), P(13, 'sit', { at: 'benchS', seat: 0, act: 'read' }), P(14.7, 'sit', { at: 'porchBench', seat: 1, act: 'talk', with: 'peg' }), P(16.2, 'gone', { way: 'nw' })],
  winston: [P(5, 'gone', { way: 'ne' }), P(10, 'round'), P(11.6, 'gone', { way: 'ne' }), P(13.4, 'round'), P(14.3, 'sit', { at: 'benchS', seat: 1, act: 'talk', with: 'bea' }), P(14.75, 'gone', { way: 'ne' })],
  marcus: [P(5, 'gone', { way: 'nw' }), P(11.5, 'sit', { at: 'benchE', seat: 0, act: 'play' }), P(15.2, 'be', { at: 'westN', act: 'talk', with: 'imani' }), P(16.1, 'gone', { way: 'nw' }), P(18.5, 'sit', { at: 'benchE', seat: 0, act: 'play' }), P(21.5, 'gone', { way: 'nw' })],
  priya: [P(7.3, 'gone', { way: 'ne' }), P(7.4, 'be', { at: 'cartA', act: 'talk', with: 'tomas' }), P(8.2, 'gone', { way: 'se' }), P(16, 'be', { at: 'cartB', act: 'drink' }), P(16.5, 'sit', { at: 'benchE', seat: 1, act: 'drink' }), P(18, 'gone', { way: 'ne' }), P(19.8, 'be', { at: 'clinicD', act: 'tend' })],
  hal: [P(5, 'gone', { way: 'nw' }), P(7, 'be', { at: 'sweepW', act: 'sweep' }), P(9, 'be', { at: 'sweepE', act: 'sweep' }), P(11, 'gone', { way: 'nw' }), P(13, 'be', { at: 'sweepE', act: 'sweep' }), P(16.2, 'be', { at: 'oakW', act: 'talk', with: 'abby' }), P(17, 'gone', { way: 'nw' })],
  june: [P(5, 'gone', { way: 'se' }), P(10.8, 'be', { at: 'june', act: 'phone' }), P(12.3, 'be', { at: 'pawnA', act: 'talk', with: 'cass' }), P(13, 'gone', { way: 'ne' }), P(13.6, 'be', { at: 'june', act: 'phone' }), P(14.6, 'be', { at: 'hydrant', act: 'talk', with: 'dev' }), P(15.3, 'gone', { way: 'se' })],
  dev: [P(5, 'gone', { way: 'ne' }), P(8, 'round'), P(11, 'be', { at: 'cartB', act: 'drink' }), P(11.6, 'gone', { way: 'ne' }), P(14, 'round'), P(14.6, 'be', { at: 'june', act: 'talk', with: 'june' }), P(15.3, 'round'), P(17.2, 'gone', { way: 'ne' })],
  sofia: [P(5, 'gone', { way: 'sw' }), P(12, 'sit', { at: 'benchE', seat: 1, act: 'talk', with: 'marcus' }), P(13.2, 'gone', { way: 'sw' }), P(17.4, 'round'), P(19, 'sit', { at: 'benchE', seat: 1, act: 'talk', with: 'marcus' }), P(20.4, 'sit', { at: 'cinema.row11', seat: 2, act: 'sit' }), P(22.6, 'gone', { way: 'sw' })],
  ray: [P(5, 'gone', { way: 'ne' }), P(6.6, 'be', { at: 'cartA', act: 'talk', with: 'tomas' }), P(7.3, 'gone', { way: 'ne' }), P(13.8, 'be', { at: 'cartA', act: 'talk', with: 'tomas' }), P(15, 'gone', { way: 'ne' }), P(20.2, 'sit', { at: 'bar.stool4', act: 'drink', with: 'frankie' }), P(23, 'gone', { way: 'sw' })],
  lena: [P(5, 'gone', { way: 'nw' }), P(8.3, 'be', { at: 'cornerE', act: 'look' }), P(9, 'gone', { way: 'se' }), P(12.2, 'sit', { at: 'benchW', seat: 0, act: 'sit' }), P(13.3, 'gone', { way: 'se' }), P(17.3, 'be', { at: 'cornerE', act: 'talk', with: 'eddie' }), P(18.1, 'gone', { way: 'nw' }), P(22.6, 'round'), P(23.4, 'gone', { way: 'nw' })],
  eddie: [P(4.5, 'gone', { way: 'sw' }), P(9.5, 'be', { at: 'towB', act: 'talk', with: 'gus' }), P(10.8, 'gone', { way: 'sw' }), P(17.3, 'be', { at: 'cornerEB', act: 'talk', with: 'lena' }), P(18.1, 'gone', { way: 'sw' }), P(23.8, 'round')],
  ida: [P(9.7, 'be', { at: 'idaA', act: 'read' }), P(20.1, 'gone', { way: 'sw' })],
  frankie: [P(1.1, 'gone', { way: 'sw' }), P(14.7, 'be', { at: 'frankieA', act: 'tend' })],
  cass: [P(9.7, 'be', { at: 'cassA', act: 'tend' }), P(19.1, 'gone', { way: 'ne' })],
  anand: [P(7.6, 'be', { at: 'clinicD', act: 'tend' }), P(19.6, 'gone', { way: 'bankway' })],
  walter: [P(8.7, 'be', { at: 'walterA', act: 'tend' }), P(17.1, 'gone', { way: 'bankway' })],
  keane: [P(0, 'be', { at: 'keaneA', act: 'tend' })],
  teo: [P(.6, 'gone', { way: 'filmway' }), P(12.7, 'be', { at: 'teoA', act: 'tend' })],
  abby: [P(5, 'gone', { way: 'ne' }), P(8, 'round'), P(9.2, 'gone', { way: 'ne' }), P(11, 'be', { at: 'browse', act: 'talk', with: 'ida' }), P(12.4, 'gone', { way: 'sw' }), P(16.2, 'be', { at: 'sweepW', act: 'talk', with: 'hal' }), P(17, 'gone', { way: 'ne' }), P(19.8, 'round'), P(21.8, 'gone', { way: 'ne' })],
};
/** How many strangers are about, by the hour. */
export const CROWD = (h: number) => h < 6 || h >= 23.5 ? 0 : h < 8 ? 1 : h < 18 ? 3 : h < 21 ? 2 : 1;
