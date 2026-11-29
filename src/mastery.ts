import {
  ENEMY_BY_ID,
  HABITATS,
  NODE_BY_ID,
  NODES,
  RECIPE_BY_ID,
  RECIPES,
  actionTitle,
  habitatByMasteryId,
  habitatForNode,
  habitatMasteryId,
  itemName,
  type SkillId,
} from './content';

/** Mastery runs to 100, with a perk at every tenth level. Level 100 is 734,769 MXP. */
export const MASTERY_CAP = 100;
/**
 * A track counts as mastered from 40: it feeds the skill-wide XP bonus, the profile counts,
 * and an enemy's first loot bonus. Unchanged from when 40 was the cap.
 */
export const MASTERED_LEVEL = 40;
/** One kill. round(10 × 10.2s), the 3-hit kill cycle. */
export const ENEMY_MASTERY_XP = 102;

/** Cumulative MXP required to reach `level`. Level 1 is 0. */
export function masteryThreshold(level: number): number {
  if (level <= 1) return 0;
  return Math.round(720_000 * ((level - 1) / 98) ** 2);
}

const THRESHOLDS = Array.from({ length: MASTERY_CAP + 1 }, (_, level) => masteryThreshold(level));

/** Demo level for a mastery total. Never above {@link MASTERY_CAP}. */
export function masteryLevel(mxp: number): number {
  let level = 1;
  for (let next = 2; next <= MASTERY_CAP; next += 1) {
    if (mxp + 1e-9 >= THRESHOLDS[next]) level = next;
    else break;
  }
  return level;
}

/** Fill of the bar from the current level toward the next. Full at the cap. */
export function masteryProgress(mxp: number): number {
  const level = masteryLevel(mxp);
  if (level >= MASTERY_CAP) return 100;
  const prev = THRESHOLDS[level];
  const next = THRESHOLDS[level + 1];
  return ((mxp - prev) / (next - prev)) * 100;
}

/** MXP for one completed action. Uses the base timer, not tools or the speed perk. */
export function actionMasteryXp(baseSeconds: number): number {
  return Math.round(10 * baseSeconds);
}

/** Every tenth level. 10–40 are the original four; 50–80 raise each of them once more. */
export const PERK_LEVELS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100] as const;

export const PERK_LABEL: Record<(typeof PERK_LEVELS)[number], string> = {
  10: '+5% sell',
  20: '−5% action time',
  30: '+5% XP',
  40: '5% double output',
  50: '+10% sell',
  60: '−10% action time',
  70: '+10% XP',
  80: '10% double output',
  90: 'Overclock: a fivefold burst every 3 h',
  100: 'no XP falloff on this action',
};

export function masteryPerks(level: number): { sell: number; speed: number; xp: number } {
  return {
    sell: level >= 50 ? 0.1 : level >= 10 ? 0.05 : 0,
    speed: level >= 60 ? 0.1 : level >= 20 ? 0.05 : 0,
    xp: level >= 70 ? 0.1 : level >= 30 ? 0.05 : 0,
  };
}

/** Chance that one action doubles its items: 5% from 40, 10% from 80. */
export function doubleChance(level: number): number {
  return level >= 80 ? 0.1 : level >= 40 ? 0.05 : 0;
}

/**
 * Overclock, from 90. The track charges with the base time of every action worked on it, online or offline.
 * Each full charge queues a burst on its own: the next {@link OVERCLOCK_ACTIONS} actions pay
 * {@link OVERCLOCK_FACTOR} times their items. Nothing to press and nothing to watch.
 */
export const OVERCLOCK_LEVEL = 90;
export const OVERCLOCK_CHARGE_MS = 3 * 60 * 60 * 1000;
export const OVERCLOCK_ACTIONS = 40;
export const OVERCLOCK_FACTOR = 5;

/** Level 100: this action is never scaled down for being below the skill's best. */
export function ignoresFalloff(level: number): boolean {
  return level >= 100;
}

/** Loot multiplier for an enemy track: +10% at 40, then +5% more at 60, 80 and 100. */
export function enemyLootBonus(level: number): number {
  if (level >= 100) return 0.25;
  if (level >= 80) return 0.2;
  if (level >= 60) return 0.15;
  return level >= MASTERED_LEVEL ? 0.1 : 0;
}

