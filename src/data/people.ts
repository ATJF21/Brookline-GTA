/**
 * The people of Larkin Street so far. All of them are invented. Numbers from 0 to 1 unless they say otherwise.
 * `nerve` is how much hurt it takes before they run, `temper` how fast they get angry, `skill` how well they fight.
 */
export interface Stop { at: [number, number]; /** Seconds to stay. */ wait?: number; /** Look this way meanwhile, in degrees: 0 is towards the south side of the street. */ look?: number; }
export type Mood = 'hello' | 'again' | 'shoved' | 'hurt' | 'flee' | 'fight' | 'down' | 'win' | 'watch' | 'defend' | 'calm' | 'wary';
export interface PersonSpec {
  id: string; name: string; model: string; age: number; job: string; /** Weight against an average adult. */ size: number; health: number; strength: number; nerve: number; temper: number; skill: number;
  /** Speed against an average runner. */ pace: number; jogs?: boolean; climbs: boolean; start: [number, number]; route: Stop[]; /** People they will stand up for. */ cares: string[]; lines: Record<Mood, string[]>;
}
export const PEOPLE: PersonSpec[] = [
  { id: 'peg', name: 'Peg Halloran', model: 'peg', age: 67, job: 'Owns 14 Larkin Street', size: .9, health: 60, strength: .55, nerve: .14, temper: .45, skill: .15, pace: .55, climbs: false, start: [2.35, -8.2], cares: [],
    route: [{ at: [2.35, -8.2], wait: 6, look: 0 }, { at: [2.35, -6.1], wait: 3, look: -90 }, { at: [-6, -6.1], wait: 7, look: 180 }, { at: [2.35, -6.1] }, { at: [2.35, -9.9], wait: 9, look: 0 }, { at: [2.35, -6.1] }, { at: [8.2, -6.1], wait: 6, look: 0 }, { at: [2.35, -6.1] }],
    lines: { hello: ['You are not the plumber. The plumber has a hat.', 'If that is your car, it cannot stay there tonight. Nobody\'s can.', 'Forty years I have swept this walk. Forty years of other people\'s leaves.'], again: ['Still here, are we?', 'I am going to start charging you rent.', 'Mind the third step. It bites.'],
      shoved: ['Hands off! I have a hip!', 'I beg your pardon!'], hurt: ['Ow! Are you out of your mind?', 'Help! Somebody!'], flee: ['Get away from me!', 'Help! Larkin Street! Help!'], fight: ['I raised four boys. You do not scare me.', 'Come here, you!'], down: ['Oh, my hip.'], win: ['And let that be a lesson.'], watch: ['What on earth is going on out here?', 'Not in front of my house!'], defend: ['You leave them alone!'], calm: ['I am going to have a word with somebody about you.'], wary: ['Stay right where you are.', 'I remember you.'] } },
  { id: 'gus', name: 'Gus Tavares', model: 'gus', age: 46, job: 'Drives a truck for Carmody & Daughters Towing', size: 1.3, health: 130, strength: .95, nerve: .85, temper: .75, skill: .6, pace: .84, climbs: true, start: [-14, 6.1], cares: ['peg'],
    route: [{ at: [-14, 6.1], wait: 8, look: 180 }, { at: [-24, 6.1], wait: 5, look: 180 }, { at: [-24, -6.1], wait: 5, look: 0 }, { at: [-12, -6.1], wait: 8, look: 0 }, { at: [-8, -6.1] }, { at: [-8, 6.1], wait: 4, look: 180 }],
    lines: { hello: ['Two o\'clock, everything on this street belongs to me. Till then, enjoy it.', 'No, I can\'t un-tow it. Nobody can un-tow it.', 'You park here? You used to park here.'], again: ['I\'m on my break.', 'You want something, or you just like standing near trucks?', 'Carmody pays by the hook. So smile.'],
      shoved: ['Do that again. Go ahead.', 'Hey. Hands.'], hurt: ['Oh, you picked the wrong driver.', 'That all you got?'], flee: ['All right! All right! I\'m going!'], fight: ['Come here!', 'Now we\'re doing this.', 'I lift cars, pal.'], down: ['Lucky. That was lucky.'], win: ['Stay down. Storage is forty a day.', 'Anybody else?'], watch: ['Whoa, whoa, whoa.', 'Take it off the street!'], defend: ['Hey! Get away from Peg!', 'You hit an old lady? On my street?'], calm: ['Yeah. Keep walking.', 'We\'re done here.'], wary: ['You again. Try it.', 'Back up.'] } },
  { id: 'imani', name: 'Imani Brooks', model: 'imani', age: 31, job: 'Physical therapist, runs the block before her shift', size: .95, health: 95, strength: .7, nerve: .45, temper: .4, skill: .45, pace: 1.04, jogs: true, climbs: true, start: [24, -6.1], cares: ['peg'],
    route: [{ at: [24, -6.1] }, { at: [-28, -6.1], wait: 4, look: 90 }, { at: [-28, 6.1] }, { at: [24, 6.1], wait: 5, look: 180 }],
    lines: { hello: ['Can\'t stop. Well, I stopped. Hi.', 'Four more laps. Talk to me about your knees later.', 'You\'re standing like your back hurts. Does it?'], again: ['You could jog too, you know.', 'Lap nine. Or eight. Somebody count for me.', 'Roll your shoulders. There you go.'],
      shoved: ['Hey! What is wrong with you?', 'Do not push me.'], hurt: ['Ow! What the hell!', 'Seriously?'], flee: ['Nope. Nope, nope, nope.', 'Good luck catching me!'], fight: ['Okay. You asked.', 'I know exactly which nerve that is. Do you?'], down: ['Ow. Okay. Nothing broken.'], win: ['Ice it. Twenty minutes.'], watch: ['Hey! Stop that!', 'Somebody\'s going to get hurt!'], defend: ['Leave her alone!'], calm: ['I\'m keeping my distance from you.'], wary: ['Not you. Keep back.'] } },
];
/** Every blow: when it lands, how far it reaches, and what it does. `poise` is how much of somebody's balance it takes; at zero they go down. */
export interface Blow { hit: number; len: number; reach: number; hurt: number; poise: number; push: number; tire: number; step?: number; up?: number; low?: boolean; sound: 'punch' | 'cloth' | 'thud'; }
export const BLOWS = {
  jab: { hit: .1, len: .27, reach: 1.02, hurt: 5, poise: 22, push: 1, tire: .035, step: 1.6, sound: 'punch' },
  cross: { hit: .14, len: .36, reach: 1.05, hurt: 8, poise: 30, push: 1.4, tire: .045, step: 1.8, sound: 'punch' },
  hook: { hit: .22, len: .44, reach: 1.0, hurt: 13, poise: 52, push: 2.6, tire: .07, step: 2, up: 1.3, sound: 'punch' },
  heavy: { hit: .32, len: .8, reach: 1.08, hurt: 20, poise: 125, push: 4, tire: .14, step: 2.8, up: 2, sound: 'punch' },
  kick: { hit: .36, len: .85, reach: 1.2, hurt: 15, poise: 70, push: 4.6, tire: .12, step: 2.2, up: 1.2, sound: 'thud' },
  low: { hit: .2, len: .62, reach: .95, hurt: 9, poise: 34, push: .8, tire: .06, step: 1, low: true, sound: 'punch' },
  shove: { hit: .24, len: .62, reach: .95, hurt: 0, poise: 38, push: 6.2, tire: .06, step: 1.6, sound: 'cloth' },
} satisfies Record<string, Blow>;
export type BlowName = keyof typeof BLOWS;
