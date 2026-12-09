# Third-party art attribution

## Fonts

- **Spectral** (Regular / Bold) — Natanael Gama / Production Type
  via Google Fonts (`ofl/spectral`)
- **License:** [SIL Open Font License 1.1](https://scripts.sil.org/OFL)
- **Used as:** `fonts/Spectral-*.ttf` for gameplay toasts and short popups
- License text: `fonts/OFL-Spectral.txt`

## Audio

Free-wave CC0 replacements (2026-12-05) for the jam synth placeholders:

- **80 CC0 RPG SFX** — rubberduck
  https://opengameart.org/content/80-cc0-rpg-sfx · CC0
  → swing / hit / skill / loot / death / UI click keys
- **RPG Audio** — Kenney
  https://kenney.nl/assets/rpg-audio · CC0 (OGA mirror used)
  → `open.wav`
- **Town Theme RPG** — cynicmusic
  https://opengameart.org/content/town-theme-rpg · CC0 → `hub.wav`
- **Battle Theme A** — cynicmusic
  https://opengameart.org/content/battle-theme-a · CC0 → `combat.wav`
- **Dungeon Ambience** — yd
  https://opengameart.org/content/dungeon-ambience · CC0 → `rift.wav`
- **Boss Battle Music** — SubspaceAudio / Juhani Junkala
  https://opengameart.org/content/boss-battle-music · CC0 → `boss.wav`

Regenerate mappings with `bun run scripts/import-free-wave-audio.mjs`.

## Liberated Pixel Cup monsters

- **Author:** Charles Sanchez (CharlesGabriel)
- **Source:** Liberated Pixel Cup / OpenGameArt (`lpc-monsters`)
- **License:** [CC-BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)
  and/or [GNU GPL 3.0](https://www.gnu.org/licenses/gpl-3.0.html)
- **Used as:** `assets-src/sprites/lpc/*.png` → processed into
  `sprites/game/spr_shade.png`, `spr_crawler.png`, `spr_wisp.png`,
  `spr_bat.png`

Share-alike applies to modifications of these sprites.

## Mekai Fantasy Medieval (FREE files only)

- **Author:** Mekai Games
- **Source:** itch.io FREE zips only (Warrior / Hound / King classic)
  - https://mekai-games.itch.io/skeleton-series-pack-1-bone-crew
  - https://mekai-games.itch.io/skeleton-series-pack-2-dark-hunt
  - https://mekai-games.itch.io/fantasy-medieval-series-pack-3-undead-lords
- **License:** commercial use OK; credit appreciated; no resale / NFT / AI training
- **Used as:** `spr_skeleton_warrior.png`, `spr_skeleton_hound.png`,
  `spr_skeleton_king.png` (scaled to 128px 8×20 sheets)
- Credit: Fantasy Medieval Series by MEKAI GAMES

## Floor tiles & props (Screaming Brain Studios)

- **Source:** OpenGameArt mirrors of the itch CC0 packs
  - https://opengameart.org/content/1000-isometric-floor-tiles
  - https://opengameart.org/content/1800-isometric-wall-tiles
  - https://opengameart.org/content/300-isometric-object-tiles
- **License:** CC0-1.0
- **Used as:** curated `public/assets/tiles/*.png` floors +
  `prop_crate.png` / `prop_pillar.png` + wall extras
  (`prop_wall_stone` / `prop_wall_brick` / `prop_wall_corner` /
  `prop_wall_window` from the Large wall pack, SE only — no autotile)

## Particle FX (Kenney)

- **Author:** Kenney
- **Source:** https://kenney.nl/assets/particle-pack · CC0
  (OGA mirror `kenney_particlePack.zip`)
- **Used as:** `vfx/particles/*.png` combat burst textures
  (replaced prior hackcraft.de CC-BY particles)

Credit “Kenney.nl” is appreciated, not required.

## Animated skill / combat VFX (PVFX Foundry)

- **Author:** Neri / PVFX Foundry
- **Source:** https://nerijs.itch.io/pvfx-foundry · CC0-1.0
- **Used as:** curated `lit/grid` sheets under `vfx/sheets/pvfx_*.png`
  (hit / slash / crit / burn / cast / nova / barrier / chain / blink / leap;
  second wave: acid / meteor / frost / whirl / spark / shot;
  third wave: nature / holy / ice_cast)
- Import: `bun run scripts/import-pvfx-sheets.mjs`
