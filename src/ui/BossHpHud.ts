import Phaser from 'phaser';
import { getAppliedRenderScale } from '../core/GraphicsQuality';
import { uiFontPx } from '../core/UiFont';
import { bossHpRatio, bossHpStripLabel } from '../systems/BossHpStrip';
import { shouldShowTouchControls } from './TouchControls';

/**
 * Top-center boss name + HP% strip. Hidden until a living rift boss
 * is published; WorldScene clears it on death / zone exit.
 */
export class BossHpHud {
  readonly root: Phaser.GameObjects.Container;
  private readonly scene: Phaser.Scene;
  private readonly bg: Phaser.GameObjects.Rectangle;
  private readonly fill: Phaser.GameObjects.Rectangle;
  private readonly label: Phaser.GameObjects.Text;
  private barW = 280;
  private barH = 18;
  private lastRatio = 1;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.root = scene.add.container(0, 0).setScrollFactor(0).setDepth(10_005);
    this.bg = scene.add
      .rectangle(0, 0, this.barW, this.barH, 0x1a1010, 0.94)
      .setOrigin(0.5, 0.5)
      .setStrokeStyle(2, 0xc07040, 0.95);
    this.fill = scene.add
      .rectangle(0, 0, this.barW - 4, this.barH - 4, 0xe07030, 1)
      .setOrigin(0, 0.5);
    this.label = scene.add
      .text(0, 0, '', {
        fontFamily: 'Consolas, "Courier New", monospace',
        fontSize: `${uiFontPx(
          'hud',
          shouldShowTouchControls() ? 'touch' : 'desktop',
        )}px`,
        color: '#fff0e0',
        resolution: 2,
        stroke: '#2a1008',
        strokeThickness: 3,
      })
      .setOrigin(0.5);
    this.root.add([this.bg, this.fill, this.label]);
    this.root.setVisible(false);
    this.layout();
  }

  layout(): void {
    const touch = shouldShowTouchControls();
    const s = touch ? getAppliedRenderScale() : 1;
    const sw = this.scene.scale.width;
    this.barW = Math.round(
      Math.min(
        touch ? 220 * s : 320,
        Math.max(touch ? 160 * s : 220, sw * 0.36),
      ),
    );
    this.barH = Math.max(12, Math.round((touch ? 16 : 18) * s));
    const y = Math.round((touch ? 10 : 14) * s);
    this.root.setPosition(sw / 2, y + this.barH / 2);
    this.bg.setSize(this.barW, this.barH);
    const fillW = Math.max(2, (this.barW - 4) * this.lastRatio);
    const fillH = Math.max(6, this.barH - 4);
    this.fill.setSize(fillW, fillH);
    this.fill.setPosition(-this.barW / 2 + 2, 0);
    this.label.setFontSize(
      `${touch ? uiFontPx('hud', 'touch') : uiFontPx('hud', 'desktop')}px`,
    );
    this.label.setWordWrapWidth(this.barW - 8);
  }

  show(opts: { name: string; hp: number; maxHp: number }): void {
    this.lastRatio = bossHpRatio(opts.hp, opts.maxHp);
    if (this.lastRatio <= 0.25) this.fill.setFillStyle(0xe04040, 1);
    else if (this.lastRatio <= 0.5) this.fill.setFillStyle(0xe08830, 1);
    else this.fill.setFillStyle(0xe07030, 1);
    this.label.setText(bossHpStripLabel(opts.name, opts.hp, opts.maxHp));
    this.root.setVisible(true);
    this.layout();
  }

  hide(): void {
    this.root.setVisible(false);
  }

  destroy(): void {
    this.root.destroy(true);
  }
}
