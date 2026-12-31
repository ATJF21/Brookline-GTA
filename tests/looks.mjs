import { openGame } from './lib.mjs';
/** Pictures of the menu, page by page. */
const g = await openGame({ w: 1280, h: 720, query: 'at=street' }), P = g.page, W = process.argv.slice(2); await P.evaluate(() => { HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new Error('no')); });
const snap = n => P.screenshot({ path: `shots/menu-${n}.png` }); await snap('start'); await P.click('#play'); await P.waitForTimeout(2500); await snap('play'); await P.keyboard.press('Escape'); await P.waitForTimeout(500);
for (const p of W.length ? W : ['map', 'games', 'settings', 'keys', 'credits']) { await P.click(`[data-page=${p}]`); await P.waitForTimeout(300); await snap(p); } console.log(g.errors); await g.close(); process.exit(0);
