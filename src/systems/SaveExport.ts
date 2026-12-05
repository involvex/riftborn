import { migrateCharacterSave } from '../core/SaveMigrate';
import type { CharacterSave } from '../types/save';

export const SAVE_EXPORT_FORMAT = 'riftborn.character' as const;
export const SAVE_EXPORT_FORMAT_VERSION = 1;

/** JSON envelope written by Export save. */
export type SaveExportEnvelope = {
  format: typeof SAVE_EXPORT_FORMAT;
  formatVersion: number;
  exportedAt: string;
  slot: number;
  character: CharacterSave;
};

export type ParseSaveImportOk = {
  ok: true;
  character: CharacterSave;
  slot: number | null;
};

export type ParseSaveImportErr = {
  ok: false;
  error: string;
};

export type ParseSaveImportResult = ParseSaveImportOk | ParseSaveImportErr;

export function buildSaveExport(
  character: CharacterSave,
  slot: number,
  now: Date = new Date(),
): SaveExportEnvelope {
  return {
    format: SAVE_EXPORT_FORMAT,
    formatVersion: SAVE_EXPORT_FORMAT_VERSION,
    exportedAt: now.toISOString(),
    slot: Math.max(0, Math.floor(slot)),
    character,
  };
}

export function stringifySaveExport(envelope: SaveExportEnvelope): string {
  return `${JSON.stringify(envelope, null, 2)}\n`;
}

export function saveExportFilename(
  character: CharacterSave,
  slot: number,
): string {
  const raw = (character.name || 'hero').trim();
  const safe =
    raw
      .replace(/[^\w-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 24) || 'hero';
  return `riftborn-slot${slot + 1}-${safe}.json`;
}

function looksLikeEnvelope(raw: unknown): raw is {
  format?: unknown;
  character?: unknown;
  slot?: unknown;
} {
  return !!raw && typeof raw === 'object';
}

/**
 * Accepts the export envelope or a bare CharacterSave / legacy blob.
 * Always runs `migrateCharacterSave` before returning.
 */
export function parseSaveImport(text: string): ParseSaveImportResult {
  const trimmed = text.trim();
  if (!trimmed) {
    return { ok: false, error: 'Empty file' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed) as unknown;
  } catch {
    return { ok: false, error: 'Not valid JSON' };
  }
  if (!looksLikeEnvelope(parsed)) {
    return { ok: false, error: 'Not a Riftborn save' };
  }

  let slot: number | null = null;
  let body: unknown = parsed;
  if (parsed.format === SAVE_EXPORT_FORMAT) {
    if (!('character' in parsed) || parsed.character == null) {
      return { ok: false, error: 'Missing character data' };
    }
    body = parsed.character;
    if (typeof parsed.slot === 'number' && Number.isFinite(parsed.slot)) {
      slot = Math.max(0, Math.floor(parsed.slot));
    }
  }

  const character = migrateCharacterSave(
    body as Parameters<typeof migrateCharacterSave>[0],
  );
  if (!character) {
    return { ok: false, error: 'Unsupported or corrupt save' };
  }
  if (typeof character.name !== 'string' || !character.name.trim()) {
    return { ok: false, error: 'Save missing character name' };
  }
  if (
    character.classId !== 'warrior' &&
    character.classId !== 'mystic' &&
    character.classId !== 'mage'
  ) {
    return { ok: false, error: 'Save missing class' };
  }
  return { ok: true, character, slot };
}

/** Short confirm copy for the overwrite modal. */
export function saveImportConfirmLines(character: CharacterSave): string[] {
  return [
    `Import ${character.name}?`,
    `Lv ${character.level} · ${character.classId}`,
    '',
    'Overwrites the active slot.',
  ];
}
