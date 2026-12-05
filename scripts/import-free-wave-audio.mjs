/**
 * Replace jam synth SFX/music with CC0 OGA + Kenney clips (WAV paths unchanged).
 *
 *   bun run scripts/import-free-wave-audio.mjs
 */
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const STAGE = 'I:/Downloads/riftborn-gratis/audio';
const SFX_OUT = path.join(ROOT, 'public/assets/audio/sfx');
const MUSIC_OUT = path.join(ROOT, 'public/assets/audio/music');
const BACKUP = path.join(ROOT, 'assets-src/audio/pre-free-wave');

function ffmpeg(...args) {
  const r = spawnSync('ffmpeg', ['-y', ...args], {
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024,
  });
  if (r.status !== 0) {
    throw new Error(
      `ffmpeg failed: ${args.join(' ')}\n${r.stderr?.slice(-400)}`,
    );
  }
}

async function backup(dir, name) {
  await mkdir(BACKUP, { recursive: true });
  try {
    await copyFile(path.join(dir, name), path.join(BACKUP, name));
  } catch {
    /* ok */
  }
}

async function toWav(src, dest, opts = []) {
  ffmpeg('-i', src, ...opts, '-ar', '44100', '-ac', '1', dest);
}

const SFX = [
  {
    out: 'ui-click.wav',
    src: path.join(STAGE, 'sfx-80-cc0/raw/misc_01.ogg'),
  },
  {
    out: 'hit.wav',
    src: path.join(STAGE, 'sfx-80-cc0/raw/metal_01.ogg'),
  },
  {
    out: 'skill.wav',
    src: path.join(STAGE, 'sfx-80-cc0/raw/spell_01.ogg'),
  },
  {
    out: 'level-up.wav',
    src: path.join(STAGE, 'sfx-80-cc0/raw/spell_02.ogg'),
  },
  {
    out: 'death.wav',
    src: path.join(STAGE, 'sfx-80-cc0/raw/creature_die_01.ogg'),
  },
  {
    out: 'loot.wav',
    src: path.join(STAGE, 'sfx-80-cc0/raw/item_coins_01.ogg'),
  },
  {
    out: 'loot-magic.wav',
    src: path.join(STAGE, 'sfx-80-cc0/raw/item_gem_01.ogg'),
  },
  {
    out: 'loot-rare.wav',
    src: path.join(STAGE, 'sfx-80-cc0/raw/item_gem_02.ogg'),
  },
  {
    out: 'loot-legendary.wav',
    src: path.join(STAGE, 'sfx-80-cc0/raw/item_gem_03.ogg'),
  },
  {
    out: 'swing.wav',
    src: path.join(STAGE, 'sfx-80-cc0/raw/blade_01.ogg'),
  },
  {
    out: 'open.wav',
    src: path.join(STAGE, 'kenney-rpg/raw/OGG/doorOpen_1.ogg'),
  },
];

async function main() {
  await mkdir(SFX_OUT, { recursive: true });
  await mkdir(MUSIC_OUT, { recursive: true });

  for (const s of SFX) {
    await backup(SFX_OUT, s.out);
    await toWav(s.src, path.join(SFX_OUT, s.out));
    console.log('sfx', s.out);
  }

  await backup(MUSIC_OUT, 'hub.wav');
  await toWav(
    path.join(STAGE, 'music/TownTheme.mp3'),
    path.join(MUSIC_OUT, 'hub.wav'),
  );
  console.log('music hub.wav');

  await backup(MUSIC_OUT, 'combat.wav');
  await toWav(
    path.join(STAGE, 'music/battleThemeA.mp3'),
    path.join(MUSIC_OUT, 'combat.wav'),
  );
  console.log('music combat.wav');

  // Stage boss + dungeon loops without wiring (no playback hook yet).
  const staged = path.join(STAGE, 'music/staged');
  await mkdir(staged, { recursive: true });
  await toWav(
    path.join(STAGE, 'music/dungeon002.ogg'),
    path.join(staged, 'rift-ambient.wav'),
  );
  const bossSrc = path.join(STAGE, 'music/boss-battle.wav');
  await copyFile(bossSrc, path.join(staged, 'boss-battle.wav'));
  await writeFile(
    path.join(staged, 'README.txt'),
    'rift-ambient.wav + boss-battle.wav staged from CC0 OGA; not wired in AudioBus yet.\n',
  );
  console.log('staged rift/boss music under', staged);
  console.log('done free-wave audio');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
