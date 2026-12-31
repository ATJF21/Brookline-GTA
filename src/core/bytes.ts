/**
 * Loads a binary asset. Some hosts refuse file types such as .hdr and .glb, so the build
 * stores them as base64 inside .json (see vite.config.ts) and the dev server serves them raw.
 */
export async function loadBytes(url: string): Promise<ArrayBuffer> {
  const get = async (u: string) => { const r = await fetch(u); if (!r.ok) throw new Error(`${u} answered ${r.status}`); return r; };
  if (!import.meta.env.PROD) return (await get(url)).arrayBuffer();
  const text = atob(((await (await get(`${url}.json`)).json()) as { base64: string }).base64), out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
  return out.buffer;
}
