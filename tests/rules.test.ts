import { describe, expect, it } from 'vitest';
import {
  ENEMIES,
  ENEMY_BY_ID,
  ITEMS,
  STARTER_WEAPON,
  NODES,
  NODE_BY_ID,
  nodeCost,
  RECIPES,
  RECIPE_BY_ID,
  SKILL_PRICES,
  XP_TABLE,
  expectedCoinValue,
  expectedDropValue,
  hitChance,
  hitsPerKill,
  levelForXp,
  playerHitChance,
  playerMaxHp,
  setLevelCapForTests,
} from '../src/content';
import { masteryLevel } from '../src/mastery';
import { showOfflineSummary } from '../src/provisional';
import { activityDestination, activityHtml, mainHtml, renderKey, reportHtml, type View } from '../src/ui';
import {
  SAVE_KEY,
  UNREADABLE_SAVE_KEY,
  actionSeconds,
  advanceOpenTab,
  buyShop,
  buySkill,
  creditOffline,
  deserialize,
  importSave,
  loadAndCredit,
  maxHp,
  newGame,
  resumeCombat,
  sell,
  serialize,
  setFood,
  buyNode,
  shopStock,
  simulate,
  startCombat,
  startGather,
  startProduce,
  stepCompletion,
  equip,
  unequip,
  tabLockDecision,
  writeSave,
  type StorageLike,
} from '../src/engine';

// Written for the level-40 cap. It is pinned here so the clamp arithmetic stays exact; cap100.test.ts covers 41–100.
setLevelCapForTests(40);
const XP_CAP = XP_TABLE[40];

class Mem implements StorageLike {
  map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

const HOUR = 3_600_000;

/** Spec section 2.1 rows: id, seconds, XP. */
const TABLE: [string, number, number][] = [
  ['mat.wood.pine', 2.6, 42],
  ['mat.tree.resin', 3.0, 48],
  ['mat.wood.maple', 3.1, 50],
  ['mat.wood.oak', 3.3, 77],
  ['mat.fish.minnow', 3.2, 51],
  ['mat.fish.river_shrimp', 3.6, 58],
  ['mat.fish.perch', 3.9, 63],
  ['mat.fish.trout', 4.1, 95],
  ['mat.fish.carp', 4.4, 102],
  ['mat.ore.copper', 2.9, 46],
  ['mat.ore.tin', 3.0, 48],
  ['mat.stone.limestone', 3.3, 53],
  ['mat.mineral.rock_salt', 3.5, 56],
  ['mat.gem.jade', 3.7, 86],
  ['mat.ore.iron', 3.8, 88],
  ['mat.mineral.pottery_clay', 3.9, 91],
  ['recipe.food.roast_hare', 2.2, 35],
  ['recipe.mat.fuel.charcoal', 2.3, 37],
  ['recipe.food.roast_minnows', 2.4, 38],
  ['recipe.food.cooked_shrimp', 2.5, 40],
  ['recipe.food.shrimp_berry_bowl', 2.7, 43],
  ['recipe.food.roast_perch', 2.7, 43],
  ['recipe.food.mutton_herb_stew', 2.9, 46],
  ['recipe.food.tortoise_herb_soup', 2.9, 46],
  ['recipe.mat.farm.fish_meal', 3.3, 77],
  ['recipe.food.roast_trout', 2.9, 67],
  ['recipe.food.baked_carp', 3.0, 70],
  ['recipe.mat.food.fish_stock', 3.2, 74],
  ['recipe.mat.head.bronze_arrow', 3.4, 27],
  ['recipe.gear.melee.bronze_sword', 3.6, 29],
  ['recipe.gear.armour.bronze_body', 3.7, 30],
  ['recipe.gear.shield.bronze', 3.8, 30],
  ['recipe.mat.bar.bronze', 3.9, 31],
  ['recipe.gear.melee.bronze_dagger', 3.5, 28],
  ['recipe.tool.woodcutting.bronze_axe', 3.6, 29],
  ['recipe.gear.melee.bronze_mace', 3.8, 30],
  ['recipe.ammo.thrown.bronze_knife', 3.5, 28],
  ['recipe.gear.melee.bronze_spear', 3.9, 31],
  ['recipe.tool.mining.bronze_pickaxe', 4.0, 32],
  ['recipe.mat.head.bronze_bolt', 3.6, 29],
  ['recipe.mat.wire.bronze', 3.6, 29],
  ['recipe.ammo.thrown.bronze_javelin', 3.8, 30],
  ['recipe.mat.fitting.bronze_hinge', 3.9, 31],
  ['recipe.mat.fitting.bronze_nail', 4.0, 32],
  ['recipe.mat.fitting.iron', 4.4, 51],
  ['recipe.mat.head.iron_arrow', 4.5, 52],
  ['recipe.gear.melee.iron_sword', 4.6, 53],
  ['recipe.gear.armour.iron_body', 4.8, 56],
  ['recipe.mat.bar.iron', 4.9, 57],
  ['recipe.gear.melee.iron_dagger', 4.4, 51],
  ['recipe.tool.woodcutting.iron_axe', 4.6, 53],
  ['recipe.ammo.thrown.iron_knife', 4.5, 52],
  ['recipe.gear.melee.iron_spear', 4.9, 57],
  ['recipe.tool.mining.iron_pickaxe', 5.0, 58],
  ['recipe.mat.head.iron_bolt', 4.5, 52],
  ['recipe.ammo.thrown.iron_javelin', 4.8, 56],
];

describe('xp and prices', () => {
  it('matches the E1 table anchors and the level cap', () => {
    expect(XP_TABLE[1]).toBe(0);
    expect(XP_TABLE[10]).toBe(13726);
    expect(XP_TABLE[20]).toBe(43272);
    expect(XP_TABLE[22]).toBe(52054);
    expect(XP_TABLE[30]).toBe(102301);
    expect(XP_TABLE[35]).toBe(151166);
    expect(XP_TABLE[39]).toBe(204446);
    expect(XP_TABLE[40]).toBe(220234);
    expect(XP_CAP).toBe(220234);
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(1137)).toBe(1);
    expect(levelForXp(1138)).toBe(2);
    expect(levelForXp(43272)).toBe(20);
    expect(levelForXp(102300)).toBe(29);
    expect(levelForXp(102301)).toBe(30);
    expect(levelForXp(220233)).toBe(39);
    expect(levelForXp(220234)).toBe(40);
  });

  it('uses the t310 skill prices and the node cost by level', () => {
    expect(SKILL_PRICES.slice(0, 7)).toEqual([750, 1036, 1658, 2653, 4245, 6792, 10868]);
    const ratio = 1.3819300421;
    const fromRule = SKILL_PRICES.map((_, index) =>
      index === 0 ? 750 : Math.round(750 * ratio * 1.6 ** (index - 1)),
    );
    expect(SKILL_PRICES).toEqual(fromRule);
    expect(nodeCost(1)).toBe(0);
    expect(nodeCost(10)).toBe(750);
    expect(nodeCost(15)).toBe(1688);
    expect(nodeCost(20)).toBe(3000);
    expect(nodeCost(25)).toBe(4688);
    expect(nodeCost(23)).toBe(3968);
    expect(nodeCost(33)).toBe(8168);
    expect(NODE_BY_ID['mat.wood.pine'].cost).toBe(0);
    expect(NODE_BY_ID['mat.stone.limestone'].cost).toBe(750);
    expect(NODE_BY_ID['mat.fish.perch'].cost).toBe(1688);
    expect(NODE_BY_ID['mat.ore.iron'].cost).toBe(3000);
    expect(NODE_BY_ID['mat.fish.carp'].cost).toBe(4688);
    expect(ITEMS['mat.wood.pine'].sell).toBe(1);
    expect(ITEMS['mat.stone.limestone'].sell).toBe(3);
    expect(ITEMS['mat.fish.trout'].sell).toBe(6);
    expect(ITEMS['mat.ore.iron'].sell).toBe(6);
    expect(ITEMS['food.roast_hare'].sell).toBe(6);
    expect(ITEMS['food.baked_carp'].sell).toBe(12);
    expect(ITEMS['mat.bar.iron'].sell).toBe(20);
    expect(ITEMS['gear.melee.iron_spear'].sell).toBe(69);
    expect(ITEMS['tool.woodcutting.iron_axe'].sell).toBe(39);
    expect(ITEMS['ammo.thrown.iron_knife'].sell).toBe(4);
    expect(ITEMS['mat.meat.hare'].sell).toBe(4);
    const grub = expectedDropValue(ENEMY_BY_ID['wood.grub'].drops);
    expect(grub).toBeCloseTo(10, 5);
    const beetle = ENEMY_BY_ID['meadow.beetle'];
    expect(expectedDropValue(beetle.drops) + expectedCoinValue(beetle)).toBeCloseTo(6.25, 5);
    expect(expectedDropValue(ENEMY_BY_ID['wood.fox'].drops)).toBeCloseTo(6.25, 5);
  });

  it('charges the next purchase and refuses a short balance', () => {
    const state = newGame(0);
    state.coins = 749;
    expect(buySkill(state, 'Fishing')).toBe(false);
    state.coins = 750;
    expect(buySkill(state, 'Fishing')).toBe(true);
    expect(state.coins).toBe(0);
    expect(state.purchaseCount).toBe(1);
    expect(buySkill(state, 'Fishing')).toBe(false);
    state.coins = 1036;
    expect(buySkill(state, 'Cooking')).toBe(true);
    expect(state.purchaseCount).toBe(2);
  });
});

