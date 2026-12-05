import Phaser from 'phaser';
import { audioBus } from '../core/AudioBus';
import { classLabel, resolveGearClass } from '../systems/ItemGen';
import { gearSellValue, stackSellValue } from '../systems/Economy';
import {
  buildGearTooltipLines,
  type TooltipLine,
} from '../systems/GearCompare';
import { Events, gameEvents } from '../core/EventBus';
import { getItemDef } from '../systems/InventorySystem';
import { gameState } from '../systems/GameState';
import {
  canRerollAffixes,
  rerollGearAffixes,
  REROLL_BUTTON_LABEL,
  REROLL_SHARD_COST,
} from '../systems/AffixReroll';
import {
  BAG_FILTER_CHIPS,
  bagFilterDisplayCount,
  filterBagIndices,
  type BagFilterId,
} from '../systems/BagFilter';
import { getRiftElixirDef, isRiftElixirId } from '../systems/RiftElixir';
import { addSlotIcon } from '../render/ItemIcons';
import type { EquipmentSlots, InventorySlot } from '../types/save';
import { uiFont, uiLayoutSpace, uiPx } from '../core/UiScale';
import { autoSellThresholdLabel, settingsStore } from '../core/SettingsStore';
import type { GearInstance } from '../types/game';
import {
  attachOverlayDismiss,
  makePanelHitBlock,
  type OverlayDismissHandles,
} from './OverlayDismiss';
import { shouldShowTouchControls } from './TouchControls';
import {
  computeInventoryLayout,
  ellipsizeToWidth,
  inventoryPanelFromViewport,
  scaleInventoryLayout,
  type InventoryLayout,
} from './InventoryLayout';

type EqKey = keyof EquipmentSlots;

const UI_FONT = 'Consolas, "Courier New", monospace';

/**
 * Bag UI: equipment + grid + detail band via computeInventoryLayout
 * (no overlap; short panels put detail beside the bag).
 */
