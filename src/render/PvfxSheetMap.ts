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
  | 'leap';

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
