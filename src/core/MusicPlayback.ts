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

/** Soft pad frequencies for the WebAudio music fallback loop. */
export function musicFallbackFreqs(
  track: 'hub' | 'combat',
): readonly [number, number] {
  return track === 'hub' ? [130.81, 196] : [110, 164.81];
}
