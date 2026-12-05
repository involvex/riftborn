import Phaser from 'phaser';
import { Events, gameEvents } from '../core/EventBus';
import { audioBus } from '../core/AudioBus';
import {
  formatHotkey,
  HOTKEY_LABELS,
  keyCodeFromSetting,
} from '../core/Hotkeys';
import {
  cycleGraphicsQuality,
  getAppliedRenderScale,
  graphicsQualityLabel,
  refreshGraphicsProfile,
} from '../core/GraphicsQuality';
import {
  autoSellThresholdLabel,
  cycleAutoSellThreshold,
  cycleShakeStrength,
  cycleShiftFxIntensity,
  settingsStore,
  shakeStrengthLabel,
  shiftFxIntensityLabel,
  type HotkeyAction,
  DEFAULT_HOTKEYS,
} from '../core/SettingsStore';
import { isFullscreen, setFullscreen } from '../core/Fullscreen';
import { downloadTextFile, pickTextFile } from '../core/SaveFileIo';
import { saveStore } from '../core/SaveStore';
import { createVolumeSlider } from '../ui/VolumeSlider';
import { DamageNumberPool } from '../ui/DamageNumberPool';
import {
  attachOverlayDismiss,
  makePanelHitBlock,
  type OverlayDismissHandles,
} from '../ui/OverlayDismiss';
import { listRecipes } from '../systems/CraftingSystem';
import { describeGear, describeGearFull } from '../systems/ItemGen';
import type { GearInstance } from '../types/game';
import { getItemDef } from '../systems/InventorySystem';
import { MAX_LEVEL, STAT_POINTS_PER_LEVEL } from '../systems/ProgressionSystem';
import { characterSetBonusLines } from '../systems/SetBonus';
import { hubSetSinkTarget } from '../systems/SetChase';
import { grantHubSetSinkReward } from '../systems/ShopSystem';
import { gameState } from '../systems/GameState';
import { AbilityBar } from '../ui/AbilityBar';
import { HudBars } from '../ui/HudBars';
import { InventoryPanel } from '../ui/InventoryPanel';
import { BossHpHud } from '../ui/BossHpHud';
import { RiftProgressHud } from '../ui/RiftProgressHud';
import { ShiftHud } from '../ui/ShiftHud';
import { ShopPanel } from '../ui/ShopPanel';
import { TraderPanel } from '../ui/TraderPanel';
import { SkillTreePanel } from '../ui/SkillTreePanel';
import { layoutCharacterSheet } from '../ui/CharacterSheetLayout';
import { MiniMap } from '../ui/MiniMap';
import { MapOverlay } from '../ui/MapOverlay';
import type { MapSnapshot } from '../ui/MapModel';
import { HotkeyDock } from '../ui/HotkeyDock';
import { FpsHud } from '../ui/FpsHud';
import { uiFontGameSize } from '../core/UiFont';
import { computeGameTouchLayout } from '../ui/TouchLayout';
import { shouldShowTouchControls, TouchControls } from '../ui/TouchControls';
import { TutorialOverlay } from '../ui/TutorialOverlay';
import { FirstSessionHint } from '../ui/FirstSessionHint';
import { resetIntroProgress } from '../systems/IntroReplay';
import {
  buildSaveExport,
  parseSaveImport,
  saveExportFilename,
  saveImportConfirmLines,
  stringifySaveExport,
} from '../systems/SaveExport';
import type { CharacterSave } from '../types/save';
import {
  hasCompletedFirstSession,
  markFirstSessionCompleted,
  nextFirstSessionHint,
  type FirstSessionStep,
} from '../systems/FirstSession';
import { SummaryOverlay } from '../ui/SummaryOverlay';
import {
  normalizeRiftEnd,
  riftEndAction,
  riftEndLines,
  riftEndTitle,
  type RiftEndFacts,
} from '../systems/RiftEndSummary';
import { uiPanelSize, uiPanelSizeGame } from '../core/UiScale';
import {
  computeCraftPanelLayout,
  craftPanelFromViewport,
  craftRectCenter,
} from '../ui/CraftPanelLayout';
import {
  navEnterPlay,
  navSetOverlay,
  navSetPaused,
} from '../core/GameNavState';
import { netClient } from '../net/NetClient';
import { DEFAULT_COOP_WS, normalizeCoopHostUrl } from '../systems/CoopGate';

type MenuPage = 'root' | 'settings' | 'hotkeys' | 'coop';

export class UIScene extends Phaser.Scene {
  private hudBars!: HudBars;
  private hotkeyDock!: HotkeyDock;
  private fpsHud!: FpsHud;
  private touchControls!: TouchControls;
  private toastText!: Phaser.GameObjects.Text;
  private craftPanel!: Phaser.GameObjects.Container;
  private craftBg!: Phaser.GameObjects.Rectangle;
  private craftTitle!: Phaser.GameObjects.Text;
  private craftClose!: Phaser.GameObjects.Text;
  private craftRowBtns: Phaser.GameObjects.Text[] = [];
  private craftSetPatchBtn!: Phaser.GameObjects.Text;
  private charPanel!: Phaser.GameObjects.Container;
  private charBg!: Phaser.GameObjects.Rectangle;
  private charTitle!: Phaser.GameObjects.Text;
  private charClose!: Phaser.GameObjects.Text;
  private charStatBtns: Phaser.GameObjects.Text[] = [];
  private menuPanel!: Phaser.GameObjects.Container;
  private menuBg!: Phaser.GameObjects.Rectangle;
  private menuTitle!: Phaser.GameObjects.Text;
  private menuBody!: Phaser.GameObjects.Container;
  private charBody!: Phaser.GameObjects.Text;
  private damageLayer!: Phaser.GameObjects.Container;
  private damagePool!: DamageNumberPool;
  private inventoryPanel!: InventoryPanel;
  private shopPanel!: ShopPanel;
  private traderPanel!: TraderPanel;
  private skillPanel!: SkillTreePanel;
  private abilityBar!: AbilityBar;
  private riftHud!: RiftProgressHud;
  private bossHpHud!: BossHpHud;
  private miniMap!: MiniMap;
  private mapOverlay!: MapOverlay;
  private tutorial!: TutorialOverlay;
  private firstSessionHint!: FirstSessionHint;
  private firstSessionMoved = false;
  private firstSessionKilled = false;
  private firstSessionDebugStep: FirstSessionStep | null = null;
  private summaryOverlay!: SummaryOverlay;
  private lastMapSnap: MapSnapshot | null = null;
  private unsubs: (() => void)[] = [];
  private shopOpen = false;
  private traderOpen = false;
  private keyChar!: Phaser.Input.Keyboard.Key;
  private keyInv!: Phaser.Input.Keyboard.Key;
  private keySkills!: Phaser.Input.Keyboard.Key;
  private keyMap!: Phaser.Input.Keyboard.Key;
  private keyTool!: Phaser.Input.Keyboard.Key;
  private keyMenu!: Phaser.Input.Keyboard.Key;
  private gearKeys: Phaser.Input.Keyboard.Key[] = [];
  private charOpen = false;
  private craftOpen = false;
  private menuOpen = false;
  /** Last setModalChrome arg — SETTINGS_CHANGED reuses it for FPS. */
  private modalChromeOn = false;
  private menuPage: MenuPage = 'root';
  private awaitingRebind: HotkeyAction | null = null;
  private rebindHint!: Phaser.GameObjects.Text;
  private charDismiss!: OverlayDismissHandles;
  private charBodyMaxH = 240;
  private charBodyW = 340;
  private menuDismiss!: OverlayDismissHandles;
  private craftDismiss!: OverlayDismissHandles;

  constructor() {
    super('UIScene');
  }

