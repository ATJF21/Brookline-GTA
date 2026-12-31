/** The overnight parking ban: nobody may leave a car on any street for more than an hour between two and six in the morning. The rule is real. The prices, and the man who collects them, are not. */
export const BAN = { from: 2, to: 6, grace: 1, ticket: 40, tow: 190, storage: 50, handling: 35, /** Cars whose owners forget, on an ordinary night. */ forget: .07 };
export const FEE = BAN.tow + BAN.storage + BAN.handling;
/** Carmody's yard, at the end of Waldo Street. The gate is a pair of doors. */
export const YARD_LOT = { x: [37, 63] as [number, number], z: [56, 85.2] as [number, number], gate: { at: 57.2, w: 5.2 }, slots: [[40.6, 82.5, 1.571], [40.6, 78.9, 1.571], [40.6, 75.3, 1.571], [40.6, 71.7, 1.571], [40.6, 68.1, 1.571], [40.6, 64.5, 1.571], [40.6, 60.9, 1.571], [47.6, 59.6, 0], [51.2, 59.6, 0], [54.8, 59.6, 0]] as [number, number, number][], truck: [60, 66, 0] as [number, number, number], plow: [60, 59.8, 0] as [number, number, number], box: [53.2, 85.42] as [number, number], lamps: [[62.3, 83.6], [37.8, 57]] as [number, number][] };
/** Cars that belong to people who live here. The rest belong to nobody in particular. */
export const OWNED: { owner: string; kind: string; paint: number; near: [number, number] }[] = [
  { owner: 'june', kind: 'suv', paint: 0xe4e2dc, near: [22, 3] }, { owner: 'ray', kind: 'sedan', paint: 0x27415c, near: [-18, -3] }, { owner: 'priya', kind: 'hatch', paint: 0x3f6f73, near: [30, 3] }, { owner: 'hal', kind: 'van', paint: 0xbfc4c6, near: [-29, -3] }, { owner: 'peg', kind: 'sedan', paint: 0x5d2327, near: [0, -3] }, { owner: 'abby', kind: 'hatch', paint: 0x4a6b3c, near: [44, 3] },
];
/** Nell's own: a mustard hatchback older than some of the police. */
export const HERS = { kind: 'hatch', paint: 0xb8862b, near: [-9, 3] as [number, number] };
