import { describe, expect, it } from 'vitest';
import { CAP100_ITEMS, CAP100_NODES, CAP100_RECIPES } from '../src/cap100';
import {
  BUILDING_STEPS,
  COMBAT_SKILLS,
  HABITATS,
  ITEMS,
  LEVEL_CAP,
  NODES,
  NODE_BY_ID,
  RECIPES,
  RECIPE_BY_ID,
  TOOL_TIER,
  XP_CAP,
  XP_TABLE,
  levelCapFor,
  levelForXp,
  nodeCost,
  type SkillId,
} from '../src/content';
import {
  actionSeconds,
  addXp,
  deserialize,
  momentumStreak,
  newGame,
  overclockState,
  seamProgress,
  sell,
  sellFactor,
  serialize,
  setSkillLevel,
  simulate,
  skillFalloff,
  startGather,
  startProduce,
  stepCompletion,
  stopActivity,
  toolTier,
  withoutOutputDoubles,
  type Save,
} from '../src/engine';
import {
  MASTERY_CAP,
  OVERCLOCK_ACTIONS,
  OVERCLOCK_CHARGE_MS,
  PERK_LEVELS,
  doubleChance,
  enemyLootBonus,
  globalXpBonus,
  levelUpLines,
  masteryLevel,
  masteryPerks,
  masteryThreshold,
} from '../src/mastery';
import { masterySheetLines } from '../src/milestones';
import {
  PEARL_ID,
  fuelKeepChance,
  makersMark,
  momentumCap,
  pearlChance,
  portionChance,
  potentChance,
  seamSize,
  traitLine,
} from '../src/traits';
import { OPENABLE_TILES, YARD_BUILDINGS, openYardTiles } from '../src/yard';

const TRAINED: SkillId[] = [
  'Woodcutting', 'Fishing', 'Mining', 'Foraging', 'Farming', 'Exploration',
  'Cooking', 'Smithing', 'Crafting', 'Alchemy', 'Construction', 'Enchanting',
];

function fresh(skill: SkillId, level: number): Save {
  const state = newGame(0);
  setSkillLevel(state, skill, level);
  return state;
}

/** Complete `count` actions of the running activity with the mastery double off. */
function run(state: Save, count: number): void {
  withoutOutputDoubles(() => {
    for (let i = 0; i < count; i += 1) stepCompletion(state);
  });
}

describe('level cap 100', () => {
  it('keeps the 1–40 table and grows each later step by 4.5%', () => {
    expect(LEVEL_CAP).toBe(100);
    expect(XP_TABLE).toHaveLength(101);
    expect(XP_TABLE[40]).toBe(220_234);
    expect(XP_TABLE[41] - XP_TABLE[40]).toBe(Math.round(15_788 * 1.045));
    for (let level = 41; level <= 100; level += 1) {
      const step = XP_TABLE[level] - XP_TABLE[level - 1];
      const before = XP_TABLE[level - 1] - XP_TABLE[level - 2];
      expect(step, `step into ${level}`).toBe(Math.round(before * 1.045));
    }
    expect(XP_CAP).toBe(XP_TABLE[100]);
    expect(XP_CAP).toBe(4_996_282);
    expect(levelForXp(XP_TABLE[73])).toBe(73);
    expect(levelForXp(XP_CAP * 2)).toBe(100);
  });

  it('takes gathering and production to 100 and holds combat at 40', () => {
    for (const skill of TRAINED) expect(levelCapFor(skill), skill).toBe(100);
    for (const skill of COMBAT_SKILLS) expect(levelCapFor(skill), skill).toBe(40);
    const state = fresh('Woodcutting', 99);
    expect(addXp(state, 'Woodcutting', 1e9)).toBe(XP_TABLE[100] - XP_TABLE[99]);
    expect(addXp(state, 'Woodcutting', 50)).toBe(0);
    setSkillLevel(state, 'Attack', 39);
    addXp(state, 'Attack', 1e9);
    expect(state.xp.Attack).toBe(XP_TABLE[40]);
    setSkillLevel(state, 'Strength', 90);
    expect(state.xp.Strength).toBe(XP_TABLE[40]);
  });
});

