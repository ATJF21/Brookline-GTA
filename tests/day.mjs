import { openGame } from './lib.mjs';
/** Lets a whole day go by at the real pace and checks that everybody turns up where the plan says. Slow: a few minutes. */
const from = +(process.argv[2] ?? 13.5), hours = +(process.argv[3] ?? 6), G = await openGame({ w: 320, h: 180 });
await G.page.evaluate(() => { game.player.teleport(-31, .2, 6.6, 1); window.said = []; const s = game.people.say; game.people.say = (p, t) => { said.push([+game.clock.time.toFixed(2), p.id, t]); s(p, t); }; });
await G.page.evaluate(h => { game.clock.time = h; game.people.settle?.(true); }, from);
let late = 0; for (let k = 0; k < hours * 4; k++) {
  const r = await G.page.evaluate(() => { const t0 = performance.now(); let worst = 0; for (let i = 0; i < 1800; i++) { const a = performance.now(); game.step(1); worst = Math.max(worst, performance.now() - a); } const W = [], bad = []; for (const p of game.people.people) { if (p.duty) continue; const s = p.watch.plan(), w = p.away ? 'away' : `${p.watch.mode}/${s?.do}${s?.at ? ':' + s.at : ''}@${p.body.pos.x.toFixed(0)},${p.body.pos.z.toFixed(0)}${p.carried ? '+' + p.carried.kind : ''}${p.body.mode === 'sit' ? ' sat' : ''}`; if (!p.away) W.push(`${p.id} ${w}`); if (!p.stranger && s && ((s.do === 'gone') !== p.away)) bad.push(p.id); } const o = said.splice(0); return { t: +game.clock.time.toFixed(2), ms: ((performance.now() - t0) / 1800).toFixed(2), worst: worst.toFixed(0), W, bad, chats: game.people.gossip.chats.length, said: o }; });
  late += r.bad.length; console.log(`${r.t} step ${r.ms} ms, worst ${r.worst}`, r.W.join(' | ')); if (r.bad.length) console.log('   OUT OF PLACE', r.bad.join()); for (const s of r.said.slice(0, process.argv[4] ? 99 : 6)) console.log('     ', s.join(' '));
}
console.log('out of place, in all:', late, G.errors.slice(0, 5)); await G.close();
