import * as THREE from 'three';
import { audio } from '../core/audio';
import { TROLLEY } from '../data/missions';
import type { Actor } from '../people/actor';
import type { Trolley } from '../vehicles/trolley';
import type { Mission } from './missions';

type V3 = [number, number, number]; const F = .37 + .5, HIS: V3 = [.93, F, 2.81], FRIEND: V3 = [-.93, F, 1.57];
interface S { t: Trolley; he: Actor; phone: THREE.Mesh; mood: 'away' | 'hm' | 'look' | 'asked' | 'up'; left: number; seen: number; jolt: number; nods: number; tries: number; t0: number; turn: number; way: 1 | -1; rock: number; rung: boolean }
let d: S;
const look = (k: S['mood'], t: number) => { d.mood = k; d.left = t; };
/** Along the whole trolley, front to back: 0 at the driver, about 20 at the far end. */
const along = (p: THREE.Vector3) => { const i = d.t.aboard(p); return i < 0 ? -1 : i ? 14.2 + d.t.local(p, 1).z : 3.75 - d.t.local(p, 0).z; };
export const trolley: Mission & { peek: () => S; along: typeof along } = {
  text: TROLLEY, peek: () => d, along,
  setup(M) {
    const W = M.W; W.traffic.clear = true; W.line.staged = true; for (const t of W.line.cars) t.away(); const t = W.line.cars[1], he = M.actor('preston'); t.set(M.data.s as number ?? 160); t.v = 1; t.pace = 1;
    const phone = M.prop(new THREE.Mesh(new THREE.BoxGeometry(.075, .012, .15), new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: .25, emissive: 0x9fc4ff, emissiveIntensity: .9 })));
    d = { t, he, phone, mood: 'away', left: 2.5, seen: 0, jolt: 4.5, nods: 3, tries: 0, t0: 0, turn: 0, way: -1, rock: 0, rung: false };
    const w = t.world(HIS, 0); he.enter([w.x, w.y, w.z], 0); he.script = () => {}; he.touched = () => M.fail('He yells. Every head on the trolley comes round. All three of them.');
    const put = (l: V3, i: number, yaw: number) => { const q = t.world(l, i); return [q.x, q.y + .03, q.z, t.parts[i].yaw + yaw] as [number, number, number, number]; };
    M.swap = false; W.crew.partner.hold = true; const start: [V3, number, number] = M.at >= 2 ? [[0, .37, 1.6], 0, Math.PI] : M.at === 1 ? [[-.1, .37, 1.9], 0, .3] : [[0, .37, 3.4], 1, Math.PI]; M.place('nell', put(...start), put([0, .37, .6], 0, 0));
    W.crew.nod = () => { if (M.at > 1) return; if (!d.nods) { M.note('He has had enough questions for one night.'); return; } if (d.mood === 'asked') return; M.lose('alone'); d.nods--; W.crew.partner.speak(['Excuse me, does this go to Riverside?', 'Is this the C or the E? Be honest.', 'Sorry. Where does the D go?'][d.nods]); look('asked', 4.6); he.say('asked', true); };
  },
  always(M, dt) {
    const W = M.W, t = d.t, P = W.player, L = W.line, here = t.aboard(P.pos), at = along(P.pos); d.t0 += dt; d.left -= dt;
    // Stop and go, and a jolt every so often: first the bell, then the lurch.
    d.jolt -= dt; if (d.jolt < 1.1 && !d.rung) { d.rung = true; t.ring(); } if (d.jolt < 0) { d.jolt = 5.2 + Math.random() * 1.4; d.rung = false; } const lurch = d.jolt > 4.2 && d.t0 > 5; const go = M.at < 2 ? 1 : 1.9; t.pace = lurch ? go * 1.6 : d.jolt < 1.1 ? go * .55 : go; if (lurch) { t.v = Math.max(t.v, go * 1.35); d.rock = 1; } d.rock = Math.max(0, d.rock - dt * 1.6); if (lurch && d.jolt > 5.1) audio.play('rattle', t.parts[0].pos, .8);
    if (here < 0 && M.at < 2) return 'You are off the trolley, and he is still on it.'; if (here < 0 && t.state === 'running') return 'You are off the trolley, and he is still on it.';
    // Where he is, and which way he looks.
    const seated = !!L.ride; let sees = false;
    if (d.mood !== 'up') {
      if (d.left <= 0) { if (d.mood === 'away' || d.mood === 'asked') { look('hm', .62); if (Math.random() < .5) d.he.say('hmm', true); } else if (d.mood === 'hm') look('look', 1.1 + Math.random() * .9); else look('away', 2.1 + Math.random() * 1.9); }
      if (d.mood === 'away' && !seated && P.speed > 2.4) { look('hm', .4); M.tip = 'He heard you run.'; } const want = d.mood === 'look' ? .98 : d.mood === 'hm' ? .35 : d.mood === 'asked' ? -.75 : -.2; d.turn += (want - d.turn) * Math.min(1, dt * 9); L.keep(d.he.body, t, 0, HIS, -Math.PI / 2 - d.turn); sees = d.mood === 'look';
    } else { // Up and down the aisle, looking for it.
      const b = d.he.body; if (b.mode === 'sit') { const w = t.world([.05, .4, 2.6], 0); b.stand(); d.he.f.place(w.x, w.y, w.z, t.parts[0].yaw + Math.PI); } const q = along(b.pos), end = d.way < 0 ? t.world([0, .37, 3.6], 1) : t.world([0, .37, 2.7], 0); if (q >= 0) d.he.go(end, false, .5); if (Math.hypot(end.x - b.pos.x, end.z - b.pos.z) < .7) d.way = -d.way as 1 | -1; sees = Math.sign(at - q) === -d.way && Math.abs(at - q) < 7 || Math.abs(at - q) < 1;
    }
    const moving = !seated && P.speed > .38, caught = sees && (d.mood === 'up' ? !seated && t.state !== 'stopped' : moving); d.seen = Math.max(0, Math.min(1, d.seen + (caught ? dt * (d.mood === 'up' ? 1.5 : 2.3) : -dt * .3))); if (d.seen > .3) M.lose('still'); if (d.seen >= 1) { d.he.say('seen', true); return d.mood === 'up' ? '"You. You were standing right here." Sit down next time.' : 'He saw you coming all the way up the aisle.'; }
    if (M.at < 2 && t.s > 246) return 'This is his stop. He got off, and the phone went with him.';
    const f = d.phone; f.visible = !M.data.got; L.taken = f.visible ? f.position : null; if (f.visible) { const w = t.world([.95, F - .055, 2.2], 0); f.position.copy(w); f.rotation.set(0, t.parts[0].yaw + .3, 0); }
    L.keep(W.crew.partner.f.body, t, 0, FRIEND, Math.PI / 2);
    const head = d.he.body.pos.clone(); head.y += d.he.body.mode === 'sit' ? 1.55 : 2; M.tag('he', head, { away: 'Reading', hm: 'Hm?', look: 'Looking', asked: 'Explaining the C line', up: 'Where is my phone?' }[d.mood], d.mood === 'look' || d.mood === 'up' && sees); M.heat = Math.max(d.seen, d.mood === 'look' ? .6 : .2);
    if (!W.cars.car) { const c = t.world([0, 2.6, 0], here === 1 ? 1 : 0), o = t.world([0, .3, .01], here === 1 ? 1 : 0); W.cars.lantern = { from: c, to: o, angle: 1.25, power: 34 }; }
  },
  draw(M) { M.W.camera.cam.rotation.z += Math.sin(d.t0 * 19) * d.rock * .012; },
  stages: [
    { id: 'creep', begin(M) { M.pinless = true; }, step(M) { const q = along(M.W.player.pos); M.bar = { label: d.seen > .02 ? 'He is wondering about you' : `His stop in ${Math.max(0, Math.round(246 - d.t.s))} m`, v: d.seen > .02 ? d.seen : (246 - d.t.s) / 86, hot: d.seen > .02 }; if (q < 0 || q > 2.15) return; M.data.s = Math.min(d.t.s, 212); return true; } },
    { id: 'lift', begin(M) { M.pinless = true;
      M.target('phone', 'His phone', d.phone.position, () => [{ label: 'Lift it', run: () => { const good = d.jolt > 4 || d.jolt < .12; if (d.mood === 'look') { d.seen = 1; M.fail('He was looking straight at your hand.'); return; } if (good) { M.data.got = true; audio.play('cloth', d.phone.position, .6); M.note('Lighter than two sets of books ought to be.'); } else { M.lose('deft'); d.seen = Math.min(1, d.seen + .62); look('hm', .3); d.he.say('hmm', true); M.note('Too still. He felt that. Wait for the jolt after the bell.'); if (d.seen >= 1) M.fail('He caught your hand on his phone.'); } } }], .34); },
      step(M) { const lurch = d.jolt > 4.2; M.bar = { label: d.seen > .02 ? 'He is wondering about you' : lurch ? 'Now' : d.jolt < 1.1 ? 'The bell' : 'Smooth track', v: d.seen > .02 ? d.seen : lurch ? 1 : 1 - d.jolt / 4.2, hot: d.seen > .02 }; if (!M.data.got) return; M.data.s = Math.min(d.t.s, 215); return true; } },
    { id: 'off', begin(M) { M.data.got = true; d.t0 = 0; d.t.keepOpen = false; d.nods = 0; M.tune = 'chase'; },
      step(M) {
        const t = d.t; if (d.mood !== 'up' && d.t0 > 6.5) { look('up', 1e9); d.way = -1; d.he.speak('My phone. Where is my phone?'); } const stop = t.stops[0].s + 5.2; M.bar = { label: d.seen > .02 ? 'He is looking at you' : t.state === 'stopped' ? 'The doors are open. Go!' : `Coolidge Corner in ${Math.max(0, Math.round(stop - t.s))} m`, v: d.seen > .02 ? d.seen : Math.max(0, (stop - t.s) / 60), hot: d.seen > .02 };
        if (t.state === 'stopped') { M.tip = 'Get off, now.'; if (t.wait < 1.4 && t.aboard(M.W.player.pos) >= 0) return 'The doors closed with you inside. He has all night to look.'; return t.aboard(M.W.player.pos) < 0 && M.W.player.mode === 'ground' || undefined; } if (t.done.has(t.stops[0].stop.id)) return 'You missed the stop.';
      } },
  ],
};
