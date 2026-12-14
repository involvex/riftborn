import { describe, expect, test } from 'bun:test';
import {
  BOOT_LOADER_TIPS,
  bootLoaderPercent,
  bootLoaderTip,
} from './BootLoader';

describe('BootLoader', () => {
  test('percent clamps progress to 0..100', () => {
    expect(bootLoaderPercent(0)).toBe(0);
    expect(bootLoaderPercent(0.5)).toBe(50);
    expect(bootLoaderPercent(1)).toBe(100);
    expect(bootLoaderPercent(-0.5)).toBe(0);
    expect(bootLoaderPercent(1.5)).toBe(100);
    expect(bootLoaderPercent(Number.NaN)).toBe(0);
  });

  test('tip rotates across progress buckets and stays in range', () => {
    expect(bootLoaderTip(0)).toBe(BOOT_LOADER_TIPS[0]);
    expect(bootLoaderTip(0.99)).toBe(
      BOOT_LOADER_TIPS[BOOT_LOADER_TIPS.length - 1],
    );
    expect(bootLoaderTip(2)).toBe(
      BOOT_LOADER_TIPS[BOOT_LOADER_TIPS.length - 1],
    );
    expect(bootLoaderTip(-1)).toBe(BOOT_LOADER_TIPS[0]);
    const seen = new Set([0, 0.3, 0.6, 0.9].map(bootLoaderTip));
    expect(seen.size).toBe(BOOT_LOADER_TIPS.length);
  });
});
