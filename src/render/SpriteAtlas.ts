import Phaser from 'phaser';
import type { CharacterClassId, CharacterGender } from '../types/game';
import {
  CORE_FRAMES,
  DEATH_COUNT,
  HIT_COUNT,
  TOTAL_FRAMES,
  animRangeForRow,
  deathMotion,
  hitMotion,
  octantSheetRow,
  sheetRowCount,
} from './AnimFrames';

/** Procedural fallback frame size. */
const FW = 48;
const FH = 48;
/** Painted sheet frame size (scripts/process-sprites.mjs). */
export const PAINTED_FW = 128;
export const PAINTED_FH = 128;
/** idle / walk / attack / hit / death */
const FRAMES = TOTAL_FRAMES;

const SHEET_KEYS = [
  'spr_player_male',
  'spr_player_female',
  'spr_player_nonbinary',
  'spr_player_mage',
  'spr_player_mystic',
  'spr_shade',
  'spr_crawler',
  'spr_wisp',
  'spr_bat',
  'spr_rift_lord',
  'spr_enemy_rift_goblin',
  'spr_enemy_shadow_wolf',
  'spr_enemy_bone_archer',
  'spr_enemy_rift_wraith',
  'spr_crystal_lord',
  'spr_grove_alpha',
  'spr_salt_warden',
  'spr_ash_scout',
  'spr_ash_bramble',
  'spr_rift_mender',
  'spr_skeleton_warrior',
  'spr_skeleton_hound',
  'spr_skeleton_king',
] as const;

const NODE_KEYS = ['spr_tree', 'spr_vein'] as const;

type Palette = {
  outline: string;
  skin: string;
  hair: string;
  cloth: string;
  accent: string;
  boot: string;
};

let ready = false;
const paintedKeys = new Set<string>();

export function preloadGameSprites(scene: Phaser.Scene): void {
  for (const key of SHEET_KEYS) {
    scene.load.spritesheet(key, `assets/sprites/game/${key}.png`, {
      frameWidth: PAINTED_FW,
      frameHeight: PAINTED_FH,
    });
  }
  for (const key of NODE_KEYS) {
    scene.load.image(key, `assets/sprites/game/${key}.png`);
  }
}

export function ensureGameSprites(scene: Phaser.Scene): void {
  if (ready && scene.textures.exists('spr_player_male')) {
    registerAnims(scene);
    return;
  }

  for (const key of SHEET_KEYS) {
    if (scene.textures.exists(key) && textureLooksPainted(scene, key)) {
      paintedKeys.add(key);
      continue;
    }
    // Missing/broken load → procedural placeholder
    if (scene.textures.exists(key)) scene.textures.remove(key);
    if (key.startsWith('spr_player')) {
      generatePlayer(scene, key, paletteForPlayer(key));
    } else if (key === 'spr_crawler') {
      generateEnemy(scene, key, '#8A7A60', '#C4B080', 'crawler');
    } else if (key === 'spr_wisp') {
      generateEnemy(scene, key, '#E07040', '#FFB070', 'wisp');
    } else if (key === 'spr_bat') {
      generateEnemy(scene, key, '#5A3A7A', '#A080C0', 'wisp');
    } else if (key === 'spr_rift_lord') {
      generateEnemy(scene, key, '#2A80C0', '#6EC6FF', 'lord');
    } else if (key === 'spr_enemy_rift_goblin') {
      generateEnemy(scene, key, '#6A4A3A', '#8A5A4A', 'shade');
    } else if (key === 'spr_enemy_shadow_wolf') {
      generateEnemy(scene, key, '#3A3A4A', '#5A5A6A', 'wisp');
    } else if (key === 'spr_enemy_bone_archer') {
      generateEnemy(scene, key, '#9A8A7A', '#C4B090', 'shade');
    } else if (key === 'spr_enemy_rift_wraith') {
      generateEnemy(scene, key, '#7A9AA0', '#A0C8D0', 'wisp');
    } else if (key === 'spr_crystal_lord') {
      generateEnemy(scene, key, '#4DB6FF', '#A8E0FF', 'lord');
    } else if (key === 'spr_grove_alpha') {
      generateEnemy(scene, key, '#4A8030', '#6ABF5A', 'wisp');
    } else if (key === 'spr_salt_warden') {
      generateEnemy(scene, key, '#D8D0C0', '#E8D8A0', 'lord');
    } else if (key === 'spr_ash_scout') {
      generateEnemy(scene, key, '#6A5A48', '#D4A060', 'shade');
    } else if (key === 'spr_ash_bramble') {
      generateEnemy(scene, key, '#5A9A48', '#6ABF5A', 'crawler');
    } else if (key === 'spr_rift_mender') {
      generateEnemy(scene, key, '#5AC08A', '#A0E8B8', 'wisp');
    } else if (key === 'spr_skeleton_warrior') {
      generateEnemy(scene, key, '#C8C0B0', '#E8E0D0', 'shade');
    } else if (key === 'spr_skeleton_hound') {
      generateEnemy(scene, key, '#B0A898', '#D0C8B8', 'wisp');
    } else if (key === 'spr_skeleton_king') {
      generateEnemy(scene, key, '#D4B060', '#F0E0A0', 'lord');
    } else {
      generateEnemy(scene, key, '#5A3A6A', '#8A5A9A', 'shade');
    }
  }

  for (const key of NODE_KEYS) {
    if (scene.textures.exists(key)) {
      paintedKeys.add(key);
      continue;
    }
    generateNode(scene, key, key === 'spr_tree');
  }

  registerAnims(scene);
  ready = true;
}