describe('actions', () => {
  it('has the demo content counts', () => {
    expect(NODES.filter((node) => (node.skill === 'Woodcutting' || node.skill === 'Fishing' || node.skill === 'Mining') && node.level <= 25)).toHaveLength(16);
    expect(NODES.filter((node) => node.skill === 'Foraging' && node.level <= 30)).toHaveLength(16);
    expect(NODES.filter((node) => node.skill === 'Exploration' && node.level <= 40)).toHaveLength(2);
    expect(RECIPES.filter((recipe) => recipe.skill === 'Cooking' && recipe.level <= 30 && !recipe.comingLater)).toHaveLength(13);
    expect(RECIPES.filter((recipe) => recipe.skill === 'Smithing' && recipe.level <= 30 && !recipe.id.includes('sickle'))).toHaveLength(28);
    expect(ENEMIES.filter((enemy) => enemy.level <= 14)).toHaveLength(11);
    expect(ENEMIES).toHaveLength(33);
    expect(TABLE).toHaveLength(56);
  });

  it('uses the section 2.1 time and XP for every action', () => {
    for (const [id, seconds, xp] of TABLE) {
      const node = NODE_BY_ID[id];
      const recipe = RECIPE_BY_ID[id];
      const action = node ?? recipe;
      expect(action, id).toBeTruthy();
      expect(action!.seconds).toBe(seconds);
      expect(action!.xp).toBe(xp);
    }
  });

  it('reproduces those times from the Q1-A formula', () => {
    const base: Record<string, number> = { Woodcutting: 2.6, Fishing: 3.2, Mining: 2.9, Cooking: 2.2, Smithing: 3.4 };
    const easy = [57696, 83659];
    const standard = [28848, 41830];
    const listed = new Set(TABLE.map((row) => row[0]));
    const actions = [
      ...NODES.map((node) => ({ id: node.id, skill: node.skill, level: node.level, units: 1 })),
      ...RECIPES.map((recipe) => ({
        id: recipe.id,
        skill: recipe.skill,
        level: recipe.level,
        units: recipe.inputs.reduce((sum, input) => sum + input.qty, 0),
      })),
    ].filter((action) => listed.has(action.id));
    for (const skill of Object.keys(base)) {
      const mine = actions.filter((action) => action.skill === skill).sort((a, b) => a.level - b.level || a.units - b.units || a.id.localeCompare(b.id));
      for (const level of [...new Set(mine.map((action) => action.level))]) {
        const used = new Set<number>();
        for (const action of mine.filter((row) => row.level === level)) {
          let time = Math.round(base[skill] * (1 + 0.015 * (level - 1)) * (1 + 0.05 * (action.units - 1)) * 10) / 10;
          while (used.has(time)) time = Math.round((time + 0.1) * 10) / 10;
          used.add(time);
          const rate = (skill === 'Smithing' ? standard : easy)[level <= 19 ? 0 : 1];
          const xp = Math.round((rate * time) / 3600);
          const found = TABLE.find((row) => row[0] === action.id)!;
          expect(found[1], action.id).toBe(time);
          expect(found[2], action.id).toBe(xp);
        }
      }
    }
  });

  it('applies the exact tool product and leaves other skills alone', () => {
    const state = newGame(0);
    expect(actionSeconds(state, 'mat.wood.pine')).toBeCloseTo(2.6, 10);
    state.bank['tool.woodcutting.bronze_axe'] = 1;
    expect(actionSeconds(state, 'mat.wood.pine')).toBeCloseTo(2.6 * 0.937, 10);
    expect(actionSeconds(state, 'mat.fish.minnow')).toBeCloseTo(3.2, 10);
    expect(actionSeconds(state, 'recipe.mat.fuel.charcoal')).toBeCloseTo(2.3, 10);
    expect(actionSeconds(state, 'recipe.mat.bar.bronze')).toBeCloseTo(3.9, 10);
    state.bank['tool.woodcutting.iron_axe'] = 1;
    expect(actionSeconds(state, 'mat.wood.pine')).toBeCloseTo(2.6 * 0.937 ** 2, 10);
    state.bank['tool.mining.bronze_pickaxe'] = 1;
    expect(actionSeconds(state, 'mat.ore.iron')).toBeCloseTo(3.8 * 0.937, 10);
    state.bank['tool.mining.iron_pickaxe'] = 1;
    expect(actionSeconds(state, 'mat.ore.copper')).toBeCloseTo(2.9 * 0.877969, 8);
  });

  it('runs 100 pine actions at the stated time, then faster with an axe, and stops XP at the cap', () => {
    const state = newGame(0);
    startGather(state, 'mat.wood.pine');
    simulate(state, 100 * 2600);
    expect(state.stats.actions).toBe(100);
    expect(state.bank['mat.wood.pine']).toBe(100);
    expect(state.xp.Woodcutting).toBe(4200);
    state.bank['tool.woodcutting.bronze_axe'] = 1;
    const before = state.stats.actions;
    simulate(state, 100 * 2.6 * 0.937 * 1000);
    expect(state.stats.actions - before).toBe(100);
    expect(state.xp.Woodcutting).toBe(8400);
    state.xp.Woodcutting = XP_CAP;
    const items = state.bank['mat.wood.pine']!;
    simulate(state, 2600);
    expect(state.xp.Woodcutting).toBe(XP_CAP);
    expect(state.bank['mat.wood.pine']).toBe(items + 1);
  });

  it('stops production when inputs run out and keeps the completed outputs', () => {
    const state = newGame(0);
    state.owned.push('Cooking');
    state.xp.Cooking = 0;
    state.bank['mat.meat.hare'] = 3;
    startProduce(state, 'recipe.food.roast_hare');
    simulate(state, HOUR);
    expect(state.stats.actions).toBe(3);
    expect(state.bank['mat.meat.hare']).toBeUndefined();
    expect(state.bank['food.roast_hare']).toBe(3);
    expect(state.xp.Cooking).toBe(105);
    expect(state.activity).toBeNull();
  });

});

