/**
 * Build 8×20 / 128px enemy sheets from Mekai FREE classic packs.
 *
 *   bun run scripts/import-mekai-enemies.mjs
 */
import { mkdir, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const STAGE = 'I:/Downloads/riftborn-gratis/enemies';
const OUT = path.join(ROOT, 'public/assets/sprites/game');
const CELL = 128;
const DIR_STRIDE = 20;
const FACE = 8;

/** Mekai row order S SE E NE N NW W SW → Riftborn e se s sw w nw n ne. */
const MEKAI_TO_RB = [2, 1, 0, 7, 6, 5, 4, 3];

const PACKS = [
  {
    id: 'skeleton_warrior',
    root: path.join(
      STAGE,
      'mekai-warrior/raw/SkeletonSeries_SkeletonWarrior_FREE/skeleton',
    ),
    json: 'skeleton.json',
    out: 'spr_skeleton_warrior.png',
  },
  {
    id: 'skeleton_hound',
    root: path.join(
      STAGE,
      'mekai-hound/raw/SkeletonSeries_SkeletonHound_FREE/skeleton_dog',
    ),
    json: 'skeleton_dog.json',
    out: 'spr_skeleton_hound.png',
  },
  {
    id: 'skeleton_king',
    root: path.join(
      STAGE,
      'mekai-king/raw/FantasyMedieval_SkeletonKing_FREE/skeleton_king',
    ),
    json: 'skeleton_king.json',
    out: 'spr_skeleton_king.png',
  },
];

function pickIndices(count, want) {
  if (count <= 0) return Array(want).fill(0);
  if (count <= want) {
    return Array.from({ length: want }, (_, i) => Math.min(i, count - 1));
  }
  return Array.from({ length: want }, (_, i) =>
    Math.round((i * (count - 1)) / (want - 1)),
  );
}

async function extractScaled(sheetPath, col, mekaiRow, cell) {
  const raw = await sharp(sheetPath)
    .ensureAlpha()
    .extract({
      left: col * cell,
      top: mekaiRow * cell,
      width: cell,
      height: cell,
    })
    .resize(CELL, CELL, {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
      kernel: sharp.kernel.nearest,
    })
    .raw()
    .toBuffer();
  return Buffer.from(raw);
}

async function buildPack(pack) {
  const meta = JSON.parse(
    await readFile(path.join(pack.root, pack.json), 'utf8'),
  );
  const cell = meta.frame_size?.[0] ?? 96;
  const variant = meta.variants.classic;
  const animCounts = meta.anims;

  const animFiles = {
    idle: path.join(pack.root, variant.idle),
    walk: path.join(pack.root, variant.walk),
    attack: path.join(pack.root, variant.attack),
    hurt: path.join(pack.root, variant.hurt),
    death: path.join(pack.root, variant.death),
  };

  const idleIdx = pickIndices(animCounts.idle.frames, 4);
  const walkIdx = pickIndices(animCounts.walk.frames, 6);
  const atkIdx = pickIndices(animCounts.attack.frames, 4);
  const hitIdx = pickIndices(animCounts.hurt.frames, 2);
  const deathIdx = pickIndices(animCounts.death.frames, 4);

  const width = DIR_STRIDE * CELL;
  const height = FACE * CELL;
  const out = Buffer.alloc(width * height * 4);

  for (let mekaiRow = 0; mekaiRow < 8; mekaiRow++) {
    const rbRow = MEKAI_TO_RB[mekaiRow];
    const frames = [];
    for (const c of idleIdx)
      frames.push(await extractScaled(animFiles.idle, c, mekaiRow, cell));
    for (const c of walkIdx)
      frames.push(await extractScaled(animFiles.walk, c, mekaiRow, cell));
    for (const c of atkIdx)
      frames.push(await extractScaled(animFiles.attack, c, mekaiRow, cell));
    for (const c of hitIdx)
      frames.push(await extractScaled(animFiles.hurt, c, mekaiRow, cell));
    for (const c of deathIdx)
      frames.push(await extractScaled(animFiles.death, c, mekaiRow, cell));

    for (let f = 0; f < DIR_STRIDE; f++) {
      const src = frames[f];
      const dx = f * CELL;
      const dy = rbRow * CELL;
      for (let y = 0; y < CELL; y++) {
        for (let x = 0; x < CELL; x++) {
          const si = (y * CELL + x) * 4;
          const di = ((dy + y) * width + (dx + x)) * 4;
          out[di] = src[si];
          out[di + 1] = src[si + 1];
          out[di + 2] = src[si + 2];
          out[di + 3] = src[si + 3];
        }
      }
    }
  }

  await mkdir(OUT, { recursive: true });
  const dest = path.join(OUT, pack.out);
  await sharp(out, { raw: { width, height, channels: 4 } })
    .png()
    .toFile(dest);
  console.log('wrote', pack.out, `${width}x${height}`, `cell=${cell}`);
}

async function main() {
  for (const pack of PACKS) {
    await buildPack(pack);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
