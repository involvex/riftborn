/**
 * Copy curated PVFX Foundry lit/grid sheets into public/assets/vfx/sheets.
 *
 *   bun run scripts/import-pvfx-sheets.mjs
 *
 * Sources live outside git (staging). Only the shipping PNGs + registry
 * JSON land in the repo.
 *
 * Each clip resolves from the first existing source:
 *   - catalog: <STAGE>/<effect>/lit/grid/{sprite-sheet.png,manifest.json}
 *   - flat:    <ROOT>/<flatDir>/{sprite-sheet.png,manifest.json}
 *              (e.g. extracted single-effect zip under artifacts/)
 */
import { copyFile, mkdir, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import { readFileSync, constants as fsConstants } from 'node:fs';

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
  // Second wave — fork skills + nature/ranged hits
  {
    id: 'acid',
    effect: 'projectiles/acid-glob-impact',
    file: 'pvfx_acid.png',
    flatDir: 'artifacts/pvfx-acid-glob-impact',
  },
  {
    id: 'meteor',
    effect: 'fire/meteor-strike',
    file: 'pvfx_meteor.png',
  },
  {
    id: 'frost',
    effect: 'ice/frost-nova',
    file: 'pvfx_frost.png',
  },
  {
    id: 'whirl',
    effect: 'melee/spin-slash',
    file: 'pvfx_whirl.png',
  },
  {
    id: 'spark',
    effect: 'lightning/static-burst',
    file: 'pvfx_spark.png',
  },
  {
    id: 'shot',
    effect: 'projectiles/bone-spear-impact',
    file: 'pvfx_shot.png',
  },
  // Third wave — nature / holy / ice cast families
  {
    id: 'nature',
    effect: 'nature/nature-cast',
    file: 'pvfx_nature.png',
  },
  {
    id: 'holy',
    effect: 'holy/holy-cast',
    file: 'pvfx_holy.png',
  },
  {
    id: 'ice_cast',
    effect: 'ice/ice-cast',
    file: 'pvfx_ice_cast.png',
  },
];

async function exists(p) {
  try {
    await access(p, fsConstants.F_OK);
    return true;
  } catch {
    return false;
  }
}

function frameMetaFromManifest(manPath) {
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

/** Resolve sheet + manifest for catalog layout or flat extracted zip. */
async function resolveClipPaths(clip) {
  const catalogSheet = path.join(
    STAGE,
    clip.effect,
    'lit/grid/sprite-sheet.png',
  );
  const catalogMan = path.join(STAGE, clip.effect, 'lit/grid/manifest.json');
  if (await exists(catalogSheet)) {
    return { sheet: catalogSheet, man: catalogMan, via: 'catalog' };
  }
  if (clip.flatDir) {
    const flatRoot = path.join(ROOT, clip.flatDir);
    const flatSheet = path.join(flatRoot, 'sprite-sheet.png');
    const flatMan = path.join(flatRoot, 'manifest.json');
    if (await exists(flatSheet)) {
      return { sheet: flatSheet, man: flatMan, via: 'flat' };
    }
  }
  return null;
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const registry = {};
  for (const clip of CLIPS) {
    const resolved = await resolveClipPaths(clip);
    if (!resolved) {
      throw new Error(
        `missing PVFX source for ${clip.id} (${clip.effect}` +
          (clip.flatDir ? ` or ${clip.flatDir}` : '') +
          ')',
      );
    }
    const dest = path.join(OUT, clip.file);
    await copyFile(resolved.sheet, dest);
    const meta = frameMetaFromManifest(resolved.man);
    registry[clip.id] = {
      file: clip.file,
      effect: clip.effect,
      ...meta,
    };
    console.log(
      clip.id,
      '←',
      clip.effect,
      `(${resolved.via})`,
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
