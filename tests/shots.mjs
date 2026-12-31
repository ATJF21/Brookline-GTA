import { openGame } from './lib.mjs';
const V = {
  front: { from: [7, 2.2, 3], to: [0, 4, -12] }, street: { from: [-28, 1.8, 0], to: [10, 3.5, -4] }, streetback: { from: [28, 2.2, 1], to: [-10, 3.5, 1] }, corner: { from: [-9, 2.5, -6], to: [2, 4, -14] },
  back: { from: [-7, 3, -35], to: [2, 3.5, -24] }, alley: { from: [-14, 1.8, -39.5], to: [-26, 6, -36] }, roof: { from: [-3, 11, -8], to: [2, 7.5, -20] },
  hall: { from: [2.0, 2.6, -12.2], to: [2.6, 2.2, -19] }, living: { from: [1, 2.6, -12], to: [-3, 1.9, -16] }, kitchen: { from: [1, 2.6, -20.6], to: [-3, 1.9, -24] }, landing: { from: [1.8, 5.6, -23.5], to: [3, 4.8, -13] }, bed: { from: [-4, 5.6, -16], to: [0, 5, -11.6] },
};
const pick = process.argv.slice(2), g = await openGame(); await g.page.evaluate(() => { game.step(30); });
for (const k of Object.keys(V)) if (!pick.length || pick.includes(k)) await g.shot(k, V[k]);
console.log(await g.page.evaluate(() => JSON.stringify({ stats: game.stats, strides: game.avatar.strides, calls: game.renderer.info.render })), g.errors); await g.close();
