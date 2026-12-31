/**
 * Builds a person's GLB from tools/people/<name>.json with the ara3d library, run in a browser page against local files only.
 * Setup: unpack the npm packages ara3d@0.34.0 and ara3d-data@1.4.0 into a scratch folder as <dir>/ara3d and <dir>/ara3d-data.
 * Usage: node tools/bake-person.mjs <dir> nell
 */
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const { chromium } = createRequire('/')('playwright'), [, , dir, name] = process.argv, root = path.resolve(import.meta.dirname, '..');
const roots = { '/ara3d/': path.join(dir, 'ara3d/'), '/data/': path.join(dir, 'ara3d-data/assets/'), '/three/': path.join(root, 'node_modules/three/') }, type = { '.js': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png' };
const page0 = `<!doctype html><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/examples/jsm/":"/three/examples/jsm/"}}</script><script type="module">import{createCharacterGLB}from'/ara3d/dist/index.js';window.bake=async(i,o)=>{const u=await createCharacterGLB(i,{assetsUrl:'/data/',...o});let s='';for(let k=0;k<u.length;k+=32768)s+=String.fromCharCode(...u.subarray(k,k+32768));return btoa(s)}</script>`;
const server = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(page0); } for (const k in roots) if (u.startsWith(k)) { const f = path.resolve(roots[k], u.slice(k.length)); if (f.startsWith(path.resolve(roots[k])) && fs.existsSync(f)) { r.writeHead(200, { 'content-type': type[path.extname(f)] ?? 'application/octet-stream' }); return r.end(fs.readFileSync(f)); } } r.writeHead(404); r.end(); }).listen(0);
const url = `http://localhost:${server.address().port}`, b = await chromium.launch(), p = await b.newPage();
await p.route('**/*', r => /^(blob:|data:)/.test(r.request().url()) || r.request().url().startsWith(url) ? r.continue() : r.abort());
await p.goto(url); await p.waitForFunction('window.bake'); const [input, opt] = JSON.parse(fs.readFileSync(path.join(root, `tools/people/${name}.json`)));
const out = path.join(root, `public/people/${name}.glb`); fs.writeFileSync(out, Buffer.from(await p.evaluate(([i, o]) => bake(i, o), [input, opt]), 'base64')); console.log(out, fs.statSync(out).size); await b.close(); server.close();