describe('player hit chance', () => {
  it('matches the section 5 table for the starting sword and both clamps', () => {
    const acc = 2;
    expect(playerHitChance(1, 1, acc)).toBeCloseTo(0.904, 10);
    expect(playerHitChance(1, 8, acc)).toBeCloseTo(0.82, 10);
    expect(playerHitChance(1, 10, acc)).toBeCloseTo(0.796, 10);
    expect(playerHitChance(1, 12, acc)).toBeCloseTo(0.772, 10);
    expect(playerHitChance(11, 1, acc)).toBe(1);
    expect(playerHitChance(11, 8, acc)).toBeCloseTo(0.94, 10);
    expect(playerHitChance(11, 10, acc)).toBeCloseTo(0.916, 10);
    expect(playerHitChance(11, 12, acc)).toBeCloseTo(0.892, 10);
    expect(playerHitChance(30, 1, acc)).toBe(1);
    expect(playerHitChance(30, 8, acc)).toBe(1);
    expect(playerHitChance(30, 10, acc)).toBe(1);
    expect(playerHitChance(30, 12, acc)).toBe(1);
    expect(playerHitChance(1, 1)).toBeCloseTo(0.88, 10);
    expect(playerHitChance(1, 33)).toBe(0.5);
    expect(playerHitChance(1, 100)).toBe(0.5);
    expect(playerHitChance(1, 1, 100)).toBe(1);
  });

  it('uses the approved Forest fox level', () => {
    expect(ENEMY_BY_ID['meadow.beetle'].level).toBe(5);
    expect(ENEMY_BY_ID['wood.jay'].level).toBe(9);
    expect(ENEMY_BY_ID['wood.poacher'].level).toBe(14);
    expect(ENEMY_BY_ID['wood.fox'].level).toBe(8);
    expect(ENEMY_BY_ID['wood.fox'].hp).toBe(500);
    expect(ENEMY_BY_ID['wood.fox'].maxHit).toBe(30);
    expect(expectedDropValue(ENEMY_BY_ID['wood.fox'].drops)).toBeCloseTo(6.25, 5);
  });

  it('deals no damage and grants no XP on a miss, and still pays 120 when the kill lands', () => {
    let missed = false;
    for (let seed = 1; seed < 80 && !missed; seed++) {
      const state = combatReady(1, seed, 1);
      startCombat(state, 'meadow.hare', 'Strength');
      simulate(state, 2400);
      if (state.stats.playerMisses !== 1) continue;
      expect(state.xp.Strength).toBe(0);
      expect(state.xp.Hitpoints).toBe(0);
      expect(state.combat?.enemyHp).toBe(150);
      expect(state.combat?.hitsLanded).toBe(0);
      expect(state.combat?.swings).toBe(1);
      let guard = 0;
      while (state.stats.kills < 1 && !state.paused && guard++ < 40) simulate(state, 2400);
      expect(state.stats.kills).toBe(1);
      expect(state.stats.playerHits).toBeGreaterThanOrEqual(5);
      expect(state.stats.playerHits).toBeLessThanOrEqual(6);
      expect(state.stats.playerMisses).toBeGreaterThan(0);
      expect(state.xp.Strength).toBe(120);
      expect(state.xp.Hitpoints).toBe(24);
      missed = true;
    }
    expect(missed).toBe(true);
  });
});

