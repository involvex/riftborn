import type { GearInstance, GearRarity } from '../types/game';

/**
 * Auto-sell threshold (P5).
 * Off = keep everything; Common = sell commons; Magic+ = sell
 * common and magic (keep rare / legendary).
 */
export type AutoSellThreshold = 'off' | 'common' | 'magic';

export const AUTO_SELL_THRESHOLDS: readonly AutoSellThreshold[] = [
  'off',
  'common',
  'magic',
] as const;

const RARITY_RANK: Record<GearRarity, number> = {
  common: 0,
  magic: 1,
  rare: 2,
  legendary: 3,
};

/** Ceiling rarity that still counts as junk for a threshold. */
function thresholdRank(threshold: AutoSellThreshold): number | null {
  switch (threshold) {
    case 'off':
      return null;
    case 'common':
      return RARITY_RANK.common;
    case 'magic':
      return RARITY_RANK.magic;
    default: {
      const _exhaustive: never = threshold;
      return _exhaustive;
    }
  }
}

/** Whether a gear drop should convert to gold under this threshold. */
export function shouldAutoSellGear(
  item: GearInstance,
  threshold: AutoSellThreshold,
): boolean {
  const max = thresholdRank(threshold);
  if (max === null) return false;
  return RARITY_RANK[item.rarity] <= max;
}

/** Settings / HUD label. */
export function autoSellThresholdLabel(threshold: AutoSellThreshold): string {
  switch (threshold) {
    case 'off':
      return 'Off';
    case 'common':
      return 'Common';
    case 'magic':
      return 'Magic+';
    default: {
      const _exhaustive: never = threshold;
      return _exhaustive;
    }
  }
}

/** Cycle Off → Common → Magic+ → Off. */
export function cycleAutoSellThreshold(
  current: AutoSellThreshold,
): AutoSellThreshold {
  switch (current) {
    case 'off':
      return 'common';
    case 'common':
      return 'magic';
    case 'magic':
      return 'off';
    default: {
      const _exhaustive: never = current;
      return _exhaustive;
    }
  }
}

/**
 * Migrate settings blob: prefer `autoSellThreshold`, else map legacy
 * `autoSellJunk` boolean (true → common, false/missing → off).
 */
export function parseAutoSellThreshold(raw: {
  autoSellThreshold?: unknown;
  autoSellJunk?: unknown;
}): AutoSellThreshold {
  const t = raw.autoSellThreshold;
  if (t === 'off' || t === 'common' || t === 'magic') return t;
  if (raw.autoSellJunk === true) return 'common';
  return 'off';
}
