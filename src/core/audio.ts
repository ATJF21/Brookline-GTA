import * as THREE from 'three';
import { settings } from './settings';
/** Every sound is made here from noise and tones, so there are no sound files. Sounds get quieter with distance and come from their side. */
type Loop = { stop(): void; move(p: THREE.Vector3): void; /** How hard it is working: pitch and loudness, 0 to 1. */ set(rate: number, v: number): void };
export class Audio {
  ctx: AudioContext | null = null; private out!: GainNode; /** For music, for the air outside, and for recorded voices: each has its own volume. */ music!: GainNode; air!: GainNode; private talkers!: GainNode; private main!: GainNode; private noise!: AudioBuffer; private ear = new THREE.Vector3(); private right = new THREE.Vector3(1, 0, 0); private loops = new Set<{ p: THREE.Vector3; g: GainNode; s: StereoPannerNode; v: number }>(); private far = 40; count = 0; /** Who is making the noise. Empty for the player. */ by = ''; /** Everything that makes a sound at a place can be heard by people there too. */ heard: (name: string, p: THREE.Vector3, v: number, by: string) => void = () => {};
  /** Browsers only allow sound after a click, so this is called from Play. */
  start() { if (this.ctx) { void this.ctx.resume(); return; } try { this.ctx = new AudioContext(); } catch { return; } this.setup(this.ctx); }
  /** Two seconds of noise, to make things from. */ private grains = new WeakMap<BaseAudioContext, AudioBuffer>();
  grain(c: BaseAudioContext) { if (c === this.ctx) return this.noise; let b = this.grains.get(c); if (!b) { b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.grains.set(c, b); } return b; }
  /** As chosen in the settings. */ levels() { if (!this.ctx) return; this.main.gain.value = settings.volume; this.out.gain.value = settings.effects; this.music.gain.value = settings.music; this.air.gain.value = settings.air; this.talkers.gain.value = settings.voices; }
  pause(on: boolean) { if (this.ctx) void (on ? this.ctx.suspend() : this.ctx.resume()); }
  setup(c: BaseAudioContext) { this.ctx = c as AudioContext; const comp = c.createDynamicsCompressor(); this.main = c.createGain(); this.main.connect(comp).connect(c.destination); [this.out, this.music, this.air, this.talkers] = [0, 1, 2, 3].map(() => { const g = c.createGain(); g.connect(this.main); return g; }); this.levels(); const n = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  listen(at: THREE.Vector3, yaw: number) { this.ear.copy(at); this.right.set(-Math.cos(yaw), 0, Math.sin(yaw)); for (const l of this.loops) { l.g.gain.value = l.v * this.fall(l.p); l.s.pan.value = this.pan(l.p); } }
  private fall(p: THREE.Vector3) { const d = p.distanceTo(this.ear); return d > this.far ? 0 : 1 / (1 + d * d * .09); }
  private pan(p: THREE.Vector3) { const d = p.clone().sub(this.ear); d.y = 0; const L = d.length(); return L < .5 ? 0 : THREE.MathUtils.clamp(d.dot(this.right) / L * .7, -1, 1); }
  private bus(p: THREE.Vector3 | null, v: number, to = this.out) { const c = this.ctx!, g = c.createGain(), s = c.createStereoPanner(); g.gain.value = p ? v * this.fall(p) * (this.far > 40 ? 1 + p.distanceTo(this.ear) * .35 : 1) : v; this.far = 40; s.pan.value = p ? this.pan(p) : 0; g.connect(s).connect(to); return { g, s }; }
  private hiss(to: AudioNode, t: number, len: number, f: number, q: number, v: number, type: BiquadFilterType = 'bandpass', f2 = f) { const c = this.ctx!, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; b.type = type; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + len); b.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + len); s.connect(b).connect(g).connect(to); s.start(t, Math.random()); s.stop(t + len + .02); }
  private tone(to: AudioNode, t: number, len: number, f: number, v: number, type: OscillatorType = 'sine', f2 = f, attack = .003) { const c = this.ctx!, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + len); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + attack); g.gain.exponentialRampToValueAtTime(.0006, t + len); o.connect(g).connect(to); o.start(t); o.stop(t + len + .02); }
  /** A recording, from where somebody stands. */
  voice(b: AudioBuffer, p: THREE.Vector3 | null, v = 1) { if (!this.ctx) return null; const n = this.ctx.createBufferSource(), { g } = this.bus(p, v * 1.6, this.talkers); n.buffer = b; n.connect(g); n.start(); return n; }
  play(name: Sound, p: THREE.Vector3 | null = null, v = 1) {
    this.far = name === 'shot' || name === 'boom' ? 200 : 40; this.count++; if (p) this.heard(name, p, v, this.by); if (!this.ctx || (p && this.fall(p) * v < .004)) return; const t = this.ctx.currentTime + .005, r = .92 + Math.random() * .16, { g } = this.bus(p, v), H = (dt: number, len: number, f: number, q: number, vol: number, ty?: BiquadFilterType, f2?: number) => this.hiss(g, t + dt, len, f * r, q, vol, ty, f2), T = (dt: number, len: number, f: number, vol: number, ty?: OscillatorType, f2?: number) => this.tone(g, t + dt, len, f * r, vol, ty, f2 && f2 * r);
    switch (name) {
      case 'step': H(0, .07, 260, .8, .35, 'lowpass', 90); H(.01, .04, 1900, .7, .04); break;
      case 'thud': T(0, .16, 120, .6, 'sine', 48); H(0, .08, 600, .6, .4, 'lowpass', 120); break;
      case 'punch': H(0, .05, 1500, .9, .9, 'bandpass', 500); T(0, .11, 165, .8, 'sine', 55); H(.01, .09, 420, .8, .5, 'lowpass', 120); break;
      case 'knock': for (const d of [0, .17, .34]) { T(d, .07, 240, .5, 'triangle', 150); H(d, .04, 1100, 1.2, .3); } break;
      case 'wood': T(0, .09, 290, .4, 'triangle', 170); H(0, .05, 1300, 1.2, .3); break;
      case 'metal': for (const [f, k] of [[830, .22], [1730, .14], [2610, .1], [3890, .05]]) T(0, .45, f, k); H(0, .03, 3800, 1, .3); break;
      case 'china': for (const [f, k] of [[2100, .16], [3350, .12], [5100, .07]]) T(0, .13, f, k); H(0, .03, 5200, 1, .22); break;
      case 'glass': H(0, .12, 3400, .6, .9, 'highpass', 5200); for (let i = 0; i < 16; i++) T(.02 + Math.random() * .5, .05 + Math.random() * .12, 2300 + Math.random() * 5200, .05 + Math.random() * .1); H(.05, .5, 6500, .7, .22, 'highpass'); break;
      case 'smash': H(0, .16, 1900, .6, .8, 'bandpass', 900); for (let i = 0; i < 12; i++) T(.01 + Math.random() * .35, .04 + Math.random() * .07, 1500 + Math.random() * 3300, .06 + Math.random() * .09, 'triangle'); break;
      case 'door': H(0, .3, 420, 3, .12, 'bandpass', 700); T(0, .05, 700, .1, 'square', 300); break;
      case 'latch': T(0, .035, 1200, .16, 'square', 500); T(.05, .05, 230, .4, 'triangle', 120); break;
      case 'lock': T(0, .03, 1900, .12, 'square', 900); T(.09, .04, 950, .2, 'square', 420); H(.09, .03, 2600, 1, .2); break;
      case 'rattle': for (let i = 0; i < 4; i++) { T(i * .07, .03, 420, .2, 'square', 260); H(i * .07, .03, 1700, 1, .18); } break;
      case 'drawer': H(0, .3, 750, 1.1, .2, 'bandpass', 480); T(.28, .06, 180, .35, 'triangle', 100); break;
      case 'slide': H(0, .4, 1000, .9, .22, 'bandpass', 1500); T(.38, .06, 200, .3, 'triangle', 110); break;
      case 'switch': T(0, .018, 2300, .25, 'square', 1200); T(.02, .02, 900, .1, 'square', 500); break;
      case 'click': T(0, .02, 1700, .16, 'square', 900); break;
      case 'cloth': H(0, .16, 900, .5, .16, 'bandpass', 500); break;
      case 'whoosh': H(0, .2, 500, 1.2, .35, 'bandpass', 1500); break;
      case 'eat': for (let i = 0; i < 3; i++) H(i * .2, .09, 900, 1, .3, 'bandpass', 500); break;
      case 'drink': for (let i = 0; i < 3; i++) T(i * .26, .12, 230, .22, 'sine', 420); break;
      case 'flush': H(0, 3.2, 800, .6, .6, 'lowpass', 220); H(.2, 2.2, 1500, .8, .22, 'bandpass', 500); break;
      case 'squeak': T(0, .13, 900, .3, 'sine', 1500); T(.15, .12, 1500, .25, 'sine', 800); break;
      case 'bell': for (const [f, k] of [[659, .4], [1318, .13], [1980, .06]]) T(0, 1.3, f / r, k); for (const [f, k] of [[523, .4], [1046, .13], [1570, .06]]) T(.55, 1.7, f / r, k); break;
      case 'shutter': H(0, .03, 3200, 1, .4); H(.07, .04, 2000, 1, .35); break;
      case 'strum': for (const [i, f] of [392, 261.6, 329.6, 440].entries()) this.tone(g, t + i * .035, 1.4, f, .2, 'triangle'); break;
      case 'crack': H(0, .1, 900, .8, 1, 'bandpass', 300); T(0, .13, 170, .5, 'sawtooth', 70); H(.1, .12, 1500, 1, .4, 'bandpass', 500); break;
      case 'page': H(0, .2, 3600, .8, .15, 'bandpass', 5200); break;
      case 'bark': for (const d of [0, .02]) T(d, .15, 520 - d * 4000, .5, 'sawtooth', 190); H(0, .14, 900, 1.2, 1.1, 'bandpass', 380); break;
      case 'growl': for (let i = 0; i < 22; i++) T(i * .045, .05, 82 + Math.sin(i) * 9, .16, 'sawtooth', 60); H(0, 1, 300, 1.5, .16); break;
      case 'whine': T(0, .5, 980, .09, 'sine', 640); break;
      case 'beep': T(0, .09, 1900, .13, 'square', 1900); break;
      case 'keys': for (let i = 0; i < 4; i++) T(i * .13, .06, 1250 + (i * 37 % 4) * 90, .09, 'square'); break;
      case 'pick': T(0, .02, 2600, .1, 'square', 1500); H(0, .03, 3300, 2, .06); break;
      case 'slip': T(0, .05, 1500, .16, 'square', 400); H(.01, .06, 2300, 1, .16); break;
      case 'squawk': H(0, .05, 2100, 2, .2); for (let i = 0; i < 9; i++) H(.06 + i * .075, .07, 700 + Math.random() * 1300, 4, .22 + Math.random() * .12); H(.78, .08, 2600, 2, .16); break;
      case 'crash': H(0, .3, 900, .5, 1.3, 'lowpass', 160); T(0, .22, 95, .9, 'sine', 38); for (let i = 0; i < 7; i++) T(.02 + Math.random() * .25, .12, 700 + Math.random() * 2600, .1, 'square'); H(.05, .5, 4200, .7, .25, 'highpass'); break;
      case 'horn': for (const f of [392, 494]) T(0, .55, f / r, .2, 'sawtooth', f / r); break;
      case 'gong': for (const d of [0, .32]) for (const [f, k] of [[1180, .3], [2360, .12], [3170, .08]]) T(d, .5, f / r, k); break;
      case 'chime': T(0, .3, 660 / r, .2); T(.28, .5, 523 / r, .2); break;
      case 'starter': for (let i = 0; i < 6; i++) T(i * .1, .08, 95, .4, 'sawtooth', 70); break;
      case 'gobble': for (let i = 0; i < 11; i++) T(i * .055, .05, 620 + Math.sin(i * 1.7) * 160 - i * 14, .22, 'sawtooth', 360); H(0, .6, 1500, 2, .07); break;
      case 'scrape': H(0, .8, 1500, .7, .5, 'bandpass', 800); T(0, .7, 140, .12, 'sawtooth', 120); break;
      case 'splash': H(0, .5, 700, .6, .9, 'lowpass', 220); H(.04, .8, 2600, .7, .35, 'bandpass', 1200); for (let i = 0; i < 6; i++) T(.1 + Math.random() * .5, .06, 500 + Math.random() * 700, .06, 'sine', 900 + Math.random() * 500); break;
      case 'wade': H(0, .3, 900, .8, .22, 'bandpass', 500); T(.05, .07, 420, .05, 'sine', 700); break;
      case 'schoolbell': for (let i = 0; i < 26; i++) for (const [f, k] of [[1240, .22], [2480, .1], [3310, .06]]) T(i * .062, .07, f / r, k, 'triangle'); break;
      case 'buzzer': T(0, .9, 220 / r, .3, 'sawtooth', 220 / r); T(0, .9, 277 / r, .2, 'sawtooth', 277 / r); break;
      case 'swish': H(0, .22, 2600, .8, .3, 'bandpass', 1300); break;
      case 'bounce': T(0, .1, 150, .5, 'sine', 80); H(0, .03, 900, .8, .2); break;
      case 'tune': for (const [i, n] of TUNES[Math.floor(Math.random() * TUNES.length)].entries()) if (n) this.tone(g, t + i * .27, 1.1, 261.63 * 2 ** ((n - 1) / 12), .22, 'triangle'); break;
      case 'note': { const n = [0, 2, 4, 5, 7, 9, 11, 12][Math.floor(Math.random() * 8)]; this.tone(g, t, 1.6, 261.63 * 2 ** (n / 12), .28, 'triangle'); this.tone(g, t, .9, 523.25 * 2 ** (n / 12), .07, 'sine'); break; }
      case 'shot': H(0, .05, 3600, .5, 2.6, 'highpass', 900); H(0, .22, 1500, .5, 2.2, 'lowpass', 160); T(0, .14, 190, 1.4, 'sine', 42); H(.06, .9, 700, .6, .5, 'lowpass', 120); break;
      case 'boom': H(0, .07, 2600, .5, 2.8, 'highpass', 600); H(0, .4, 1100, .5, 3, 'lowpass', 90); T(0, .26, 130, 1.8, 'sine', 32); H(.08, 1.3, 520, .6, .7, 'lowpass', 90); break;
      case 'cock': H(0, .05, 2300, 1.2, .35); T(0, .03, 700, .18, 'square', 380); H(.11, .06, 1700, 1.2, .4); T(.11, .04, 520, .22, 'square', 260); break;
      case 'ping': T(0, .5, 2900, .16, 'sine', 1500); T(0, .3, 4300, .08, 'sine', 2500); H(0, .04, 4200, 1, .5); break;
      case 'coin': T(0, .18, 1900, .16); T(.07, .3, 2550, .18); break;
    }
  }
  /** A sound that goes on until stopped. `make` may add its own nodes; it returns a function that ends them. */
  loop(kind: 'water' | 'hum' | 'sizzle' | 'radio' | 'tv' | 'alarm' | 'fan' | 'siren' | 'engine' | 'skid' | 'rail' | 'wind', p: THREE.Vector3, v = 1): Loop {
    if (!this.ctx) return { stop() {}, move() {}, set() {} }; const c = this.ctx, { g, s } = this.bus(p, v), e = { p: p.clone(), g, s, v }, live: AudioScheduledSourceNode[] = []; this.loops.add(e); let timer = 0, tune = (_: number) => {};
    const noise = (f: number, q: number, vol: number, ty: BiquadFilterType = 'bandpass') => { const n = c.createBufferSource(), b = c.createBiquadFilter(), k = c.createGain(); n.buffer = this.noise; n.loop = true; b.type = ty; b.frequency.value = f; b.Q.value = q; k.gain.value = vol; n.connect(b).connect(k).connect(g); n.start(); live.push(n); return b; };
    const osc = (f: number, vol: number, ty: OscillatorType = 'sine') => { const o = c.createOscillator(), k = c.createGain(); o.type = ty; o.frequency.value = f; k.gain.value = vol; o.connect(k).connect(g); o.start(); live.push(o); };
    if (kind === 'water') { noise(2400, .5, .35); noise(700, .8, .15); } else if (kind === 'hum') { osc(60, .06); osc(120, .03); } else if (kind === 'sizzle') noise(5200, .7, .05); else if (kind === 'fan') noise(240, .7, .14, 'lowpass'); else if (kind === 'skid') noise(1250, 3, .5); else if (kind === 'wind') { const b = noise(420, .6, .3); tune = r => { b.frequency.value = 260 + r * 700; }; } else if (kind === 'rail') { const b = noise(360, .8, .5, 'lowpass'); osc(98, .05, 'triangle'); tune = r => { b.frequency.value = 140 + r * 900; }; }
    else if (kind === 'engine') { const L: OscillatorNode[] = [], f = c.createBiquadFilter(); f.type = 'lowpass'; f.connect(g); for (const [m, k, ty] of [[1, .22, 'sawtooth'], [.5, .3, 'triangle'], [2.02, .06, 'square']] as [number, number, OscillatorType][]) { const o = c.createOscillator(), q = c.createGain(); o.type = ty; o.frequency.value = 46 * m; q.gain.value = k; o.connect(q).connect(f); o.start(); live.push(o); L.push(o); o.detune.value = m * 7; } tune = r => { f.frequency.value = 220 + r * 1500; const h = 40 + r * 115; [1, .5, 2.02].forEach((m, i) => L[i].frequency.setTargetAtTime(h * m, c.currentTime, .06)); }; tune(0); }
    else if (kind === 'tv') { const b = noise(700, 1.4, .1); let i = 0; timer = window.setInterval(() => { b.frequency.value = 350 + Math.random() * 1300; b.Q.value = 1 + Math.random() * 6; if (i++ % 23 === 0) this.tone(g, c.currentTime, .5, 440 + Math.random() * 400, .05, 'triangle'); }, 110); }
    else if (kind === 'siren') { const o = c.createOscillator(), k = c.createGain(), l = c.createOscillator(), m = c.createGain(); o.type = 'square'; o.frequency.value = 950; l.type = 'triangle'; l.frequency.value = 2.6; m.gain.value = 330; k.gain.value = .22; l.connect(m).connect(o.frequency); o.connect(k).connect(g); o.start(); l.start(); live.push(o, l); }
    else if (kind === 'alarm') { const ring = () => { for (let i = 0; i < 12; i++) this.tone(g, c.currentTime + i * .06, .05, 2150, .3, 'square'); }; ring(); timer = window.setInterval(ring, 1000); }
    else { // An invented slow tune: four chords, a walking bass, and a wandering melody.
      const chords = [[220, 261.6, 329.6], [174.6, 220, 261.6], [196, 246.9, 293.7], [164.8, 207.7, 246.9]], tune = [440, 523.3, 587.3, 659.3, 784, 880]; let beat = 0, m = 2, next = c.currentTime + .05;
      const run = () => { while (next < c.currentTime + .5) { const ch = chords[(beat >> 3) % 4], t = next; if (beat % 2 === 0) this.tone(g, t, .5, ch[(beat >> 1) % 3] / 2, .28, 'triangle'); if (beat % 8 === 3 || beat % 8 === 6) for (const f of ch) this.tone(g, t, .26, f, .07, 'sawtooth'); if ((beat * 7 + (beat >> 3) * 3) % 5 < 3) { m = THREE.MathUtils.clamp(m + [1, -1, 2, -2, 1][(beat * 3) % 5], 0, 5); this.tone(g, t, .3, tune[m], .1, 'square', tune[m]); } this.hiss(g, t, .04, 7000, 1, beat % 2 ? .07 : .03, 'highpass'); beat++; next += .24; } }; run(); timer = window.setInterval(run, 150);
    }
    return { stop: () => { clearInterval(timer); this.loops.delete(e); g.gain.setTargetAtTime(0, c.currentTime, .04); setTimeout(() => { for (const n of live) n.stop(); g.disconnect(); }, 250); }, move: q => { e.p.copy(q); }, set: (r, v2) => { e.v = v2; tune(r); } };
  }
}
/** Two little pieces made up for this game: steps above middle C, with 0 for a rest. */
const TUNES = [[5, 8, 13, 12, 8, 0, 5, 8, 10, 8, 5, 0, 1, 5, 8, 6, 5, 3, 1], [13, 0, 12, 13, 15, 13, 8, 0, 10, 0, 8, 6, 5, 6, 8, 0, 1]];
export type Sound = 'shot' | 'boom' | 'cock' | 'ping' | 'splash' | 'wade' | 'schoolbell' | 'buzzer' | 'swish' | 'bounce' | 'tune' | 'note' | 'step' | 'knock' | 'thud' | 'wood' | 'metal' | 'china' | 'glass' | 'smash' | 'door' | 'latch' | 'lock' | 'rattle' | 'drawer' | 'slide' | 'switch' | 'click' | 'cloth' | 'whoosh' | 'eat' | 'drink' | 'flush' | 'squeak' | 'bell' | 'shutter' | 'strum' | 'crack' | 'page' | 'coin' | 'punch' | 'bark' | 'growl' | 'whine' | 'beep' | 'keys' | 'pick' | 'slip' | 'squawk' | 'crash' | 'horn' | 'gong' | 'chime' | 'starter' | 'gobble' | 'scrape';
export const audio = new Audio();
