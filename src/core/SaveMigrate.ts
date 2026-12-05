import type { CharacterGender } from '../types/game';
import type { CharacterSave } from '../types/save';

/** Coerce legacy non-binary saves to male. */
export function normalizeGender(raw: unknown): CharacterGender {
  return raw === 'female' ? 'female' : 'male';
}

type LegacySave = Omit<
  CharacterSave,
  'version' | 'unspentSkillPoints' | 'skillRanks' | 'gender' | 'riftRun'
> & {
  version: number;
  gender?: CharacterSave['gender'];
  unspentSkillPoints?: number;
  skillRanks?: Record<string, number>;
  riftRun?: CharacterSave['riftRun'];
};

function migrateLegacy(old: LegacySave): CharacterSave {
  const level = old.level ?? 1;
  return {
    version: 5,
    name: old.name,
    classId: old.classId,
    gender: normalizeGender(old.gender),
    level,
    xp: old.xp ?? 0,
    unspentStatPoints: old.unspentStatPoints ?? 0,
    unspentSkillPoints: old.unspentSkillPoints ?? Math.floor(level / 5),
    skillRanks: old.skillRanks ?? {},
    stats: old.stats,
    hp: old.hp,
    maxHp: old.maxHp,
    inventory: old.inventory,
    equipment: old.equipment,
    worldX: old.worldX,
    worldY: old.worldY,
    inRift: old.inRift,
    riftSeed: old.riftSeed,
    playTimeSec: old.playTimeSec,
    bounty: null,
    bountyLastKind: null,
    bountyCooldownLeft: 0,
    hubExplored: null,
    riftRun: null,
  };
}

/** v4 (and loose) saves → v5 with optional riftRun. */
export function migrateCharacterSave(
  raw: LegacySave | CharacterSave,
): CharacterSave | null {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.version === 5) {
    const v5 = raw as CharacterSave;
    return {
      ...v5,
      gender: normalizeGender(v5.gender),
      riftRun: v5.riftRun ?? null,
    };
  }
  if (raw.version === 4) {
    const v4 = raw as LegacySave;
    return {
      version: 5,
      name: v4.name,
      classId: v4.classId,
      gender: normalizeGender(v4.gender),
      level: v4.level,
      xp: v4.xp,
      unspentStatPoints: v4.unspentStatPoints,
      unspentSkillPoints: v4.unspentSkillPoints ?? 0,
      skillRanks: v4.skillRanks ?? {},
      stats: v4.stats,
      hp: v4.hp,
      maxHp: v4.maxHp,
      inventory: v4.inventory,
      equipment: v4.equipment,
      worldX: v4.worldX,
      worldY: v4.worldY,
      inRift: v4.inRift,
      riftSeed: v4.riftSeed,
      playTimeSec: v4.playTimeSec,
      bounty: v4.bounty ?? null,
      bountyLastKind: v4.bountyLastKind ?? null,
      bountyCooldownLeft: v4.bountyCooldownLeft ?? 0,
      hubExplored: v4.hubExplored ?? null,
      riftRun: null,
    };
  }
  if (raw.version < 4) return migrateLegacy(raw as LegacySave);
  return null;
}
