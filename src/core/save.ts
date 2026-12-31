/**
 * One save, kept in the browser. It holds only what has changed from the data files, plus a version number. When the format
 * changes, add a step to UPGRADES that turns the old form into the new one, so every old save keeps loading.
 */
const KEY = 'overnight-ban', VERSION = 1;
type Blob = { v: number; [k: string]: unknown };
const UPGRADES: Record<number, (d: Blob) => Blob> = {};
let works = true; try { localStorage.setItem(KEY + '-test', '1'); localStorage.removeItem(KEY + '-test'); } catch { works = false; }
export const store = {
  /** False when this page is not allowed to keep anything. */ works,
  write(d: Record<string, unknown>) { try { localStorage.setItem(KEY, JSON.stringify({ ...d, v: VERSION })); return true; } catch { return false; } },
  read(): Blob | null { try { const s = localStorage.getItem(KEY); return s ? upgrade(JSON.parse(s)) : null; } catch { return null; } },
  clear() { try { localStorage.removeItem(KEY); } catch { /* nothing kept */ } },
};
export function upgrade(d: Blob): Blob | null { while (d.v < VERSION) { const f = UPGRADES[d.v]; if (!f) return null; d = f(d); } return d.v === VERSION ? d : null; }
