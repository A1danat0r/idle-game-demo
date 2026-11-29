/**
 * Skill signatures. One mechanic per skill that used to be a plain timer.
 * Each opens at {@link TRAIT_LEVEL} and grows with the skill level to 100.
 * These are skill-level rules. Mastery perks are separate and unchanged.
 * Pure numbers only: the engine applies them and the UI words them.
 */
export const TRAIT_LEVEL = 10;

export type TraitSkill = 'Woodcutting' | 'Fishing' | 'Mining' | 'Cooking' | 'Smithing' | 'Crafting' | 'Alchemy';

export const TRAIT_NAME: Record<TraitSkill, string> = {
  Woodcutting: 'Momentum',
  Fishing: 'River pearls',
  Mining: 'Seams',
  Cooking: 'Generous portions',
  Smithing: 'Banked coals',
  Crafting: "Maker's mark",
  Alchemy: 'Potent batches',
};

export const TRAIT_BLURB: Record<TraitSkill, string> = {
  Woodcutting: 'each chop in a row on one tree is 1% faster',
  Fishing: 'a catch can bring up river pearls',
  Mining: 'every 10th swing on a rock cracks a seam for bonus ore and double XP',
  Cooking: 'recipes below your level can serve an extra portion',
  Smithing: 'a smelt can keep its fuel',
  Crafting: 'crafted goods sell for more',
  Alchemy: 'a brew can come out double',
};

export function hasTrait(skill: string): skill is TraitSkill {
  return skill in TRAIT_NAME;
}

function open(level: number): boolean {
  return level >= TRAIT_LEVEL;
}

/** Woodcutting. Most consecutive chops that count, one percent each: 7 at Lv 10, 25 at Lv 100. */
export function momentumCap(level: number): number {
  return open(level) ? 5 + Math.floor(level / 5) : 0;
}

/** Time multiplier for a streak of `streak` chops on the same tree. */
export function momentumFactor(level: number, streak: number): number {
  return 1 - Math.min(momentumCap(level), Math.max(0, streak)) / 100;
}

export const PEARL_ID = 'mat.gem.river_pearl';

/** Fishing. Chance per catch: 5.6% at Lv 10, 20% at Lv 100. */
export function pearlChance(level: number): number {
  return open(level) ? 0.04 + 0.0016 * level : 0;
}

/** Deeper water holds more: one pearl, plus one per 25 levels of the fish. */
export function pearlQty(nodeLevel: number): number {
  return 1 + Math.floor(nodeLevel / 25);
}

/** Mining. Swings on one rock between seams. The count is kept per rock. */
export const SEAM_EVERY = 10;

/** Bonus ore from a cracked seam: 2 at Lv 10, 7 at Lv 100. Zero before the trait opens. */
export function seamSize(level: number): number {
  return open(level) ? 2 + Math.floor(level / 20) : 0;
}

/** Cooking. 1% per level above the recipe, up to 40%. */
export function portionChance(level: number, recipeLevel: number): number {
  if (!open(level)) return 0;
  return Math.min(0.4, Math.max(0, 0.01 * (level - recipeLevel)));
}

export const FUEL_IDS: ReadonlySet<string> = new Set(['mat.fuel.charcoal', 'mat.fuel.coal']);

/** Smithing. Chance a recipe keeps its charcoal or coal: 5% at Lv 10, 50% at Lv 100. */
export function fuelKeepChance(level: number): number {
  return open(level) ? 0.005 * level : 0;
}

/** Crafting. Sell bonus on crafted goods: +5% at Lv 10, +50% at Lv 100. */
export function makersMark(level: number): number {
  return open(level) ? 0.005 * level : 0;
}

/** Alchemy. Chance of a double batch: 12% at Lv 10, 30% at Lv 100. */
export function potentChance(level: number): number {
  return open(level) ? 0.1 + 0.002 * level : 0;
}

function pct(value: number): string {
  return `${Math.round(value * 1000) / 10}%`;
}

/**
 * One line for the skill screen.
 * `streak` is the Woodcutting run or the Mining swings toward the next seam on the shown rock.
 */
export function traitLine(skill: TraitSkill, level: number, streak = 0): string {
  const name = TRAIT_NAME[skill];
  if (!open(level)) return `${name} at Lv ${TRAIT_LEVEL}: ${TRAIT_BLURB[skill]}`;
  if (skill === 'Woodcutting') {
    const cap = momentumCap(level);
    return `${name}: ${Math.min(cap, streak)}% faster now · builds to ${cap}%`;
  }
  if (skill === 'Fishing') return `${name}: ${pct(pearlChance(level))} per catch`;
  if (skill === 'Mining') return `${name}: +${seamSize(level)} ore and 2× XP every ${SEAM_EVERY}th swing · ${streak}/${SEAM_EVERY}`;
  if (skill === 'Cooking') return `${name}: +1% extra-portion chance per level over the recipe, up to 40%`;
  if (skill === 'Smithing') return `${name}: ${pct(fuelKeepChance(level))} to keep charcoal or coal`;
  if (skill === 'Crafting') return `${name}: crafted goods sell +${pct(makersMark(level))}`;
  return `${name}: ${pct(potentChance(level))} double batch`;
}
