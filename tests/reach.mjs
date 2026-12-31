import { openGame } from './lib.mjs';
/** Can a player walk up to every single thing in the house, look at it, and be offered something to do? */
const g = await openGame({ empty: true, w: 320, h: 240 }), P = g.page, [part, of] = (process.argv[2] ?? '0/1').split('/').map(Number);
const r = await P.evaluate(([part, of]) => {
  for (const p of game.people.people) if (!p.duty) { p.watch.trip = { from: 0, do: 'gone' }; p.leave(); } /* Nobody in the way, or in the seats. */
  const G = game, V = G.THREE.Vector3, bad = [], hidden = [], all = []; for (const t of G.things.all) { if (t.where === 'worn') continue; if (t.item || t.kind.seats) all.push(t); all.push(...t.parts, ...t.knobs); } all.push(...G.wins.all, ...G.doors.map(d => ({ id: d.spec.id, door: d }))); let n = 0;
  const STAND = 1.72; for (const [i, t] of all.entries()) { if (i % of !== part) continue; n++;
    if (t.where === 'in') { const h = t.host; h.locked = false; h.jump(1); }
    for (let go = 0; go < 4; go++) {
    const at = T.at(t.id), aim = () => T.at(t.id); let ok = false, saw = new Set(), stood = 0;
    for (const r of [.75, 1.0, .55, 1.25]) { if (ok) break; for (let a = 0; a < 12 && !ok; a++) { const x = at.x + Math.sin(a * Math.PI / 6) * r, z = at.z + Math.cos(a * Math.PI / 6) * r, h = G.player.probe.ray(x, at.y + .25, z, { x: 0, y: -1, z: 0 }, 2.4); if (!h || h.timeOfImpact === 0) continue; const y = at.y + .25 - h.timeOfImpact + .02, p = new V(x, y, z); if (!G.player.probe.clear(p, STAND)) continue; stood++; const q = aim(), f = T.stand(x, y, z, [q.x, q.y, q.z]); saw.add(f); if (f === t.id) ok = true; } }
    if (ok) break; if (go === 3) { bad.push(`${t.id} (stood ${stood}, saw ${[...saw].join(' ')})`); break; }
      for (const id of saw) { const o = G.things.map.get(id); if (o?.item && o !== t && (o.where === 'world' || o.where === 'in')) { hidden.push([o, o.where]); o.where = 'gone'; } } } // take whatever was in front away and try again
    for (const [o, w] of hidden.splice(0)) o.where = w; if (t.where === 'in') t.host.jump(0); }
  return { n, bad };
}, [part, of]);
console.log(`${r.n - r.bad.length} of ${r.n} things can be reached and used`); for (const b of r.bad) console.log('  no: ' + b); for (const e of g.errors) console.log('error', e); await g.close(); process.exit(r.bad.length || g.errors.length ? 1 : 0);
