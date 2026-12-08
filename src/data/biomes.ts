import type { HubDecorKind } from '../world/MapGen';

export type TileId =
  | 'tile_dungeon_0'
  | 'tile_dungeon_1'
  | 'tile_dungeon_2'
  | 'tile_dungeon_ashen'
  | 'tile_dungeon_ash_grit'
  | 'tile_dungeon_crystal'
  | 'tile_dungeon_grove'
  | 'tile_dungeon_salt'
  | 'tile_dungeon_salt_crust';

export type EnemyId =
  | 'shade'
  | 'crawler'
  | 'wisp'
  | 'ash_scamp'
  | 'ash_bat'
  | 'ash_scout'
  | 'ash_bramble'
  | 'rift_lord'
  | 'crystal_lord'
  | 'grove_alpha'
  | 'salt_warden'
  | 'enemy_rift_goblin'
  | 'enemy_shadow_wolf'
  | 'enemy_bone_archer'
  | 'enemy_rift_wraith'
  | 'skeleton_warrior'
  | 'skeleton_hound'
  | 'skeleton_king';

export type BiomeId =
  'ashen_crypt' | 'crystal_cavern' | 'shattered_woods' | 'salt_wastes';

export type BiomeEnemyMixEntry = {
  enemyId: EnemyId | string;
  weight: number;
  minCount?: number;
  maxCount?: number;
  eliteChance?: number;
};

export type BiomeDef = {
  id: BiomeId;
  name: string;
  tileWeights: Partial<Record<TileId, number>>;
  /** HubDecorKind keys only (no "prop_" prefix, no tree, no crystal_vein). */
  propWeights: Partial<Record<HubDecorKind, number>>;
  propsPer10x10: { min: number; max: number };
  /** Existing enemy IDs only (no enemy_rift_*). */
  enemyMix: BiomeEnemyMixEntry[];
  /** Rift boss def id for this biome (defaults to 'rift_lord'). */
  bossId?: EnemyId | string;
  /** Material this biome's rift kills feed (crafting sink). */
  lootMaterial?: string;
  roomTypeRules?: string[];
  decorRules?: string[];
};

export const ASHEN_CRYPT_BIOME: BiomeDef = {
  id: 'ashen_crypt',
  name: 'Aschen-Krypta',
  bossId: 'rift_lord',
  lootMaterial: 'ashen_bone',
  tileWeights: {
    tile_dungeon_ashen: 0.5,
    tile_dungeon_ash_grit: 0.35,
    tile_dungeon_0: 0.15,
  },
  propWeights: {
    pillar: 0.16,
    wall: 0.14,
    wall_corner: 0.1,
    wall_window: 0.06,
    rubble: 0.22,
    crate: 0.12,
    altar: 0.1,
    totem: 0.06,
    rock: 0.08,
    lantern: 0.04,
  },
  propsPer10x10: { min: 4, max: 6 },
  // Grind wall — serpents + shades; light archer spice only.
  enemyMix: [
    { enemyId: 'crawler', weight: 0.5, minCount: 3, maxCount: 5 },
    { enemyId: 'shade', weight: 0.3, minCount: 2, maxCount: 4 },
    { enemyId: 'wisp', weight: 0.12, minCount: 1, maxCount: 2 },
    { enemyId: 'enemy_rift_goblin', weight: 0.1, minCount: 1, maxCount: 2 },
    { enemyId: 'enemy_bone_archer', weight: 0.08, minCount: 1, maxCount: 2 },
    { enemyId: 'skeleton_warrior', weight: 0.12, minCount: 1, maxCount: 2 },
  ],
  roomTypeRules: [
    'rectangular_halls',
    'niches',
    'corridors_narrow',
    'boss_hall',
  ],
  decorRules: [
    'pillars_along_walls',
    'rubble_in_corners',
    'chests_in_niches',
    'minimal_nature',
  ],
};

export const CRYSTAL_CAVERN_BIOME: BiomeDef = {
  id: 'crystal_cavern',
  name: 'Kristallhöhle',
  bossId: 'crystal_lord',
  lootMaterial: 'rift_crystal',
  tileWeights: {
    tile_dungeon_crystal: 0.55,
    tile_dungeon_1: 0.3,
    tile_dungeon_0: 0.15,
  },
  propWeights: {
    rock: 0.34,
    rubble: 0.16,
    pillar: 0.14,
    wall: 0.12,
    wall_corner: 0.08,
    totem: 0.06,
    lantern: 0.05,
    bush: 0.05,
  },
  propsPer10x10: { min: 5, max: 7 },
  // Kite / protect-the-mender — wisps + wraith, mender is forced.
  enemyMix: [
    { enemyId: 'wisp', weight: 0.35, minCount: 2, maxCount: 3 },
    { enemyId: 'ash_bat', weight: 0.28, minCount: 2, maxCount: 3 },
    { enemyId: 'enemy_rift_wraith', weight: 0.22, minCount: 1, maxCount: 3 },
    { enemyId: 'crawler', weight: 0.15, minCount: 1, maxCount: 3 },
    { enemyId: 'enemy_shadow_wolf', weight: 0.08, minCount: 1, maxCount: 2 },
    // Support foe: kill the Mender before the pack regroups.
    { enemyId: 'rift_mender', weight: 0.1, minCount: 1, maxCount: 1 },
  ],
  roomTypeRules: [
    'organic_caverns',
    'wide_kaverns',
    'twisty_galleries',
    'central_boss_cavern',
  ],
  decorRules: [
    'rock_formations',
    'avoid_rectilinear_symmetry',
    'bioluminescent_accent',
  ],
};