export function isPaintedSprite(key: string): boolean {
  return paintedKeys.has(key);
}

export function playerSpriteKey(
  gender: CharacterGender,
  classId?: CharacterClassId,
): string {
  if (classId === 'mage') return 'spr_player_mage';
  if (classId === 'mystic') return 'spr_player_mystic';
  if (gender === 'female') return 'spr_player_female';
  return 'spr_player_male';
}

export function enemySpriteKey(defId: string): string {
  if (defId === 'ash_scamp') return 'spr_shade';
  if (defId === 'ash_scout') return 'spr_ash_scout';
  if (defId === 'ash_bat') return 'spr_bat';
  if (defId === 'ash_bramble') return 'spr_ash_bramble';
  if (defId === 'crawler') return 'spr_crawler';
  if (defId === 'wisp') return 'spr_wisp';
  if (defId === 'rift_lord') return 'spr_rift_lord';
  if (defId === 'crystal_lord') return 'spr_crystal_lord';
  if (defId === 'grove_alpha') return 'spr_grove_alpha';
  if (defId === 'salt_warden') return 'spr_salt_warden';
  if (defId === 'enemy_rift_goblin') return 'spr_enemy_rift_goblin';
  if (defId === 'enemy_shadow_wolf') return 'spr_enemy_shadow_wolf';
  if (defId === 'enemy_bone_archer') return 'spr_enemy_bone_archer';
  if (defId === 'enemy_rift_wraith') return 'spr_enemy_rift_wraith';
  if (defId === 'rift_mender') return 'spr_rift_mender';
  if (defId === 'skeleton_warrior') return 'spr_skeleton_warrior';
  if (defId === 'skeleton_hound') return 'spr_skeleton_hound';
  if (defId === 'skeleton_king') return 'spr_skeleton_king';
  return 'spr_shade';
}

function textureLooksPainted(scene: Phaser.Scene, key: string): boolean {
  const tex = scene.textures.get(key);
  const frame = tex.get(0);
  return frame && frame.width >= 96;
}

function paletteForPlayer(key: string): Palette {
  if (key.includes('female')) {
    return {
      outline: '#1a1410',
      skin: '#d4b896',
      hair: '#3a2818',
      cloth: '#6a4a5a',
      accent: '#a87888',
      boot: '#3a2820',
    };
  }
  if (key.includes('mage')) {
    return {
      outline: '#1a1410',
      skin: '#c4a574',
      hair: '#2a3040',
      cloth: '#3a5070',
      accent: '#5a8fd4',
      boot: '#2a3038',
    };
  }
  if (key.includes('mystic')) {
    return {
      outline: '#1a1410',
      skin: '#c9b8a0',
      hair: '#3a5060',
      cloth: '#4a5a6a',
      accent: '#6a8a9a',
      boot: '#2a3038',
    };
  }
  return {
    outline: '#1a1410',
    skin: '#c4a574',
    hair: '#2a2018',
    cloth: '#5a6a4a',
    accent: '#8a9a6a',
    boot: '#3a3028',
  };
}