describe('levels 41–100 content', () => {
  it('gives every trained skill something new to do, up to 100, without a long drought', () => {
    for (const skill of TRAINED) {
      const levels = [
        ...NODES.filter((node) => node.skill === skill).map((node) => node.level),
        ...RECIPES.filter((recipe) => recipe.skill === skill && !recipe.locked && !recipe.comingLater).map((recipe) => recipe.level),
        ...(skill === 'Construction' ? [50, 65, 80, 95] : []),
      ];
      const steps = [...new Set(levels)].filter((level) => level >= 40).sort((a, b) => a - b);
      expect(steps[0], skill).toBe(40);
      // Enchanting, Farming and Construction top out a little early or step wider; the rest reach 100.
      expect(Math.max(...steps), skill).toBeGreaterThanOrEqual(95);
      for (let i = 1; i < steps.length; i += 1) {
        expect(steps[i] - steps[i - 1], `${skill} ${steps[i - 1]}→${steps[i]}`).toBeLessThanOrEqual(20);
      }
    }
  });

  it('prices, names and wires every new row', () => {
    expect(CAP100_NODES).toHaveLength(38);
    for (const node of CAP100_NODES) {
      expect(node.cost, node.id).toBe(nodeCost(node.level));
      expect(node.xp, node.id).toBeGreaterThan(0);
      expect(ITEMS[node.id].sell, node.id).toBe(Math.round(14 * (node.level / 40) ** 1.6));
    }
    for (const item of CAP100_ITEMS) {
      expect(ITEMS[item.id], item.id).toBeDefined();
      expect(ITEMS[item.id].sell, item.id).toBeGreaterThan(0);
    }
    const gatherable = new Set(NODES.map((node) => node.id));
    const makeable = new Set(RECIPES.filter((recipe) => !recipe.locked && !recipe.comingLater).flatMap((recipe) => recipe.outputs.map((out) => out.id)));
    for (const recipe of CAP100_RECIPES) {
      expect(recipe.level, recipe.id).toBeGreaterThan(40);
      expect(recipe.xp, recipe.id).toBeGreaterThan(0);
      for (const input of recipe.inputs) {
        const reachable = gatherable.has(input.id) || makeable.has(input.id) || input.id === PEARL_ID;
        expect(reachable, `${recipe.id} needs ${input.id}`).toBe(true);
      }
    }
    // Ids are unique across the whole catalogue.
    expect(new Set(RECIPES.map((recipe) => recipe.id)).size).toBe(RECIPES.length);
    expect(new Set(NODES.map((node) => node.id)).size).toBe(NODES.length);
  });

  it('sells a made item for its inputs plus a quarter', () => {
    const bar = RECIPE_BY_ID['recipe.mat.bar.blackiron'];
    const inputs = bar.inputs.reduce((sum, input) => sum + ITEMS[input.id].sell * input.qty, 0);
    expect(ITEMS['mat.bar.blackiron'].sell).toBe(Math.round(inputs * 1.25));
    expect(ITEMS['mat.grain.barley'].sell).toBe(Math.max(1, Math.round((ITEMS['mat.seed.barley'].sell * 1.25) / 4)));
    expect(ITEMS['food.ember_koi_feast'].heal).toBe(550);
    expect(ITEMS['gear.melee.heartstone_blade']).toMatchObject({ acc: 30, pow: 30 });
  });

  it('adds tool tiers 3–7 and four yard buildings on four new tiles', () => {
    for (const skill of ['Woodcutting', 'Mining', 'Fishing', 'Foraging'] as const) {
      const tiers = Object.values(TOOL_TIER).filter((tool) => tool.skill === skill).map((tool) => tool.tier).sort();
      expect(tiers, skill).toEqual([1, 2, 3, 4, 5, 6, 7]);
    }
    const state = fresh('Woodcutting', 100);
    state.bank['tool.woodcutting.emberforged_axe'] = 1;
    expect(toolTier(state, 'Woodcutting')).toBe(7);
    expect(OPENABLE_TILES).toBe(8);
    expect([49, 50, 65, 80, 95, 100].map(openYardTiles)).toEqual([4, 5, 6, 7, 8, 8]);
    expect(YARD_BUILDINGS).toHaveLength(9);
    expect(BUILDING_STEPS['activity.construction.timber_yard']).toEqual(['Woodcutting']);
    expect(BUILDING_STEPS['activity.construction.ley_circle']).toEqual(['Enchanting']);
    const yard = fresh('Woodcutting', 50);
    const before = actionSeconds(yard, 'mat.wood.yew');
    yard.land = { 0: 'activity.construction.timber_yard' };
    expect(actionSeconds(yard, 'mat.wood.yew')).toBeCloseTo(before * 0.937, 6);
  });

  it('opens two Foraging habitats and keeps falloff working past 40', () => {
    expect(HABITATS.map((habitat) => habitat.id)).toEqual(['meadow', 'woodland', 'riverbank', 'moor', 'hollow']);
    expect(HABITATS[3].entries.map((entry) => NODE_BY_ID[entry.nodeId].level)).toEqual([50, 55, 60, 65, 70]);
    expect(HABITATS[4].entries.map((entry) => NODE_BY_ID[entry.nodeId].level)).toEqual([75, 80, 85, 90, 95, 100]);
    expect(skillFalloff('Woodcutting', 100, 100)).toBe(1);
    expect(skillFalloff('Woodcutting', 100, 90)).toBe(0.52);
    expect(skillFalloff('Woodcutting', 54, 50)).toBe(1);
    expect(skillFalloff('Fishing', 60, 40)).toBe(0.05);
  });
});

