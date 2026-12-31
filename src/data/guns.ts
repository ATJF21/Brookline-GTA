/** Guns: what each does. Times in seconds, distances in metres. */
export interface GunSpec { id: string; name: string; hurt: number; pellets: number; /** Seconds between shots. */ rate: number; mag: number; reload: number; /** Tangent of the widest miss when standing still. */ spread: number; /** How far the view jumps. */ kick: number; loud: number; ammo: 'bullets' | 'shells'; long?: boolean; /** Muzzle from the middle of the model. */ muzzle: [number, number, number]; }
export const GUNS: Record<string, GunSpec> = {
  pistol: { id: 'pistol', name: 'Pistol', hurt: 30, pellets: 1, rate: .2, mag: 10, reload: 1.3, spread: .008, kick: .018, loud: 95, ammo: 'bullets', muzzle: [0, .045, .11] },
  revolver: { id: 'revolver', name: 'Revolver', hurt: 46, pellets: 1, rate: .42, mag: 6, reload: 2.1, spread: .006, kick: .034, loud: 100, ammo: 'bullets', muzzle: [0, .05, .14] },
  shotgun: { id: 'shotgun', name: 'Shotgun', hurt: 15, pellets: 8, rate: .82, mag: 5, reload: 2.6, spread: .05, kick: .06, loud: 120, ammo: 'shells', long: true, muzzle: [0, .03, .5] },
};
/** What a bullet does in each place: how much it hurts, against the middle of the body. */
export const ZONES = { head: 3.2, body: 1, leg: .5 };
/** Health lost each second while bleeding, for every point of damage, and how long until it stops by itself. */
export const BLEED = { rate: .018, most: 1.6, lasts: 45 };
/** How police use theirs. Not below this wanted level, unless they are shot at first. */
export const POLICE_FIRE = { level: 3, near: 3, far: 26, hurt: 13, wait: [1.1, 2.1] as const, spread: .035 };
