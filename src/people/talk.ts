import { audio } from '../core/audio';
import type { Input } from '../core/input';
import { DEEDS, SOCIAL } from '../data/social';
import { effects, holds, type Pick, type World } from './mind';
import type { People } from './people';
import type { Person } from './person';
import { short } from './gossip';

export interface Choice { label: string; run: () => void; }
/** A conversation: what they say, what the player can say back, and what comes of it. */
export class Talk {
  with: Person | null = null; text = ''; choices: Choice[] = []; pick = 0; private node: string | null = null; private page: 'topics' | 'deeds' = 'topics'; private going = 0; private quiet = 0; private greeted = 0; constructor(private P: People) {}
  get on() { return !!this.with; }
  get world(): World { return this.P.world; }
  /** Name, and what they think of the player. */
  get title() { const p = this.with!; return p.met || p.unnamed !== 'Somebody' ? p.name : 'Somebody'; }
  get about() { const p = this.with!, h = p.heart; return p.met ? `${p.spec.job}. ${short(p) === 'a stranger' ? 'This one' : short(p)} ${h.opinion}.` : ''; }

  open(p: Person) {
    const P = this.P, me = P.player; this.with = p; this.node = null; this.page = 'topics'; this.pick = 0; this.going = 0; p.chat = false; p.attend(); p.phone(false); if (p.watch.mode === 'checking' || p.watch.mode === 'errand') p.watch.mode = 'free'; me.square(me.bearing(p.f), .5); const first = !p.met; this.answer(this.greeting(p)); p.met = true; p.name = p.spec.name; if (first) P.mark(); if (p.body.mode === 'ground') p.av.gesture('talk'); this.list();
  }
  private one(L: string[]) { return L[Math.floor(this.P.rnd() * L.length)]; }
  private words(k: string) { const p = this.with!; return this.one(p.words(k) ?? p.words('hello')!); }
  private greeting(p: Person) {
    const h = p.heart; this.greeted++; const m = [...h.memories].reverse().find(m => !m.told && DEEDS[m.what].juicy > 1); if (m) { m.told = true; const D = DEEDS[m.what], L = m.from ? D.heard : m.who === p.id ? D.mine : D.saw; if (L.length) return this.one(L).replaceAll('{who}', short(this.P.byId(m.who))).replaceAll('{from}', short(this.P.byId(m.from))); }
    return this.words(h.dread > .45 ? 'hiFear' : h.like < SOCIAL.foe ? 'hiHate' : p.anger + p.fear > .3 ? 'wary' : h.like >= SOCIAL.friend && p.met ? 'hiLike' : p.met ? 'again' : 'hello');
  }
  /** They say something. */
  private answer(text: string) { const p = this.with!; this.text = text; this.quiet = .35; p.speak(text); p.attend(); if (p.body.mode === 'ground' && !p.av.acting) p.av.gesture('talk'); }
  close(line?: string) { const p = this.with; if (!p) return; if (line) p.speak(line); this.with = null; this.text = ''; this.choices = []; if (p.state === 'talking') p.attend(.4); }
  /** Say this, and then the conversation is over. */
  private last(text: string, wait = 1.6) { this.answer(text); this.choices = []; this.going = wait; }

  // ---- what can be said
  private ways(L: Pick[]): Choice[] { const h = this.with!.heart; return L.filter(p => holds(p[2], h, this.world)).map(([label, go, , todo]) => ({ label, run: () => { effects(todo, h, this.world); this.P.mark(); this.go(go); } })); }
  private go(id: string) { if (this.with!.state !== 'talking') return; const s = this.with!.heart.script, n = id ? s?.nodes[id] : null; if (!n) { this.node = null; this.list(); return; } this.node = id; effects(n.do, this.with!.heart, this.world); this.answer(this.one(n.say)); this.list(); }
  private list() {
    const p = this.with!, h = p.heart, s = h.script, P = this.P, L: Choice[] = [], held = P.things.hands.held; this.pick = 0; const n = this.node && s ? s.nodes[this.node] : null; if (n?.pick) { const ways = this.ways(n.pick); if (ways.length) { this.choices = ways; return; } } this.node = null;
    if (this.page === 'topics') {
      if (s) L.push(...this.ways(s.hub)); if (s?.want && !h.flags.has('given')) L.push({ label: 'Need anything?', run: () => { h.flags.add('asked'); this.answer(s.want!.ask); this.list(); } }); if (held && held.item!.size !== 'big' || held && s?.want && held.placed.kind.startsWith(s.want.kind)) L.push({ label: `Give them the ${held!.name.toLowerCase()}`, run: () => this.give() }); if (!p.duty) L.push({ label: 'What\'s the news?', run: () => this.news() }); L.push({ label: 'Something else', run: () => { this.page = 'deeds'; this.list(); } }, { label: 'Goodbye', run: () => this.last(this.words('bye'), 1.2) });
    } else {
      L.push({ label: 'Say something nice', run: () => this.nice() }, { label: 'Flirt', run: () => this.flirt() }, { label: 'Insult', run: () => this.insult() }, { label: 'Threaten', run: () => this.threaten() }, { label: `Pay for silence ($${this.price(p)})`, run: () => this.bribe() }, { label: 'Hand over your wallet', run: () => this.rob() }, p.tag ? { label: 'You can go now', run: () => { p.tag = null; p.watch.stage = null; this.last(this.words('go')); } } : { label: 'Walk with me', run: () => this.along() }); if (P.things.hands.cash >= SOCIAL.giveCash) L.push({ label: `Give them $${SOCIAL.giveCash}`, run: () => { P.world.pay(-SOCIAL.giveCash); h.purse += SOCIAL.giveCash; h.warm(h.again('cash') === 1 ? 7 : 2); audio.play('coin', null, .5); this.answer(this.words('giveYes')); this.list(); } }); L.push({ label: 'Back', run: () => { this.page = 'topics'; this.list(); } });
    } this.choices = L.slice(0, 9);
  }

