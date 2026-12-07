import Phaser from 'phaser';
import { Events, gameEvents } from '../core/EventBus';
import { worldDistance, worldToScreen } from '../core/IsoMath';
import type { Enemy } from '../entities/Enemy';
import type { Player } from '../entities/Player';
import type { AbilityDef, CharacterClassId, SkillNodeDef } from '../types/game';
import skillsData from '../data/skills.json';
import type { CombatSystem } from './CombatSystem';
import { pickAimedEnemyIndex } from './SkillAim';
import { pickChainTargetIds } from './SkillChain';
import {
  ASSIST_RANGE,
  CLEAVE_ARC_MIN_DOT,
  pickEnemiesAround,
  pickEnemiesInForwardArc,
} from './AutoTarget';
import { decideSkillRangeGate, skillRangeKind } from './SkillRangeGate';
import {
  ACTIVE_SLOTS,
  activeBarSummary,
  classAbilityIds,
  getClassTree,
  skillNodeBarStatus,
} from './SkillSlots';
import {
  incomingDamageMult as passiveIncomingMult,
  passiveBarrierMult as barrierPassiveMult,
  passiveSkillPower as attuneSkillPower,
} from './SkillPassives';
import { skillMoveInvulnSec } from './CombatWeight';
import { mergeDamageBuff } from './SkillDamageBuff';
import { isCombatCrit } from '../render/CombatFeel';
import { playCombatBurst } from '../render/CombatVfx';

export {
  ACTIVE_SLOTS,
  activeBarSummary,
  classAbilityIds,
  getClassTree,
  skillNodeBarStatus,
};

const abilities = skillsData.abilities as Record<string, AbilityDef>;

export function getAbilityDef(id: string): AbilityDef | undefined {
  return abilities[id];
}

export type SkillAimHint = {
  /** Normalized world direction for leap / facing. */
  dirX: number;
  dirY: number;
  /** Preferred world aim point (bolt / strike pick). */
  worldX: number;
  worldY: number;
};

export type SkillCastContext = {
  player: Player;
  enemies: Enemy[];
  combat: CombatSystem;
  walkCheck: ((x: number, y: number) => boolean) | null;
  onKill: (enemy: Enemy) => void;
  /** From equipped gear + set bonuses (percent). */
  gearSkillPower?: number;
  /** Touch / aimed cast; omit for keyboard auto-target. */
  aim?: SkillAimHint;
  /** Named gear affix: extra damage mult for this ability. */
  namedAffixPower?: (abilityId: string) => number;
  /** Named gear affix: cooldown seconds removed. */
  namedAffixCooldown?: (abilityId: string) => number;
  /** Named gear affix: extra max targets. */
  namedAffixTargets?: (abilityId: string) => number;
  /** 4pc set family mult for this ability. */
  setFamilyMult?: (abilityId: string) => number;
};

export type SkillCastResult = {
  ok: boolean;
  reason?: string;
  abilityName?: string;
  /** Ability def id — SkillVfx uses this for fork-specific sheets. */
  abilityId?: string;
  vfx?: AbilityDef['kind'];
  origin?: { x: number; y: number };
  target?: { x: number; y: number };
  /** World-tile range for VFX scaling (bolt / nova rings). */
  range?: number;
};

/**
 * Active abilities (4 per class) + skill-point ranks.
 * Slot order follows the class tree definition order.
 */
export class SkillSystem {
  unspentSkillPoints = 0;
  ranks: Record<string, number> = {};
  private classId: CharacterClassId = 'warrior';
  private readonly cooldownLeft = [0, 0, 0, 0];
  private damageBuffUntil = 0;
  private damageBuffMult = 1;
  private barrierHp = 0;
  private barrierUntil = 0;
  private now = 0;

  load(
    classId: CharacterClassId,
    unspent: number,
    ranks: Record<string, number> | undefined,
  ): void {
    this.classId = classId;
    this.unspentSkillPoints = Math.max(0, unspent);
    this.ranks = { ...(ranks ?? {}) };
    this.ensureStarter();
    this.cooldownLeft.fill(0);
    this.damageBuffUntil = 0;
    this.damageBuffMult = 1;
    this.barrierHp = 0;
    this.barrierUntil = 0;
  }

