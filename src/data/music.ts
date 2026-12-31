/**
 * The score, written for this game. Pitches are half steps from the root; a dot is a rest. Each lane is a string of sixteenths,
 * one character each: for the bass, 1 to 7 are steps of the chord's own scale and capitals A to G are the same an octave up;
 * for drums, x is a hit and o a soft one. `heat` is how much is going on: a lane plays only above its own.
 */
export interface Lane { heat: number; play: string[]; }
export interface Track { bpm: number; swing: number; root: number; /** One chord a bar: half steps from the root, and minor or not. */ chords: [number, 'm' | 'M' | '7'][]; bass: Lane[]; vibes: Lane[]; stabs?: Lane[]; pad: number; drone?: number; kick: Lane[]; rim: Lane[]; hat: Lane[]; level: number; }
export const TRACKS = {
  /** Walking about with nothing to answer for. */
  stroll: { bpm: 88, swing: .18, root: 38, chords: [[0, 'm'], [5, 'm'], [3, 'M'], [-2, '7'], [0, 'm'], [8, 'M'], [5, 'm'], [7, '7']], pad: .35, level: .8,
    bass: [{ heat: 0, play: ['1...3...5...6...', '1.......5...4.3.', '1...2...3...5...', '1.....5.3...2...'] }], vibes: [{ heat: 0, play: ['..........C.B...', '....5..6..A.....', '................', '..A...5.....3...', 'C.....B...A.5...', '................'] }],
    kick: [{ heat: 0, play: ['x.........o.....'] }], rim: [{ heat: 0, play: ['....x.......x...', '....x.......x..o'] }], hat: [{ heat: 0, play: ['o...x..oo...x..o'] }] },
  /** Somewhere they should not be. */
  sneak: { bpm: 96, swing: .16, root: 36, chords: [[0, 'm'], [0, 'm'], [1, 'M'], [0, 'm'], [0, 'm'], [-4, 'M'], [1, 'M'], [7, '7']], pad: .22, drone: .3, level: .9,
    bass: [{ heat: 0, play: ['1.....1...3.....', '1.....1.....5.4.', '1.....1...3.4.5.'] }], vibes: [{ heat: 0, play: ['................', '......A..5......', '................', '..........3.4...'] }, { heat: .5, play: ['A.5.3.5.A.5.3.5.', 'B.5.4.5.B.5.4.5.'] }],
    kick: [{ heat: .3, play: ['x.......x.......'] }, { heat: .7, play: ['x...x...x...x...'] }], rim: [{ heat: .2, play: ['............x...', '......o.....x...'] }], hat: [{ heat: 0, play: ['x...o...x...o...'] }, { heat: .55, play: ['x.oox.oox.oox.oo'] }] },
  /** Somebody is after them. */
  chase: { bpm: 132, swing: .04, root: 40, chords: [[0, 'm'], [0, 'm'], [3, 'M'], [5, 'm'], [0, 'm'], [0, 'm'], [8, 'M'], [7, '7']], pad: .3, level: 1,
    bass: [{ heat: 0, play: ['1.1.1.3.1.1.5.4.', '1.1.1.3.1.1.7.A.', '1.1.5.1.4.1.3.2.'] }], stabs: [{ heat: .25, play: ['......x.........', '......x...x.....', '................', 'x..x..x.........'] }], vibes: [{ heat: .55, play: ['A.C.E.C.A.C.E.C.', 'A.C.D.C.A.C.B.5.'] }],
    kick: [{ heat: 0, play: ['x.....x.x.......', 'x.....x.x..x....'] }, { heat: .6, play: ['x..x..x.x..x..x.'] }], rim: [{ heat: 0, play: ['....x.......x...', '....x.......x.oo'] }], hat: [{ heat: 0, play: ['x.x.x.x.x.x.x.x.'] }, { heat: .5, play: ['xoxoxoxoxoxoxoxo'] }] },
  /** The school, asleep. */
  halls: { bpm: 72, swing: .1, root: 33, chords: [[0, 'm'], [1, 'M'], [0, 'm'], [6, 'M'], [0, 'm'], [5, 'm'], [1, 'M'], [7, '7']], pad: .3, drone: .22, level: .85,
    bass: [{ heat: 0, play: ['1...........5...', '1...............', '1.......3.......'] }], vibes: [{ heat: 0, play: ['....C...........', '................', '......B...A.....', '................', '..........E.....'] }, { heat: .5, play: ['A...5...A...5...'] }],
    kick: [{ heat: .35, play: ['x..o............'] }, { heat: .7, play: ['x..o....x..o....'] }], rim: [{ heat: .5, play: ['........x.......'] }], hat: [{ heat: .15, play: ['x.......o.......'] }, { heat: .5, play: ['x...o...x...o...'] }] },
  /** Against the clock, and enjoying it. */
  drive: { bpm: 118, swing: .1, root: 41, chords: [[0, '7'], [0, '7'], [5, '7'], [0, '7'], [-2, 'M'], [5, '7'], [0, '7'], [7, '7']], pad: .15, level: .95,
    bass: [{ heat: 0, play: ['1..1..3.5..5.6.7', '1..1..3.4..4.5..', 'A..A..5.6..5.3.2'] }], stabs: [{ heat: .15, play: ['....x..x....x...', '..x....x..x.....'] }], vibes: [{ heat: .4, play: ['................', 'A.B.C...B.A.5...', '................', '5.6.A...C.B.A...'] }],
    kick: [{ heat: 0, play: ['x.....x.x.......', 'x..x..x.x.....x.'] }], rim: [{ heat: 0, play: ['....x..o....x...', '....x..o.o..x..o'] }], hat: [{ heat: 0, play: ['x.oox.oox.oox.oo'] }] },
} satisfies Record<string, Track>;
export type TrackName = keyof typeof TRACKS;