function registerAnims(scene: Phaser.Scene): void {
  const kinds = [
    { kind: 'idle' as const, rate: 6, loop: true },
    { kind: 'walk' as const, rate: 18, loop: true },
    { kind: 'attack' as const, rate: 20, loop: false },
    { kind: 'hit' as const, rate: 14, loop: false },
    { kind: 'death' as const, rate: 10, loop: false },
  ];
  const octants = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'] as const;

  for (const key of SHEET_KEYS) {
    if (!scene.textures.exists(key)) continue;
    const frameTotal = textureFrameCount(scene, key);
    const rows = sheetRowCount(frameTotal);
    const maxFrame = frameTotal - 1;

    for (const { kind, rate, loop } of kinds) {
      const base = animRangeForRow(kind, 0);
      if (maxFrame < base.end) continue;
      // Un-suffixed keys always point at row 0 (1-row sheets + fallback).
      addAnim(scene, `${key}_${kind}`, key, base.start, base.end, rate, loop);
      if (rows <= 1) continue;
      for (const oct of octants) {
        const row = octantSheetRow(oct, rows);
        const range = animRangeForRow(kind, row);
        if (maxFrame < range.end) continue;
        addAnim(
          scene,
          `${key}_${kind}_${oct}`,
          key,
          range.start,
          range.end,
          rate,
          loop,
        );
      }
    }
  }
}

function textureFrameCount(scene: Phaser.Scene, key: string): number {
  const tex = scene.textures.get(key);
  // Phaser lists __BASE plus numbered frames.
  return Math.max(0, tex.frameTotal - 1);
}

/** True when `${key}_hit` / `_death` anims exist. */
export function hasCombatAnims(scene: Phaser.Scene, key: string): boolean {
  return scene.anims.exists(`${key}_hit`) && scene.anims.exists(`${key}_death`);
}

function addAnim(
  scene: Phaser.Scene,
  key: string,
  texture: string,
  start: number,
  end: number,
  rate: number,
  loop: boolean,
): void {
  if (scene.anims.exists(key)) {
    scene.anims.remove(key);
  }
  scene.anims.create({
    key,
    frames: scene.anims.generateFrameNumbers(texture, { start, end }),
    frameRate: rate,
    repeat: loop ? -1 : 0,
  });
}

function generatePlayer(scene: Phaser.Scene, key: string, pal: Palette): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex = scene.textures.createCanvas(key, FW * FRAMES, FH);
  if (!tex) return;
  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = false;

  for (let f = 0; f < CORE_FRAMES; f++) {
    const ox = f * FW;
    const bob = f < 4 ? Math.sin((f / 4) * Math.PI * 2) * 2.8 : 0;
    const walkPhase = f >= 4 && f < 10 ? (f - 4) / 6 : 0;
    const atk = f >= 10 ? (f - 10) / 3 : 0;
    drawPlayerFrame(ctx, ox, bob, walkPhase, atk, pal, f);
  }
  paintDerivedCombat(ctx, FW, FH, CORE_FRAMES);

  tex.refresh();
  for (let i = 0; i < FRAMES; i++) {
    tex.add(i, 0, i * FW, 0, FW, FH);
  }
}

function drawPlayerFrame(
  ctx: CanvasRenderingContext2D,
  ox: number,
  bob: number,
  walk: number,
  atk: number,
  pal: Palette,
  frame: number,
): void {
  const lean =
    frame >= 4 && frame < 10 ? Math.sin(walk * Math.PI * 2) * 2.5 : 0;
  const cy = 28 + bob;
  const legSwing =
    frame >= 4 && frame < 10 ? Math.sin(walk * Math.PI * 2) * 7 : 0;
  const armSwing =
    frame >= 10
      ? -10 - atk * 18
      : frame >= 4 && frame < 10
        ? Math.sin(walk * Math.PI * 2 + Math.PI) * 5
        : 0;
  const bodyX = ox + lean;

  // Foot disc removed — real ground tiles carry that look now

  ctx.fillStyle = pal.boot;
  fillRect(ctx, ox + 18 + legSwing * 0.3, cy + 6, 5, 8);
  fillRect(ctx, ox + 25 - legSwing * 0.3, cy + 6, 5, 8);

  ctx.fillStyle = pal.cloth;
  fillRect(ctx, bodyX + 16, cy - 8, 16, 16);
  ctx.fillStyle = pal.accent;
  fillRect(ctx, bodyX + 18, cy - 4, 12, 6);

  ctx.fillStyle = pal.skin;
  fillRect(ctx, bodyX + 12, cy - 6 + armSwing * 0.15, 5, 10);
  fillRect(ctx, bodyX + 31, cy - 6 - armSwing * 0.1, 5, 10);

  if (frame >= 10) {
    ctx.strokeStyle = '#c4a574';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(bodyX + 34, cy - 2);
    ctx.lineTo(bodyX + 34 + atk * 20, cy - 12 - atk * 10);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#a09070';
    fillRect(ctx, bodyX + 33, cy - 4, 3, 12);
  }

  ctx.fillStyle = pal.skin;
  circle(ctx, bodyX + 24, cy - 14, 7);
  ctx.fillStyle = pal.hair;
  ellipse(ctx, bodyX + 24, cy - 18, 9, 5);

  ctx.strokeStyle = pal.outline;
  ctx.lineWidth = 1;
  ctx.strokeRect(bodyX + 16.5, cy - 7.5, 15, 15);
}