  initClass(classId: CharacterClassId): void {
    this.classId = classId;
    this.unspentSkillPoints = 0;
    this.ranks = {};
    this.ensureStarter();
    this.cooldownLeft.fill(0);
    this.damageBuffUntil = 0;
    this.damageBuffMult = 1;
    this.barrierHp = 0;
    this.barrierUntil = 0;
  }

  private ensureStarter(): void {
    for (const node of getClassTree(this.classId)) {
      if (!node.starter) continue;
      const cur = this.ranks[node.abilityId] ?? 0;
      if (cur < 1) this.ranks[node.abilityId] = 1;
    }
  }

  tick(dt: number): void {
    this.now += dt;
    for (let i = 0; i < this.cooldownLeft.length; i++) {
      this.cooldownLeft[i] = Math.max(0, this.cooldownLeft[i] - dt);
    }
    if (this.now >= this.barrierUntil) this.barrierHp = 0;
  }

  slotAbilityId(slot: number): string | null {
    const ids = classAbilityIds(this.classId, this.ranks);
    return ids[slot] ?? null;
  }

  slotRank(slot: number): number {
    const id = this.slotAbilityId(slot);
    if (!id) return 0;
    return this.ranks[id] ?? 0;
  }

  cooldownRemaining(slot: number): number {
    return this.cooldownLeft[slot] ?? 0;
  }

  /** Debug / screenshots — force a remaining cooldown on a slot. */
  forceCooldown(slot: number, sec: number): void {
    if (slot < 0 || slot >= ACTIVE_SLOTS) return;
    this.cooldownLeft[slot] = Math.max(0, sec);
  }

  /** Mid-rift persist — CDs + barrier + shrine buff as remaining seconds. */
  snapshotCombat(): {
    skillCooldowns: [number, number, number, number];
    barrierHp: number;
    barrierLeft: number;
    damageBuffMult: number;
    damageBuffLeft: number;
  } {
    const damageBuffLeft = Math.max(0, this.damageBuffUntil - this.now);
    return {
      skillCooldowns: [
        this.cooldownLeft[0] ?? 0,
        this.cooldownLeft[1] ?? 0,
        this.cooldownLeft[2] ?? 0,
        this.cooldownLeft[3] ?? 0,
      ],
      barrierHp: Math.max(0, this.barrierHp),
      barrierLeft: Math.max(0, this.barrierUntil - this.now),
      damageBuffMult: damageBuffLeft > 0 ? this.damageBuffMult : 1,
      damageBuffLeft,
    };
  }

  /** Restore after zone load (relative to current `now`). */
  restoreCombat(opts: {
    skillCooldowns?: number[] | null;
    barrierHp?: number;
    barrierLeft?: number;
    damageBuffMult?: number;
    damageBuffLeft?: number;
  }): void {
    const cds = opts.skillCooldowns ?? [0, 0, 0, 0];
    for (let i = 0; i < ACTIVE_SLOTS; i++) {
      this.cooldownLeft[i] = Math.max(0, cds[i] ?? 0);
    }
    const hp = Math.max(0, opts.barrierHp ?? 0);
    const left = Math.max(0, opts.barrierLeft ?? 0);
    this.barrierHp = left > 0 ? hp : 0;
    this.barrierUntil = this.now + left;
    const buffLeft = Math.max(0, opts.damageBuffLeft ?? 0);
    const buffMult = Math.max(1, opts.damageBuffMult ?? 1);
    if (buffLeft > 0 && buffMult > 1) {
      this.damageBuffMult = buffMult;
      this.damageBuffUntil = this.now + buffLeft;
    } else {
      this.damageBuffMult = 1;
      this.damageBuffUntil = 0;
    }
  }

  damageMultiplier(): number {
    if (this.now < this.damageBuffUntil) return this.damageBuffMult;
    return 1;
  }

