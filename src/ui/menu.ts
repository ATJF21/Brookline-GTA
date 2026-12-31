import credits from '../../CREDITS.md?raw';
import { keepSettings, settings, type Settings } from '../core/settings';
import { store } from '../core/save';
import { Chart, type Mark } from './map';
type Page = 'map' | 'jobs' | 'games' | 'settings' | 'keys' | 'credits';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T, el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', cls = '') => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
const KEYS: [string, string][] = [['Mouse', 'Look around'], ['W A S D', 'Move. Hold Shift to run'], ['Space', 'Jump, vault, climb, grab a pipe'], ['C, Z', 'Crouch, crawl'], ['E', 'Use what you are looking at, or talk. Hold it for more choices'], ['Talking', 'Wheel or number keys pick what to say. Q walks away'], ['F, Q', 'Use what you are holding, put it down'], ['Click', 'Swing it. Right click throws it'], ['Empty hands', 'Click to punch, hold to hit hard. Right click blocks, and Space dodges. R grabs, F shoves'], ['A gun', 'Right click aims, click fires, R reloads, X puts it away'], ['Driving', 'E gets in and out. W A S D, Space for the handbrake, H for the horn, F for a hook or a plow'], ['T', 'Change between Nell and Dez'], ['Tab', 'Pockets and clothes. Number keys take something out'], ['M', 'Map. Click on it to set a flag'], ['Esc', 'Pause'], ['F3, `', 'Frame meter, debug menu']];
const TITLES: Record<Page, string> = { map: 'Map', jobs: 'Missions', games: 'Saved games', settings: 'Settings', keys: 'Controls', credits: 'Credits' };
export interface Todo { now: string; quit: () => void; again: () => void; list: { name: string; about?: string; items: { name: string; about: string; at?: [number, number]; ticks: [boolean, string][] }[]; ticks?: [boolean, string][] }[] }
/** The menu: before the game, and whenever it is paused. */
export class Menu {
  chart = new Chart(); page: Page | null = null; /** Set by the game. */ changed: () => void = () => {}; marks: () => Mark[] = () => []; me: () => { x: number; z: number; face: number } = () => ({ x: 0, z: 0, face: 0 }); news: () => string = () => ''; private sure = 0; playing = false;
  constructor() {
    for (const b of document.querySelectorAll<HTMLButtonElement>('#menu [data-page]')) b.onclick = () => this.show(this.page === b.dataset.page ? null : b.dataset.page as Page);
    const c = $<HTMLCanvasElement>('chart'); let from: [number, number] | null = null, moved = 0; const at = (e: MouseEvent): [number, number] => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    c.onpointerdown = e => { from = at(e); moved = 0; c.setPointerCapture(e.pointerId); }; c.onpointermove = e => { if (!from) return; const p = at(e); moved += Math.hypot(p[0] - from[0], p[1] - from[1]); this.chart.pan(c, p[0] - from[0], p[1] - from[1]); from = p; this.drawMap(); };
    c.onpointerup = e => { if (from && moved < 5) { this.chart.place(...this.chart.from(c, ...at(e))); this.drawMap(); } from = null; }; c.addEventListener('wheel', e => { e.preventDefault(); this.chart.zoom(c, Math.exp(-e.deltaY * .0016), ...at(e)); this.drawMap(); }, { passive: false }); addEventListener('resize', () => { if (this.page === 'map') this.drawMap(); });
    $('nearer').onclick = () => { this.chart.zoom(c, 1.5); this.drawMap(); }; $('farther').onclick = () => { this.chart.zoom(c, 1 / 1.5); this.drawMap(); };
  }
  drawMap() { const m = this.me(); this.chart.big($<HTMLCanvasElement>('chart'), m.x, m.z, m.face, this.marks()); }
  show(p: Page | null) {
    this.page = p; const s = $('sheet'); s.hidden = !p; $('start').classList.toggle('wide', !!p); for (const b of document.querySelectorAll<HTMLButtonElement>('#menu [data-page]')) b.setAttribute('aria-expanded', String(b.dataset.page === p)); if (!p) return; $('sheet-title').textContent = TITLES[p]; $('mapbox').hidden = p !== 'map'; const b = $('sheet-body'); b.hidden = p === 'map'; b.replaceChildren(); b.scrollTop = 0;
    if (p === 'map') { const m = this.me(); this.chart.view = { x: m.x, z: m.z, k: 1.6 }; this.drawMap(); $('news').textContent = this.news(); } else if (p === 'games') this.games(b); else if (p === 'jobs') this.jobs(b); else if (p === 'settings') this.settings(b); else if (p === 'keys') { const d = el('dl'); for (const [k, t] of KEYS) d.append(el('dt', k), el('dd', t)); b.append(d); } else this.credits(b);
  }
  /** Set by the game: everything there is to do, and how far along it is. */ todo: () => Todo = () => ({ now: '', list: [], quit: () => {}, again: () => {} });
  private jobs(b: HTMLElement) {
    const T = this.todo(), ticks = (l: [boolean, string][]) => { const u = el('ul', '', 'jobs'); for (const [d, t] of l) u.append(el('li', d ? t + ', done' : t, d ? 'done' : '')); b.append(u); };
    if (T.now) { const row = el('div', '', 'game'), say = el('div'), go = el('button', 'Leave this mission', 'plain'), again = el('button', 'Restart this part', 'plain'); again.onclick = () => { this.show(null); this.play(); T.again(); }; say.append(el('b', T.now), el('span', 'Being played now. If you leave, the town goes back to how it was before.')); go.onclick = () => { this.show(null); this.play(); T.quit(); }; row.append(say, again, go); b.append(row); }
    for (const s of T.list) {
      b.append(el('h3', s.name)); if (s.about) b.append(el('p', s.about));
      for (const i of s.items) { const row = el('div', '', 'game'), say = el('div'), at = i.at; say.append(el('b', i.name), el('span', i.about)); row.append(say); if (at) { const go = el('button', 'Show on the map', 'plain'); go.onclick = () => { this.chart.flag = [...at]; this.show('map'); this.chart.view = { x: at[0], z: at[1], k: 1.6 }; this.drawMap(); }; row.append(go); } b.append(row); if (i.ticks.length) ticks(i.ticks); }
      if (s.ticks?.length) ticks(s.ticks);
    }
  }
  private games(b: HTMLElement) {
    b.append(el('p', 'Every game saves itself as you play. There is room for three.')); if (!store.works) b.append(el('p', 'This page is not allowed to keep anything, so your game lasts until you close it.')); if (store.works && store.failing) b.append(el('p', 'This game is not being saved right now. Either the browser has no room left, or an older game in this place could not be read or copied, and it has not been touched. Start over on another game below, or make room in the browser.', 'warn')); this.sure = 0;
    for (const g of store.list()) {
      const row = el('div', '', 'game'), here = g.n === store.slot, a = g.about, about = el('div'); about.append(el('b', `Game ${g.n}${here ? ', this one' : ''}`), el('span', !g.used ? 'Empty' : a ? `${a.day}, ${a.clock}. Playing ${a.lead}, $${a.cash}, ${a.done} of 5 missions done. ${new Date(a.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}` : 'From an earlier version of the game')); row.append(about);
      const go = el('button', g.used ? here ? 'Play' : 'Load' : 'Start a new game'), wipe = el('button', 'Start over', 'plain'); go.onclick = () => { if (here && (g.used || !this.playing)) { this.play(); return; } this.leave(g.n); }; row.append(go);
      if (g.used) { row.append(wipe); wipe.onclick = () => { if (this.sure !== g.n) { this.sure = g.n; wipe.textContent = `Erase game ${g.n} and start over?`; return; } store.clear(g.n); this.leave(g.n); }; } b.append(row);
      store.shelf(g.n).forEach((s, i, all) => { const r = el('div', '', 'game'), t = el('div'), out = el('button', 'Save it to a file', 'plain'); t.append(el('b', `An older game ${g.n}${all.length > 1 ? `, copy ${i + 1}` : ''}`), el('span', 'It could not be opened, so it was put aside. Nothing in it has been changed.')); out.onclick = () => { const a = el('a'); a.href = URL.createObjectURL(new Blob([s], { type: 'application/json' })); a.download = `overnight-ban-game-${g.n}-old.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }; r.append(t, out); b.append(r); });
    }
  }
  /** Set by the game: go on playing, and open another game. */ play: () => void = () => {}; leave: (n: number) => void = () => {};
  private settings(b: HTMLElement) {
    const S = settings as unknown as Record<string, unknown>, set = (k: keyof Settings, v: unknown) => { S[k] = v; keepSettings(); this.changed(); };
    const slide = (k: keyof Settings, name: string, lo: number, hi: number, step: number, say: (v: number) => string) => { const l = el('label', '', 'set'), i = el('input'), o = el('output', say(S[k] as number)); i.type = 'range'; i.min = String(lo); i.max = String(hi); i.step = String(step); i.value = String(S[k]); i.id = 'set-' + k; i.oninput = () => { o.textContent = say(+i.value); set(k, +i.value); }; l.append(el('span', name), i, o); return l; };
    const tick = (k: keyof Settings, name: string) => { const l = el('label', '', 'set'), i = el('input'); i.type = 'checkbox'; i.checked = !!S[k]; i.id = 'set-' + k; i.onchange = () => set(k, i.checked); l.append(el('span', name), i); return l; }, pc = (v: number) => `${Math.round(v * 100)}%`;
    const pick = el('label', '', 'set'), s = el('select'); s.id = 'set-sharp'; for (const [v, t] of [['auto', 'Automatic'], ['high', 'Always sharp'], ['fast', 'Always fast']]) { const o = el('option', t); o.value = v; s.append(o); } s.value = settings.sharp; s.onchange = () => set('sharp', s.value); pick.append(el('span', 'Picture'), s);
    b.append(el('h3', 'Sound'), slide('volume', 'Everything', 0, 1, .05, pc), slide('music', 'Music', 0, 1, .05, pc), slide('air', 'Street and weather', 0, 1, .05, pc), slide('effects', 'Things and footsteps', 0, 1, .05, pc), slide('voices', 'Recorded voices', 0, 1, .05, pc), el('h3', 'Camera'), slide('mouse', 'Mouse speed', .2, 3, .05, pc), tick('invert', 'Push the mouse forward to look down'), slide('fov', 'Field of view', 50, 85, 1, v => `${v}°`), pick, el('h3', 'On the screen'), tick('subtitles', 'Show what people around you say'), tick('radar', 'Small map in the corner'));
  }
  /** Straight from CREDITS.md, so it can never fall behind. */
  private credits(b: HTMLElement) {
    const line = (into: HTMLElement, t: string) => { for (const [i, p] of t.replace(/\*\*/g, '').split('`').entries()) into.append(i % 2 ? el('code', p) : p); return into; }; let table: HTMLTableElement | null = null;
    for (const t of credits.split('\n')) { if (t.startsWith('|')) { if (/^\|[-| ]+\|$/.test(t)) continue; const head = !table; if (!table) { table = el('table'); const box = el('div', '', 'scroll'); box.append(table); b.append(box); } const r = table.insertRow(); for (const c of t.slice(1, -1).split('|')) { const d = el(head ? 'th' : 'td'); line(d, c.trim()); r.append(d); } continue; } table = null; if (t.startsWith('# ') || !t.trim()) continue; b.append(line(t.startsWith('#') ? el('h3') : el('p'), t.replace(/^#+ |^- /, ''))); }
  }
}
