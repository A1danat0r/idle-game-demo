import { describe, expect, it } from 'vitest';
import { ENEMY_BY_ID, ITEMS, NODE_BY_ID, RECIPE_BY_ID, HABITAT_BY_ID } from '../src/content';
import {
  EXPEDITION_MS,
  actionSeconds,
  advanceOpenTab,
  canEat,
  deserialize,
  habitatTable,
  hotForgeMs,
  momentumStreak,
  newGame,
  plantOnPlot,
  restedMs,
  serialize,
  setFavoured,
  setFood,
  setSkillLevel,
  simulate,
  startCombat,
  startExpedition,
  startForage,
  startGather,
  startProduce,
  stepCompletion,
  stopActivity,
  withoutOutputDoubles,
  type Save,
} from '../src/engine';
import { masteryThreshold } from '../src/mastery';
import { combatSheetLines, masterySheetLines } from '../src/milestones';
import { QUIRKS, QUIRK_BY_TRACK, quirkActive } from '../src/quirks';
import { PEARL_ID, seamSize } from '../src/traits';
import { mainHtml, type View } from '../src/ui';

/** A save with `skill` at `level` and each listed track at exactly its quirk level. */
function withQuirks(skill: Parameters<typeof setSkillLevel>[1], level: number, tracks: string[]): Save {
  const state = newGame(0);
  setSkillLevel(state, skill, level);
  for (const track of tracks) {
    const quirk = QUIRK_BY_TRACK[track];
    (quirk.enemy ? state.enemyMastery : state.mastery)[track] = masteryThreshold(quirk.level);
  }
  return state;
}

/** Advance an open tab by `ms` of play. */
function tick(state: Save, ms: number): void {
  advanceOpenTab(state, state.lastCredited + ms, Number.POSITIVE_INFINITY);
}

function run(state: Save, count: number): void {
  withoutOutputDoubles(() => {
    for (let i = 0; i < count; i += 1) stepCompletion(state);
  });
}

