import * as THREE from 'three';
import { loadBytes } from '../core/bytes';
import { outdoors } from './weather';
/** Every surface in the game. `size` is how many metres one repeat of the texture covers. */
export interface MatDef { tex?: string; size?: number; color?: number; rough?: number; metal?: number; normal?: number; inside?: boolean; lift?: boolean; /** Brightens a dark texture. */ gain?: number; }
export const MATS = {
  asphalt: { tex: 'asphalt_04', size: 4, color: 0x77777a, normal: 0.8 },
  sidewalk: { tex: 'sidewalk', size: 1.5, color: 0xd6d3cc, normal: 0.6 },
  grass: { tex: 'leafy_grass', size: 2, color: 0xb0ad96 },
  brick: { tex: 'red_brick_03', size: 1.25, color: 0xe8dcd4 },
  brickDark: { tex: 'brick_wall_10', size: 1.9, color: 0xffe6da },
  clapboard: { tex: 'clapboard', size: 1.2, normal: 1 },
  shingle: { tex: 'roof_slates_02', size: 3, color: 0x6d6c70, rough: 1 },
  planks: { tex: 'wood_planks_grey', size: 1.5, gain: 1.7 },
  deck: { tex: 'wood_planks_grey', size: 1.0, gain: 1.3 },
  concrete: { tex: 'concrete_floor_worn_001', size: 3, gain: 2.1 },
  bark: { tex: 'bark_brown_02', size: 1, color: 0xb9ada2 },
  paint: { rough: 0.55 },
  iron: { color: 0x26282b, rough: 0.6, metal: 0.4 },
  granite: { tex: 'concrete_floor_worn_001', size: 1.3, gain: 2.6 },
  floorWood: { tex: 'wood_floor', size: 1.7, inside: true, normal: 0.5, rough: 0.75 },
  floorTile: { tex: 'floor_tiles_06', size: 1.6, inside: true, normal: 0.5, rough: 0.7 },
  plaster: { tex: 'painted_plaster_wall', size: 2, gain: 1.45, inside: true, normal: 0.35 },
  paintIn: { rough: 0.5, inside: true },
  curtain: { rough: 0.95, inside: true },
  stucco: { tex: 'painted_plaster_wall', size: 2.4, gain: 1.5, normal: 0.5 },
  ballast: { tex: 'gravel_stones', size: 2.2, color: 0xa8a39c },
  steel: { color: 0x8d9094, rough: 0.35, metal: 0.8 },
  carpet: { tex: 'dirty_carpet', size: 2, inside: true },
  /** Painted lines, which lie on top of the road. */
  line: { rough: 0.8, lift: true },
  /** Windows with somebody home. They light up after dark. */
  lit: { rough: 0.9, inside: true },
} satisfies Record<string, MatDef>;
export type MatKey = keyof typeof MATS;

const loader = new THREE.ImageLoader();
const images = new Map<string, Promise<HTMLImageElement>>();
/** Several materials share a picture, so each is fetched once. */
function image(name: string) { let p = images.get(name); if (!p) images.set(name, p = loadBytes(`./tex/${name}.webp`).then(b => { const u = URL.createObjectURL(new Blob([b], { type: 'image/webp' })); return loader.loadAsync(u).finally(() => URL.revokeObjectURL(u)); })); return p; }
export function texture(name: string, srgb: boolean, aniso = 8) {
  const t = new THREE.Texture(); void image(name).then(i => { t.image = i; t.needsUpdate = true; });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const cache = new Map<MatKey, THREE.MeshStandardMaterial>();
export function material(key: MatKey): THREE.MeshStandardMaterial {
  let m = cache.get(key); if (m) return m;
  const d: MatDef = MATS[key];
  m = new THREE.MeshStandardMaterial({ color: d.color ?? 0xffffff, roughness: d.rough ?? 1, metalness: d.metal ?? 0, vertexColors: true });
  if (d.gain) m.color.multiplyScalar(d.gain);
  if (d.tex) {
    m.map = texture(d.tex + '_diff', true); m.normalMap = texture(d.tex + '_nor', false); m.roughnessMap = texture(d.tex + '_arm', false);
    m.aoMap = m.roughnessMap; m.normalScale.setScalar(d.normal ?? 1);
  }
  if (d.lift) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; }
  if (key === 'lit') { m.emissive.set(0xffb868); m.emissiveIntensity = 0; }
  m.envMapIntensity = d.inside ? 0.8 : 1;
  if (!d.inside) outdoors(m); m.name = key; cache.set(key, m); return m;
}
let glassMat: THREE.MeshStandardMaterial | undefined;
export function glass() {
  return glassMat ??= new THREE.MeshStandardMaterial({ color: 0x8fa3ad, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.22, envMapIntensity: 1.6, depthWrite: false });
}
