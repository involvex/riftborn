import { describe, expect, test } from 'bun:test';
import { pickRiftBiome, RIFT_BIOMES, type BiomeDef } from './biomes';
import itemsData from './items.json';

const idDefs = itemsData as Record<string, { kind: string }>;

const BIOME_IDS = [
  'ashen_crypt',
  'crystal_cavern',
  'shattered_woods',
  'salt_wastes',
] as const;
const FORBIDDEN_PROP_KEYS = ['tree', 'crystal_vein'] as const;
const ALLOWED_ENEMY_IDS = new Set([
  'shade',
  'crawler',
  'wisp',
  'ash_scamp',
  'ash_bat',
  'ash_scout',
  'ash_bramble',
  'rift_lord',
  'crystal_lord',
  'grove_alpha',
  'salt_warden',
  'enemy_rift_goblin',
  'enemy_shadow_wolf',
  'enemy_bone_archer',
  'enemy_rift_wraith',
  'rift_mender',
  'skeleton_warrior',
  'skeleton_hound',
  'skeleton_king',
]);

function assertBiomeShape(b: BiomeDef): void {
  expect(BIOME_IDS as readonly string[]).toContain(b.id);
  const tileEntries = Object.entries(b.tileWeights);
  expect(tileEntries.length).toBeGreaterThanOrEqual(2);
  let weightSum = 0;
  for (const [k, w] of tileEntries) {
    expect(k.startsWith('tile_')).toBe(true);
    expect(typeof w).toBe('number');
    expect((w ?? 0) > 0).toBe(true);
    weightSum += w ?? 0;
  }
  expect(weightSum).toBeGreaterThan(0);
  const propKeys = Object.keys(b.propWeights);
  expect(propKeys.length).toBeGreaterThan(0);
  for (const k of propKeys) {
    expect(k.startsWith('prop_')).toBe(false);
    expect((FORBIDDEN_PROP_KEYS as readonly string[]).includes(k)).toBe(false);
    expect((b.propWeights[k as keyof typeof b.propWeights] ?? 0) > 0).toBe(
      true,
    );
  }
  expect(b.enemyMix.length).toBeGreaterThan(0);
  for (const e of b.enemyMix) {
    expect(ALLOWED_ENEMY_IDS.has(e.enemyId)).toBe(true);
  }
}

describe('biomes', () => {
  test('pickRiftBiome is deterministic for same seed+depth', () => {
    for (let seed = 1; seed <= 40; seed += 7) {
      for (let depth = 1; depth <= 10; depth += 3) {
        const a = pickRiftBiome(seed * 997, depth);
        const b = pickRiftBiome(seed * 997, depth);
        expect(a.id).toBe(b.id);
        expect(a).toBe(b);
      }
    }
  });

  test('all four biome IDs appear across seed/depth pairs', () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 120; seed++) {
      for (let depth = 1; depth <= 10; depth++) {
        seen.add(pickRiftBiome(seed * 7919 + 17, depth).id);
      }
    }
    for (const id of BIOME_IDS) {
      expect(seen.has(id), `missing biome ${id}`).toBe(true);
    }
  });

  test('each biome has valid tileWeights, propWeights, and enemyMix', () => {
    expect(RIFT_BIOMES.length).toBe(4);
    for (const b of RIFT_BIOMES) {
      assertBiomeShape(b);
    }
  });

  test('biome mixes lead with their signature roles', () => {
    const ashen = RIFT_BIOMES.find((b) => b.id === 'ashen_crypt')!;
    expect(ashen.enemyMix[0]!.enemyId).toBe('crawler');
    const crystal = RIFT_BIOMES.find((b) => b.id === 'crystal_cavern')!;
    expect(crystal.enemyMix[0]!.enemyId).toBe('wisp');
    expect(
      crystal.enemyMix.some((e) => e.enemyId === 'enemy_rift_wraith'),
    ).toBe(true);
    const woods = RIFT_BIOMES.find((b) => b.id === 'shattered_woods')!;
    expect(woods.enemyMix[0]!.enemyId).toBe('enemy_rift_goblin');
    const salt = RIFT_BIOMES.find((b) => b.id === 'salt_wastes')!;
    expect(salt.enemyMix[0]!.enemyId).toBe('enemy_bone_archer');
  });

  test('all four new enemy ids appear across biomes', () => {
    const allIds = new Set<string>();
    for (const b of RIFT_BIOMES) {
      for (const e of b.enemyMix) {
        allIds.add(e.enemyId);
      }
    }
    expect(allIds.has('enemy_rift_goblin')).toBe(true);
    expect(allIds.has('enemy_shadow_wolf')).toBe(true);
    expect(allIds.has('enemy_bone_archer')).toBe(true);
    expect(allIds.has('enemy_rift_wraith')).toBe(true);
    expect(allIds.has('skeleton_warrior')).toBe(true);
    expect(allIds.has('skeleton_hound')).toBe(true);
    expect(allIds.has('skeleton_king')).toBe(true);
  });

  test('each rift biome feeds one unique, real material', () => {
    const seen = new Set<string>();
    for (const b of RIFT_BIOMES) {
      const id = b.lootMaterial;
      expect(id, `${b.id} lootMaterial`).toBeDefined();
      expect(idDefs[id!], `${b.id} material ${id}`).toBeDefined();
      expect(idDefs[id!]!.kind).toBe('material');
      expect(seen.has(id!)).toBe(false);
      seen.add(id!);
    }
    expect(seen.size).toBe(RIFT_BIOMES.length);
  });
});
