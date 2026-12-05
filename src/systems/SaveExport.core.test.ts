import { describe, expect, test } from 'bun:test';
import type { CharacterSave } from '../types/save';
import {
  buildSaveExport,
  parseSaveImport,
  saveExportFilename,
  saveImportConfirmLines,
  stringifySaveExport,
} from './SaveExport';

function sampleSave(over: Partial<CharacterSave> = {}): CharacterSave {
  return {
    version: 5,
    name: 'Ash',
    classId: 'warrior',
    gender: 'male',
    level: 12,
    xp: 100,
    unspentStatPoints: 0,
    unspentSkillPoints: 1,
    skillRanks: {},
    stats: {
      strength: 5,
      dexterity: 3,
      stamina: 4,
      intellect: 1,
    },
    hp: 80,
    maxHp: 100,
    inventory: [],
    equipment: {
      weapon: null,
      hat: null,
      chest: null,
      legs: null,
      feet: null,
      tool: null,
    },
    worldX: 32,
    worldY: 33,
    inRift: false,
    riftSeed: null,
    playTimeSec: 90,
    bounty: null,
    bountyLastKind: null,
    bountyCooldownLeft: 0,
    hubExplored: null,
    riftRun: null,
    ...over,
  };
}

describe('SaveExport', () => {
  test('round-trips envelope through stringify + parse', () => {
    const character = sampleSave();
    const json = stringifySaveExport(buildSaveExport(character, 1));
    const parsed = parseSaveImport(json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.character.name).toBe('Ash');
    expect(parsed.character.level).toBe(12);
    expect(parsed.slot).toBe(1);
  });

  test('accepts bare CharacterSave JSON', () => {
    const parsed = parseSaveImport(JSON.stringify(sampleSave({ name: 'Nix' })));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.character.name).toBe('Nix');
    expect(parsed.slot).toBeNull();
  });

  test('rejects empty / bad JSON / unknown version', () => {
    expect(parseSaveImport('').ok).toBe(false);
    expect(parseSaveImport('{').ok).toBe(false);
    expect(parseSaveImport(JSON.stringify({ version: 99 })).ok).toBe(false);
  });

  test('filename and confirm lines', () => {
    expect(saveExportFilename(sampleSave({ name: 'Rift Lord!' }), 0)).toBe(
      'riftborn-slot1-Rift_Lord.json',
    );
    expect(saveImportConfirmLines(sampleSave())[0]).toContain('Ash');
  });
});
