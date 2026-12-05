import type { InventorySlot } from '../types/save';

/** Bag chip filters — display only; Sort still reorders the full bag. */
export type BagFilterId = 'all' | 'gear' | 'mats' | 'magic' | 'set';

export const BAG_FILTER_CHIPS: readonly {
  id: BagFilterId;
  label: string;
}[] = [
  { id: 'all', label: 'All' },
  { id: 'gear', label: 'Gear' },
  { id: 'mats', label: 'Mats' },
  { id: 'magic', label: 'Magic+' },
  { id: 'set', label: 'Set' },
] as const;

export function isBagFilterId(value: string): value is BagFilterId {
  return BAG_FILTER_CHIPS.some((c) => c.id === value);
}

/**
 * Whether a bag slot matches the active chip.
 * `getKind` resolves stack item kinds (material / tool / …).
 */
export function bagSlotMatchesFilter(
  slot: InventorySlot,
  filter: BagFilterId,
  getKind: (itemId: string) => string | undefined,
): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'gear':
      return slot.kind === 'gear';
    case 'mats': {
      if (slot.kind !== 'stack') return false;
      const kind = getKind(slot.itemId);
      return (
        kind === 'material' || kind === 'currency' || kind === 'consumable'
      );
    }
    case 'magic':
      return slot.kind === 'gear' && slot.item.rarity !== 'common';
    case 'set':
      return slot.kind === 'gear' && !!slot.item.setId;
    default: {
      const _exhaustive: never = filter;
      return _exhaustive;
    }
  }
}

/** Real bag indices that pass the filter, in bag order. */
export function filterBagIndices(
  slots: readonly InventorySlot[],
  filter: BagFilterId,
  getKind: (itemId: string) => string | undefined,
): number[] {
  const out: number[] = [];
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    if (!slot) continue;
    if (bagSlotMatchesFilter(slot, filter, getKind)) out.push(i);
  }
  return out;
}

/** How many grid cells to paint for a filter (packed, not sparse). */
export function bagFilterDisplayCount(
  capacity: number,
  matchCount: number,
  filter: BagFilterId,
): number {
  if (filter === 'all') return Math.max(0, capacity);
  return Math.max(0, matchCount);
}
