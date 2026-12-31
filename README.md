# Overnight Ban

An original open-world sandbox game set in a small slice of Brookline, Massachusetts. See [PLAN.md](PLAN.md).

Needs Node 20 or later and a desktop browser.

    npm install
    npm start

That builds the game and opens it. `npm run dev` runs the version being worked on.

| Key | Does |
|---|---|
| Mouse | Look |
| W A S D, Shift | Move, run |
| Space | Jump, vault, climb, grab a pipe or ladder |
| C | Crouch. Walk off an edge crouched to hang from it. Let go of a ledge or pipe |
| Z | Crawl |
| E | Use what you are looking at. Hold it for more choices: mouse, wheel or a number, then let go |
| F | Use what you are holding: eat, read, light, play, sweep |
| Click, right click | Swing it, throw it |
| Q, X | Put it down, pocket it |
| With empty hands: click | Punch. Click again in rhythm for a jab, cross, hook. Hold for a haymaker. While running, kick |
| Right click | Hold to block. Just in time, it turns the blow back. Space and a direction dodges |
| R, F | Grab somebody, then throw them. Shove. R on somebody lying down drags them |
| Tab, 1 to 8 | Show pockets and clothes, take something out. With the panel open, G takes off the coat and H the cap |
| Talking | E starts it. Wheel or number keys pick what to say, E says it, Q walks away |
| Driving | E gets in, or pulls out whoever is in there. W A S D, Space for the handbrake, H for the horn, E gets out. F works the hook, the plow blade |
| Trolley | E gets on at a door, or hangs on to the back. Space lets go |
| Picking a lock | Hold click to lift a pin, let go in the gap. E stops |
| Held by an officer | Tap Space to break free |
| F3, ` | Frame meter, debug menu: teleport, time of day, day and weather, make an object, see and change how a person feels, set the wanted level, ring the alarm, start any mission |
| T | Change between Nell and Dez |
| A gun | Right click aims, click fires, R reloads, X puts it away |
| M | Map. Click it to set a flag |
| Esc | Pause, and the menu: missions, saved games, settings |

The game saves by itself in the browser, also in the middle of a mission. There is room for three games, under Saved games in the menu.

Chalk marks on the ground start missions, races and errands. The Missions page in the menu lists them all, with what is left to find, take back and buy.

## Voices

**Record voices**, on the first screen and when paused, lists every fixed line each person can say. Press Record, read it, press it again. You can also use sound files. Recordings stay in the browser. "Save all to a file" makes one file; put it in the `voices` folder and the next build has the voices in it. Lines with somebody's name filled in are not on the list, because they are different each time.

## Changing what people say and do

- `src/data/talk/*.json`: each person's conversations. A choice is `[what you say, where it goes, when it is there, what it does]`.
- `src/data/plans.ts`: where everybody is at each hour.
- `src/data/venues.ts`: the places to go into: walls, rooms, things, hours, who works there. `prices.ts`: what things cost.
- `src/data/school.ts`: the high school: walls, rooms, lights, things, and which days there are classes.
- `src/data/missions.ts`, `side.ts`: what the missions, races and errands say, when and where they start, and what they pay. Also the slips, signs and places to buy. The rules of each are in `src/missions`.
- `src/data/year.ts`: the days and their weather. `ban.ts`, `marathon.ts`, `winter.ts`: what happens on them.
- `src/data/people.ts`, `locals.ts`: who they are. `social.ts`: what they remember, how they gossip, small talk.

## Tests

Tests: `npm test` (scripted play, objects, people and fighting, break-ins and police, conversations and gossip, and whether every object can be reached), `npm run test:real` (mouse and keyboard), `npm run shots`, `npm run perf`. They need Playwright.
