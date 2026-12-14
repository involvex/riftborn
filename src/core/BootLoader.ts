/** Pure helpers for the boot loading screen (index.html #boot-loader). */

export const BOOT_LOADER_TIPS = [
  'WASD move · LMB attack · Q SHIFT between Ash and Shadow',
  'Press R at the Rift Obelisk north of town to enter a rift',
  'On slow connections this first load can take a minute — the bar keeps moving',
  'E gathers and opens chests · M opens the map',
] as const;

function clampProgress(progress: number): number {
  if (!Number.isFinite(progress)) return 0;
  return Math.min(1, Math.max(0, progress));
}

/** Loader progress 0..1 → integer percent 0..100. */
export function bootLoaderPercent(progress: number): number {
  return Math.round(clampProgress(progress) * 100);
}

/** Tip for a progress bucket; rotates as loading advances. */
export function bootLoaderTip(progress: number): string {
  const index = Math.min(
    BOOT_LOADER_TIPS.length - 1,
    Math.floor(clampProgress(progress) * BOOT_LOADER_TIPS.length),
  );
  return BOOT_LOADER_TIPS[index]!;
}
