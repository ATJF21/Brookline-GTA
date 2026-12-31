/**
 * What the missions say, where they start, and what they are measured by. How each one plays is in src/missions, one file each.
 * To add a mission, write its record here and its stages there, and put both in MISSIONS.
 */
export interface MissionText {
  id: string; title: string; /** What the other lead says about it beforehand. */ hint: string; brief: string[]; /** The chalk mark that starts it. */ start: [number, number]; /** What kind of day (see year.ts), and the hour. */ day: number; hour: number;
  /** For each part: what to do, and the rule. */ stages: Record<string, [string, string]>; extras: Record<string, string>; pay: number; after: string; tune: 'sneak' | 'halls' | 'drive';
}
export const VAN: MissionText = {
  id: 'van', title: 'The Van', hint: 'The van is in his yard. I have drawn a chalk mark by the fence. Meet me there when you feel lucky.', start: [51, 91.4], day: 0, hour: 1.2, pay: 200, tune: 'sneak',
  brief: ['Carmody towed our van with the whole winter in the back of it. He will sell it back to us for more than it cost.', 'There is one lamp on a pole and nobody awake to point it. It follows a loop, and it turns towards any noise. Cars throw shadows. Stay in them.'],
  stages: {
    in: ['Get into the yard', 'Over the fence, anywhere you like. Stay out of the light, and do not run.'],
    tag: ['Find the van and read its tag', 'It is the rust-red one. The tag is on the windshield.'],
    key: ['Take the right key from the board', 'The board is by the tow truck. Remember the number on the tag.'],
    go: ['Drive the van out of the gate', 'Your partner will have the gate open when they hear the engine.'],
    lose: ['Lose the tow truck', 'Get out of his sight and stay out of it. If you stop, he hooks you.'],
  },
  extras: { dark: 'Never touched by the light', key: 'The right key the first time', clean: 'Not a scratch on the van' },
  after: 'The van is yours again. It is parked behind the house, off the street, where nobody can tow it.',
};
