import { CHAT, DEEDS, SOCIAL, TAKE, TELL } from '../data/social';
import type { People } from './people';
import type { Memory } from './mind';
import type { Person } from './person';

interface Chat { a: Person; b: Person; lines: [Person, string][]; i: number; t: number; tell: Memory | null; }
/** First names are enough between neighbours. */
export const short = (p: Person | undefined) => !p ? 'somebody' : p.spec.job === 'Passing through' ? 'a stranger' : p.spec.name.replace(/^(Officer|Sergeant) (\w+) /, '').split(' ')[0];
/**
 * People who stand about together talk. If one of them knows something about the player that the other does not, that is what they
 * talk about, and then the other one knows it too. Away from the block it goes on without anybody hearing it.
 */
export class Gossip {
  chats: Chat[] = []; private t = 0; private rest = new Map<string, number>(); private hour = -1; private used: string[] = []; constructor(private P: People) {}
  /** Something `a` could tell `b`: the juiciest thing b has not heard. */
  private secret(a: Person, b: Person): Memory | null { let best: Memory | null = null, s = 1; for (const m of a.heart.memories) { const j = DEEDS[m.what].juicy; if (j <= s || !TELL[m.what] || m.who === b.id || b.heart.memories.some(o => o.what === m.what && o.who === m.who && Math.abs(o.t - m.t) < 3)) continue; best = m; s = j; } return best; }
  private pass(a: Person, b: Person, m: Memory) { b.heart.learn(m.what, m.who, m.t, a.id); this.P.mark(); }
  step(dt: number) {
    const P = this.P, r = P.rnd, talking = P.talk.with; for (const c of [...this.chats]) {
      const { a, b } = c, off = [a, b].some(p => p.away || p.f.down || p.busyMind || p.state !== 'walking' || p === talking || (p.watch.mode !== 'free' && p.watch.mode !== 'rest')) || a.f.dist(b.f) > 3.4; if (off) { this.end(c, 6); continue; }
      for (const [p, o] of [[a, b], [b, a]]) if (p.body.mode === 'ground') p.f.square(p.f.bearing(o.f), .2); if ((c.t -= dt) > 0) continue; if (c.i >= c.lines.length) { if (c.tell) this.pass(a, b, c.tell); this.end(c, 40 + r() * 50); continue; }
      const [p, text] = c.lines[c.i++]; if (p.body.mode === 'ground') p.av.gesture('talk'); p.speak(text); c.t = 1.5 + text.length * .055;
    }
    if ((this.t += dt) < .5) return; this.t = 0; const now = P.town.clock.time; for (const [k, v] of this.rest) if (v <= 0) this.rest.delete(k); else this.rest.set(k, v - .5);
    const free = P.here.filter(p => !p.duty && !p.chat && p !== talking && p.watch.idle); for (let i = 0; i < free.length && this.chats.length < 3; i++) for (let j = 0; j < free.length; j++) {
      const a = free[i], b = free[j]; if (i === j || a.chat || b.chat || a.f.dist(b.f) > 2.7 || Math.abs(a.body.pos.y - b.body.pos.y) > .8) continue; const key = [a.id, b.id].sort().join(), meant = a.watch.stage?.with === b.id || b.watch.stage?.with === a.id; if (this.rest.has(key) || (!meant && r() > .25)) continue; this.start(a, b); }
    const h = Math.floor(now); if (h !== this.hour) { const first = this.hour < 0; this.hour = h; if (!first) this.offstage(); }
  }
  private start(a: Person, b: Person) {
    const r = this.P.rnd, pick = <T>(L: T[]) => L[Math.floor(r() * L.length)]; let m = this.secret(a, b); if (!m && (m = this.secret(b, a))) [a, b] = [b, a]; if (m && r() > .35 + (a.spec.nosy ?? .5) * .65) m = null; let lines: [Person, string][];
    if (m) { const who = this.P.byId(m.who), D = DEEDS[m.what], care = b.heart.tie(m.who), bad = D.other < 0, take = Math.abs(care) < .3 && r() < .6 ? TAKE.shrug : bad !== care < 0 ? TAKE.bad : TAKE.good; lines = [[a, this.fill(pick(TELL[m.what]!), m.who === a.id ? 'me' : short(who))], [b, pick(take)]]; }
    else { const fresh = CHAT.filter(c => !this.used.includes(c.say[0])), L = fresh.filter(c => c.who && c.who.includes(a.id) && c.who.includes(b.id)), c = L.length && r() < .8 ? pick(L) : pick(fresh.filter(c => !c.who)); if (!c) return; this.used.push(c.say[0]); if (this.used.length > 13) this.used.shift(); const p = c.who?.[0] === b.id ? [b, a] : [a, b]; lines = c.say.map((s, i) => [p[i % 2], s]); }
    a.chat = b.chat = true; this.chats.push({ a, b, lines, i: 0, t: .4 + r(), tell: m });
  }
  /** `me` for the person speaking, and their own things are `my`. */
  private fill(s: string, who: string) { return who === 'me' ? s.replace("{who}'s", 'my').replace('at {who}', 'at mine').replace('to {who}.', 'to me.').replace('{who} took', 'I took').replace('{who} got', 'I got').replaceAll('{who}', 'me') : s.replaceAll('{who}', who); }
  private end(c: Chat, wait: number) { c.a.chat = c.b.chat = false; this.chats = this.chats.filter(x => x !== c); this.rest.set([c.a.id, c.b.id].sort().join(), wait); }
  /** Once an hour, news also gets about among people who are not on the street. */
  offstage() { const P = this.P, out = P.people.filter(p => !p.duty && p.away && p.spec.ties && Object.keys(p.spec.ties).length); for (const a of out) for (const b of out) if (a !== b && a.heart.tie(b.id) > .4 && a.spec.ties![b.id] && P.rnd() < (a.spec.nosy ?? .5) * .3) { const m = this.secret(a, b); if (m) this.pass(a, b, m); } }
  drop(p: Person) { for (const c of [...this.chats]) if (c.a === p || c.b === p) this.end(c, 8); }
  clear() { for (const c of [...this.chats]) this.end(c, 0); }
}
export const CHAT_RANGE = SOCIAL.chatRange;
