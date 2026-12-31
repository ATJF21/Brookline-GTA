import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
/** Gathers everything from `public` into JSON packs of about 10 MB. Read by src/core/bytes.ts. */
const pack = (): Plugin => ({
  name: 'pack-assets', apply: 'build',
  closeBundle() {
    const index: Record<string, number> = {}; let n = 0, size = 0, files: Record<string, string> = {}; mkdirSync('dist/packs');
    const flush = () => { if (!size) return; writeFileSync(`dist/packs/${n++}.json`, JSON.stringify(files)); files = {}; size = 0; };
    for (const dir of ['sky', 'tex', 'people', 'ptex', 'things']) for (const f of (readdirSync(`dist/${dir}`) as string[]).sort()) { const p = `${dir}/${f}`, s = statSync(`dist/${p}`).size; if (size && size + s > 8e6) flush(); files[p] = readFileSync(`dist/${p}`).toString('base64'); index[p] = n; size += s; }
    flush(); writeFileSync('dist/packs/index.json', JSON.stringify(index)); for (const dir of ['sky', 'tex', 'people', 'ptex', 'things']) rmSync(`dist/${dir}`, { recursive: true });
  },
});
export default defineConfig({ base: './', plugins: [pack()], build: { target: 'es2022', chunkSizeWarningLimit: 6000, assetsInlineLimit: 0 }, server: { port: 5173 } });
