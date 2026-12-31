import * as THREE from 'three';
import type { Player } from '../player/player';
import type { View } from '../things/interact';
import type { Hands } from '../things/things';
import type { People } from '../people/people';
import { TEXTS } from '../data/things';
import type { Law } from '../law/law';
import type { Lookouts } from '../law/lookouts';
import { BAND, type Pick } from '../law/pick';
import { Officer } from '../law/police';
import { Outfit } from '../player/wardrobe';
import { settings } from '../core/settings';
import type { Guns } from '../people/guns';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T, key = (x: string, t: string) => `<span><kbd>${x}</kbd>${t}</span>`;
export class Hud {
  paused = true; private cache = new Map<string, string>(); private statsOn = false; private timer = 0; private n = 0; private locked = false; private v = new THREE.Vector3(); reading = false; photoSoon = false; private snap = 0; onPause: () => void = () => {};
  loading(what: string, f: number) { $('load').textContent = what; $('bar').style.width = f * 100 + '%'; }
  hide() { $('start').hidden = true; $('left').hidden = false; this.paused = false; this.begun = true; }
  /** Only touches the page when the text changes. */
  private put(id: string, html: string | null) { if (this.cache.get(id) === (html ?? '')) return; this.cache.set(id, html ?? ''); const e = $(id); e.hidden = !html; if (html) e.innerHTML = html; }
  /** The kinds of day there are, and today's. */
  seasons(names: string[], now: () => number, pick: (i: number) => void) { const s = $<HTMLSelectElement>('season'); names.forEach((n, i) => { const o = document.createElement('option'); o.value = String(i); o.textContent = n; s.append(o); }); s.onchange = () => pick(+s.value); this.today = () => { if (document.activeElement !== s) s.value = String(now()); }; }
  private today = () => {};
  ready(play: () => void, go: (id: string) => void, places: string[][], kinds: string[][], make: (k: string) => void, time: (h: number) => void, saved: boolean, crowd: People, wanted: (n: number) => void, ring: () => void) {
    for (let i = 0; i < 6; i++) { const x = document.createElement('button'); x.textContent = String(i); x.setAttribute('aria-label', `Wanted level ${i}`); x.onclick = () => wanted(i); $('level').append(x); } $('ring').onclick = ring;
    for (const p of crowd.people) { if (crowd.cast.has(p.id)) continue; const x = document.createElement('option'); x.value = p.id; x.textContent = p.spec.name; $('who').append(x); } const who = () => crowd.people.find(p => p.id === $<HTMLSelectElement>('who').value)!; $('bring').onclick = () => { const b = crowd.player.body, f = b.forward, q = who(); if (q.away) q.arrive([0, 0]); q.f.place(b.pos.x + f.x * 1.6, b.pos.y + .1, b.pos.z + f.z * 1.6, b.yaw + Math.PI); }; $('calm').onclick = () => who().calmDown(); $('anger').onclick = () => who().provoke(crowd.player); $('likes').oninput = () => { who().heart.like = +$<HTMLInputElement>('likes').value; }; $('goto').onclick = () => { const q = who(), b = q.body, f = b.forward; if (!q.away) crowd.player.place(b.pos.x + f.x * 1.7, b.pos.y + .1, b.pos.z + f.z * 1.7, b.yaw + Math.PI); }; this.crowd = crowd;
    const b = $<HTMLButtonElement>('play'); $('loading').hidden = true; $('nav').hidden = false; if (saved) b.textContent = 'Continue'; b.onclick = () => { this.hide(); play(); }; b.focus();
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && $('debug').hidden && this.locked && !this.paused) this.pause(); this.locked = !!document.pointerLockElement; });
    addEventListener('keydown', e => { if (e.code === 'Escape' && !this.paused && !document.pointerLockElement) this.pause(); else if (this.paused && this.begun && $('booth').hidden && (e.code === 'Escape' || e.code === 'KeyM')) { /* So that the same key press does not open it again. */ e.stopImmediatePropagation(); this.back(e.code); } });
    for (const [id, name] of places) { const x = document.createElement('button'); x.textContent = name; x.onclick = () => { go(id); this.toggleDebug(); play(); }; $('places').append(x); }
    for (const [id, name] of kinds) { const x = document.createElement('option'); x.value = id; x.textContent = name; $('kind').append(x); } $('make').onclick = () => make($<HTMLSelectElement>('kind').value); $('time').oninput = () => time(+$<HTMLInputElement>('time').value);
  }
  /** Set by the game: Escape or M while the menu is up. */ back: (code: string) => void = () => {}; private begun = false;
  pause() { this.paused = true; if (document.pointerLockElement) document.exitPointerLock(); $('start').hidden = false; $('play').textContent = 'Resume'; $('play').focus(); this.onPause(); }
  toggleDebug() { const d = $('debug'); d.hidden = !d.hidden; if (!d.hidden && document.pointerLockElement) document.exitPointerLock(); }
  /** In a car or on a trolley. */ riding = false;
  get debugOpen() { return !$('debug').hidden; }
  toggleStats() { this.statsOn = !this.statsOn; $('stats').hidden = !this.statsOn; }
  get pocketsOpen() { return !!$('pockets').dataset.open; }
  togglePockets() { $('pockets').dataset.open = $('pockets').dataset.open ? '' : '1'; }
  private climb(m: string) { return `<div class="row">${m === 'hang' ? key('W', 'Climb up') + key('A</kbd><kbd>D', 'Move along') + key('S', 'Let go') : key('W', 'Up') + key('S', 'Down') + key('Space', 'Jump off') + key('C', 'Let go')}</div>`; }
  frame(p: Player, v: View | null, H: Hands, use: string | null, cam: THREE.Camera, clock: string, hour: number) {
    let s: string | null = null; if (p.mode === 'hang' || p.mode === 'pole') s = this.climb(p.mode); else if (v?.list) s = `<b>${v.name}</b>` + v.list.map((l, i) => `<div class="pick${i === v.pick ? ' on' : ''}">${i + 1}&ensp;${l}</div>`).join(''); else if (v) s = (v.name ? `<b>${v.name}</b>` : '') + `<div class="row">${key('E', v.main)}${v.more ? '<span style="opacity:.75">hold for more</span>' : ''}${p.mode === 'sit' && !this.riding ? key('W', 'Get up') : ''}</div>`; else if (p.mode === 'sit') s = `<div class="row">${key('W', this.hidden ? 'Climb out' : 'Get up')}</div>`; this.put('prompt', this.reading ? null : s);
    const d = $('dot'); if (v?.at && !v.list && p.mode === 'ground') { this.v.copy(v.at).project(cam); d.hidden = this.v.z > 1; d.style.transform = `translate(${((this.v.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - this.v.y) / 2 * innerHeight).toFixed(1)}px)`; } else d.hidden = true;
    const h = H.held, big = h?.item?.size === 'big'; this.put('held', h?.item?.gun ? `<b>${h.name}</b><div class="ammo"><b>${h.left}</b> / ${this.spare}</div>${key('Right click', 'Aim')}${key('Click', 'Fire')}${key('R', 'Reload')}${h.item!.size === 'pocket' ? key('X', 'Pocket') : key('Q', 'Put down')}` : h ? `<b>${h.name}</b>${use ? key('F', use) : ''}${big ? '' : key('Click', 'Swing')}${key('Right click', 'Throw')}${key('Q', 'Put down')}${h.item!.size === 'pocket' ? key('X', 'Pocket') : ''}` : null);
    this.put('pockets', $('pockets').dataset.open ? `<b>Pockets</b> &ensp; $${H.cash}<ol>${H.pockets.map((i, n) => `<li>${key(String(n + 1), i.name)}</li>`).join('') || '<li>Empty</li>'}</ol>${this.worn}${this.folks()}` : null); if (this.cache.get('clock') !== clock) { this.cache.set('clock', clock); $('clock').textContent = `${clock}${H.cash ? `   $${H.cash}` : ''}`; } if (this.debugOpen && document.activeElement !== $('time')) { $<HTMLInputElement>('time').value = String(hour); } if (this.debugOpen) { $('hour').textContent = clock; this.today(); }
    const st = $('stam'); st.hidden = p.stamina > .995; if (!st.hidden) { (st.firstElementChild as HTMLElement).style.width = p.stamina * 100 + '%'; st.style.opacity = p.tired ? '.5' : '1'; }
  }
  /** The keys for whatever she is riding in. */ keys: [string, string][] | null = null; private crowd: People | null = null; private hint = 0; /** In the middle of a quiet job: no fists on the screen. */ calm = false;
  /** Health, what people say, and the fighting keys while somebody is close. */
  fight(P: People, yaw: number) {
    const f = P.player, hurt = f.health < 99.5, l = P.line; const h = $('hp'); if (h.hidden === hurt) h.hidden = !hurt; if (hurt) { (h.firstElementChild as HTMLElement).style.width = f.health + '%'; } this.put('say', l && !P.talk.on && settings.subtitles ? `${l.who ? `<b></b>` : ''}<span></span>` : null); if (l && !P.talk.on && settings.subtitles) { const e = $('say'); if (l.who) e.firstElementChild!.textContent = l.who; const t = e.lastElementChild!; if (t.textContent !== l.text) t.textContent = l.text; }
    const near = !P.talk.on && P.idle && !f.down && f.body.mode === 'ground' && P.people.some(p => p !== P.partner && p.f.dist(f) < 3.2 && Math.abs(p.body.pos.y - f.body.pos.y) < 1.2); this.hint = near && !this.calm ? 1.2 : Math.max(0, this.hint - 1 / 60); void yaw;
    this.put('moves', this.keys ? this.keys.map(k => key(k[0], k[1])).join('') : f.heldBy ? key('Space', 'Break free') : f.holds ? (f.drags ? key('W A S D', 'Drag') + key('R', 'Heave') + key('Q', 'Let go') : key('Click', 'Hit') + key('R', 'Throw') + key('F', 'Shove away') + key('Q', 'Let go')) : f.guard ? key('Space', 'Dodge') : this.hint > 0 && P.idle && !f.down ? key('Click', 'Punch. Hold to hit hard') + key('Right click', 'Hold to block') + key('R', 'Grab') + key('F', 'Shove') : null);
    if (this.crowd && this.debugOpen) { const q = this.crowd.people.find(p => p.id === $<HTMLSelectElement>('who').value)!; $('mood').textContent = `${q.mood}, health ${q.f.health.toFixed(0)} of ${q.f.max}, anger ${(q.anger * 100).toFixed(0)}, fear ${(q.fear * 100).toFixed(0)}. ${q.heart.opinion[0].toUpperCase() + q.heart.opinion.slice(1)} (${q.heart.like.toFixed(0)}). Remembers ${q.heart.memories.length ? q.heart.memories.map(m => `${m.what} ${m.who}${m.from ? ' from ' + m.from : ''}`).join(', ') : 'nothing'}.`; if (document.activeElement !== $('likes')) $<HTMLInputElement>('likes').value = String(q.heart.like); }
  }
  private spare = 0;
  /** The cross in the middle, and what is wrong with you. */
  gun(g: Guns) { this.spare = g.spare; const c = $('cross'), on = g.up > .5 && !!g.spec; if (c.hidden === on) c.hidden = !on; if (on) c.className = g.target ? 'on' : ''; const f = g['people'].player; this.put('wounds', f.dead ? null : [f.bleed > 0 ? 'Bleeding' : '', f.hurtLeg > 0 ? 'Bad leg' : '', f.hurtArm > 0 ? 'Bad arm' : ''].filter(Boolean).join(', ') || null); }
  /** The conversation. */
  talk(P: People) {
    const T = P.talk; this.known = P; if (!T.on) { this.put('talk', null); return; }
    this.put('talk', `<b>${T.title}</b><small>${T.about}</small><p>${T.text}</p>${T.choices.length ? `<ol>${T.choices.map((c, i) => `<li class="${i === T.pick ? 'on' : ''}"><kbd>${i + 1}</kbd>${c.label}</li>`).join('')}</ol><div class="row">${key('Wheel', 'Choose') + key('E', 'Say it') + key('Q', 'Leave')}</div>` : ''}`);
  }
  private known: People | null = null;
  /** Everybody she has met, and how they feel about her. */
  private folks() { const L = (this.known?.people ?? []).filter(p => p.met && !p.duty && !p.stranger).sort((a, b) => Math.abs(b.heart.like) - Math.abs(a.heart.like)).slice(0, 8); return L.length ? `<div class="folks"><b>People you know</b>${L.map(p => `<div>${p.spec.name} ${p.heart.opinion}</div>`).join('')}</div>` : ''; }
  private worn = ''; private tags: HTMLElement[] = []; private look = 0; private clear = new Map<string, boolean>(); hidden = false;
  /** Who is after her, how close they are, and who has noticed what. */
  law(L: Law, P: People, W: Lookouts, k: Pick | null, hiding: boolean, cam: THREE.Camera, bell: string, dress: Outfit) {
    this.hidden = hiding; const coat = dress.on('coat'), cap = dress.on('cap'); this.worn = `<div class="worn">Wearing ${coat ? coat.name.toLowerCase() : 'a light shirt'}${cap ? ' and ' + cap.name.toLowerCase() : ''}</div>${coat ? key('G', 'Take off the ' + (coat.placed.kind === 'coat' ? 'overcoat' : 'jacket')) : ''}${cap ? key('H', 'Take off the cap') : ''}`;
    const n = L.level, seen = n > 0 && L.cold < 1 && P.officers.some(o => !o.away && o.sees), what = !n ? null : P.officers.some(o => o.f.holds === P.player) ? 'They have hold of you' : seen ? 'They see you' : L.onScene ? (hiding ? 'Hidden. They are looking' : 'They are looking for you') : 'Police are on the way'; this.put('wanted', n ? `<div class="lamps" aria-label="Wanted level ${n} of 5">${[1, 2, 3, 4, 5].map(i => `<i${i <= n ? ' class="on"' : ''}></i>`).join('')}</div><b>${what}</b>${L.look && !seen ? `<span>${L.known ? 'Looking for' : 'Still looking for'}: ${Outfit.say(L.look)}</span>` : ''}<div class="lose"><i></i></div>` : null); if (n) ($('wanted').lastElementChild!.firstElementChild as HTMLElement).style.transform = `scaleX(${Math.min(1, L.cold / L.limit).toFixed(3)})`;
    const risky = !!L.place || n > 0 || k !== null; const s = $('senses'); if (s.hidden === risky) s.hidden = !risky; if (risky) { $('heard').style.transform = `scaleX(${L.noise.toFixed(2)})`; $('seen').style.transform = `scaleX(${L.seen.toFixed(2)})`; }
    this.put('alarm', bell === 'entry' ? 'The alarm is counting down' : bell === 'ringing' ? 'The alarm is ringing' : null);
    // The lock, pin by pin.
    if (!k) this.put('lock', null); else { this.put('lock', `<b>Picking the lock</b><div class="pins">${k.pins.map(p => `<div class="pin"><s style="bottom:${(p.goal - BAND) * 100}%;height:${BAND * 200}%"></s><i></i></div>`).join('')}</div><div class="row">${key('Click', 'Hold to lift, let go in the gap')}${key('E', 'Stop')}</div>`); const e = $('lock'); e.style.translate = `${Math.sin(performance.now() * .09) * k.shake * 5}px 0`; e.querySelectorAll<HTMLElement>('.pin').forEach((x, i) => { const p = k.pins[i]; x.className = 'pin' + (p.set ? ' set' : i === k.at ? ' now' : ''); (x.lastElementChild as HTMLElement).style.height = Math.min(1, p.y) * 100 + '%'; }); }
    // Small tags over whoever has noticed something.
    const show: { id: string; at: THREE.Vector3; text: string; hot: boolean }[] = []; for (const p of P.here) { if (p.f.down) continue; const m = p.watch.mode, t = p instanceof Officer ? (p.sees && n ? 'Sees you' : p.job === 'searching' || p.job === 'going' ? 'Searching' : null) : m === 'calling' ? 'Calling the police' : m === 'checking' ? 'Heard something' : m === 'warning' ? 'Sees you' : p.watch.sees && (L.place || n) ? 'Sees you' : null; if (t) show.push({ id: p.id, at: p.f.chest.setY(p.body.pos.y + 2.05), text: t, hot: t === 'Calling the police' || t === 'Sees you' }); }
    if (P.dog.mind === 'growling' || P.dog.mind === 'barking') show.push({ id: 'chowder', at: P.dog.pos.clone().setY(P.dog.pos.y + .85), text: P.dog.mind === 'growling' ? 'Growling' : 'Barking', hot: P.dog.mind === 'barking' }); for (const w of W.posts) if (w.up > 0) show.push({ id: 'w' + w.n, at: w.eye.clone().setY(w.eye.y + .95), text: w.phone ? 'Calling the police' : w.sees && w.notice > .3 ? 'Sees you' : 'At the window', hot: !!w.phone });
    show.push(...this.extra); if (++this.look % 12 === 0) for (const t of show) this.clear.set(t.id, L.spotClear(cam.position, t.at)); let i = 0; for (const t of show) { if (!this.clear.get(t.id) || t.at.distanceTo(cam.position) > 45) continue; this.v.copy(t.at).project(cam); if (this.v.z > 1 || Math.abs(this.v.x) > 1.02 || Math.abs(this.v.y) > 1.02) continue; const e = this.tags[i] ??= $('tags').appendChild(document.createElement('div')); i++; if (e.textContent !== t.text) e.textContent = t.text; e.className = t.hot ? 'hot' : ''; e.hidden = false; e.style.transform = `translate(${((this.v.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - this.v.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)`; } for (; i < this.tags.length; i++) this.tags[i].hidden = true;
  }
  /** Tags put up by a mission. */ extra: { id: string; at: THREE.Vector3; text: string; hot: boolean }[] = [];
  /** What the mission wants, and how it is going. */
  job(j: { title: string; goal: string; tip: string; bar: { label: string; v: number; hot: boolean } | null; time: string } | null) { this.put('job', j ? `<b>${j.title}</b><p>${j.goal}</p>${j.tip ? `<small>${j.tip}</small>` : ''}${j.bar ? `<div class="bar${j.bar.hot ? ' hot' : ''}"><span>${j.bar.label}</span><u><i></i></u></div>` : ''}${j.time ? `<div class="clock">${j.time}</div>` : ''}` : null); if (j?.bar) ($('job').querySelector('i') as HTMLElement).style.transform = `scaleX(${Math.min(1, j.bar.v).toFixed(2)})`; }
  /** A card over everything, to read and answer. */
  card(c: { title: string; lines: string[]; list?: [boolean, string][]; offer?: boolean; keys: [string, string][] } | null) { this.put('card', c ? `<div><h2>${c.title}</h2>${c.lines.map(l => `<p>${l}</p>`).join('')}${c.list?.length ? `<ul${c.offer ? ' class="offer"' : ''}>${c.list.map(([on, t]) => `<li class="${on ? 'on' : ''}">${t}</li>`).join('')}</ul>` : ''}<div class="row">${c.keys.map(k => key(...k)).join('')}</div></div>` : null); }
  read(id: string) { const t = TEXTS[id]; this.reading = true; const e = $('page'); e.innerHTML = ''; const h = document.createElement('h2'); h.textContent = t.title; const s = document.createElement('small'); s.textContent = 'E to close'; e.append(h, t.body, s); e.hidden = false; }
  shut() { this.reading = false; $('page').hidden = true; }
  photo(url: string) { ($('photo').firstElementChild as HTMLImageElement).src = url; $('photo').hidden = false; const f = $('flash'); f.style.transition = 'none'; f.style.opacity = '.9'; void f.offsetWidth; f.style.transition = ''; f.style.opacity = '0'; clearTimeout(this.snap); this.snap = window.setTimeout(() => { $('photo').hidden = true; }, 4500); }
  /** Fade out, do something, fade back in. */
  black(text: string, then: () => void, stay = 700) { const b = $('black'); b.textContent = text; b.style.opacity = '1'; setTimeout(() => { then(); setTimeout(() => { b.style.opacity = '0'; }, stay); }, 750); }
  /** A quick dip to black, for changing over. */
  blink(then: () => void) { const b = $('black'); b.textContent = ''; b.style.transition = 'opacity .14s'; b.style.opacity = '1'; setTimeout(() => { then(); b.style.opacity = '0'; setTimeout(() => { b.style.transition = ''; }, 200); }, 170); }
  lead(n: string) { const e = $('lead'); e.textContent = n; }
  note(t: string, secs = 3.5) { const e = $('note'); e.textContent = t; e.hidden = false; clearTimeout(this.timer); this.timer = window.setTimeout(() => { e.hidden = true; }, secs * 1000); }
  stats(f: number[], sim: number, draw: number, calls: number, tris: number, scale: number, p: Player) { if (!this.statsOn || this.n++ % 15) return; const s = [...f].sort((a, b) => a - b), avg = f.reduce((a, b) => a + b, 0) / f.length; $('stats').textContent = `${(1000 / avg).toFixed(0)} fps   ${avg.toFixed(1)} ms average   ${s[Math.floor(s.length * .95)].toFixed(1)} ms slowest 5%\nsimulation ${sim.toFixed(1)} ms   drawing ${draw.toFixed(1)} ms   ${calls} draw calls   ${(tris / 1000).toFixed(0)}k triangles   scale ${scale.toFixed(2)}\n${p.mode} ${p.stance}   ${p.pos.x.toFixed(1)}, ${p.pos.y.toFixed(1)}, ${p.pos.z.toFixed(1)}`; }
}