  create(): void {
    navEnterPlay();
    this.bindHotkeys();

    this.hudBars = new HudBars(this);
    this.hotkeyDock = new HotkeyDock(this);
    this.fpsHud = new FpsHud(this);
    this.touchControls = new TouchControls(this);
    const touchOn = shouldShowTouchControls();
    this.touchControls.setEnabled(touchOn);
    this.hotkeyDock.setVisible(!touchOn);

    this.toastText = this.add
      .text(this.scale.width / 2, 80, '', {
        fontFamily: 'Spectral, Georgia, serif',
        fontSize: '18px',
        color: '#f0e6d0',
        backgroundColor: '#000000aa',
        padding: { x: 16, y: 10 },
        resolution: 2,
        stroke: '#0a0c10',
        strokeThickness: 3,
        align: 'center',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(10_001)
      .setAlpha(0);

    this.damageLayer = this.add.container(0, 0).setDepth(10_002);
    this.damagePool = new DamageNumberPool(this, this.damageLayer);
    this.inventoryPanel = new InventoryPanel(this);
    this.shopPanel = new ShopPanel(this);
    this.traderPanel = new TraderPanel(this);
    this.skillPanel = new SkillTreePanel(this);
    this.abilityBar = new AbilityBar(this);
    this.riftHud = new RiftProgressHud(this);
    this.bossHpHud = new BossHpHud(this);
    new ShiftHud(this);
    this.miniMap = new MiniMap(this);
    this.mapOverlay = new MapOverlay(this);
    this.tutorial = new TutorialOverlay(this);
    this.firstSessionHint = new FirstSessionHint(this);
    this.summaryOverlay = new SummaryOverlay(this);
    this.buildCraftPanel();
    this.buildCharPanel();
    this.buildMenuPanel();
    this.refresh();
    // Defer so HUD layout settles before the modal dim.
    this.time.delayedCall(350, () => this.tutorial.maybeShow());
    this.events.on('tutorial:dismissed', () => this.maybeShowFirstSession());
    // If tutorial was already seen/skipped, start after the same settle delay.
    this.time.delayedCall(380, () => this.maybeShowFirstSession());

    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      if (!this.awaitingRebind) return;
      event.preventDefault();
      event.stopPropagation();
      const action = this.awaitingRebind;
      let name = event.key.toUpperCase();
      if (event.code === 'Space') name = 'SPACE';
      if (event.key === 'Escape') name = 'ESC';
      if (event.key === '3') name = 'THREE';
      if (event.key === '1') name = 'ONE';
      if (event.key === '2') name = 'TWO';
      if (event.key === '3') name = 'THREE';
      if (event.key === '4') name = 'FOUR';
      if (
        name.length === 1 ||
        ['SPACE', 'ESC', 'ONE', 'TWO', 'THREE', 'FOUR'].includes(name)
      ) {
        settingsStore.setHotkey(action, name);
        gameEvents.emit(Events.SETTINGS_CHANGED);
        this.awaitingRebind = null;
        this.rebindHint.setText(
          `Bound ${HOTKEY_LABELS[action]} → ${formatHotkey(action)}`,
        );
        this.renderMenuPage();
        audioBus.uiClick();
      }
    });

    this.unsubs.push(
      gameEvents.on(Events.ITEM_ADDED, () => {
        this.refresh();
        if (this.inventoryPanel.open) this.inventoryPanel.refresh();
      }),
      gameEvents.on(Events.ITEM_REMOVED, () => {
        this.refresh();
        if (this.inventoryPanel.open) this.inventoryPanel.refresh();
      }),
      gameEvents.on(Events.EQUIP_CHANGED, () => {
        gameState.recalcMaxHp();
        this.refresh();
        if (this.inventoryPanel.open) this.inventoryPanel.refresh();
      }),
      gameEvents.on(Events.SET_BREAKPOINT, (p) => {
        const d = p as {
          lines: { text: string; color: string; tier: 2 | 4 }[];
        };
        for (const line of d.lines) {
          this.toast(line.text, line.color);
          audioBus.loot(line.tier >= 4 ? 'rare' : 'magic');
        }
      }),
      gameEvents.on(Events.XP_GAINED, (p) => {
        const d = p as { amount?: number };
        this.hudBars.playXpGain(d.amount ?? 0);
        this.refresh();
      }),
      gameEvents.on(Events.STATS_CHANGED, () => {
        gameState.recalcMaxHp();
        gameState.persist();
        this.refresh();
        if (this.charOpen) this.refreshCharBody();
      }),
      gameEvents.on(Events.LEVEL_UP, (p) => {
        const payload = p as {
          level: number;
          unspent?: number;
          skillPoint?: number;
        };
        audioBus.levelUp();
        this.hudBars.playLevelUp();
        this.cameras.main.flash(220, 255, 220, 120, false, undefined, this);
        const bits: string[] = [`Level ${payload.level}!`];
        if (payload.unspent) {
          bits.push(
            `+${STAT_POINTS_PER_LEVEL} attrs (${formatHotkey('character')})`,
          );
        }
        if (payload.skillPoint) {
          bits.push(`+1 skill (${formatHotkey('skills')})`);
        }
        this.toast(bits.join(' '), '#ffe082');
        gameState.recalcMaxHp();
        gameState.persist();
        this.refresh();
        if (this.skillPanel.open) this.skillPanel.refresh();
        if (this.charOpen) this.refreshCharBody();
      }),
      gameEvents.on(Events.SKILL_CHANGED, () => {
        this.refresh();
        this.abilityBar.refresh();
        if (this.skillPanel.open) this.skillPanel.refresh();
      }),
      gameEvents.on(Events.SKILL_CAST, () => this.abilityBar.refresh()),
      gameEvents.on(Events.PLAYER_DAMAGED, () => this.refresh()),
      gameEvents.on(Events.PLAYER_HEALED, () => this.refresh()),
      gameEvents.on(Events.CRAFT_SUCCESS, (p) => {
        const d = p as { recipeId?: string };
        const id = d.recipeId ?? '';
        const pretty =
          id === 'ashen_charm'
            ? 'Ashen Charm'
            : id === 'crystal_lens'
              ? 'Crystal Lens'
              : id === 'grove_tonic'
                ? 'Grove Tonic'
                : id === 'salt_charm'
                  ? 'Salt Charm'
                  : id
                    ? id.replace(/_/g, ' ')
                    : 'item';
        audioBus.open();
        audioBus.loot(id.startsWith('rift_') ? 'magic' : 'common');
        this.toast(`Crafted ${pretty}`);
        this.refresh();
        this.hideCraft();
      }),
      gameEvents.on(Events.DAMAGE_NUMBER, (p) => {
        if (!settingsStore.get().showDamageNumbers) return;
        const d = p as {
          screenX: number;
          screenY: number;
          amount: number;
          kind: string;
        };
        this.damagePool.spawn(d.screenX, d.screenY, d.amount, d.kind);
      }),
      gameEvents.on('ui:toast', (p) => {
        const d = p as { text: string; color?: string };
        this.toast(d.text, d.color);
      }),
      gameEvents.on(Events.JUNK_SOLD, (p) => {
        const d = p as {
          item: { name: string; rarity: string };
          gold: number;
          auto?: boolean;
        };
        if (d.auto) {
          this.toast(`Auto-sold junk ${d.item.name} · +${d.gold}g`);
        }
        this.refresh();
        if (this.inventoryPanel.open) this.inventoryPanel.refresh();
        if (this.shopOpen) this.shopPanel.refresh();
      }),
      gameEvents.on('ui:openCraft', () => {
        this.hideShop();
        this.hideTrader();
        this.showCraft();
      }),
      gameEvents.on('ui:openShop', () => {
        this.hideCraft();
        this.hideTrader();
        this.hideChar();
        this.skillPanel.hide();
        this.inventoryPanel.hide();
        this.showShop();
      }),
      gameEvents.on('ui:openTrader', () => {
        this.hideCraft();
        this.hideShop();
        this.hideChar();
        this.skillPanel.hide();
        this.inventoryPanel.hide();
        this.showTrader();
      }),
      gameEvents.on(Events.RIFT_ENTERED, () => {
        // WorldScene already toasts O2 Kill→Boss→Exit — avoid duplicate.
        this.riftHud.show();
      }),
      gameEvents.on(Events.RIFT_CLEARED, () => {
        this.riftHud.hide();
        this.bossHpHud.hide();
        this.refresh();
      }),
      gameEvents.on(Events.BOSS_HP, (p) => {
        const d = p as {
          active?: boolean;
          name?: string;
          hp?: number;
          maxHp?: number;
        };
        if (!d.active) {
          this.bossHpHud.hide();
          return;
        }
        this.bossHpHud.show({
          name: d.name ?? 'Boss',
          hp: d.hp ?? 0,
          maxHp: d.maxHp ?? 1,
        });
      }),
      gameEvents.on(Events.RIFT_END_SUMMARY, (p) => {
        const facts = normalizeRiftEnd(p as Partial<RiftEndFacts>);
        this.closeAllPanels();
        this.summaryOverlay.show({
          title: riftEndTitle(facts),
          lines: riftEndLines(facts),
          actionLabel: riftEndAction(facts),
          onAction: () => {
            this.summaryOverlay.hide();
            this.setModalChrome(false);
            this.scene.resume('WorldScene');
            gameEvents.emit(Events.RIFT_END_CONFIRM);
            this.refresh();
          },
          onCancel: () => {
            this.setModalChrome(false);
            this.scene.resume('WorldScene');
            gameEvents.emit(Events.RIFT_END_CANCEL);
            this.refresh();
          },
        });
        this.setModalChrome(true);
        this.pauseWorldSafe();
      }),
      gameEvents.on(Events.RIFT_BOSS_SUMMARY, (p) => {
        const d = p as {
          depth: number;
          kills: number;
          modName?: string;
          ruleName?: string;
          gold: number;
          level: number;
        };
        this.closeAllPanels();
        this.summaryOverlay.show({
          title: 'Rift Lord Defeated',
          lines: [
            { text: `Depth D${d.depth}` },
            { text: `Pack kills: ${d.kills}` },
            { text: d.modName ? `Mod: ${d.modName}` : 'Mod: —' },
            {
              text: d.ruleName ? `Rule: ${d.ruleName}` : 'Rule: —',
            },
            { text: `Level ${d.level} · ${d.gold}g` },
            { text: '' },
            { text: 'Loot the chest · Exit portal · B town' },
          ],
          actionLabel: 'Continue',
          onAction: () => {
            this.summaryOverlay.hide();
            this.setModalChrome(false);
            this.scene.resume('WorldScene');
            this.toast('Boss slain — claim loot or leave');
          },
        });
        this.setModalChrome(true);
        this.pauseWorldSafe();
      }),
      gameEvents.on(Events.RIFT_PROGRESS, (p) => {
        const d = p as {
          active?: boolean;
          kills?: number;
          goal?: number;
          phase?: 'fill' | 'boss' | 'exit';
          depth?: number;
          modName?: string;
          ruleName?: string;
          biomeName?: string;
          championAlive?: boolean;
          pressureLabel?: string | null;
        };
        if (!d.active) {
          this.riftHud.hide();
          return;
        }
        this.riftHud.show();
        this.riftHud.setProgress(
          d.kills ?? 0,
          d.goal ?? 1,
          d.phase ?? 'fill',
          d.depth ?? 1,
          d.modName,
          d.ruleName,
          d.biomeName,
          !!d.championAlive,
          d.pressureLabel ?? null,
        );
      }),
      gameEvents.on('ui:dismissSummary', () => {
        if (!this.summaryOverlay.open) return;
        this.summaryOverlay.cancel();
        this.syncNavFlags();
      }),
      gameEvents.on('ui:showTutorial', () => {
        this.closeAllPanels();
        this.tutorial.replay();
        this.syncNavFlags();
      }),
      gameEvents.on('ui:dismissTutorial', () => {
        this.tutorial.dismiss();
        this.syncNavFlags();
      }),
      gameEvents.on('ui:showFirstSession', (p) => {
        const d = p as { step?: FirstSessionStep | null };
        this.firstSessionDebugStep = d.step ?? null;
        if (this.firstSessionDebugStep) {
          this.firstSessionHint.setStep(this.firstSessionDebugStep);
        } else {
          this.maybeShowFirstSession();
        }
      }),
      gameEvents.on(Events.PLAYER_MOVED, () => {
        if (this.firstSessionMoved) return;
        this.firstSessionMoved = true;
        this.maybeShowFirstSession();
      }),
      gameEvents.on(Events.ENEMY_DIED, () => {
        // Hub wilderness kills must not end the first-session coach.
        if (this.firstSessionKilled || !gameState.inRift) return;
        this.firstSessionKilled = true;
        this.maybeShowFirstSession();
      }),
      gameEvents.on(Events.RIFT_ENTERED, () => {
        this.maybeShowFirstSession();
      }),
      gameEvents.on(Events.PLAYER_DIED, (p) => {
        const facts = normalizeRiftEnd({
          ...(p as Partial<RiftEndFacts>),
          kind: 'death',
        });
        this.closeAllPanels();
        this.summaryOverlay.show({
          title: riftEndTitle(facts),
          lines: riftEndLines(facts),
          actionLabel: riftEndAction(facts),
          onAction: () => {
            this.summaryOverlay.hide();
            this.setModalChrome(false);
            gameEvents.emit(Events.RESOLVE_DEATH);
            this.scene.resume('WorldScene');
            this.refresh();
          },
        });
        this.setModalChrome(true);
        this.pauseWorldSafe();
        this.refresh();
      }),
      gameEvents.on(Events.BOUNTY_CHANGED, () => this.refresh()),
      gameEvents.on(Events.BOUNTY_COMPLETE, (p) => {
        const d = p as {
          bounty: {
            kind?: string;
            label: string;
            rewardGold: number;
            rewardXp: number;
            rewardItemId?: string;
          };
        };
        const b = d.bounty;
        gameState.inventory.add('gold', b.rewardGold);
        gameState.progression.addXp(b.rewardXp);
        let itemBit = '';
        // Bram forge contracts pay a missing set slot when the chase is open.
        if (b.kind === 'forge') {
          const gear = grantHubSetSinkReward(
            gameState.inventory,
            gameState.progression.classId,
            gameState.progression.level,
          );
          if (gear) {
            itemBit = ` + ${describeGear(gear)}`;
          } else if (b.rewardItemId) {
            gameState.inventory.add(b.rewardItemId, 1);
            itemBit = ` + ${b.rewardItemId.replace(/_/g, ' ')}`;
          }
        } else if (b.rewardItemId) {
          gameState.inventory.add(b.rewardItemId, 1);
          itemBit = ` + ${b.rewardItemId.replace(/_/g, ' ')}`;
        }
        gameState.persist();
        audioBus.loot('rare');
        audioBus.skill();
        this.toast(
          `Bounty complete — ${b.label} · +${b.rewardGold}g +${b.rewardXp} XP${itemBit}`,
        );
        this.refresh();
      }),
      gameEvents.on(Events.SETTINGS_CHANGED, () => {
        this.bindHotkeys();
        this.hotkeyDock.refresh();
        refreshGraphicsProfile();
        this.syncFpsHudChrome();
      }),
      gameEvents.on('ui:mapSnapshot', (p) => {
        const snap = p as MapSnapshot;
        this.lastMapSnap = snap;
        this.miniMap.apply(snap);
        this.mapOverlay.apply(snap);
      }),
      gameEvents.on('ui:openInventory', () => {
        this.hideCraft();
        this.hideShop();
        this.hideTrader();
        this.hideChar();
        this.skillPanel.hide();
        this.mapOverlay.hide();
        this.inventoryPanel.toggle();
        this.setModalChrome(this.inventoryPanel.open);
        if (this.inventoryPanel.open) this.pauseWorldSafe();
        else this.scene.resume('WorldScene');
      }),
      gameEvents.on('ui:openCharacter', () => {
        this.hideCraft();
        this.hideShop();
        this.hideTrader();
        this.inventoryPanel.hide();
        this.skillPanel.hide();
        this.mapOverlay.hide();
        if (this.charOpen) this.hideChar();
        else this.showChar();
      }),
      gameEvents.on('ui:openSkills', () => {
        this.hideCraft();
        this.hideShop();
        this.hideTrader();
        this.hideChar();
        this.inventoryPanel.hide();
        this.mapOverlay.hide();
        this.skillPanel.toggle();
      }),
      gameEvents.on('ui:toggleMap', () => {
        this.mapOverlay.toggle(this.lastMapSnap);
      }),
      gameEvents.on('ui:toggleMenu', () => {
        if (this.menuOpen) this.hideMenu();
        else this.showMenu();
      }),
      gameEvents.on('nav:backCloseOverlay', () =>
        this.handleBackCloseOverlay(),
      ),
      gameEvents.on('nav:backResume', () => {
        if (this.menuOpen) this.hideMenu();
      }),
    );

    this.layoutToast();
    this.scale.on('resize', () => {
      this.layoutToast();
      this.hudBars.layout();
      this.hotkeyDock.layout();
      this.hotkeyDock.refresh();
      // Touch pads first so AbilityBar / MiniMap share metrics
      this.touchControls.layout();
      this.abilityBar.layout();
      this.miniMap.layout();
      this.riftHud.layout();
      this.bossHpHud.layout();
      this.fpsHud.layout();
      this.layoutCharPanel();
      this.layoutMenuPanel();
      this.layoutCraftPanel();
      if (this.inventoryPanel.open) this.inventoryPanel.layout();
      if (this.shopPanel.open) this.shopPanel.layout();
      if (this.traderPanel.open) this.traderPanel.layout();
      if (this.skillPanel.open) this.skillPanel.layout();
      if (this.mapOverlay.open) this.mapOverlay.layout();
      if (this.summaryOverlay.open) this.summaryOverlay.layout();
      this.firstSessionHint.layout();
    });
  }

