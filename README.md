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
| Picking a lock | Hold click to lift a pin, let go in the gap. E stops |
| Held by an officer | Tap Space to break free |
| F3, ` | Frame meter, debug menu: teleport, time of day, make an object, see and change how a person feels, set the wanted level, ring the alarm |
| Esc | Pause |

The game saves by itself in the browser. Start over, on the first screen, erases it.

Tests: `npm test` (scripted play, objects, people and fighting, break-ins and police, and whether every object can be reached), `npm run test:real` (mouse and keyboard), `npm run shots`, `npm run perf`. They need Playwright.