describe('combat', () => {
  it('uses the strength hits table, 120 style XP, and 24 Hitpoints XP', () => {
    expect(hitsPerKill(1, 1)).toBe(5);
    expect(hitsPerKill(10, 1)).toBe(5);
    expect(hitsPerKill(11, 1)).toBe(4);
    expect(hitsPerKill(21, 1)).toBe(3);
    expect(hitsPerKill(30, 1)).toBe(3);
    expect(hitsPerKill(19, 10)).toBe(5);
    expect(hitsPerKill(20, 10)).toBe(4);
    expect(hitsPerKill(30, 10)).toBe(3);
    expect(hitsPerKill(21, 12)).toBe(5);
    expect(hitsPerKill(22, 12)).toBe(4);
    expect(hitsPerKill(30, 12)).toBe(4);
    expect(hitsPerKill(1, 1, 2)).toBe(5);
    expect(hitsPerKill(8, 1, 2)).toBe(5);
    expect(hitsPerKill(9, 1, 2)).toBe(4);
    expect(hitsPerKill(19, 1, 2)).toBe(3);
    expect(hitsPerKill(15, 8, 2)).toBe(5);
    expect(hitsPerKill(16, 8, 2)).toBe(4);
    expect(hitsPerKill(26, 8, 2)).toBe(3);
    expect(hitsPerKill(17, 10, 2)).toBe(5);
    expect(hitsPerKill(18, 10, 2)).toBe(4);
    expect(hitsPerKill(28, 10, 2)).toBe(3);
    expect(hitsPerKill(19, 12, 2)).toBe(5);
    expect(hitsPerKill(20, 12, 2)).toBe(4);
    expect(hitsPerKill(30, 12, 2)).toBe(3);
    const state = combatReady(1);
    startCombat(state, 'meadow.hare', 'Strength');
    expect(state.combat?.hitsPerKill).toBe(5);
    simulate(state, 2400);
    const dealt = 150 - (state.combat?.enemyHp ?? 150);
    expect(dealt).toBeGreaterThanOrEqual(29);
    expect(dealt).toBeLessThanOrEqual(32);
    expect(state.xp.Strength).toBeCloseTo((120 * dealt) / 150, 5);
    expect(state.xp.Hitpoints).toBeCloseTo((24 * dealt) / 150, 5);
    let guard = 0;
    while (state.stats.kills < 1 && guard++ < 20) simulate(state, 2400);
    expect(state.stats.kills).toBe(1);
    expect(state.xp.Strength).toBeCloseTo(120, 5);
    expect(state.xp.Hitpoints).toBeCloseTo(24, 5);
  });

  it('shortens the kill when Strength is 21 and keeps XP at 120', () => {
    const state = combatReady(21);
    startCombat(state, 'meadow.hare', 'Strength');
    expect(state.combat?.hitsPerKill).toBe(3);
    let guard = 0;
    while (state.stats.kills < 1 && guard++ < 20) simulate(state, 2400);
    expect(state.stats.kills).toBe(1);
    expect(state.xp.Strength).toBeCloseTo(XP_TABLE[21] + 120, 5);
    expect(state.xp.Hitpoints).toBe(24);
  });

  it('pauses on a killing blow before eating, and auto-eats only at or under half', () => {
    let seed = 1;
    for (; seed < 40; seed++) {
      const trial = combatReady(1, seed);
      trial.hp = 1;
      trial.bank['food.roast_hare'] = 5;
      setFood(trial, 'food.roast_hare');
      startCombat(trial, 'meadow.hare', 'Strength');
      simulate(trial, 1200);
      if (trial.paused) {
        expect(trial.hp).toBe(0);
        expect(trial.bank['food.roast_hare']).toBe(5);
        expect(trial.stats.kills).toBe(0);
        expect(trial.stats.pauses).toBe(1);
        expect(trial.stats.pauseAtKill).toEqual([0]);
        break;
      }
    }
    expect(seed).toBeLessThan(40);

    let ate = false;
    for (let s = 1; s < 80 && !ate; s++) {
      const trial = combatReady(1, s);
      trial.hp = 70;
      trial.bank['food.roast_hare'] = 2;
      setFood(trial, 'food.roast_hare');
      startCombat(trial, 'meadow.hare', 'Strength');
      simulate(trial, 1200);
      if (trial.stats.foodEaten === 1) {
        expect(trial.hp === 109 || trial.hp === 110).toBe(true);
        expect(trial.paused).toBe(false);
        expect(trial.bank['food.roast_hare']).toBe(1);
        ate = true;
      }
    }
    expect(ate).toBe(true);

    let capped = false;
    for (let s = 1; s < 80 && !capped; s++) {
      const trial = combatReady(1, s);
      trial.hp = 70;
      trial.bank['food.baked_carp'] = 1;
      setFood(trial, 'food.baked_carp');
      startCombat(trial, 'meadow.hare', 'Strength');
      simulate(trial, 1200);
      if (trial.stats.foodEaten === 1) {
        expect(trial.hp).toBe(maxHp(trial));
        expect(trial.hp).toBe(120);
        capped = true;
      }
    }
    expect(capped).toBe(true);
  });

  it('keeps finished loot and partial XP, and resumes onto a fresh enemy', () => {
    let found = false;
    for (let seed = 1; seed < 60 && !found; seed++) {
      const state = combatReady(1, seed);
      state.hp = 1;
      startCombat(state, 'meadow.hare', 'Strength');
      simulate(state, 1200);
      if (!state.paused) continue;
      const xp = state.xp.Strength ?? 0;
      expect(xp).toBe(0);
      resumeCombat(state);
      expect(state.paused).toBe(false);
      expect(state.hp).toBe(0);
      expect(state.combat?.hitsLanded).toBe(0);
      expect(state.combat?.enemyHp).toBe(150);
      found = true;
    }
    expect(found).toBe(true);
    expect(hitChance(1, 1)).toBeCloseTo(0.4, 10);
    expect(hitChance(12, 1)).toBeCloseTo(0.73, 10);
    expect(playerMaxHp(1)).toBe(120);
    expect(playerMaxHp(7)).toBe(240);
    expect(playerMaxHp(23)).toBe(560);
    expect(ENEMY_BY_ID['meadow.hare'].hp).toBe(150);
    expect(ENEMY_BY_ID['wood.poacher'].hp).toBe(800);
    expect(ENEMY_BY_ID['wood.poacher'].maxHit).toBe(40);
  });

  it('pays the poacher 3-9 and lands loot near the catalogue value', () => {
    const kills = 1000;
    const lootEv = expectedDropValue(ENEMY_BY_ID['wood.poacher'].drops);
    expect(lootEv).toBeCloseTo(9.5, 5);
    expect(expectedCoinValue(ENEMY_BY_ID['wood.poacher'])).toBe(6);
    const beetle = ENEMY_BY_ID['meadow.beetle'];
    expect(expectedDropValue(beetle.drops) + expectedCoinValue(beetle)).toBeCloseTo(6.25, 5);
    const ratios: number[] = [];
    for (let seed = 1; seed <= 5; seed++) {
      const focused = combatReady(30, seed);
      focused.xp.Defence = XP_TABLE[30];
      focused.xp.Hitpoints = XP_TABLE[30];
      focused.hp = playerMaxHp(30);
      focused.enemyKills['wood.poacher'] = 1;
      startCombat(focused, 'wood.poacher', 'Attack');
      let guard = 0;
      while (focused.stats.kills < kills && !focused.paused && guard++ < kills + 5) {
        simulate(focused, 6 * 2400 + 3000);
      }
      expect(focused.paused).toBe(false);
      expect(focused.stats.kills).toBeGreaterThanOrEqual(kills);
      if (seed === 1) {
        const mean = focused.stats.coinsFromKills / focused.stats.kills;
        expect(mean).toBeGreaterThan(5.7);
        expect(mean).toBeLessThan(6.3);
      }
      ratios.push(focused.stats.lootValue / kills / lootEv);
    }
    const meanRatio = ratios.reduce((sum, ratio) => sum + ratio, 0) / ratios.length;
    expect(meanRatio).toBeGreaterThan(0.9);
    expect(meanRatio).toBeLessThan(1.1);
  });
});

