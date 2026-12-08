import { describe, expect, test } from 'bun:test';
import { RIFT_BIOMES } from '../data/biomes';
import { generateHub } from './MapGen';

const WALL_KINDS = [
  'wall',
  'wall_brick',
  'wall_corner',
  'wall_window',
] as const;

describe('SBS wall decor', () => {
  test('hub ruin/cairn/watch place freestanding wall props', () => {
    const hub = generateHub(1);
    const kinds = new Set((hub.decor ?? []).map((d) => d.kind));
    for (const k of WALL_KINDS) {
      expect(kinds.has(k), `missing hub decor ${k}`).toBe(true);
    }
  });

  test('rift biomes weight at least one wall kind', () => {
    for (const b of RIFT_BIOMES) {
      const wallWeight = WALL_KINDS.reduce(
        (sum, k) => sum + (b.propWeights[k] ?? 0),
        0,
      );
      expect(wallWeight, `${b.id} wall weight`).toBeGreaterThan(0);
    }
  });
});
