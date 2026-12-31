import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadBytes } from '../core/bytes';
import { audio } from '../core/audio';
import type { Thing, Things } from '../things/things';
import { fade, type Avatar } from './avatar';

/**
 * What Nell has on. Each look is a full set of clothes cut to her body and hung on the same bones, so changing is only a matter
 * of which set is shown. The clothes themselves are ordinary things that can be picked up, left behind and found again.
 */
export class Outfit {
  private sets = new Map<string, THREE.Mesh[]>(); private cap: THREE.Mesh[] = []; private shown = '';
  constructor(private av: Avatar, private T: Things) { this.sets.set('jacket', [...av.meshes]); }
  async load() {
    const base = this.av.meshes, home = base[0].parent!; const mats = (n: string, i: number) => base.map(m => m.material as THREE.Material).filter(m => m.name === n)[i];
    const set = async (file: string) => { const g = await new GLTFLoader().parseAsync(await loadBytes(`./people/${file}.glb`), ''), count = new Map<string, number>(), L: THREE.Mesh[] = [], src: THREE.SkinnedMesh[] = []; g.scene.updateMatrixWorld(true); g.scene.traverse(o => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) src.push(o as THREE.SkinnedMesh); });
      for (const s of src) { const own = s.material as THREE.MeshStandardMaterial, i = count.get(own.name) ?? 0; count.set(own.name, i + 1); const lent = own.name === 'Plain' || own.map ? null : mats(own.name, i) ?? mats(own.name, 0); if (!lent) { own.onBeforeCompile = sh => { sh.uniforms.uFade = fade; sh.fragmentShader = 'uniform float uFade;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if(uFade<1.&&fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))>uFade)discard;'); }; own.normalScale?.multiplyScalar(.3); }
        const bones = s.skeleton.bones.map(b => { const o = this.av.skeleton.get(b.name); if (!o) throw new Error(`${file} has a bone Nell does not: ${b.name}`); return o; }), m = new THREE.SkinnedMesh(s.geometry, lent ?? own); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.visible = false; home.add(m); m.bind(new THREE.Skeleton(bones, s.skeleton.boneInverses), s.bindMatrix); if (s.morphTargetInfluences) m.morphTargetInfluences = [...s.morphTargetInfluences]; L.push(m); } return L; };
    const [shirt, coat, cap] = await Promise.all([set('nell_shirt'), set('nell_coat'), set('nell_cap')]); this.sets.set('shirt', shirt); this.sets.set('coat', coat); this.cap = cap; this.refresh();
  }
  on(slot: 'coat' | 'cap'): Thing | null { return this.T.all.find(t => t.where === 'worn' && t.item!.wear === slot) ?? null; }
  /** Two looks are the same if somebody describing them would say the same words. */
  get look() { return `${this.on('coat')?.placed.kind ?? 'shirt'}/${this.on('cap') ? 'cap' : ''}`; }
  static say(look: string | null) { if (!look) return 'nobody in particular'; const [c, h] = look.split('/'); return `${{ jacket: 'green jacket', coat: 'brown overcoat', shirt: 'light shirt' }[c] ?? c}${h ? ', red cap' : ''}`; }
  refresh() { const k = this.look; if (k === this.shown) return; this.shown = k; const [c, h] = k.split('/'), use = this.sets.get(c) ?? this.sets.get('jacket')!; for (const s of this.sets.values()) for (const m of s) m.visible = s === use; for (const m of this.cap) m.visible = !!h; this.av.meshes = h ? [...use, ...this.cap] : [...use]; }
  wear(i: Thing) { const old = this.on(i.item!.wear!), H = this.T.hands; H.pockets = H.pockets.filter(p => p !== i); if (H.held === i) H.release(i); i.leave(); i.where = 'worn'; this.T.touch(i); if (old) this.shed(old); this.refresh(); }
  /** Take something off: into an empty hand, or onto the ground. */
  off(slot: 'coat' | 'cap') { const t = this.on(slot); if (!t) return false; this.shed(t); audio.play('cloth', this.T.player.pos, 1.1); this.refresh(); return true; }
  private shed(t: Thing) { const p = this.T.player, f = p.forward; t.loosen(new THREE.Vector3(p.pos.x + f.x * .32, p.pos.y + 1, p.pos.z + f.z * .32), t.lie.clone(), new THREE.Vector3(0, -.05, 0)); if (!this.T.hands.held && p.mode === 'ground') { this.T.hands.take(t); this.T.hands.grab = 1; } }
}
