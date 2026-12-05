/**
 * Copy curated PVFX Foundry lit/grid sheets into public/assets/vfx/sheets.
 *
 *   bun run scripts/import-pvfx-sheets.mjs
 *
 * Sources live outside git (staging). Only the shipping PNGs + registry
 * JSON land in the repo.
 */
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { readFileSync } from 'node:fs';

const ROOT = path.resolve(import.meta.dirname, '..');
const STAGE = 'I:/Downloads/riftborn-gratis/vfx/pvfx-foundry/effects';
const OUT = path.join(ROOT, 'public/assets/vfx/sheets');

/** Curated cast/hit clips → shipping keys used by PvfxSheets.ts */
const CLIPS = [
  {
    id: 'hit',
    effect: 'impacts/hit-spark',
    file: 'pvfx_hit.png',
  },
  {
    id: 'slash',
    effect: 'melee/dagger-slash',
    file: 'pvfx_slash.png',
  },
  {
    id: 'crit',
    effect: 'impacts/crit-hit',
    file: 'pvfx_crit.png',
  },
  {
    id: 'burn',
    effect: 'fire/fireball-impact',
    file: 'pvfx_burn.png',
  },
  {
    id: 'cast',
    effect: 'arcane/arcane-cast',
    file: 'pvfx_cast.png',
  },
  {
    id: 'nova',
    effect: 'explosions/arcane-burst',
    file: 'pvfx_nova.png',
  },
  {
    id: 'barrier',
    effect: 'arcane/mana-shield',
    file: 'pvfx_barrier.png',
  },
  {
    id: 'chain',
    effect: 'lightning/lightning-cast',
    file: 'pvfx_chain.png',
  },
  {
    id: 'blink',
    effect: 'arcane/blink-out',
    file: 'pvfx_blink.png',
  },
  {
    id: 'leap',
    effect: 'impacts/ground-slam',
    file: 'pvfx_leap.png',
  },
];

function frameMeta(effectPath) {
  const manPath = path.join(STAGE, effectPath, 'lit/grid/manifest.json');
  const man = JSON.parse(readFileSync(manPath, 'utf8'));
  const [frameWidth, frameHeight] = man.source_size;
  const frameCount = man.frames.length;
  const totalMs = man.frames.reduce((sum, f) => {
    const n = f.duration?.numerator_ms ?? 80;
    const d = f.duration?.denominator ?? 1;
    return sum + n / d;
  }, 0);
  const frameRate = Math.max(
    8,
    Math.round(frameCount / Math.max(0.05, totalMs / 1000)),
  );
  return { frameWidth, frameHeight, frameCount, frameRate };
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const registry = {};
  for (const clip of CLIPS) {
    const src = path.join(STAGE, clip.effect, 'lit/grid/sprite-sheet.png');
    const dest = path.join(OUT, clip.file);
    await copyFile(src, dest);
    const meta = frameMeta(clip.effect);
    registry[clip.id] = {
      file: clip.file,
      effect: clip.effect,
      ...meta,
    };
    console.log(
      clip.id,
      '←',
      clip.effect,
      `${meta.frameWidth}x${meta.frameHeight}×${meta.frameCount}`,
    );
  }
  const json = `${JSON.stringify(registry, null, 2)}\n`;
  await writeFile(path.join(OUT, 'registry.json'), json);
  await writeFile(path.join(ROOT, 'src/data/pvfxSheets.json'), json);
  console.log('wrote registry.json + src/data/pvfxSheets.json');
  console.log('done pvfx sheets');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