describe('skill signatures', () => {
  it('opens every signature at 10 and words it for the level', () => {
    for (const fn of [momentumCap, pearlChance, seamSize, fuelKeepChance, makersMark, potentChance]) {
      expect(fn(9)).toBe(0);
      expect(fn(10)).toBeGreaterThan(0);
      expect(fn(100)).toBeGreaterThan(fn(10));
    }
    expect(traitLine('Woodcutting', 5)).toBe('Momentum at Lv 10: each chop in a row on one tree is 1% faster');
    expect(traitLine('Mining', 40, 3)).toBe('Seams: +4 ore and 2× XP every 10th swing · 3/10');
    expect(traitLine('Fishing', 100)).toBe('River pearls: 20% per catch');
  });

  it('Woodcutting builds Momentum on one tree and loses it on a switch or stop', () => {
    const early = fresh('Woodcutting', 9);
    startGather(early, 'mat.wood.pine');
    run(early, 5);
    expect(actionSeconds(early, 'mat.wood.pine')).toBe(2.6);

    const state = fresh('Woodcutting', 40);
    state.nodes.push('mat.wood.maple');
    expect(momentumCap(40)).toBe(13);
    startGather(state, 'mat.wood.pine');
    expect(actionSeconds(state, 'mat.wood.pine')).toBe(2.6);
    run(state, 5);
    expect(momentumStreak(state, 'mat.wood.pine')).toBe(5);
    expect(actionSeconds(state, 'mat.wood.pine')).toBeCloseTo(2.6 * 0.95, 9);
    run(state, 30);
    expect(actionSeconds(state, 'mat.wood.pine')).toBeCloseTo(2.6 * 0.87, 9);
    startGather(state, 'mat.wood.maple');
    expect(momentumStreak(state, 'mat.wood.pine')).toBe(0);
    expect(actionSeconds(state, 'mat.wood.maple')).toBe(3.1);
    run(state, 3);
    stopActivity(state);
    expect(momentumStreak(state, 'mat.wood.maple')).toBe(0);
    expect(momentumCap(100)).toBe(25);
  });

  it('Mining cracks a seam on every 10th swing and remembers each rock', () => {
    const state = fresh('Mining', 40);
    startGather(state, 'mat.ore.copper');
    run(state, 9);
    expect(state.bank['mat.ore.copper']).toBe(9);
    expect(seamProgress(state, 'mat.ore.copper')).toBe(9);
    const xpBefore = state.xp.Mining ?? 0;
    startGather(state, 'mat.ore.tin');
    run(state, 1);
    const plain = (state.xp.Mining ?? 0) - xpBefore;
    startGather(state, 'mat.ore.copper');
    const before = state.xp.Mining ?? 0;
    run(state, 1);
    // Swing 10: one ore plus seamSize(40) = 4 more, and double XP. Copper pays 46 to tin's 48, both at 5% falloff.
    expect(state.bank['mat.ore.copper']).toBe(14);
    expect(seamProgress(state, 'mat.ore.copper')).toBe(0);
    expect(seamProgress(state, 'mat.ore.tin')).toBe(1);
    expect((state.xp.Mining ?? 0) - before).toBeCloseTo((plain * 2 * 46) / 48, 3);

    const early = fresh('Mining', 9);
    startGather(early, 'mat.ore.copper');
    run(early, 20);
    expect(early.bank['mat.ore.copper']).toBe(20);
  });

  it('Fishing brings up river pearls at about its stated chance', () => {
    const early = fresh('Fishing', 9);
    startGather(early, 'mat.fish.minnow');
    run(early, 10);
    expect(early.bank[PEARL_ID]).toBeUndefined();

    const state = fresh('Fishing', 100);
    state.nodes.push('mat.fish.ember_koi');
    startGather(state, 'mat.fish.ember_koi');
    run(state, 4000);
    expect(state.bank['mat.fish.ember_koi']).toBe(4000);
    // 20% of catches, five pearls each at a level-100 fish.
    const finds = (state.bank[PEARL_ID] ?? 0) / 5;
    expect(Number.isInteger(finds)).toBe(true);
    expect(finds).toBeGreaterThan(4000 * 0.17);
    expect(finds).toBeLessThan(4000 * 0.23);
  });

  it('Cooking serves extra portions only on recipes below its level', () => {
    expect(portionChance(50, 50)).toBe(0);
    expect(portionChance(50, 30)).toBe(0.2);
    expect(portionChance(100, 1)).toBe(0.4);
    const state = fresh('Cooking', 100);
    state.bank['mat.meat.hare'] = 2000;
    expect(startProduce(state, 'recipe.food.roast_hare')).toBe(true);
    run(state, 2000);
    const made = state.bank['food.roast_hare'] ?? 0;
    expect(made).toBeGreaterThan(2000 * 1.36);
    expect(made).toBeLessThan(2000 * 1.44);

    const level = fresh('Cooking', 50);
    level.bank['mat.fish.pike'] = 30;
    startProduce(level, 'recipe.food.roast_pike');
    run(level, 30);
    expect(level.bank['food.roast_pike']).toBe(30);
  });

  it('Smithing keeps fuel, and only fuel', () => {
    const state = fresh('Smithing', 100);
    state.bank['mat.ore.blackiron'] = 2000;
    state.bank['mat.fuel.coal'] = 1000;
    startProduce(state, 'recipe.mat.bar.blackiron');
    run(state, 1000);
    expect(state.bank['mat.bar.blackiron']).toBe(1000);
    expect(state.bank['mat.ore.blackiron']).toBeUndefined();
    const kept = state.bank['mat.fuel.coal'] ?? 0;
    expect(kept).toBeGreaterThan(1000 * 0.45);
    expect(kept).toBeLessThan(1000 * 0.55);
  });

  it('Alchemy doubles some batches and Crafting sells its own goods for more', () => {
    const state = fresh('Alchemy', 100);
    state.bank['mat.herb.meadow'] = 4000;
    startProduce(state, 'recipe.supply.tonic.herbal');
    run(state, 2000);
    const made = state.bank['supply.tonic.herbal'] ?? 0;
    expect(made).toBeGreaterThan(2000 * 1.26);
    expect(made).toBeLessThan(2000 * 1.34);

    const crafter = fresh('Crafting', 100);
    expect(sellFactor(crafter, 'gear.ranged.yew_bow')).toBe(1.5);
    expect(sellFactor(crafter, 'mat.bar.blackiron')).toBe(1);
    expect(sellFactor(fresh('Crafting', 9), 'gear.ranged.yew_bow')).toBe(1);
    crafter.bank['gear.ranged.yew_bow'] = 1;
    expect(sell(crafter, 'gear.ranged.yew_bow', 1)).toBe(true);
    expect(crafter.coins).toBe(ITEMS['gear.ranged.yew_bow'].sell * 1.5);
  });
});

