import { describe, expect, test } from 'bun:test';
import { bossHpPercent, bossHpRatio, bossHpStripLabel } from './BossHpStrip';

describe('BossHpStrip', () => {
  test('ratio clamps and handles bad max', () => {
    expect(bossHpRatio(50, 100)).toBe(0.5);
    expect(bossHpRatio(0, 100)).toBe(0);
    expect(bossHpRatio(120, 100)).toBe(1);
    expect(bossHpRatio(10, 0)).toBe(0);
  });

  test('percent is rounded for the label', () => {
    expect(bossHpPercent(1, 3)).toBe(33);
    expect(bossHpPercent(2, 3)).toBe(67);
  });

  test('strip label names the boss and percent', () => {
    expect(bossHpStripLabel('Rift Lord', 72, 100)).toBe('Rift Lord · 72%');
    expect(bossHpStripLabel('  ', 0, 100)).toBe('Boss · 0%');
  });
});