  private isSmokeBoot(): boolean {
    try {
      return new URLSearchParams(window.location.search).has('smoke');
    } catch {
      return false;
    }
  }

  private maybeShowFirstSession(): void {
    if (this.firstSessionDebugStep) return;
    const step = nextFirstSessionHint({
      tutorialOpen: this.tutorial.open,
      smoke: this.isSmokeBoot(),
      completed: hasCompletedFirstSession(),
      moved: this.firstSessionMoved,
      inRift: gameState.inRift,
      killedInRift: this.firstSessionKilled,
    });
    if (step === null) {
      this.firstSessionHint.setStep(null);
      return;
    }
    if (step === 'done') {
      markFirstSessionCompleted();
      this.firstSessionHint.setStep(null);
      return;
    }
    this.firstSessionHint.setStep(step);
  }

  /** Close inventory / map / shops / pause before a blocking summary. */
  private closeAllPanels(): void {
    this.hideCraft();
    this.hideShop();
    this.hideTrader();
    this.hideChar();
    this.skillPanel.hide();
    this.inventoryPanel.hide();
    this.mapOverlay.hide();
    if (this.menuOpen) {
      this.menuPanel.setVisible(false);
      this.menuOpen = false;
      this.awaitingRebind = null;
      this.rebindHint.setText('');
    }
    this.syncNavFlags();
  }