export function countMaxed(mastery: Record<string, number>, skill: SkillId): number {
  if (skill === 'Foraging') {
    let habitats = 0;
    for (const habitat of HABITATS) {
      if (masteryLevel(mastery[habitatMasteryId(habitat.id)] ?? 0) >= MASTERED_LEVEL) habitats += 1;
    }
    return habitats;
  }
  let count = 0;
  for (const node of NODES) {
    if (node.skill === skill && masteryLevel(mastery[node.id] ?? 0) >= MASTERED_LEVEL) count += 1;
  }
  for (const recipe of RECIPES) {
    if (recipe.skill === skill && masteryLevel(mastery[recipe.id] ?? 0) >= MASTERED_LEVEL) count += 1;
  }
  return count;
}

/** +3% per track of this skill at mastery 40 or above, capped at +15%. */
export function globalXpBonus(mastery: Record<string, number>, skill: SkillId): number {
  return Math.min(0.15, 0.03 * countMaxed(mastery, skill));
}

export function actionXpMultiplier(mastery: Record<string, number>, actionId: string, skill: SkillId): number {
  return 1 + masteryPerks(masteryLevel(mastery[actionId] ?? 0)).xp + globalXpBonus(mastery, skill);
}

const OUTPUT_RECIPE: Record<string, string> = {};
for (const recipe of RECIPES) {
  for (const output of recipe.outputs) {
    if (!OUTPUT_RECIPE[output.id]) OUTPUT_RECIPE[output.id] = recipe.id;
  }
}

/** The mastery track whose sell perk applies to this item, if it has one. */
export function masteryTrackForItem(itemId: string): string | null {
  const habitat = habitatForNode(itemId);
  if (habitat) return habitatMasteryId(habitat.id);
  if (NODE_BY_ID[itemId]) return itemId;
  return OUTPUT_RECIPE[itemId] ?? null;
}

export function sellMultiplier(mastery: Record<string, number>, itemId: string): number {
  const track = masteryTrackForItem(itemId);
  if (!track) return 1;
  return 1 + masteryPerks(masteryLevel(mastery[track] ?? 0)).sell;
}

export function enemyLootFactor(enemyMastery: Record<string, number>, enemyId: string): number {
  return 1 + enemyLootBonus(masteryLevel(enemyMastery[enemyId] ?? 0));
}

export function trackName(id: string): string {
  const habitat = habitatByMasteryId(id);
  if (habitat) return habitat.name;
  const recipe = RECIPE_BY_ID[id];
  if (recipe?.skill === 'Exploration') return actionTitle(recipe);
  if (NODE_BY_ID[id]) return itemName(id);
  if (recipe?.outputs[0]) return itemName(recipe.outputs[0].id);
  return ENEMY_BY_ID[id]?.name ?? id;
}

const PERK_TOAST: Record<(typeof PERK_LEVELS)[number], string> = {
  10: 'sell value +5%',
  20: 'actions 5% faster',
  30: '+5% XP',
  40: '5% chance to double the output',
  50: 'sell value +10%',
  60: 'actions 10% faster',
  70: '+10% XP',
  80: '10% chance to double the output',
  90: 'Overclock, a fivefold burst of 40 actions every 3 hours worked',
  100: 'no XP falloff on this action',
};

const ENEMY_TOAST: Partial<Record<(typeof PERK_LEVELS)[number], string>> = {
  40: 'loot value +10%',
  60: 'loot value +15%',
  80: 'loot value +20%',
  100: 'loot value +25%',
};

/** One line per tenth level crossed. An ordinary action crosses at most one; a harvest can cross several. */
export function levelUpLines(name: string, before: number, after: number, kind: 'node' | 'enemy'): string[] {
  const lines: string[] = [];
  for (const perk of PERK_LEVELS) {
    if (before >= perk || after < perk) continue;
    const text = kind === 'node' ? PERK_TOAST[perk] : ENEMY_TOAST[perk];
    lines.push(text ? `${name} mastery ${perk}: ${text}` : `${name} mastery ${perk}`);
  }
  return lines;
}

/** Shown when maxing a track actually raises that skill's global bonus. */
export function globalBonusLine(skill: string, beforeBonus: number, afterBonus: number): string | null {
  if (afterBonus <= beforeBonus + 1e-9) return null;
  return `+${Math.round((afterBonus - beforeBonus) * 100)}% ${skill} XP`;
}