export const SHATTERED_WOODS_BIOME: BiomeDef = {
  id: 'shattered_woods',
  name: 'Schattenwald',
  bossId: 'grove_alpha',
  lootMaterial: 'grove_sap',
  tileWeights: {
    tile_dungeon_grove: 0.55,
    tile_dungeon_2: 0.3,
    tile_dungeon_0: 0.15,
  },
  propWeights: {
    bush: 0.28,
    rock: 0.2,
    totem: 0.16,
    rubble: 0.14,
    pillar: 0.06,
    wall_brick: 0.08,
    wall_corner: 0.04,
    crate: 0.04,
  },
  propsPer10x10: { min: 5, max: 8 },
  // Rush — goblins sprint, wolves pounce, scamps swarm.
  enemyMix: [
    { enemyId: 'enemy_rift_goblin', weight: 0.28, minCount: 2, maxCount: 4 },
    { enemyId: 'enemy_shadow_wolf', weight: 0.22, minCount: 1, maxCount: 3 },
    { enemyId: 'ash_scamp', weight: 0.22, minCount: 2, maxCount: 4 },
    { enemyId: 'wisp', weight: 0.15, minCount: 1, maxCount: 3 },
    { enemyId: 'shade', weight: 0.12, minCount: 1, maxCount: 2 },
    // Grove elite sheet reuse — rare bramble in woods packs.
    { enemyId: 'ash_bramble', weight: 0.08, minCount: 1, maxCount: 1 },
    { enemyId: 'skeleton_hound', weight: 0.14, minCount: 1, maxCount: 2 },
    // Support foe: kill the Mender before the pack regroups.
    { enemyId: 'rift_mender', weight: 0.1, minCount: 1, maxCount: 1 },
  ],
  roomTypeRules: [
    'forest_clearings',
    'twisted_paths',
    'overgrown_passages',
    'boss_glade',
  ],
  decorRules: ['natural_flow', 'totems_at_junctions', 'broken_ground'],
};

export const SALT_WASTES_BIOME: BiomeDef = {
  id: 'salt_wastes',
  name: 'Salzwüste',
  bossId: 'salt_warden',
  lootMaterial: 'salt_shard',
  tileWeights: {
    tile_dungeon_salt: 0.5,
    tile_dungeon_salt_crust: 0.35,
    tile_dungeon_0: 0.15,
  },
  propWeights: {
    rock: 0.28,
    rubble: 0.2,
    pillar: 0.1,
    wall: 0.12,
    wall_corner: 0.08,
    crate: 0.08,
    lantern: 0.07,
    totem: 0.07,
  },
  propsPer10x10: { min: 4, max: 7 },
  // Poke — bone archers lead, goblins close gaps.
  enemyMix: [
    { enemyId: 'enemy_bone_archer', weight: 0.4, minCount: 2, maxCount: 4 },
    { enemyId: 'enemy_rift_goblin', weight: 0.25, minCount: 2, maxCount: 3 },
    { enemyId: 'shade', weight: 0.18, minCount: 1, maxCount: 3 },
    { enemyId: 'enemy_rift_wraith', weight: 0.12, minCount: 1, maxCount: 2 },
    { enemyId: 'wisp', weight: 0.08, minCount: 1, maxCount: 2 },
    { enemyId: 'skeleton_king', weight: 0.06, minCount: 1, maxCount: 1 },
    { enemyId: 'rift_mender', weight: 0.1, minCount: 1, maxCount: 1 },
  ],
  roomTypeRules: ['wide_flats', 'eroded_halls', 'salt_ridges', 'boss_basin'],
  decorRules: ['sparse_props', 'bleached_stone', 'open_sightlines'],
};

export const RIFT_BIOMES: readonly BiomeDef[] = [
  ASHEN_CRYPT_BIOME,
  CRYSTAL_CAVERN_BIOME,
  SHATTERED_WOODS_BIOME,
  SALT_WASTES_BIOME,
];

/** Stable biome pick for a seed+depth pair. */
export function pickRiftBiome(seed: number, depth: number): BiomeDef {
  const idx = Math.abs(seed * 131542391 + depth * 1009) % RIFT_BIOMES.length;
  return RIFT_BIOMES[idx]!;
}
