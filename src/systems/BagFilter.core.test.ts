import { describe, expect, test } from 'bun:test';
import type { GearInstance } from '../types/game';
import type { InventorySlot } from '../types/save';
import {
  BAG_FILTER_CHIPS,
  bagFilterDisplayCount,
  bagSlotMatchesFilter,
  filterBagIndices,
  isBagFilterId,
} from './BagFilter';

function gear(
  rarity: GearInstance['rarity'],
  setId: string | null = null,
): InventorySlot {
  return {
    kind: 'gear',
    item: {
      uid: `u-${rarity}-${setId ?? 'x'}`,
      baseId: 'sword',
      name: 'Blade',
      slot: 'weapon',
      setId,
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
    },
  };
}

const kinds: Record<string, string> = {
  ore: 'material',
  gold: 'currency',
  tonic: 'consumable',
  hatchet: 'tool',
};

const getKind = (id: string): string | undefined => kinds[id];

describe('BagFilter', () => {
  test('chip ids are recognized', () => {
    expect(BAG_FILTER_CHIPS.map((c) => c.id)).toEqual([
      'all',
      'gear',
      'mats',
      'magic',
      'set',
    ]);
    expect(isBagFilterId('magic')).toBe(true);
    expect(isBagFilterId('junk')).toBe(false);
  });

  test('matches gear / mats / magic+ / set', () => {
    const common = gear('common');
    const magic = gear('magic');
    const setPiece = gear('rare', 'bulwark');
    const ore: InventorySlot = { kind: 'stack', itemId: 'ore', qty: 3 };
    const tool: InventorySlot = { kind: 'stack', itemId: 'hatchet', qty: 1 };

    expect(bagSlotMatchesFilter(common, 'gear', getKind)).toBe(true);
    expect(bagSlotMatchesFilter(ore, 'gear', getKind)).toBe(false);
    expect(bagSlotMatchesFilter(ore, 'mats', getKind)).toBe(true);
    expect(bagSlotMatchesFilter(tool, 'mats', getKind)).toBe(false);
    expect(bagSlotMatchesFilter(magic, 'magic', getKind)).toBe(true);
    expect(bagSlotMatchesFilter(common, 'magic', getKind)).toBe(false);
    expect(bagSlotMatchesFilter(setPiece, 'set', getKind)).toBe(true);
    expect(bagSlotMatchesFilter(magic, 'set', getKind)).toBe(false);
  });

  test('filterBagIndices keeps bag order', () => {
    const slots: InventorySlot[] = [
      { kind: 'stack', itemId: 'ore', qty: 1 },
      gear('common'),
      gear('magic'),
      { kind: 'stack', itemId: 'hatchet', qty: 1 },
      gear('rare', 'grove'),
    ];
    expect(filterBagIndices(slots, 'all', getKind)).toEqual([0, 1, 2, 3, 4]);
    expect(filterBagIndices(slots, 'gear', getKind)).toEqual([1, 2, 4]);
    expect(filterBagIndices(slots, 'mats', getKind)).toEqual([0]);
    expect(filterBagIndices(slots, 'magic', getKind)).toEqual([2, 4]);
    expect(filterBagIndices(slots, 'set', getKind)).toEqual([4]);
  });

  test('display count packs filtered views', () => {
    expect(bagFilterDisplayCount(48, 5, 'all')).toBe(48);
    expect(bagFilterDisplayCount(48, 5, 'gear')).toBe(5);
    expect(bagFilterDisplayCount(48, 0, 'set')).toBe(0);
  });
});
