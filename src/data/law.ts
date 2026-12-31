/** Noise, crimes, police, and what people say about them. */
/** How far off each sound can be heard by somebody awake, in metres, in the open. Walls and floors take some of it away. */
export const LOUD: Record<string, number> = {
  step: 9, thud: 10, punch: 9, wood: 10, metal: 14, china: 8, glass: 26, smash: 20, door: 8, latch: 4.5, lock: 5, rattle: 9, drawer: 4, slide: 6, switch: 2, click: 2.5, cloth: .8, whoosh: 1.2, eat: 1, drink: 1, flush: 12, squeak: 6, bell: 24,
  shutter: 3, strum: 14, crack: 28, coin: 1, bark: 34, growl: 5, beep: 9, siren: 75, ring: 16, radio: 11, pick: 1.6, slip: 5.5, shout: 24, whine: 5, crash: 34, horn: 30, gong: 22, chime: 8, starter: 9, gobble: 12, scrape: 14, shot: 95, boom: 120, cock: 6, ping: 14,
};
/** Sounds nobody expects at any hour. */
export const ALARMING = new Set(['glass', 'smash', 'crack', 'siren', 'shout', 'crash', 'shot', 'boom']);
export type CrimeKind = 'trespass' | 'prowl' | 'glass' | 'force' | 'pick' | 'theft' | 'assault' | 'knockout' | 'officer' | 'found' | 'alarm' | 'threat' | 'robbery' | 'stalk' | 'carjack' | 'cartheft' | 'runover' | 'wreck' | 'shooting' | 'murder' | 'gunman';
/** How much each one adds once it has been reported, and how the caller puts it. */
export const CRIMES: Record<CrimeKind, { heat: number; name: string }> = {
  trespass: { heat: 14, name: 'somebody in the house' }, prowl: { heat: 8, name: 'somebody climbing about' }, glass: { heat: 14, name: 'broken glass' }, force: { heat: 24, name: 'a forced door' }, pick: { heat: 20, name: 'a picked lock' }, theft: { heat: 20, name: 'a theft' },
  assault: { heat: 24, name: 'an assault' }, knockout: { heat: 34, name: 'somebody knocked out' }, officer: { heat: 46, name: 'an attack on an officer' }, found: { heat: 10, name: 'signs of a break-in' }, alarm: { heat: 10, name: 'a burglar alarm' }, threat: { heat: 14, name: 'somebody making threats' }, robbery: { heat: 38, name: 'a robbery' }, stalk: { heat: 8, name: 'somebody being followed' },
  carjack: { heat: 42, name: 'a driver pulled out of a car' }, cartheft: { heat: 24, name: 'a stolen car' }, runover: { heat: 40, name: 'somebody hit by a car' }, wreck: { heat: 12, name: 'a car being wrecked' }, gunman: { heat: 34, name: 'somebody with a gun' }, shooting: { heat: 60, name: 'shots fired' }, murder: { heat: 90, name: 'a killing' },
};
/** Heat needed for each wanted level. */
export const LEVELS = [1, 34, 70, 120, 185];
/** For each level: officers sent, and seconds out of sight before they give up. */
export const HUNT = [{ men: 0, cold: 0 }, { men: 1, cold: 26 }, { men: 2, cold: 36 }, { men: 3, cold: 48 }, { men: 3, cold: 62 }, { men: 3, cold: 80 }];
export const CODE = '0614', /** What it costs to be taken in, by how badly they wanted her. */ FINE = [60, 60, 120, 240, 480, 900];
type Lines = Record<string, string[]>;
export const SAY: Record<string, Lines> = {
  any: { gunpoint: ['Okay! Okay! Don\'t shoot!', 'Whoa. Easy. Easy.', 'Take it. Whatever you want.', 'Please. Please don\'t.'], gun: ['Is that a gun?', 'Gun! She\'s got a gun!', 'Oh no. No, no, no.'], heard: ['What was that?'], check: ['Who\'s there?'], nothing: ['Must be the pipes.'], broken: ['Somebody\'s been in here.'], out: ['Hey! You can\'t be in here!'], last: ['I mean it. Out. Now.'], intruder: ['There\'s somebody in the house!'], call: ['Police? I need somebody on Larkin Street. Now, please.'], still: ['Yes, they\'re still here!'], left: ['And stay out.'], stir: ['Mm?'], seen: ['I see you up there!'] },
  peg: { heard: ['Chowder? Was that you?', 'What was that?'], check: ['I have a telephone and I am not afraid to use it!', 'Who is that? I can hear you breathing.'], nothing: ['This house. It has opinions.', 'Pipes. I told that plumber.'], broken: ['Oh, for heaven\'s sake. Somebody has been in here.'], out: ['Excuse me! This is a house, not a bus station. Out!', 'You are standing in my home. Explain it, or leave it.'], last: ['I am counting. I am already at two.'], intruder: ['Thief! Thief in the house!', 'Imani! There is somebody in the house!'], call: ['Police? This is Margaret Halloran. Again. Yes. 14 Larkin Street.'], still: ['They are still here, and so am I!'], left: ['And wipe your feet next time!'], stir: ['Mm? Frank?'], seen: ['Get down from there this instant!'] },
  imani: { heard: ['Okay, that wasn\'t the radiator.', 'Peg?'], check: ['Hello? I\'m warning you, I bench press.', 'Peg, is that you down there?'], nothing: ['Old houses. Great.', 'Nothing. Back to bed.'], broken: ['Oh no. Oh, no no no. Somebody broke in.'], out: ['Whoa. Who are you? You need to go.', 'Peg didn\'t say anybody was coming. Out.'], last: ['I\'m dialing. Leave.'], intruder: ['Hey! HEY! Get out!', 'Peg, stay in your room! Somebody\'s here!'], call: ['Hi, yes, somebody broke in. 14 Larkin. Please hurry.'], still: ['They\'re still here. Yes, I\'m looking right at them.'], left: ['Yeah. Keep going.'], stir: ['Mmh. What.'], seen: ['Is somebody on the roof?'] },
  gus: { heard: ['What was that?', 'That was glass. I know glass.'], check: ['Somebody better say something.'], nothing: ['Huh. Raccoon.'], broken: ['Aw, who did that?'], call: ['Yeah, police? Larkin Street. No, I\'m not the problem this time.'], still: ['Yeah, still here. Bold one, too.'], seen: ['Hey! Spider! That\'s not your house!'], intruder: ['Hey! That\'s Peg\'s place!'], out: ['You live here? No? Then beat it.'] },
  police: { drop: ['Drop the gun! Drop it!', 'Gun! Put it down, now!'], arrive: ['Brookline police. Anybody out here?', 'Dispatch, I\'m on Larkin.'], stop: ['Police! Stop right there!', 'Hey! Don\'t move!'], chase: ['They\'re running!', 'On foot, on Larkin!', 'Stop! Police!'], lost: ['Lost them.', 'They were right here.'], search: ['Check behind the shed.', 'Come on out. It\'s cold.', 'I\'ve got all night.'], down: ['Come down from there!', 'You\'re going to break your neck. Come down!'], grab: ['Got you. Stop fighting it.', 'Hands. Hands!'], leave: ['All clear. Back to the car.', 'They\'re gone. Write it up.'], fight: ['Stop resisting!', 'Wrong choice!'], hurt: ['Officer needs help!', 'Bad idea!'], hello: ['Evening. Keep it on the sidewalk.', 'Quiet night. Let\'s keep it that way.'], again: ['Move along, please.'], who: ['You. Got a minute?'], win: ['Stay down.'], found: ['Out of there. Slowly.'], shoved: ['Back up!'], flee: ['Falling back!'], watch: ['Break it up!'], defend: ['Police! Get off them!'], calm: ['Go home.'], wary: ['Keep your distance.'] },
};
export interface OfficerSpec { id: string; name: string; model: string; strength: number; skill: number; health: number; pace: number; size: number; }
export const OFFICERS: OfficerSpec[] = [
  { id: 'osei', name: 'Officer Kwame Osei', model: 'osei', strength: .85, skill: .6, health: 130, pace: .93, size: 1.15 },
  { id: 'lind', name: 'Officer Astrid Lind', model: 'lind', strength: .75, skill: .7, health: 115, pace: 1, size: 1 },
  { id: 'quan', name: 'Sergeant Leo Quan', model: 'quan', strength: .8, skill: .75, health: 125, pace: .9, size: 1.1 },
];
/** Who lives in the house. */
export const HOUSEHOLD = new Set(['peg', 'imani']);
