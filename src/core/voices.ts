import type * as THREE from 'three';
import { audio } from './audio';
/** One recording, for one person and one line. */
export interface Clip { type: string; data: ArrayBuffer; }
/** Files made with "Save all to a file" and put in the project's `voices` folder become part of the game. */
const built = import.meta.glob<Record<string, string>>('/voices/*.json', { import: 'default' });
const b64 = (d: ArrayBuffer) => { const u = new Uint8Array(d); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
const pack = (c: Clip) => `data:${c.type};base64,${b64(c.data)}`;
const unpack = (s: string): Clip | null => { const m = /^data:([^,]*);base64,(.*)$/.exec(s); if (!m) return null; try { return { type: m[1], data: Uint8Array.from(atob(m[2]), c => c.charCodeAt(0)).buffer }; } catch { return null; } };
const wait = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
/** Recorded lines. They live in this browser, apart from the saved game, so starting over does not lose them. */
export class Voices {
  clips = new Map<string, Clip>(); /** False if this browser will not keep them. */ keeps = false; private db: IDBDatabase | null = null; private ready = new Map<string, AudioBuffer>(); private now = new Map<string, AudioBufferSourceNode>();
  static key = (who: string, text: string) => `${who}|${text}`;
  async open() {
    for (const f of Object.values(built)) this.take(await f()); try { const r = indexedDB.open('overnight-voices', 1); r.onupgradeneeded = () => r.result.createObjectStore('clips'); this.db = await wait(r); const s = this.db.transaction('clips').objectStore('clips'), [k, v] = await Promise.all([wait(s.getAllKeys()), wait(s.getAll())]); k.forEach((id, i) => this.clips.set(String(id), v[i])); this.keeps = true; } catch { this.db = null; }
  }
  private async write(f: (s: IDBObjectStore) => void) { if (!this.db) return; await new Promise<void>((ok, no) => { const t = this.db!.transaction('clips', 'readwrite'); f(t.objectStore('clips')); t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error); }); }
  async set(id: string, c: Clip | null) { this.ready.delete(id); if (c) this.clips.set(id, c); else this.clips.delete(id); await this.write(s => c ? s.put(c, id) : s.delete(id)); }
  private take(o: unknown) { const L: [string, Clip][] = []; if (o && typeof o === 'object') for (const [id, s] of Object.entries(o)) { const c = id.includes('|') && typeof s === 'string' ? unpack(s) : null; if (c) { L.push([id, c]); this.clips.set(id, c); this.ready.delete(id); } } return L; }
  /** Everything in one file. */
  save() { return JSON.stringify(Object.fromEntries([...this.clips].map(([id, c]) => [id, pack(c)]))); }
  /** Returns how many recordings the file had. */
  async load(text: string) { let o: unknown; try { o = JSON.parse(text); } catch { return 0; } const L = this.take(o); if (L.length) await this.write(s => { for (const [id, c] of L) s.put(c, id); }); return L.length; }
  /** Say a line aloud, if somebody has recorded it. */
  async play(who: string, text: string, at: THREE.Vector3 | null, over = 1) {
    const id = Voices.key(who, text), c = this.clips.get(id); if (!c || !audio.ctx) return false; let b = this.ready.get(id); if (!b) { try { b = await audio.ctx.decodeAudioData(c.data.slice(0)); } catch { return false; } this.ready.set(id, b); } this.stop(who); const n = audio.voice(b, at, over); if (n) { this.now.set(who, n); n.onended = () => { if (this.now.get(who) === n) this.now.delete(who); }; } return !!n;
  }
  stop(who: string) { const n = this.now.get(who); if (n) { this.now.delete(who); try { n.stop(); } catch { /* it had finished */ } } }
}
export const voices = new Voices();
