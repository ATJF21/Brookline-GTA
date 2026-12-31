import { openGame } from './lib.mjs';
/** A saved game that cannot be opened is never lost: damaged, half damaged, from a newer version, and when the browser is full. */
const g = await openGame({ w: 960, h: 540, query: 'test&save' }), P = g.page; let bad = 0;
const ok = (c, t, x) => { if (!c) bad++; console.log(c ? '  pass ' : '  FAIL ', t, c ? '' : JSON.stringify(x)?.slice(0, 900)); };
const again = async () => { await P.waitForTimeout(300); await P.waitForFunction('window.game || window.failed', null, { timeout: 60000 }); await P.waitForTimeout(500); await P.waitForFunction('window.game', null, { timeout: 60000 }); await g.helpers(); };
const start = async text => { await P.evaluate(t => { sessionStorage.clear(); const real = Storage.prototype.setItem; localStorage.clear(); localStorage.setItem('overnight-ban', t); Storage.prototype.setItem = function (k, v) { if (this === localStorage) return; real.call(this, k, v); }; }, text); await P.reload(); await again(); };
const keys = () => P.evaluate(() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])));
await P.evaluate(() => { game.hands.cash = 777; });
const whole = await P.evaluate(() => JSON.stringify({ ...JSON.parse(JSON.stringify(game.snapshot())), v: 1 }));
for (const [name, text] of [['cut short', whole.slice(0, whole.length >> 1)], ['from a newer version', JSON.stringify({ ...JSON.parse(whole), v: 99 })], ['with a broken part', JSON.stringify({ ...JSON.parse(whole), people: 5, cars: 'x', weather: null, crew: 7 })]]) {
  await start(text); let k = await keys(); ok(k['overnight-ban-damaged-1'] === text, `a game ${name} is put aside whole`, Object.keys(k)); await P.evaluate(() => game.step(60)); ok(await P.evaluate(() => Number.isFinite(game.player.pos.y) && game.hands.cash !== 777), 'and a new game runs in its place');
  const r = await P.evaluate(() => game.save()); k = await keys(); ok(r && k['overnight-ban-damaged-1'] === text && JSON.parse(k['overnight-ban']).v === 1, 'which is saved, and the old one is still there', r);
}
await P.evaluate(() => { document.querySelector('#menu [data-page=games]').click(); }); let t = await P.evaluate(() => document.querySelector('#sheet-body')?.textContent ?? document.querySelector('#sheet').textContent); ok(/could not be opened/.test(t) && /Save it to a file/.test(t), 'the menu lists it', t.slice(0, 500)); await P.screenshot({ path: 'shots/save-menu.png' });
// No room for a copy: nothing may be written over the old one.
await P.addInitScript(() => { const real = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (this === localStorage && /damaged/.test(k)) throw new Error('full'); return real.call(this, k, v); }; });
await start('{"v":1,'); ok((await keys())['overnight-ban'] === '{"v":1,' && !await P.evaluate(() => game.save()) && (await keys())['overnight-ban'] === '{"v":1,', 'with no room for a copy, the old game is left alone'); 
ok(await P.evaluate(() => /cannot be saved/.test(document.querySelector('#note').textContent)), 'and the player is told that nothing is being saved');
console.log(bad ? `${bad} checks failed` : 'all passed', g.errors.slice(0, 5)); await g.close(); process.exit(bad ? 1 : 0);
