# Overnight Ban: plan

An original third-person sandbox game set in a small, dense slice of Brookline, Massachusetts.
Streets and landmarks are real. Every person, and everything that happens to them, is invented.

**Core rule: depth over size.** If something looks usable, it is usable. When a feature is not ready, it is not in the
build: there are no dead doors, no dummy buttons, no props that ignore you.

## Premise (working version)

Overnight street parking is banned, so every night the cars must vanish, and one man gets paid for each that doesn't.
**Whit Carmody** owns Carmody & Daughters Towing. He sponsors the ice rink, remembers your birthday, and makes a fortune
between 2 and 6 in the morning. Two small-time thieves cross him when he tows a van with their whole winter in the back:

- **Nell Araujo**, 31. Used to work the night window at his impound lot. Knows the yard, the forms, and the lies.
  Better at quiet, climbing, and locks.
- **Desmond "Dez" Pike**, 44. Laid-off trolley mechanic. Knows machines, wiring, and everybody's uncle.
  Better at force, vehicles, and talking.

They only want the van back. Then they find out that Carmody keeps two sets of books, and that the no-parking signs move.

Five missions to start, each a small game with one rule: *The Van* (get it back out of the lot), *Sign Language* (move the
signs so Carmody tows his own friends), *Last Trolley* (lift a phone between stops), *Hall Pass* (the high school), and
*Five A.M.* (one night to fill his own street with cars). All five are in the game since milestone 8.

## Architecture

| Layer | Folder | What it does |
|---|---|---|
| Core | `src/core` | Fixed 60 Hz simulation, drawing interpolated between steps. Input. Frame-time meter. |
| World | `src/world` | Turns data into meshes **and** colliders from one description, so what you see is what you touch. |
| Player | `src/player` | Capsule controller, geometry-only climb probe, movement states, animation. |
| Camera | `src/camera` | Follow camera that never enters a wall. |
| Things (M2) | `src/things` | Components: Openable, Lockable, Breakable, Carryable, Container, Climbable, Sittable, Switchable, Drivable, Talkable. |
| People (M3, M5) | `src/people` | Bodies, ragdolls, schedules, memory, gossip, dialogue. |
| Law (M4) | `src/law` | Noise, sight, witnesses, reports, police. |
| Vehicles (M6) | `src/vehicles` | Cars, traffic, trolleys, the overnight ban. |
| Missions (M8) | `src/missions` | A small state machine that runs mission data. |
| Data | `src/data` | Houses, streets, materials, people, objects, dialogue, missions. |

Decisions that shape everything:

1. **One description, two outputs.** A wall is one record in a data file. The builder makes both its mesh and its collider.
   No collider is placed by hand, so nothing can look solid and not be, or the reverse.
2. **Climbing reads geometry.** The climb probe only casts rays and shapes at the physics world. It finds ledge tops,
   overhanging gutters, rails, pipes, and ladders by their shape. No climb spot is ever tagged or listed.
3. **The simulation is deterministic and runs without drawing.** Play-tests press real keys through the same input path,
   step the simulation, and check where the player ends up.
4. **State is separate from meshes.** Every persistent thing gets a stable text id. A save stores only differences from the
   data files, with a version number and an upgrade function per version, so old saves keep loading.
5. **People are baked ahead of time.** `tools/` builds each person to a GLB from CC0 MakeHuman data and motion-capture clips.
   All share one skeleton, so any person can use any movement.
6. **No loading screens.** Interiors are in the same scene as the street. Later parts of town stream in by block.

Frame budget at 60 fps is 16.6 ms: about 4 ms simulation, 8 ms drawing, the rest spare. Draw calls stay under 300 by merging
static geometry per material. Resolution scales down by itself when a machine falls behind. **F3** shows the live numbers.

## Milestones

1. **One house, one street, movement, climbing, camera.** Done when you can walk down the street, climb onto the roof, drop
   off, and go in through the front door, with no clipping or camera problems.
2. **Interaction system.** The house gets its furniture, and every object in it works. Changes persist.
3. **Melee and ragdolls,** with three people: Peg Halloran, Gus Tavares, Imani Brooks. Everybody, the player included, runs the same body,
   the same blows and the same falls (`src/people/fighter.ts`). A person is a data record plus a mind that presses the same keys.
4. **Break-ins, noise, witnesses, police.** Every sound with a place goes through `src/law/law.ts`, which works out who hears it. Sight
   depends on light, distance, posture and speed. A crime counts once a witness has got through on the phone. Peg and Imani live by the
   clock, Chowder the dog hears best of all, neighbours come to their windows, and up to three officers search, chase and arrest.
5. **Schedules, memory, dialogue** for 20 named adults and 6 kinds of stranger. `src/data/plans.ts` says where each person is by the hour, and people
   who are done for the day walk round the corner and are gone. A `Mind` (`src/people/mind.ts`) keeps what somebody saw or was told, and how they feel.
   Neighbours who stand together pass it on (`gossip.ts`). Conversations (`talk.ts`) come from JSON files. Voice-recording page in the game.
6. **The rest of Coolidge Corner.** Streets and outlines from map data (`tools/city.py`), five kinds of car, traffic, a tow truck and a plow,
   trolleys, police cars, the overnight ban (`src/vehicles/traffic.ts`), a year of weather in eight days (`src/data/year.ts`), turkeys that hold
   grudges, Marathon Monday (`src/world/marathon.ts`), and eight invented places to go into (`src/data/venues.ts`).
7. **Brookline High School and the blocks around it.** Open only at night and during breaks. No students, no weapons, no harm
   on school grounds. Invented interiors, never real floor plans or security details.
8. **Guns, injury and death, sound, menus, saving, and five missions.** A second lead, Dez, to change to at any time. Missions are data and small
   modules run by one engine (`src/missions/missions.ts`), which puts the town back afterwards and saves in the middle. Three races and two errands use
   the same engine. Slips to find, signs to take down and places to buy are in `src/town/town.ts` and `src/data/side.ts`.

**0.8.1, after two reviews of milestone 8.** Fixed: saves that cannot be opened are put aside and never overwritten; a goal and two signs that stood
in the road; stuck cars and race rivals; skipped parts of a mission; the Hall Pass trophy and card; car doors against walls; towing after the yard is
bought; the camera and parked cars; a first goal for a new player; school grounds; trolley seats; ice; the way to Brookline Hills. Still open: the two
leads play the same, a thin crowd in Coolidge Corner and on Marathon Monday, dark streets at night, 127 MB to load before starting, faces that do not move.

The debug menu grows with each milestone (teleport first; spawn, time, weather, person state, and missions as those arrive).

## Testing

- `npm test` runs scripted play-tests in a real browser: real key presses, real physics, pass or fail on where you end up.
- `node tests/missions.mjs review`, `node tests/save.mjs` and `node tests/road.mjs hours` hold on to what the reviews found: the last one lets
  traffic run for 20 minutes and fails if anybody sits in the street.
- `npm run shots` takes screenshots from fixed viewpoints and along scripted routes, to be looked at by eye.
- `npm run perf` reports simulation cost per step, draw calls, and triangles.
- Every milestone report says what was **not** tested.

## Stable versions

Each milestone is published as its own frozen page and is never updated afterwards. The next milestone gets a new page.
Work in progress never touches a version somebody may be playing.

## Real places

`docs/MAP_NOTES.md` records what was checked, where, and what was changed. `CREDITS.md` records every outside asset.
