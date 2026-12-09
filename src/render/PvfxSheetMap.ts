import type { AbilityKind } from '../types/game';
import registryJson from '../data/pvfxSheets.json';

/** Shared with CombatVfx — keep here to avoid a circular import. */
export type CombatBurstKind = 'slash' | 'hit' | 'crit' | 'burn';

export type PvfxClipId =
  | 'hit'
  | 'slash'
  | 'crit'
  | 'burn'
  | 'cast'
  | 'nova'
  | 'barrier'
  | 'chain'
  | 'blink'
  | 'leap'
  | 'acid'
  | 'meteor'
  | 'frost'
  | 'whirl'
  | 'spark'
  | 'shot'
  | 'nature'
  | 'holy'
  | 'ice_cast';

export type PvfxRegistryEntry = {
  file: string;
  effect: string;
  frameWidth: number;
  frameHeight: number;
  frameCount: number;
  frameRate: number;
};

export const PVFX_REGISTRY = registryJson as Record<
  PvfxClipId,
  PvfxRegistryEntry
>;

/** Map combat burst kinds → curated PVFX clips. */
export function combatBurstToPvfx(kind: CombatBurstKind): PvfxClipId {
  switch (kind) {
    case 'slash':
      return 'slash';
    case 'hit':
      return 'hit';
    case 'crit':
      return 'crit';
    case 'burn':
      return 'burn';
    default: {
      const _exhaustive: never = kind;
      return _exhaustive;
    }
  }
}

/** Map skill ability kinds → curated PVFX cast/hit sheets (or null). */
export function skillKindToPvfx(kind: AbilityKind): PvfxClipId | null {
  switch (kind) {
    case 'leap':
      return 'leap';
    case 'pulse':
    case 'slow_nova':
      return 'nova';
    case 'bolt':
    case 'strike':
    case 'buff':
      return 'cast';
    case 'cleave':
    case 'dash_strike':
      return 'slash';
    case 'blink':
      return 'blink';
    case 'chain':
      return 'chain';
    case 'barrier':
      return 'barrier';
    case 'passive':
      return null;
    default: {
      const _exhaustive: never = kind;
      return _exhaustive;
    }
  }
}

/**
 * Fork skills that share a starter AbilityKind get distinct sheets.
 * Unknown / starter ids fall through to skillKindToPvfx.
 */
export function skillIdToPvfx(
  abilityId: string | undefined,
  kind: AbilityKind,
): PvfxClipId | null {
  switch (abilityId) {
    case 'mag_meteor':
      return 'meteor';
    case 'mag_nova':
      return 'frost';
    case 'war_whirl':
      return 'whirl';
    case 'mag_spark':
      return 'spark';
    case 'mys_pulse':
      return 'nature';
    case 'war_battlecry':
      return 'holy';
    case 'mag_bolt':
      return 'ice_cast';
    default:
      return skillKindToPvfx(kind);
  }
}
