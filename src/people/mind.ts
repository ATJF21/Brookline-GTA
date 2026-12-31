import { DEEDS, MANNERS, OPINION, SOCIAL, type Deed } from '../data/social';
import type { PersonSpec } from '../data/people';
/** One thing somebody remembers about the player. */
export interface Memory { what: Deed; /** The person it was done to. */ who: string; /** Hour of the game clock. */ t: number; /** '' if they were there, otherwise who told them. */ from: string; /** Said it to the player already. */ told: boolean; }
/** What the characters say, from src/data/talk. */
export interface Script { lines: Record<string, string[]>; hub: Pick[]; nodes: Record<string, { say: string[]; pick?: Pick[]; do?: string }>; news?: [number, string][]; want?: { kind: string; ask: string; thanks: string; like: number; do?: string }; }
/** What the player can say: the words, where it leads, when it is there, and what it does. */
export type Pick = [string, string, string?, string?];
const files = import.meta.glob<Script>('../data/talk/*.json', { eager: true, import: 'default' });
export const SCRIPTS: Record<string, Script> = Object.fromEntries(Object.entries(files).map(([f, s]) => [f.match(/(\w+)\.json$/)![1], s]));
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Somebody's opinion of the player, everything it rests on, and how it fades. */
export class Mind {
  /** -100 to 100. */ like = 0; /** Fear that lasts, 0 to 1. */ dread = 0; /** 0 to 1. */ love = 0; memories: Memory[] = []; flags = new Set<string>(); news = 0; /** Until this hour they say they saw nothing. */ hush = -1; private day = -1; private times: Record<string, number> = {}; purse: number; script: Script | null; private purseMax: number;
  constructor(public spec: PersonSpec) { this.purse = this.purseMax = spec.cash ?? 30; this.script = SCRIPTS[spec.id] ?? null; }
  /** How much they care about somebody, from -1 to 1. */
  tie(id: string) { return id === this.spec.id ? 1 : this.spec.ties?.[id]?.[1] ?? (this.spec.cares.includes(id) ? .6 : .25); }
  get opinion() { return this.dread > .45 ? 'is afraid of you' : OPINION.find(([k]) => this.like < k)![1]; }
  /** The words for a moment: their own, or what anybody like them would say. */
  bank(k: string): string[] | null { return this.script?.lines[k] ?? (this.spec.lines as Record<string, string[]>)[k] ?? MANNERS[this.spec.manner ?? 'firm'][k] ?? null; }
  /** Called when time passes. Feelings fade by the day, wallets fill up again, and people can be charmed afresh. */
  clock(t: number) { const d = Math.floor(t / 24); if (this.day < 0) this.day = d; while (this.day < d) { this.day++; this.like *= .93; this.dread *= .75; this.times = {}; this.purse = Math.min(this.purseMax, this.purse + this.purseMax * .7); this.memories = this.memories.filter(m => t - m.t < 24 * (3 + DEEDS[m.what].juicy)); } }
  /** How many times today, counting this one. */
  again(k: string) { return this.times[k] = (this.times[k] ?? 0) + 1; }
  /** Something happened to them, or in front of them, or they have just been told of it. Returns false if it is old news. */
  learn(what: Deed, who: string, t: number, from = ''): boolean {
    const D = DEEDS[what], me = who === this.spec.id, old = this.memories.find(m => m.what === what && m.who === who && Math.abs(m.t - t) < 3); if (old) { if (!from && old.from) { old.from = ''; old.told = false; } return false; }
    const k = from ? .5 : 1, care = me ? 1 : this.tie(who); if (me) this.like += D.me; else { const c = D.other * k * (.45 + Math.abs(care)) * (care < 0 ? -.5 : 1); this.like += c; if (what === 'flirt' && care > .6 && this.spec.heart === 'open') this.like -= 14 * k; } this.dread = clamp(this.dread + (D.dread?.[me ? 0 : 1] ?? 0) * k, 0, 1); this.like = clamp(this.like, -100, 100);
    if (D.juicy || me) { this.memories.push({ what, who, t, from, told: false }); if (this.memories.length > 14) this.memories.splice(this.memories.findIndex(m => m.told) < 0 ? 0 : this.memories.findIndex(m => m.told), 1); } return true;
  }
  warm(n: number) { this.like = clamp(this.like + n * (n > 0 ? this.spec.warm ?? 1 : 1), -100, 100); }
  get friend() { return this.like >= SOCIAL.friend; }
  save() { const o: Record<string, unknown> = { l: +this.like.toFixed(1), d: +this.dread.toFixed(2), n: this.news, p: Math.round(this.purse), y: this.day }; if (this.love) o.v = +this.love.toFixed(2); if (this.hush > 0) o.h = +this.hush.toFixed(1); if (this.flags.size) o.f = [...this.flags]; if (this.memories.length) o.m = this.memories.map(m => [m.what, m.who, +m.t.toFixed(2), m.from, +m.told]); return o; }
  load(d: Record<string, unknown> | undefined) { if (!d) return; this.like = d.l as number; this.dread = d.d as number; this.news = d.n as number; this.purse = d.p as number; this.day = d.y as number; this.love = (d.v as number) ?? 0; this.hush = (d.h as number) ?? -1; this.flags = new Set((d.f as string[]) ?? []); this.memories = ((d.m as [Deed, string, number, string, number][]) ?? []).filter(m => DEEDS[m[0]]).map(([what, who, t, from, told]) => ({ what, who, t, from, told: !!told })); }
}
/** What the conditions and effects in the data files can ask about and change. */
export interface World { cash: number; night: boolean; hurt: boolean; facts: Set<string>; knows: (what: string) => void; pay: (n: number) => void; heal: () => void; give: (kind: string) => void; note: (t: string) => void; hush: (m: Mind) => void; mind: (id: string) => Mind | undefined; }
/** "like>=20 & !flag:x | fact:y". `|` binds loosest. */
export function holds(rule: string | undefined, m: Mind, w: World): boolean {
  if (!rule) return true; return rule.split('|').some(any => any.split('&').every(s0 => { let s = s0.trim(); if (!s) return true; const no = s[0] === '!'; if (no) s = s.slice(1); let r: boolean; const n = s.match(/^(like|love|cash)>=(-?[\d.]+)$/); if (n) r = (n[1] === 'like' ? m.like : n[1] === 'love' ? m.love : w.cash) >= +n[2]; else if (s === 'night') r = w.night; else if (s === 'hurt') r = w.hurt; else if (s.startsWith('flag:')) r = m.flags.has(s.slice(5)); else if (s.startsWith('fact:')) r = w.facts.has(s.slice(5)); else if (s.startsWith('flag2:')) { const [, who, f] = s.split(':'); r = !!w.mind(who)?.flags.has(f); } else throw new Error('no such condition: ' + s); return r !== no; }));
}
/** "like+5; fact:signs; cash+20". */
export function effects(todo: string | undefined, m: Mind, w: World) {
  if (!todo) return; for (const s0 of todo.split(';')) { const s = s0.trim(); if (!s) continue; const n = s.match(/^(like|love|cash)([+-][\d.]+)$/); if (n) { const v = +n[2]; if (n[1] === 'like') m.warm(v); else if (n[1] === 'love') m.love = clamp(m.love + v, 0, 1); else w.pay(v); } else if (s.startsWith('flag:')) m.flags.add(s.slice(5)); else if (s.startsWith('fact:')) w.facts.add(s.slice(5)); else if (s.startsWith('known:')) w.knows(s.slice(6)); else if (s.startsWith('note:')) w.note(s.slice(5)); else if (s.startsWith('give:')) w.give(s.slice(5)); else if (s === 'heal') w.heal(); else if (s === 'hush') w.hush(m); else throw new Error('no such effect: ' + s); }
}
