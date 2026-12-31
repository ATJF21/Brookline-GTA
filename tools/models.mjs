/**
 * Shrinks Poly Haven models (CC0) for the game: fewer triangles, small WebP textures, compact numbers. Part names and pivots are kept.
 * Usage: node tools/models.mjs <folder with <name>/m.gltf> <node_modules with gltf-transform, sharp, meshoptimizer> [name ...]
 */
import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'; import fs from 'node:fs'; import path from 'node:path';
const [, , src, mods, ...only] = process.argv, req = createRequire(path.resolve(mods, 'x.js')), imp = n => import(pathToFileURL(req.resolve(n)));
const { NodeIO, getBounds } = await imp('@gltf-transform/core'), { ALL_EXTENSIONS } = await imp('@gltf-transform/extensions'), F = await imp('@gltf-transform/functions'), { MeshoptSimplifier } = await imp('meshoptimizer'), sharp = (await imp('sharp')).default;
const out = path.resolve(import.meta.dirname, '../public/things'); fs.mkdirSync(out, { recursive: true }); await MeshoptSimplifier.ready; let total = 0;
for (const n of only.length ? only : fs.readdirSync(src)) {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), doc = await io.read(path.join(src, n, 'm.gltf')), root = doc.getRoot(), tris = () => root.listMeshes().flatMap(m => m.listPrimitives()).reduce((s, p) => s + (p.getIndices()?.getCount() ?? 0) / 3, 0);
  const b = getBounds(root.listScenes()[0]), size = Math.max(...b.max.map((v, i) => v - b.min[i])), goal = size > 1 ? 7000 : size > .4 ? 4000 : 1600, t0 = tris(), px = size > 1.2 ? 1024 : size > .5 ? 512 : 256;
  await doc.transform(F.dedup(), F.weld(), ...(t0 > goal ? [F.simplify({ simplifier: MeshoptSimplifier, ratio: goal / t0, error: .004 })] : []), F.textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [px, px], quality: 78 }), F.prune({ keepLeaves: true }), F.quantize());
  const f = path.join(out, n + '.glb'); await io.write(f, doc); total += fs.statSync(f).size; console.log(n, (fs.statSync(f).size / 1024 | 0) + 'k', t0 | 0, '->', tris() | 0);
}
console.log('total MB', (total / 1e6).toFixed(1));