  /** Warrior Iron Will — fraction of incoming damage kept (≤1). */
  incomingDamageMult(): number {
    return passiveIncomingMult(this.ranks);
  }

  /** Mystic Rift Attunement — flat skill-power percent added to casts. */
  passiveSkillPower(): number {
    return attuneSkillPower(this.ranks);
  }

  /** Mage Arcane Reservoir — barrier HP multiplier. */
  passiveBarrierMult(): number {
    return barrierPassiveMult(this.ranks);
  }

  /**
   * Crystal Lens / world pulse — grant absorb without spending a skill slot.
   * Keeps the higher HP and longer remaining window.
   */
  grantBarrier(hp: number, durationSec: number): void {
    const left = Math.max(0, this.barrierUntil - this.now);
    this.barrierHp = Math.max(this.barrierHp, Math.max(0, Math.floor(hp)));
    if (durationSec >= left) {
      this.barrierUntil = this.now + durationSec;
    }
  }

  /** Shrine / world blessing — timed damage buff (stacks by refresh). */
  applyShrineBuff(
    mult = 1.4,
    durationSec = 45,
  ): {
    mult: number;
    duration: number;
  } {
    this.damageBuffMult = Math.max(this.damageBuffMult, mult);
    this.damageBuffUntil = this.now + durationSec;
    return { mult, duration: durationSec };
  }

  /**
   * Battle Cry / skill buff — never shorten a longer shrine window.
   * Keeps the higher mult and the longer remaining duration.
   */
  applySkillDamageBuff(mult: number, durationSec: number): void {
    const remaining = Math.max(0, this.damageBuffUntil - this.now);
    const next = mergeDamageBuff({
      remaining,
      currentMult: this.damageBuffMult,
      nextMult: mult,
      nextDuration: durationSec,
    });
    this.damageBuffMult = next.mult;
    this.damageBuffUntil = this.now + next.duration;
  }

  shrineBuffRemaining(): number {
    return Math.max(0, this.damageBuffUntil - this.now);
  }

  absorbDamage(raw: number): number {
    if (this.barrierHp <= 0 || this.now >= this.barrierUntil) return raw;
    const absorbed = Math.min(this.barrierHp, raw);
    this.barrierHp -= absorbed;
    return raw - absorbed;
  }

  nodeUnlocked(node: SkillNodeDef): boolean {
    for (const req of node.requires) {
      const parent = getClassTree(this.classId).find((n) => n.id === req);
      if (!parent) return false;
      if ((this.ranks[parent.abilityId] ?? 0) < 1) return false;
    }
    return true;
  }

  canSpendOn(nodeId: string): boolean {
    if (this.unspentSkillPoints < 1) return false;
    const node = getClassTree(this.classId).find((n) => n.id === nodeId);
    if (!node) return false;
    if (!this.nodeUnlocked(node)) return false;
    const def = getAbilityDef(node.abilityId);
    if (!def) return false;
    const rank = this.ranks[node.abilityId] ?? 0;
    return rank < def.maxRank;
  }

  spendOnNode(nodeId: string): boolean {
    if (!this.canSpendOn(nodeId)) return false;
    const node = getClassTree(this.classId).find((n) => n.id === nodeId)!;
    this.ranks[node.abilityId] = (this.ranks[node.abilityId] ?? 0) + 1;
    // First rank of a fork puts it on the bar (replaces the starter).
    if (node.replacesAbilityId && this.ranks[node.abilityId] === 1) {
      // Keep the replaced skill's ranks for refunds; the bar reads the fork.
    }
    this.unspentSkillPoints -= 1;
    gameEvents.emit(Events.SKILL_CHANGED, {
      ranks: { ...this.ranks },
      unspent: this.unspentSkillPoints,
    });
    return true;
  }

  grantSkillPoint(amount = 1): void {
    if (amount <= 0) return;
    this.unspentSkillPoints += amount;
    gameEvents.emit(Events.SKILL_CHANGED, {
      ranks: { ...this.ranks },
      unspent: this.unspentSkillPoints,
    });
  }

