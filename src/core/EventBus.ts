type Handler = (payload: unknown) => void;

/**
 * Tiny typed-ish event bus so systems stay decoupled from Phaser scenes.
 */
export class EventBus {
  private readonly listeners = new Map<string, Set<Handler>>();

  on(event: string, handler: Handler): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(handler);
    return () => {
      set?.delete(handler);
    };
  }

  emit(event: string, payload?: unknown): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const handler of set) {
      handler(payload);
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}

export const gameEvents = new EventBus();

export const Events = {
  PLAYER_MOVED: 'player:moved',
  ITEM_ADDED: 'item:added',
  ITEM_REMOVED: 'item:removed',
  JUNK_SOLD: 'shop:junkSold',
  EQUIP_CHANGED: 'equip:changed',
  /** Worn set crossed 2pc / 4pc — payload `{ lines: SetBreakpointToast[] }`. */
  SET_BREAKPOINT: 'set:breakpoint',
  PLAYER_DAMAGED: 'player:damaged',
  PLAYER_HEALED: 'player:healed',
  ENEMY_DIED: 'enemy:died',
  NODE_DEPLETED: 'node:depleted',
  XP_GAINED: 'xp:gained',
  LEVEL_UP: 'level:up',
  /** Attribute spend (not a real level-up). */
  STATS_CHANGED: 'stats:changed',
  CRAFT_SUCCESS: 'craft:success',
  SAVE_WRITTEN: 'save:written',
  RIFT_ENTERED: 'rift:entered',
  RIFT_CLEARED: 'rift:cleared',
  /** Boss slain — show run summary while still in the rift. */
  RIFT_BOSS_SUMMARY: 'rift:bossSummary',
  /** Clear or abandon — summary before the town transition. */
  RIFT_END_SUMMARY: 'rift:endSummary',
  /** Player confirmed the clear / abandon card. */
  RIFT_END_CONFIRM: 'rift:endConfirm',
  /** Player dismissed the card and stays in the rift. */
  RIFT_END_CANCEL: 'rift:endCancel',
  PLAYER_DIED: 'player:died',
  /** UI confirmed death → WorldScene finishes respawn. */
  RESOLVE_DEATH: 'player:resolveDeath',
  DAMAGE_NUMBER: 'combat:damageNumber',
  SESSION_REWARDS: 'net:sessionRewards',
  SETTINGS_CHANGED: 'settings:changed',
  SKILL_CHANGED: 'skill:changed',
  SKILL_CAST: 'skill:cast',
  RIFT_PROGRESS: 'rift:progress',
  /** Living rift boss HP for the top strip — `{ active, name?, hp?, maxHp? }`. */
  BOSS_HP: 'rift:bossHp',
  BOUNTY_CHANGED: 'bounty:changed',
  BOUNTY_COMPLETE: 'bounty:complete',
  /** Player (or boss) changed ash/shadow layer. */
  SHIFT_CHANGED: 'shift:changed',
  /** Bag elixir activated mid-rift (immediate effects). */
  ELIXIR_ACTIVATED: 'elixir:activated',
} as const;
