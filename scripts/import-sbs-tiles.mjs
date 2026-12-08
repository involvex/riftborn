/**
 * Curate Screaming Brain Studios CC0 iso floors/props into Riftborn.
 *
 * Source: I:/Downloads/riftborn-gratis/tiles/sbs-*
 * Backs up overwritten tiles to assets-src/tiles/pre-sbs/
 *
 *   bun run scripts/import-sbs-tiles.mjs
 */
import { copyFile, mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const STAGE = 'I:/Downloads/riftborn-gratis/tiles';
const OUT = path.join(ROOT, 'public/assets/tiles');
const PROP_OUT = path.join(ROOT, 'public/assets/props');
const BACKUP = path.join(ROOT, 'assets-src/tiles/pre-sbs');
const TW = 256;
const TH = 128;

/** Magenta or near-black sheet backgrounds → alpha. */
function keyBg(data) {
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const magenta = r >= 200 && b >= 200 && g <= 80;
    const nearBlack = r + g + b < 24;
    if (magenta || nearBlack) data[i + 3] = 0;
  }
}

function applyIsoDiamondMask(data, w, h) {
  const cx = (w - 1) / 2;
  const cy = (h - 1) / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const dx = Math.abs(x - cx) / (w / 2);
      const dy = Math.abs(y - cy) / (h / 2);
      if (dx + dy > 1.02) data[i + 3] = 0;
    }
  }
}

