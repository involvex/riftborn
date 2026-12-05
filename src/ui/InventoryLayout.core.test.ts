import { describe, expect, test } from 'bun:test';
import {
  computeInventoryLayout,
  ellipsizeToWidth,
  inventoryPanelFromViewport,
  rectsOverlap,
  scaleInventoryLayout,
  type InventoryLayout,
  type Rect,
} from './InventoryLayout';

function namedRects(layout: InventoryLayout): { name: string; rect: Rect }[] {
  const out: { name: string; rect: Rect }[] = [
    { name: 'title', rect: layout.title },
    { name: 'equipment', rect: layout.equipment },
    { name: 'hint', rect: layout.hint },
    { name: 'bagLabel', rect: layout.bagLabel },
    { name: 'sortBtn', rect: layout.sortBtn },
    { name: 'filterRow', rect: layout.filterRow },
    { name: 'bagGrid', rect: layout.bagGrid },
    { name: 'detail', rect: layout.detail },
  ];
  if (layout.close) out.push({ name: 'close', rect: layout.close });
  return out;
}

function assertInsidePanel(layout: InventoryLayout): void {
  const panel = layout.panel;
  for (const { name, rect } of namedRects(layout)) {
    expect(rect.x >= panel.x - 0.01, `${name}.x outside panel`).toBe(true);
    expect(rect.y >= panel.y - 0.01, `${name}.y outside panel`).toBe(true);
    expect(
      rect.x + rect.w <= panel.x + panel.w + 0.01,
      `${name} right edge outside panel`,
    ).toBe(true);
    expect(
      rect.y + rect.h <= panel.y + panel.h + 0.01,
      `${name} bottom edge outside panel`,
    ).toBe(true);
  }
}

function assertNoOverlaps(layout: InventoryLayout): void {
  const parts = namedRects(layout);
  for (let i = 0; i < parts.length; i++) {
    for (let j = i + 1; j < parts.length; j++) {
      const a = parts[i]!;
      const b = parts[j]!;
      expect(rectsOverlap(a.rect, b.rect), `${a.name} overlaps ${b.name}`).toBe(
        false,
      );
    }
  }
}

/** Reroll lives inside detail — check containment + no clash with bag chrome. */
function assertRerollBtn(layout: InventoryLayout): void {
  const btn = layout.rerollBtn;
  const d = layout.detail;
  expect(btn.w).toBeGreaterThan(60);
  expect(btn.h).toBeGreaterThan(16);
  expect(btn.x >= d.x - 0.01, 'rerollBtn left of detail').toBe(true);
  expect(btn.y >= d.y - 0.01, 'rerollBtn above detail').toBe(true);
  expect(btn.x + btn.w <= d.x + d.w + 0.01, 'rerollBtn past detail right').toBe(
    true,
  );
  expect(
    btn.y + btn.h <= d.y + d.h + 0.01,
    'rerollBtn past detail bottom',
  ).toBe(true);
  expect(rectsOverlap(btn, layout.bagGrid), 'rerollBtn overlaps bagGrid').toBe(
    false,
  );
  expect(rectsOverlap(btn, layout.sortBtn), 'rerollBtn overlaps sortBtn').toBe(
    false,
  );
  expect(
    rectsOverlap(btn, layout.equipment),
    'rerollBtn overlaps equipment',
  ).toBe(false);
}

const VIEWPORTS = [
  { w: 1024, h: 473, touch: true },
  { w: 1280, h: 720, touch: true },
  { w: 1280, h: 720, touch: false },
  { w: 1920, h: 1080, touch: false },
] as const;

describe('ellipsizeToWidth', () => {
  test('keeps short gear names and clips long ones', () => {
    expect(ellipsizeToWidth('Ash Blade', 80, 7)).toBe('Ash Blade');
    const long = ellipsizeToWidth('Gleaming Rift Blade', 70, 7);
    expect(long.endsWith('…')).toBe(true);
    expect(long.length).toBeLessThan('Gleaming Rift Blade'.length);
  });
});

describe('scaleInventoryLayout', () => {
  test('0.65 scale keeps Sort above the compare column', () => {
    const { panelW, panelH } = inventoryPanelFromViewport(1024, 473, true);
    const css = computeInventoryLayout({
      panelW,
      panelH,
      touch: true,
      bagCols: 8,
      bagRows: 6,
      showCloseX: true,
    });
    const layout = scaleInventoryLayout(css, 0.65);
    assertInsidePanel(layout);
    assertNoOverlaps(layout);
    assertRerollBtn(layout);
    expect(layout.detailBeside).toBe(true);
    expect(layout.visibleRows).toBe(css.visibleRows);
    expect(layout.sortBtn.y + layout.sortBtn.h).toBeLessThanOrEqual(
      layout.detail.y + 0.01,
    );
    expect(layout.panel.w).toBeLessThan(css.panel.w);
    expect(layout.eqNameMaxPx).toBeGreaterThan(80);
  });
});

