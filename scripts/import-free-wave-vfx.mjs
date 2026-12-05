/**
 * Replace hackcraft CC-BY particles with Kenney CC0 textures.
 * Keeps the same eight preload keys used by CombatVfx.
 *
 *   bun run scripts/import-free-wave-vfx.mjs
 */
import { copyFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const KENNEY = 'I:/Downloads/riftborn-gratis/vfx/kenney-particles/raw/PNG';
const OUT = path.join(ROOT, 'public/assets/vfx/particles');
const BACKUP = path.join(ROOT, 'assets-src/vfx/pre-kenney');

const MAP = [
  ['fireflash.png', 'flame_01.png'],
  ['fireburst.png', 'fire_01.png'],
  ['fireball.png', 'flame_03.png'],
  ['bloodsplat.png', 'circle_05.png'],
  ['plasmablast.png', 'magic_01.png'],
  ['plasmashot.png', 'magic_03.png'],
  ['shrapflash.png', 'flare_01.png'],
  ['thunderflash.png', 'light_01.png'],
];

async function main() {
  await mkdir(OUT, { recursive: true });
  await mkdir(BACKUP, { recursive: true });
  for (const [destName, srcName] of MAP) {
    const src = path.join(KENNEY, srcName);
    const dest = path.join(OUT, destName);
    try {
      await copyFile(dest, path.join(BACKUP, destName));
    } catch {
      /* first run */
    }
    // Tint blood splat reddish; keep others as-is, resize to ~64 for emitters.
    let img = sharp(src)
      .ensureAlpha()
      .resize(64, 64, {
        fit: 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      });
    if (destName === 'bloodsplat.png') {
      img = img.modulate({ brightness: 0.85, saturation: 1.4 }).tint('#b01020');
    }
    if (destName === 'thunderflash.png') {
      img = img.tint('#a0d8ff');
    }
    await img.png().toFile(dest);
    console.log(destName, '←', srcName);
  }
  console.log('done free-wave vfx');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
