import * as THREE from 'three';
import { loadBytes } from './core/bytes';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { createPhysics } from './core/physics';
import { Input } from './core/input';
import { Builder } from './world/builder';
import { buildStreet, scatterLeaves } from './world/street';
import { buildHouse } from './world/house';
import type { Door } from './world/door';
import { HOUSE } from './data/house';
import { STREET, YARD } from './data/street';
import { Player } from './player/player';
import { Avatar, fade } from './player/avatar';
import { FollowCamera } from './camera/follow';
import { Hud } from './ui/hud';
import { material, MATS, type MatKey } from './world/materials';

const STEP = 1 / 60, params = new URLSearchParams(location.search), test = params.has('test');
export const PLACES: Record<string, [string, number, number, number, number]> = {
  street: ['Larkin Street', -20, .1, 1, Math.PI / 2], door: ['Front door', 2.35, 1.1, -9.9, Math.PI], landing: ['Upstairs landing', 2.3, 4.1, -14, 0], roof: ['House roof', -2, 9.2, -18, 0], yard: ['Back yard', 1, .3, -29, Math.PI], alley: ['Alley', -22, .3, -38.5, 0], flats: ['Flats roof', -20, 14.2, -30, Math.PI / 2],
};

async function boot() {
  const hud = new Hud(), canvas = document.querySelector('canvas')!, scene = new THREE.Scene(), physics = await createPhysics(), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.25; renderer.info.autoReset = false;
  hud.loading('Sky', .1); const sky = new HDRLoader().createDataTexture(await loadBytes('./sky/kloofendal_48d_partly_cloudy_puresky.hdr')); sky.mapping = THREE.EquirectangularReflectionMapping; scene.background = sky; scene.environment = sky; scene.backgroundRotation.y = scene.environmentRotation.y = 2.2; scene.environmentIntensity = .75; scene.backgroundIntensity = .9; scene.fog = new THREE.Fog(0xb9c6d2, 60, 260);
  hud.loading('Larkin Street', .35); const b = new Builder(physics, scene), doors: Door[] = []; buildStreet(b); buildHouse(b, HOUSE, YARD, doors); const stats = b.finish(); scatterLeaves(scene);
  // Late-autumn sun from the south-west. One shadow map covers the whole block.
  const sun = new THREE.DirectionalLight(0xffe2bd, 4.2); sun.position.set(-34, 40, 48).add(new THREE.Vector3(0, 0, -14)); sun.target.position.set(0, 0, -14); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 32, bottom: -30, near: 5, far: 130 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .035; scene.add(sun, sun.target);
  const lamps = HOUSE.rooms.filter(r => r.light).map(r => { const l = new THREE.PointLight(0xffd9a8, 7, 8.5, 1.7); l.position.set((r.x[0] + r.x[1]) / 2 - (r.id === 'hall' ? .8 : 0), HOUSE.floors[r.floor].ceil + YARD - .35, r.id === 'landing' ? -19 : (r.z[0] + r.z[1]) / 2); scene.add(l); return l; });
  hud.loading('People', .6); const avatar = await Avatar.load('./people/nell.glb'); scene.add(avatar.root, avatar.blob);
  const player = new Player(physics), input = new Input(canvas), camera = new FollowCamera(physics); physics.step();
  const go = (id: string) => { const [, x, y, z, yaw] = PLACES[id]; player.teleport(x, y, z, yaw); camera.reset(yaw); }; go(params.get('at') ?? 'street');
  const indoors = (p: THREE.Vector3) => p.x > HOUSE.x[0] && p.x < HOUSE.x[1] && p.z > HOUSE.z[0] && p.z < HOUSE.z[1] && p.y > .8 && p.y < HOUSE.eave;
  let focus: Door | null = null, safe = { x: -20, y: .1, z: 1, yaw: Math.PI / 2 }, time = 0;
  /** The door the player is looking at, if any is within reach. */
  const findDoor = () => { let best: Door | null = null, score = .55; const dir = camera.cam.getWorldDirection(new THREE.Vector3()), head = player.pos.clone().setY(player.pos.y + 1.2); for (const d of doors) { const to = d.centre.clone().sub(head); if (Math.abs(to.y) > 1.2 || Math.hypot(to.x, to.z) > 1.75) continue; to.copy(d.centre).sub(camera.cam.position).normalize(); const s = to.dot(dir); if (s > score) { score = s; best = d; } } return best; };
  const tick = () => {
    time += STEP; if (input.take('KeyE') && focus && player.mode === 'ground') focus.toggle();
    for (const d of doors) d.step(physics, STEP, player.collider); physics.step(); player.step(STEP, input, camera.yaw);
    const p = player.pos; if (player.mode === 'ground' && Math.abs(p.x) < 33) { if (time % .5 < STEP) safe = { x: p.x, y: p.y + .02, z: p.z, yaw: player.yaw }; }
    if (p.y < -4 || Math.abs(p.x) > 35.2 || p.z > 23 || p.z < -55) { player.teleport(safe.x, safe.y, safe.z, safe.yaw); hud.note('That way is not built yet. You turned back.'); }
    input.flush();
  };
  let scale = Math.min(devicePixelRatio, 1.5); const resize = () => { renderer.setPixelRatio(scale); renderer.setSize(innerWidth, innerHeight, false); camera.cam.aspect = innerWidth / innerHeight; camera.cam.updateProjectionMatrix(); }; addEventListener('resize', resize); resize();
  let inside = 0; const materialsOut = Object.keys(MATS) as MatKey[]; void materialsOut;
  const draw = (alpha: number, dt: number) => {
    camera.look(input, dt); for (const d of doors) d.draw(alpha); avatar.update(player, alpha, dt); fade.value = camera.update(player, alpha, dt); const vis = fade.value > .02; avatar.root.visible = vis;
    const want = indoors(player.pos) ? 1 : 0; inside += (want - inside) * Math.min(1, dt * 5); for (const m of avatar.meshes) (m.material as THREE.MeshStandardMaterial).envMapIntensity = 1 - inside * .65; const near = player.pos.distanceTo(lamps[0].position) < 45; for (const l of lamps) l.intensity = near ? 7 : 0;
    focus = player.mode === 'ground' ? findDoor() : null; hud.prompt(focus ? (focus.open ? 'Close door' : 'Open door') : player.mode === 'hang' ? 'climb' : player.mode === 'pole' ? 'pole' : null);
    renderer.info.reset(); renderer.render(scene, camera.cam);
  };
  hud.loading('Ready', 1); draw(1, STEP);
  const api = { player, camera, input, doors, scene, renderer, physics, avatar, stats, go, tick, draw, places: PLACES, probe: player.probe, material, sun, THREE,
    step(n: number) { for (let i = 0; i < n; i++) { camera.look(input, STEP); tick(); camera.update(player, 1, STEP); focus = player.mode === 'ground' ? findDoor() : null; } }, get focus() { return focus; } };
  (window as unknown as { game: typeof api }).game = api; if (test) { input.active = true; hud.hide(); return; }
  hud.ready(() => { input.capture(); }, go, Object.entries(PLACES).map(([id, p]) => [id, p[0]]));
  canvas.addEventListener('mousedown', () => { if (!input.locked) input.capture(); });
  let last = performance.now(), acc = 0, slow = 0, fast = 0; const frames: number[] = [];
  const loop = (now: number) => {
    requestAnimationFrame(loop); const ms = now - last, dt = Math.min(.1, ms / 1000); last = now; if (hud.paused) { input.flush(); return; } if (input.take('F3')) hud.toggleStats(); if (input.take('Backquote')) hud.toggleDebug(); const c0 = performance.now(); acc = Math.min(acc + dt, STEP * 6); while (acc >= STEP) { tick(); acc -= STEP; } const c1 = performance.now(); draw(acc / STEP, dt); const c2 = performance.now();
    frames.push(ms); if (frames.length > 120) frames.shift();
    hud.stats(frames, c1 - c0, c2 - c1, renderer.info.render.calls, renderer.info.render.triangles, scale, player);
    // Trade sharpness for speed when frames run long, and take it back when there is room.
    if (ms > 20 && ms < 200) { slow++; fast = 0; } else { fast++; slow = Math.max(0, slow - .25); } if (slow > 40 && scale > .7) { scale = Math.max(.7, scale * .87); slow = 0; resize(); } else if (fast > 900 && scale < Math.min(devicePixelRatio, 1.5)) { scale = Math.min(devicePixelRatio, 1.5, scale * 1.08); fast = 0; resize(); }
  };
  requestAnimationFrame(loop);
}
boot().catch(e => { console.error(e); document.getElementById('load')!.textContent = 'The game could not start: ' + (e as Error).message; });
void STREET;
