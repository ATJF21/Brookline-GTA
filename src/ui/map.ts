import { AREA, CITY, STOPS } from '../world/city';
import { HOUSE } from '../data/house';
import { STREET } from '../data/street';
import { YARD_LOT } from '../data/ban';
import { VENUES, boxOf } from '../data/venues';
import { A0, B0, BRIDGE, D, GYM, POOL, W } from '../data/school';
export interface Mark { x: number; z: number; kind: 'job' | 'side' | 'car' | 'mate' | 'police' | 'flag' | 'goal' | 'shop' | 'stop'; label?: string; /** Kept at the rim of the small map when it is farther off. */ keep?: boolean; }
type P2 = [number, number];
const [X0, Z0, X1, Z1] = AREA, S = 2.5, INK: Record<Mark['kind'], string> = { job: '#ffc65c', side: '#7fd1c0', car: '#e0913a', mate: '#a9dcae', police: '#6ba4ff', flag: '#ff7f6b', goal: '#ffc65c', shop: '#c9b98f', stop: '#58b27a' };
/** Names put on the big map by hand, where the places are. */
const PLACES: [string, number, number, number?][] = [['Coolidge Corner', -70, 44, 1], ['Peg\'s house', 0, -21], ['Carmody\'s yard', 50, 71], ['Brookline High School', -288, 370, 1], ['Gym', -261, 422], ['Pool', -226, 422], ['Cypress Field', -165, 350]];
/** The town, drawn once from the map data, for the map in the menu and the small one in the corner. */
export class Chart {
  private base = document.createElement('canvas'); private n = 0; flag: P2 | null = null; view = { x: -40, z: 0, k: 1 };
  constructor() {
    const c = this.base; c.width = (X1 - X0) * S; c.height = (Z1 - Z0) * S; const g = c.getContext('2d')!; g.setTransform(S, 0, 0, S, -X0 * S, -Z0 * S); g.fillStyle = '#20262e'; g.fillRect(X0, Z0, X1 - X0, Z1 - Z0);
    const poly = (rings: P2[][], fill: string) => { g.beginPath(); for (const r of rings) { r.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); } g.fillStyle = fill; g.fill('evenodd'); }, box = (a: number, b: number, x: number, y: number, fill: string) => { g.fillStyle = fill; g.fillRect(a, b, x - a, y - b); };
    for (const [x0, z0, x1, z1] of CITY.play) box(x0, z0, x1, z1, '#56606b'); for (const k of CITY.blocks) { const tone = k.k === 'block' ? '#323b45' : k.k === 'rail' ? '#3d3a35' : '#48525c'; for (const p of k.all) poly(p, tone); for (const p of k.grass ?? []) poly(p, '#34463a'); }
    box(-34, -41, 34, -4.3, '#323b45'); box(-34, 4.3, 34, 22, '#323b45'); box(-34, -41, 34, -36, '#48525c'); box(-9.6, -36, 9.6, -7, '#34463a'); g.fillStyle = '#56606b'; g.fillRect(-36, -4.3, 72, 8.6);
    g.strokeStyle = '#1b2027'; g.lineWidth = 1.1; g.setLineDash([3, 2]); for (const t of CITY.tracks) { g.beginPath(); t.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); } g.setLineDash([]);
    for (const b of CITY.buildings) poly([b.p], '#6f7a86'); for (const f of STREET.flats) box(f.x[0], f.z[0], f.x[1], f.z[1], '#6f7a86'); const open = '#a98a4a'; box(HOUSE.x[0], HOUSE.z[0], HOUSE.x[1], HOUSE.z[1], open); for (const v of VENUES) { const b = boxOf(v, [-v.w, -v.d, v.w, 0]); box(b[0], b[1], b[2], b[3], open); }
    box(A0, B0, A0 + W, B0 + D, open); for (const b of [GYM, POOL, BRIDGE]) box(b.x0, b.z0, b.x1, b.z1, open); box(YARD_LOT.x[0], YARD_LOT.z[0], YARD_LOT.x[1], YARD_LOT.z[1], '#5d4f35'); for (const s of STOPS) { g.save(); g.translate(s.x, s.z); g.rotate(s.a); box(-12, -1.4, 12, 1.4, '#58b27a'); g.restore(); }
    // Where the town ends.
    g.globalCompositeOperation = 'destination-in'; g.beginPath(); for (const [x0, z0, x1, z1] of CITY.play) g.rect(x0, z0, x1 - x0, z1 - z0); g.fill();
  }
  private dot(g: CanvasRenderingContext2D, m: Mark, x: number, y: number, r: number) { g.fillStyle = INK[m.kind]; g.strokeStyle = '#12161c'; g.lineWidth = 2; g.beginPath(); if (m.kind === 'job' || m.kind === 'goal') { g.moveTo(x, y - r * 1.35); g.lineTo(x + r * 1.2, y); g.lineTo(x, y + r * 1.35); g.lineTo(x - r * 1.2, y); g.closePath(); } else if (m.kind === 'car') g.rect(x - r * .7, y - r, r * 1.4, r * 2); else if (m.kind === 'flag') { g.moveTo(x, y); g.lineTo(x - r, y - r * 2.2); g.lineTo(x + r, y - r * 2.2); g.closePath(); } else g.arc(x, y, r * .85, 0, 7); g.fill(); g.stroke(); }
  private me(g: CanvasRenderingContext2D, x: number, y: number, a: number, r: number) { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -r * 1.3); g.lineTo(r, r); g.lineTo(0, r * .45); g.lineTo(-r, r); g.closePath(); g.fillStyle = '#fff'; g.strokeStyle = '#12161c'; g.lineWidth = 2; g.stroke(); g.fill(); g.restore(); }
  /** The small round one. Up is the way the camera looks. */
  radar(c: HTMLCanvasElement, x: number, z: number, look: number, face: number, marks: Mark[], speed: number) {
    if (this.n++ % 3) return; const R = c.width / 2, k = c.width / (speed > 4 ? 170 : 110), g = c.getContext('2d')!; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.save(); g.beginPath(); g.arc(R, R, R - 3, 0, 7); g.clip(); g.fillStyle = '#171c23'; g.fillRect(0, 0, c.width, c.height);
    g.translate(R, R); g.rotate(look + Math.PI); g.scale(k / S, k / S); g.drawImage(this.base, (X0 - x) * S, (Z0 - z) * S); g.restore(); g.beginPath(); g.arc(R, R, R - 3, 0, 7); g.strokeStyle = '#f2eee4'; g.lineWidth = 3; g.stroke();
    const s = Math.sin(look + Math.PI), q = Math.cos(look + Math.PI), all = this.flag ? [...marks, { x: this.flag[0], z: this.flag[1], kind: 'flag', keep: true } as Mark] : marks; for (const m of all) { const a = (m.x - x) * k, b = (m.z - z) * k; let u = a * q - b * s, v = a * s + b * q; const d = Math.hypot(u, v), max = R - 14; if (d > max) { if (!m.keep) continue; u *= max / d; v *= max / d; } this.dot(g, m, R + u, R + v, m.keep ? 9 : 7); }
    this.me(g, R, R, look - face, 10); const n = [R + s * (R - 14), R - q * (R - 14)]; g.font = '700 17px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 4; g.strokeStyle = '#12161c'; g.strokeText('N', n[0], n[1]); g.fillStyle = '#f2eee4'; g.fillText('N', n[0], n[1]);
  }
  /** The big one, north up. */
  big(c: HTMLCanvasElement, x: number, z: number, face: number, marks: Mark[]) {
    const r = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); } const g = c.getContext('2d')!, v = this.view, k = this.scale(w, h) * v.k; g.setTransform(r, 0, 0, r, 0, 0); g.fillStyle = '#171c23'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; const at = (X: number, Z: number): P2 => [w / 2 + (X - v.x) * k, h / 2 + (Z - v.z) * k];
    const o = at(X0, Z0); g.drawImage(this.base, o[0], o[1], (X1 - X0) * k, (Z1 - Z0) * k); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; const boxes: [number, number, number, number][] = [], text = (t: string, X: number, Z: number, size: number, tone: string, turn = 0) => { const p = at(X, Z), l = t.length * size * .28, a = l * Math.abs(Math.cos(turn)) + size * .5, b = l * Math.abs(Math.sin(turn)) + size * .6; if (boxes.some(q => p[0] - a < q[2] && p[0] + a > q[0] && p[1] - b < q[3] && p[1] + b > q[1])) return; boxes.push([p[0] - a, p[1] - b, p[0] + a, p[1] + b]); g.save(); g.translate(...p); g.rotate(turn); g.font = `600 ${size}px "Avenir Next","Segoe UI",system-ui,sans-serif`; g.lineWidth = 4; g.strokeStyle = 'rgba(18,22,28,.85)'; g.strokeText(t, 0, 0); g.fillStyle = tone; g.fillText(t, 0, 0); g.restore(); };
    for (const m of marks) { const p = at(m.x, m.z); this.dot(g, m, p[0], p[1], 8); if (m.label && (m.kind === 'job' || m.kind === 'side' || k > 1.5)) text(m.label, m.x, m.z + 17 / k, 13, INK[m.kind]); } if (this.flag) { const p = at(...this.flag); this.dot(g, { x: 0, z: 0, kind: 'flag' }, p[0], p[1], 9); } this.me(g, ...at(x, z), Math.PI - face, 11);
    for (const [t, X, Z, big] of PLACES) if (big || k > 1.5) text(t, X, Z, big ? 16 : 13, '#ffe3a6'); const spots: P2[] = []; if (k > 1.5) { for (const v2 of VENUES) { const p = boxOf(v2, [-v2.w, -v2.d, v2.w, 0]); spots.push([(p[0] + p[2]) / 2, (p[1] + p[3]) / 2]); if (v2.id !== 'film') text(v2.name.split(',')[0], spots.at(-1)![0], spots.at(-1)![1], 12, '#ffe3a6'); } for (const s of STOPS) if (s.side > 0 || k > 3) text(s.name + ' stop', s.x, s.z + 6 / k * 3, 12, '#8fdcab'); }
    const named = new Set<string>(); for (const s of CITY.roads) { if (named.has(s.n) || k < .9) continue; let L = 0, best = 0, a: P2 = s.p[0], b: P2 = s.p[1]; for (let i = 1; i < s.p.length; i++) { const l = Math.hypot(s.p[i][0] - s.p[i - 1][0], s.p[i][1] - s.p[i - 1][1]), mid = Math.abs(i / s.p.length - .5) < .3 ? 1.5 : 1; L += l; if (l * mid > best && CITY.play.some(q => s.p[i][0] > q[0] && s.p[i][0] < q[2] && s.p[i][1] > q[1] && s.p[i][1] < q[3])) { best = l * mid; a = s.p[i - 1]; b = s.p[i]; } } if (!best || L * k < 90) continue; named.add(s.n); let t = Math.atan2(b[1] - a[1], b[0] - a[0]); if (t > Math.PI / 2) t -= Math.PI; if (t < -Math.PI / 2) t += Math.PI; text(s.n, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 12, '#e4e7ea', t); }
  }
  private scale(w: number, h: number) { return Math.min(w / 340, h / 280); }
  /** Where in town a point on the big map is. */
  from(c: HTMLCanvasElement, px: number, py: number): P2 { const k = this.scale(c.clientWidth, c.clientHeight) * this.view.k; return [this.view.x + (px - c.clientWidth / 2) / k, this.view.z + (py - c.clientHeight / 2) / k]; }
  zoom(c: HTMLCanvasElement, by: number, px = c.clientWidth / 2, py = c.clientHeight / 2) { const a = this.from(c, px, py); this.view.k = Math.max(.42, Math.min(5, this.view.k * by)); const b = this.from(c, px, py); this.move(a[0] - b[0], a[1] - b[1]); }
  move(dx: number, dz: number) { const v = this.view; v.x = Math.max(X0, Math.min(X1, v.x + dx)); v.z = Math.max(Z0, Math.min(Z1, v.z + dz)); }
  pan(c: HTMLCanvasElement, px: number, py: number) { const k = this.scale(c.clientWidth, c.clientHeight) * this.view.k; this.move(-px / k, -py / k); }
  place(x: number, z: number) { this.flag = this.flag && Math.hypot(this.flag[0] - x, this.flag[1] - z) < 12 / this.view.k ? null : [x, z]; }
}
