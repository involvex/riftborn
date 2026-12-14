/**
 * Decide how `AudioBus.playMusic` should proceed when the Phaser
 * audio cache may be empty (missing WAV / load failure).
 */
export type MusicPlaybackMode = 'phaser' | 'fallback' | 'deferred';

export function resolveMusicPlayback(input: {
  hasCache: boolean;
  volume: number;
}): MusicPlaybackMode {
  if (input.volume <= 0.001) return 'deferred';
  return input.hasCache ? 'phaser' : 'fallback';
}

export type MusicLoadPlan = 'queue' | 'none';

/**
 * Music WAVs load lazily on first playMusic (not in Boot preload).
 * Queue only when uncached and not already queued on the bound
 * scene's loader — a rebind to a new scene must re-queue there.
 */
export function planMusicLoad(input: {
  hasCache: boolean;
  queuedOnBoundScene: boolean;
}): MusicLoadPlan {
  if (input.hasCache || input.queuedOnBoundScene) return 'none';
  return 'queue';
}

export type MusicFallbackTrack = 'hub' | 'combat' | 'rift' | 'boss';

/** Soft pad frequencies for the WebAudio music fallback loop. */
export function musicFallbackFreqs(
  track: MusicFallbackTrack,
): readonly [number, number] {
  switch (track) {
    case 'hub':
      return [130.81, 196];
    case 'rift':
      return [98, 146.83];
    case 'boss':
      return [82.41, 123.47];
    case 'combat':
      return [110, 164.81];
    default: {
      const _exhaustive: never = track;
      return _exhaustive;
    }
  }
}
