import { describe, expect, test } from 'bun:test';
import {
  musicFallbackFreqs,
  planMusicLoad,
  resolveMusicPlayback,
} from './MusicPlayback';

describe('resolveMusicPlayback', () => {
  test('uses Phaser when cache hit and volume on', () => {
    expect(resolveMusicPlayback({ hasCache: true, volume: 0.5 })).toBe(
      'phaser',
    );
  });

  test('falls back when cache misses and volume on', () => {
    expect(resolveMusicPlayback({ hasCache: false, volume: 0.5 })).toBe(
      'fallback',
    );
  });

  test('defers when muted / zero volume', () => {
    expect(resolveMusicPlayback({ hasCache: true, volume: 0 })).toBe(
      'deferred',
    );
    expect(resolveMusicPlayback({ hasCache: false, volume: 0.0005 })).toBe(
      'deferred',
    );
  });
});

describe('planMusicLoad', () => {
  test('queues when uncached and not queued on the bound scene', () => {
    expect(planMusicLoad({ hasCache: false, queuedOnBoundScene: false })).toBe(
      'queue',
    );
  });

  test('skips when cached (lazy load landed or preloaded)', () => {
    expect(planMusicLoad({ hasCache: true, queuedOnBoundScene: false })).toBe(
      'none',
    );
    expect(planMusicLoad({ hasCache: true, queuedOnBoundScene: true })).toBe(
      'none',
    );
  });

  test('skips while already queued on the bound scene loader', () => {
    expect(planMusicLoad({ hasCache: false, queuedOnBoundScene: true })).toBe(
      'none',
    );
  });
});

describe('musicFallbackFreqs', () => {
  test('hub and combat pads differ', () => {
    const hub = musicFallbackFreqs('hub');
    const combat = musicFallbackFreqs('combat');
    expect(hub).not.toEqual(combat);
    expect(hub[0]).toBeGreaterThan(0);
    expect(combat[0]).toBeGreaterThan(0);
  });

  test('rift and boss pads are distinct from hub/combat', () => {
    const hub = musicFallbackFreqs('hub');
    const combat = musicFallbackFreqs('combat');
    const rift = musicFallbackFreqs('rift');
    const boss = musicFallbackFreqs('boss');
    expect(rift).not.toEqual(hub);
    expect(rift).not.toEqual(combat);
    expect(boss).not.toEqual(rift);
    expect(boss).not.toEqual(combat);
    expect(rift[0]).toBeGreaterThan(0);
    expect(boss[0]).toBeGreaterThan(0);
  });
});
