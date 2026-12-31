import { openGame } from './lib.mjs';
/** Uses every place the way a player would: doors, counters, prices, hours, alarms. */
const g = await openGame({ query: 'test', law: true }); let bad = 0; const ok = (n, v) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n, v === true ? '' : JSON.stringify(v)); };
const R = await g.page.evaluate(async () => {
  const G = game, out = window.OUT = [], ok = (n, v) => { out.push([n, v]); }, H = G.hands, L = G.law, V = G.THREE.Vector3, S = id => G.venues.get(id); const at = (id, x, z) => { const v = S(id).v, c = v.turn === 0 ? 1 : 0, s = v.turn === 0 ? 0 : v.turn / 90; return [v.at[0] + x * c + z * s, .19, v.at[1] - x * s + z * c]; };
  const set = h => { G.clock.to(h); G.people.settle(); G.venues.settle(); G.step(40); }, use = (id, x, z, thing, label) => { const p = at(id, x, z); T.stand(...p, thing); const a = G.see.focus?.acts() ?? [], i = a.find(q => q.label.startsWith(label)); if (!i) { ok(`${id}: ${label}`, `no such choice at ${G.see.focus?.id}: ${a.map(q => q.label)}`.replace(/^/, '!')); return false; } i.run(); G.step(20); return true; };
  L.off = false; set(16.1); H.cash = 500;
  for (const s of G.venues.list) ok(`${s.v.id} has its keeper`, !!G.venues.keeper(s));
  // In through every front door on foot, by the keyboard.
  for (const s of G.venues.list) { const d = G.doors.find(d => d.spec.id.startsWith(s.v.id + '.front')); G.go(s.v.id); G.step(10); T.look(d.handleAt()); for (let k = 0; k < 12 && G.see.focus?.id !== d.spec.id; k++) T.hold('KeyW', 6); T.tap('KeyE'); G.step(40); const c = at(s.v.id, s.v.door[0] - (s.v.id === 'cinema' ? .55 : 0), -1.6), dc = d.centre; T.look(new V(dc.x, 1.4, dc.z)); T.hold('KeyW', 75); T.look(new V(c[0], 1.4, c[2])); T.hold('KeyW', 70); ok(`walk into ${s.v.id}`, G.venues.here?.v.id === s.v.id || `!${d.open} ${G.player.pos.toArray().map(v => v.toFixed(1))}`); if (d.open) d.toggle(); G.step(40); }
  // Buying.
  use('books', -2.6, -4.1, 'books.caseL2', 'Buy a book'); ok('a book in hand', H.held?.kind.name === 'Book' && H.cash === 492); if (H.held) H.drop();
  use('bar', .8, -5.4, 'bar.taps', 'Buy a beer'); ok('a beer', H.held?.placed.kind); const b = H.held; b && G.things.useAct(b).run(); ok('drinks it', b?.left === 3); if (H.held) H.drop();
  use('deli', -1.8, -3.7, 'deli.case', 'Buy a croissant'); ok('a croissant', H.held?.placed.kind === 'croissant'); if (H.held) H.drop();
  use('deli', -.05, -3.7, 'deli.counter', 'Buy a sandwich'); ok('a sandwich', H.held?.placed.kind === 'sandwich'); if (H.held) H.drop();
  set(14);
  // Pawn: buy the radio, sell it back.
  use('pawn', -1.6, -2.4, 'pawn.radio', 'Buy the boombox'); ok('bought the radio', H.held?.id === 'pawn.radio' && G.venues.paid.has('pawn.radio')); const c0 = H.cash; use('pawn', .1, -3.6, 'pawn.counter', 'Sell the boombox'); ok('sold it back for half', H.cash - c0 === 55 || H.cash - c0);
  // Bank.
  use('bank', -.35, -4.7, 'bank.t2', 'Put in $20'); ok('saved', G.venues.savings === 20); use('bank', -.35, -4.7, 'bank.t2', 'Take out $20'); ok('withdrawn', G.venues.savings === 0);
  // Clinic.
  G.people.player.health = 40; use('clinic', 1.9, -2.7, 'clinic.desk', 'Get patched up'); await new Promise(r => setTimeout(r, 2600)); ok('patched up', G.people.player.health === G.people.player.max);
  // Theatre: without a ticket, and with one.
  set(16); G.player.teleport(...at('cinema', 3.2, -13), 0); G.step(200); ok('asked for a ticket', G.venues.get('cinema').asked > 1 && !G.venues.trespass); G.step(900); ok('no ticket is trespass', G.venues.trespass?.v.id === 'cinema'); G.player.teleport(...at('cinema', 0, -6), 0); G.step(200); L.clear(); L.crimes = []; use('cinema', -3.1, -7.4, 'cinema.booth', 'Buy a ticket'); ok('ticket', G.venues.ticket > G.clock.time); G.player.teleport(...at('cinema', 3.2, -13), 0); G.step(60); ok('welcome with one', !G.venues.trespass); use('cinema', .9, -19.9, 'cinema.row21', 'Sit down'); ok('sits for the film', G.player.mode === 'sit' && G.venues.film.on); G.player.stand(); if (H.held) H.drop();
  // Theft: out of the door with a clock.
  L.clear(); L.crimes = []; set(14); G.player.teleport(...at('books', 1.1, -2.1), 0); G.step(5); H.take(G.things.map.get('books.clock')); G.step(20); ok('not a thief yet', !G.people.stolen.has('books.clock')); G.player.teleport(...at('books', 0, 1.5), 0); G.step(10); ok('a thief outside', G.people.stolen.has('books.clock') && L.crimes.some(c => c.kind === 'theft')); if (H.held) H.drop(); L.clear(); L.crimes = [];
  // Behind the counter.
  G.player.teleport(...at('bar', 2.8, -9.4), 0); G.step(30); ok('no going behind the bar', G.venues.trespass?.v.id === 'bar'); G.go('street'); G.step(30);
  // Closing time.
  set(16.98); G.player.teleport(...at('bank', 0, -2), 0); for (let i = 0; i < 6; i++) G.step(60); ok('bank shuts with a warning', !S('bank').open && S('bank').shut > 0 && !G.venues.trespass); G.go('street'); G.step(200);
  set(3); L.clear(); ok('locked at night', G.doors.filter(d => /^(books|bar|deli|pawn|bank|cinema)\.front/.test(d.spec.id)).every(d => d.locked)); ok('clinic at night: Priya', G.venues.keeper(S('clinic'))?.id === 'priya');
  G.player.teleport(...at('bank', 0, -2), 0); G.step(400); ok('bank alarm', S('bank').alarm > 0 || S('bank').told); G.step(500); ok('police called', L.level > 0); G.go('street'); L.clear();
  G.player.teleport(...at('books', 0, -2), 0); G.step(200); ok('bookstore has no alarm', S('books').alarm === 0 && G.venues.trespass?.v.id === 'books');
  // Safes: the slip of paper gives the numbers.
  G.things.useAct(G.things.map.get('bank.slip')).run(); G.hud.shut(); ok('bank numbers known', G.things.known.has('bank')); G.things.useAct(G.things.map.get('pawn.slip')).run(); G.hud.shut();
  // Turn yourself in.
  set(12); H.cash = 100; L.setLevel(1); use('police', 0, -2.9, 'police.desk', 'Turn yourself in'); await new Promise(r => setTimeout(r, 3600)); ok('out of the station', L.level === 0 && H.cash === 70 && Math.hypot(G.player.pos.x - 108, G.player.pos.z + 12) < 3 || `!${L.level} ${H.cash} ${G.player.pos.toArray().map(v => v.toFixed(1))}`);
  // Saving.
  G.venues.savings = 77; const d = JSON.parse(JSON.stringify(G.snapshot())); G.venues.savings = 0; G.venues.paid.clear(); G.load(d); G.step(20); ok('bank and purchases saved', G.venues.savings === 77 && G.venues.paid.has('pawn.radio')); delete d.venues; for (const k of Object.keys(d.things ?? {})) if (/^(books|bar|deli|pawn|bank|clinic|police|cinema)\./.test(k)) delete d.things[k]; G.load(d); G.step(20); ok('a save from before the shops loads', G.venues.savings === 0);
  return out;
}).catch(async e => [...await g.page.evaluate(() => window.OUT), ['script', '!' + e.message.slice(0, 200)]]);
for (const [n, v] of R) ok(n, typeof v === 'string' && v[0] === '!' ? (console.log(v), false) : v); console.log(g.errors.slice(0, 6), bad ? bad + ' FAILED' : 'ALL OK'); await g.close();