export class InventoryPanel {
  readonly root: Phaser.GameObjects.Container;
  private readonly scene: Phaser.Scene;
  private gridRoot: Phaser.GameObjects.Container;
  private bagCellsRoot: Phaser.GameObjects.Container;
  private eqRoot: Phaser.GameObjects.Container;
  private detailRoot: Phaser.GameObjects.Container;
  private hintRoot: Phaser.GameObjects.Container;
  private rerollRoot: Phaser.GameObjects.Container;
  private detailBg!: Phaser.GameObjects.Rectangle;
  private title!: Phaser.GameObjects.Text;
  private bg!: Phaser.GameObjects.Rectangle;
  private closeBtn!: Phaser.GameObjects.Text;
  private selectedIndex: number | null = null;
  private lastClickIndex: number | null = null;
  private lastClickAt = 0;
  private panelW = 800;
  private panelH = 560;
  /** CSS → buffer scale. Fonts use this so Low graphics stays readable. */
  private uiScale = 1;
  private dismiss!: OverlayDismissHandles;
  private lastLayout: InventoryLayout | null = null;
  /** Pixel scroll into the bag grid (scrollable layouts only). */
  private bagScrollY = 0;
  /** Active bag chip filter (display-only; Sort still reorders the full bag). */
  private bagFilter: BagFilterId = 'all';
  /** Desktop drag-to-equip ghost (touch keeps double-tap only). */
  private itemDrag: {
    kind: 'gear' | 'tool';
    uid?: string;
    itemId?: string;
    ghost: Phaser.GameObjects.Container;
  } | null = null;
  private itemDragMoved = false;
  private eqDropZones: {
    key: EqKey;
    zone: Phaser.GameObjects.Rectangle;
  }[] = [];
  open = false;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.root = scene.add.container(0, 0).setScrollFactor(0).setDepth(10_025);
    this.bg = scene.add.rectangle(0, 0, 100, 100, 0x0a0e14, 0.98);
    this.bg.setStrokeStyle(2, 0xd0b070, 0.95);
    makePanelHitBlock(this.bg);
    this.title = scene.add
      .text(0, 0, 'Inventory', {
        fontFamily: UI_FONT,
        fontSize: '22px',
        color: '#f2eee4',
        resolution: 2,
      })
      .setOrigin(0.5);
    this.detailBg = scene.add.rectangle(0, 0, 100, 72, 0x121820, 0.95);
    this.detailBg.setStrokeStyle(1, 0x3a4a5a, 0.8);
    this.detailRoot = scene.add.container(0, 0);
    this.hintRoot = scene.add.container(0, 0);
    this.rerollRoot = scene.add.container(0, 0);
    this.eqRoot = scene.add.container(0, 0);
    this.gridRoot = scene.add.container(0, 0);
    this.bagCellsRoot = scene.add.container(0, 0);
    this.closeBtn = scene.add
      .text(0, 0, 'Close (I / Esc)', {
        fontFamily: UI_FONT,
        fontSize: '13px',
        color: '#c8d0da',
        resolution: 2,
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    this.closeBtn.on('pointerup', () => this.hide());

    this.root.add([
      this.bg,
      this.title,
      this.eqRoot,
      this.hintRoot,
      this.gridRoot,
      this.detailBg,
      this.detailRoot,
      this.rerollRoot,
      this.closeBtn,
    ]);
    this.dismiss = attachOverlayDismiss(scene, this.root, () => this.hide());
    this.root.setVisible(false);
    this.setDetailPlain(
      shouldShowTouchControls()
        ? 'Tap item for stats'
        : 'Hover gear for compare · Drag or double-click to equip',
    );
    this.layout();
  }

  /** Panel-local top-left → root-local (origin at panel center). */
  private local(x: number, y: number): { x: number; y: number } {
    return { x: x - this.panelW / 2, y: y - this.panelH / 2 };
  }

  private computeLayout(): InventoryLayout {
    const space = uiLayoutSpace(this.scene);
    this.uiScale = space.scale;
    const touch = shouldShowTouchControls();
    const { panelW, panelH } = inventoryPanelFromViewport(
      space.width,
      space.height,
      touch,
    );
    return scaleInventoryLayout(
      computeInventoryLayout({
        panelW,
        panelH,
        touch,
        bagCols: gameState.inventory.bagCols,
        bagRows: gameState.inventory.bagRows,
        showCloseX: true,
      }),
      space.scale,
    );
  }

  private fontPx(cssPx: number): string {
    return `${uiPx(cssPx, this.uiScale)}px`;
  }

  layout(): void {
    const layout = this.computeLayout();
    this.lastLayout = layout;
    this.panelW = layout.panel.w;
    this.panelH = layout.panel.h;
    const w = this.panelW;
    const h = this.panelH;

    this.bg.setSize(w, h);
    const titlePos = this.local(
      layout.title.x + layout.title.w / 2,
      layout.title.y + layout.title.h / 2,
    );
    this.title.setPosition(titlePos.x, titlePos.y);
    this.title.setStyle({ fontSize: uiFont(this.scene, 22, 16, 26) });

    this.closeBtn.setVisible(layout.showCloseText);
    if (layout.close) {
      const c = this.local(
        layout.close.x + layout.close.w / 2,
        layout.close.y + layout.close.h / 2,
      );
      this.closeBtn.setPosition(c.x, c.y);
      this.closeBtn.setFontSize(shouldShowTouchControls() ? '14px' : '13px');
    }

    const d = layout.detail;
    const dPos = this.local(d.x + d.w / 2, d.y + d.h / 2);
    this.detailBg.setSize(d.w, d.h);
    this.detailBg.setPosition(dPos.x, dPos.y);
    // Detail text starts near top of detail band.
    const textPos = this.local(d.x + d.w / 2, d.y + 8);
    this.detailRoot.setPosition(textPos.x, textPos.y);

    this.dismiss.layout(w, h);
    this.root.setPosition(
      this.scene.scale.width / 2,
      this.scene.scale.height / 2,
    );
  }

  show(): void {
    this.bagScrollY = 0;
    this.layout();
    this.refresh();
    this.root.setVisible(true);
    this.open = true;
    this.bindWheel();
  }

  hide(): void {
    this.clearItemDrag();
    this.root.setVisible(false);
    this.open = false;
    this.selectedIndex = null;
    this.unbindWheel();
  }

  toggle(): void {
    if (this.open) this.hide();
    else this.show();
  }

  private bindWheel(): void {
    this.unbindWheel();
    this.scene.input.on('wheel', this.onWheel, this);
  }

  private unbindWheel(): void {
    this.scene.input.off('wheel', this.onWheel, this);
  }

  private onWheel(
    _pointer: Phaser.Input.Pointer,
    _over: Phaser.GameObjects.GameObject[],
    _dx: number,
    dy: number,
  ): void {
    if (!this.open || !this.lastLayout?.scrollable) return;
    const next = Phaser.Math.Clamp(
      this.bagScrollY + dy * 0.35,
      0,
      this.maxBagScroll(),
    );
    if (Math.abs(next - this.bagScrollY) < 0.5) return;
    this.bagScrollY = next;
    this.refresh();
  }

  private bagKindLookup = (itemId: string): string | undefined =>
    getItemDef(itemId)?.kind;

  private filteredBagIndices(): number[] {
    return filterBagIndices(
      gameState.inventory.slots,
      this.bagFilter,
      this.bagKindLookup,
    );
  }

  private bagDisplayRows(): number {
    const cols = gameState.inventory.bagCols;
    const indices = this.filteredBagIndices();
    const count = bagFilterDisplayCount(
      gameState.inventory.capacity,
      indices.length,
      this.bagFilter,
    );
    return Math.max(1, Math.ceil(count / Math.max(1, cols)));
  }

  private maxBagScroll(): number {
    const layout = this.lastLayout;
    if (!layout) return 0;
    const rows = this.bagDisplayRows();
    const pitch = layout.cellSize + layout.bagGap;
    const contentH = rows * pitch - layout.bagGap;
    return Math.max(0, contentH - layout.bagGrid.h);
  }

  private setDetailPlain(text: string, color = '#a8b4c0'): void {
    this.setDetailLines([{ text, color }]);
  }

  private selectedBagGear(): GearInstance | null {
    if (this.selectedIndex === null) return null;
    const slot = gameState.inventory.slots[this.selectedIndex];
    if (!slot || slot.kind !== 'gear') return null;
    return slot.item;
  }

  private setDetailLines(lines: TooltipLine[]): void {
    this.detailRoot.removeAll(true);
    const layout = this.lastLayout;
    const gear = this.selectedBagGear();
    const reserveReroll =
      gear && layout ? layout.rerollBtn.h + (layout.detailBeside ? 10 : 4) : 0;
    let maxW = layout ? Math.max(40, layout.detail.w - 16) : this.panelW - 56;
    // Stacked detail: button sits on the right — leave that column free.
    const stackBesideBtn = !!(gear && layout && !layout.detailBeside);
    if (stackBesideBtn && layout) {
      maxW = Math.max(40, layout.detail.w - layout.rerollBtn.w - 20);
    }
    const maxH = layout
      ? Math.max(24, layout.detail.h - 12 - reserveReroll)
      : 72;
    const touch = shouldShowTouchControls();
    const leftAlign = !!(layout?.detailBeside || stackBesideBtn);
    let y = 0;
    const maxLines = layout?.detailBeside ? (touch ? 8 : 10) : touch ? 4 : 6;
    for (const line of lines.slice(0, maxLines)) {
      if (y >= maxH) break;
      const t = this.scene.add
        .text(0, y, line.text, {
          fontFamily: UI_FONT,
          fontSize: this.fontPx(touch ? 12 : 13),
          color: line.color,
          align: leftAlign ? 'left' : 'center',
          resolution: 2,
          wordWrap: { width: maxW },
        })
        .setOrigin(leftAlign ? 0 : 0.5, 0);
      if (leftAlign) {
        // detailRoot is centered on the detail band; shift to its left edge.
        t.setX(-(layout ? layout.detail.w / 2 - 8 : maxW / 2));
      }
      // Clip lines that would spill past the detail box.
      if (y + t.height > maxH) {
        t.setCrop(0, 0, t.width, Math.max(0, maxH - y));
      }
      this.detailRoot.add(t);
      y += t.height + 1;
    }
  }

  private showGearTooltip(item: GearInstance, hint: string): void {
    const slot = item.slot;
    const equipped =
      slot === 'weapon' ||
      slot === 'hat' ||
      slot === 'chest' ||
      slot === 'legs' ||
      slot === 'feet'
        ? gameState.inventory.equipment[slot]
        : null;
    this.setDetailLines(
      buildGearTooltipLines(item, equipped, {
        sellGold: gearSellValue(item),
        hint,
        equipment: gameState.inventory.equipment,
        bag: gameState.inventory.slots,
      }),
    );
  }

  refresh(): void {
    this.clearItemDrag();
    this.eqRoot.removeAll(true);
    this.gridRoot.removeAll(true);
    this.hintRoot.removeAll(true);
    this.rerollRoot.removeAll(true);
    this.bagCellsRoot = this.scene.add.container(0, 0);
    this.eqDropZones = [];

    const touch = shouldShowTouchControls();
    const layout = this.lastLayout ?? this.computeLayout();
    this.lastLayout = layout;
    const eq = gameState.inventory.equipment;
    const slots: { key: EqKey; label: string }[] = [
      { key: 'weapon', label: 'WPN' },
      { key: 'hat', label: 'HAT' },
      { key: 'chest', label: 'CHT' },
      { key: 'legs', label: 'LEG' },
      { key: 'feet', label: 'FET' },
      { key: 'tool', label: 'TOOL' },
    ];

    const eqOrigin = this.local(layout.equipment.x, layout.equipment.y);
    this.eqRoot.setPosition(eqOrigin.x, eqOrigin.y);
    const eqCellW =
      (layout.equipment.w - layout.eqGap * (layout.eqCols - 1)) / layout.eqCols;
    const eqCellH = layout.eqCellH;

    slots.forEach((s, i) => {
      const col = i % layout.eqCols;
      const row = Math.floor(i / layout.eqCols);
      const x = col * (eqCellW + layout.eqGap) + eqCellW / 2;
      const y = row * (eqCellH + layout.eqGap) + eqCellH / 2;
      const cell = this.scene.add
        .rectangle(x, y, eqCellW, eqCellH, 0x141c28, 1)
        .setStrokeStyle(1, 0x5a6a80)
        .setInteractive({ useHandCursor: true, dropZone: true });
      this.eqDropZones.push({ key: s.key, zone: cell });
      const iconSize = Math.max(
        10,
        Math.min(eqCellH - 4, Math.floor(eqCellH * 0.62)),
      );
      const iconX = x - eqCellW / 2 + 6;
      const iconY = y - iconSize / 2;
      const icons: Phaser.GameObjects.GameObject[] = [];
      if (s.key === 'tool' && eq.tool) {
        icons.push(
          ...addSlotIcon(this.scene, iconX, iconY, iconSize, {
            kind: 'stack',
            itemId: eq.tool,
          }),
        );
      } else if (s.key !== 'tool' && eq[s.key]) {
        icons.push(
          ...addSlotIcon(this.scene, iconX, iconY, iconSize, {
            kind: 'gear',
            item: eq[s.key]!,
          }),
        );
      }
      const fullName =
        s.key === 'tool'
          ? eq.tool
            ? (getItemDef(eq.tool)?.name ?? eq.tool)
            : '—'
          : (eq[s.key]?.name ?? '—');
      const nameMaxPx = Math.min(
        layout.eqNameMaxPx,
        Math.floor(eqCellW - iconSize - 14),
      );
      const text = this.scene.add
        .text(iconX + iconSize + 6, y - Math.round(eqCellH * 0.18), s.label, {
          fontFamily: UI_FONT,
          fontSize: this.fontPx(touch ? 11 : 10),
          color: '#8a9aaa',
          resolution: 2,
        })
        .setOrigin(0, 0.5);
      const nameFont = touch ? 11 : 12;
      const nameTxt = this.scene.add
        .text(
          iconX + iconSize + 6,
          y + Math.round(eqCellH * 0.18),
          ellipsizeToWidth(fullName, nameMaxPx, nameFont * 0.62 * this.uiScale),
          {
            fontFamily: UI_FONT,
            fontSize: this.fontPx(nameFont),
            color: '#f0ebe3',
            resolution: 2,
          },
        )
        .setOrigin(0, 0.5);
      cell.on('pointerup', () => this.onEquipClick(s.key));
      cell.on('pointerover', () => {
        if (s.key !== 'tool' && eq[s.key]) {
          this.showGearTooltip(eq[s.key]!, 'Currently equipped');
        } else if (s.key === 'tool' && eq.tool) {
          this.setDetailPlain(getItemDef(eq.tool)?.name ?? eq.tool);
        } else {
          this.setDetailPlain(fullName === '—' ? 'Empty slot' : fullName);
        }
      });
      this.eqRoot.add([cell, ...icons, text, nameTxt]);
    });

    const sellThreshold = settingsStore.get().autoSellThreshold;
    const junkOn = sellThreshold !== 'off';
    if (layout.hint.h > 0) {
      const hintOrigin = this.local(
        layout.hint.x + layout.hint.w / 2,
        layout.hint.y,
      );
      this.hintRoot.setPosition(hintOrigin.x, hintOrigin.y);
      const hintLine = junkOn
        ? `Drag to equip · Auto-sell ${autoSellThresholdLabel(sellThreshold)}`
        : 'Drag to equip · Double-click works too';
      const hint = this.scene.add
        .text(0, 0, hintLine, {
          fontFamily: UI_FONT,
          fontSize: this.fontPx(11),
          color: '#8a9aaa',
          resolution: 2,
          wordWrap: { width: Math.max(40, layout.hint.w - 4) },
          align: 'center',
        })
        .setOrigin(0.5, 0);
      this.hintRoot.add(hint);
    }

    // Bag header + grid live in gridRoot at panel origin for easier masking.
    this.gridRoot.setPosition(-this.panelW / 2, -this.panelH / 2);

    const sellBit = touch
      ? junkOn
        ? `  ·  Auto-sell ${autoSellThresholdLabel(sellThreshold)}`
        : '  ·  Tap to equip'
      : '';
    const bagLabel = this.scene.add
      .text(
        layout.bagLabel.x,
        layout.bagLabel.y + layout.bagLabel.h / 2,
        `Bag ${gameState.inventory.slots.length}/${gameState.inventory.capacity}  ·  ${gameState.inventory.count('gold')}g${sellBit}`,
        {
          fontFamily: UI_FONT,
          fontSize: this.fontPx(touch ? 12 : 14),
          color: '#e0c890',
          resolution: 2,
          wordWrap: { width: Math.max(40, layout.bagLabel.w - 4) },
        },
      )
      .setOrigin(0, 0.5);
    const sortBg = this.scene.add
      .rectangle(
        layout.sortBtn.x + layout.sortBtn.w / 2,
        layout.sortBtn.y + layout.sortBtn.h / 2,
        layout.sortBtn.w,
        layout.sortBtn.h,
        0xd0b070,
      )
      .setInteractive({ useHandCursor: true });
    const sortLabel = this.scene.add
      .text(
        layout.sortBtn.x + layout.sortBtn.w / 2,
        layout.sortBtn.y + layout.sortBtn.h / 2,
        'Sort',
        {
          fontFamily: UI_FONT,
          fontSize: this.fontPx(12),
          color: '#0a0c10',
          resolution: 2,
        },
      )
      .setOrigin(0.5);
    const onSort = (): void => {
      audioBus.uiClick();
      gameState.inventory.sortBag();
      gameState.persist();
      this.setDetailPlain('Bag sorted · gear by rarity, then materials');
      this.refresh();
    };
    sortBg.on('pointerup', onSort);
    this.gridRoot.add([bagLabel, sortBg, sortLabel]);

    for (let ci = 0; ci < BAG_FILTER_CHIPS.length; ci++) {
      const chip = BAG_FILTER_CHIPS[ci]!;
      const rect = layout.filterChips[ci];
      if (!rect) continue;
      const active = this.bagFilter === chip.id;
      const chipBg = this.scene.add
        .rectangle(
          rect.x + rect.w / 2,
          rect.y + rect.h / 2,
          rect.w,
          rect.h,
          active ? 0xd0b070 : 0x1a2430,
        )
        .setStrokeStyle(1, active ? 0xf0d090 : 0x4a5568)
        .setInteractive({ useHandCursor: true });
      // Touch floor ≥15px — Consolas at 12px makes "Gear" read as "Coar".
      const chipLabel = this.scene.add
        .text(rect.x + rect.w / 2, rect.y + rect.h / 2, chip.label, {
          fontFamily: UI_FONT,
          fontSize: this.fontPx(touch ? 15 : 12),
          color: active ? '#0a0c10' : '#c8d0da',
          resolution: 3,
        })
        .setOrigin(0.5);
      chipBg.on('pointerup', () => {
        audioBus.uiClick();
        if (this.bagFilter === chip.id) return;
        this.bagFilter = chip.id;
        this.bagScrollY = 0;
        const stillVisible =
          this.selectedIndex !== null &&
          this.filteredBagIndices().includes(this.selectedIndex);
        if (!stillVisible) {
          this.selectedIndex = null;
          this.setDetailPlain('Select an item');
        }
        this.refresh();
      });
      this.gridRoot.add([chipBg, chipLabel]);
    }

    const cell = layout.cellSize;
    const gap = layout.bagGap;
    const cols = gameState.inventory.bagCols;
    const filtered = this.filteredBagIndices();
    const displayCount = bagFilterDisplayCount(
      gameState.inventory.capacity,
      filtered.length,
      this.bagFilter,
    );
    const rows = Math.max(1, Math.ceil(displayCount / Math.max(1, cols)));
    const gridW = cols * cell + (cols - 1) * gap;
    const gridOriginX =
      layout.bagGrid.x + Math.max(0, (layout.bagGrid.w - gridW) / 2);
    const gridOriginY = layout.bagGrid.y;
    const rowPitch = cell + gap;
    const needsScroll = rows > layout.visibleRows;

    // Windowed rows — avoids Phaser 4 WebGL GeometryMask (unsupported).
    this.bagScrollY = Phaser.Math.Clamp(
      this.bagScrollY,
      0,
      this.maxBagScroll(),
    );
    const firstRow = needsScroll ? Math.floor(this.bagScrollY / rowPitch) : 0;
    const rowsToShow = needsScroll
      ? Math.min(rows, layout.visibleRows + 1)
      : rows;
    const yOffset = needsScroll ? -(this.bagScrollY % rowPitch) : 0;

    this.bagCellsRoot.setPosition(gridOriginX, gridOriginY + yOffset);

    // Scroll hit behind bag cells so click/drag-equip still reach items.
    if (needsScroll) {
      const hit = this.scene.add
        .rectangle(
          layout.bagGrid.x + layout.bagGrid.w / 2,
          layout.bagGrid.y + layout.bagGrid.h / 2,
          layout.bagGrid.w,
          layout.bagGrid.h,
          0x000000,
          0.001,
        )
        .setInteractive({ draggable: true, useHandCursor: true });
      this.gridRoot.add(hit);
      let dragStart = 0;
      let scrollStart = 0;
      hit.on('dragstart', (_p: Phaser.Input.Pointer, _x: number, y: number) => {
        dragStart = y;
        scrollStart = this.bagScrollY;
      });
      hit.on('drag', (_p: Phaser.Input.Pointer, _x: number, y: number) => {
        if (this.itemDrag) return;
        const next = Phaser.Math.Clamp(
          scrollStart - (y - dragStart),
          0,
          this.maxBagScroll(),
        );
        if (Math.abs(next - this.bagScrollY) < 1) return;
        this.bagScrollY = next;
        this.refresh();
      });
    }
    this.gridRoot.add(this.bagCellsRoot);

    const playerClass = gameState.progression.classId;

    for (let r = 0; r < rowsToShow; r++) {
      const row = firstRow + r;
      if (row >= rows) break;
      // Clip last partial row below the bag viewport.
      if (needsScroll && yOffset + r * rowPitch + cell > layout.bagGrid.h) {
        break;
      }
      for (let col = 0; col < cols; col++) {
        const cellIndex = row * cols + col;
        if (cellIndex >= displayCount) continue;
        const realIndex =
          this.bagFilter === 'all' ? cellIndex : filtered[cellIndex];
        if (realIndex === undefined) continue;
        const i = realIndex;
        const x = col * (cell + gap);
        const y = r * rowPitch;
        const slot = gameState.inventory.slots[i] as InventorySlot | undefined;
        const cx = x + cell / 2;
        const cy = y + cell / 2;
        const canDragEquip =
          !touch &&
          !!slot &&
          (slot.kind === 'gear' ||
            (slot.kind === 'stack' &&
              getItemDef(slot.itemId)?.kind === 'tool'));
        const rect = this.scene.add
          .rectangle(cx, cy, cell, cell, 0x121820, 1)
          .setStrokeStyle(1, this.selectedIndex === i ? 0x7ed0ff : 0x4a5568)
          .setInteractive({
            useHandCursor: true,
            draggable: canDragEquip,
          });
        if (canDragEquip) this.scene.input.setDraggable(rect);

        const contents: Phaser.GameObjects.GameObject[] = [rect];
        if (slot) {
          if (slot.kind === 'stack') {
            contents.push(
              ...addSlotIcon(this.scene, x, y, cell, {
                kind: 'stack',
                itemId: slot.itemId,
              }),
            );
            const qty = this.scene.add
              .text(x + cell - 3, y + cell - 3, `x${slot.qty}`, {
                fontFamily: UI_FONT,
                fontSize: `${Math.max(uiPx(touch ? 10 : 9, this.uiScale), Math.floor(cell * 0.28))}px`,
                color: '#f0ebe3',
                stroke: '#0a0c10',
                strokeThickness: 3,
                resolution: 2,
              })
              .setOrigin(1, 1);
            contents.push(qty);
          } else {
            const req = resolveGearClass(slot.item);
            const usable = !req || req === playerClass;
            contents.push(
              ...addSlotIcon(this.scene, x, y, cell, {
                kind: 'gear',
                item: slot.item,
                dimmed: !usable,
              }),
            );
          }
        }

        let pointerDownX = 0;
        let pointerDownY = 0;
        rect.on('pointerdown', (p: Phaser.Input.Pointer) => {
          pointerDownX = p.x;
          pointerDownY = p.y;
          this.itemDragMoved = false;
        });
        if (canDragEquip && slot) {
          rect.on('drag', (p: Phaser.Input.Pointer) => {
            // Keep the bag cell locked; only the ghost follows the pointer.
            rect.setPosition(cx, cy);
            const dist = Math.hypot(p.x - pointerDownX, p.y - pointerDownY);
            if (!this.itemDrag && dist >= 8) {
              this.itemDragMoved = true;
              this.beginItemDrag(slot, p.x, p.y);
            }
            if (this.itemDrag) {
              this.itemDrag.ghost.setPosition(p.x, p.y);
            }
          });
          rect.on('dragend', (p: Phaser.Input.Pointer) => {
            rect.setPosition(cx, cy);
            if (this.itemDrag) this.finishItemDrag(p.x, p.y);
          });
        }
        rect.on('pointerup', () => {
          if (this.itemDragMoved || this.itemDrag) {
            this.itemDragMoved = false;
            return;
          }
          this.onBagClick(i);
        });
        rect.on('pointerover', () => {
          if (!slot) {
            this.setDetailPlain('Empty slot');
            return;
          }
          if (slot.kind === 'stack') {
            const def = getItemDef(slot.itemId);
            const unit = stackSellValue(slot.itemId);
            const sell =
              unit > 0 ? `  ·  sell ${unit * slot.qty}g` : '  ·  not sellable';
            const elixir = getRiftElixirDef(slot.itemId);
            const use = elixir
              ? `  ·  ${elixir.blurb}`
              : def?.kind === 'consumable' && def.useBlurb
                ? `  ·  ${def.useBlurb}`
                : '';
            this.setDetailPlain(
              `${def?.name ?? slot.itemId}  ×${slot.qty}${use}${sell}`,
              '#e8e4d8',
            );
          } else {
            const req = resolveGearClass(slot.item);
            const usable = !req || req === playerClass;
            const tip = usable
              ? touch
                ? 'Double-tap to equip'
                : 'Drag onto a slot · or double-click'
              : `${classLabel(req)} only`;
            this.showGearTooltip(slot.item, tip);
          }
        });

        this.bagCellsRoot.add(contents);
      }
    }

    this.drawRerollButton(layout, touch);
  }

  private drawRerollButton(layout: InventoryLayout, touch: boolean): void {
    const gear = this.selectedBagGear();
    if (!gear) return;
    const btn = layout.rerollBtn;
    const pos = this.local(btn.x + btn.w / 2, btn.y + btn.h / 2);
    this.rerollRoot.setPosition(0, 0);
    const gate = canRerollAffixes(gameState.inventory, gear);
    const fill = gate.ok ? 0xd0b070 : 0x3a4550;
    const labelColor = gate.ok ? '#0a0c10' : '#8a9aaa';
    const bg = this.scene.add
      .rectangle(pos.x, pos.y, btn.w, btn.h, fill)
      .setInteractive({ useHandCursor: true });
    if (!gate.ok) bg.setAlpha(0.85);
    const label = this.scene.add
      .text(pos.x, pos.y, REROLL_BUTTON_LABEL, {
        fontFamily: UI_FONT,
        fontSize: this.fontPx(touch ? 12 : 11),
        color: labelColor,
        resolution: 2,
      })
      .setOrigin(0.5);
    bg.on('pointerup', () => this.onRerollClick());
    this.rerollRoot.add([bg, label]);
  }

  private onRerollClick(): void {
    const gear = this.selectedBagGear();
    if (!gear) return;
    audioBus.uiClick();
    const result = rerollGearAffixes(gameState.inventory, gear);
    if (!result.ok) {
      this.setDetailPlain(result.reason, '#e07070');
      gameEvents.emit('ui:toast', { text: result.reason });
      this.refresh();
      return;
    }
    gameState.persist();
    audioBus.open();
    const toast = `Rerolled ${result.gear.name} · ${REROLL_SHARD_COST} shard`;
    this.showGearTooltip(
      result.gear,
      shouldShowTouchControls()
        ? 'Double-tap to equip'
        : 'Double-click to equip',
    );
    gameEvents.emit('ui:toast', { text: toast });
    this.refresh();
  }

  private beginItemDrag(slot: InventorySlot, x: number, y: number): void {
    this.clearItemDrag();
    const ghost = this.scene.add
      .container(x, y)
      .setScrollFactor(0)
      .setDepth(10_040);
    const size = 40;
    if (slot.kind === 'gear') {
      for (const g of addSlotIcon(this.scene, -size / 2, -size / 2, size, {
        kind: 'gear',
        item: slot.item,
      })) {
        ghost.add(g);
      }
      this.itemDrag = { kind: 'gear', uid: slot.item.uid, ghost };
    } else {
      for (const g of addSlotIcon(this.scene, -size / 2, -size / 2, size, {
        kind: 'stack',
        itemId: slot.itemId,
      })) {
        ghost.add(g);
      }
      this.itemDrag = { kind: 'tool', itemId: slot.itemId, ghost };
    }
    ghost.setAlpha(0.9);
  }

  private finishItemDrag(screenX: number, screenY: number): void {
    const drag = this.itemDrag;
    if (!drag) return;
    const hit = this.eqDropZones.find((z) => {
      const b = z.zone.getBounds();
      return (
        screenX >= b.left &&
        screenX <= b.right &&
        screenY >= b.top &&
        screenY <= b.bottom
      );
    });
    this.clearItemDrag();
    if (!hit) {
      this.setDetailPlain('Drop on an equipment slot to equip');
      return;
    }
    if (drag.kind === 'tool') {
      if (hit.key !== 'tool') {
        this.setDetailPlain('Tools go in the TOOL slot', '#e07070');
        return;
      }
      if (!drag.itemId) return;
      const def = getItemDef(drag.itemId);
      if (gameState.inventory.equipTool(drag.itemId)) {
        gameState.persist();
        audioBus.open();
        this.setDetailPlain(`Equipped ${def?.name ?? drag.itemId}`, '#6ecf7a');
        this.refresh();
      }
      return;
    }
    if (!drag.uid) return;
    const bagSlot = gameState.inventory.slots.find(
      (s) => s.kind === 'gear' && s.item.uid === drag.uid,
    );
    if (!bagSlot || bagSlot.kind !== 'gear') return;
    if (hit.key !== 'tool' && bagSlot.item.slot !== hit.key) {
      this.setDetailPlain(
        `That gear fits ${bagSlot.item.slot}, not ${hit.key}`,
        '#e07070',
      );
      return;
    }
    if (hit.key === 'tool') {
      this.setDetailPlain('Gear does not go in TOOL', '#e07070');
      return;
    }
    this.tryEquipGear(drag.uid);
  }

  private clearItemDrag(): void {
    if (this.itemDrag) {
      this.itemDrag.ghost.destroy(true);
      this.itemDrag = null;
    }
  }

  private onBagClick(index: number): void {
    const slot = gameState.inventory.slots[index];
    if (!slot) {
      this.selectedIndex = null;
      this.lastClickIndex = null;
      this.refresh();
      return;
    }

    const now = this.scene.time.now;
    const isDouble =
      this.lastClickIndex === index && now - this.lastClickAt < 380;
    this.lastClickIndex = index;
    this.lastClickAt = now;

    audioBus.uiClick();

    if (slot.kind === 'gear') {
      this.selectedIndex = index;
      if (!isDouble) {
        this.showGearTooltip(
          slot.item,
          shouldShowTouchControls()
            ? 'Double-tap to equip'
            : 'Double-click to equip',
        );
        this.refresh();
        return;
      }
      this.tryEquipGear(slot.item.uid);
      return;
    }

    const def = getItemDef(slot.itemId);
    if (def?.kind === 'tool' && isDouble) {
      gameState.inventory.equipTool(slot.itemId);
      gameState.persist();
      this.setDetailPlain(`Equipped ${def.name}`, '#6ecf7a');
      this.refresh();
      return;
    }
    if (def?.kind === 'consumable' && isRiftElixirId(slot.itemId) && isDouble) {
      const result = gameState.useElixir(slot.itemId);
      if (!result.ok) {
        this.setDetailPlain(result.reason, '#e07070');
        this.refresh();
        return;
      }
      gameState.persist();
      audioBus.open();
      this.setDetailPlain(result.message, '#6ecf7a');
      gameEvents.emit('ui:toast', { text: result.message });
      if (result.activateNow) {
        gameEvents.emit(Events.ELIXIR_ACTIVATED, { id: slot.itemId });
      }
      this.refresh();
      return;
    }
    this.selectedIndex = index;
    const elixir = getRiftElixirDef(slot.itemId);
    this.setDetailPlain(
      `${def?.name ?? slot.itemId} ×${slot.qty}` +
        (def?.kind === 'tool'
          ? '  — double-tap to equip'
          : elixir
            ? `  — double-tap to arm (${elixir.blurb})`
            : ''),
    );
    this.refresh();
  }

  private tryEquipGear(uid: string): void {
    const slot = gameState.inventory.slots.find(
      (s) => s.kind === 'gear' && s.item.uid === uid,
    );
    if (!slot || slot.kind !== 'gear') return;
    if (
      !gameState.inventory.canEquipGear(
        slot.item,
        gameState.progression.classId,
      )
    ) {
      this.setDetailPlain(
        `Requires ${classLabel(resolveGearClass(slot.item))} — cannot equip`,
        '#e07070',
      );
      this.refresh();
      return;
    }
    if (gameState.inventory.equipGear(uid, gameState.progression.classId)) {
      gameState.recalcMaxHp();
      gameState.persist();
      audioBus.open();
      this.setDetailPlain(`Equipped ${slot.item.name}`, '#6ecf7a');
    } else {
      this.setDetailPlain('Cannot equip (bag full when swapping?)', '#e07070');
    }
    this.refresh();
  }

  private onEquipClick(key: EqKey): void {
    audioBus.uiClick();
    if (key === 'tool') {
      if (!gameState.inventory.equipment.tool) return;
      if (!gameState.inventory.canAdd(gameState.inventory.equipment.tool, 1)) {
        this.setDetailPlain('Bag full', '#e07070');
        return;
      }
      const id = gameState.inventory.equipment.tool;
      gameState.inventory.equipment.tool = null;
      gameState.inventory.add(id, 1);
      gameState.persist();
      this.setDetailPlain('Unequipped tool');
      this.refresh();
      return;
    }
    if (gameState.inventory.unequipGear(key)) {
      gameState.recalcMaxHp();
      gameState.persist();
      this.setDetailPlain('Unequipped');
      this.refresh();
    } else {
      this.setDetailPlain('Cannot unequip (bag full)', '#e07070');
    }
  }
}
