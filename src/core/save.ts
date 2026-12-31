/**
 * Three saved games, kept in the browser. Each holds only what has changed from the data files, plus a version number. When the
 * format changes, add a step to UPGRADES that turns the old form into the new one, so every old save keeps loading. The first
 * game keeps the name that the only one used to have, so a save from before there were three is simply game 1.
 */
const KEY = 'overnight-ban', VERSION = 1, key = (n: number) => n > 1 ? `${KEY}-${n}` : KEY;
type Blob = { v: number; [k: string]: unknown };
/** What the menu says about a saved game. */
export interface About { lead: string; day: string; clock: string; cash: number; done: number; at: number; }
const UPGRADES: Record<number, (d: Blob) => Blob> = {};
/** An old game that could not be opened is put aside under a name of its own, never thrown away. */
const aside = (n: number, i: number) => `${key(n)}-damaged-${i}`, KEEP = 5; type Why = 'damaged' | 'newer';
/** This page may not write to these games, because the old one is still there and could not be copied. */
const held = new Set<number>(); let failing = false, said = false;
let works = true; try { localStorage.setItem(KEY + '-test', '1'); localStorage.removeItem(KEY + '-test'); } catch { works = false; }
let slot = 1; try { slot = Math.max(1, Math.min(3, Number(localStorage.getItem(KEY + '-slot')) || 1)); } catch { /* the first */ }
export const store = {
  /** False when this page is not allowed to keep anything. */ works,
  get slot() { return slot; },
  choose(n: number) { slot = n; try { localStorage.setItem(KEY + '-slot', String(n)); } catch { /* not kept */ } },
  /** Set by the game: saving stopped working, or works again. */ told: (() => {}) as (ok: boolean) => void,
  get failing() { return failing || held.has(slot); },
  write(d: Record<string, unknown>) { let ok = false; if (!held.has(slot)) try { localStorage.setItem(key(slot), JSON.stringify({ ...d, v: VERSION })); ok = true; } catch { /* no room */ } if (ok === failing || !ok && !said) { said = true; failing = !ok; store.told(ok); } return ok; },
  /** Is there something in this place that cannot be read? */
  bad(n = slot): Why | null { try { const s = localStorage.getItem(key(n)); if (!s) return null; let d: Blob; try { d = JSON.parse(s); } catch { return 'damaged'; } if (typeof d?.v === 'number' && d.v > VERSION) return 'newer'; return upgrade(d) ? null : 'damaged'; } catch { return null; } },
  /** Puts an unreadable game aside, so that a new one can be kept in its place. If there is no room for that, nothing is written over it. */
  shelve(n = slot) { let s: string | null = null; try { s = localStorage.getItem(key(n)); if (!s) return true; const i = Array.from({ length: KEEP }, (_, i) => i + 1).find(i => { const o = localStorage.getItem(aside(n, i)); return o === null || o === s; }); if (!i) throw new Error('full'); localStorage.setItem(aside(n, i), s); if (localStorage.getItem(aside(n, i)) !== s) throw new Error('not copied'); localStorage.removeItem(key(n)); return true; } catch { held.add(n); return false; } },
  /** What has been put aside from this game, the latest last. */
  shelf(n = slot) { const L: string[] = []; try { for (let i = 1; i <= KEEP; i++) { const s = localStorage.getItem(aside(n, i)); if (s) L.push(s); } } catch { /* nothing */ } return L; },
  read(n = slot): Blob | null { try { const s = localStorage.getItem(key(n)); return s ? upgrade(JSON.parse(s)) : null; } catch { return null; } },
  clear(n = slot) { try { localStorage.removeItem(key(n)); } catch { /* nothing kept */ } },
  list() { return [1, 2, 3].map(n => { const d = store.read(n); return { n, used: !!d, about: (d?.about ?? null) as About | null }; }); },
};
export function upgrade(d: Blob): Blob | null { if (!d || typeof d !== 'object' || typeof d.v !== 'number') return null; while (d.v < VERSION) { const f = UPGRADES[d.v]; if (!f) return null; d = f(d); } return d.v === VERSION ? d : null; }
