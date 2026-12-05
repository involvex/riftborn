import { describe, expect, test } from 'bun:test';
import type { GearInstance } from '../types/game';
import {
  autoSellThresholdLabel,
  cycleAutoSellThreshold,
  parseAutoSellThreshold,
  shouldAutoSellGear,
} from './AutoSellThreshold';

function gear(rarity: GearInstance['rarity']): GearInstance {
  return {
    uid: `u-${rarity}`,
    baseId: 'blade',
    name: 'Blade',
    slot: 'weapon',
    setId: null,
    classId: 'warrior',
    rarity,
    itemLevel: 1,
    stats: {
      strength: 0,
      dexterity: 0,
      stamina: 0,
      intellect: 0,
      armor: 0,
      damage: 1,
      skillPower: 0,
    },
  };
}

describe('AutoSellThreshold', () => {
  test('off sells nothing; common only commons; magic+ up through magic', () => {
    const common = gear('common');
    const magic = gear('magic');
    const rare = gear('rare');
    expect(shouldAutoSellGear(common, 'off')).toBe(false);
    expect(shouldAutoSellGear(magic, 'off')).toBe(false);
    expect(shouldAutoSellGear(common, 'common')).toBe(true);
    expect(shouldAutoSellGear(magic, 'common')).toBe(false);
    expect(shouldAutoSellGear(common, 'magic')).toBe(true);
    expect(shouldAutoSellGear(magic, 'magic')).toBe(true);
    expect(shouldAutoSellGear(rare, 'magic')).toBe(false);
  });

  test('cycle Off → Common → Magic+ → Off', () => {
    expect(cycleAutoSellThreshold('off')).toBe('common');
    expect(cycleAutoSellThreshold('common')).toBe('magic');
    expect(cycleAutoSellThreshold('magic')).toBe('off');
  });

  test('labels', () => {
    expect(autoSellThresholdLabel('off')).toBe('Off');
    expect(autoSellThresholdLabel('common')).toBe('Common');
    expect(autoSellThresholdLabel('magic')).toBe('Magic+');
  });

  test('migrates legacy autoSellJunk boolean', () => {
    expect(parseAutoSellThreshold({ autoSellJunk: true })).toBe('common');
    expect(parseAutoSellThreshold({ autoSellJunk: false })).toBe('off');
    expect(parseAutoSellThreshold({})).toBe('off');
    expect(
      parseAutoSellThreshold({
        autoSellThreshold: 'magic',
        autoSellJunk: true,
      }),
    ).toBe('magic');
  });
});