async function extractTile(sheetPath, col, row, cellW = TW, cellH = TH) {
  const { data, info } = await sharp(sheetPath)
    .ensureAlpha()
    .extract({
      left: col * cellW,
      top: row * cellH,
      width: cellW,
      height: cellH,
    })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const px = Buffer.from(data);
  keyBg(px);
  if (cellW === TW && cellH === TH) applyIsoDiamondMask(px, TW, TH);
  return sharp(px, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .png()
    .toBuffer();
}

async function backupIfExists(relDir, name) {
  const src = path.join(relDir, name);
  try {
    await mkdir(BACKUP, { recursive: true });
    await copyFile(src, path.join(BACKUP, name));
  } catch {
    /* missing is fine */
  }
}

/**
 * Floor picks: sheet relative to STAGE/sbs-floor/raw, col, row → out key.
 * OGA sheets are 3×3 of 256×128 (Interior/Worldmap) unless noted.
 */
const FLOORS = [
  // hub plaza
  {
    sheet: 'Large 256x128/Interior/1 Floor - Wood 256x128.png',
    col: 0,
    row: 0,
    out: 'tile_hub_plaza_warm.png',
  },
  {
    sheet: 'Large 256x128/Interior/1 Floor - Tiled 256x128.png',
    col: 1,
    row: 0,
    out: 'tile_hub_cobble_wet.png',
  },
  {
    sheet: 'Large 256x128/Interior/1 Floor - Wood 256x128.png',
    col: 1,
    row: 1,
    out: 'tile_hub_0.png',
  },
  {
    sheet: 'Large 256x128/Interior/1 Floor - Tiled 256x128.png',
    col: 0,
    row: 1,
    out: 'tile_hub_1.png',
  },
  {
    sheet: 'Large 256x128/Interior/2 Decoration - Carpet 256x128.png',
    col: 0,
    row: 0,
    out: 'tile_hub_2.png',
  },
  // ashen
  {
    sheet: 'Large 256x128/Worldmap/2 Ground - Rocky 256x128.png',
    col: 0,
    row: 0,
    out: 'tile_dungeon_ashen.png',
  },
  {
    sheet: 'Large 256x128/Worldmap/2 Ground - Dry 256x128.png',
    col: 1,
    row: 0,
    out: 'tile_dungeon_ash_grit.png',
  },
  {
    sheet: 'Large 256x128/Worldmap/2 Ground - Rocky 256x128.png',
    col: 2,
    row: 1,
    out: 'tile_dungeon_0.png',
  },
  // crystal
  {
    sheet: 'Large 256x128/Interior/1 Floor - Tiled 256x128.png',
    col: 2,
    row: 0,
    out: 'tile_dungeon_crystal.png',
  },
  {
    sheet: 'Large 256x128/Interior/1 Floor - Tiled 256x128.png',
    col: 0,
    row: 2,
    out: 'tile_dungeon_1.png',
  },
  // grove / woods
  {
    sheet: 'Large 256x128/Worldmap/1 Forests 256x128.png',
    col: 0,
    row: 0,
    out: 'tile_dungeon_grove.png',
  },
  {
    sheet: 'Large 256x128/Interior/1 Floor - Wood 256x128.png',
    col: 2,
    row: 0,
    out: 'tile_dungeon_2.png',
  },
  // salt
  {
    sheet: 'Large 256x128/Worldmap/2 Ground - Dry 256x128.png',
    col: 0,
    row: 0,
    out: 'tile_dungeon_salt.png',
  },
  {
    sheet: 'Large 256x128/Worldmap/2 Ground - Dry 256x128.png',
    col: 2,
    row: 2,
    out: 'tile_dungeon_salt_crust.png',
  },
];

async function extractPropCell(sheetPath, col, row, cell = 128) {
  const { data, info } = await sharp(sheetPath)
    .ensureAlpha()
    .extract({
      left: col * cell,
      top: row * cell,
      width: cell,
      height: cell,
    })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const px = Buffer.from(data);
  keyBg(px);
  return sharp(px, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .png()
    .toBuffer();
}

async function main() {
  const floorRoot = path.join(STAGE, 'sbs-floor/raw');
  await mkdir(OUT, { recursive: true });
  for (const f of FLOORS) {
    const sheet = path.join(floorRoot, f.sheet);
    const buf = await extractTile(sheet, f.col, f.row);
    await backupIfExists(OUT, f.out);
    await sharp(buf).toFile(path.join(OUT, f.out));
    console.log('floor', f.out);
  }

  const objRoot = path.join(STAGE, 'sbs-object/raw');
  // Find wood crate + temple kit sheets.
  const all = [];
  async function walk(dir) {
    for (const ent of await readdir(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) await walk(p);
      else if (ent.name.toLowerCase().endsWith('.png')) all.push(p);
    }
  }
  await walk(objRoot);
  const woodCrate = all.find((p) => /Crates - Wood 128x128/i.test(p));
  const temple = all.find((p) => /104x80 Temple Kit\.png/i.test(p));
  if (woodCrate) {
    const buf = await extractPropCell(woodCrate, 0, 0, 128);
    await backupIfExists(PROP_OUT, 'prop_crate.png');
    await sharp(buf).toFile(path.join(PROP_OUT, 'prop_crate.png'));
    console.log('prop_crate from', path.basename(woodCrate));
  }
  if (temple) {
    // Temple kit is a strip; take a column-ish cell from mid.
    const meta = await sharp(temple).metadata();
    const w = meta.width || 104;
    const h = meta.height || 80;
    const { data, info } = await sharp(temple)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const px = Buffer.from(data);
    keyBg(px);
    const png = await sharp(px, {
      raw: { width: info.width, height: info.height, channels: 4 },
    })
      .resize(128, 128, {
        fit: 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
        kernel: sharp.kernel.nearest,
      })
      .png()
      .toBuffer();
    await backupIfExists(PROP_OUT, 'prop_pillar.png');
    await sharp(png).toFile(path.join(PROP_OUT, 'prop_pillar.png'));
    console.log('prop_pillar from temple kit', w, h);
  }

  // Curated freestanding wall/corner props (SE only — no autotile).
  const wallRoot = path.join(STAGE, 'sbs-wall/raw');
  /** @type {{ rel: string, out: string }[]} */
  const WALL_PROPS = [
    {
      rel: 'Large Tiles/Thick 144x200/Thick_Stone_01-SE-144x200.png',
      out: 'prop_wall_stone.png',
    },
    {
      rel: 'Large Tiles/Thick 144x200/Thick_Brick_01-SE-144x200.png',
      out: 'prop_wall_brick.png',
    },
    {
      rel: 'Large Tiles/Thick 144x200/Corner_Stone_01-SE-160x200.png',
      out: 'prop_wall_corner.png',
    },
    {
      rel: 'Large Tiles/Flat 128x192/Flat_Stone_01_WindowA-SE-128x192.png',
      out: 'prop_wall_window.png',
    },
  ];
  await mkdir(PROP_OUT, { recursive: true });
  for (const w of WALL_PROPS) {
    const src = path.join(wallRoot, w.rel);
    const { data, info } = await sharp(src)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const px = Buffer.from(data);
    keyBg(px);
    const png = await sharp(px, {
      raw: { width: info.width, height: info.height, channels: 4 },
    })
      .resize(128, 180, {
        fit: 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
        kernel: sharp.kernel.nearest,
      })
      .png()
      .toBuffer();
    await backupIfExists(PROP_OUT, w.out);
    await sharp(png).toFile(path.join(PROP_OUT, w.out));
    console.log('wall prop', w.out, '←', path.basename(w.rel));
  }

  console.log('done sbs tiles');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
