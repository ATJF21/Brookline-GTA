import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadBytes } from '../core/bytes';
import type { Player } from './player';
import { R } from './probe';

const CLIPS = { idle: 'Idle', walk: 'Walk', run: 'Run', crouch: 'Crouch idle', crouchWalk: 'Crouch walk (aiming)', hang: 'Ledge hang', climb: 'Climb up ledge', vault: 'Vault over obstacle', ladder: 'Climb ladder up', air: 'Jump (in air)', land: 'Jump land' } as const;
type Clip = keyof typeof CLIPS;
const V = () => new THREE.Vector3(), a = V(), b = V(), c = V(), t = V(), d = V(), e = V(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
const curve = (k: number[][], x: number) => { for (let i = 1; i < k.length; i++) if (x <= k[i][0]) { const [p, r] = [k[i - 1], k[i]]; return p[1] + (r[1] - p[1]) * (x - p[0]) / (r[0] - p[0]); } return k[k.length - 1][1]; };
export const fade = { value: 1 };

/** Turns the player's state into a moving person: blends clips, then plants hands and feet on the real geometry. */
export class Avatar {
  root = new THREE.Group(); private bones = new Map<string, THREE.Bone>(); private mixer!: THREE.AnimationMixer; private act = {} as Record<Clip, THREE.AnimationAction>;
  private w = {} as Record<Clip, number>; private lift = {} as Partial<Record<Clip, number[]>>; private phase = 0; private crawl = 0; private crawlPhase = 0; private breath = 0; private poleT = 0; private visY = 0; private hand = 0; private stride = { walk: 1.4, run: 4, crouchWalk: 1.2 };
  meshes: THREE.Mesh[] = []; private lean = 0;
  static async load(url: string) {
    const g = await new GLTFLoader().parseAsync(await loadBytes(url), ''), s = new Avatar(); s.root.add(g.scene);
    g.scene.traverse(o => {
      if ((o as THREE.Bone).isBone) s.bones.set(o.name, o as THREE.Bone);
      const m = o as THREE.SkinnedMesh; if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; s.meshes.push(m);
      const mat = m.material as THREE.MeshStandardMaterial; mat.onBeforeCompile = sh => { sh.uniforms.uFade = fade; sh.fragmentShader = 'uniform float uFade;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if(uFade<1.&&fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))>uFade)discard;'); };
    });
    s.mixer = new THREE.AnimationMixer(g.scene);
    for (const k of Object.keys(CLIPS) as Clip[]) { const clip = g.animations.find(x => x.name === CLIPS[k]); if (!clip) throw new Error('missing clip ' + CLIPS[k]); for (const tr of clip.tracks) if (tr.name.includes('morphTarget')) tr.name = tr.name; clip.tracks = clip.tracks.filter(tr => !tr.name.includes('morphTarget')); s.act[k] = s.mixer.clipAction(clip); s.act[k].play(); s.act[k].weight = 0; s.w[k] = 0; }
    s.measure(); s.w.idle = 1; return s;
  }
  bone(n: string) { return this.bones.get(n)!; }
  private pose(k: Clip, time: number) { for (const n in this.act) this.act[n as Clip].weight = n === k ? 1 : 0; this.act[k].time = Math.min(time, this.act[k].getClip().duration - 1e-3); this.mixer.update(0); this.root.updateMatrixWorld(true); }
  /** Reads each climbing clip for how high it lifts the feet, and each walking clip for how fast its planted foot moves. */
  private measure() {
    const feet = ['LeftToeBase', 'RightToeBase', 'LeftFoot', 'RightFoot'], ys = () => feet.map(n => this.bone(n).getWorldPosition(a).y); this.pose('idle', 0); const rest = ys();
    for (const k of ['climb', 'vault', 'hang', 'ladder'] as Clip[]) { const D = this.act[k].getClip().duration, n = 40; this.lift[k] = Array.from({ length: n + 1 }, (_, i) => { this.pose(k, D * i / n); return Math.min(...ys().map((y, j) => y - rest[j])); }); }
    for (const k of ['walk', 'run', 'crouchWalk'] as const) { const D = this.act[k].getClip().duration, n = 48; let prev: THREE.Vector3 | null = null, best: number[] = []; for (let i = 0; i <= n; i++) { this.pose(k, D * i / n); const p = this.bone('LeftToeBase').getWorldPosition(V()); if (prev && p.y < rest[0] + .035) best.push((prev.z - p.z) / (D / n)); prev = p; } best = best.filter(x => x > .2).sort((x, y) => x - y); if (best.length) this.stride[k] = best[best.length >> 1]; }
    // The crouched walk rolls its feet, so read its step length instead.
    { const D = this.act.crouchWalk.getClip().duration; let lo = 9, hi = -9; for (let i = 0; i < 32; i++) { this.pose('crouchWalk', D * i / 32); const z = this.bone('LeftFoot').getWorldPosition(V()).z; lo = Math.min(lo, z); hi = Math.max(hi, z); } this.stride.crouchWalk = (hi - lo) * 1.7 / D; }
  }
  get strides() { return this.stride; }
  private liftAt(k: Clip, time: number) { const l = this.lift[k]!, x = THREE.MathUtils.clamp(time / this.act[k].getClip().duration, 0, 1) * (l.length - 1), i = Math.min(l.length - 2, x | 0); return l[i] + (l[i + 1] - l[i]) * (x - i); }

  update(p: Player, alpha: number, dt: number) {
    const pos = this.root.position.lerpVectors(p.prev, p.pos, alpha), dy = Math.atan2(Math.sin(p.yaw - p.prevYaw), Math.cos(p.yaw - p.prevYaw)); this.root.rotation.y = p.prevYaw + dy * alpha;
    if (p.mode === 'ground' && Math.abs(pos.y - this.visY) < .4) this.visY += (pos.y - this.visY) * Math.min(1, dt * 16); else this.visY = pos.y; pos.y = this.visY;
    const T = {} as Record<Clip, number>; for (const k in CLIPS) T[k as Clip] = 0; const sp = p.speed, m = p.move; let rate = 11, snapTo: Clip | null = null;
    this.ground(p, pos); this.breath += dt; let hands = 0, clipT = 0;
    if (m) {
      if (m.kind === 'grab' || m.kind === 'lower') { T[m.then === 'pole' ? 'ladder' : 'hang'] = 1; rate = 14; hands = m.then === 'pole' ? 0 : THREE.MathUtils.clamp(m.t * 1.6 - .3, 0, 1); }
      else {
        const k: Clip = m.kind === 'mantle' ? 'climb' : 'vault'; T[k] = 1; rate = 16; clipT = m.kind === 'mantle' ? curve([[0, .1], [.5, 1.3], [.78, 1.95], [1, 2.7]], m.t) : m.kind === 'vault' ? curve([[0, .1], [.55, .5], [1, 1.15]], m.t) : curve([[0, .1], [.75, .5], [1, .72]], m.t);
        this.act[k].time = clipT; snapTo = k; hands = m.kind === 'mantle' ? curve([[0, m.keys[0].p.y > m.ledge!.y - 2.1 && m.keys[0].p.y < m.ledge!.y - 1.9 ? 1 : 0], [.12, 1], [.5, 1], [.68, 0], [1, 0]], m.t) : curve([[0, 0], [.2, 1], [.45, 1], [.6, 0], [1, 0]], m.t);
      }
    } else if (p.mode === 'hang') { T.hang = 1; hands = 1; rate = 16; }
    else if (p.mode === 'pole') { T.ladder = 1; rate = 14; this.poleT += p.climbing * dt * (p.pole!.ladder ? 1.45 : 1.3); }
    else if (p.mode === 'air' && p.airTime > .1) { T.air = 1; rate = 9; }
    else if (p.landed > .1 && p.stance === 'stand') { T.land = 1; rate = 20; }
    else if (p.stance === 'crouch') { const k = THREE.MathUtils.clamp(sp / .5, 0, 1); T.crouch = 1 - k; T.crouchWalk = k; }
    else { const W = 1.6, w = THREE.MathUtils.clamp(sp / .7, 0, 1), r = THREE.MathUtils.clamp((sp - W - .3) / 1.6, 0, 1); T.idle = 1 - w; T.walk = w * (1 - r); T.run = w * r; }
    if (p.landed <= .1) this.act.land.time = 0; else this.act.land.time = Math.min(.58, this.act.land.time + dt * .85);
    const cr = p.stance === 'crawl' ? 1 : 0; this.crawl += (cr - this.crawl) * Math.min(1, dt * 9); if (Math.abs(cr - this.crawl) < .004) this.crawl = cr;
    let sum = 0; for (const k in T) { const n = k as Clip; this.w[n] += (T[n] - this.w[n]) * Math.min(1, dt * rate); if (this.w[n] < .003) this.w[n] = 0; sum += this.w[n]; }
    // Walk, run and crouch-walk share one step cycle, so blends never cross their feet.
    const dur = (k: Clip) => this.act[k].getClip().duration, gw = this.w.walk + this.w.run + this.w.crouchWalk, cyc = gw > 0 ? (this.w.walk * this.stride.walk * dur('walk') + this.w.run * this.stride.run * dur('run') + this.w.crouchWalk * this.stride.crouchWalk * dur('crouchWalk')) / gw : 1.5;
    this.phase = (this.phase + sp * dt / Math.max(.72, cyc)) % 1; for (const k of ['walk', 'run', 'crouchWalk'] as const) this.act[k].time = this.phase * dur(k) * .9999;
    for (const k of ['idle', 'crouch', 'hang', 'air'] as const) this.act[k].time = this.breath % dur(k); const lt = dur('ladder'); this.act.ladder.time = ((this.poleT % lt) + lt) % lt;
    for (const k in T) this.act[k as Clip].weight = this.w[k as Clip] / (sum || 1); this.mixer.update(0);
    // Clips that lift the feet: take that lift back out, since the body's own path already carries it.
    let off = 0; for (const k of ['climb', 'vault', 'hang', 'ladder'] as Clip[]) if (this.w[k] > 0) off += this.w[k] / sum * this.liftAt(k, this.act[k].time); pos.y -= off; void snapTo;
    this.lean += ((p.mode === 'ground' ? THREE.MathUtils.clamp(-p.turnRate * sp * .006, -.14, .14) : 0) - this.lean) * Math.min(1, dt * 7); this.root.rotation.z = 0;
    this.root.updateMatrixWorld(true); if (Math.abs(this.lean) > .002) { const h = this.bone('Hips'); this.turnWorld(h, q.setFromAxisAngle(d.copy(p.forward), this.lean)); }
    if (this.crawl > 0) this.poseCrawl(sp, dt);
    // Hands on the ledge.
    this.hand += (hands - this.hand) * Math.min(1, dt * 18); const l = m?.ledge ?? (p.mode === 'hang' ? p.ledge : null);
    if (l && this.hand > .01) { const sway = p.shimmy ? Math.sin(this.breath * 9) * .07 : 0; for (const [n, s] of [['Left', -1], ['Right', 1]] as const) { t.copy(l.edge); const body = d.copy(pos).sub(l.edge); t.x += -l.into.z * (body.x * -l.into.z + body.z * l.into.x); t.z += l.into.x * (body.x * -l.into.z + body.z * l.into.x); t.x += -l.into.z * (s * .21 + sway * s); t.z += l.into.x * (s * .21 + sway * s); t.addScaledVector(l.into, -.035); t.y = l.y + .025; this.reach(n, t, this.hand); } }
    if (p.pole && (p.mode === 'pole' || (m && m.then === 'pole'))) for (const [n, s] of [['Left', -1], ['Right', 1]] as const) { const h = this.bone(n + 'Hand').getWorldPosition(c), P = p.pole; t.set(P.x, h.y, P.z).addScaledVector(P.into, P.ladder ? -.05 : -.06); const o = s * (P.ladder ? .17 : .035); t.x += -P.into.z * o; t.z += P.into.x * o; this.reach(n, t, this.w.ladder); }
  }
  /** A soft dark patch where the body meets the ground, for places the sun does not reach. */
  readonly blob = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!, r = x.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(0,0,0,.62)'); r.addColorStop(.5, 'rgba(0,0,0,.28)'); r.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = r; x.fillRect(0, 0, 64, 64);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.renderOrder = 1; return m; })();
  private ground(p: Player, pos: THREE.Vector3) {
    const h = p.probe.ray(pos.x, pos.y + .4, pos.z, { x: 0, y: -1, z: 0 }, 2.2); this.blob.visible = !!h && h.timeOfImpact > 0; if (!this.blob.visible) return;
    const n = new THREE.Vector3(h!.normal.x, h!.normal.y, h!.normal.z), gap = Math.max(0, h!.timeOfImpact - .4); this.blob.position.set(pos.x, pos.y + .4 - h!.timeOfImpact + .012, pos.z).addScaledVector(p.forward, this.crawl * -.05); this.blob.quaternion.setFromUnitVectors(Y, n).multiply(q.setFromAxisAngle(Y, this.root.rotation.y)); this.blob.scale.set(.8 + this.crawl * .1, 1, .85 + this.crawl * .75); (this.blob.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - gap / 1.6);
  }
  private turnWorld(bone: THREE.Object3D, by: THREE.Quaternion) { bone.getWorldQuaternion(q2); q2.premultiply(by); bone.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q2).normalize(); const pq = bone.parent!.getWorldQuaternion(new THREE.Quaternion()).invert(); bone.quaternion.copy(pq.multiply(q2)); bone.updateMatrixWorld(true); }
  /** Two-bone reach: puts the end joint on the target, bending the middle joint the way it already bends or towards `pole`. */
  private limb(up: THREE.Bone, mid: THREE.Bone, end: THREE.Bone, target: THREE.Vector3, pole?: THREE.Vector3) {
    up.getWorldPosition(a); mid.getWorldPosition(b); end.getWorldPosition(c); const l1 = a.distanceTo(b), l2 = b.distanceTo(c), to = target.clone().sub(a), L = THREE.MathUtils.clamp(to.length(), Math.abs(l1 - l2) + .01, l1 + l2 - .004); to.normalize();
    const bend = pole ? pole.clone() : b.clone().sub(a); bend.addScaledVector(to, -bend.dot(to)); if (bend.lengthSq() < 1e-6) bend.set(0, 0, 1); bend.normalize(); const ca = THREE.MathUtils.clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), knee = a.clone().addScaledVector(to, ca * l1).addScaledVector(bend, Math.sqrt(1 - ca * ca) * l1), goal = a.clone().addScaledVector(to, L);
    this.turnWorld(up, q.setFromUnitVectors(d.copy(b).sub(a).normalize(), e.copy(knee).sub(a).normalize())); mid.getWorldPosition(b); end.getWorldPosition(c); this.turnWorld(mid, q.setFromUnitVectors(d.copy(c).sub(b).normalize(), e.copy(goal).sub(b).normalize()));
  }
  private reach(side: 'Left' | 'Right', target: THREE.Vector3, w: number) { const h = this.bone(side + 'Hand'); const g = h.getWorldPosition(V()).lerp(target, w), keep = h.getWorldQuaternion(new THREE.Quaternion()); this.limb(this.bone(side + 'Arm'), this.bone(side + 'ForeArm'), h, g); h.getWorldQuaternion(q2); this.turnWorld(h, keep.multiply(q2.invert())); }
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