describe('mastery to 100', () => {
  it('has a perk at every tenth level', () => {
    expect(MASTERY_CAP).toBe(100);
    expect(PERK_LEVELS).toEqual([10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
    expect(masteryThreshold(100)).toBe(734_769);
    expect(masteryLevel(734_768)).toBe(99);
    expect(masteryLevel(734_769)).toBe(100);
    expect(masteryPerks(49)).toEqual({ sell: 0.05, speed: 0.05, xp: 0.05 });
    expect(masteryPerks(50).sell).toBe(0.1);
    expect(masteryPerks(60).speed).toBe(0.1);
    expect(masteryPerks(70).xp).toBe(0.1);
    expect([39, 40, 79, 80].map(doubleChance)).toEqual([0, 0.05, 0.05, 0.1]);
    expect([39, 40, 60, 80, 100].map(enemyLootBonus)).toEqual([0, 0.1, 0.15, 0.2, 0.25]);
    expect(levelUpLines('Pine logs', 1, 100, 'node')).toHaveLength(10);
    expect(levelUpLines('Pine logs', 89, 90, 'node')).toEqual([
      'Pine logs mastery 90: Overclock, a fivefold burst of 40 actions every 3 hours worked',
    ]);
    expect(levelUpLines('Field rat', 49, 50, 'enemy')).toEqual(['Field rat mastery 50']);
    // The skill-wide +3% still counts tracks from 40, as it did when 40 was the cap.
    expect(globalXpBonus({ 'mat.wood.pine': masteryThreshold(40) }, 'Woodcutting')).toBe(0.03);
  });

  it('removes XP falloff from an action at mastery 100', () => {
    const plain = fresh('Woodcutting', 80);
    startGather(plain, 'mat.wood.pine');
    run(plain, 1);
    expect((plain.xp.Woodcutting ?? 0) - XP_TABLE[80]).toBeCloseTo(42 * 0.05, 4);

    const master = fresh('Woodcutting', 80);
    master.mastery['mat.wood.pine'] = masteryThreshold(100);
    startGather(master, 'mat.wood.pine');
    run(master, 1);
    // Full XP, with the mastery 70 perk (+10%) and one track at 40+ (+3%).
    expect((master.xp.Woodcutting ?? 0) - XP_TABLE[80]).toBeCloseTo(42 * 1.13, 4);
  });

  it('Overclock fires by itself every 3 hours worked, offline included, and pays 40 fivefold actions', () => {
    const below = newGame(0);
    below.mastery['mat.wood.pine'] = masteryThreshold(89);
    expect(overclockState(below, 'mat.wood.pine')).toBeNull();

    const state = newGame(0);
    state.mastery['mat.wood.pine'] = masteryThreshold(90);
    startGather(state, 'mat.wood.pine');
    expect(overclockState(state, 'mat.wood.pine')).toEqual({ leftMs: OVERCLOCK_CHARGE_MS, queued: 0 });
    // Pine is 2.6s of base time, so the first charge fills on chop 4,154 however fast the chops really are.
    expect(Math.ceil(OVERCLOCK_CHARGE_MS / 2600)).toBe(4154);
    simulate(state, 8 * 60 * 60 * 1000);
    const actions = state.stats.actions;
    const bursts = Math.floor((actions * 2600) / OVERCLOCK_CHARGE_MS);
    expect(bursts).toBe(3);
    const logs = state.bank['mat.wood.pine'] ?? 0;
    // Each burst chop pays 5. The rest pay 1, or 2 on the 10% double.
    const plain = actions - bursts * OVERCLOCK_ACTIONS;
    const doubles = logs - bursts * OVERCLOCK_ACTIONS * 5 - plain;
    expect(doubles).toBeGreaterThan(plain * 0.08);
    expect(doubles).toBeLessThan(plain * 0.12);
    expect(overclockState(state, 'mat.wood.pine')?.queued).toBe(0);

    const sheet = masterySheetLines(state, 'mat.wood.pine');
    expect(sheet).toHaveLength(10);
    expect(sheet[8].label).toBe('Mastery 90: Overclock: a fivefold burst every 3 h');
    expect(sheet[8].detail).toMatch(/^Reached · next burst after \d+ min of work$/);
  });

  it('pays the burst action by action, and hands Fishing a pearl with each one', () => {
    const state = fresh('Fishing', 100);
    state.mastery['mat.fish.minnow'] = masteryThreshold(90);
    state.overclock = { 'mat.fish.minnow': { ms: 0, left: 3 } };
    startGather(state, 'mat.fish.minnow');
    for (let i = 0; i < 3; i += 1) stepCompletion(state);
    expect(state.bank['mat.fish.minnow']).toBe(15);
    expect(state.bank[PEARL_ID]).toBe(3);
    expect(overclockState(state, 'mat.fish.minnow')?.queued).toBe(0);
  });
});

describe('saves', () => {
  it('loads a format-4 save from before this change and round-trips the new fields', () => {
    const old = newGame(0);
    setSkillLevel(old, 'Woodcutting', 40);
    const raw = JSON.parse(serialize(old)) as Record<string, unknown>;
    expect(raw.saveFormat).toBe(4);
    for (const key of ['flow', 'seams', 'overclock']) expect(key in raw, key).toBe(false);
    const loaded = deserialize(JSON.stringify(raw))!;
    expect(loaded.xp.Woodcutting).toBe(XP_TABLE[40]);
    expect(addXp(loaded, 'Woodcutting', 100)).toBe(100);

    const state = fresh('Mining', 40);
    setSkillLevel(state, 'Woodcutting', 40);
    startGather(state, 'mat.ore.copper');
    run(state, 3);
    startGather(state, 'mat.wood.pine');
    run(state, 4);
    state.overclock = { 'mat.wood.pine': { ms: 1234, left: 7 } };
    const again = deserialize(serialize(state))!;
    expect(again.seams).toEqual({ 'mat.ore.copper': 3 });
    expect(again.flow).toEqual({ id: 'mat.wood.pine', n: 4 });
    expect(again.overclock).toEqual({ 'mat.wood.pine': { ms: 1234, left: 7 } });
    expect(actionSeconds(again, 'mat.wood.pine')).toBeCloseTo(2.6 * 0.96, 9);
  });
});