describe('save, offline, shop', () => {
  it('round-trips every saved field', () => {
    const state = newGame(1_000);
    state.coins = 1234;
    state.xp.Woodcutting = 5000;
    state.owned.push('Mining', 'Hitpoints');
    state.xp.Mining = 10;
    state.xp.Hitpoints = 4.8;
    state.purchaseCount = 1;
    state.nodes.push('mat.ore.iron');
    state.bank['mat.wood.pine'] = 12;
    state.bank['tool.mining.bronze_pickaxe'] = 1;
    state.bank['gear.armour.bronze_body'] = 1;
    state.bank['gear.shield.bronze'] = 1;
    state.equipped.body = 'gear.armour.bronze_body';
    state.equipped.shield = 'gear.shield.bronze';
    state.activity = { kind: 'gather', nodeId: 'mat.wood.pine' };
    state.progressMs = 1200;
    state.hp = 9;
    state.paused = false;
    state.foodSlot = null;
    state.shop['mat.meat.hare'] = { bought: 4, windowStart: 50 };
    state.lastCredited = 1_000;
    state.rngState = 99;
    state.regenMs = 2500;
    state.stats.kills = 3;
    state.stats.lootValue = 8;
    const copy = deserialize(serialize(state));
    expect(copy).toEqual(state);
  });

  it('starts a new game from a corrupt save and does not overwrite a readable one', () => {
    const storage = new Mem();
    const good = newGame(0);
    good.coins = 444;
    good.xp.Woodcutting = 80;
    writeSave(storage, good);
    const readable = storage.getItem(SAVE_KEY)!;
    storage.setItem(SAVE_KEY, '{not json');
    const corrupt = loadAndCredit(storage, 5_000);
    expect(corrupt.status).toBe('corrupt');
    expect(corrupt.state.coins).toBe(0);
    expect(corrupt.state.xp.Woodcutting).toBe(0);
    expect(storage.getItem(SAVE_KEY)).toBe('{not json');
    expect(storage.getItem(UNREADABLE_SAVE_KEY)).toBe('{not json');
    storage.setItem(SAVE_KEY, readable);
    storage.map.delete(UNREADABLE_SAVE_KEY);
    const again = loadAndCredit(storage, 5_000);
    expect(again.status).toBe('ok');
    expect(again.state.coins).toBe(444);
    expect(deserialize(storage.getItem(SAVE_KEY)!)?.xp.Woodcutting).toBeGreaterThan(0);
    expect(importSave('nope')).toBeNull();
    expect(importSave(readable)?.coins).toBe(444);
  });

  it('loads a pre-change save without refunds and sells at the new prices', () => {
    const raw = JSON.stringify({
      saveFormat: 1,
      coins: 40,
      xp: { Woodcutting: 0, Mining: 13726 },
      owned: ['Woodcutting', 'Mining'],
      purchaseCount: 1,
      nodes: ['mat.stone.limestone', 'mat.wood.maple'],
      bank: { 'mat.tree.resin': 2, 'gear.melee.bronze_sword': 1 },
      equipped: { weapon: 'gear.melee.bronze_sword', body: null, shield: null },
      activity: { kind: 'gather', nodeId: 'mat.stone.limestone' },
      progressMs: 0,
      hp: 12,
      paused: false,
      combat: null,
      foodSlot: null,
      shop: {},
      lastCredited: 0,
      rngState: 1,
      regenMs: 0,
      stats: { actions: 0, kills: 0, pauses: 0, foodEaten: 0, coinsFromKills: 0, coinsFromSales: 0, lootValue: 0, killsByEnemy: {}, pauseAtKill: [], playerSwings: 0, playerHits: 0, playerMisses: 0, enemyHits: 0 },
    });
    const loaded = deserialize(raw);
    expect(loaded).not.toBeNull();
    expect(loaded!.nodes).toEqual(['mat.stone.limestone', 'mat.wood.maple']);
    expect(loaded!.owned).toContain('Mining');
    expect(loaded!.saveFormat).toBe(4);
    expect(loaded!.mastery).toEqual({});
    expect(loaded!.enemyMastery).toEqual({});
    expect(loaded!.coins).toBe(40);
    expect(sell(loaded!, 'mat.tree.resin', 1)).toBe(true);
    expect(loaded!.coins).toBe(43);
    expect(loaded!.bank['mat.tree.resin']).toBe(1);
    loaded!.coins = 750;
    expect(buyNode(loaded!, 'mat.fish.river_shrimp')).toBe(false);
    loaded!.owned.push('Fishing');
    loaded!.xp.Fishing = XP_TABLE[10];
    expect(buyNode(loaded!, 'mat.fish.river_shrimp')).toBe(true);
    expect(loaded!.coins).toBe(0);
  });

  it('credits 8h of a 30h gap, nothing when the clock runs backwards, and never twice', () => {
    const state = newGame(0);
    startGather(state, 'mat.wood.pine');
    const now = 30 * HOUR;
    const report = creditOffline(state, now);
    expect(report.capped).toBe(true);
    expect(report.creditedMs).toBe(8 * HOUR);
    expect(report.awayMs).toBe(30 * HOUR);
    let mxp = 0;
    let left = 8 * HOUR;
    let expectedActions = 0;
    while (left > 0) {
      const duration = masteryLevel(mxp) >= 20 ? 2600 * 0.95 : 2600;
      if (left + 1e-6 < duration) break;
      left -= duration;
      expectedActions += 1;
      mxp += 26;
    }
    expect(expectedActions).toBe(11605);
    // The loop above is the old model: no Momentum and no mastery-60 speed step. It is now a floor.
    expect(report.actions).toBeGreaterThan(expectedActions);
    expect(report.actions).toBe(12_858);
    expect(masteryLevel(state.mastery['mat.wood.pine'] ?? 0)).toBe(67);
    expect(state.bank['mat.wood.pine']).toBeGreaterThanOrEqual(report.actions);
    expect(state.xp.Woodcutting).toBeLessThan(XP_CAP);
    expect(state.lastCredited).toBe(now);
    expect(report.stopped).toBe('window');
    expect(report.activity).toContain('Pine');
    const cappedHtml = reportHtml(report);
    expect(cappedHtml).toContain('<dt>Away</dt><dd>30 h 0 min</dd>');
    expect(cappedHtml).toContain('<dt>Credited</dt><dd>8 h 0 min (8h cut)</dd>');
    expect(cappedHtml).toContain('Ran the full credited window. Time past 8h was cut.');
    const again = creditOffline(state, now);
    expect(again.creditedMs).toBe(0);
    expect(again.actions).toBe(0);
    const xp = state.xp.Woodcutting;
    state.lastCredited = now + 10_000;
    const back = creditOffline(state, now);
    expect(back.backwards).toBe(true);
    expect(back.creditedMs).toBe(0);
    expect(state.xp.Woodcutting).toBe(xp);
    expect(state.lastCredited).toBe(now);
    // The reset moves the last-credited time to now, so the next forward window is credited.
    const after = creditOffline(state, now + 30_000);
    expect(after.creditedMs).toBe(30_000);
    expect(after.actions).toBeLessThan(20);
  });

  it('credits a 299s absence without the away summary and shows the summary at 300s', () => {
    const short = newGame(0);
    startGather(short, 'mat.wood.pine');
    const shortXp = short.xp.Woodcutting ?? 0;
    const shortBank = short.bank['mat.wood.pine'] ?? 0;
    const shortReport = creditOffline(short, 299_000);
    expect(shortReport.awayMs).toBe(299_000);
    expect(shortReport.creditedMs).toBe(299_000);
    expect(shortReport.actions).toBeGreaterThan(0);
    expect(short.xp.Woodcutting ?? 0).toBeGreaterThan(shortXp);
    expect(short.bank['mat.wood.pine'] ?? 0).toBeGreaterThan(shortBank);
    expect(showOfflineSummary(shortReport.awayMs)).toBe(false);

    const full = newGame(0);
    startGather(full, 'mat.wood.pine');
    const fullXp = full.xp.Woodcutting ?? 0;
    const fullReport = creditOffline(full, 300_000);
    expect(fullReport.awayMs).toBe(300_000);
    expect(fullReport.creditedMs).toBe(300_000);
    expect(full.xp.Woodcutting ?? 0).toBeGreaterThan(fullXp);
    expect(showOfflineSummary(fullReport.awayMs)).toBe(true);
    expect(reportHtml(fullReport)).toContain('<dt>Away</dt><dd>5 min</dd>');
  });

  it('writes the away time in whole hours and minutes, rounded down', () => {
    const html = (awayMs: number) => reportHtml({
      awayMs,
      creditedMs: awayMs,
      capped: false,
      backwards: false,
      activity: 'Woodcutting',
      actions: 0,
      kills: 0,
      xpGained: {},
      levelsBefore: {},
      levelsAfter: {},
      itemsGained: {},
      itemsConsumed: {},
      coinsGained: 0,
      foodEaten: 0,
      stopped: 'window',
      masteryLevels: [],
      perksUnlocked: [],
    });
    expect(html(300_000)).toContain('<dt>Away</dt><dd>5 min</dd>');
    expect(html(3_599_000)).toContain('<dt>Away</dt><dd>59 min</dd>');
    expect(html(3_600_000)).toContain('<dt>Away</dt><dd>1 h 0 min</dd>');
    expect(html(4_980_000)).toContain('<dt>Away</dt><dd>1 h 23 min</dd>');
  });

  it('restocks each shop meat 24h after that meat\'s counter starts', () => {
    const state = newGame(0);
    state.coins = 48 * 26;
    const start = 1_000_000;
    for (let i = 0; i < 25; i++) expect(buyShop(state, 'mat.meat.hare', start)).toBe(true);
    expect(buyShop(state, 'mat.meat.hare', start + 1000)).toBe(false);
    expect(shopStock(state, 'mat.meat.hare', start + 24 * HOUR - 1)).toBe(0);
    expect(shopStock(state, 'mat.meat.mutton', start)).toBe(25);
    expect(buyShop(state, 'mat.meat.hare', start + 24 * HOUR)).toBe(true);
    expect(state.shop['mat.meat.hare'].bought).toBe(1);
    expect(state.shop['mat.meat.hare'].windowStart).toBe(start + 24 * HOUR);
    expect(state.bank['mat.meat.hare']).toBe(26);
    expect(sell(state, 'mat.meat.hare', 1)).toBe(true);
    expect(state.coins).toBeGreaterThan(0);
  });

  it('blocks a second tab while the lock is fresh', () => {
    expect(tabLockDecision(null, 'a', 1000, 4000)).toBe('primary');
    expect(tabLockDecision({ id: 'a', beat: 1000 }, 'a', 2000, 4000)).toBe('primary');
    expect(tabLockDecision({ id: 'b', beat: 1000 }, 'a', 2000, 4000)).toBe('blocked');
    expect(tabLockDecision({ id: 'b', beat: 1000 }, 'a', 5000, 4000)).toBe('primary');
  });
});