function generateEnemy(
  scene: Phaser.Scene,
  key: string,
  body: string,
  glow: string,
  kind: 'shade' | 'crawler' | 'wisp' | 'lord',
): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex = scene.textures.createCanvas(key, FW * FRAMES, FH);
  if (!tex) return;
  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = false;

  for (let f = 0; f < CORE_FRAMES; f++) {
    const ox = f * FW;
    const bob = f < 4 ? Math.sin((f / 4) * Math.PI * 2) * 2 : 0;
    const walk = f >= 4 && f < 10 ? (f - 4) / 6 : 0;
    const atk = f >= 10 ? (f - 10) / 3 : 0;
    drawEnemyFrame(ctx, ox, bob, walk, atk, body, glow, kind, f);
  }
  paintDerivedCombat(ctx, FW, FH, CORE_FRAMES);

  tex.refresh();
  for (let i = 0; i < FRAMES; i++) {
    tex.add(i, 0, i * FW, 0, FW, FH);
  }
}

/** Copy core cells into hit/death slots with squash / flash / dissolve. */
function paintDerivedCombat(
  ctx: CanvasRenderingContext2D,
  cellW: number,
  cellH: number,
  coreCount: number,
): void {
  for (let i = 0; i < HIT_COUNT; i++) {
    const src = i <= 0 ? 13 : 0;
    const m = hitMotion(i);
    blitTransformed(
      ctx,
      src * cellW,
      0,
      coreCount * cellW + i * cellW,
      0,
      cellW,
      cellH,
      m.squashX,
      m.squashY,
      m.knockPx,
      Math.round((1 - m.squashY) * 6),
      m.flash,
      1,
    );
  }
  for (let i = 0; i < DEATH_COUNT; i++) {
    const m = deathMotion(i);
    const srcX = i <= 1 ? (coreCount + 0) * cellW : 0;
    blitTransformed(
      ctx,
      srcX,
      0,
      (coreCount + HIT_COUNT + i) * cellW,
      0,
      cellW,
      cellH,
      m.shrink,
      m.shrink,
      m.scatterX,
      m.settleY,
      0,
      m.alpha,
    );
  }
}

function blitTransformed(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  dx: number,
  dy: number,
  w: number,
  h: number,
  scaleX: number,
  scaleY: number,
  ox: number,
  oy: number,
  flash: number,
  alpha: number,
): void {
  const tmp = ctx.getImageData(sx, sy, w, h);
  const out = ctx.createImageData(w, h);
  const cx = w / 2;
  const cy = h * 0.88;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const srcX = Math.round((x - cx - ox) / scaleX + cx);
      const srcY = Math.round((y - cy - oy) / scaleY + cy);
      if (srcX < 0 || srcY < 0 || srcX >= w || srcY >= h) continue;
      if (alpha < 0.55 && (x + y) % 3 === 0) continue;
      const si = (srcY * w + srcX) * 4;
      const di = (y * w + x) * 4;
      let r = tmp.data[si];
      let g = tmp.data[si + 1];
      let b = tmp.data[si + 2];
      const a = Math.round(tmp.data[si + 3] * alpha);
      if (flash > 0) {
        r = Math.min(255, Math.round(r + (255 - r) * flash));
        g = Math.min(255, Math.round(g + (255 - g) * flash));
        b = Math.min(255, Math.round(b + (255 - b) * flash));
      }
      out.data[di] = r;
      out.data[di + 1] = g;
      out.data[di + 2] = b;
      out.data[di + 3] = a;
    }
  }
  ctx.putImageData(out, dx, dy);
}

