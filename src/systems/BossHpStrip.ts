/**
 * Pure copy / math for the boss HP strip (P3).
 * Keeps the HUD readable: name + percent, no raw HP spam.
 */

export function bossHpRatio(hp: number, maxHp: number): number {
  if (!(maxHp > 0)) return 0;
  const r = hp / maxHp;
  if (!Number.isFinite(r)) return 0;
  return Math.max(0, Math.min(1, r));
}

/** Whole-number percent for the bar label. */
export function bossHpPercent(hp: number, maxHp: number): number {
  return Math.round(bossHpRatio(hp, maxHp) * 100);
}

/** `Rift Lord · 72%` — short enough for a top strip. */
export function bossHpStripLabel(
  name: string,
  hp: number,
  maxHp: number,
): string {
  const clean = name.trim() || 'Boss';
  return `${clean} · ${bossHpPercent(hp, maxHp)}%`;
}
