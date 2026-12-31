import type { MatKey } from '../world/materials';
/**
 * Larkin Street: one short, invented block in the style of the real side streets north of Coolidge Corner. See docs/MAP_NOTES.md.
 * The house stands between the flanks of two corner apartment houses, whose own front doors are around the corner.
 */
export interface FlatsSpec { id: string; x: [number, number]; z: [number, number]; storeys: number; brick: MatKey; tint: number; trim: number; first: number; bays: number[]; }
export const YARD = 0.15;
export const STREET = {
  road: { half: 4.3, x: [-34, 34] as [number, number] },
  walk: 2.7,
  lot: { x: [-9.6, 9.6] as [number, number], front: -7, back: -36 },
  alley: { z: [-41, -36] as [number, number] },
  flats: [
    { id: 'west', x: [-34, -9.8], z: [-36, -8.6], storeys: 4, brick: 'brick', tint: 0xffffff, trim: 0xd9d2c4, first: 1.3, bays: [] },
    { id: 'east', x: [9.8, 34], z: [-36, -8.6], storeys: 3, brick: 'brickDark', tint: 0xffffff, trim: 0xcfc8ba, first: 1.3, bays: [] },
    { id: 'southwest', x: [-34, -1.5], z: [8.6, 22], storeys: 3, brick: 'brickDark', tint: 0xf4e6da, trim: 0xd9d2c4, first: 1.4, bays: [] },
    { id: 'southeast', x: [-1.5, 34], z: [8.6, 22], storeys: 3, brick: 'brick', tint: 0xf0e4d8, trim: 0xe2dccf, first: 1.1, bays: [] },
    { id: 'rear', x: [-34, 34], z: [-54, -41], storeys: 3, brick: 'brick', tint: 0xd9cdc6, trim: 0xc9c2b4, first: 1.3, bays: [] },
  ] as FlatsSpec[],
  trees: [[-25, -4.9, 1], [-13.5, -4.95, 2], [6.6, -4.9, 3], [21, -4.95, 4], [-19, 4.95, 5], [1.5, 4.9, 6], [15.5, 4.95, 7], [28, 4.9, 8]] as [number, number, number][],
  lamps: [[-7, -4.75, 1], [26.5, -4.75, 1], [-29, 4.75, -1], [8.5, 4.75, -1]] as [number, number, 1 | -1][],
  poles: [[-15.8, -4.8], [16, -4.8]] as [number, number][],
  hydrant: [10.6, -4.95] as [number, number],
  fireEscape: { flats: 'west', x: -26 },
  shed: { x: [5.6, 9.3] as [number, number], z: [-32.5, -27] as [number, number], h: [2.55, 2.95] as [number, number] },
};
