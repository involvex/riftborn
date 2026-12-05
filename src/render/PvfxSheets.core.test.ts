import { describe, expect, test } from 'bun:test';
import {
  combatBurstToPvfx,
  skillKindToPvfx,
  PVFX_REGISTRY,
  type CombatBurstKind,
} from './PvfxSheetMap';
import type { AbilityKind } from '../types/game';

describe('combatBurstToPvfx', () => {
  test('maps every combat burst to a registry clip', () => {
    const kinds: CombatBurstKind[] = ['slash', 'hit', 'crit', 'burn'];
    for (const kind of kinds) {
      const id = combatBurstToPvfx(kind);
      expect(PVFX_REGISTRY[id]).toBeDefined();
      expect(PVFX_REGISTRY[id].frameCount).toBeGreaterThan(1);
    }
  });
});

describe('skillKindToPvfx', () => {
  test('maps cast skills to sheets; passive is null', () => {
    expect(skillKindToPvfx('passive')).toBeNull();
    const kinds: AbilityKind[] = [
      'leap',
      'pulse',
      'slow_nova',
      'bolt',
      'strike',
      'buff',
      'cleave',
      'dash_strike',
      'blink',
      'chain',
      'barrier',
    ];
    for (const kind of kinds) {
      const id = skillKindToPvfx(kind);
      expect(id).not.toBeNull();
      expect(PVFX_REGISTRY[id!]).toBeDefined();
    }
  });
});
