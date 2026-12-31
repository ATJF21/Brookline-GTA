import { createRequire } from 'node:module';
import { createServer } from 'vite';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire('/')('playwright');
/** Opens the real game in a real browser, stopped, so a script can press keys and step time exactly. */
export async function openGame({ w = 1280, h = 720, query = 'test' } = {}) {
  const server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' }); await server.listen();
  const url = server.resolvedUrls.local[0], browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: w, height: h } }), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url + '?' + query); await page.waitForFunction('window.game', null, { timeout: 60000 }).catch(e => { console.log(errors); throw e; });
  mkdirSync('shots', { recursive: true });
  return { page, errors, url, close: async () => { await browser.close(); await server.close(); },
    /** Draws from a free camera, or from the game camera when no view is given. */
    shot: async (name, view) => { const b64 = await page.evaluate(v => { const g = game, c = g.camera.cam; g.avatar.root.visible = true; if (v) { g.avatar.update(g.player, 1, 1 / 60); for (const d of g.doors) d.draw(1); const o = [c.position.clone(), c.quaternion.clone(), c.fov]; c.position.set(...v.from); c.lookAt(...v.to); c.fov = v.fov ?? 60; c.updateProjectionMatrix(); g.renderer.render(g.scene, c); const s = g.renderer.domElement.toDataURL('image/jpeg', .88); c.position.copy(o[0]); c.quaternion.copy(o[1]); c.fov = o[2]; c.updateProjectionMatrix(); return s; } g.draw(1, 1 / 60); return g.renderer.domElement.toDataURL('image/jpeg', .88); }, view); (await import('node:fs')).writeFileSync(`shots/${name}.jpg`, Buffer.from(b64.split(',')[1], 'base64')); } };
}
