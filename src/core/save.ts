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
let works = true; try { localStorage.setItem(KEY + '-test', '1'); localStorage.removeItem(KEY + '-test'); } catch { works = false; }
let slot = 1; try { slot = Math.max(1, Math.min(3, Number(localStorage.getItem(KEY + '-slot')) || 1)); } catch { /* the first */ }
export const store = {
  /** False when this page is not allowed to keep anything. */ works,
  get slot() { return slot; },
  choose(n: number) { slot = n; try { localStorage.setItem(KEY + '-slot', String(n)); } catch { /* not kept */ } },
  write(d: Record<string, unknown>) { try { localStorage.setItem(key(slot), JSON.stringify({ ...d, v: VERSION })); return true; } catch { return false; } },
  read(n = slot): Blob | null { try { const s = localStorage.getItem(key(n)); return s ? upgrade(JSON.parse(s)) : null; } catch { return null; } },
  clear(n = slot) { try { localStorage.removeItem(key(n)); } catch { /* nothing kept */ } },
  list() { return [1, 2, 3].map(n => { const d = store.read(n); return { n, used: !!d, about: (d?.about ?? null) as About | null }; }); },
};
export function upgrade(d: Blob): Blob | null { while (d.v < VERSION) { const f = UPGRADES[d.v]; if (!f) return null; d = f(d); } return d.v === VERSION ? d : null; }