  // ---- what comes of it
  private near(what: Parameters<People['seen']>[0]) { this.P.seen(what, this.with!); }
  /** How frightening the player is just now. */
  get menace() { const P = this.P, i = P.things.hands.held?.item, h = this.with!.heart; return .3 + (i && i.size === 'hand' && i.mass >= .5 && i.sound !== 'cloth' ? .28 : 0) + h.dread * .3 + (h.memories.some(m => m.what === 'hit' || m.what === 'floored' || m.what === 'robbed') ? .15 : 0) + (P.town.law.level ? .08 : 0) + (P.town.law.night ? .06 : 0) + P.rnd() * .16; }
  price(p: Person) { return 10 + Math.round(((p.spec.honest ?? .5) * 20 + (p.watch.knows.length + p.heart.memories.filter(m => DEEDS[m.what].other < -5).length) * 12) / 5) * 5; }
  private nice() { const h = this.with!.heart, n = h.again('nice'); if (n > 4) { /* Said too often, it stops meaning anything. */ this.answer(this.words('nice')); } else if (h.like < -35 || h.dread > .55) { h.like += 1; this.answer(this.words('niceNo')); } else { h.warm(8 / n); this.answer(this.words('nice')); } this.list(); }
  private flirt() {
    const p = this.with!, h = p.heart, n = h.again('flirt'), open = p.spec.heart === 'open' && !p.duty; if (!open || h.dread > .3 || h.like < -10) { if (n > 1) h.warm(-5 * n); this.answer(this.words('flirtNo')); if (n > 2) { this.last(this.words('flirtNo')); return; } }
    else if (h.love >= .5 && h.like >= SOCIAL.friend) { h.love = Math.min(1, h.love + .1); h.warm(3); h.flags.add('sweet'); this.answer(this.words('flirtHot')); } else if (h.like + this.P.rnd() * 14 > 6 || n === 1) { h.love = Math.min(1, h.love + .22); h.warm(5 / n + 1); this.answer(this.words('flirtYes')); if (n > 1) h.learn('flirt', p.id, this.P.now); } else { h.warm(-3); this.answer(this.words('flirtNo')); } this.near('flirt'); this.list();
  }
  private insult() {
    const p = this.with!, h = p.heart; h.learn('insult', p.id, this.P.now); if (h.again('insult') > 1) h.like -= 5; p.anger = Math.min(1, p.anger + .2 + p.spec.temper * .4); this.near('insult'); if (p.anger > .5 && p.spec.temper > .55 && p.spec.nerve > .4 && !p.duty) { this.close(this.words('insult')); p.provoke(this.P.player); return; } if (p.anger > .5) { this.close(this.words('insult')); this.huff(p); return; } this.answer(this.words('insult')); this.list();
  }
  /** Walk off, and stay cross. */
  private huff(p: Person) { p.foe = this.P.player.body ? this.P.player : null; p.state = 'wary'; }
  private threaten() {
    const p = this.with!, h = p.heart, P = this.P, won = !p.duty && this.menace > p.spec.nerve * .95; h.learn('threat', p.id, P.now); p.fear = Math.min(1, p.fear + .15); this.near('threat');
    if (won) { h.dread = Math.min(1, h.dread + .2); P.world.hush(h); this.last(this.words('threatYes'), 1.8); return; } p.anger = Math.min(1, p.anger + .3); const line = this.words('threatNo'); P.town.law.commit('threat', p.f.chest, p.id); if (p.spec.temper > .5 && p.spec.nerve > .5 && !p.duty) { this.close(line); p.provoke(P.player); } else { this.close(line); this.huff(p); }
  }
  private bribe() {
    const p = this.with!, h = p.heart, n = this.price(p), W = this.world; if (W.cash < n) { W.note(`You do not have $${n}.`); return; } const no = p.duty || (p.spec.honest ?? .5) > .72 || h.like < -45 && (p.spec.greed ?? .4) < .6; if (no) { h.warm(-3); this.answer(this.words('bribeNo')); this.list(); return; }
    W.pay(-n); h.purse += n; audio.play('coin', null, .6); W.hush(h); h.learn('bribe', p.id, this.P.now); h.warm(4 + (p.spec.greed ?? .4) * 8); this.near('bribe'); this.answer(this.words('bribeYes')); this.list();
  }
  private rob() {
    const p = this.with!, h = p.heart, P = this.P; if (h.purse < 1) { this.answer(this.words('poor')); this.list(); return; } const won = !p.duty && this.menace + .06 > p.spec.nerve; if (won) { const n = Math.round(h.purse); h.purse = 0; P.world.pay(n); audio.play('coin', null, .7); P.world.note(`$${n}`); p.av.touch('Right', P.player.chest, .8); h.learn('robbed', p.id, P.now); P.town.law.commit('robbery', p.f.chest, p.id); this.near('robbed'); this.close(this.words('robYes')); p.fear = 1; p.foe = P.player; p.scareSoon = 1.1; return; }
    h.learn('threat', p.id, P.now); const line = this.words('robNo'); P.town.law.commit('threat', p.f.chest, p.id); this.near('threat'); this.close(line); if (p.spec.nerve > .5 && !p.duty) p.provoke(P.player); else { p.foe = P.player; p.fear = .8; p.scareSoon = .8; }
  }
  private along() { const p = this.with!, h = p.heart, ok = !p.duty && (h.like >= SOCIAL.askAlong || h.love >= .5 || h.dread > .55) && p.id !== 'tomas'; if (!ok) { this.answer(this.words('comeNo')); this.list(); return; } if (p.body.mode === 'sit') p.body.stand(); p.watch.mode = 'free'; p.idleHands(); p.tag = { left: 240 }; this.last(this.words('comeYes'), 1.1); }
  private news() { const p = this.with!, h = p.heart, n = h.script?.news?.[h.news]; if (h.like < SOCIAL.foe || h.dread > .5) this.answer(this.words('noNews')); else if (n && h.like >= n[0]) { h.news++; h.warm(1); this.answer(n[1]); this.P.mark(); } else this.answer(this.words(n && h.like < n[0] && h.news === 0 ? 'hello' : 'noNews')); this.list(); }
  private give() {
    const p = this.with!, h = p.heart, H = this.P.things.hands, i = H.held; if (!i) return; const k = i.placed.kind, W = h.script?.want, owner = this.P.owner(i); if (owner === p.id || (owner === 'peg' && p.id === 'imani')) { H.release(i); this.P.things.putBack(i); if (this.P.stolen.has(i.id)) { this.P.stolen.delete(i.id); h.learn('thief', p.id, this.P.now); this.answer('That is mine. Where did you get that?'); } else this.answer(this.words('giveYes')); this.list(); return; }
    if (W && !h.flags.has('given') && k.startsWith(W.kind)) { H.release(i); i.gone(); h.flags.add('given'); h.learn('gift', p.id, this.P.now); h.warm(W.like - DEEDS.gift.me); effects(W.do, h, this.world); this.near('gift'); this.answer(W.thanks); this.P.mark(); this.list(); return; }
    if (p.duty || !(p.spec.likes ?? ['coffeeCup', 'croissant']).some(l => k.startsWith(l))) { this.answer(this.words('giveNo')); this.list(); return; } H.release(i); i.gone(); if (h.again('gift') === 1) h.learn('gift', p.id, this.P.now); else h.warm(2); this.near('gift'); this.answer(this.words('giveYes')); this.P.mark(); this.list();
  }

  step(dt: number, input: Input) {
    const p = this.with; if (!p) return; const me = this.P.player; if (this.going > 0 && (this.going -= dt) <= 0) { this.close(); return; } if (p.state !== 'talking' || p.f.down || me.down || me.heldBy || p.away || p.f.dist(me) > SOCIAL.chatRange || p.watch.mode === 'calling' || p.watch.mode === 'warning') { this.with = null; this.choices = []; return; } p.attend(1); this.quiet = Math.max(0, this.quiet - dt);
    if (input.take('KeyQ')) { this.close(this.going ? undefined : this.words('bye')); return; } if (!this.choices.length || this.quiet > 0) return; const n = this.choices.length; if (input.wheel) { this.pick = Math.max(0, Math.min(n - 1, this.pick + Math.sign(input.wheel))); input.wheel = 0; } if (input.take('ArrowDown')) this.pick = (this.pick + 1) % n; if (input.take('ArrowUp')) this.pick = (this.pick + n - 1) % n;
    for (let i = 0; i < n; i++) if (input.take('Digit' + (i + 1))) { this.choices[i].run(); return; } if (input.take('KeyE') || input.take('Enter')) this.choices[this.pick].run();
  }
}
