import { TRACKS, type Lane, type Track, type TrackName } from '../data/music';
import { audio } from './audio';
const SCALE = { m: [0, 2, 3, 5, 7, 10, 12], M: [0, 2, 4, 5, 7, 9, 12], 7: [0, 2, 4, 5, 7, 10, 12] }, hz = (n: number) => 440 * 2 ** ((n - 69) / 12);
/** Plays the score: an upright bass, a vibraphone, brushes and strings, all made from tones and noise. Changes tune at the end of a bar. */
export class Music {
  private track: Track | null = null; private name: TrackName | null = null; private next: TrackName | null = null; private heat = 0; private at = 0; private step = 0; private out!: GainNode; private ctx: BaseAudioContext | null = null; private rest = 25; private left = 0; private n = 0;
  get playing() { return this.name; }
  /** What the moment calls for. `null` is quiet, apart from a tune now and then. */
  want(name: TrackName | null, heat = 0, now = false) { this.heat = heat; if (name === this.next) return; this.next = name; if (now && this.ctx) this.at = Math.max(this.at, this.ctx.currentTime + .05); if (now) this.turn(); }
  /** A tune now and then while nothing is happening. */
  idle(dt: number) { if (this.next && this.next !== 'stroll') { this.rest = 40; this.left = 0; return; } if (this.next === 'stroll') { if ((this.left -= dt) < 0) { this.next = null; this.rest = 90 + Math.random() * 120; } } else if ((this.rest -= dt) < 0) { this.next = 'stroll'; this.heat = 0; this.left = 88; } }
  private turn() { this.name = this.next; this.track = this.name ? TRACKS[this.name] : null; this.step = 0; if (this.track && this.out && this.ctx) this.out.gain.setTargetAtTime(this.track.level * .55, this.at, .05); }
  start(c: BaseAudioContext, to: AudioNode) { this.ctx = c; this.out = c.createGain(); this.out.gain.value = .5; this.out.connect(to); this.at = c.currentTime + .1; }
  /** Writes notes ahead of time, up to `until`. */
  fill(until: number) {
    if (!this.ctx) return; if (this.at < this.ctx.currentTime - .3) { this.at = this.ctx.currentTime + .05; this.step = 0; } while (this.at < until) { if (this.step % 16 === 0 && this.next !== this.name) this.turn(); const T = this.track; if (!T) { this.at = Math.max(until, this.at); return; } const len = 60 / T.bpm / 4; this.beat(T, this.step, this.at + (this.step % 2 ? len * T.swing * 2 : 0), len); this.step++; this.at += len; }
  }
  update() { if (!audio.ctx) return; if (this.ctx !== audio.ctx) this.start(audio.ctx, audio.music); this.fill(audio.ctx.currentTime + .25); }
  private pick(L: Lane[] | undefined, bar: number, i: number) { if (!L) return '.'; let b: Lane | null = null; for (const l of L) if (this.heat >= l.heat) b = l; if (!b) return '.'; return b.play[bar % b.play.length][i]; }
  private beat(T: Track, step: number, t: number, len: number) {
    const bar = Math.floor(step / 16), i = step % 16, [root, kind] = T.chords[bar % T.chords.length], S = SCALE[kind], base = T.root + root, degree = (c: string) => { const u = c.charCodeAt(0); return u >= 65 ? 12 + S[u - 65] : S[u - 49]; };
    const b = this.pick(T.bass, bar, i); if (b !== '.') this.bass(t, hz(base + degree(b)), len * 3.2); const v = this.pick(T.vibes, bar, i); if (v !== '.') this.vibe(t, hz(base + 24 + degree(v)), .13); const third = S[2], tones = [0, third, 7, kind === '7' ? 10 : 12];
    if (this.pick(T.stabs, bar, i) !== '.') for (const n of tones) this.stab(t, hz(base + 24 + n)); if (i === 0 && T.pad) for (const n of [0, third, 7]) this.pad(t, len * 16.5, hz(base + 12 + n), T.pad * .05); if (i === 0 && T.drone && bar % 2 === 0) this.pad(t, len * 33, hz(T.root + (this.heat > .6 ? 1 : 0) - 0), T.drone * (.06 + this.heat * .07));
    const k = this.pick(T.kick, bar, i); if (k !== '.') this.kick(t, k === 'x' ? .5 : .25); const r = this.pick(T.rim, bar, i); if (r !== '.') this.hit(t, r === 'x' ? .16 : .06, 1750, 1.4, .07); const h = this.pick(T.hat, bar, i); if (h !== '.') this.hit(t, h === 'x' ? .07 : .035, 7600, .8, h === 'x' ? .06 : .035);
  }
  private osc(type: OscillatorType, f: number, t: number, len: number, peak: number, attack: number, to: AudioNode) { const c = this.ctx!, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(.0004, t + len); o.connect(g).connect(to); o.start(t); o.stop(t + len + .03); return o; }
  private filter(f: number, q = .7, type: BiquadFilterType = 'lowpass') { const b = this.ctx!.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(this.out); return b; }
  private bass(t: number, f: number, len: number) { const lp = this.filter(900, 1); lp.frequency.setValueAtTime(1100, t); lp.frequency.exponentialRampToValueAtTime(260, t + len * .7); this.osc('triangle', f, t, len, .5, .012, lp); this.osc('sine', f, t, len * 1.1, .28, .01, lp); this.osc('sawtooth', f * 2, t, .09, .05, .004, lp); }
  private vibe(t: number, f: number, v: number) { this.osc('sine', f, t, 1.7, v, .004, this.out); this.osc('sine', f * 3.98, t, .35, v * .3, .003, this.out); this.osc('sine', f * 1.003, t, 1.4, v * .5, .02, this.out); }
  private stab(t: number, f: number) { const lp = this.filter(1500, 1.2); this.osc('sawtooth', f, t, .16, .07, .006, lp); this.osc('square', f * 1.004, t, .13, .035, .006, lp); }
  private pad(t: number, len: number, f: number, v: number) { const c = this.ctx!, lp = this.filter(700, .5), g = c.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + len * .3); g.gain.setValueAtTime(v, t + len * .75); g.gain.linearRampToValueAtTime(.0001, t + len); g.connect(lp); for (const d of [.996, 1.004]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * d; o.connect(g); o.start(t); o.stop(t + len + .05); } }
  private kick(t: number, v: number) { const o = this.osc('sine', 130, t, .24, v, .003, this.out); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(44, t + .13); }
  private hit(t: number, v: number, f: number, q: number, len: number) { const c = this.ctx!, s = c.createBufferSource(), b = this.filter(f, q, 'bandpass'), g = c.createGain(); s.buffer = audio.grain(c); g.gain.setValueAtTime(v * 2.2, t); g.gain.exponentialRampToValueAtTime(.0006, t + len); s.connect(g).connect(b); s.start(t, (this.n++ * .137) % 1.5); s.stop(t + len + .02); }
  /** A few notes to say how something went. */
  sting(kind: 'win' | 'lose' | 'part' | 'tick') {
    if (!this.ctx) return; const t = this.ctx.currentTime + .03; if (kind === 'win') { [62, 65, 69, 74, 77].forEach((n, i) => this.vibe(t + i * .11, hz(n), .24)); for (const n of [50, 62, 65, 69]) this.pad(t + .5, 2.6, hz(n), .05); this.bass(t + .5, hz(38), 1.6); this.kick(t + .5, .6); }
    else if (kind === 'lose') { [57, 56, 53, 50].forEach((n, i) => this.vibe(t + i * .2, hz(n), .2)); this.bass(t + .8, hz(32), 1.6); } else if (kind === 'part') { this.vibe(t, hz(69), .2); this.vibe(t + .12, hz(74), .2); } else this.vibe(t, hz(81), .1);
  }
}
export const music = new Music();
