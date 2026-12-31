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
| E | Open or close a door |
| F3, ` | Frame meter, teleport menu |
| Esc | Pause |

Tests: `npm test` (scripted play), `npm run test:real` (mouse and keyboard), `npm run shots`, `npm run perf`. They need Playwright.
