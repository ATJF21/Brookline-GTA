import { audio } from './audio';
/** What the outdoors is doing, for the ear. */
export interface Sky { hour: number; dark: number; rain: number; snow: number; deep: number; season: string; cold: number; /** Under a roof: 0 to 1. */ inside: number; /** How far off the ground. */ up: number; /** 1 on the big streets, 0 on a quiet one. */ busy: number; crowd: number; }
/** The sound of outdoors: traffic somewhere, wind, rain, birds, crickets, and a church bell that knows the time. */
export class Air {
  private bed: Record<string, { g: GainNode; f: BiquadFilterNode }> = {}; private wall!: BiquadFilterNode; private c: AudioContext | null = null; private gust = 0; private t = 0; private soon = 3; private rung = -1;
  private start(c: AudioContext) {
    this.c = c; this.wall = c.createBiquadFilter(); this.wall.type = 'lowpass'; this.wall.frequency.value = 18000; this.wall.connect(audio.air);
    const layer = (name: string, type: BiquadFilterType, f: number, q: number) => { const n = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); n.buffer = audio.grain(c); n.loop = true; n.playbackRate.value = .7 + Object.keys(this.bed).length * .13; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; n.connect(b).connect(g).connect(this.wall); n.start(0, Object.keys(this.bed).length * .3); this.bed[name] = { g, f: b }; };
    layer('hum', 'lowpass', 190, .4); layer('wind', 'bandpass', 420, .9); layer('rain', 'highpass', 2600, .3); layer('patter', 'bandpass', 900, .5); layer('crowd', 'bandpass', 620, 1.1); layer('room', 'lowpass', 120, .5);
  }
  step(dt: number, s: Sky) {
    if (!audio.ctx) return; if (this.c !== audio.ctx) { this.bed = {}; this.start(audio.ctx); } const c = this.c!, set = (n: string, v: number, f?: number) => { const b = this.bed[n]; b.g.gain.setTargetAtTime(v, c.currentTime, .3); if (f) b.f.frequency.setTargetAtTime(f, c.currentTime, .5); }; this.t += dt; this.gust += (Math.sin(this.t * .21) * Math.sin(this.t * .077 + 2) * .5 + .5 - this.gust) * Math.min(1, dt);
    const awake = Math.max(.12, 1 - Math.max(0, Math.cos((s.hour - 3) / 24 * 6.283)) * .85), hush = 1 - Math.min(.7, s.deep * 3 + s.snow * .3), storm = Math.min(1, s.snow * .9 + s.rain * .4), blow = (.05 + (s.season === 'winter' ? .05 : .02) + storm * .3) * (.35 + this.gust) * (1 + Math.min(1.5, s.up * .09));
    this.wall.frequency.setTargetAtTime(18000 - s.inside * 17350, c.currentTime, .12); set('hum', (.1 + .16 * s.busy) * awake * hush); set('wind', blow, 300 + this.gust * 420 + storm * 160); set('rain', s.rain * .13); set('patter', s.rain * .16); set('crowd', s.crowd * .3, 520 + Math.sin(this.t * 1.7) * 90 + Math.sin(this.t * .61) * 140); set('room', s.inside * .1);
    if ((this.soon -= dt) < 0) { this.soon = 2.5 + Math.random() * 7; this.now(s, hush); }
    const h = Math.floor(s.hour); if (h !== this.rung) { if (this.rung >= 0 && (h === (this.rung + 1) % 24) && h >= 7 && h <= 22) for (let i = 0; i < (h + 11) % 12 + 1; i++) this.bell(c.currentTime + .2 + i * 1.5); this.rung = h; }
  }
  private note(t: number, len: number, f: number, f2: number, v: number, type: OscillatorType = 'sine') { const c = this.c!, o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(); p.pan.value = this.side; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + len * .25); g.gain.linearRampToValueAtTime(.0001, t + len); o.connect(g).connect(p).connect(this.wall); o.start(t); o.stop(t + len + .02); }
  private side = 0;
  private bell(t: number) { const c = this.c!; this.side = -.3; for (const [m, v, len] of [[1, .05, 3], [2, .025, 2], [2.41, .02, 1.6], [3.02, .012, 1]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = 196 * m; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .01); g.gain.exponentialRampToValueAtTime(.0003, t + len); o.connect(g).connect(this.wall); o.start(t); o.stop(t + len + .1); } }
  /** One small thing somewhere off to a side. */
  private now(s: Sky, hush: number) {
    const t = this.c!.currentTime + .05, r = Math.random; this.side = r() * 1.6 - .8; const v = (.02 + r() * .03) * hush; if (s.rain > .3 || s.snow > .5) return;
    if (s.dark < .4) { if (s.cold < 6 && r() < .4) { const f = 720 + r() * 120; for (let i = 0; i < 2 + r() * 3; i++) this.note(t + i * .34, .2, f, f * .8, v * .7, 'sawtooth'); /* a crow */ } else if (s.season !== 'winter') { const f = 2300 + r() * 1800; const n = 2 + Math.floor(r() * 5); for (let i = 0; i < n; i++) this.note(t + i * .13, .08, f * (1 + (i % 2) * .22), f * (.86 + r() * .3), v); /* some bird */ } }
    else if (s.season === 'summer') { this.soon = .7 + r(); for (let i = 0; i < 4; i++) this.note(t + i * .055, .04, 4300, 4250, .012); /* crickets */ } else if (s.season !== 'winter' && r() < .5) { this.soon = 1.6; for (let i = 0; i < 3; i++) this.note(t + i * .07, .05, 3600, 3560, .006); }
    if (r() < .06) { const f = 460; this.note(t + 1, 1.6, f, f, .012, 'triangle'); this.note(t + 1, 1.6, f * 1.26, f * 1.26, .01, 'triangle'); /* a train, a long way off */ }
  }
}
export const air = new Air();
