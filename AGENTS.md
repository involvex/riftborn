# AGENTS.md — Riftborn

Guidance for AI coding agents working in this repo. Prefer this file over guessing.

## What this is

**Riftborn** — 2.5D isometric ARPG (Phaser 4 + Bun/Vite + Electron). Hub town + wilderness POIs + Diablo-style rifts. Solo-first; optional local co-op.

## Stack & layout

| Area                | Path                                                                         |
| ------------------- | ---------------------------------------------------------------------------- |
| Game entry          | `src/main.ts`                                                                |
| Scenes              | `src/scenes/` (`BootScene`, `CharacterCreateScene`, `WorldScene`, `UIScene`) |
| Entities            | `src/entities/`                                                              |
| Systems             | `src/systems/` (`GameState`, combat, inventory, skills, …)                   |
| Hub / POIs / chests | `src/world/MapGen.ts`                                                        |
| Painted sprites     | `public/assets/sprites/game/`                                                |
| Inventory icons     | `public/assets/icons/`                                                       |
| Co-op server        | `server/index.ts`                                                            |
| Electron shell      | `electron/main.cjs`                                                          |
| Mobile shell        | `mobile/` (Expo WebView → Vite/`dist`, Phaser `?touch=1`)                    |
| Agent smoke         | `e2e/hub.smoke.spec.ts`                                                      |

Package manager: **Bun**. TypeScript strict. Phaser **4.2.x**.

## Commands

```bash
bun install
bun run dev              # http://localhost:5173
bun run typecheck
bun run lint
bun run format           # mutates files — local fix only, not CI
bun run format:check     # read-only; used by verify + CI
bun run build
bun run test             # unit tests under src/
bun run test:smoke       # Playwright hub + SHIFT specs → artifacts/
bun run test:e2e         # Full Playwright suite (23 tests); CI uses this
bun run version:sync     # root package.json → mobile + Gradle versionCode
bun run verify           # format:check → typecheck → lint → test → build → smoke
                         # (non-mutating except build/smoke artifacts)
# CI also: bun run build + bun check -p mobile (before Playwright)
bunx playwright install chromium   # once per machine
```

Desktop: `bun run desktop` / `bun run desktop:prod`. Icons: put art in `electron/build/source-icon.jpg` then `bun run icons` (Electron ICO + Expo `mobile/assets` + favicon + Store AppX tiles).

