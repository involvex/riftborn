import { describe, expect, test } from 'bun:test';
import {
  allBossUniqueIds,
  createUniqueDrop,
  uniqueDefForBoss,
  uniqueLootToast,
} from './BiomeUniques';

const BOSS_IDS = [
  'rift_lord',
  'crystal_lord',
  'grove_alpha',
  'salt_warden',
] as const;

describe('BiomeUniques', () => {
  test('each biome boss has a distinct unique def', () => {
    const ids = new Set<string>();
    for (const bossId of BOSS_IDS) {
      const def = uniqueDefForBoss(bossId);
      expect(def, bossId).toBeTruthy();
      expect(def!.bossId).toBe(bossId);
      expect(def!.name.length).toBeGreaterThan(3);
      ids.add(def!.id);
    }
    expect(ids.size).toBe(4);
    expect(allBossUniqueIds().length).toBe(4);
  });

  test('unknown boss returns null', () => {
    expect(uniqueDefForBoss('shade')).toBeNull();
  });

  test('createUniqueDrop is legendary with fixed name and no set', () => {
    const def = uniqueDefForBoss('rift_lord')!;
    const gear = createUniqueDrop(def, 20);
    expect(gear.rarity).toBe('legendary');
    expect(gear.name).toBe(def.name);
    expect(gear.setId).toBeNull();
    expect(gear.classId).toBeNull();
    expect(gear.baseId).toBe(def.baseId);
    expect(gear.stats.damage).toBeGreaterThan(0);
    expect(gear.affixes?.[0]?.skillId).toBe('war_cleave');
  });

  test('higher ilvl scales unique stats up', () => {
    const def = uniqueDefForBoss('grove_alpha')!;
    const low = createUniqueDrop(def, 5);
    const high = createUniqueDrop(def, 40);
    expect(high.stats.armor).toBeGreaterThan(low.stats.armor);
  });

  test('uniqueLootToast names the piece', () => {
    expect(uniqueLootToast("Ash Lord's Cleaver")).toBe(
      "Lord's prize — Ash Lord's Cleaver",
    );
  });
});