function combatReady(strengthLevel: number, seed = 1, attackLevel = 30) {
  const state = newGame(0, seed);
  state.owned.push('Strength', 'Attack', 'Defence', 'Hitpoints');
  state.xp.Strength = XP_TABLE[strengthLevel];
  state.xp.Attack = XP_TABLE[attackLevel];
  state.xp.Defence = 0;
  state.xp.Hitpoints = 0;
  state.hp = playerMaxHp(1);
  state.enemyKills['meadow.beetle'] = 1;
  return state;
}

describe('approved combat details', () => {
  it('attacks once per swing, including misses, and not during the pause', () => {
    const state = combatReady(1, 1, 1);
    startCombat(state, 'meadow.beetle', 'Strength');
    let guard = 0;
    while (state.combat?.phase === 'fight' && !state.paused && guard++ < 40) simulate(state, 2400);
    expect(state.combat?.phase).toBe('pause');
    expect(state.combat?.swings).toBeGreaterThanOrEqual(5);
    expect(state.combat?.enemyAttacks).toBe(state.combat?.swings);
    const attacks = state.combat?.enemyAttacks;
    simulate(state, 2000);
    expect(state.combat?.phase).toBe('pause');
    expect(state.combat?.enemyAttacks).toBe(attacks);
  });

  it('lands every swing at Attack 30 and kills in five or six hits', () => {
    const state = combatReady(1, 1, 30);
    startCombat(state, 'meadow.beetle', 'Strength');
    const step = stepCompletion(state);
    expect(step.type).toBe('kill');
    expect(state.stats.playerMisses).toBe(0);
    expect(state.stats.playerHits).toBeGreaterThanOrEqual(5);
    expect(state.stats.playerHits).toBeLessThanOrEqual(6);
    expect(state.stats.playerSwings).toBe(state.stats.playerHits);
    expect(step.ms).toBe(state.stats.playerHits * 2400 + 3000);
  });

  it('measures hit rates within 0.03 and the Attack 1 kill cycle within 3%', () => {
    const cases: [number, string, number][] = [
      [1, 'meadow.hare', 0.904],
      [1, 'wood.fox', 0.82],
      [1, 'wood.jay', 0.808],
      [1, 'wood.poacher', 0.748],
      [30, 'meadow.hare', 1],
      [30, 'wood.fox', 1],
      [30, 'wood.poacher', 1],
    ];
    for (const [attack, enemyId, expected] of cases) {
      const state = combatReady(1, 5, attack);
      state.xp.Defence = XP_TABLE[30];
      state.xp.Hitpoints = XP_TABLE[30];
      state.hp = 70;
      if (enemyId.startsWith('wood.') && enemyId !== 'wood.fox') state.enemyKills['wood.poacher'] = 1;
      startCombat(state, enemyId, 'Strength');
      let guard = 0;
      while (state.stats.playerSwings < 1000 && !state.paused && guard++ < 6000) simulate(state, 2400);
      const rate = state.stats.playerHits / state.stats.playerSwings;
      expect(Math.abs(rate - expected), `${attack} ${enemyId}`).toBeLessThanOrEqual(0.03);
      if (expected === 1) expect(state.stats.playerMisses).toBe(0);
    }
    const timed = combatReady(1, 9, 1);
    timed.xp.Defence = XP_TABLE[30];
    timed.xp.Hitpoints = XP_TABLE[30];
    timed.hp = playerMaxHp(30);
    startCombat(timed, 'meadow.hare', 'Defence');
    let total = 0;
    for (let i = 0; i < 200; i++) {
      const step = stepCompletion(timed);
      expect(step.type).toBe('kill');
      total += step.ms;
    }
    const mean = total / 200 / 1000;
    expect(mean).toBeGreaterThan(17.32 * 0.97);
    expect(mean).toBeLessThan(17.32 * 1.03);
  });

  it('refuses to fight without a weapon and keeps landed XP when you switch away', () => {
    const state = combatReady(1, 2, 30);
    unequip(state, 'weapon');
    expect(startCombat(state, 'meadow.hare', 'Strength')).toBe(false);
    state.equipped.weapon = 'gear.melee.bronze_sword';
    startCombat(state, 'meadow.hare', 'Strength');
    simulate(state, 2400);
    const kept = state.xp.Strength ?? 0;
    expect(kept).toBeGreaterThan(0);
    const bank = { ...state.bank };
    startGather(state, 'mat.wood.pine');
    expect(state.activity?.kind).toBe('gather');
    expect(state.xp.Strength).toBe(kept);
    expect(state.stats.kills).toBe(0);
    expect(state.bank).toEqual(bank);
  });

  it('refuses a paid node below its level and takes no coins', () => {
    const state = newGame(0);
    state.owned.push('Fishing');
    state.xp.Fishing = XP_TABLE[9];
    state.coins = 1500;
    expect(buyNode(state, 'mat.fish.river_shrimp')).toBe(false);
    expect(state.coins).toBe(1500);
    expect(state.nodes).not.toContain('mat.fish.river_shrimp');
    state.xp.Fishing = XP_TABLE[10];
    expect(buyNode(state, 'mat.fish.river_shrimp')).toBe(true);
    expect(state.coins).toBe(750);
  });
});

describe('node price helper', () => {
  it('refuses a node below its level and charges that level\'s price once', () => {
    const state = newGame(0);
    state.coins = 5000;
    expect(buyNode(state, 'mat.wood.maple')).toBe(false);
    state.xp.Woodcutting = XP_TABLE[10];
    expect(buyNode(state, 'mat.wood.maple')).toBe(true);
    expect(state.coins).toBe(4250);
    expect(buyNode(state, 'mat.wood.oak')).toBe(false);
    expect(NODE_BY_ID['mat.wood.pine'].cost).toBe(0);
    expect(NODE_BY_ID['mat.ore.iron'].cost).toBe(3000);
  });
});

describe('open-tab clock and catch-up display', () => {
  it('resets a backwards clock and then keeps gathering', () => {
    const state = newGame(1_000_000);
    startGather(state, 'mat.wood.pine');
    const actions = state.stats.actions;
    const rewound = advanceOpenTab(state, 1_000_000 - 3_600_000, 5_000);
    expect(rewound?.backwards).toBe(true);
    expect(rewound?.creditedMs).toBe(0);
    expect(state.lastCredited).toBe(1_000_000 - 3_600_000);
    expect(state.stats.actions).toBe(actions);
    advanceOpenTab(state, state.lastCredited + 12_000, 5_000);
    expect(state.stats.actions).toBeGreaterThan(actions);
    expect(state.bank['mat.wood.pine']).toBe(state.stats.actions);
  });

  it('shows catch-up XP rounded down', () => {
    const html = reportHtml({
      awayMs: 60_000,
      creditedMs: 60_000,
      capped: false,
      backwards: false,
      activity: 'Combat · Thorn beetle',
      actions: 0,
      kills: 1,
      xpGained: { Strength: 48, Hitpoints: 9.6 },
      levelsBefore: { Strength: 1, Hitpoints: 1 },
      levelsAfter: { Strength: 1, Hitpoints: 1 },
      itemsGained: {},
      itemsConsumed: {},
      coinsGained: 0,
      foodEaten: 0,
      stopped: 'window',
      masteryLevels: [],
      perksUnlocked: [],
    });
    expect(html).toContain('Strength 48, Hitpoints 9');
    expect(html).not.toContain('9.6');
  });
});