Microsoft Store AppX (tester / hidden listing):
[9PK475MX7JFQ](https://apps.microsoft.com/store/detail/9PK475MX7JFQ).
Put Partner Center identity in `.env` (KEY=value per `.env.example`,
or paste the identity page). Then `bun run build:msstore` →
`release/Riftborn-*-store.appx`. Updates + promo notes:
[`docs/RELEASE.md`](docs/RELEASE.md). Privacy page:
`site/privacy.html` → `https://involvex.github.io/riftborn/privacy.html`.
Beta key form (no codes in git): `site/beta.html` →
`https://involvex.github.io/riftborn/beta.html` — ops in
[`docs/BETA_KEYS.md`](docs/BETA_KEYS.md).

Mobile (Expo WebView, not a React Native rewrite of the game):

```bash
bun run mobile:dev      # Vite (if needed) + debug APK on device (LAN)
bun run mobile:build    # release APK with game bundled offline (no server)
bun run mobile:lan      # optional: only write mobile/.env
```

Agent skill: `.agents/skills/expo-android-games` (browser `?touch=1` + phone viewport; user runs ADB).

Touch HUD: `TouchControls` (stick / ATK / E / DASH) + raised ability bar. Desktop: `HotkeyDock` + flush `MiniMap`.

**Graphics quality:** Auto → **Medium** (`renderScale` 0.85) on touch / coarse; **High** on desktop. **Low** (0.65) stays the FPS escape hatch. Cycle Auto → Low → Medium → High. **Show FPS** (Settings, default Off) gates the corner `FpsHud`. World labels use `WorldLabelStyle` (16px touch); HUD floors at `TOUCH_FONT_MIN_PX` 15.

**Floor tiles:** `public/assets/tiles/*.png` are **256×128** iso diamonds (`TILE_ART_SCALE` 0.25). Biome floors via `BiomeLook.floorTiles` + `biome.tileWeights` / `pickWeightedTileKey`; hub plaza uses `tile_hub_plaza_warm` / `tile_hub_cobble_wet`. Import: `bun run scripts/import-tiles-2x.mjs`.

**Before declaring done:** `bun run verify` (or the same stages by hand).
After map/POI/town-safety changes, smoke is already in `verify`.

**Git:** commit/push only when the user asks. Do not amend pushed commits or force-push `main`.

## Agent visual / world verification

Phaser draws on a canvas — DOM selectors won’t see enemies or POIs.

1. Boot with `/?smoke=1` (skips menus; creates a fresh warrior in the hub).
2. Read live state via `window.__RIFTBORN` (`src/debug/RiftbornDebug.ts`):
   - Installed only under `import.meta.env.DEV` or `/?smoke=1` (prod builds omit it).
   - `ready`, `snapshot()`, `hostilesNearTown(margin?)`, `nearestHostileDistToPlaza()`
   - Snapshot includes plaza bounds, player, enemies, POIs, chests, hub size.
3. Run `bun run test:smoke` — hub size 64, ≥8 POIs, **no hostiles in town soft buffer (margin 10)**, plus SHIFT ash/shadow layer shots; writes `artifacts/hub.png` / `j1-*.png`.
4. Agents can **Read** `artifacts/hub.png` after smoke for a visual check.

Do not rely on paste-a-screenshot alone after map/POI edits — prefer smoke + `__RIFTBORN`.

## Game design anchors

- **Hub:** `HUB_SIZE` 64 (`MapGen.ts`). Safe plaza `PLAZA` (~28–36). Soft buffer `nearTown()` keeps packs off the shops.
- **Town spawn:** `HUB_SPAWN` (~32.5, 33.5). Press **B** to return to town.
- **POIs:** camp, ruin, scout, shrine, warren, grove, watch, cairn — packs + often a loot chest.
- **Ember Shrine:** **E** near altar → timed damage buff (`SkillSystem.applyShrineBuff`), 90s shrine cooldown.
- **Ash Scout:** elite; kill toast names rarity; gear floor magic+.
- **Chests:** **E** to open — gold / mats / gear by `lootTier`.
- **Facing:** `spriteFacingFromDelta` in `IsoMath.ts` — 8-way octant + lean. Multi-row sheets (`DIR_STRIDE` 20) play `${key}_${kind}_${octant}`; 1-row sheets keep sticky `flipX`. Heroes ship **8 facing rows** (`process-hero-facing.mjs` ← `assets-src/sprites/facing/`); LPC trash (`spr_shade` / crawler / wisp / bat) ship 4; bosses stay 1-row flip.
- **Passive HP regen:** `GameState.tickRegen` — none for ~5s after a hit; out of combat regenerates fast (~3.5–5.5% max HP/s + STA), stronger in town.
- **Inventory icons:** `ItemIcons.ts` maps gear/materials to `public/assets/icons/` (LootLoop-sourced painted icons).
- **Vendor:** Mira shop Buy/Sell tabs; item `sellValue` + `gearSellValue()`; **Sort** in bag; Esc → Settings → Auto-sell junk (common gear → gold on loot). **Chase · Set Slot** offer when a class set is incomplete (`hubSetSinkTarget` / `set_chase`). Walk-up toast + `E · Chase …` prompt (`hubSinkProximityToast`).
- **Bram / forge:** Craft bench + **Set Patch** (4 Ore + 4 Scrap → missing set slot); forge bounty pays that piece when chase is open (`grantHubSetSinkReward`). Same proximity toast / `E · Patch …` prompt.
- **Set breakpoints:** equip crossing 2pc/4pc emits `SET_BREAKPOINT` toast; ability bar gold-rims 4pc family skills (`setSkillFamilyMult`).
- **Nix (trader):** plaza west of spawn — Buy supplies/tonics, sell mats at 1.4×, Repair patch-up (`TraderSystem` / `TraderPanel`).
- **Attack feel:** sprite attack frames (sheet 10–13) + class-colored slash VFX in `Player.showSlash`. New swing art needs new frames in `public/assets/sprites/game/`.
- **Class skills (1/2/3/4):** all four unlocked at create — Warrior Leap/Cleave/Bash/Battle Cry, Mystic Pulse/Slash/Seal/Rift Step, Mage Bolt/Nova/Barrier/Chain Surge. Cast VFX in `SkillVfx.ts`; ranks via skill points (`K`). Forks (Whirl/Charge, Echo/Lance, Meteor/Spark) replace a starter on the bar — K panel shows `ON n` / `FORK` / `→ Charge` via `skillNodeBarStatus`.
- **Rifts:** depth 1–10 from player level (`RiftDepth.ts`); packs/HP/dmg/loot scale; Rift Lord + boss chest; HUD shows `D#`. Random run mods (`RiftModifiers.ts`: Dense / Glass / Gilded).
- **Saves:** 3 character slots on boot (`SaveStore`); legacy single save migrates to slot 1.
- **Bounty Board:** plaza NPC south of spawn — **E** accept (scout / chests / cull / shrine / bramble); HUD ★ line; progress + cooldown persist on character save.
- **Map:** corner minimap + **M** full overlay (`MapModel` / `MiniMap` / `MapOverlay`); top-down from layout data, not iso screenshot. Fog of war — tiles reveal within radius as you walk; **hub fog persists** on character save (`hubExplored`), rift fog resets each run.

## Controls (player)

WASD move · LMB attack · E interact/gather/chest/shrine · F craft · 1/2/3/4 skills · Q SHIFT · T equip tool · M map · R rift · B town · I inventory · C character · K skill tree · Esc settings.

Touch (`/?touch=1` or coarse/small): virtual stick · ATK · E · DASH · SHIFT · INV/MAP/MENU · ability bar 1/2/3/4.

## Audio

- A1b jam SFX/music live in `public/assets/audio/sfx/` and `…/music/` (WAV, CC0 synth).
- Regenerate: `bun run scripts/gen-placeholder-sfx.mjs`
- SFX load via `preloadAudio` in BootScene; playback through `AudioBus`
  (Phaser files first; WebAudio SFX beeps + soft music pads as fallback
  when the cache misses — see `MusicPlayback.ts`).
- Music loads lazily per track on first `playMusic` (never in Boot
  preload; pad plays meanwhile). OGG primary + WAV fallback per
  `MUSIC_PATHS` in `AudioBus.ts`; regenerate OGGs with
  `bun run audio:ogg` after touching WAVs.
- Hub vs rift/boss music swaps in `WorldScene.loadZone` / boss sync.

## Jam asset strategy (Game Off / free tools)

- **Reuse first:** recolor existing sprites in `public/assets/sprites/game/`
  and icons in `public/assets/icons/` (Libresprite).
- **Character poses:** put sources in `assets-src/sprites/` as
  `{base}_idle.png`, `{base}_walk_0..n.png`, `{base}_attack_0..n.png`
  (prompts in `public/assets/sprites/_prompts/poses.json`). Hero facing
  extras: `assets-src/sprites/facing/{base}_idle_{n|ne|e|s}.png` →
  `bun run scripts/import-hero-facing.mjs` then
  `process-hero-facing.mjs` (8×20 sheets). Run
  `bun run sprites:process` →
  sheets in `public/assets/sprites/game/spr_*.png` (heroes overwritten
  last to 8-dir). Numbered walks beat idle-only bob. Only `game/` ships —
  everything under `assets-src/` stays out of the web build (sources).
- **Gen tools:** HF Qwen MCP, `D:\repos\involvex\image-worker`
  (`bun run src/index.ts generate …`), `D:\repos\image-wizard-cli` (Bing).
  Character / enemy sheets stay **128×128** through `process-sprites`
  (`synthOnly` idle → bob/lunge); use Bing `--no-post` — do not run the
  CLI `enemies` 64px post category on figure sources.
  Fill gaps: `bun run scripts/synth-extra-walk-poses.mjs`.
- **SFX:** [sfxr.me](https://sfxr.me/) / ChipTone → drop into
  `public/assets/audio/sfx/`.
- **Music:** [BeepBox](https://www.beepbox.co/) / JummBox loops →
  `public/assets/audio/music/`.
- Prefer **CC0** packs (Kenney, OpenGameArt). No paid assets for jam builds.
- **LPC enemies** (Charles Sanchez): `assets-src/sprites/lpc/` → `spr_shade` /
  `spr_crawler` / `spr_wisp` / `spr_bat` (Nightwing elite) via
  `process-lpc-enemies.mjs` (**CC-BY-SA 3.0** — see
  `public/assets/ATTRIBUTION.md`).
- **Ash Scout / Nightwing:** named elites; kill toast + gear floor magic+.
- **Particles** (hackcraft.de CC-BY): `vfx/particles/` → combat bursts in
  `CombatVfx.ts` (`process-particles.mjs`).
- `bun run sprites:process` runs AI sheets, LPC enemies, combat-frame
  append, hero 8-dir facing, then particles.
- First-run tutorial: `TutorialOverlay` (`localStorage` key
  `riftborn.tutorial.v2`); skipped on `/?smoke=1`. Replay from
  Esc → Settings → **Replay intro** (`resetIntroProgress` clears
  tutorial + `riftborn.firstsession.v1`, then `ui:showTutorial`).

## Coding conventions

- Keep changes scoped; no drive-by refactors or unsolicited markdown.
- Match existing Phaser patterns (containers, `worldToScreen`, `snapToTile`).
- Prefer extending `MapGen` / `WorldScene` / systems over new frameworks.
- Line length ~80 where practical; Prettier owns formatting.
- **EOL:** `.gitattributes` forces LF (`* text=auto eol=lf`); Prettier
  `endOfLine: auto`. Never “fix” a CRLF `format:check` warning with a
  mass `bun run format` — fix the checkout / attributes instead.
- Data-driven content in `src/data/*.json` when adding enemies, loot, skills, items.

## Save note

Save version is in `SaveStore` / `CharacterSave` (v5). Mid-rift runs persist via `riftRun` (incl. skill CDs, barrier, shrine buff); corrupt/missing blobs still HubResume to plaza. Old hub coordinates outside the current plaza snap back to town spawn on load.

## What not to do

- Don’t invent a second map generator — edit `generateHub` / `generateRift`.
- Don’t assert gameplay via DOM text alone; use `__RIFTBORN` or smoke.
- Don’t commit `artifacts/*.png` (gitignored); keep `artifacts/.gitkeep`.
- Don’t push without explicit user permission.

## Current work

See [`ROADMAP.md`](ROADMAP.md) — post-v0.2.3 walls/PVFX/uniques + boot
progress, OGG music, and map labels shipped in **v0.2.4**; **Now** is
Hero facing walk paint.

## Learned User Preferences

- On `/ship` / ship-roadmap: commit, push, and open the PR without asking; ship only the next unchecked `## Now` item; do not watch CI afterward (OpenCode babysit owns that).
- Prefer Grok `/cloud-use` for Computer Use validation; do not drive local Computer Use for that workflow.
- User runs ADB / device installs themselves; prefer browser `/?touch=1` + phone viewport for agent mobile checks.
- When the user is busy or says skip playtest, keep shipping no-playtest slices; deprioritize itch/share/playtest-gated work unless asked.
- After merges, cleaning stale local feature branches is welcome when requested alongside ship.
- When implementing an attached plan, do not edit the plan file; reuse existing todos instead of recreating them.

## Learned Workspace Facts

- Feature shipping is driven by root `ROADMAP.md` (`## Now` / `## Later` / `## Done`) and GitHub `involvex/riftborn`.
- Mobile Expo skill path: `.agents/skills/expo-android-games` (browser touch viewport; user owns ADB).
- A separate Estella-engine prototype lives at `D:\repos\riftborn-estella` and is not this Phaser repo.
