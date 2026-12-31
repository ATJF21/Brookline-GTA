import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadBytes } from '../core/bytes';
import type { Player } from './player';
import { R } from './probe';

const CLIPS = { idle: 'Idle', walk: 'Walk', run: 'Run', crouch: 'Crouch idle', crouchWalk: 'Crouch walk (aiming)', hang: 'Ledge hang', climb: 'Climb up ledge', vault: 'Vault over obstacle', ladder: 'Climb ladder up', air: 'Jump (in air)', land: 'Jump land', sit: 'Sit idle (chair)', sleep: 'Sleep', guard: 'Fighting stance', back: 'Walk backwards', left: 'Strafe left', right: 'Strafe right' } as const;
type Clip = keyof typeof CLIPS;
/** One-off movements laid over the rest: clip, where it starts and ends, how fast, and whether the whole body takes part. */
const MOVES = { swing: ['Sword slash', .16, .92, 1, false], throw: ['Side throw (right hand)', .16, .95, 1, false], pick: ['Pick up (ground)', .6, 2.5, 3, true], put: ['Put down / drop (ground)', .9, 2.7, 3, true], sweep: ['Sweep', 0, 1.5, 1.6, false],
  jab: ['Punch combo (jab, cross, hook)', .02, .29, 1, true], cross: ['Punch combo (jab, cross, hook)', .29, .7, 1.15, true], hook: ['Punch combo (jab, cross, hook)', .76, 1.24, 1.1, true], heavy: ['Punch', .06, .86, 1, true], low: ['Low punch', 0, .8, 1.25, true], kick: ['Front kick', .04, 1.02, 1.15, true], block: ['Block (unarmed)', .06, .74, 1.4, true],
  hitF: ['Hit from front', 0, .74, 1.15, true], hitB: ['Hit from back', 0, .74, 1.15, true], hitL: ['Hit from left', 0, .74, 1.15, true], hitR: ['Hit from right', 0, .74, 1.15, true], reel: ['Stumble and recover', .02, .92, .95, true], shove: ['Push', .5, 2.2, 2.7, true], dodgeL: ['Side dodge left', .06, .5, 1.05, true], dodgeR: ['Side dodge right', .06, .5, 1.05, true],
  riseBack: ['Get up (from back)', 0, 2.2, 1.15, true], riseFront: ['Get up (from front)', 0, 2.2, 1.2, true], talk: ['Talk with gestures', .1, 3.6, 1, false], look: ['Look around', 0, 5.9, 1, false], phone: ['Phone call', .2, 4.9, .9, false] } as const;
