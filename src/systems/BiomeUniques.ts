/**
 * Fixed legendary drops for rift biome bosses (one unique per lord).
 */

import uniquesData from '../data/uniques.json';
import type {
  GearInstance,
  GearNamedAffix,
  GearStats,
  GearSlot,
} from '../types/game';
import gearBases from '../data/gearBases.json';
import { emptyGearStats } from './ItemGen';

export type UniqueDef = {
  id: string;
  name: string;
  baseId: string;
  biomeId: string;
  bossId: string;
  stats: Partial<GearStats>;
  affix?: GearNamedAffix;
  attackRange?: number;
};

type GearBase = {
  id: string;
  name: string;
  slot: GearSlot;
  setId: string | null;
};

const UNIQUES = uniquesData as Record<string, UniqueDef>;
const bases = gearBases as Record<string, GearBase>;

function uid(): string {
  return `u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Lookup by boss enemy def id (`rift_lord`, …). */
export function uniqueDefForBoss(bossId: string): UniqueDef | null {
  return UNIQUES[bossId] ?? null;
}

/** All shipped biome-boss unique ids (stable order). */
export function allBossUniqueIds(): string[] {
  return Object.values(UNIQUES).map((u) => u.id);
}

/**
 * Build a fixed legendary from a unique def.
 * Stats scale lightly with player level; name/affix stay fixed.
 */
export function createUniqueDrop(
  def: UniqueDef,
  itemLevel: number,
): GearInstance {
  const base = bases[def.baseId];
  if (!base) {
    throw new Error(`Unique ${def.id} missing gear base ${def.baseId}`);
  }
  const ilvl = Math.max(1, Math.floor(itemLevel));
  const scale = 1 + Math.max(0, ilvl - 10) * 0.03;
  const stats = emptyGearStats();
  for (const [k, v] of Object.entries(def.stats)) {
    if (typeof v === 'number') {
      (stats as Record<string, number>)[k] = Math.max(1, Math.round(v * scale));
    }
  }
  return {
    uid: uid(),
    baseId: base.id,
    name: def.name,
    slot: base.slot,
    setId: null,
    classId: null,
    rarity: 'legendary',
    itemLevel: ilvl,
    stats,
    attackRange: def.attackRange,
    affixes: def.affix ? [def.affix] : undefined,
  };
}

/** Toast when a biome-lord unique hits the ground. */
export function uniqueLootToast(gearName: string): string {
  return `Lord's prize — ${gearName}`;
}
