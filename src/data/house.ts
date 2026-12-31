import type { MatKey } from '../world/materials';
/**
 * 14 Larkin Street: a two-family house of the kind built north of Coolidge Corner between about 1890 and 1915, with stacked
 * front porches and a low hip roof. The address and the inside are invented. Units are metres. x runs along the street
 * (east is +), z runs from the back of the lot (-) to the street (+), y is up from the yard.
 */
export type Opening =
  | { kind: 'gap'; at: number; w: number; h?: number }
  | { kind: 'window'; at: number; w: number; sill?: number; h?: number; /** Left unlatched. */ loose?: boolean; /** Plate glass that does not open. */ fixed?: boolean }
  | { kind: 'door'; at: number; w: number; h?: number; id: string; hinge: 1 | -1; swing: 1 | -1; color: number; front?: boolean; locked?: boolean };
export interface WallSpec {
  /** Runs along this axis, */ axis: 'x' | 'z'; /** at this position on the other axis (centre of the wall), */ at: number;
  from: number; to: number; floor: 0 | 1; /** For outside walls, the direction that faces outdoors. */ outside?: 1 | -1;
  openings?: Opening[]; /** Paint on the + side and - side. */ paint?: [number, number]; /** How high it goes, if not to the ceiling. */ top?: number;
}
export interface RoomSpec { id: string; name: string; floor: 0 | 1; x: [number, number]; z: [number, number]; surface: MatKey; light?: number; }
export const PAINT = { cream: 0xe9dfc8, sage: 0xb4bda3, blue: 0xa9b9c4, rose: 0xd3b3a5, white: 0xece9e2, ochre: 0xd8bd85, trim: 0xf1eee6 };
const P = PAINT;
export const HOUSE = {
  id: 'larkin14',
  x: [-4.5, 4.5] as [number, number], z: [-24.5, -11.5] as [number, number],
  wall: 0.2, partition: 0.11,
  /** Floor tops and ceiling undersides, from the yard. */
  floors: [{ y: 0.9, ceil: 3.55 }, { y: 3.85, ceil: 6.45 }],
  eave: 6.55, overhang: 0.4, pitch: 0.42,
  siding: 0x8fa0a0, trim: 0xf0ede4, frontDoor: 0x7a2a22,
  stairs: { x: [3.3, 4.3] as [number, number], z0: -13.35, z1: -17.4, steps: 15 },
  walls: [
    // ---- first floor, outside
    { axis: 'x', at: -11.6, from: -4.5, to: 4.5, floor: 0, outside: 1, paint: [0, P.cream], openings: [
      { kind: 'window', at: -3.15, w: 0.95 }, { kind: 'window', at: -1.55, w: 0.95 }, { kind: 'door', at: 2.35, w: 1.0, h: 2.15, id: 'front', hinge: -1, swing: -1, color: 0x7a2a22, front: true }] },
    { axis: 'x', at: -24.4, from: -4.5, to: 4.5, floor: 0, outside: -1, paint: [P.ochre, 0], openings: [
      { kind: 'door', at: -2.9, w: 0.9, id: 'back', hinge: -1, swing: 1, color: 0x33453f, front: true, locked: true }, { kind: 'window', at: -0.6, w: 0.95, sill: 1.0, h: 1.2 }, { kind: 'window', at: 2.9, w: 0.95 }] },
    { axis: 'z', at: -4.4, from: -24.3, to: -11.7, floor: 0, outside: -1, paint: [P.cream, 0], openings: [{ kind: 'window', at: -14.1, w: 0.95 }, { kind: 'window', at: -18.3, w: 0.95 }, { kind: 'window', at: -22.4, w: 0.95, sill: 1.0, h: 1.2, loose: true }] },
    { axis: 'z', at: 4.4, from: -24.3, to: -11.7, floor: 0, outside: 1, paint: [0, P.sage], openings: [{ kind: 'window', at: -19.0, w: 0.95 }, { kind: 'window', at: -22.4, w: 0.95 }] },
    // ---- first floor, inside
    { axis: 'z', at: 1.35, from: -24.3, to: -11.7, floor: 0, paint: [P.sage, P.cream], openings: [
      { kind: 'gap', at: -14.4, w: 1.5, h: 2.25 }, { kind: 'door', at: -18.9, w: 0.85, id: 'dining', hinge: 1, swing: -1, color: P.trim }] },
    { axis: 'x', at: -16.45, from: -4.3, to: 1.295, floor: 0, paint: [P.cream, P.rose], openings: [{ kind: 'gap', at: -1.5, w: 1.8, h: 2.25 }] },
    { axis: 'x', at: -20.25, from: -4.3, to: 1.295, floor: 0, paint: [P.rose, P.ochre], openings: [{ kind: 'door', at: -1.6, w: 0.85, id: 'kitchen', hinge: -1, swing: -1, color: P.trim }] },
    { axis: 'x', at: -20.25, from: 1.405, to: 4.3, floor: 0, paint: [P.sage, P.blue], openings: [{ kind: 'door', at: 2.3, w: 0.85, id: 'study', hinge: -1, swing: -1, color: P.trim }] },
    // ---- second floor, outside
    { axis: 'x', at: -11.6, from: -4.5, to: 4.5, floor: 1, outside: 1, paint: [0, P.blue], openings: [
      { kind: 'window', at: -3.15, w: 0.95 }, { kind: 'window', at: -1.55, w: 0.95 }, { kind: 'door', at: 2.35, w: 0.9, id: 'porch', hinge: -1, swing: -1, color: 0x33453f, front: true }] },
    { axis: 'x', at: -24.4, from: -4.5, to: 4.5, floor: 1, outside: -1, paint: [P.rose, 0], openings: [{ kind: 'window', at: -2.9, w: 0.95 }, { kind: 'window', at: -0.6, w: 0.95 }, { kind: 'window', at: 2.9, w: 0.95 }] },
    { axis: 'z', at: -4.4, from: -24.3, to: -11.7, floor: 1, outside: -1, paint: [P.white, 0], openings: [{ kind: 'window', at: -14.1, w: 0.95 }, { kind: 'window', at: -18.3, w: 0.95 }, { kind: 'window', at: -22.4, w: 0.95 }] },
    { axis: 'z', at: 4.4, from: -24.3, to: -11.7, floor: 1, outside: 1, paint: [0, P.cream], openings: [{ kind: 'window', at: -15.4, w: 0.95 }, { kind: 'window', at: -19.0, w: 0.95 }, { kind: 'window', at: -22.4, w: 0.95 }] },
    // ---- second floor, inside
    { axis: 'z', at: 1.35, from: -24.3, to: -11.7, floor: 1, paint: [P.cream, P.white], openings: [
      { kind: 'door', at: -15.6, w: 0.85, id: 'bed1', hinge: 1, swing: -1, color: P.trim }, { kind: 'door', at: -19.2, w: 0.85, id: 'bed2', hinge: 1, swing: -1, color: P.trim }, { kind: 'door', at: -20.9, w: 0.85, id: 'bed3', hinge: 1, swing: -1, color: P.trim }] },
    { axis: 'x', at: -16.45, from: -4.3, to: 1.295, floor: 1, paint: [P.blue, P.white] },
    { axis: 'x', at: -20.25, from: -4.3, to: 1.295, floor: 1, paint: [P.white, P.rose] },
    { axis: 'x', at: -21.6, from: 1.405, to: 4.3, floor: 1, paint: [P.white, P.blue], openings: [{ kind: 'door', at: 2.3, w: 0.85, id: 'bath', hinge: -1, swing: -1, color: P.trim }] },
  ] as WallSpec[],
  rooms: [
    { id: 'hall', name: 'Front hall', floor: 0, x: [1.35, 4.4], z: [-20.25, -11.6], surface: 'floorWood', light: 1 },
    { id: 'living', name: 'Living room', floor: 0, x: [-4.4, 1.35], z: [-16.45, -11.6], surface: 'floorWood', light: 1 },
    { id: 'dining', name: 'Dining room', floor: 0, x: [-4.4, 1.35], z: [-20.25, -16.45], surface: 'floorWood' },
    { id: 'kitchen', name: 'Kitchen', floor: 0, x: [-4.4, 1.35], z: [-24.4, -20.25], surface: 'floorTile', light: 1 },
    { id: 'study', name: 'Study', floor: 0, x: [1.35, 4.4], z: [-24.4, -20.25], surface: 'floorWood' },
    { id: 'landing', name: 'Upstairs landing', floor: 1, x: [1.35, 4.4], z: [-21.6, -11.6], surface: 'floorWood', light: 1 },
    { id: 'bath', name: 'Bathroom', floor: 1, x: [1.35, 4.4], z: [-24.4, -21.6], surface: 'floorTile' },
    { id: 'bed1', name: 'Front bedroom', floor: 1, x: [-4.4, 1.35], z: [-16.45, -11.6], surface: 'floorWood', light: 1 },
    { id: 'bed2', name: 'Middle bedroom', floor: 1, x: [-4.4, 1.35], z: [-20.25, -16.45], surface: 'floorWood' },
    { id: 'bed3', name: 'Back bedroom', floor: 1, x: [-4.4, 1.35], z: [-24.4, -20.25], surface: 'floorWood' },
  ] as RoomSpec[],
};
export type HouseSpec = typeof HOUSE;
