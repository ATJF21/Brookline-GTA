import { openGame } from './lib.mjs';
/** Can a player walk up to every single thing in the house, look at it, and be offered something to do? */
const g = await openGame({ empty: true, w: 320, h: 240 }), P = g.page, [part, of] = (process.argv[2] ?? '0/1').split('/').map(Number);
const r = { n: 0, bad: [] }; for (let end = false; !end;) { const q = await P.evaluate(([part, of, only]) => {
  for (const p of game.people.people) if (!p.duty) { p.watch.trip = { from: 0, do: 'gone' }; p.leave(); } /* Nobody in the way, or in the seats. */
  if (only && !window.AT) { game.clock.to(12); game.weather.choose(3); game.weather.settle(); game.school.settle(); }
  const G = game, V = G.THREE.Vector3, bad = [], hidden = [], all = []; for (const t of G.things.all) { if (t.where === 'worn' || t.where === 'stowed') continue; if (t.item || t.kind.seats || t.kind.sells && t.id.startsWith('bhs.')) all.push(t); all.push(...t.parts, ...t.knobs); } all.push(...G.wins.all, ...G.doors.map(d => ({ id: d.spec.id, door: d }))); let n = 0; if (only) all.splice(0, all.length, ...all.filter(t => t.id.startsWith(only)));  else all.splice(0, all.length, ...all.filter(t => !t.id.startsWith('bhs.')));
  const STAND = 1.72; const from = window.AT ?? 0, t0 = performance.now(); let end = true; for (const [i, t] of all.entries()) { if (i % of !== part || i < from) continue; if (performance.now() - t0 > 15000) { window.AT = i; end = false; break; } n++;
    if (t.where === 'in') { const h = t.host; h.locked = false; h.jump(1); }
    for (let go = 0; go < 4; go++) {
    const at = T.at(t.id), aim = () => T.at(t.id); let ok = false, saw = new Set(), stood = 0;
    for (const r of [.75, 1.0, .55, 1.25]) { if (ok) break; for (let a = 0; a < 12 && !ok; a++) { const x = at.x + Math.sin(a * Math.PI / 6) * r, z = at.z + Math.cos(a * Math.PI / 6) * r, h = G.player.probe.ray(x, at.y + .25, z, { x: 0, y: -1, z: 0 }, 2.4); if (!h || h.timeOfImpact === 0) continue; const y = at.y + .25 - h.timeOfImpact + .02, p = new V(x, y, z); if (!G.player.probe.clear(p, STAND)) continue; stood++; const q = aim(), f = T.stand(x, y, z, [q.x, q.y, q.z]); saw.add(f); if (f === t.id) ok = true; } }
    if (ok) break; if (go === 3) { if (stood || !t.s?.fixed) bad.push(`${t.id} (stood ${stood}, saw ${[...saw].join(' ')})`); break; }
      for (const id of saw) { const o = G.things.map.get(id); if (o?.item && o !== t && (o.where === 'world' || o.where === 'in')) { hidden.push([o, o.where]); o.where = 'gone'; } } } // take whatever was in front away and try again
    for (const [o, w] of hidden.splice(0)) o.where = w; if (t.where === 'in') t.host.jump(0); }
  return { n, bad, end, at: window.AT, all: all.length };
}, [part, of, process.argv[3] ?? '']); r.n += q.n; r.bad.push(...q.bad); end = q.end; for (const b of q.bad) console.log('  no: ' + b); if (process.argv[3]) console.log(`   ${q.at} of ${q.all}`); }
console.log(`${r.n - r.bad.length} of ${r.n} things can be reached and used`); for (const e of g.errors) console.log('error', e); await g.close(); process.exit(r.bad.length || g.errors.length ? 1 : 0);