describe('mastery quirks', () => {
  it('lists 22 quirk rows on real tracks and switches each on at its level', () => {
    expect(QUIRKS).toHaveLength(22);
    for (const quirk of QUIRKS) {
      const real =
        NODE_BY_ID[quirk.track] ?? RECIPE_BY_ID[quirk.track] ?? ENEMY_BY_ID[quirk.track] ?? HABITAT_BY_ID[quirk.track.replace('forage.', '')];
      expect(real, quirk.track).toBeDefined();
      expect(quirkActive({ [quirk.track]: masteryThreshold(quirk.level) - 1 }, quirk.track)).toBe(false);
      expect(quirkActive({ [quirk.track]: masteryThreshold(quirk.level) }, quirk.track)).toBe(true);
    }
    const state = withQuirks('Woodcutting', 1, ['mat.wood.pine']);
    const sheet = masterySheetLines(state, 'mat.wood.pine');
    expect(sheet).toHaveLength(11);
    expect(sheet[10]).toEqual({ label: 'Quirk at mastery 50 · Kindling: every 10th pine log also brings 2 charcoal', detail: 'Active' });
    expect(masterySheetLines(newGame(0), 'mat.wood.maple')).toHaveLength(10);
    const beetle = combatSheetLines(newGame(0), 'meadow.beetle');
    expect(beetle.find((row) => row.label.startsWith('Quirk'))?.detail).toMatch(/kills to go$/);
  });

  it('Kindling: every 10th pine log brings 2 charcoal', () => {
    const state = withQuirks('Woodcutting', 1, ['mat.wood.pine']);
    startGather(state, 'mat.wood.pine');
    run(state, 9);
    expect(state.bank['mat.fuel.charcoal']).toBeUndefined();
    run(state, 21);
    expect(state.bank['mat.fuel.charcoal']).toBe(6);
    const plain = newGame(0);
    startGather(plain, 'mat.wood.pine');
    run(plain, 30);
    expect(plain.bank['mat.fuel.charcoal']).toBeUndefined();
  });

  it('Seasoned: oak keeps its streak for 10 minutes of play, then loses it', () => {
    const state = withQuirks('Woodcutting', 40, ['mat.wood.oak']);
    state.nodes.push('mat.wood.oak');
    startGather(state, 'mat.wood.oak');
    run(state, 6);
    startGather(state, 'mat.wood.pine');
    expect(momentumStreak(state, 'mat.wood.oak')).toBe(0);
    state.stats.timePlayed += 9 * 60 * 1000;
    startGather(state, 'mat.wood.oak');
    expect(momentumStreak(state, 'mat.wood.oak')).toBe(6);
    stopActivity(state);
    state.stats.timePlayed += 11 * 60 * 1000;
    startGather(state, 'mat.wood.oak');
    expect(momentumStreak(state, 'mat.wood.oak')).toBe(0);
  });

  it('Heart of the grove: other gathering skills rest twice as fast while heartwood is chopped', () => {
    const make = (tracks: string[]) => {
      const state = withQuirks('Woodcutting', 100, tracks);
      state.nodes.push('mat.wood.heartwood');
      setSkillLevel(state, 'Mining', 1);
      startGather(state, 'mat.wood.heartwood');
      tick(state, 60 * 60 * 1000);
      return restedMs(state, 'Mining');
    };
    const plain = make([]);
    expect(plain).toBeGreaterThan(0);
    expect(make(['mat.wood.heartwood'])).toBeCloseTo(plain * 2, 3);
  });

  it('Live bait and Rendered: minnows buy pearl chance, and eel pearls come with oil', () => {
    const fish = (tracks: string[], minnows: number) => {
      const state = withQuirks('Fishing', 100, tracks);
      state.nodes.push('mat.fish.eel');
      state.bank['mat.fish.minnow'] = minnows;
      startGather(state, 'mat.fish.eel');
      run(state, 3000);
      return state;
    };
    const plain = fish([], 5000);
    const baited = fish(['mat.fish.minnow', 'mat.fish.eel'], 5000);
    const finds = (state: Save) => (state.bank[PEARL_ID] ?? 0) / 2;
    // 20% against 22% over 3,000 catches. Each find used one minnow and gave one eel oil.
    expect(plain.bank['mat.fish.minnow']).toBe(5000);
    expect(plain.bank['mat.oil.eel']).toBeUndefined();
    expect(finds(baited)).toBeGreaterThan(3000 * 0.195);
    expect(5000 - (baited.bank['mat.fish.minnow'] ?? 0)).toBe(finds(baited));
    expect(baited.bank['mat.oil.eel']).toBe(finds(baited));
    const short = fish(['mat.fish.minnow'], 99);
    expect(short.bank['mat.fish.minnow']).toBe(99);
  });

  it('Twin veins, Hot seam and Fault line change what a seam does', () => {
    const copper = withQuirks('Mining', 40, ['mat.ore.copper']);
    startGather(copper, 'mat.ore.copper');
    run(copper, 10);
    expect(copper.bank['mat.ore.copper']).toBe(10 + seamSize(40));
    expect(copper.bank['mat.ore.tin']).toBe(seamSize(40));

    const coal = withQuirks('Mining', 40, ['mat.fuel.coal']);
    coal.nodes.push('mat.fuel.coal');
    setSkillLevel(coal, 'Smithing', 1);
    const cold = actionSeconds(coal, 'recipe.mat.bar.bronze');
    startGather(coal, 'mat.fuel.coal');
    run(coal, 20);
    expect(hotForgeMs(coal)).toBe(20 * 60 * 1000);
    expect(actionSeconds(coal, 'recipe.mat.bar.bronze')).toBeCloseTo(cold * 0.9, 9);
    coal.bank['mat.ore.copper'] = 5;
    coal.bank['mat.ore.tin'] = 5;
    coal.bank['mat.fuel.charcoal'] = 5;
    startProduce(coal, 'recipe.mat.bar.bronze');
    run(coal, 1);
    expect(hotForgeMs(coal)).toBeCloseTo(20 * 60 * 1000 - cold * 0.9 * 1000, 6);

    const stone = withQuirks('Mining', 100, ['mat.crystal.heartstone']);
    stone.nodes.push('mat.crystal.heartstone');
    startGather(stone, 'mat.crystal.heartstone');
    run(stone, 8);
    expect(stone.bank['mat.crystal.heartstone']).toBe(8 + seamSize(100));
  });

  it('Know the ground: a favoured Meadow entry rolls at double weight', () => {
    const state = withQuirks('Foraging', 4, ['forage.meadow']);
    expect(setFavoured(newGame(0), 'meadow', 'mat.seed.flax')).toBe(false);
    expect(setFavoured(state, 'meadow', 'mat.wood.pine')).toBe(false);
    expect(setFavoured(state, 'meadow', 'mat.seed.flax')).toBe(true);
    expect(habitatTable(state, 'meadow').map((entry) => [entry.nodeId, entry.weight])).toEqual([
      ['mat.herb.meadow', 5], ['mat.seed.flax', 6], ['mat.reagent.spell_moss', 2],
    ]);
    const view = { tab: 'skill', skill: 'Foraging', filter: 'all', selected: null, area: 'Meadow verge', style: null, message: '' } as View;
    const html = mainHtml(state, view, 0);
    expect(html).toContain('data-favour="meadow:mat.seed.flax">Favoured</button>');
    expect(html).toContain('data-favour="meadow:mat.herb.meadow">Favour</button>');
    expect(mainHtml(newGame(0), view, 0)).not.toContain('data-favour');
    startForage(state, 'meadow');
    run(state, 1300);
    // 6 of 13 against 3 of 10 without the quirk.
    expect((state.bank['mat.seed.flax'] ?? 0) / 1300).toBeGreaterThan(0.42);
    expect(setFavoured(state, 'meadow', 'mat.seed.flax')).toBe(true);
    expect(habitatTable(state, 'meadow')[1].weight).toBe(3);
  });

  it('Second sight: every Ember hollow tick brings a second item', () => {
    const state = withQuirks('Foraging', 100, ['forage.hollow']);
    for (const entry of HABITAT_BY_ID.hollow.entries) state.nodes.push(entry.nodeId);
    startForage(state, 'hollow');
    run(state, 50);
    const total = HABITAT_BY_ID.hollow.entries.reduce((sum, entry) => sum + (state.bank[entry.nodeId] ?? 0), 0);
    expect(total).toBe(100);
  });

  it('Self-seeding and Rich mix change a flax harvest', () => {
    const farm = (tracks: string[]) => {
      const state = withQuirks('Farming', 35, tracks);
      state.plotsBought = 7;
      setSkillLevel(state, 'Farming', 35);
      state.bank['mat.seed.flax'] = 8;
      state.bank['mat.farm.compost'] = 8;
      for (let index = 0; index < 8; index += 1) expect(plantOnPlot(state, index, 'recipe.mat.fibre.flax', 'compost')).toBe(true);
      for (const plot of state.plots) if (plot) plot.remainingMs = 1;
      withoutOutputDoubles(() => tick(state, 1000));
      return state;
    };
    const plain = farm([]);
    expect(plain.bank['mat.fibre.flax']).toBe(8 * 2250);
    expect(plain.bank['mat.seed.flax']).toBeUndefined();
    const rich = farm(['recipe.farm.compost', 'recipe.mat.fibre.flax']);
    expect(rich.bank['mat.fibre.flax']).toBe(8 * 2430);
    const seeds = rich.bank['mat.seed.flax'] ?? 0;
    expect(seeds).toBeGreaterThanOrEqual(1);
    expect(seeds).toBeLessThanOrEqual(7);
  });

  it('Slow burn, Recast and Clean pour change three recipes', () => {
    const burn = withQuirks('Cooking', 1, ['recipe.mat.fuel.charcoal']);
    burn.bank['mat.wood.pine'] = 4;
    startProduce(burn, 'recipe.mat.fuel.charcoal');
    run(burn, 4);
    expect(burn.bank['mat.fuel.charcoal']).toBe(12);

    const kept = (tracks: string[]) => {
      const state = withQuirks('Smithing', 100, tracks);
      state.bank['mat.ore.copper'] = 600;
      state.bank['mat.ore.tin'] = 600;
      state.bank['mat.fuel.charcoal'] = 600;
      startProduce(state, 'recipe.mat.bar.bronze');
      run(state, 600);
      return state.bank['mat.fuel.charcoal'] ?? 0;
    };
    // Banked coals is 50% at Smithing 100, so Recast keeps every charcoal.
    expect(kept(['recipe.mat.bar.bronze'])).toBe(600);
    expect(kept([])).toBeLessThan(360);

    const steel = withQuirks('Smithing', 40, ['recipe.mat.bar.steel']);
    steel.bank['mat.ore.iron'] = 200;
    steel.bank['mat.fuel.coal'] = 200;
    steel.bank['mat.stone.limestone'] = 200;
    startProduce(steel, 'recipe.mat.bar.steel');
    run(steel, 40);
    expect(steel.bank['mat.bar.steel']).toBe(40);
    // 40 bars at 2 ore each, less the 20th and 40th.
    expect(steel.bank['mat.ore.iron']).toBe(200 - 38 * 2);
    expect(steel.bank['mat.stone.limestone']).toBe(160);
  });

  it('Well packed and Shortcut change two expeditions', () => {
    const state = withQuirks('Exploration', 10, ['recipe.supply.exploration.route_kit', 'activity.exploration.stream_survey']);
    state.bank['supply.exploration.route_kit'] = 1;
    expect(startExpedition(state, 'activity.exploration.shallow_ruin', EXPEDITION_MS[0], 0)).toBe(true);
    expect(state.bank['supply.exploration.route_kit']).toBe(1);
    tick(state, EXPEDITION_MS[0]);
    expect(state.expedition).toBeNull();
    expect(startExpedition(state, 'activity.exploration.shallow_ruin', EXPEDITION_MS[1], state.lastCredited)).toBe(true);
    expect(state.bank['supply.exploration.route_kit']).toBeUndefined();
    tick(state, EXPEDITION_MS[1]);

    const plain = newGame(0);
    setSkillLevel(plain, 'Exploration', 10);
    plain.mastery['activity.exploration.stream_survey'] = state.mastery['activity.exploration.stream_survey'];
    startExpedition(plain, 'activity.exploration.stream_survey', EXPEDITION_MS[2], 0);
    tick(plain, EXPEDITION_MS[2]);

    const before = state.bank['mat.gem.weathered_agate'] ?? 0;
    state.mastery['activity.exploration.stream_survey'] = masteryThreshold(70);
    expect(state.expedition).toBeNull();
    expect(startExpedition(state, 'activity.exploration.stream_survey', EXPEDITION_MS[2], state.lastCredited)).toBe(true);
    expect(state.expedition).toMatchObject({ durationMs: 7 * 60 * 60 * 1000, haulMs: EXPEDITION_MS[2] });
    const saved = deserialize(serialize(state))!;
    expect(saved.expedition?.haulMs).toBe(EXPEDITION_MS[2]);
    tick(state, 7 * 60 * 60 * 1000 - 1);
    expect(state.expedition).not.toBeNull();
    tick(state, 1);
    expect(state.expedition).toBeNull();
    // Seven hours out, eight hours of ticks. The 5% double makes the two hauls differ slightly.
    const haul = (state.bank['mat.gem.weathered_agate'] ?? 0) - before;
    expect(haul).toBeGreaterThan((plain.bank['mat.gem.weathered_agate'] ?? 0) * 0.97);
  });

  it('Taster: herbal tonic becomes food worth 60', () => {
    const state = withQuirks('Attack', 1, ['recipe.supply.tonic.herbal']);
    state.bank['supply.tonic.herbal'] = 3;
    expect(canEat(newGame(0), 'supply.tonic.herbal')).toBe(false);
    expect(setFood(newGame(0), 'supply.tonic.herbal')).toBe(false);
    expect(setFood(state, 'supply.tonic.herbal')).toBe(true);
    expect(startCombat(state, 'meadow.hare', 'Attack')).toBe(true);
    state.hp = 40;
    simulate(state, 60 * 1000);
    expect(state.stats.foodEaten).toBeGreaterThanOrEqual(1);
    expect(ITEMS['supply.tonic.herbal'].heal).toBeUndefined();
  });

  it('Deep study: every 10th Grove study gives a second Glimmer', () => {
    const state = withQuirks('Enchanting', 1, ['recipe.mark.grove']);
    state.bank['mat.enchant.agate_dust'] = 30;
    startProduce(state, 'recipe.mark.grove');
    run(state, 30);
    expect(state.glimmer.grove).toBe(33);
  });

  it('Shell collector and Bounty change two enemies', () => {
    const farm = (tracks: string[], enemyId: string, kills: number) => {
      const state = withQuirks('Attack', 40, tracks);
      for (const skill of ['Strength', 'Defence', 'Hitpoints'] as const) setSkillLevel(state, skill, 40);
      state.hp = 900;
      state.enemyKills['meadow.beetle'] = 1;
      state.enemyKills['wood.poacher'] = 1;
      state.enemyKills['quarry.serpent'] = 1;
      startCombat(state, enemyId, 'Attack');
      while (state.stats.kills < kills) stepCompletion(state);
      return state;
    };
    const plain = farm([], 'meadow.beetle', 2400);
    const shells = farm(['meadow.beetle'], 'meadow.beetle', 2400);
    // 1 in 8 against 1 in 6: about 100 more carapaces over 2,400 kills.
    const more = (shells.bank['mat.combat.beetle_carapace'] ?? 0) - (plain.bank['mat.combat.beetle_carapace'] ?? 0);
    expect(more).toBeGreaterThan(40);
    expect(more).toBeLessThan(160);

    const paid = farm([], 'wood.poacher', 400).stats.coinsFromKills;
    const bounty = farm(['wood.poacher'], 'wood.poacher', 400).stats.coinsFromKills;
    // 3–9 coins a kill, so about 6 against about 12.
    expect(paid / 400).toBeLessThan(6.6);
    expect(bounty / 400).toBeGreaterThan(11);
  });

  it('keeps quirk counters in the save', () => {
    const state = withQuirks('Woodcutting', 1, ['mat.wood.pine']);
    startGather(state, 'mat.wood.pine');
    run(state, 7);
    const loaded = deserialize(serialize(state))!;
    expect(loaded.quirk).toEqual({ kindling: 7 });
    expect('quirk' in JSON.parse(serialize(newGame(0)))).toBe(false);
  });
});
