import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { G, groups } from '../core/physics';
import { STREET } from '../data/street';
import type { Player } from '../player/player';
import { CITY } from './city';
import type { Nav } from './nav';

type P2 = [number, number];
/** The outlines of every building in town. Most have no way in. */
const SHELLS: P2[][] = [...CITY.buildings.map(b => b.p as P2[]), ...STREET.flats.map(f => [[f.x[0], f.z[0]], [f.x[1], f.z[0]], [f.x[1], f.z[1]], [f.x[0], f.z[1]]] as P2[])];
const within = (h: P2[], x: number, z: number) => { let k = false; for (let i = 0, j = h.length - 1; i < h.length; j = i++) if (h[i][1] > z !== h[j][1] > z && x < (h[j][0] - h[i][0]) * (z - h[i][1]) / (h[j][1] - h[i][1]) + h[i][0]) k = !k; return k; };
/** Inside a building that has no way in? An older game may have been saved there, when a car door could still put her through a wall. Gives the nearest place on the street side. */
export function sealed(player: Player, nav: Nav, world: RAPIER.World, riding: unknown): THREE.Vector3 | null {
  const p = player.pos; if (riding || player.mode !== 'ground' || p.y > 1.5) return null; const h = SHELLS.find(b => within(b, p.x, p.z)); if (!h) return null;
  let n = -1; for (const r of [2.4, 6, 14, 24]) if ((n = nav.near(p, r)) >= 0) break; if (n < 0) return null; const q = nav.point(n); if (within(h, q.x, q.z)) return null;
  const d = new THREE.Vector3(q.x - p.x, 0, q.z - p.z), l = d.length(); if (l < .3) return null; d.normalize();
  return world.castRay(new RAPIER.Ray({ x: p.x, y: p.y + 1, z: p.z }, d), l, true, undefined, groups(0xffff, G.WORLD | G.THIN)) ? q : null;
}
/** For tests: the middle of every building in the part of town that can be walked, and whether it is closed. */
export const shut = (nav: Nav) => SHELLS.map(h => { const x = h.reduce((s, p) => s + p[0], 0) / h.length, z = h.reduce((s, p) => s + p[1], 0) / h.length, n = nav.near({ x, y: .2, z }, 14); return [x, z, within(h, x, z) && n >= 0 && !within(h, nav.point(n).x, nav.point(n).z)]; });