describe('gear stats', () => {
  it('uses the option-B stats and the armour recipes already in the catalogue', () => {
    const stats: Record<string, [number, number, number]> = {
      'gear.melee.bronze_sword': [2, 2, 0],
      'gear.melee.bronze_dagger': [5, 0, 0],
      'gear.melee.bronze_mace': [0, 5, 0],
      'gear.melee.bronze_spear': [3, 3, 0],
      'gear.melee.iron_sword': [6, 6, 0],
      'gear.melee.iron_dagger': [10, 0, 0],
      'gear.melee.iron_spear': [7, 7, 0],
      'gear.armour.bronze_body': [0, 0, 3],
      'gear.shield.bronze': [0, 0, 2],
      'gear.armour.iron_body': [0, 0, 6],
    };
    for (const [id, [acc, pow, grd]] of Object.entries(stats)) {
      expect(ITEMS[id].acc, id).toBe(acc);
      expect(ITEMS[id].pow, id).toBe(pow);
      expect(ITEMS[id].grd, id).toBe(grd);
    }
    expect(RECIPE_BY_ID['recipe.gear.armour.bronze_body'].inputs).toEqual([{ id: 'mat.bar.bronze', qty: 3 }]);
    expect(RECIPE_BY_ID['recipe.gear.shield.bronze'].inputs).toEqual([
      { id: 'mat.bar.bronze', qty: 2 },
      { id: 'mat.wood.pine', qty: 1 },
    ]);
    expect(RECIPE_BY_ID['recipe.gear.armour.iron_body'].inputs).toEqual([{ id: 'mat.bar.iron', qty: 3 }]);
    expect(RECIPE_BY_ID['recipe.gear.melee.iron_spear'].level).toBe(22);
    expect(hitChance(1, 1)).toBeCloseTo(0.4, 10);
    expect(hitChance(8, 1)).toBeCloseTo(0.61, 10);
    expect(hitChance(10, 1)).toBeCloseTo(0.67, 10);
    expect(hitChance(12, 1)).toBeCloseTo(0.73, 10);
    expect(hitChance(1, 1, 5)).toBeCloseTo(0.25, 10);
    expect(hitChance(8, 1, 5)).toBeCloseTo(0.46, 10);
    expect(hitChance(10, 1, 5)).toBeCloseTo(0.52, 10);
    expect(hitChance(12, 1, 5)).toBeCloseTo(0.58, 10);
    expect(hitChance(1, 1, 8)).toBeCloseTo(0.16, 10);
    expect(hitChance(8, 1, 8)).toBeCloseTo(0.37, 10);
    expect(hitChance(10, 1, 8)).toBeCloseTo(0.43, 10);
    expect(hitChance(12, 1, 8)).toBeCloseTo(0.49, 10);
  });

  it('adds Accuracy, Power and Guard only from gear that is equipped', () => {
    const sword = combatReady(9, 1, 30);
    startCombat(sword, 'meadow.hare', 'Strength');
    expect(sword.combat?.hitsPerKill).toBe(4);
    simulate(sword, 2400);
    expect(sword.stats.playerMisses).toBe(0);
    expect(150 - (sword.combat?.enemyHp ?? 0)).toBeGreaterThanOrEqual(36);
    expect(150 - (sword.combat?.enemyHp ?? 0)).toBeLessThanOrEqual(40);

    const plain = combatReady(9, 1, 30);
    plain.bank['gear.melee.bronze_dagger'] = 1;
    expect(equip(plain, 'gear.melee.bronze_dagger')).toBe(true);
    startCombat(plain, 'meadow.hare', 'Strength');
    expect(plain.combat?.hitsPerKill).toBe(5);
    simulate(plain, 2400);
    expect(150 - (plain.combat?.enemyHp ?? 0)).toBeGreaterThanOrEqual(29);
    expect(150 - (plain.combat?.enemyHp ?? 0)).toBeLessThanOrEqual(32);
    expect(plain.stats.playerMisses).toBe(0);

    const guarded = combatReady(1, 4, 30);
    guarded.xp.Defence = 0;
    guarded.xp.Hitpoints = XP_TABLE[30];
    guarded.hp = playerMaxHp(30);
    guarded.bank['gear.armour.bronze_body'] = 1;
    guarded.bank['gear.shield.bronze'] = 1;
    equip(guarded, 'gear.armour.bronze_body');
    equip(guarded, 'gear.shield.bronze');
    startCombat(guarded, 'meadow.hare', 'Attack');
    let guard = 0;
    while (guarded.stats.playerSwings < 400 && !guarded.paused && guard++ < 500) simulate(guarded, 2400);
    const attacks = guarded.stats.playerSwings;
    expect(attacks).toBeGreaterThan(300);
    const rate = guarded.stats.enemyHits / attacks;
    expect(rate).toBeGreaterThan(0.18);
    expect(rate).toBeLessThan(0.32);

    const open = combatReady(1, 4, 30);
    open.xp.Hitpoints = XP_TABLE[30];
    open.hp = playerMaxHp(30);
    startCombat(open, 'meadow.hare', 'Attack');
    guard = 0;
    while (open.stats.playerSwings < attacks && guard++ < 500) simulate(open, 2400);
    const openRate = open.stats.enemyHits / open.stats.playerSwings;
    expect(openRate).toBeGreaterThan(0.33);
    expect(openRate).toBeLessThan(0.47);
    expect(openRate).toBeGreaterThan(rate);
  });

  it('equips and unequips the three slots, and does not equip crafted gear or tools', () => {
    const state = newGame(0);
    state.owned.push('Smithing');
    state.xp.Smithing = 0;
    state.bank['mat.bar.bronze'] = 5;
    state.bank['mat.wood.pine'] = 1;
    startProduce(state, 'recipe.gear.armour.bronze_body');
    simulate(state, 3700);
    expect(state.bank['gear.armour.bronze_body']).toBe(1);
    expect(state.equipped.body).toBeNull();
    expect(state.equipped.weapon).toBe(STARTER_WEAPON);
    state.bank['gear.shield.bronze'] = 1;
    state.bank['tool.woodcutting.bronze_axe'] = 1;
    expect(equip(state, 'tool.woodcutting.bronze_axe')).toBe(false);
    expect(equip(state, 'gear.armour.bronze_body')).toBe(true);
    expect(equip(state, 'gear.shield.bronze')).toBe(true);
    expect(state.equipped).toEqual({
      weapon: STARTER_WEAPON,
      body: 'gear.armour.bronze_body',
      shield: 'gear.shield.bronze',
    });
    unequip(state, 'shield');
    expect(state.equipped.shield).toBeNull();
    expect(state.activity).toBeNull();
    state.owned.push('Strength', 'Hitpoints');
    state.xp.Strength = 0;
    state.xp.Hitpoints = 0;
    state.xp.Attack = XP_TABLE[30];
    startCombat(state, 'meadow.hare', 'Strength');
    simulate(state, 2400);
    const kept = state.xp.Strength ?? 0;
    expect(kept).toBeGreaterThan(0);
    unequip(state, 'weapon');
    expect(state.activity).toBeNull();
    expect(state.stats.kills).toBe(0);
    expect(state.xp.Strength).toBe(kept);
    state.equipped.weapon = STARTER_WEAPON;
    startCombat(state, 'meadow.hare', 'Strength');
    sell(state, STARTER_WEAPON, 1);
    expect(state.equipped.weapon).toBeNull();
    expect(state.activity).toBeNull();
    expect(state.stats.kills).toBe(0);
  });

  it('loads an old save that has no body or shield, then credits offline combat with the restored gear', () => {
    const current = newGame(1_000);
    const raw = JSON.parse(serialize(current)) as { equipped: Record<string, unknown> };
    raw.equipped = { weapon: STARTER_WEAPON };
    const migrated = deserialize(JSON.stringify(raw));
    expect(migrated?.equipped).toEqual({ weapon: STARTER_WEAPON, body: null, shield: null });

    const fighting = combatReady(1, 2, 1);
    fighting.bank['gear.melee.iron_dagger'] = 1;
    equip(fighting, 'gear.melee.iron_dagger');
    fighting.bank['gear.armour.iron_body'] = 1;
    fighting.bank['gear.shield.bronze'] = 1;
    equip(fighting, 'gear.armour.iron_body');
    equip(fighting, 'gear.shield.bronze');
    const saved = deserialize(serialize(fighting));
    expect(saved?.equipped).toEqual({
      weapon: 'gear.melee.iron_dagger',
      body: 'gear.armour.iron_body',
      shield: 'gear.shield.bronze',
    });
    startCombat(saved!, 'meadow.hare', 'Defence');
    saved!.lastCredited = 0;
    const report = creditOffline(saved!, 180_000);
    expect(report.kills).toBeGreaterThan(0);
    expect(saved!.stats.playerMisses).toBe(0);
    expect(saved!.equipped.weapon).toBe('gear.melee.iron_dagger');
    expect(saved!.stats.playerSwings).toBeGreaterThan(20);
    expect(saved!.stats.enemyHits / saved!.stats.playerSwings).toBeLessThan(0.35);
  });
});