describe('computeInventoryLayout', () => {
  for (const vp of VIEWPORTS) {
    test(`${vp.w}x${vp.h} touch=${vp.touch}: no overlap, inside panel`, () => {
      const { panelW, panelH } = inventoryPanelFromViewport(
        vp.w,
        vp.h,
        vp.touch,
      );
      const layout = computeInventoryLayout({
        panelW,
        panelH,
        touch: vp.touch,
        bagCols: 8,
        bagRows: 6,
        showCloseX: true,
      });

      expect(layout.panel.w).toBe(panelW);
      expect(layout.panel.h).toBe(panelH);
      assertInsidePanel(layout);
      assertNoOverlaps(layout);
      assertRerollBtn(layout);

      if (vp.touch) {
        // M2b: phone bag cells stay ≥44px and use free bag width.
        expect(layout.cellSize).toBeGreaterThanOrEqual(44);
        const fitW = Math.floor(
          (layout.bagGrid.w - layout.bagGap * (8 - 1)) / 8,
        );
        expect(layout.cellSize).toBeLessThanOrEqual(fitW + 0.01);
        // Prefer filling width when room allows (not stuck at old 44 cap).
        if (fitW >= 48) {
          expect(layout.cellSize).toBeGreaterThanOrEqual(48);
        }
      }
      if (vp.h <= 500) {
        expect(layout.detailBeside || layout.scrollable).toBe(true);
      }
      expect(layout.close).toBeNull();

      // Sort lives in the bag header band; hint stays above it.
      expect(layout.sortBtn.y).toBeGreaterThanOrEqual(
        layout.bagHeader.y - 0.01,
      );
      expect(layout.sortBtn.y + layout.sortBtn.h).toBeLessThanOrEqual(
        layout.bagHeader.y + layout.bagHeader.h + 0.01,
      );
      if (layout.detailBeside) {
        expect(layout.sortBtn.y + layout.sortBtn.h).toBeLessThanOrEqual(
          layout.detail.y + 0.01,
        );
        expect(layout.bagGrid.x + layout.bagGrid.w).toBeLessThanOrEqual(
          layout.detail.x - layout.gap + 0.01,
        );
      }
      expect(layout.filterChips.length).toBe(5);
      expect(layout.filterRow.y).toBeGreaterThanOrEqual(
        layout.bagHeader.y + layout.bagHeader.h - 0.01,
      );
      expect(layout.filterRow.y + layout.filterRow.h).toBeLessThanOrEqual(
        layout.bagGrid.y + 0.01,
      );
      if (vp.touch) {
        for (const chip of layout.filterChips) {
          expect(chip.h).toBeGreaterThanOrEqual(36);
        }
        // Non-short touch: Sort matches chip-ish height; short keeps slim.
        if (vp.h >= 500) {
          expect(layout.sortBtn.h).toBeGreaterThanOrEqual(36);
          expect(layout.sortBtn.w).toBeGreaterThanOrEqual(64);
        }
      }
      expect(layout.hint.y + layout.hint.h).toBeLessThanOrEqual(
        layout.bagHeader.y + 0.01,
      );
      expect(layout.eqNameMaxPx).toBeGreaterThan(40);
      expect(layout.detail.w).toBeGreaterThan(100);
    });
  }

  test('omits close row when X is shown', () => {
    const layout = computeInventoryLayout({
      panelW: 800,
      panelH: 560,
      touch: false,
      bagCols: 8,
      bagRows: 6,
      showCloseX: true,
    });
    expect(layout.close).toBeNull();
    expect(layout.showCloseText).toBe(false);
  });

  test('keeps close row when no X', () => {
    const layout = computeInventoryLayout({
      panelW: 800,
      panelH: 560,
      touch: false,
      bagCols: 8,
      bagRows: 6,
      showCloseX: false,
    });
    expect(layout.close).not.toBeNull();
    expect(layout.showCloseText).toBe(true);
  });

  test('touch low-res buffer (0.65×1024x473): ≥2 bag rows, cell≥44', () => {
    const { panelW, panelH } = inventoryPanelFromViewport(
      Math.floor(1024 * 0.65),
      Math.floor(473 * 0.65),
      true,
    );
    const layout = computeInventoryLayout({
      panelW,
      panelH,
      touch: true,
      bagCols: 8,
      bagRows: 6,
      showCloseX: true,
    });
    assertInsidePanel(layout);
    assertNoOverlaps(layout);
    assertRerollBtn(layout);
    expect(layout.cellSize).toBeGreaterThanOrEqual(44);
    expect(layout.visibleRows).toBeGreaterThanOrEqual(2);
    expect(layout.detailBeside || layout.scrollable).toBe(true);
  });

  test('1024x473 touch: bag cells ≥44 and fill unused width', () => {
    const { panelW, panelH } = inventoryPanelFromViewport(1024, 473, true);
    const layout = computeInventoryLayout({
      panelW,
      panelH,
      touch: true,
      bagCols: 8,
      bagRows: 6,
      showCloseX: true,
    });
    assertNoOverlaps(layout);
    assertRerollBtn(layout);
    expect(layout.detailBeside).toBe(true);
    expect(layout.cellSize).toBeGreaterThanOrEqual(44);
    const usedW = layout.cellSize * 8 + layout.bagGap * 7;
    // Integer fit leaves <1 cell of unused width.
    expect(layout.bagGrid.w - usedW).toBeLessThan(8);
  });
});