export const moveTime = (k: MoveName) => (MOVES[k][2] - MOVES[k][1]) / MOVES[k][3];
/** How far each joint may bend, read from the clips: the middle of its range, and how far from it. Knees and elbows are hinges. */
export interface Joints { hinge: Record<string, 1 | -1>; middle: Record<string, THREE.Quaternion>; chest: THREE.Vector3; hipY: number; }
export interface Limp { apply(a: Avatar, alpha: number): void; }
export type MoveName = keyof typeof MOVES; type Aim = THREE.Vector3 | 'mouth' | 'eyes' | 'chest';
const UPPER = /^(Spine|Neck|Head|Left(Shoulder|Arm|ForeArm|Hand)|Right(Shoulder|Arm|ForeArm|Hand))/;
/** Pictures shared by everybody who has the same skin, eyes or cloth. */
const pictures = new Map<string, Promise<THREE.Texture>>();
function picture(id: string, colour: boolean) { let p = pictures.get(id); if (!p) pictures.set(id, p = loadBytes(`./ptex/${id}.webp`).then(b => createImageBitmap(new Blob([b], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then(i => { const t = new THREE.Texture(i); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (colour) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; })); return p; }
const V = () => new THREE.Vector3(), a = V(), b = V(), c = V(), t = V(), d = V(), e = V(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
const curve = (k: number[][], x: number) => { for (let i = 1; i < k.length; i++) if (x <= k[i][0]) { const [p, r] = [k[i - 1], k[i]]; return p[1] + (r[1] - p[1]) * (x - p[0]) / (r[0] - p[0]); } return k[k.length - 1][1]; };

/** Turns the player's state into a moving person: blends clips, then plants hands and feet on the real geometry. */
export class Avatar {
  root = new THREE.Group(); private bones = new Map<string, THREE.Bone>(); private mixer!: THREE.AnimationMixer; private act = {} as Record<Clip, THREE.AnimationAction>;
  private w = {} as Record<Clip, number>; private lift = {} as Partial<Record<Clip, number[]>>; private phase = 0; private crawl = 0; private crawlPhase = 0; private breath = 0; private poleT = 0; private visY = 0; private hand = 0; private stride = { walk: 1.4, run: 4, crouchWalk: 1.2, back: 1.2, left: .9, right: .9 }; private rest = new Map<string, { q: THREE.Quaternion; p: THREE.Quaternion }>(); private hipY = 1; private source: THREE.AnimationClip[] = [];
  /** Fades out when the camera is pushed into it. Only the leads' do. */ sheer = { value: 1 }; joints!: Joints; limp: Limp | null = null; private was: { q: Map<string, THREE.Quaternion>; hips: THREE.Vector3; t: number; len: number } | null = null; /** Where the hands are holding somebody. */ clutch: [THREE.Vector3, THREE.Vector3] | null = null; private hug = 0; private guard = 0;
  meshes: THREE.Mesh[] = []; /** A light body in one piece: what is drawn from a distance, and what casts the shadow. */ far: THREE.Mesh | null = null; private lean = 0; private extra = {} as Record<MoveName, THREE.AnimationAction>; private play: { k: MoveName; t: number; g: number; v: number } | null = null; private aims: { side: 'Left' | 'Right'; at: Aim; t: number; len: number }[] = []; private carry = 0; private grip = 0;
  /** Loads a person. `like` lends its movements: they are turned to fit this person's own bones. */
  static async load(url: string, like?: Avatar, lead = !like) {
    const g = await new GLTFLoader().parseAsync(await loadBytes(url), ''), s = new Avatar(), wait: Promise<void>[] = []; s.root.add(g.scene);
    g.scene.traverse(o => {
      if ((o as THREE.Bone).isBone) s.bones.set(o.name, o as THREE.Bone);
      const m = o as THREE.SkinnedMesh; if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; if ((m.material as THREE.Material).name === 'Far') { s.far = m; return; } s.meshes.push(m); { const k = m.material as THREE.MeshStandardMaterial, x = k.userData.tex as { map?: string; normalMap?: string; emissiveMap?: string; scale?: number } | undefined; if (x) for (const n of ['map', 'normalMap', 'emissiveMap'] as const) if (x[n]) wait.push(picture(x[n]!, n !== 'normalMap').then(t => { k[n] = t; if (n === 'normalMap') k.normalScale.setScalar((x.scale ?? 1) * (like && lead ? .1 : .3)); k.needsUpdate = true; })); } if (/Eye|Teeth|Tongue|details|Watch|laces|Buckle|sole/i.test((m.material as THREE.Material).name)) m.castShadow = false; { const k = m.material as THREE.MeshStandardMaterial; k.normalScale?.multiplyScalar(.3); } if (like) { const k = m.material as THREE.MeshStandardMaterial; if (/Hair|Beard|brow/.test(k.name)) { k.roughness = .95; k.envMapIntensity = .5; } if (!lead) return; }
      const mat = m.material as THREE.MeshStandardMaterial; mat.onBeforeCompile = sh => { sh.uniforms.uFade = s.sheer; sh.fragmentShader = 'uniform float uFade;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if(uFade<1.&&fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))>uFade)discard;'); };
    });
    await Promise.all(wait); s.root.updateMatrixWorld(true); for (const [n, b] of s.bones) s.rest.set(n, { q: b.getWorldQuaternion(new THREE.Quaternion()), p: b.parent!.getWorldQuaternion(new THREE.Quaternion()) }); s.hipY = s.bone('Hips').position.y; if (like) g.animations = s.borrow(like); s.source = g.animations;
    s.mixer = new THREE.AnimationMixer(g.scene);
    for (const k of Object.keys(CLIPS) as Clip[]) { const clip = g.animations.find(x => x.name === CLIPS[k]); if (!clip) throw new Error('missing clip ' + CLIPS[k]); for (const tr of clip.tracks) if (tr.name.includes('morphTarget')) tr.name = tr.name; clip.tracks = clip.tracks.filter(tr => !tr.name.includes('morphTarget')); s.act[k] = s.mixer.clipAction(clip); s.act[k].play(); s.act[k].weight = 0; s.w[k] = 0; }
    for (const k of Object.keys(MOVES) as MoveName[]) { const src = g.animations.find(x => x.name === MOVES[k][0]); if (!src) throw new Error('missing clip ' + MOVES[k][0]); const clip = src.clone(); clip.name = 'over ' + k; clip.tracks = clip.tracks.filter(tr => !tr.name.includes('morphTarget') && (MOVES[k][4] || UPPER.test(tr.name))); s.extra[k] = s.mixer.clipAction(clip); s.extra[k].play(); s.extra[k].weight = 0; }
    s.measure(); s.readLayouts(); s.w.idle = 1; return s;
  }
  /** Turns another person's clips into this person's: the same turn away from the resting pose, on bones that rest differently. */
  private borrow(like: Avatar) {
    const need = new Set<string>([...Object.values(CLIPS), ...Object.values(MOVES).map(m => m[0])]), k = this.hipY / like.hipY, A = new THREE.Quaternion(), B = new THREE.Quaternion(), Q = new THREE.Quaternion();
    return like.source.filter(c => need.has(c.name)).map(c => new THREE.AnimationClip(c.name, c.duration, c.tracks.flatMap(tr => {
      const [bone, what] = tr.name.split('.'), me = this.rest.get(bone), you = like.rest.get(bone); if (!me || !you) return []; if (what === 'position') return bone === 'Hips' ? [new THREE.VectorKeyframeTrack(tr.name, tr.times, Array.from(tr.values, v => v * k))] : []; if (what !== 'quaternion') return [];
      A.copy(me.p).invert().multiply(you.p); B.copy(you.q).invert().multiply(me.q); const v = new Float32Array(tr.values.length); for (let i = 0; i < v.length; i += 4) Q.fromArray(tr.values, i).premultiply(A).multiply(B).toArray(v, i); return [new THREE.QuaternionKeyframeTrack(tr.name, tr.times, v)];
    })));
  }
  /** Every bone by name, so other clothes can be hung on the same body. */
  get skeleton() { return this.bones; }
  bone(n: string) { return this.bones.get(n)!; }
  private pose(k: Clip, time: number) { for (const n in this.act) this.act[n as Clip].weight = n === k ? 1 : 0; this.act[k].time = Math.min(time, this.act[k].getClip().duration - 1e-3); this.mixer.update(0); this.root.updateMatrixWorld(true); }
  /** Reads each climbing clip for how high it lifts the feet, and each walking clip for how fast its planted foot moves. */
  private measure() {
    const feet = ['LeftToeBase', 'RightToeBase', 'LeftFoot', 'RightFoot'], ys = () => feet.map(n => this.bone(n).getWorldPosition(a).y); this.pose('idle', 0); const rest = ys();
    for (const k of ['climb', 'vault', 'hang', 'ladder'] as Clip[]) { const D = this.act[k].getClip().duration, n = 40; this.lift[k] = Array.from({ length: n + 1 }, (_, i) => { this.pose(k, D * i / n); return Math.min(...ys().map((y, j) => y - rest[j])); }); }
    for (const k of ['walk', 'run', 'crouchWalk'] as const) { const D = this.act[k].getClip().duration, n = 48; let prev: THREE.Vector3 | null = null, best: number[] = []; for (let i = 0; i <= n; i++) { this.pose(k, D * i / n); const p = this.bone('LeftToeBase').getWorldPosition(V()); if (prev && p.y < rest[0] + .035) best.push((prev.z - p.z) / (D / n)); prev = p; } best = best.filter(x => x > .2).sort((x, y) => x - y); if (best.length) this.stride[k] = best[best.length >> 1]; }
    for (const [k, axis, sign] of [['back', 'z', -1], ['left', 'x', 1], ['right', 'x', -1]] as const) { const D = this.act[k].getClip().duration, n = 48; let prev: THREE.Vector3 | null = null; const v: number[] = []; for (let i = 0; i <= n; i++) { this.pose(k, D * i / n); const p = this.bone('LeftToeBase').getWorldPosition(V()); if (prev && p.y < rest[0] + .03) v.push((prev[axis] - p[axis]) * sign / (D / n)); prev = p; } v.sort((x, y) => x - y); const m = v[v.length >> 1]; this.stride[k] = m > .2 ? m : 1; }
    { // How the joints bend, for ragdolls.
      const W = (n: string) => this.bone(n).getWorldQuaternion(new THREE.Quaternion()), rel = (a: string, b: string) => W(a).invert().multiply(W(b)), twist = (x: THREE.Quaternion) => 2 * Math.atan2(x.x, x.w), pairs = [['Hips', 'Spine1'], ['Spine1', 'Neck'], ['Spine1', 'LeftArm'], ['Spine1', 'RightArm'], ['Hips', 'LeftUpLeg'], ['Hips', 'RightUpLeg']], at = (k: Clip) => { this.pose(k, 0); return new Map(pairs.map(([a, b]) => [b, rel(a, b)])); };
      const stand = at('idle'), box = at('guard'), chair = at('sit'), hinge: Record<string, 1 | -1> = {}, middle: Record<string, THREE.Quaternion> = {}; for (const n of ['LeftLeg', 'RightLeg']) hinge[n] = twist(this.bone(n).quaternion) > 0 ? 1 : -1; this.pose('guard', 0); for (const n of ['LeftForeArm', 'RightForeArm']) hinge[n] = twist(this.bone(n).quaternion) > 0 ? 1 : -1;
      for (const [, b] of pairs) middle[b] = stand.get(b)!.clone().slerp(b.endsWith('UpLeg') ? chair.get(b)! : box.get(b)!, b.endsWith('UpLeg') ? .5 : b.endsWith('Arm') ? .6 : .2); this.pose('idle', 0); this.joints = { hinge, middle, chest: new THREE.Vector3(0, 0, 1).applyQuaternion(W('Spine1').invert()), hipY: this.hipY };
    }
    // The crouched walk rolls its feet, so read its step length instead.
    { const D = this.act.crouchWalk.getClip().duration; let lo = 9, hi = -9; for (let i = 0; i < 32; i++) { this.pose('crouchWalk', D * i / 32); const z = this.bone('LeftFoot').getWorldPosition(V()).z; lo = Math.min(lo, z); hi = Math.max(hi, z); } this.stride.crouchWalk = (hi - lo) * 1.7 / D; }
  }
  /** Full detail close by, the light body further off. */
  detail(near: boolean) { const f = this.far; if (!f || f.userData.near === near) return; f.userData.near = near; const m = f.material as THREE.MeshStandardMaterial; m.colorWrite = m.depthWrite = !near; for (const k of this.meshes) { k.visible = near; k.castShadow = false; } }
  /** The same shirt in another colour. */
  dye(was: string, now: string) { const a = new THREE.Color(was), b = new THREE.Color(now); for (const m of this.meshes) { const k = m.material as THREE.MeshStandardMaterial; if (/singlet|tee/i.test(k.name)) { k.map = null; k.color.copy(b); k.needsUpdate = true; } } const c = this.far?.geometry.attributes.color as THREE.BufferAttribute | undefined; if (!c) return; const s = a.r + a.g + a.b + .02; for (let i = 0; i < c.count; i++) { const r = c.getX(i), g = c.getY(i), l = c.getZ(i), t = r + g + l + .02, k = t / s; if (k < .35 || k > 1.6 || Math.abs(r / t - a.r / s) + Math.abs(g / t - a.g / s) + Math.abs(l / t - a.b / s) > .16) continue; c.setXYZ(i, Math.min(1, b.r * k), Math.min(1, b.g * k), Math.min(1, b.b * k)); } c.needsUpdate = true; }
  /** Start a one-off movement. */
  gesture(k: MoveName, rate = 1) { if (this.play) this.extra[this.play.k].weight = 0; this.play = { k, t: MOVES[k][1], g: this.play ? .5 : 0, v: rate }; }
  get acting() { return this.play?.k ?? null; }
  quiet() { if (this.play) this.extra[this.play.k].weight = 0; this.play = null; }
  /** Forget any fall or half-finished move, as when somebody is put somewhere new. */
  /** Where both hands go when they are busy with something. */ tool: [THREE.Vector3, THREE.Vector3] | null = null;
  /** Holding a gun up: which way it points. */ grasp: { dir: THREE.Vector3; long: boolean } | null = null; private firm = 0;
  reset() { this.grasp = null; this.quiet(); this.was = null; this.limp = null; this.clutch = null; this.tool = null; this.shield = false; }
  /** The body has gone limp: from here the ragdoll poses it. */
  drop(l: Limp) { this.quiet(); this.was = null; this.limp = l; }
  /** Take the body back from the ragdoll, easing out of the pose it was left in. */
  rise(k: 'riseBack' | 'riseFront') { this.limp = null; this.was = { q: new Map([...this.bones].map(([n, b]) => [n, b.quaternion.clone()])), hips: this.bone('Hips').getWorldPosition(V()), t: 0, len: .5 }; this.gesture(k); this.play!.g = 1; this.visY = NaN; }
  /** Where a clip puts the hips and the head at a moment, measured from the feet. */
  layout(k: 'riseBack' | 'riseFront') { return this.layouts[k]; }
  private layouts = {} as Record<'riseBack' | 'riseFront', { hips: THREE.Vector3; head: THREE.Vector3 }>;
  private readLayouts() { for (const n in this.act) this.act[n as Clip].weight = 0; for (const k of ['riseBack', 'riseFront'] as const) { const x = this.extra[k]; x.time = 0; x.weight = 1; this.mixer.update(0); this.root.updateMatrixWorld(true); this.layouts[k] = { hips: this.bone('Hips').getWorldPosition(V()), head: this.bone('Head').getWorldPosition(V()) }; x.weight = 0; } }
  /** Send a hand to a place and back. */
  touch(side: 'Left' | 'Right', at: Aim, len = .45) { this.aims = this.aims.filter(a => a.side !== side); this.aims.push({ side, at: at instanceof THREE.Vector3 ? at.clone() : at, t: 0, len }); }
  get strides() { return this.stride; }
  private liftAt(k: Clip, time: number) { const l = this.lift[k]!, x = THREE.MathUtils.clamp(time / this.act[k].getClip().duration, 0, 1) * (l.length - 1), i = Math.min(l.length - 2, x | 0); return l[i] + (l[i + 1] - l[i]) * (x - i); }

  update(p: Player, alpha: number, dt: number) {
    const pos = this.root.position.lerpVectors(p.prev, p.pos, alpha), dy = Math.atan2(Math.sin(p.yaw - p.prevYaw), Math.cos(p.yaw - p.prevYaw)); this.root.rotation.y = p.prevYaw + dy * alpha;
    if (this.limp) { this.root.rotation.z = 0; this.limp.apply(this, alpha); this.ground(p, pos); this.visY = pos.y; return; }
    if (p.mode === 'ground' && Math.abs(pos.y - this.visY) < .4) this.visY += (pos.y - this.visY) * Math.min(1, dt * 16); else this.visY = pos.y; pos.y = this.visY;
    const T = {} as Record<Clip, number>; for (const k in CLIPS) T[k as Clip] = 0; const sp = p.speed, m = p.move; let rate = 11, snapTo: Clip | null = null;
    this.ground(p, pos); this.breath += dt; let hands = 0, clipT = 0;
    if (m) {
      if (m.kind === 'grab' || m.kind === 'lower') { T[m.then === 'pole' ? 'ladder' : 'hang'] = 1; rate = 14; hands = m.then === 'pole' ? 0 : THREE.MathUtils.clamp(m.t * 1.6 - .3, 0, 1); }
      else {
        const k: Clip = m.kind === 'mantle' ? 'climb' : 'vault'; T[k] = 1; rate = 16; clipT = m.kind === 'mantle' ? curve([[0, .1], [.5, 1.3], [.78, 1.95], [1, 2.7]], m.t) : m.kind === 'vault' ? curve([[0, .1], [.55, .5], [1, 1.15]], m.t) : curve([[0, .1], [.75, .5], [1, .72]], m.t);
        this.act[k].time = clipT; snapTo = k; hands = m.kind === 'mantle' ? curve([[0, m.keys[0].p.y > m.ledge!.y - 2.1 && m.keys[0].p.y < m.ledge!.y - 1.9 ? 1 : 0], [.12, 1], [.5, 1], [.68, 0], [1, 0]], m.t) : curve([[0, 0], [.2, 1], [.45, 1], [.6, 0], [1, 0]], m.t);
      }
    } else if (p.mode === 'sit' && p.seat!.stand) { T.idle = 1; rate = 12; } else if (p.mode === 'sit') { T[p.seat!.lie ? 'sleep' : 'sit'] = 1; rate = 9; } else if (p.mode === 'hang') { T.hang = 1; hands = 1; rate = 16; }
    else if (p.mode === 'pole') { T.ladder = 1; rate = 14; this.poleT += p.climbing * dt * (p.pole!.ladder ? 1.45 : 1.3); }
    else if (p.mode === 'air' && p.airTime > .1) { T.air = 1; rate = 9; }
    else if (p.landed > .1 && p.stance === 'stand') { T.land = 1; rate = 20; }
    else if (p.stance === 'crouch') { const k = THREE.MathUtils.clamp(sp / .5, 0, 1); T.crouch = 1 - k; T.crouchWalk = k; }
    else if (p.face !== null && p.mode === 'ground') { // Fists up: step any way without turning.
      const f = p.forward, x = p.vel.x * f.z - p.vel.z * f.x, z = p.vel.x * f.x + p.vel.z * f.z, w = THREE.MathUtils.clamp(sp / .5, 0, 1), n = Math.abs(x) + Math.abs(z) || 1; T[p.fists ? 'guard' : 'idle'] = 1 - w; T[z >= 0 ? 'walk' : 'back'] = w * Math.abs(z) / n; T[x >= 0 ? 'left' : 'right'] = w * Math.abs(x) / n; }
    else { const W = 1.6, w = THREE.MathUtils.clamp(sp / .7, 0, 1), r = THREE.MathUtils.clamp((sp - W - .3) / 1.6, 0, 1); T.idle = 1 - w; T.walk = w * (1 - r); T.run = w * r; }
    if (p.landed <= .1) this.act.land.time = 0; else this.act.land.time = Math.min(.58, this.act.land.time + dt * .85);
    const cr = p.stance === 'crawl' || (m?.tight && m.t > .4 && m.t < .86) ? 1 : 0; this.crawl += (cr - this.crawl) * Math.min(1, dt * 9); if (Math.abs(cr - this.crawl) < .004) this.crawl = cr;
    let sum = 0; for (const k in T) { const n = k as Clip; this.w[n] += (T[n] - this.w[n]) * Math.min(1, dt * rate); if (this.w[n] < .003) this.w[n] = 0; sum += this.w[n]; }
    // Walk, run and crouch-walk share one step cycle, so blends never cross their feet.
    const dur = (k: Clip) => this.act[k].getClip().duration, gw = this.w.walk + this.w.run + this.w.crouchWalk + this.w.back + this.w.left + this.w.right, cyc = gw > 0 ? ((['back', 'left', 'right'] as const).reduce((s, k) => s + this.w[k] * this.stride[k] * dur(k), 0) + this.w.walk * this.stride.walk * dur('walk') + this.w.run * this.stride.run * dur('run') + this.w.crouchWalk * this.stride.crouchWalk * dur('crouchWalk')) / gw : 1.5;
    this.phase = (this.phase + sp * dt / Math.max(.72, cyc)) % 1; for (const k of ['walk', 'run', 'crouchWalk', 'back', 'left', 'right'] as const) this.act[k].time = this.phase * dur(k) * .9999;
    for (const k of ['idle', 'crouch', 'hang', 'air', 'sit', 'sleep', 'guard'] as const) this.act[k].time = this.breath % dur(k); const lt = dur('ladder'); this.act.ladder.time = ((this.poleT % lt) + lt) % lt;
    for (const k in T) this.act[k as Clip].weight = this.w[k as Clip] / (sum || 1); const pl = this.play; if (pl) { const [, , end, v0] = MOVES[pl.k], v = v0 * pl.v, left = (end - pl.t) / v; pl.t += dt * v; pl.g = left < .16 ? Math.max(0, left / .16) : Math.min(1, pl.g + dt * 11); const x = this.extra[pl.k], w = Math.min(.985, pl.g); x.time = Math.min(pl.t, x.getClip().duration - .001); x.weight = w / (1 - w); if (pl.t >= end) { x.weight = 0; this.play = null; } } this.mixer.update(0);
    if (this.was) { const r = this.was; r.t += dt; if (r.t >= r.len) this.was = null; else { const k = 1 - r.t / r.len, w = k * k * (3 - 2 * k); for (const [n, b] of this.bones) b.quaternion.slerp(r.q.get(n)!, w); this.root.updateMatrixWorld(true); const h = this.bone('Hips'), at = h.getWorldPosition(V()).lerp(r.hips, w); h.position.copy(h.parent!.worldToLocal(at)); } }
    // Clips that lift the feet: take that lift back out, since the body's own path already carries it.
    let off = 0; for (const k of ['climb', 'vault', 'hang', 'ladder'] as Clip[]) if (this.w[k] > 0) off += this.w[k] / sum * this.liftAt(k, this.act[k].time); pos.y -= off * (m?.tight ? 1 - this.crawl : 1); void snapTo;
    this.lean += ((p.mode === 'ground' ? THREE.MathUtils.clamp(-p.turnRate * sp * .006, -.14, .14) : 0) + (p.lame && p.mode === 'ground' ? Math.sin(this.phase * Math.PI * 2) * .11 * p.lame * Math.min(1, sp) : 0) - this.lean) * Math.min(1, dt * (p.lame ? 16 : 7)); this.root.rotation.z = 0;
    this.root.updateMatrixWorld(true); if (Math.abs(this.lean) > .002) { const h = this.bone('Hips'); this.turnWorld(h, q.setFromAxisAngle(d.copy(p.forward), this.lean)); }
    if (this.crawl > 0) this.poseCrawl(sp, dt);
    if (p.mode === 'sit' && !p.seat?.stand) this.poseSeat(p, pos);
    // Carrying something: both arms round a big thing, or the right fist closed on a small one.
    this.carry += ((this.load ? 1 : 0) - this.carry) * Math.min(1, dt * 9); this.grip += ((this.holding ? 1 : 0) - this.grip) * Math.min(1, dt * 12);
    if (this.carry > .01 && this.load) for (const [n, s] of [['Left', 1], ['Right', -1]] as const) { const l = this.load; this.reach(n, this.root.localToWorld(new THREE.Vector3(s * Math.min(.34, l.x + .02), 1.02 - Math.min(.1, l.y * .5), .24 + Math.min(.4, l.z) * .8)), this.carry, V().set(p.forward.z * s * .7 - p.forward.x * .4, -1, -p.forward.x * s * .7 - p.forward.z * .4)); }
    if (this.grip > .01) for (const f of ['Index', 'Middle', 'Ring', 'Pinky']) for (const j of [1, 2, 3]) { const o = this.bones.get(`RightHand${f}${j}`); if (o) o.quaternion.slerp(q.setFromAxisAngle(X, 1.05), this.grip); }
    this.aims = this.aims.filter(x => { x.t += dt / x.len; if (x.t >= 1) return false; const w = Math.sin(Math.PI * Math.min(1, x.t)) ** .7, h = this.bone('Head').getWorldPosition(V()), f = p.forward; const to = x.at === 'mouth' ? h.addScaledVector(f, .16).setY(h.y - .0) : x.at === 'eyes' ? h.addScaledVector(f, .3).setY(h.y + .06) : x.at === 'chest' ? h.addScaledVector(f, .24).setY(h.y - .42) : x.at; this.reach(x.side, to, w); return true; });
    // Fists stay up while guarding; both hands close on somebody being held.
    this.guard += ((this.shield ? 1 : 0) - this.guard) * Math.min(1, dt * 16); if (this.guard > .01) { const f = p.forward, h = this.bone('Head').getWorldPosition(V()); for (const [n, s] of [['Left', 1], ['Right', -1]] as const) this.reach(n, h.clone().addScaledVector(f, .2).add(V().set(f.z * s * .085, -.05, -f.x * s * .085)), this.guard * .9, V().set(f.z * s * .5, -1, -f.x * s * .5)); }
    const C = this.clutch ?? this.tool; this.hug += ((C ? 1 : 0) - this.hug) * Math.min(1, dt * (this.clutch ? 14 : 6)); if (C && this.hug > .01) { this.reach('Left', C[0], this.hug); this.reach('Right', C[1], this.hug); }
    { const g = this.grasp; this.firm += ((g ? 1 : 0) - this.firm) * Math.min(1, dt * 14); if (g && this.firm > .05) { // Both hands closed round a grip, pointing where the barrel points.
      const right = V().set(-g.dir.z, 0, g.dir.x).normalize(), up = V().crossVectors(right, g.dir), put = (n: 'Left' | 'Right', y: THREE.Vector3, z: THREE.Vector3) => { y.normalize(); z.addScaledVector(y, -z.dot(y)).normalize(); const h = this.bone(n + 'Hand'); this.aim(n + 'Hand', h.getWorldQuaternion(new THREE.Quaternion()).slerp(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(y, z), y, z)), this.firm)); for (const f of ['Index', 'Middle', 'Ring', 'Pinky']) for (const j of [1, 2, 3]) { const o = this.bones.get(`${n}Hand${f}${j}`); if (o) o.quaternion.slerp(q.setFromAxisAngle(X, f === 'Index' && n === 'Right' ? .45 : j === 1 ? .95 : 1.25), this.firm); } };
      put('Right', g.dir.clone().addScaledVector(up, g.long ? -.35 : -.12), right.clone().negate()); if (g.long) put('Left', right.clone().addScaledVector(g.dir, .9), up.clone()); else put('Left', g.dir.clone().addScaledVector(right, .35).addScaledVector(up, -.25), right.clone()); } }
    // Hands on the ledge.
    this.hand += (hands - this.hand) * Math.min(1, dt * 18); const l = m?.ledge ?? (p.mode === 'hang' ? p.ledge : null);
    if (l && this.hand > .01) { const sway = p.shimmy ? Math.sin(this.breath * 9) * .07 : 0; for (const [n, s] of [['Left', -1], ['Right', 1]] as const) { t.copy(l.edge); const body = d.copy(pos).sub(l.edge); t.x += -l.into.z * (body.x * -l.into.z + body.z * l.into.x); t.z += l.into.x * (body.x * -l.into.z + body.z * l.into.x); t.x += -l.into.z * (s * .21 + sway * s); t.z += l.into.x * (s * .21 + sway * s); t.addScaledVector(l.into, -.035); t.y = l.y + .025; this.reach(n, t, this.hand); } }
    if (p.pole && (p.mode === 'pole' || (m && m.then === 'pole'))) for (const [n, s] of [['Left', -1], ['Right', 1]] as const) { const h = this.bone(n + 'Hand').getWorldPosition(c), P = p.pole; t.set(P.x, h.y, P.z).addScaledVector(P.into, P.ladder ? -.05 : -.06); const o = s * (P.ladder ? .17 : .035); t.x += -P.into.z * o; t.z += P.into.x * o; this.reach(n, t, this.w.ladder); }
  }
  /** What the arms are round, as half sizes, and whether the right hand holds something. Set by the game each frame. */
  load: THREE.Vector3 | null = null; holding = false; /** Arms up in front of the face. */ shield = false;
  /** Hips on the seat, feet on the floor. */
  private poseSeat(p: Player, pos: THREE.Vector3) {
    const s = p.seat!, h = this.bone('Hips').getWorldPosition(V()), want = s.at.clone().setY(s.at.y + (s.lie ? .08 : .115)); pos.add(want.sub(h)); this.root.updateMatrixWorld(true); if (s.lie) return;
    const f = p.forward, skip = s.at.y > 0 && !s.deep ? -.09 : .1; for (const [n, k] of [['Left', 1], ['Right', -1]] as const) { const foot = this.bone(n + 'Foot'), at = foot.getWorldPosition(V()), g = p.probe.ray(at.x + f.x * .05, s.at.y + skip, at.z + f.z * .05, { x: 0, y: -1, z: 0 }, 1.2); if (!g || g.timeOfImpact === 0) continue; const y = s.at.y + skip - g.timeOfImpact + .1; if (Math.abs(at.y - y) < .005) continue; const keep = foot.getWorldQuaternion(new THREE.Quaternion()), to = at.clone().setY(Math.max(y, at.y - .25)); if (to.y > at.y) to.addScaledVector(f, (to.y - at.y) * .5); this.limb(this.bone(n + 'UpLeg'), this.bone(n + 'Leg'), foot, to, f.clone().setY(.8).add(V().set(f.z * k * .1, 0, -f.x * k * .1))); foot.getWorldQuaternion(q2); this.turnWorld(foot, keep.multiply(q2.invert())); }
  }
  /** A soft dark patch where the body meets the ground, for places the sun does not reach. */
  readonly blob = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!, r = x.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(0,0,0,.62)'); r.addColorStop(.5, 'rgba(0,0,0,.28)'); r.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = r; x.fillRect(0, 0, 64, 64);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.renderOrder = 1; return m; })();
  private ground(p: Player, pos: THREE.Vector3) {
    const h = p.probe.ray(pos.x, pos.y + .4, pos.z, { x: 0, y: -1, z: 0 }, 2.2); this.blob.visible = !!h && h.timeOfImpact > 0; if (!this.blob.visible) return;
    const n = new THREE.Vector3(h!.normal.x, h!.normal.y, h!.normal.z), gap = Math.max(0, h!.timeOfImpact - .4); this.blob.position.set(pos.x, pos.y + .4 - h!.timeOfImpact + .012, pos.z).addScaledVector(p.forward, this.crawl * -.05); this.blob.quaternion.setFromUnitVectors(Y, n).multiply(q.setFromAxisAngle(Y, this.root.rotation.y)); if (p.mode === 'down') { this.bone('Hips').getWorldPosition(b); this.blob.position.x = b.x; this.blob.position.z = b.z; this.blob.scale.set(1.3, 1, 1.3); } else this.blob.scale.set(.8 + this.crawl * .1, 1, .85 + this.crawl * .75); (this.blob.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - gap / 1.6);
  }
  /** Points a bone at a turn given in the world. */
  aim(n: string, w: THREE.Quaternion) { const b = this.bone(n); b.quaternion.copy(b.parent!.getWorldQuaternion(q2).invert().multiply(w)); b.updateMatrixWorld(true); }
  private turnWorld(bone: THREE.Object3D, by: THREE.Quaternion) { bone.getWorldQuaternion(q2); q2.premultiply(by); bone.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q2).normalize(); const pq = bone.parent!.getWorldQuaternion(new THREE.Quaternion()).invert(); bone.quaternion.copy(pq.multiply(q2)); bone.updateMatrixWorld(true); }
  /** Two-bone reach: puts the end joint on the target, bending the middle joint the way it already bends or towards `pole`. */
  private limb(up: THREE.Bone, mid: THREE.Bone, end: THREE.Bone, target: THREE.Vector3, pole?: THREE.Vector3) {
    up.getWorldPosition(a); mid.getWorldPosition(b); end.getWorldPosition(c); const l1 = a.distanceTo(b), l2 = b.distanceTo(c), to = target.clone().sub(a), L = THREE.MathUtils.clamp(to.length(), Math.abs(l1 - l2) + .01, l1 + l2 - .004); to.normalize();
    const bend = pole ? pole.clone() : b.clone().sub(a); bend.addScaledVector(to, -bend.dot(to)); if (bend.lengthSq() < 1e-6) bend.set(0, 0, 1); bend.normalize(); const ca = THREE.MathUtils.clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), knee = a.clone().addScaledVector(to, ca * l1).addScaledVector(bend, Math.sqrt(1 - ca * ca) * l1), goal = a.clone().addScaledVector(to, L);
    this.turnWorld(up, q.setFromUnitVectors(d.copy(b).sub(a).normalize(), e.copy(knee).sub(a).normalize())); mid.getWorldPosition(b); end.getWorldPosition(c); this.turnWorld(mid, q.setFromUnitVectors(d.copy(c).sub(b).normalize(), e.copy(goal).sub(b).normalize()));
  }
  private reach(side: 'Left' | 'Right', target: THREE.Vector3, w: number, pole?: THREE.Vector3) { const h = this.bone(side + 'Hand'); const g = h.getWorldPosition(V()).lerp(target, w), keep = h.getWorldQuaternion(new THREE.Quaternion()); this.limb(this.bone(side + 'Arm'), this.bone(side + 'ForeArm'), h, g, pole); h.getWorldQuaternion(q2); this.turnWorld(h, keep.multiply(q2.invert())); }
  /** Hands-and-knees crawl, made from joint targets because no motion-capture clip covers it. */
  private poseCrawl(sp: number, dt: number) {
    const w = this.crawl, r = this.root, ry = r.quaternion, L = (x: number, y: number, z: number) => r.localToWorld(new THREE.Vector3(x, y, z)); this.crawlPhase = (this.crawlPhase + sp * dt / .62) % 1; const f = this.crawlPhase * Math.PI * 2, live = THREE.MathUtils.clamp(sp / .3, 0, 1), hips = this.bone('Hips');
    const hp = hips.getWorldPosition(V()).lerp(L(Math.sin(f) * .02 * live, .47 + Math.cos(2 * f) * .008 * live, -.24), w); hips.position.copy(hips.parent!.worldToLocal(hp));
    const hq = ry.clone().multiply(new THREE.Quaternion().setFromAxisAngle(X, 1.4)).multiply(new THREE.Quaternion().setFromAxisAngle(Y, Math.sin(f) * .07 * live)), cur = hips.getWorldQuaternion(new THREE.Quaternion()).slerp(hq, w); hips.quaternion.copy(hips.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(cur));
    for (const [n, x] of [['Spine', .02], ['Spine1', .02], ['Spine2', 0], ['Neck', -.45], ['Head', -.5]] as const) this.bone(n).quaternion.slerp(q.setFromAxisAngle(X, x), w); hips.updateMatrixWorld(true);
    const step = (ph: number) => { const s = ((ph / (Math.PI * 2)) % 1 + 1) % 1; return s < .6 ? { z: .5 - s / .6, y: 0 } : { z: -.5 + (s - .6) / .4, y: Math.sin((s - .6) / .4 * Math.PI) }; };
    for (const [n, s] of [['Left', 1], ['Right', -1]] as const) {
      const g = step(f + (s > 0 ? 0 : Math.PI)), k = step(f + (s > 0 ? Math.PI : 0)), arm = this.bone(n + 'Arm'), hand = this.bone(n + 'Hand'); const ht = hand.getWorldPosition(V()).lerp(L(s * .19, .065 + g.y * .07 * live, .30 + g.z * .3 * live), w); this.limb(arm, this.bone(n + 'ForeArm'), hand, ht, L(s * .6, .2, -.6).sub(r.position)); 
      const hq2 = ry.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - .25, 0, 0))); void hq2;
      const foot = this.bone(n + 'Foot'), ft = foot.getWorldPosition(V()).lerp(L(s * .11, .085, -.62 + k.z * .26 * live), w); this.limb(this.bone(n + 'UpLeg'), this.bone(n + 'Leg'), foot, ft, L(s * .02, -.8, .5).sub(r.position)); foot.quaternion.slerp(q.setFromAxisAngle(X, 1.0), w * .0);
    }
  }
}
export const BODY_RADIUS = R;
