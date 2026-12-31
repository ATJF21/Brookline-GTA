import RAPIER from '@dimforge/rapier3d-compat';
export { RAPIER };
/** What a collider is. The player touches everything; the camera ignores thin things such as rails and posts. */
export const G = { WORLD: 1, THIN: 2, DOOR: 4, PLAYER: 8, /** Small loose things: they rest on everything but never block a person. */ ITEM: 16, /** Drawers and cupboard doors. */ PART: 32, /** Everybody but the player, standing. */ PERSON: 64, /** The loose limbs of somebody who has gone down. */ LIMB: 128, /** Cars and trolleys. */ CAR: 256 };
export const groups = (member: number, filter = 0xffff) => ((member << 16) | filter) >>> 0;
export const ALL = groups(0xffff, G.WORLD | G.THIN | G.DOOR | G.PART | G.CAR);
/** What stops a walking body: the world, and other people. */
export const SOLID = groups(0xffff, G.WORLD | G.THIN | G.DOOR | G.PART | G.PLAYER | G.PERSON | G.CAR);
export const FIXED = groups(0xffff, G.WORLD | G.THIN);
export const CAMERA = groups(0xffff, G.WORLD | G.DOOR);
export async function createPhysics() { await RAPIER.init(); const w = new RAPIER.World({ x: 0, y: -9.81, z: 0 }); w.timestep = 1 / 60; return w; }
