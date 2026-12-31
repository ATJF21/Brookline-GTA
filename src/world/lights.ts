import * as THREE from 'three';
/**
 * Lamps. Any number of lamps can be lit, but only the few nearest ones are given a real light. Each lamp only lights its own
 * room: its light is cut off at the room's walls in the shader, which is far cheaper than a shadow map per lamp.
 */
const N = 6, lo = new Float32Array(N * 3).fill(-1e4), hi = new Float32Array(N * 3).fill(1e4);
(THREE.ShaderLib.physical.uniforms as Record<string, THREE.IUniform>).uRoomLo = { value: lo }; (THREE.ShaderLib.physical.uniforms as Record<string, THREE.IUniform>).uRoomHi = { value: hi };
(THREE.ShaderLib.standard.uniforms as Record<string, THREE.IUniform>).uRoomLo = { value: lo }; (THREE.ShaderLib.standard.uniforms as Record<string, THREE.IUniform>).uRoomHi = { value: hi };
const C = THREE.ShaderChunk as Record<string, string>, call = 'getPointLightInfo( pointLight, geometryPosition, directLight );';
if (!C.lights_fragment_begin.includes(call)) throw new Error('three.js changed its lamp shader');
C.lights_fragment_begin = C.lights_fragment_begin.replace(call, call + '\n\t\t{ vec3 roomAt = cameraPosition + geometryPosition * mat3( viewMatrix ); vec3 roomIn = step( uRoomLo[ i ], roomAt ) * step( roomAt, uRoomHi[ i ] ); directLight.color *= roomIn.x * roomIn.y * roomIn.z; }');
C.lights_pars_begin = `#if NUM_POINT_LIGHTS > 0\nuniform vec3 uRoomLo[ NUM_POINT_LIGHTS ]; uniform vec3 uRoomHi[ NUM_POINT_LIGHTS ];\n#endif\n` + C.lights_pars_begin;

export interface Lamp { id: string; at: THREE.Vector3; color: number; power: number; range: number; on: boolean; /** x0 y0 z0 x1 y1 z1 */ room?: number[]; }
export class Lights {
  lamps: Lamp[] = []; private pool: THREE.PointLight[] = []; private used: (Lamp | null)[] = new Array(N).fill(null);
  constructor(scene: THREE.Scene) { for (let i = 0; i < N; i++) { const l = new THREE.PointLight(0xffffff, 0, 8, 1.7); this.pool.push(l); scene.add(l); } }
  add(l: Lamp) { this.lamps.push(l); return l; }
  get(id: string) { return this.lamps.find(l => l.id === id); }
  update(eye: THREE.Vector3, dt: number) {
    const near = this.lamps.filter(l => l.on).map(l => ({ l, d: l.at.distanceTo(eye) - (l.room && inside(l.room, eye) ? 20 : 0) - (this.used.includes(l) ? .8 : 0) })).sort((a, b) => a.d - b.d).slice(0, N).map(x => x.l);
    for (let i = 0; i < N; i++) { const u = this.used[i]; if (u && !near.includes(u)) { this.pool[i].intensity *= Math.exp(-dt * 25); if (this.pool[i].intensity < .15 || !u.on) { this.used[i] = null; this.pool[i].intensity = 0; } } }
    for (const l of near) { if (this.used.includes(l)) continue; const i = this.used.indexOf(null); if (i < 0) break; this.used[i] = l; const p = this.pool[i], r = l.room; p.position.copy(l.at); p.color.set(l.color); p.distance = l.range; p.intensity = 0; for (let k = 0; k < 3; k++) { lo[i * 3 + k] = r ? r[k] : -1e4; hi[i * 3 + k] = r ? r[k + 3] : 1e4; } }
    for (let i = 0; i < N; i++) { const u = this.used[i]; if (u && near.includes(u)) { this.pool[i].position.copy(u.at); this.pool[i].intensity += (u.power - this.pool[i].intensity) * (1 - Math.exp(-dt * 22)); } }
  }
}
const inside = (r: number[], p: THREE.Vector3) => p.x > r[0] && p.y > r[1] && p.z > r[2] && p.x < r[3] && p.y < r[4] && p.z < r[5];
