import { describe, expect, test } from 'bun:test';
import {
  combatBurstToPvfx,
  skillKindToPvfx,
  skillIdToPvfx,
  PVFX_REGISTRY,
  type CombatBurstKind,
  type PvfxClipId,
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

describe('second-wave registry', () => {
  test('new clips are registered with multi-frame sheets', () => {
    const ids: PvfxClipId[] = [
      'acid',
      'meteor',
      'frost',
      'whirl',
      'spark',
      'shot',
    ];
    for (const id of ids) {
      expect(PVFX_REGISTRY[id]).toBeDefined();
      expect(PVFX_REGISTRY[id].frameCount).toBeGreaterThan(1);
      expect(PVFX_REGISTRY[id].file).toBe(`pvfx_${id}.png`);
    }
  });
});

describe('nature/holy/ice family registry', () => {
  test('third-wave clips are registered with multi-frame sheets', () => {
    const ids: PvfxClipId[] = ['nature', 'holy', 'ice_cast'];
    for (const id of ids) {
      expect(PVFX_REGISTRY[id]).toBeDefined();
      expect(PVFX_REGISTRY[id].frameCount).toBeGreaterThan(1);
      expect(PVFX_REGISTRY[id].file).toBe(`pvfx_${id}.png`);
    }
  });
});

describe('skillIdToPvfx', () => {
  test('fork abilities use distinct sheets', () => {
    expect(skillIdToPvfx('mag_meteor', 'leap')).toBe('meteor');
    expect(skillIdToPvfx('mag_nova', 'slow_nova')).toBe('frost');
    expect(skillIdToPvfx('war_whirl', 'cleave')).toBe('whirl');
    expect(skillIdToPvfx('mag_spark', 'bolt')).toBe('spark');
  });

  test('nature/holy/ice family skills use family sheets', () => {
    expect(skillIdToPvfx('mys_pulse', 'pulse')).toBe('nature');
    expect(skillIdToPvfx('war_battlecry', 'buff')).toBe('holy');
    expect(skillIdToPvfx('mag_bolt', 'bolt')).toBe('ice_cast');
  });

  test('starters keep kind sheets', () => {
    expect(skillIdToPvfx('war_leap', 'leap')).toBe('leap');
    expect(skillIdToPvfx('mys_seal', 'slow_nova')).toBe('nova');
    expect(skillIdToPvfx('war_cleave', 'cleave')).toBe('slash');
    expect(skillIdToPvfx(undefined, 'bolt')).toBe('cast');
    expect(skillIdToPvfx(undefined, 'leap')).toBe('leap');
  });
});