describe('switching enemy', () => {
  const combatView = (selected: string): View => ({
    tab: 'combat',
    skill: 'Woodcutting',
    filter: 'all',
    selected,
    area: 'Meadow verge',
    style: 'Strength',
    message: '',
  });

  it('gives the newly selected enemy its own full HP, and a saved switch does not restore the old HP', () => {
    const state = combatReady(30, 1, 30);
    startCombat(state, 'meadow.beetle', 'Strength');
    simulate(state, 2400);
    const left = state.combat?.enemyHp ?? 0;
    expect(left).toBeGreaterThanOrEqual(227);
    expect(left).toBeLessThanOrEqual(239);
    const shown = mainHtml(state, combatView('meadow.hare'), 0);
    expect(shown).toContain('Burrowing hare');
    expect(shown).toContain('Lv 1</em> 150/150');
    expect(shown).not.toContain(`${Math.ceil(left)}/150`);

    expect(startCombat(state, 'meadow.hare', 'Strength')).toBe(true);
    expect(state.activity).toMatchObject({ kind: 'combat', enemyId: 'meadow.hare' });
    expect(state.combat?.enemyHp).toBe(150);
    expect(state.combat?.enemyMaxHp).toBe(150);
    const loaded = deserialize(serialize(state));
    expect(loaded?.combat?.enemyHp).toBe(150);
    expect(loaded?.combat?.enemyMaxHp).toBe(150);
    loaded!.lastCredited = 0;
    creditOffline(loaded!, 1000);
    expect(loaded?.activity).toMatchObject({ kind: 'combat', enemyId: 'meadow.hare' });
    expect(loaded?.combat?.enemyHp).toBe(150);
    expect(loaded?.combat?.enemyMaxHp).toBe(150);
    const after = mainHtml(loaded!, combatView('meadow.hare'), 0);
    expect(after).toContain('Lv 1</em> 150/150');
  });
});

describe('activity bar and Activity tab', () => {
  it('uses the running action icon, including Mining limestone and Fishing', () => {
    const idle = newGame(0);
    expect(activityHtml(idle)).toContain('stroke="#9aa0b0"');
    expect(activityHtml(idle)).not.toContain('fill="#8a5a2b"');

    const mining = newGame(0);
    mining.owned.push('Mining');
    mining.xp.Mining = XP_TABLE[10];
    mining.nodes.push('mat.stone.limestone');
    startGather(mining, 'mat.stone.limestone');
    const miningBar = activityHtml(mining);
    expect(miningBar).toContain('Mining · Limestone');
    expect(miningBar).toContain('fill="#8d8478"');
    expect(miningBar).not.toContain('fill="#8a5a2b"');

    const fishing = newGame(0);
    fishing.owned.push('Fishing');
    fishing.xp.Fishing = 0;
    startGather(fishing, 'mat.fish.minnow');
    const fishingBar = activityHtml(fishing);
    expect(fishingBar).toContain('fill="#5aa0c8"');
    expect(fishingBar).not.toContain('fill="#8a5a2b"');

    const fight = newGame(0);
    fight.owned.push('Strength', 'Hitpoints');
    fight.xp.Strength = 0;
    fight.xp.Hitpoints = 0;
    startCombat(fight, 'meadow.hare', 'Strength');
    expect(activityHtml(fight)).toContain('M28 6');
  });

  it('opens the running skill after a reload, and Woodcutting only when idle', () => {
    const mining = newGame(0);
    mining.owned.push('Mining');
    mining.xp.Mining = XP_TABLE[10];
    mining.nodes.push('mat.stone.limestone');
    startGather(mining, 'mat.stone.limestone');
    expect(activityDestination(mining, 'Woodcutting')).toEqual({ tab: 'skill', skill: 'Mining' });

    const idle = newGame(0);
    expect(activityDestination(idle, null)).toEqual({ tab: 'skill', skill: 'Woodcutting' });
    expect(activityDestination(idle, 'Fishing')).toEqual({ tab: 'skill', skill: 'Fishing' });

    const fight = newGame(0);
    fight.owned.push('Strength', 'Hitpoints');
    fight.xp.Strength = 0;
    fight.xp.Hitpoints = 0;
    fight.enemyKills['meadow.beetle'] = 1;
    startCombat(fight, 'wood.fox', 'Strength');
    expect(activityDestination(fight, 'Woodcutting')).toEqual({
      tab: 'combat',
      skill: 'Strength',
      area: 'Woodland edge',
      selected: 'wood.fox',
    });
  });
});

describe('render identity', () => {
  it('keeps the same screen key while an action is only progressing', () => {
    const state = newGame(0);
    const screen: View = {
      tab: 'skills',
      skill: 'Woodcutting',
      filter: 'all',
      selected: null,
      area: 'Meadow verge',
      style: null,
      message: '',
    };
    startGather(state, 'mat.wood.pine');
    simulate(state, 400);
    const before = renderKey(state, screen);
    simulate(state, 500);
    expect(renderKey(state, screen)).toBe(before);
    screen.tab = 'combat';
    expect(renderKey(state, screen)).not.toBe(before);
  });
});