  cast(slot: number, ctx: SkillCastContext): SkillCastResult {
    if (slot < 0 || slot >= ACTIVE_SLOTS) {
      return { ok: false, reason: 'Bad slot' };
    }
    const abilityId = this.slotAbilityId(slot);
    if (!abilityId) return { ok: false, reason: 'No ability' };
    const def = getAbilityDef(abilityId);
    if (!def) return { ok: false, reason: 'Missing def' };
    const rank = this.ranks[abilityId] ?? 0;
    if (rank < 1) {
      return { ok: false, reason: 'Locked — spend a skill point (K)' };
    }
    if (this.cooldownLeft[slot] > 0) {
      return {
        ok: false,
        reason: `Cooldown ${this.cooldownLeft[slot].toFixed(1)}s`,
      };
    }

    if (def.kind === 'passive') {
      return { ok: false, reason: 'Passive — not castable' };
    }

    const affixPower = ctx.namedAffixPower?.(abilityId) ?? 0;
    const familyMult = ctx.setFamilyMult?.(abilityId) ?? 0;
    const cdCut = ctx.namedAffixCooldown?.(abilityId) ?? 0;
    const extraTargets = ctx.namedAffixTargets?.(abilityId) ?? 0;
    const mult =
      def.damageMult + def.rankBonus * (rank - 1) + affixPower + familyMult;
    const gearSkill =
      1 + ((ctx.gearSkillPower ?? 0) + this.passiveSkillPower()) / 100;
    const base = Math.max(
      1,
      Math.floor(
        ctx.combat.playerAttackDamage() *
          this.damageMultiplier() *
          mult *
          gearSkill,
      ),
    );
    const range = def.range ?? 2;
    const maxTargets = (def.maxTargets ?? 4) + Math.floor(extraTargets);
    const rangeKind = skillRangeKind(def.kind);
    const px = ctx.player.worldX;
    const py = ctx.player.worldY;

    const hitEnemy = (enemy: Enemy, dmg: number): void => {
      const { screenX, screenY } = worldToScreen(enemy.worldX, enemy.worldY);
      ctx.combat.emitDamageNumber(screenX, screenY - 18, dmg, 'enemy');
      playCombatBurst(
        enemy.body.scene,
        enemy.worldX,
        enemy.worldY,
        isCombatCrit(dmg) ? 'crit' : 'hit',
      );
      const killed = enemy.applyDamage(dmg, isCombatCrit(dmg));
      if (killed) ctx.onKill(enemy);
    };

    const nearestInRange = (r: number): Enemy | null => {
      if (ctx.aim) {
        const idx = pickAimedEnemyIndex(
          ctx.enemies.map((e) => ({
            x: e.worldX,
            y: e.worldY,
            alive: e.alive && !e.isGhosted,
          })),
          px,
          py,
          ctx.aim.worldX,
          ctx.aim.worldY,
          r,
        );
        if (idx >= 0) return ctx.enemies[idx] ?? null;
      }
      let best: Enemy | null = null;
      let bestD = Infinity;
      for (const e of ctx.enemies) {
        if (!e.alive || e.isGhosted) continue;
        const d = worldDistance({ x: px, y: py }, { x: e.worldX, y: e.worldY });
        if (d <= r && d < bestD) {
          bestD = d;
          best = e;
        }
      }
      return best;
    };

    const enemiesInRange = (r: number, cap: number): Enemy[] => {
      const list = ctx.enemies
        .filter((e) => e.alive && !e.isGhosted)
        .map((e) => ({
          e,
          d: worldDistance({ x: px, y: py }, { x: e.worldX, y: e.worldY }),
        }))
        .filter((x) => x.d <= r)
        .sort((a, b) => a.d - b.d);
      return list.slice(0, cap).map((x) => x.e);
    };

    /** Targeted cast without a foe in range: no cast, no cooldown spent. */
    const targetedSkipReason = (): 'no_target' | 'out_of_range' => {
      const gate = decideSkillRangeGate({
        kind: rangeKind,
        hasTargetInRange: false,
        hasTargetInAssistRange: nearestInRange(ASSIST_RANGE) !== null,
      });
      return gate.action === 'skip' ? gate.reason : 'no_target';
    };

    const moveBy = (
      dist: number,
      toward?: { x: number; y: number } | null,
    ): void => {
      let dx: number;
      let dy: number;
      if (ctx.aim) {
        dx = ctx.aim.dirX * dist;
        dy = ctx.aim.dirY * dist;
        ctx.player.faceToward(px + dx, py + dy);
      } else if (toward) {
        const vx = toward.x - px;
        const vy = toward.y - py;
        const len = Math.hypot(vx, vy);
        if (len < 1e-6) {
          dx = dist;
          dy = 0;
        } else {
          dx = (vx / len) * dist;
          dy = (vy / len) * dist;
        }
        ctx.player.faceToward(toward.x, toward.y);
      } else {
        const facing = ctx.player.getFacing();
        dx = facing * dist * 0.75;
        dy = dist * 0.35;
      }
      let nx = px + dx;
      let ny = py + dy;
      if (ctx.walkCheck && !ctx.walkCheck(nx, ny)) {
        nx = px + dx * 0.5;
        ny = py + dy * 0.5;
        if (ctx.walkCheck && !ctx.walkCheck(nx, ny)) return;
      }
      ctx.player.worldX = Phaser.Math.Clamp(nx, 0.5, ctx.player.maxX);
      ctx.player.worldY = Phaser.Math.Clamp(ny, 0.5, ctx.player.maxY);
      ctx.player.syncScreen();
    };

    let targetPos: { x: number; y: number } | undefined;
    let originPos = { x: px, y: py };

    switch (def.kind) {
      case 'cleave': {
        const focus = nearestInRange(range);
        if (focus) ctx.player.faceToward(focus.worldX, focus.worldY);
        const listed = ctx.enemies.map((e) => ({
          x: e.worldX,
          y: e.worldY,
          alive: e.alive && !e.isGhosted,
        }));
        let targetIdxs: number[];
        if (def.forwardArc) {
          let dirX: number;
          let dirY: number;
          if (ctx.aim) {
            dirX = ctx.aim.dirX;
            dirY = ctx.aim.dirY;
          } else if (focus) {
            dirX = focus.worldX - px;
            dirY = focus.worldY - py;
          } else {
            const facing = ctx.player.getFacing();
            dirX = facing * 0.75;
            dirY = 0.35;
          }
          targetIdxs = pickEnemiesInForwardArc(
            listed,
            px,
            py,
            def.range ?? range,
            dirX,
            dirY,
            CLEAVE_ARC_MIN_DOT,
            maxTargets || 6,
          );
          originPos = { x: px, y: py };
          targetPos = focus
            ? { x: focus.worldX, y: focus.worldY }
            : { x: px + dirX, y: py + dirY };
        } else {
          const center = focus
            ? { x: focus.worldX, y: focus.worldY }
            : { x: px, y: py };
          targetIdxs = pickEnemiesAround(
            listed,
            center.x,
            center.y,
            def.range ?? range,
            maxTargets || 6,
          );
          originPos = center;
          targetPos = center;
        }
        for (const idx of targetIdxs) {
          const e = ctx.enemies[idx];
          if (e) hitEnemy(e, base);
        }
        break;
      }
      case 'slow_nova':
      case 'pulse': {
        const focus = nearestInRange(range);
        const center = focus
          ? { x: focus.worldX, y: focus.worldY }
          : { x: px, y: py };
        if (focus) ctx.player.faceToward(focus.worldX, focus.worldY);
        const targetIdxs = pickEnemiesAround(
          ctx.enemies.map((e) => ({
            x: e.worldX,
            y: e.worldY,
            alive: e.alive && !e.isGhosted,
          })),
          center.x,
          center.y,
          def.range ?? range,
          maxTargets || 6,
        );
        for (const idx of targetIdxs) {
          const e = ctx.enemies[idx];
          if (!e) continue;
          hitEnemy(e, base);
          if (def.root) {
            e.applyRoot(def.root + (rank - 1) * 0.2);
          } else if (def.slow && def.duration) {
            e.applySlow(def.slow, def.duration + (rank - 1) * 0.4);
          }
        }
        originPos = center;
        targetPos = center;
        break;
      }
      case 'strike': {
        const target = nearestInRange(range);
        if (!target) return { ok: false, reason: targetedSkipReason() };
        hitEnemy(target, base);
        if (def.stun) target.applyStun(def.stun + (rank - 1) * 0.25);
        ctx.player.faceToward(target.worldX, target.worldY);
        targetPos = { x: target.worldX, y: target.worldY };
        break;
      }
      case 'bolt': {
        const target = nearestInRange(range);
        if (!target) return { ok: false, reason: targetedSkipReason() };
        hitEnemy(target, base);
        ctx.player.faceToward(target.worldX, target.worldY);
        targetPos = { x: target.worldX, y: target.worldY };
        break;
      }
      case 'leap': {
        const dashToward = ctx.aim
          ? null
          : nearestInRange(Math.max(ASSIST_RANGE, (def.dash ?? 2) + range));
        moveBy(
          def.dash ?? 3.4,
          dashToward ? { x: dashToward.worldX, y: dashToward.worldY } : null,
        );
        const leapInvuln = skillMoveInvulnSec(def.dash);
        if (leapInvuln > 0) ctx.player.grantDashInvuln(leapInvuln);
        const after = enemiesInRange(range, maxTargets || 5);
        for (const e of after) hitEnemy(e, Math.floor(base * 1.05));
        break;
      }
      case 'dash_strike':
      case 'blink': {
        const dashToward = ctx.aim
          ? null
          : nearestInRange(Math.max(ASSIST_RANGE, (def.dash ?? 2) + range));
        moveBy(
          def.dash ?? 2,
          dashToward ? { x: dashToward.worldX, y: dashToward.worldY } : null,
        );
        const moveInvuln = skillMoveInvulnSec(def.dash);
        if (moveInvuln > 0) ctx.player.grantDashInvuln(moveInvuln);
        const after = enemiesInRange(range, maxTargets || 3);
        for (const e of after) hitEnemy(e, base);
        break;
      }
      case 'chain': {
        // First link from the player, then hop foe to foe.
        const first = nearestInRange(range);
        if (!first) return { ok: false, reason: targetedSkipReason() };
        const linkedIds = pickChainTargetIds(
          ctx.enemies.map((e) => ({
            id: e.id,
            x: e.worldX,
            y: e.worldY,
            alive: e.alive && !e.isGhosted,
          })),
          first.id,
          def.chainRange ?? 3,
          maxTargets || 4,
        );
        for (const id of linkedIds) {
          const e = ctx.enemies.find((x) => x.id === id);
          if (e) hitEnemy(e, base);
        }
        ctx.player.faceToward(first.worldX, first.worldY);
        targetPos = { x: first.worldX, y: first.worldY };
        break;
      }
      case 'buff': {
        this.applySkillDamageBuff(mult, (def.duration ?? 5) + (rank - 1));
        break;
      }
      case 'barrier': {
        const rawHp =
          (def.barrierHp ?? 30) + (def.rankBarrier ?? 15) * (rank - 1);
        this.barrierHp = Math.floor(rawHp * this.passiveBarrierMult());
        this.barrierUntil = this.now + (def.duration ?? 6);
        break;
      }
      default:
        return { ok: false, reason: 'Unknown ability' };
    }

    const cd = Math.max(1, def.cooldown - (rank - 1) * 0.35 - cdCut);
    this.cooldownLeft[slot] = cd;
    ctx.player.playAttack();
    gameEvents.emit(Events.SKILL_CAST, { slot, abilityId, name: def.name });
    return {
      ok: true,
      abilityName: def.name,
      abilityId,
      vfx: def.kind,
      origin: originPos,
      target: targetPos,
      range: def.range,
    };
  }
}
