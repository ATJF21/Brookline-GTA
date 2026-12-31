/**
 * Loads a binary asset by its path in `public`. Some hosts refuse file types such as .hdr and .glb, and hundreds of small
 * requests are slow, so the build gathers every asset into a few .json packs (see vite.config.ts). The dev server serves files as they are.
 */
const get = async (u: string) => { const r = await fetch(u); if (!r.ok) throw new Error(`${u} answered ${r.status}`); return r; };
const packs = new Map<number, Promise<Record<string, string>>>(); let index: Promise<Record<string, number>> | null = null;
export async function loadBytes(url: string): Promise<ArrayBuffer> {
  if (!import.meta.env.PROD) return (await get(url)).arrayBuffer();
  const name = url.replace(/^\.\//, ''); index ??= get('./packs/index.json').then(r => r.json()); const n = (await index)[name]; if (n === undefined) throw new Error(`${name} is not in the build`);
  let p = packs.get(n); if (!p) packs.set(n, p = get(`./packs/${n}.json`).then(r => r.json())); const pack = await p, text = atob(pack[name]); delete pack[name];
  const out = new Uint8Array(text.length); for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i); return out.buffer;
}
