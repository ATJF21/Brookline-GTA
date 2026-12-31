import type * as THREE from 'three';
/** One thing a person can do to something. */
export interface Act { label: string; run: () => void; }
/** Something that can be looked at. `acts` lists what can be done right now, the main action first. */
export interface Target { id: string; name: string; at: THREE.Vector3; /** Easier to look at when bigger. */ size: number; own: (handle: number) => boolean; /** This very piece, not only the thing it belongs to. */ exact?: (handle: number) => boolean; acts: () => Act[]; }
export const Q0 = { x: 0, y: 0, z: 0, w: 1 };
