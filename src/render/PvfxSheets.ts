import Phaser from 'phaser';
import { currentGraphicsProfile } from '../core/GraphicsQuality';
import { worldToScreen } from '../core/IsoMath';
import { PVFX_REGISTRY, type PvfxClipId } from './PvfxSheetMap';

export {
  combatBurstToPvfx,
  skillKindToPvfx,
  skillIdToPvfx,
  type CombatBurstKind,
  type PvfxClipId,
} from './PvfxSheetMap';

const TEX = (id: PvfxClipId) => `pvfx_${id}`;
const ANIM = (id: PvfxClipId) => `pvfx_${id}_play`;

/** Preload lit/grid sprite sheets under public/assets/vfx/sheets. */
export function preloadPvfxSheets(scene: Phaser.Scene): void {
  for (const id of Object.keys(PVFX_REGISTRY) as PvfxClipId[]) {
    const entry = PVFX_REGISTRY[id];
    scene.load.spritesheet(TEX(id), `assets/vfx/sheets/${entry.file}`, {
      frameWidth: entry.frameWidth,
      frameHeight: entry.frameHeight,
    });
  }
}

function ensureAnim(scene: Phaser.Scene, id: PvfxClipId): void {
  const key = ANIM(id);
  if (scene.anims.exists(key)) return;
  const entry = PVFX_REGISTRY[id];
  if (!scene.textures.exists(TEX(id))) return;
  scene.anims.create({
    key,
    frames: scene.anims.generateFrameNumbers(TEX(id), {
      start: 0,
      end: entry.frameCount - 1,
    }),
    frameRate: entry.frameRate,
    repeat: 0,
  });
}

let liveSheets = 0;

/**
 * One-shot animated PVFX at world coords. Returns false when the sheet
 * is missing / capped so callers can fall back to static bursts.
 */
export function playPvfxSheet(
  scene: Phaser.Scene,
  worldX: number,
  worldY: number,
  id: PvfxClipId,
  opts?: {
    facing?: 1 | -1;
    scale?: number;
    depth?: number;
    offsetY?: number;
  },
): boolean {
  const profile = currentGraphicsProfile();
  if (liveSheets >= profile.particleCap) return false;
  const texKey = TEX(id);
  if (!scene.textures.exists(texKey)) return false;
  ensureAnim(scene, id);
  if (!scene.anims.exists(ANIM(id))) return false;

  const { screenX, screenY } = worldToScreen(worldX, worldY);
  const facing = opts?.facing ?? 1;
  const low = profile.tier === 'low';
  const scale = opts?.scale ?? (low ? 0.85 : 1.15);
  const spr = scene.add
    .sprite(screenX + facing * 6, screenY - (opts?.offsetY ?? 16), texKey, 0)
    .setDepth(opts?.depth ?? 9_600)
    .setScale(scale)
    .setBlendMode(Phaser.BlendModes.ADD);
  if (facing < 0) spr.setFlipX(true);

  liveSheets += 1;
  spr.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
    liveSheets = Math.max(0, liveSheets - 1);
    spr.destroy();
  });
  spr.play(ANIM(id));
  return true;
}