function drawEnemyFrame(
  ctx: CanvasRenderingContext2D,
  ox: number,
  bob: number,
  walk: number,
  atk: number,
  body: string,
  glow: string,
  kind: 'shade' | 'crawler' | 'wisp' | 'lord',
  frame: number,
): void {
  const cx = ox + 24;
  const cy = 28 + bob;
  // Foot disc removed — real ground tiles carry that look now

  if (kind === 'wisp') {
    const pulse = 1 + Math.sin((frame / FRAMES) * Math.PI * 2) * 0.15;
    ctx.fillStyle = glow;
    ctx.globalAlpha = 0.45;
    circle(ctx, cx, cy - 4, 14 * pulse);
    ctx.globalAlpha = 1;
    ctx.fillStyle = body;
    circle(ctx, cx, cy - 4, 8 * pulse);
    ctx.fillStyle = '#fff8e0';
    circle(ctx, cx - 2, cy - 6, 2);
    if (frame >= 10) {
      ctx.strokeStyle = glow;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy - 4, 12 + atk * 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    return;
  }

  if (kind === 'crawler') {
    const stretch =
      frame >= 4 && frame < 10 ? Math.sin(walk * Math.PI * 2) * 3 : 0;
    ctx.fillStyle = body;
    ellipse(ctx, cx, cy, 16 + stretch, 9);
    ctx.fillStyle = glow;
    circle(ctx, cx + 8, cy - 2, 4);
    ctx.fillStyle = '#1a1010';
    circle(ctx, cx + 9, cy - 3, 1.5);
    ctx.strokeStyle = body;
    ctx.lineWidth = 2;
    for (let i = -2; i <= 2; i++) {
      const swing = frame >= 4 ? Math.sin(walk * Math.PI * 2 + i) * 3 : 0;
      ctx.beginPath();
      ctx.moveTo(cx + i * 4, cy + 4);
      ctx.lineTo(cx + i * 5 + swing, cy + 12);
      ctx.stroke();
    }
    if (frame >= 10) {
      ctx.fillStyle = glow;
      ellipse(ctx, cx + 10 + atk * 8, cy, 8, 5);
    }
    return;
  }

  const scale = kind === 'lord' ? 1.35 : 1;
  ctx.fillStyle = body;
  ellipse(ctx, cx, cy, 12 * scale, 10 * scale);
  ctx.fillStyle = '#1a1020';
  if (kind === 'lord') {
    fillRect(ctx, cx - 10, cy - 18, 6, 10);
    fillRect(ctx, cx + 4, cy - 18, 6, 10);
    ctx.fillStyle = glow;
    ellipse(ctx, cx, cy - 6, 10, 8);
  } else {
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy - 2);
    ctx.lineTo(cx, cy - 16);
    ctx.lineTo(cx + 10, cy - 2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = glow;
  circle(ctx, cx - 3, cy - 2, 2 * scale);
  circle(ctx, cx + 3, cy - 2, 2 * scale);

  const drift = frame >= 4 && frame < 10 ? Math.sin(walk * Math.PI * 2) * 2 : 0;
  ctx.fillStyle = body;
  ctx.globalAlpha = 0.5;
  ellipse(ctx, cx + drift, cy + 6, 8 * scale, 4);
  ctx.globalAlpha = 1;

  if (frame >= 10) {
    ctx.strokeStyle = glow;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 14 * scale + atk * 6, -0.4, Math.PI * 0.6);
    ctx.stroke();
  }
}

function generateNode(scene: Phaser.Scene, key: string, isTree: boolean): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex = scene.textures.createCanvas(key, FW, FH);
  if (!tex) return;
  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = false;
  // Foot disc removed — real ground tiles carry that look now

  if (isTree) {
    ctx.fillStyle = '#4a3020';
    fillRect(ctx, 20, 22, 8, 18);
    ctx.fillStyle = '#2E5A3C';
    circle(ctx, 24, 16, 14);
    ctx.fillStyle = '#3a7a4c';
    circle(ctx, 18, 14, 7);
    circle(ctx, 30, 18, 8);
  } else {
    ctx.fillStyle = '#5a6a7a';
    ctx.beginPath();
    ctx.moveTo(24, 8);
    ctx.lineTo(10, 36);
    ctx.lineTo(38, 36);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6ec6ff';
    circle(ctx, 24, 24, 5);
    ctx.fillStyle = '#a0e0ff';
    circle(ctx, 24, 24, 2);
  }

  tex.refresh();
}

function fillRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function circle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function ellipse(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}
