import { openGame } from './lib.mjs';
/** Plays the running game the way a person does: click Play, move the mouse, press keys, with mouse capture blocked. */
import { createRequire } from 'node:module'; void createRequire;
const g = await openGame({ w: 480, h: 270, query: 'at=street' }), P = g.page; let bad = 0; const ok = (c, w, i) => { if (!c) bad++; console.log(c ? '  pass ' : '  FAIL ', w, c ? '' : JSON.stringify(i)); };
await P.evaluate(() => { HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new Error('blocked')); });
const st = () => P.evaluate(() => ({ x: game.player.pos.x, z: game.player.pos.z, yaw: game.camera.yaw, pitch: game.camera.pitch, locked: game.input.locked }));
const a = await st(); await P.keyboard.down('w'); await P.waitForTimeout(400); await P.keyboard.up('w'); const a2 = await st(); ok(Math.abs(a2.x - a.x) < .01, 'nothing moves before Play', a2);
await P.click('#play'); await P.mouse.move(200, 130); await P.mouse.move(240, 130, { steps: 6 }); await P.waitForTimeout(1500); const b = await st(); ok(!b.locked && Math.abs(b.yaw - a.yaw) > .05, 'camera follows the pointer without dragging or capture', { a, b });
await P.mouse.move(478, 130, { steps: 4 }); await P.waitForTimeout(1500); const c = await st(); await P.waitForTimeout(1500); const d = await st(); ok(Math.abs(d.yaw - c.yaw) > .1, 'keeps turning at the window edge', { c, d });
await P.mouse.move(240, 130); await P.keyboard.down('w'); await P.waitForTimeout(3000); await P.keyboard.up('w'); const e = await st(); ok(Math.hypot(e.x - d.x, e.z - d.z) > .4, 'walks', { d, e });
await P.keyboard.press('Escape'); await P.waitForTimeout(400); ok(await P.evaluate(() => !document.getElementById('start').hidden), 'Escape pauses'); await P.click('#play'); await P.waitForTimeout(400); await P.keyboard.press('`'); await P.waitForTimeout(900); ok(await P.evaluate(() => !document.getElementById('debug').hidden), 'teleport menu opens');
await P.click('#places button:nth-child(4)'); await P.waitForTimeout(900); ok(await P.evaluate(() => game.player.pos.y > 7), 'teleports to the roof'); await P.keyboard.press('F3'); await P.waitForTimeout(3000); ok(await P.evaluate(() => /fps/.test(document.getElementById('stats').textContent)), 'frame meter shows');
await P.screenshot({ path: 'shots/real.png' }); console.log(bad ? bad + ' failed' : 'all passed', g.errors); await g.close(); process.exit(bad ? 1 : 0);
