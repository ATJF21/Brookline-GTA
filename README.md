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
| Tab, 1 to 8 | Show pockets, take something out |
| F3, ` | Frame meter, debug menu: teleport, time of day, make an object |
| Esc | Pause |

The game saves by itself in the browser. Start over, on the first screen, erases it.

Tests: `npm test` (scripted play, objects, and whether every object can be reached), `npm run test:real` (mouse and keyboard), `npm run shots`, `npm run perf`. They need Playwright.
