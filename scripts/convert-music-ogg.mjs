/**
 * Convert music WAVs to OGG Vorbis (web-primary, ~10x smaller).
 * Phaser's loader picks the first format the browser can decode,
 * so AudioBus lists [ogg, wav] per track (WAV stays as fallback).
 *
 * Usage: bun run audio:ogg [-- --force]
 * Skips tracks whose .ogg already exists unless --force.
 * Requires ffmpeg on PATH. Re-run after regenerating WAVs via
 * scripts/gen-placeholder-sfx.mjs.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const musicDir = join(root, 'public', 'assets', 'audio', 'music');
const tracks = ['hub', 'combat', 'rift', 'boss'];
const force = process.argv.includes('--force');

const probe = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
if (probe.error) {
  console.error('[audio:ogg] ffmpeg not found on PATH — install ffmpeg first.');
  process.exit(1);
}

for (const track of tracks) {
  const wav = join(musicDir, `${track}.wav`);
  const ogg = join(musicDir, `${track}.ogg`);
  if (!existsSync(wav)) {
    console.warn(`[audio:ogg] missing ${wav}, skipping`);
    continue;
  }
  if (existsSync(ogg) && !force) {
    console.log(`[audio:ogg] exists, skipping ${track}.ogg (use --force)`);
    continue;
  }
  const res = spawnSync(
    'ffmpeg',
    ['-y', '-i', wav, '-c:a', 'libvorbis', '-q:a', '5', ogg],
    { stdio: 'pipe', encoding: 'utf8' },
  );
  if (res.status !== 0) {
    console.error(`[audio:ogg] ffmpeg failed for ${track}:\n${res.stderr}`);
    process.exit(res.status ?? 1);
  }
  const wavMb = (statSync(wav).size / 1_048_576).toFixed(2);
  const oggMb = (statSync(ogg).size / 1_048_576).toFixed(2);
  console.log(`[audio:ogg] ${track}: ${wavMb} MB wav -> ${oggMb} MB ogg`);
}
console.log('[audio:ogg] done');
