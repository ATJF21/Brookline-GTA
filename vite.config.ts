import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
/** Wraps .hdr and .glb files in JSON, because some hosts refuse those types. Read by src/core/bytes.ts. */
const wrapBinaries = (): Plugin => ({
  name: 'wrap-binaries', apply: 'build',
  closeBundle() {
    for (const f of readdirSync('dist', { recursive: true }) as string[]) if (/\.(hdr|glb)$/.test(f)) {
      writeFileSync(`dist/${f}.json`, JSON.stringify({ base64: readFileSync(`dist/${f}`).toString('base64') })); rmSync(`dist/${f}`);
    }
  },
});
export default defineConfig({ base: './', plugins: [wrapBinaries()], build: { target: 'es2022', chunkSizeWarningLimit: 6000, assetsInlineLimit: 0 }, server: { port: 5173 } });
