import { createRequire } from 'node:module';
import { createServer } from 'vite';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire('/')('playwright');
/** Opens the real game in a real browser, stopped, so a script can press keys and step time exactly. */
export async function openGame({ w = 1280, h = 720, query = 'test', law = false, empty = false, args = [] } = {}) {
  const server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error' }); await server.listen();
  const url = server.resolvedUrls.local[0], browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', ...args] });
  const page = await browser.newPage({ viewport: { width: w, height: h } }), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url + '?' + query); await page.waitForFunction("window.game || window.failed", null, { timeout: 60000 }).catch(e => { console.log(errors); throw e; });
  // Help for scripts: stand somewhere and look at something the way a player would, with the mouse.
  const helpers = () => page.evaluate(([law, empty]) => { if (!window.game) return; if (!law) game.law.off = true; if (empty) { const t = game.traffic; t.clear = true; for (const d of [...t.drivers]) t.dismiss(d); for (const l of t.locals) l.car.hide(true); t.locals.length = 0; }
    const G = game, V = G.THREE.Vector3; window.T = {
      at(id) { const t = G.things.map.get(id) ?? G.things.parts.get(id) ?? G.wins.all.find(w => w.id === id) ?? G.things.all.flatMap(t => t.knobs).find(k => k.id === id); if (t) { if (t.root && t.item) return t.root.getWorldPosition(new V()); return t.at.clone(); } const d = G.doors.find(d => d.spec.id.endsWith(id)); if (d) return d.handleAt(); throw new Error('nothing called ' + id); },
      look(p) { for (let i = 0; i < 26; i++) { const c = G.camera, to = p.clone().sub(c.cam.position), dir = c.cam.getWorldDirection(new V()), yaw = Math.atan2(to.x, to.z), y0 = Math.atan2(dir.x, dir.z), pi = Math.asin(to.y / to.length()), p0 = Math.asin(dir.y); let dy = yaw - y0; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); c.yaw += dy * .7; c.pitch = Math.max(-1.3, Math.min(1.3, c.pitch - (pi - p0) * .7)); G.step(2); } },
      stand(x, y, z, look) { const t = typeof look === 'string' ? T.at(look) : new V(...look), yaw = Math.atan2(t.x - x, t.z - z); G.player.teleport(x, y, z, yaw); G.camera.reset(yaw); G.step(6); T.look(t); return G.see.focus?.id ?? null; },
      tap(k, n = 6) { G.input.press(k); G.step(1); G.input.release(k); G.step(n); }, hold(k, n) { G.input.press(k); G.step(n); G.input.release(k); G.step(1); },
      acts() { return G.see.acts.map(a => a.label); },
      choose(label) { G.input.press('KeyE'); G.step(20); const i = G.see.acts.findIndex(a => a.label.startsWith(label)); if (i < 0) { G.input.release('KeyE'); throw new Error(`no "${label}" in ${T.acts().join(', ')}`); } if (!G.see.open) { G.input.release('KeyE'); G.step(4); return; } G.input.press('Digit' + (i + 1)); G.step(1); G.input.release('Digit' + (i + 1)); G.input.release('KeyE'); G.step(4); },
      pose(n = 1) { for (let i = 0; i < n; i++) { G.step(1); G.avatar.update(G.player, 1, 1 / 60); } }, thing: id => G.things.map.get(id) };
  }, [law, empty]); await helpers();
  mkdirSync('shots', { recursive: true });
  return { page, errors, url, helpers, close: async () => { await browser.close(); await server.close(); },
    /** Draws from a free camera, or from the game camera when no view is given. */
    shot: async (name, view) => { const b64 = await page.evaluate(v => { const g = game, c = g.camera.cam; g.avatar.root.visible = true; if (v) { g.weather.soon = 0; g.draw(1, 0); for (const p of g.people.people) p.av.root.visible = !p.away; g.avatar.root.visible = true; g.wins.draw(); g.fx.draw(); for (const d of g.doors) d.draw(1); const o = [c.position.clone(), c.quaternion.clone(), c.fov]; c.position.set(...v.from); g.things.draw(c.position); for (const p of g.people.people) if (p.carried) p.carried.mesh.visible = !p.away; c.lookAt(...v.to); c.fov = v.fov ?? 60; c.updateProjectionMatrix(); g.renderer.render(g.scene, c); const s = g.renderer.domElement.toDataURL('image/jpeg', .88); c.position.copy(o[0]); c.quaternion.copy(o[1]); c.fov = o[2]; c.updateProjectionMatrix(); return s; } g.draw(1, 1 / 60); return g.renderer.domElement.toDataURL('image/jpeg', .88); }, view); (await import('node:fs')).writeFileSync(`shots/${name}.jpg`, Buffer.from(b64.split(',')[1], 'base64')); } };
}