  /** Browser/Android Back: close top overlay (not pause). */
  private handleBackCloseOverlay(): void {
    if (this.summaryOverlay.open) {
      this.summaryOverlay.cancel();
      this.syncNavFlags();
      return;
    }
    if (this.tutorial.open) {
      this.tutorial.dismiss();
      this.syncNavFlags();
      return;
    }
    if (this.mapOverlay.open) {
      this.mapOverlay.hide();
      this.syncNavFlags();
      return;
    }
    if (this.inventoryPanel.open) {
      this.inventoryPanel.hide();
      this.syncNavFlags();
      return;
    }
    if (this.skillPanel.open) {
      this.skillPanel.hide();
      this.syncNavFlags();
      return;
    }
    if (this.shopOpen) {
      this.hideShop();
      this.syncNavFlags();
      return;
    }
    if (this.traderOpen) {
      this.hideTrader();
      this.syncNavFlags();
      return;
    }
    if (this.craftOpen) {
      this.hideCraft();
      this.syncNavFlags();
      return;
    }
    if (this.charOpen) {
      this.hideChar();
      this.syncNavFlags();
      return;
    }
    if (this.menuOpen && this.menuPage !== 'root') {
      this.menuPage = this.menuPage === 'hotkeys' ? 'settings' : 'root';
      this.renderMenuPage();
      this.syncNavFlags();
    }
  }

  private syncNavFlags(): void {
    const anyOverlay =
      this.summaryOverlay?.open ||
      this.tutorial?.open ||
      this.mapOverlay?.open ||
      this.inventoryPanel?.open ||
      this.skillPanel?.open ||
      this.shopOpen ||
      this.traderOpen ||
      this.craftOpen ||
      this.charOpen ||
      (this.menuOpen && this.menuPage !== 'root');
    navSetOverlay(!!anyOverlay);
    navSetPaused(this.menuOpen && this.menuPage === 'root' && !anyOverlay);
    // Keep FPS / pads / world pause in sync when closing via ✕ / scrim.
    const modal =
      !!anyOverlay ||
      this.menuOpen ||
      this.charOpen ||
      this.inventoryPanel?.open ||
      this.skillPanel?.open ||
      this.mapOverlay?.open;
    if (this.inventoryPanel) this.setModalChrome(!!modal);
  }

  private bindHotkeys(): void {
    if (!this.input.keyboard) return;
    this.keyChar = this.input.keyboard.addKey(
      keyCodeFromSetting(settingsStore.get().hotkeys.character),
    );
    this.keyInv = this.input.keyboard.addKey(
      keyCodeFromSetting(settingsStore.get().hotkeys.inventory),
    );
    this.keySkills = this.input.keyboard.addKey(
      keyCodeFromSetting(settingsStore.get().hotkeys.skills),
    );
    this.keyTool = this.input.keyboard.addKey(
      keyCodeFromSetting(settingsStore.get().hotkeys.equipTool),
    );
    this.keyMenu = this.input.keyboard.addKey(
      keyCodeFromSetting(settingsStore.get().hotkeys.menu),
    );
    this.keyMap = this.input.keyboard.addKey(
      keyCodeFromSetting(settingsStore.get().hotkeys.map),
    );
    this.gearKeys = [
      this.input.keyboard.addKey('FOUR'),
      this.input.keyboard.addKey('FIVE'),
      this.input.keyboard.addKey('SIX'),
      this.input.keyboard.addKey('SEVEN'),
      this.input.keyboard.addKey('EIGHT'),
      this.input.keyboard.addKey('NINE'),
    ];
  }

