import Phaser from 'phaser';
import { tileVariant } from './HubTileBands';
import { PLAZA_PROP_KEYS } from './PlazaArt';
import { WORLD_TILE_KEYS, type WorldTileKey } from './WorldTiles';

export {
  TILE_ART_SCALE,
  WORLD_TILE_KEYS,
  pickWeightedTileKey,
  type WorldTileKey,
} from './WorldTiles';

/** Hub props (public/assets/props/{key}.png). */
export const WORLD_PROP_KEYS = [
  'prop_well',
  'prop_lantern',
  'prop_crate',
  'prop_tree',
  'prop_bush',
  'prop_rock',
  'prop_tent',
  'prop_campfire',
  'prop_pillar',
  'prop_wall_stone',
  'prop_wall_brick',
  'prop_wall_corner',
  'prop_wall_window',
  'prop_altar',
  'prop_totem',
  'prop_rubble',
  'prop_crystal_vein',
] as const;

export type WorldPropKey = (typeof WORLD_PROP_KEYS)[number];

export {
  PLAZA_PROP_KEYS,
  PLAZA_BUILDING_KEY,
  PLAZA_DECOR_KEY,
  PLAZA_NPC_KEY,
  plazaArtScale,
  type PlazaPropKey,
} from './PlazaArt';

/** Map HubDecorKind → prop texture key (stall uses tent). */
export const DECOR_PROP_KEY: Record<string, WorldPropKey> = {
  well: 'prop_well',
  lantern: 'prop_lantern',
  stall: 'prop_tent',
  crate: 'prop_crate',
  tree: 'prop_tree',
  bush: 'prop_bush',
  rock: 'prop_rock',
  tent: 'prop_tent',
  campfire: 'prop_campfire',
  pillar: 'prop_pillar',
  wall: 'prop_wall_stone',
  wall_brick: 'prop_wall_brick',
  wall_corner: 'prop_wall_corner',
  wall_window: 'prop_wall_window',
  altar: 'prop_altar',
  totem: 'prop_totem',
  rubble: 'prop_rubble',
  crystal_vein: 'prop_crystal_vein',
};

export function preloadWorldArt(scene: Phaser.Scene): void {
  for (const key of WORLD_TILE_KEYS) {
    scene.load.image(key, `assets/tiles/${key}.png`);
  }
  for (const key of WORLD_PROP_KEYS) {
    scene.load.image(key, `assets/props/${key}.png`);
  }
  for (const key of PLAZA_PROP_KEYS) {
    scene.load.image(key, `assets/props/${key}.png`);
  }
}

/** True when the texture finished loading (fallback → graphics). */
export function hasArt(scene: Phaser.Scene, key: string): boolean {
  return scene.textures.exists(key);
}

/** Pixel-art: nearest-neighbor, no smoothing. */
export function applyWorldArtFilters(scene: Phaser.Scene): void {
  for (const key of [
    ...WORLD_TILE_KEYS,
    ...WORLD_PROP_KEYS,
    ...PLAZA_PROP_KEYS,
  ]) {
    if (!scene.textures.exists(key)) continue;
    scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
  }
}

export { pickHubTileKey, tileVariant, type HubFloorBand } from './HubTileBands';

export function pickDungeonTileKey(x: number, y: number): WorldTileKey {
  const v = tileVariant(x, y, 7, 3);
  if (v === 0) return 'tile_dungeon_0';
  if (v === 1) return 'tile_dungeon_1';
  return 'tile_dungeon_2';
}

/** Draw-scale for prop sprites (source ≤128 tall; walls ≤180). */
export function propArtScale(kind: string): number {
  switch (kind) {
    case 'lantern':
      return 0.38;
    case 'crate':
    case 'rock':
    case 'bush':
    case 'rubble':
    case 'campfire':
    case 'crystal_vein':
      return 0.45;
    case 'wall':
    case 'wall_brick':
    case 'wall_corner':
    case 'wall_window':
      return 0.48;
    case 'tree':
      return 0.62;
    default:
      return 0.52;
  }
}
