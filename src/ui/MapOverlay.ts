import Phaser from 'phaser';
import { audioBus } from '../core/AudioBus';
import { formatHotkey } from '../core/Hotkeys';
import { uiFont, uiPanelSize } from '../core/UiScale';
import {
  MAP_CELL_COLOR,
  MAP_MARKER_COLOR,
  mapMarkerPiercesFog,
  type MapSnapshot,
} from './MapModel';
import { shouldShowTouchControls } from './TouchControls';
import {
  attachOverlayDismiss,
  makePanelHitBlock,
  type OverlayDismissHandles,
} from './OverlayDismiss';

const LEGEND: { kind: keyof typeof MAP_MARKER_COLOR; label: string }[] = [
  { kind: 'player', label: 'You' },
  { kind: 'npc', label: 'NPC' },
  { kind: 'poi', label: 'POI' },
  { kind: 'chest', label: 'Chest' },
  { kind: 'elite', label: 'Elite' },
  { kind: 'champion', label: 'Spur' },
  { kind: 'boss', label: 'Boss' },
  { kind: 'portal', label: 'Portal' },
];

/** Full-screen top-down map (toggle M). */
export class MapOverlay {
  readonly root: Phaser.GameObjects.Container;
  private readonly scene: Phaser.Scene;
  private readonly bg: Phaser.GameObjects.Rectangle;
  private readonly title: Phaser.GameObjects.Text;
  private readonly terrain: Phaser.GameObjects.Graphics;
  private readonly marks: Phaser.GameObjects.Graphics;
  /** Reused text objects for marker labels (npc/poi/portal/champion). */
  private readonly labelPool: Phaser.GameObjects.Text[] = [];
  private readonly legend: Phaser.GameObjects.Text;
  private readonly hint: Phaser.GameObjects.Text;
  private mapW = 420;
  private mapH = 420;
  open = false;
  private snap: MapSnapshot | null = null;
  private dismiss!: OverlayDismissHandles;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.root = scene.add.container(0, 0).setScrollFactor(0).setDepth(10_040);
    this.bg = scene.add.rectangle(0, 0, 520, 560, 0x0e1218, 0.97);
    this.bg.setStrokeStyle(2, 0xc4a574, 0.85);
    makePanelHitBlock(this.bg);
    this.title = scene.add
      .text(0, 0, 'World Map', {
        fontFamily: 'Georgia, serif',
        fontSize: '22px',
        color: '#e8e4d8',
      })
      .setOrigin(0.5);
    this.terrain = scene.add.graphics();
    this.marks = scene.add.graphics();
    for (let i = 0; i < 24; i++) {
      const label = scene.add
        .text(0, 0, '', {
          fontFamily: 'Segoe UI, sans-serif',
          fontSize: '12px',
          color: '#e8e4d8',
          backgroundColor: 'rgba(5,6,8,0.75)',
          padding: { x: 3, y: 1 },
        })
        .setOrigin(0, 0.5)
        .setVisible(false);
      this.labelPool.push(label);
      this.root.add(label);
    }
    this.legend = scene.add
      .text(0, 0, '', {
        fontFamily: 'Segoe UI, sans-serif',
        fontSize: '12px',
        color: '#8a9aaa',
        align: 'center',
      })
      .setOrigin(0.5);
    this.hint = scene.add
      .text(0, 0, '', {
        fontFamily: 'Segoe UI, sans-serif',
        fontSize: '13px',
        color: '#8a9aaa',
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    this.hint.on('pointerup', () => this.hide());
    this.root.add([
      this.bg,
      this.title,
      this.terrain,
      this.marks,
      this.legend,
      this.hint,
    ]);
    // Pool was created before bg/legend — lift labels above them.
    for (const label of this.labelPool) this.root.bringToTop(label);
    this.dismiss = attachOverlayDismiss(scene, this.root, () => this.hide());
    this.root.setVisible(false);
    this.layout();
  }

  layout(): void {
    const touch = shouldShowTouchControls();
    const { w, h } = uiPanelSize(
      this.scene,
      touch ? 0.96 : 0.88,
      touch ? 0.94 : 0.88,
      touch ? 720 : 560,
      touch ? 640 : 620,
    );
    this.bg.setSize(w, h);
    this.title.setPosition(0, -h / 2 + (touch ? 22 : 26));
    this.title.setStyle({
      fontSize: uiFont(this.scene, touch ? 18 : 22, 14, 26),
    });
    const chrome = touch ? 110 : 140;
    this.mapW = Math.min(w - (touch ? 28 : 48), h - chrome);
    this.mapH = this.mapW;
    for (const label of this.labelPool) {
      label.setFontSize(touch ? 13 : 12);
    }
    this.legend.setPosition(0, h / 2 - (touch ? 56 : 72));
    this.legend.setFontSize(touch ? 11 : 12);
    this.hint.setPosition(0, h / 2 - (touch ? 22 : 28));
    this.hint.setStyle({
      fontFamily: 'Segoe UI, sans-serif',
      fontSize: touch ? '15px' : '13px',
      color: '#8a9aaa',
      backgroundColor: touch ? '#1a2838' : '',
      padding: touch ? { x: 12, y: 8 } : { x: 0, y: 0 },
    });
    this.hint.setText(
      touch ? 'Tap here to close' : `Close (${formatHotkey('map')} / Esc)`,
    );
    this.dismiss.layout(w, h);
    this.root.setPosition(
      this.scene.scale.width / 2,
      this.scene.scale.height / 2,
    );
    if (this.snap) this.redraw(this.snap);
  }

  show(snap: MapSnapshot | null): void {
    if (snap) this.snap = snap;
    this.layout();
    this.root.setVisible(true);
    this.open = true;
    audioBus.uiClick();
  }

  hide(): void {
    this.root.setVisible(false);
    this.open = false;
  }

  toggle(snap: MapSnapshot | null): void {
    if (this.open) this.hide();
    else this.show(snap);
  }

  apply(snap: MapSnapshot): void {
    this.snap = snap;
    if (this.open) this.redraw(snap);
  }

  private redraw(snap: MapSnapshot): void {
    this.terrain.clear();
    this.marks.clear();
    const tw = this.mapW / snap.width;
    const th = this.mapH / snap.height;
    const ox = -this.mapW / 2;
    const oy = -this.mapH / 2 + 8;

    const explored = snap.explored;
    for (let y = 0; y < snap.height; y++) {
      for (let x = 0; x < snap.width; x++) {
        const i = y * snap.width + x;
        const kind = explored && !explored[i] ? 'fog' : snap.cells[i]!;
        this.terrain.fillStyle(MAP_CELL_COLOR[kind], 1);
        this.terrain.fillRect(ox + x * tw, oy + y * th, tw + 0.4, th + 0.4);
      }
    }

    this.terrain.lineStyle(1, 0x4a5568, 0.6);
    this.terrain.strokeRect(ox, oy, this.mapW, this.mapH);

    let labelIdx = 0;
    for (const m of snap.markers) {
      if (m.kind === 'player') continue;
      if (explored && !mapMarkerPiercesFog(m.kind)) {
        const mx = Math.floor(m.x);
        const my = Math.floor(m.y);
        if (
          mx < 0 ||
          my < 0 ||
          mx >= snap.width ||
          my >= snap.height ||
          !explored[my * snap.width + mx]
        ) {
          continue;
        }
      }
      const px = ox + m.x * tw;
      const py = oy + m.y * th;
      if (m.label && labelIdx < this.labelPool.length) {
        const label = this.labelPool[labelIdx++]!;
        label.setText(m.label);
        label.setPosition(px + 7, py);
        label.setVisible(true);
      }
      if (m.kind === 'champion') {
        const rr = Math.max(5, tw * 0.5);
        this.marks.lineStyle(2, MAP_MARKER_COLOR.champion, 0.85);
        this.marks.strokeCircle(px, py, rr + 2);
        this.marks.fillStyle(MAP_MARKER_COLOR.champion, 1);
        this.marks.fillCircle(px, py, rr * 0.55);
        continue;
      }
      const alpha = m.kind === 'mob' ? 0.4 : 1;
      const r =
        m.kind === 'boss'
          ? Math.max(4, tw * 0.45)
          : m.kind === 'portal'
            ? Math.max(3.5, tw * 0.4)
            : Math.max(2.5, tw * 0.28);
      this.marks.fillStyle(MAP_MARKER_COLOR[m.kind], alpha);
      this.marks.fillCircle(px, py, r);
    }

    for (let i = labelIdx; i < this.labelPool.length; i++) {
      this.labelPool[i]!.setVisible(false);
    }

    const player = snap.markers.find((m) => m.kind === 'player');
    if (player) {
      const px = ox + player.x * tw;
      const py = oy + player.y * th;
      const s = Math.max(5, tw * 0.55);
      this.marks.fillStyle(MAP_MARKER_COLOR.player, 1);
      this.marks.fillTriangle(
        px,
        py - s,
        px - s * 0.7,
        py + s * 0.6,
        px + s * 0.7,
        py + s * 0.6,
      );
    }

    this.title.setText(snap.inRift ? 'Rift Map' : 'Hub Map');
    this.legend.setText(
      LEGEND.map((l) =>
        l.kind === 'portal' && !snap.inRift ? 'Obelisk' : l.label,
      ).join('  ·  ') + (snap.inRift ? '  ·  mobs' : ''),
    );
  }
}