  private buildCraftPanel(): void {
    this.craftBg = this.add.rectangle(0, 0, 320, 260, 0x0e1218, 0.94);
    this.craftBg.setStrokeStyle(1, 0xc4a574, 0.7);
    makePanelHitBlock(this.craftBg);
    this.craftTitle = this.add
      .text(0, -110, 'Crafting Bench', {
        fontFamily: 'Georgia, serif',
        fontSize: '20px',
        color: '#e8e4d8',
      })
      .setOrigin(0.5);

    this.craftRowBtns = [];
    const recipes = listRecipes();
    for (const recipe of recipes) {
      const label = `${recipe.name}  (${recipe.ingredients
        .map(
          (ing) => `${ing.qty} ${getItemDef(ing.itemId)?.name ?? ing.itemId}`,
        )
        .join(', ')})`;
      const btn = this.add
        .text(0, 0, label, {
          fontFamily: 'Segoe UI, sans-serif',
          fontSize: '13px',
          color: '#0a0c10',
          backgroundColor: '#c4a574',
          padding: { x: 10, y: 6 },
        })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      btn.on('pointerup', () => {
        if (
          !gameState.crafting.craft(
            recipe.id,
            gameState.progression.level,
            gameState.progression.classId,
          )
        ) {
          this.toast('Missing materials or inventory full');
        }
        gameState.persist();
        this.refresh();
      });
      this.craftRowBtns.push(btn);
    }

    this.craftSetPatchBtn = this.add
      .text(0, 0, 'Set Patch', {
        fontFamily: 'Segoe UI, sans-serif',
        fontSize: '13px',
        color: '#0a0c10',
        backgroundColor: '#f0d090',
        padding: { x: 10, y: 6 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    this.craftSetPatchBtn.on('pointerup', () => {
      const result = gameState.crafting.craftSetPatch(
        gameState.progression.classId,
        gameState.progression.level,
      );
      if (!result.ok) {
        this.toast(result.reason);
        return;
      }
      gameState.persist();
      this.toast(`Forged ${describeGear(result.gear)}`);
      this.refreshSetPatchBtn();
      this.refresh();
    });

    this.craftClose = this.add
      .text(0, 110, 'Close (Esc)', {
        fontFamily: 'Segoe UI, sans-serif',
        fontSize: '14px',
        color: '#8a9aaa',
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    this.craftClose.on('pointerup', () => this.hideCraft());

    this.craftPanel = this.add
      .container(this.scale.width / 2, this.scale.height / 2, [
        this.craftBg,
        this.craftTitle,
        ...this.craftRowBtns,
        this.craftSetPatchBtn,
        this.craftClose,
      ])
      .setScrollFactor(0)
      .setDepth(10_010)
      .setVisible(false);
    this.craftDismiss = attachOverlayDismiss(this, this.craftPanel, () =>
      this.hideCraft(),
    );
    this.layoutCraftPanel();
  }

  private layoutCraftPanel(): void {
    const touch = shouldShowTouchControls();
    const { panelW, panelH } = craftPanelFromViewport(
      this.scale.width,
      this.scale.height,
      touch,
    );
    const layout = computeCraftPanelLayout({
      panelW,
      panelH,
      recipeCount: this.craftRowBtns.length + 1,
      touch,
    });
    this.craftBg.setSize(panelW, panelH);

    const titlePos = craftRectCenter(panelW, panelH, layout.title);
    this.craftTitle.setPosition(titlePos.x, titlePos.y);
    this.craftTitle.setFontSize(touch ? '18px' : '20px');

    this.craftRowBtns.forEach((btn, i) => {
      const row = layout.rows[i];
      if (!row) return;
      const pos = craftRectCenter(panelW, panelH, row);
      btn.setPosition(pos.x, pos.y);
      btn.setStyle({
        fontFamily: 'Segoe UI, sans-serif',
        fontSize: touch ? '14px' : '13px',
        color: '#0a0c10',
        backgroundColor: '#c4a574',
        padding: { x: 10, y: 6 },
      });
    });
    const patchRow = layout.rows[this.craftRowBtns.length];
    if (patchRow) {
      const pos = craftRectCenter(panelW, panelH, patchRow);
      this.craftSetPatchBtn.setPosition(pos.x, pos.y);
      this.craftSetPatchBtn.setStyle({
        fontFamily: 'Segoe UI, sans-serif',
        fontSize: touch ? '14px' : '13px',
        color: '#0a0c10',
        backgroundColor: '#f0d090',
        padding: { x: 10, y: 6 },
      });
    }
    this.refreshSetPatchBtn();

    const closePos = craftRectCenter(panelW, panelH, layout.close);
    this.craftClose.setPosition(closePos.x, closePos.y);
    this.craftClose.setFontSize(touch ? '15px' : '14px');
    this.craftDismiss?.layout(panelW, panelH);
    if (this.craftOpen) {
      this.craftPanel.setPosition(this.scale.width / 2, this.scale.height / 2);
    }
  }

  private buildCharPanel(): void {
    this.charBg = this.add.rectangle(0, 0, 560, 520, 0x0e1218, 0.96);
    this.charBg.setStrokeStyle(1, 0x4db6ff, 0.6);
    makePanelHitBlock(this.charBg);
    this.charTitle = this.add
      .text(0, -235, 'Character', {
        fontFamily: 'Georgia, serif',
        fontSize: '22px',
        color: '#e8e4d8',
      })
      .setOrigin(0.5);

    this.charBody = this.add
      .text(-250, -200, '', {
        fontFamily: 'Consolas, monospace',
        fontSize: '12px',
        color: '#c8c0b0',
        lineSpacing: 3,
        wordWrap: { width: 340 },
      })
      .setOrigin(0, 0);

    this.charStatBtns = [];
    const stats = ['strength', 'dexterity', 'stamina', 'intellect'] as const;
    stats.forEach((stat, i) => {
      const btn = this.add
        .text(200, -120 + i * 36, `+ ${stat.slice(0, 3).toUpperCase()}`, {
          fontFamily: 'Segoe UI, sans-serif',
          fontSize: '14px',
          color: '#0a0c10',
          backgroundColor: '#6ec6ff',
          padding: { x: 10, y: 6 },
        })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      btn.on('pointerup', () => {
        if (!gameState.spendStat(stat)) {
          this.toast('No unspent points');
        } else {
          audioBus.uiClick();
          this.toast(`+1 ${stat}`);
          this.refreshCharBody();
          this.refresh();
        }
      });
      this.charStatBtns.push(btn);
    });

    this.charClose = this.add
      .text(0, 235, `Close (${formatHotkey('character')})`, {
        fontFamily: 'Segoe UI, sans-serif',
        fontSize: '14px',
        color: '#8a9aaa',
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    this.charClose.on('pointerup', () => this.hideChar());

    this.charPanel = this.add
      .container(this.scale.width / 2, this.scale.height / 2, [
        this.charBg,
        this.charTitle,
        this.charBody,
        ...this.charStatBtns,
        this.charClose,
      ])
      .setScrollFactor(0)
      .setDepth(10_020)
      .setVisible(false);
    this.charDismiss = attachOverlayDismiss(this, this.charPanel, () =>
      this.hideChar(),
    );
    this.layoutCharPanel();
  }

  private layoutCharPanel(): void {
    const touch = shouldShowTouchControls();
    const { w, h } = touch
      ? uiPanelSizeGame(this, 0.96, 0.96, 560, 520)
      : uiPanelSize(this, 0.7, 0.75, 560, 520);
    const layout = layoutCharacterSheet(w, h, touch);
    this.charBg.setSize(w, h);
    this.charTitle.setPosition(0, layout.titleY);
    this.charTitle.setFontSize(`${layout.titleFont}px`);
    this.charBody.setPosition(layout.bodyX, layout.bodyY);
    this.charBody.setStyle({
      fontFamily: 'Consolas, monospace',
      fontSize: `${layout.bodyFont}px`,
      color: '#c8c0b0',
      lineSpacing: touch ? 1 : 3,
      wordWrap: { width: layout.bodyW },
    });
    this.charBodyW = layout.bodyW;
    this.charBodyMaxH = Math.max(24, h / 2 - layout.bodyY - 8);
    this.charStatBtns.forEach((btn, i) => {
      const slot = layout.buttons[i];
      if (!slot) return;
      btn.setPosition(slot.x, slot.y);
      btn.setStyle({
        fontFamily: 'Segoe UI, sans-serif',
        fontSize: `${layout.btnFont}px`,
        color: '#0a0c10',
        backgroundColor: '#6ec6ff',
        padding: {
          x: 8,
          y: Math.max(2, Math.round(slot.h * 0.14)),
        },
      });
    });
    this.charClose.setVisible(layout.showClose);
    this.charClose.setPosition(0, layout.closeY);
    this.charClose.setFontSize(`${layout.closeFont}px`);
    this.charDismiss?.layout(w, h);
    if (this.charOpen) {
      this.charPanel.setPosition(this.scale.width / 2, this.scale.height / 2);
    }
  }

  private buildMenuPanel(): void {
    this.menuBg = this.add.rectangle(0, 0, 420, 460, 0x0e1218, 0.97);
    this.menuBg.setStrokeStyle(1, 0xc4a574, 0.75);
    makePanelHitBlock(this.menuBg);
    this.menuTitle = this.add
      .text(0, -200, 'Paused', {
        fontFamily: 'Georgia, serif',
        fontSize: '26px',
        color: '#e8e4d8',
      })
      .setOrigin(0.5);

    this.menuBody = this.add.container(0, 0);
    this.rebindHint = this.add
      .text(0, 200, '', {
        fontFamily: 'Segoe UI, sans-serif',
        fontSize: '13px',
        color: '#6ec6ff',
      })
      .setOrigin(0.5);

    this.menuPanel = this.add
      .container(this.scale.width / 2, this.scale.height / 2, [
        this.menuBg,
        this.menuTitle,
        this.menuBody,
        this.rebindHint,
      ])
      .setScrollFactor(0)
      .setDepth(10_030)
      .setVisible(false);
    this.menuDismiss = attachOverlayDismiss(this, this.menuPanel, () =>
      this.hideMenu(),
    );

    this.layoutMenuPanel();
    this.renderMenuPage();
  }

  private layoutMenuPanel(): void {
    const touch = shouldShowTouchControls();
    const { w, h } = touch
      ? uiPanelSizeGame(this, 0.62, 0.78, 320, 360)
      : uiPanelSize(this, 0.58, 0.82, 440, 540);
    this.menuBg.setSize(w, h);
    const s = getAppliedRenderScale();
    this.menuTitle.setPosition(0, -h / 2 + (touch ? Math.round(22 * s) : 36));
    this.menuTitle.setFontSize(
      touch ? `${Math.max(14, Math.round(20 * s))}px` : '26px',
    );
    this.rebindHint.setPosition(0, h / 2 - (touch ? Math.round(22 * s) : 32));
    this.menuDismiss?.layout(w, h);
    if (this.menuOpen) {
      this.menuPanel.setPosition(this.scale.width / 2, this.scale.height / 2);
      // Re-flow buttons whenever the panel size changes.
      this.renderMenuPage();
    }
  }

  private clearMenuBody(): void {
    this.menuBody.removeAll(true);
  }

  private menuButton(
    y: number,
    label: string,
    onClick: () => void,
    opts?: { fontSize?: string; padY?: number },
  ): Phaser.GameObjects.Text {
    const touch = shouldShowTouchControls();
    const s = getAppliedRenderScale();
    const fontSize =
      opts?.fontSize ??
      (touch ? `${Math.max(11, Math.round(14 * s))}px` : '18px');
    const padY = opts?.padY ?? (touch ? Math.max(3, Math.round(5 * s)) : 8);
    const btn = this.add
      .text(0, y, label, {
        fontFamily: 'Georgia, serif',
        fontSize,
        color: '#0a0c10',
        backgroundColor: '#c4a574',
        padding: { x: 14, y: padY },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    btn.on('pointerover', () => btn.setStyle({ backgroundColor: '#e0c890' }));
    btn.on('pointerout', () => btn.setStyle({ backgroundColor: '#c4a574' }));
    btn.on('pointerup', () => {
      audioBus.uiClick();
      onClick();
    });
    this.menuBody.add(btn);
    return btn;
  }

  private renderMenuPage(): void {
    this.clearMenuBody();
    this.awaitingRebind = null;
    this.rebindHint.setText('');
    if (this.menuPage === 'root') {
      this.menuTitle.setText('Paused');
      const h = this.menuBg.height;
      const touch = shouldShowTouchControls();
      // Four rows between title and bottom edge — no fixed CSS Y.
      const top = -h / 2 + (touch ? Math.round(h * 0.22) : 70);
      const gap = Math.max(36, Math.round((h * (touch ? 0.55 : 0.5)) / 3));
      this.menuButton(top, 'Resume', () => this.hideMenu());
      this.menuButton(top + gap, 'Settings', () => {
        this.menuPage = 'settings';
        this.renderMenuPage();
      });
      this.menuButton(top + gap * 2, 'Co-op', () => {
        this.menuPage = 'coop';
        this.renderMenuPage();
      });
      this.menuButton(top + gap * 3, 'Back to title', () => {
        gameState.persist();
        this.hideMenu();
        this.scene.stop('WorldScene');
        this.scene.stop('UIScene');
        this.scene.start('BootScene');
      });
      return;
    }

    if (this.menuPage === 'settings') {
      this.menuTitle.setText('Settings');
      const s = settingsStore.get();
      const rs = getAppliedRenderScale();
      const touch = shouldShowTouchControls();
      const panelH = this.menuBg.height;
      const panelW = this.menuBg.width;
      const sliderW = Math.min(280, Math.round(panelW * (touch ? 0.4 : 0.62)));
      const sliderStep = Math.round((touch ? 36 : 44) * rs);
      // Clear the title band so Master % does not sit under "Settings".
      const volTop = -panelH / 2 + Math.round((touch ? 52 : 72) * rs);
      const saveVol = (
        partial: Partial<{
          masterVolume: number;
          sfxVolume: number;
          musicVolume: number;
        }>,
        previewSfx = false,
      ) => {
        settingsStore.save(partial);
        audioBus.applyMusicVolume();
        gameEvents.emit(Events.SETTINGS_CHANGED);
        if (previewSfx) audioBus.uiClick();
      };
      const volSliders: {
        label: string;
        value: number;
        key: 'masterVolume' | 'sfxVolume' | 'musicVolume';
        previewSfx?: boolean;
      }[] = [
        { label: 'Master', value: s.masterVolume, key: 'masterVolume' },
        {
          label: 'SFX',
          value: s.sfxVolume,
          key: 'sfxVolume',
          previewSfx: true,
        },
        { label: 'Music', value: s.musicVolume, key: 'musicVolume' },
      ];
      volSliders.forEach((row, i) => {
        const slider = createVolumeSlider(this, {
          x: 0,
          y: volTop + i * sliderStep,
          width: sliderW,
          label: row.label,
          value: row.value,
          compact: touch,
          onChange: (v) => {
            saveVol({ [row.key]: v }, row.previewSfx);
          },
        });
        this.menuBody.add(slider);
      });
      const rows: {
        label: string;
        onClick: () => void;
        interactive?: boolean;
      }[] = [
        {
          label: `Mute: ${s.mute ? 'ON' : 'OFF'}`,
          onClick: () => {
            settingsStore.save({ mute: !s.mute });
            audioBus.applyMusicVolume();
            gameEvents.emit(Events.SETTINGS_CHANGED);
            this.renderMenuPage();
          },
        },
        {
          label: `Shake: ${shakeStrengthLabel(s.shakeStrength)}`,
          onClick: () => {
            settingsStore.save({
              shakeStrength: cycleShakeStrength(s.shakeStrength),
            });
            gameEvents.emit(Events.SETTINGS_CHANGED);
            this.renderMenuPage();
          },
        },
        {
          label: `Reduce flash: ${s.reduceFlashing ? 'ON' : 'OFF'}`,
          onClick: () => {
            settingsStore.save({ reduceFlashing: !s.reduceFlashing });
            gameEvents.emit(Events.SETTINGS_CHANGED);
            this.renderMenuPage();
          },
        },
        {
          label: `Damage numbers: ${s.showDamageNumbers ? 'ON' : 'OFF'}`,
          onClick: () => {
            settingsStore.save({ showDamageNumbers: !s.showDamageNumbers });
            gameEvents.emit(Events.SETTINGS_CHANGED);
            this.renderMenuPage();
          },
        },
        {
          label: `Show FPS: ${s.showFps ? 'ON' : 'OFF'}`,
          onClick: () => {
            settingsStore.save({ showFps: !s.showFps });
            gameEvents.emit(Events.SETTINGS_CHANGED);
            this.renderMenuPage();
          },
        },
        {
          label: `Auto-sell: ${autoSellThresholdLabel(s.autoSellThreshold)}`,
          onClick: () => {
            settingsStore.save({
              autoSellThreshold: cycleAutoSellThreshold(s.autoSellThreshold),
            });
            gameEvents.emit(Events.SETTINGS_CHANGED);
            this.renderMenuPage();
          },
        },
        {
          label: `Haptics: ${s.haptics ? 'ON' : 'OFF'}`,
          onClick: () => {
            settingsStore.save({ haptics: !s.haptics });
            gameEvents.emit(Events.SETTINGS_CHANGED);
            this.renderMenuPage();
          },
        },
        {
          label: `Shift FX: ${shiftFxIntensityLabel(s.shiftFxIntensity)}`,
          onClick: () => {
            settingsStore.save({
              shiftFxIntensity: cycleShiftFxIntensity(s.shiftFxIntensity),
            });
            gameEvents.emit(Events.SETTINGS_CHANGED);
            this.renderMenuPage();
          },
        },
        {
          label: `Graphics: ${graphicsQualityLabel(s.graphicsQuality)}`,
          onClick: () => {
            settingsStore.save({
              graphicsQuality: cycleGraphicsQuality(s.graphicsQuality),
            });
            refreshGraphicsProfile();
            gameEvents.emit(Events.SETTINGS_CHANGED);
            this.renderMenuPage();
          },
        },
        {
          label: `Fullscreen: ${s.fullscreen || isFullscreen() ? 'ON' : 'OFF'} (F11)`,
          onClick: () => {
            const want = !(s.fullscreen || isFullscreen());
            void setFullscreen(want).then((on) => {
              settingsStore.save({ fullscreen: on });
              gameEvents.emit(Events.SETTINGS_CHANGED);
              this.renderMenuPage();
            });
          },
        },
        {
          label: 'Hotkeys…',
          onClick: () => {
            this.menuPage = 'hotkeys';
            this.renderMenuPage();
          },
        },
        {
          label: 'Export save',
          onClick: () => this.exportActiveSave(),
        },
        {
          label: 'Import save…',
          onClick: () => {
            void this.beginImportSave();
          },
        },
        {
          label: 'Replay intro',
          onClick: () => {
            resetIntroProgress();
            this.firstSessionMoved = false;
            this.firstSessionKilled = false;
            this.firstSessionDebugStep = null;
            this.firstSessionHint.setStep(null);
            gameEvents.emit('ui:showTutorial', {});
          },
        },
        {
          label: `v${__APP_VERSION__}`,
          onClick: () => {},
          interactive: false,
        },
        {
          label: 'Back',
          onClick: () => {
            this.menuPage = 'root';
            this.renderMenuPage();
          },
        },
      ];
      const row0 =
        volTop + volSliders.length * sliderStep + Math.round(12 * rs);
      const bottomPad = Math.round((touch ? 28 : 36) * rs);
      const band = Math.max(80, panelH / 2 - bottomPad - row0);
      // Prefer one column; fall back to two when toggles would overlap.
      const comfortStep = Math.round((touch ? 28 : 32) * rs);
      let cols = touch ? 2 : 1;
      let perCol = Math.ceil(rows.length / cols);
      let rowStep = Math.max(
        20,
        Math.min(comfortStep + (touch ? 0 : 2), band / Math.max(1, perCol)),
      );
      if (!touch && rowStep < comfortStep) {
        cols = 2;
        perCol = Math.ceil(rows.length / cols);
        rowStep = Math.max(
          20,
          Math.min(comfortStep + 2, band / Math.max(1, perCol)),
        );
      }
      const colGap = cols === 2 ? Math.round(panelW * 0.42) : 0;
      const originX = -((cols - 1) * colGap) / 2;
      const compactBtns = rowStep < comfortStep;
      rows.forEach((row, i) => {
        const col = cols === 1 ? 0 : Math.floor(i / perCol);
        const rowIdx = cols === 1 ? i : i % perCol;
        const x = originX + col * colGap;
        const y = row0 + rowIdx * rowStep;
        if (row.interactive === false) {
          const t = this.add
            .text(x, y, row.label, {
              fontFamily: 'Georgia, serif',
              fontSize: `${Math.round((compactBtns ? 12 : 14) * rs)}px`,
              color: '#8a8494',
            })
            .setOrigin(0.5);
          this.menuBody.add(t);
          return;
        }
        const btn = this.menuButton(y, row.label, row.onClick, {
          fontSize: compactBtns ? `${Math.round(15 * rs)}px` : undefined,
          padY: compactBtns ? Math.max(4, Math.round(5 * rs)) : undefined,
        });
        btn.setX(x);
      });
      return;
    }

    if (this.menuPage === 'coop') {
      this.menuTitle.setText('Co-op');
      const rs = getAppliedRenderScale();
      const touch = shouldShowTouchControls();
      const saved = settingsStore.get().coopHostUrl.trim();
      const display =
        normalizeCoopHostUrl(saved) || `(auto) ${DEFAULT_COOP_WS}`;
      const connected = netClient.connected;
      const urlText = this.add
        .text(0, touch ? -70 : -90, display, {
          fontFamily: 'Consolas, monospace',
          fontSize: `${Math.max(11, Math.round(13 * rs))}px`,
          color: '#c8c0b0',
          align: 'center',
          wordWrap: { width: Math.round(this.menuBg.width * 0.85) },
        })
        .setOrigin(0.5);
      this.menuBody.add(urlText);
      const hint = this.add
        .text(
          0,
          touch ? -40 : -50,
          'LAN: paste host PC URL · leave empty for auto',
          {
            fontFamily: 'Georgia, serif',
            fontSize: `${Math.max(10, Math.round(12 * rs))}px`,
            color: '#8a8494',
          },
        )
        .setOrigin(0.5);
      this.menuBody.add(hint);
      let y = touch ? -5 : 0;
      this.menuButton(y, 'Edit host URL', () => {
        const current =
          settingsStore.get().coopHostUrl.trim() || DEFAULT_COOP_WS;
        const next = window.prompt('Co-op host WebSocket URL', current);
        if (next === null) return;
        settingsStore.save({
          coopHostUrl: normalizeCoopHostUrl(next),
        });
        this.renderMenuPage();
      });
      y += touch ? 36 : 44;
      this.menuButton(y, connected ? 'Leave co-op' : 'Connect', () => {
        this.hideMenu();
        gameEvents.emit('ui:toggleCoop', {});
      });
      y += touch ? 36 : 44;
      this.menuButton(y, 'Back', () => {
        this.menuPage = 'root';
        this.renderMenuPage();
      });
      return;
    }

    // hotkeys — two columns on touch so the list fits phone landscape
    this.menuTitle.setText('Hotkeys');
    const actions = Object.keys(DEFAULT_HOTKEYS) as HotkeyAction[];
    const touch = shouldShowTouchControls();
    if (touch) {
      const colH = 26;
      const mid = Math.ceil(actions.length / 2);
      actions.forEach((action, i) => {
        const col = i < mid ? 0 : 1;
        const row = i < mid ? i : i - mid;
        const x = col === 0 ? -100 : 100;
        const y = -150 + row * colH;
        const label = `${HOTKEY_LABELS[action]} [${formatHotkey(action)}]`;
        const btn = this.menuButton(
          y,
          label,
          () => {
            this.awaitingRebind = action;
            this.rebindHint.setText(
              `Press a key for ${HOTKEY_LABELS[action]}…`,
            );
          },
          { fontSize: '12px', padY: 3 },
        );
        btn.setX(x);
      });
      this.menuButton(150, 'Reset defaults', () => {
        settingsStore.resetHotkeys();
        gameEvents.emit(Events.SETTINGS_CHANGED);
        this.renderMenuPage();
      });
      this.menuButton(185, 'Back', () => {
        this.menuPage = 'settings';
        this.renderMenuPage();
      });
      return;
    }
    actions.forEach((action, i) => {
      const y = -170 + i * 32;
      const label = `${HOTKEY_LABELS[action]}: [${formatHotkey(action)}]`;
      this.menuButton(y, label, () => {
        this.awaitingRebind = action;
        this.rebindHint.setText(`Press a key for ${HOTKEY_LABELS[action]}…`);
      });
    });
    this.menuButton(140, 'Reset defaults', () => {
      settingsStore.resetHotkeys();
      gameEvents.emit(Events.SETTINGS_CHANGED);
      this.renderMenuPage();
    });
    this.menuButton(180, 'Back', () => {
      this.menuPage = 'settings';
      this.renderMenuPage();
    });
  }

  /** Pause WorldScene only when it is running (avoids Phaser warn). */
  private pauseWorldSafe(): void {
    const world = this.scene.get('WorldScene');
    if (world && world.scene.isActive() && !world.scene.isPaused()) {
      this.scene.pause('WorldScene');
    }
  }

  private showMenu(): void {
    this.hideCraft();
    this.hideShop();
    this.hideTrader();
    this.hideChar();
    this.skillPanel.hide();
    this.inventoryPanel.hide();
    this.mapOverlay.hide();
    this.menuPage = 'root';
    this.layoutMenuPanel();
    this.renderMenuPage();
    this.menuPanel.setPosition(this.scale.width / 2, this.scale.height / 2);
    this.menuPanel.setVisible(true);
    this.menuOpen = true;
    this.setModalChrome(true);
    this.pauseWorldSafe();
    this.syncNavFlags();
  }

  private hideMenu(): void {
    this.menuPanel.setVisible(false);
    this.menuOpen = false;
    this.awaitingRebind = null;
    this.rebindHint.setText('');
    this.setModalChrome(false);
    this.scene.resume('WorldScene');
    this.syncNavFlags();
  }

  /** Hide stick/fps under modals so they don't fight the panel (and burn FPS). */
  private setModalChrome(modal: boolean): void {
    this.modalChromeOn = modal;
    const touch = shouldShowTouchControls();
    if (touch) {
      this.touchControls.setEnabled(!modal);
      this.abilityBar.root.setVisible(!modal);
    }
    this.syncFpsHudChrome();
    this.miniMap.root.setVisible(!modal);
    this.hudBars.root.setVisible(!modal);
  }

  /** FPS stays off unless Settings → Show FPS is on (and no modal). */
  private syncFpsHudChrome(): void {
    this.fpsHud.setVisible(!this.modalChromeOn);
  }

  private refreshCharBody(): void {
    const p = gameState.progression;
    const gear = gameState.inventory.totalGearStats();
    const eq = gameState.inventory.equipment;
    const setLines = characterSetBonusLines(
      p.classId,
      eq,
      gameState.inventory.slots,
    );
    const genderLabel = gameState.gender === 'female' ? 'Female' : 'Male';
    const touch = shouldShowTouchControls();
    const gearLine = (item: GearInstance | null): string => {
      if (!item) return '—';
      return touch ? item.name : describeGearFull(item);
    };
    const lines: string[] = [];
    const gap = (): void => {
      if (!touch) lines.push('');
    };
    lines.push(
      `${gameState.name}  ·  ${p.classDef().name}  ·  ${genderLabel}`,
      `Level ${p.level}/${MAX_LEVEL}   Attr ${p.unspentStatPoints}   Skill ${gameState.skills.unspentSkillPoints}`,
    );
    gap();
    lines.push(
      '— Attributes —',
      `STR ${p.stats.strength} (+${gear.strength})   DEX ${p.stats.dexterity} (+${gear.dexterity})`,
      `STA ${p.stats.stamina} (+${gear.stamina})   INT ${p.stats.intellect} (+${gear.intellect})`,
    );
    gap();
    lines.push(
      '— Offensive —',
      `Weapon ${gameState.inventory.weaponDamage()}   Attack ~ ${gameState.combat.playerAttackDamage()}`,
      `Skill power +${gear.skillPower}%`,
    );
    gap();
    lines.push(
      '— Defensive —',
      `Armor ${gear.armor}   Max HP ${gameState.maxHp}`,
    );
    gap();
    lines.push(
      '— Equipment —',
      `WPN  ${gearLine(eq.weapon)}`,
      `HAT  ${gearLine(eq.hat)}`,
      `CHT  ${gearLine(eq.chest)}`,
      `LEG  ${gearLine(eq.legs)}`,
      `FET  ${gearLine(eq.feet)}`,
      `TOOL ${eq.tool ? (getItemDef(eq.tool)?.name ?? eq.tool) : '—'}`,
    );
    gap();
    lines.push('— Set bonuses —', ...setLines);
    this.charBody.setText(lines.join('\n'));
    this.charBody.setCrop(0, 0, this.charBodyW, this.charBodyMaxH);
  }

  private refreshSetPatchBtn(): void {
    const sink = hubSetSinkTarget(
      gameState.progression.classId,
      gameState.inventory.equipment,
      gameState.inventory.slots,
    );
    if (!sink) {
      this.craftSetPatchBtn.setText('Set Patch — chase complete');
      this.craftSetPatchBtn.setAlpha(0.55);
      return;
    }
    this.craftSetPatchBtn.setAlpha(1);
    this.craftSetPatchBtn.setText(
      `Set Patch · ${sink.setName} ${sink.slotLabel}  (4 Ore, 4 Scrap)`,
    );
  }

  private showCraft(): void {
    if (this.menuOpen) return;
    this.layoutCraftPanel();
    this.craftPanel.setPosition(this.scale.width / 2, this.scale.height / 2);
    this.craftPanel.setVisible(true);
    this.craftOpen = true;
  }

  private hideCraft(): void {
    this.craftPanel.setVisible(false);
    this.craftOpen = false;
  }

  private showShop(): void {
    if (this.menuOpen) return;
    this.mapOverlay.hide();
    this.shopPanel.show();
    this.shopOpen = true;
    this.toast('Mira’s shop — chase set / gear for gold');
  }

  private hideShop(): void {
    this.shopPanel.hide();
    this.shopOpen = false;
  }

  private showTrader(): void {
    if (this.menuOpen) return;
    this.mapOverlay.hide();
    this.traderPanel.show();
    this.traderOpen = true;
    this.toast('Nix — mats, tonics, patch-up');
  }

  private hideTrader(): void {
    this.traderPanel.hide();
    this.traderOpen = false;
  }

  private showChar(): void {
    if (this.menuOpen) return;
    this.layoutCharPanel();
    this.charPanel.setPosition(this.scale.width / 2, this.scale.height / 2);
    this.refreshCharBody();
    this.charPanel.setVisible(true);
    this.charOpen = true;
    this.setModalChrome(true);
    this.pauseWorldSafe();
  }

  private hideChar(): void {
    this.charPanel.setVisible(false);
    this.charOpen = false;
    this.setModalChrome(false);
    this.scene.resume('WorldScene');
  }

  private refresh(): void {
    this.hudBars.refresh();
    this.hotkeyDock.refresh();
    this.abilityBar.refresh();
  }

  private layoutToast(): void {
    const touch = shouldShowTouchControls();
    const s = Math.min(1, Math.max(0.35, getAppliedRenderScale() || 1));
    this.toastText.setFontFamily('Spectral, Georgia, serif');
    this.toastText.setFontSize(
      touch ? uiFontGameSize('body', 'touch') : '17px',
    );
    const padX = touch ? Math.max(8, Math.round(12 * s)) : 16;
    const padY = touch ? Math.max(4, Math.round(6 * s)) : 8;
    this.toastText.setPadding(padX, padY);
    this.toastText.setStroke(
      '#0a0c10',
      touch ? Math.max(2, Math.round(3 * s)) : 3,
    );
    this.toastText.setWordWrapWidth(Math.round(this.scale.width * 0.72));
    if (touch) {
      const m = computeGameTouchLayout(this.scale.width, this.scale.height);
      this.toastText.setPosition(
        this.scale.width / 2,
        m.status.y + m.status.h + Math.round(6 * s),
      );
    } else {
      this.toastText.setPosition(this.scale.width / 2, 72);
    }
  }

  private exportActiveSave(): void {
    const character = gameState.toSave();
    const slot = saveStore.getActiveSlot();
    const json = stringifySaveExport(buildSaveExport(character, slot));
    downloadTextFile(saveExportFilename(character, slot), json);
    this.toast('Save exported');
  }

  private async beginImportSave(): Promise<void> {
    const text = await pickTextFile();
    if (text === null) return;
    const parsed = parseSaveImport(text);
    if (!parsed.ok) {
      this.toast(parsed.error);
      return;
    }
    this.promptImportOverwrite(parsed.character);
  }

  private promptImportOverwrite(character: CharacterSave): void {
    this.closeAllPanels();
    this.summaryOverlay.show({
      title: 'Import save',
      lines: saveImportConfirmLines(character).map((text) => ({ text })),
      actionLabel: 'Overwrite',
      onAction: () => {
        this.summaryOverlay.hide();
        this.setModalChrome(false);
        this.applyImportedSave(character);
      },
      onCancel: () => {
        this.summaryOverlay.hide();
        this.setModalChrome(false);
        this.scene.resume('WorldScene');
        this.toast('Import cancelled');
        this.refresh();
      },
    });
    this.setModalChrome(true);
    this.pauseWorldSafe();
  }

  private applyImportedSave(character: CharacterSave): void {
    gameState.applySave(character);
    saveStore.save(character);
    this.hideMenu();
    const world = this.scene.get('WorldScene');
    if (world && world.scene.isActive()) {
      world.scene.restart();
    }
    this.scene.resume('WorldScene');
    this.toast(`Imported ${character.name}`);
    this.refresh();
  }

  private toast(text: string, color = '#e8e4d8'): void {
    this.layoutToast();
    this.toastText.setText(text);
    this.toastText.setColor(color);
    this.toastText.setAlpha(1);
    this.tweens.killTweensOf(this.toastText);
    this.tweens.add({
      targets: this.toastText,
      alpha: 0,
      delay: 1800,
      duration: 500,
    });
  }

  private abilityRefreshAcc = 0;

  update(_time: number, delta: number): void {
    this.fpsHud.tick(delta);
    this.syncNavFlags();
    if (!this.keyMenu) return;
    // Ability bar CD digits / sweeps only need ~10 Hz, not every frame.
    this.abilityRefreshAcc += delta;
    if (this.abilityRefreshAcc >= 100) {
      this.abilityRefreshAcc = 0;
      this.abilityBar.refresh();
    }
    if (this.awaitingRebind) return;

    if (Phaser.Input.Keyboard.JustDown(this.keyMenu)) {
      if (this.summaryOverlay.open) {
        this.summaryOverlay.cancel();
        return;
      }
      if (this.tutorial.open) {
        this.tutorial.dismiss();
        return;
      }
      if (this.mapOverlay.open) {
        this.mapOverlay.hide();
        return;
      }
      if (this.inventoryPanel.open) {
        this.inventoryPanel.hide();
        return;
      }
      if (this.skillPanel.open) {
        this.skillPanel.hide();
        return;
      }
      if (this.shopOpen) {
        this.hideShop();
        return;
      }
      if (this.traderOpen) {
        this.hideTrader();
        return;
      }
      if (this.craftOpen) {
        this.hideCraft();
        return;
      }
      if (this.charOpen) {
        this.hideChar();
        return;
      }
      if (this.menuOpen) {
        if (this.menuPage !== 'root') {
          this.menuPage = this.menuPage === 'hotkeys' ? 'settings' : 'root';
          this.renderMenuPage();
        } else {
          this.hideMenu();
        }
      } else {
        this.showMenu();
      }
      return;
    }

    if (this.menuOpen) return;

    if (Phaser.Input.Keyboard.JustDown(this.keyMap)) {
      this.mapOverlay.toggle(this.lastMapSnap);
      return;
    }

    if (Phaser.Input.Keyboard.JustDown(this.keyInv)) {
      this.hideCraft();
      this.hideShop();
      this.hideTrader();
      this.hideChar();
      this.skillPanel.hide();
      this.mapOverlay.hide();
      this.inventoryPanel.toggle();
      return;
    }

    if (Phaser.Input.Keyboard.JustDown(this.keySkills)) {
      this.hideCraft();
      this.hideShop();
      this.hideTrader();
      this.hideChar();
      this.inventoryPanel.hide();
      this.mapOverlay.hide();
      this.skillPanel.toggle();
      return;
    }

    if (Phaser.Input.Keyboard.JustDown(this.keyChar)) {
      this.inventoryPanel.hide();
      this.skillPanel.hide();
      this.hideShop();
      this.hideTrader();
      this.mapOverlay.hide();
      if (this.charOpen) this.hideChar();
      else this.showChar();
    }
    if (Phaser.Input.Keyboard.JustDown(this.keyTool)) {
      const tool = gameState.inventory.equipment.tool;
      if (tool) {
        this.toast(`Tool already equipped: ${getItemDef(tool)?.name ?? tool}`);
        return;
      }
      for (const slot of gameState.inventory.slots) {
        if (slot.kind !== 'stack') continue;
        const def = getItemDef(slot.itemId);
        if (def?.kind === 'tool') {
          gameState.inventory.equipTool(slot.itemId);
          gameState.persist();
          this.refresh();
          this.toast(`Equipped ${def.name}`);
          return;
        }
      }
      this.toast('No tool in inventory');
    }
    this.gearKeys.forEach((key, i) => {
      if (Phaser.Input.Keyboard.JustDown(key)) this.equipGearAt(i);
    });
  }

  private equipGearAt(index: number): void {
    const gearSlots = gameState.inventory.slots.filter(
      (s) => s.kind === 'gear',
    );
    const slot = gearSlots[index];
    if (!slot || slot.kind !== 'gear') {
      this.toast('No gear in that slot');
      return;
    }
    if (
      !gameState.inventory.canEquipGear(
        slot.item,
        gameState.progression.classId,
      )
    ) {
      this.toast('Wrong class for that gear');
      return;
    }
    if (
      gameState.inventory.equipGear(
        slot.item.uid,
        gameState.progression.classId,
      )
    ) {
      gameState.recalcMaxHp();
      gameState.persist();
      this.refresh();
      this.refreshCharBody();
      if (gameState.inventory.lastEquipBreakpoints.length === 0) {
        this.toast(`Equipped ${slot.item.name}`);
      }
    } else {
      this.toast('Cannot equip (inventory full?)');
    }
  }

  shutdown(): void {
    for (const u of this.unsubs) u();
    this.unsubs = [];
    this.tutorial?.destroy();
    this.firstSessionHint?.destroy();
    this.summaryOverlay?.destroy();
  }
}
