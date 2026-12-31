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
export const SIGNS: MissionText = {
  id: 'signs', title: 'Sign Language', hint: 'He puts tow signs next to cars that belong to nobody important. Come and find me on Larkin Street. I have had an idea about that.', start: [2, -7.2], day: 0, hour: 2.6, pay: 250, tune: 'sneak',
  brief: ['Carmody has put out his own tow signs on Larkin Street, beside the neighbors and never beside his friends. The truck takes whatever stands inside a yellow ring, nearest first.', 'So move the signs. A sign in your hands is the only thing he can hold against you, and he is out here himself tonight, with a flashlight and very nice manners.'],
  stages: {
    one: ['Get a friend of Carmody towed', 'Pick up a sign and set it down beside a friend before the truck starts its round. Never let him see you carry it.'],
    two: ['Get a second friend towed', 'One of you can keep him talking while the other one carries. T changes over.'],
    three: ['Get the last friend towed', 'The truck goes for whatever is nearest to it first.'],
  },
  extras: { none: 'Not one neighbor towed', quiet: 'He never suspects a thing' },
  after: 'Three of his best friends will be at his gate at nine with checkbooks. He will have to look them in the eye. The pawn shop on Harvard Street paid for the hubcaps.',
};
export const TROLLEY: MissionText = {
  id: 'trolley', title: 'Last Trolley', hint: 'His bookkeeper rides the last C trolley home and never looks up from his phone. I would like that phone. I left a mark by the platform.', start: [-88.6, 78.6], day: 2, hour: 0.6, pay: 300, tune: 'sneak',
  brief: ['Preston Vale keeps the books for Carmody, and he keeps them on his phone. He is on the last trolley, right at the front. We are at the back.', 'He looks round now and then. Anybody standing still is just a passenger. Anybody creeping up on him is not. When he looks, stop dead.'],
  stages: {
    creep: ['Get up to the front, next to Preston', 'Walk while he looks away. Freeze when he looks round. T: the other one asks him something, and he turns away.'],
    lift: ['Lift the phone off the seat beside him', 'Wait for the bell. The whole trolley jolts right after it, and that is when nobody feels a thing.'],
    off: ['Sit down, then get off at Coolidge Corner', 'He will miss it soon. Sit anywhere and you are only a passenger. Get up when the doors open.'],
  },
  extras: { still: 'He never sees you move', alone: 'Without a word from the other one', deft: 'The phone on the first try' },
  after: 'The passcode was 1234. There are two sets of books, and he has photographs of only one of them. The other set is somewhere "Whit keeps where people admire it."',
};
export const PASS: MissionText = {
  id: 'pass', title: 'Hall Pass', hint: 'He gave the high school a trophy and wrote them a letter begging them never to weigh it. School is out until January. I left a mark on the front walk.', start: [-244.4, 369.2], day: 3, hour: 0.4, pay: 500, tune: 'halls',
  brief: ['Carmody keeps his real books inside a trophy he gave the high school. It is winter break. There is one guard, one custodian on a floor polisher, and nobody else.', 'The hallway lights run on motion sensors. Move slowly and the hall stays dark. The other one of us is already in the office, with the loudspeaker, the bells and the lights. T changes over, any time.'],
  stages: {
    in: ['Get into the school', 'Drainpipe to the roof, the pool\'s side door, keys in Sal\'s van for the west door, or have the one inside open the loading door.'],
    case: ['Find Carmody\'s trophy in the front hall', 'Crouch, or walk a few steps and stop. The dot on the ceiling goes from green to red before the lights trip.'],
    find: ['Find the right trophy on the stage', 'Behind the theater curtain. His is heavy, and it does not ring.'],
    run: ['Run', 'Up the east stairs, over the bridge, down through the gym. The gym floor is wet.'],
    field: ['Catch the last D trolley', 'Down Tappan Street, round the glass building, to the platform. Before the doors close.'],
  },
  extras: { dark: 'Never trip a light', seen: 'Never be seen', back: 'Every trophy back where it was' },
  after: 'Fourteen years of cars that were towed twice, paid for twice, and once in a while never towed at all. It is all in his handwriting. He has lovely handwriting.',
};
export const DAWN: MissionText = {
  id: 'dawn', title: 'Five A.M.', hint: 'We have the books, and he has six cars that are not in them. I would like to give those back, all at once, on his own street. I left a mark by the yard gate.', start: [60.6, 91.2], day: 7, hour: 3.8, pay: 700, tune: 'drive',
  brief: ['In Brookline no car may stand on the street overnight. Nobody knows that better than Whit Carmody, who lives on John Street and sleeps like a baby.', 'Drive his hidden cars out of the yard and park them between the chalk lines on his street before five. While one of us drives, the other walks back for the next. Gus is out in the truck. He only notices what moves.'],
  stages: {
    two: ['Park two cars on John Street', 'Stop between the chalk lines. When Gus comes by, pull over and sit still.'],
    four: ['Park two more', 'He only notices what moves. The closer he is, the faster he notices.'],
    six: ['Two more, if you dare', 'Four is enough. Six is all of them. If he catches this one, you still have four.'],
    five: ['Watch', 'It is five o\'clock.'],
  },
  extras: { six: 'All six cars', square: 'Every car square between its lines', ghost: 'Gus never gives you a second look' },
  after: 'The whole block came out to look. Somebody brought coffee. By eight o\'clock the town had the books, the tow company had a new owner called "pending," and Whit Carmody had a ticket for every one of those cars, in his own name.',
};
