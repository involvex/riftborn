/** World-shift layers for Game Off SHIFT theme. */

export type ShiftLayerId = 'ash' | 'shadow';

export type ShiftLayerDef = {
  id: ShiftLayerId;
  name: string;
  /** Cold violet tint for shadow; warm neutral for ash. */
  tileTint: number;
  propTint: number;
  overlayAlpha: number;
  hudColor: string;
};

export const SHIFT_LAYERS: Record<ShiftLayerId, ShiftLayerDef> = {
  ash: {
    id: 'ash',
    name: 'Asche',
    tileTint: 0xffffff,
    propTint: 0xffffff,
    overlayAlpha: 0,
    hudColor: '#c8a070',
  },
  shadow: {
    id: 'shadow',
    name: 'Schatten',
    // Softer violet than before — less mud when stacked with overlay.
    tileTint: 0xb0a8e8,
    propTint: 0xc0b4f0,
    overlayAlpha: 0.26,
    hudColor: '#a090ff',
  },
};

export function otherLayer(layer: ShiftLayerId): ShiftLayerId {
  return layer === 'ash' ? 'shadow' : 'ash';
}

/** Enemy default layer; 'both' always interactive. */
export type EnemyShiftLayer = ShiftLayerId | 'both';

export const ENEMY_SHIFT_LAYER: Record<string, EnemyShiftLayer> = {
  ash_scamp: 'ash',
  ash_scout: 'ash',
  ash_bat: 'ash',
  ash_bramble: 'ash',
  shade: 'shadow',
  crawler: 'shadow',
  wisp: 'both',
  rift_lord: 'both',
  // P2 biome boss variants (reskinned rift lords).
  crystal_lord: 'both',
  grove_alpha: 'both',
  salt_warden: 'both',
  // Rift biome foes (E1–E4): theme split keeps both layers dangerous.
  // Goblin + archer read as ash-side raiders; wolf + wraith as shadow stalkers.
  enemy_rift_goblin: 'ash',
  enemy_bone_archer: 'ash',
  enemy_shadow_wolf: 'shadow',
  enemy_rift_wraith: 'shadow',
  // Rift Mender heals on any layer — priority target, not a layer puzzle.
  rift_mender: 'both',
  // Mekai FREE skeletons — bone crew ash-side, hound shadow, king both.
  skeleton_warrior: 'ash',
  skeleton_hound: 'shadow',
  skeleton_king: 'both',
};

export function enemyShiftLayer(defId: string): EnemyShiftLayer {
  return ENEMY_SHIFT_LAYER[defId] ?? 'both';
}

export function enemyActiveOnLayer(
  enemyLayer: EnemyShiftLayer,
  playerLayer: ShiftLayerId,
): boolean {
  return enemyLayer === 'both' || enemyLayer === playerLayer;
}
