/**
 * Levels 41–100 for the gathering and production skills.
 * Hand-authored for the demo, not generated from the r2 spec. Rows are built from small
 * tables so the pacing rules sit in one place:
 *  - XP per second of base timer steps up every 20 levels, as it does at 20 and 40.
 *  - A node costs round(3000 × L² ÷ 400), the existing rule.
 *  - A gathered item sells for round(14 × (L ÷ 40)^1.6). 14 is the Lv 40 price.
 *  - A made item with no `sell` is priced in content.ts at inputs × 1.25 ÷ output count.
 */
export interface Cap100Stack { id: string; qty: number }
export interface Cap100Item {
  id: string; name: string; icon: string; kind: string;
  /** Qty-1 display name when `name` is plural. */
  one?: string;
  /** Fixed sell. Absent means derived from the first recipe that makes it. */
  sell?: number;
  heal?: number; acc?: number; pow?: number; grd?: number;
}
export interface Cap100Node { id: string; skill: string; level: number; seconds: number; xp: number; cost: number }
export interface Cap100Recipe {
  id: string; skill: string; level: number; seconds: number; xp: number;
  inputs: Cap100Stack[]; outputs: Cap100Stack[];
  oneTime?: boolean; rebuildFee?: number;
  tool?: { skill: 'Woodcutting' | 'Mining' | 'Fishing' | 'Foraging'; tier: number };
  title?: string;
}

/** Each level past 40 needs 4.5% more XP than the one before. Level 100 is about 5.0M. */
export const XP_GROWTH = 1.045;

/** Cumulative XP for levels 41–100, continuing a table that ends at level 40. */
export function extendXpTable(base: readonly number[]): number[] {
  const table = [...base];
  let step = table[40] - table[39];
  for (let level = 41; level <= 100; level += 1) {
    step = Math.round(step * XP_GROWTH);
    table[level] = table[level - 1] + step;
  }
  return table;
}

/** XP per second of base timer for a full-rate skill. 40.2 is the shipped Lv 40 rate. */
export function xpRate(level: number): number {
  if (level >= 100) return 130;
  if (level >= 80) return 92;
  if (level >= 60) return 62;
  return 40.2;
}

/** Share of the full rate each skill pays, matching the shipped Lv 40 rows. */
const RATE_SHARE: Record<string, number> = {
  Woodcutting: 1, Fishing: 1, Mining: 1, Foraging: 1, Farming: 1, Cooking: 1,
  Smithing: 1 / 2, Construction: 1 / 2, Exploration: 1 / 2,
  Crafting: 1 / 3, Alchemy: 1 / 3, Enchanting: 1 / 3,
};

function xpFor(skill: string, level: number, seconds: number): number {
  return Math.round(seconds * xpRate(level) * RATE_SHARE[skill]);
}

export function gatheredSell(level: number): number {
  return Math.round(14 * (level / 40) ** 1.6);
}

export const CAP100_ITEMS: Cap100Item[] = [];
export const CAP100_NODES: Cap100Node[] = [];
export const CAP100_RECIPES: Cap100Recipe[] = [];
/** New tool ids and the tier each one is. Steel is 3; the four new metals are 4–7. */
export const CAP100_TOOLS: Record<string, { skill: 'Woodcutting' | 'Mining' | 'Fishing' | 'Foraging'; tier: number }> = {};

function item(id: string, name: string, icon: string, extra: Partial<Cap100Item> = {}): string {
  if (!CAP100_ITEMS.some((row) => row.id === id)) CAP100_ITEMS.push({ id, name, icon, kind: 'material', ...extra });
  return id;
}

function node(skill: string, id: string, name: string, icon: string, level: number, seconds: number, one?: string): void {
  item(id, name, icon, { sell: gatheredSell(level), one });
  CAP100_NODES.push({ id, skill, level, seconds, xp: xpFor(skill, level, seconds), cost: Math.round((3000 * level * level) / 400) });
}

type Stacks = [string, number][];
const stacks = (rows: Stacks): Cap100Stack[] => rows.map(([id, qty]) => ({ id, qty }));

function recipe(
  id: string, skill: string, level: number, seconds: number, inputs: Stacks, outputs: Stacks,
  extra: Partial<Cap100Recipe> = {},
): void {
  CAP100_RECIPES.push({ id, skill, level, seconds, xp: xpFor(skill, level, seconds), inputs: stacks(inputs), outputs: stacks(outputs), ...extra });
}

// Fishing's signature find. Declared first so anything may use it as an input.
item('mat.gem.river_pearl', 'River pearls', 'gem', { sell: 20, one: 'River pearl' });

// ── Gathering ────────────────────────────────────────────────────────────────
node('Woodcutting', 'mat.wood.yew', 'Yew logs', 'log', 50, 4.5, 'Yew log');
node('Woodcutting', 'mat.wood.cedar', 'Cedar logs', 'log', 60, 4.9, 'Cedar log');
node('Woodcutting', 'mat.wood.ironwood', 'Ironwood logs', 'log', 70, 5.2, 'Ironwood log');
node('Woodcutting', 'mat.wood.elder', 'Elderwood logs', 'log', 80, 5.6, 'Elderwood log');
node('Woodcutting', 'mat.wood.emberwood', 'Emberwood logs', 'log', 90, 6.0, 'Emberwood log');
node('Woodcutting', 'mat.wood.heartwood', 'Grove heartwood', 'log', 100, 6.4);

node('Fishing', 'mat.fish.pike', 'Raw pike', 'fish', 50, 5.6);
node('Fishing', 'mat.fish.catfish', 'Raw catfish', 'fish', 60, 6.0);
node('Fishing', 'mat.fish.sturgeon', 'Raw sturgeon', 'fish', 70, 6.5);
node('Fishing', 'mat.fish.silverfin', 'Raw silverfin', 'fish', 80, 7.0);
node('Fishing', 'mat.fish.ghost_carp', 'Raw ghost carp', 'fish', 90, 7.5);
node('Fishing', 'mat.fish.ember_koi', 'Raw ember koi', 'fish', 100, 8.0);

node('Mining', 'mat.ore.silver', 'Silver ore', 'ore', 45, 4.8);
node('Mining', 'mat.ore.blackiron', 'Blackiron ore', 'ore', 50, 5.1);
node('Mining', 'mat.gem.amethyst', 'Rough amethyst', 'gem', 60, 5.5);
node('Mining', 'mat.ore.cobalt', 'Cobalt ore', 'ore', 65, 5.7);
node('Mining', 'mat.gem.sapphire', 'Rough sapphire', 'gem', 75, 6.1);
node('Mining', 'mat.ore.skyiron', 'Skyiron ore', 'ore', 80, 6.3);
node('Mining', 'mat.gem.ember_opal', 'Rough ember opal', 'gem', 90, 6.8);
node('Mining', 'mat.ore.emberstone', 'Emberstone', 'ore', 95, 7.0);
node('Mining', 'mat.crystal.heartstone', 'Heartstone', 'gem', 100, 7.2);

// Foraging entries. They roll inside the two habitats below, not as nodes of their own.
node('Foraging', 'mat.herb.heather', 'Heather', 'herb', 50, 5.1);
node('Foraging', 'mat.seed.barley', 'Barley seed', 'herb', 55, 5.3);
node('Foraging', 'mat.fruit.moorberry', 'Moorberries', 'berry', 60, 5.5, 'Moorberry');
node('Foraging', 'mat.fungi.frostcap', 'Frostcap mushrooms', 'herb', 65, 5.7, 'Frostcap mushroom');
node('Foraging', 'mat.seed.squash', 'Squash seed', 'herb', 70, 5.9);
node('Foraging', 'mat.herb.cinderbloom', 'Cinderbloom', 'herb', 75, 6.2);
node('Foraging', 'mat.seed.pepper', 'Pepper seed', 'herb', 80, 6.4);
node('Foraging', 'mat.reagent.glowmoss', 'Glowmoss', 'moss', 85, 6.6);
node('Foraging', 'mat.fruit.emberfruit', 'Emberfruit', 'berry', 90, 6.8);
node('Foraging', 'mat.herb.ashroot', 'Ashroot', 'herb', 95, 7.1);
node('Foraging', 'mat.seed.heartbloom', 'Heartbloom seed', 'herb', 100, 7.3);

export const CAP100_HABITATS = [
  {
    id: 'moor',
    name: 'High moor',
    entries: ['mat.herb.heather', 'mat.seed.barley', 'mat.fruit.moorberry', 'mat.fungi.frostcap', 'mat.seed.squash'],
  },
  {
    id: 'hollow',
    name: 'Ember hollow',
    entries: ['mat.herb.cinderbloom', 'mat.seed.pepper', 'mat.reagent.glowmoss', 'mat.fruit.emberfruit', 'mat.herb.ashroot', 'mat.seed.heartbloom'],
  },
] as const;

// Expedition routes. Nodes, so they pack nothing and are bought once like the first two.
node('Exploration', 'mat.relic.tarnished_coins', 'Tarnished coins', 'coin', 50, 6.0, 'Tarnished coin');
node('Exploration', 'mat.relic.carved_antler', 'Carved antler', 'part', 60, 6.5);
node('Exploration', 'mat.relic.old_ironwork', 'Old ironwork', 'bar', 70, 7.0);
node('Exploration', 'mat.relic.star_chart', 'Star-chart fragments', 'part', 80, 7.5, 'Star-chart fragment');
node('Exploration', 'mat.relic.ember_shard', 'Ember shards', 'gem', 90, 8.0, 'Ember shard');
node('Exploration', 'mat.relic.grove_relic', 'Grove relics', 'gem', 100, 8.5, 'Grove relic');

// ── Farming ──────────────────────────────────────────────────────────────────
recipe('recipe.farm.barley', 'Farming', 55, 6.7, [['mat.seed.barley', 1]], [[item('mat.grain.barley', 'Barley grain', 'part'), 4]]);
recipe('recipe.farm.squash', 'Farming', 70, 7.5, [['mat.seed.squash', 1]], [[item('mat.crop.squash', 'Squash', 'part'), 4]]);
recipe('recipe.farm.pepper', 'Farming', 80, 8.1, [['mat.seed.pepper', 1]], [[item('mat.crop.pepper', 'Peppers', 'part', { one: 'Pepper' }), 4]]);
recipe('recipe.farm.heartbloom', 'Farming', 100, 9.2, [['mat.seed.heartbloom', 1]], [[item('mat.herb.heartbloom', 'Heartbloom petals', 'herb', { one: 'Heartbloom petal' }), 4]]);

// ── Cooking ──────────────────────────────────────────────────────────────────
function food(key: string, name: string, level: number, seconds: number, inputs: Stacks, qty: number): void {
  // Same heal rule as the shipped foods: 10 × (5 + floor(recipe level ÷ 2)).
  const id = item(`food.${key}`, name, 'food', { kind: 'food', heal: 10 * (5 + Math.floor(level / 2)) });
  recipe(`recipe.food.${key}`, 'Cooking', level, seconds, inputs, [[id, qty]]);
}
food('salmon_onion_skewers', 'Salmon-and-onion skewers', 45, 4.3, [['mat.fish.salmon', 1], ['mat.crop.onion', 1]], 2);
food('roast_pike', 'Roast pike', 50, 4.5, [['mat.fish.pike', 1]], 1);
food('barley_bread', 'Barley bread', 55, 4.7, [['mat.grain.barley', 2]], 1);
food('catfish_barley_stew', 'Catfish-and-barley stew', 60, 5.0, [['mat.fish.catfish', 1], ['mat.grain.barley', 1]], 2);
food('moorberry_pie', 'Moorberry pie', 65, 5.2, [['mat.fruit.moorberry', 2], ['mat.grain.barley', 1]], 2);
food('smoked_sturgeon', 'Smoked sturgeon', 70, 5.4, [['mat.fish.sturgeon', 1], ['mat.fuel.charcoal', 1]], 1);
food('squash_soup', 'Heather squash soup', 75, 5.6, [['mat.crop.squash', 2], ['mat.herb.heather', 1]], 2);
food('peppered_silverfin', 'Peppered silverfin', 80, 5.9, [['mat.fish.silverfin', 1], ['mat.crop.pepper', 1]], 2);
food('glazed_ghost_carp', 'Emberfruit-glazed ghost carp', 90, 6.3, [['mat.fish.ghost_carp', 1], ['mat.fruit.emberfruit', 1]], 2);
food('ember_koi_feast', 'Ember koi feast', 100, 6.8, [['mat.fish.ember_koi', 1], ['mat.crop.pepper', 1], ['mat.crop.squash', 1]], 2);

// ── Metal tiers: Smithing bars, gear and tools; Crafting rods ────────────────
function tools(key: string, name: string, tier: number, level: number, seconds: number, bar: string, wood: string): void {
  const make = (
    skill: 'Woodcutting' | 'Mining' | 'Fishing' | 'Foraging', by: string, suffix: string, label: string, icon: string,
    at: number, inputs: Stacks,
  ) => {
    const id = item(`tool.${skill.toLowerCase()}.${key}_${suffix}`, `${name} ${label}`, icon, { kind: 'tool' });
    CAP100_TOOLS[id] = { skill, tier };
    recipe(`recipe.${id}`, by, at, seconds, inputs, [[id, 1]], { tool: { skill, tier } });
  };
  make('Woodcutting', 'Smithing', 'axe', 'axe', 'axe', level + 1, [[bar, 1], [wood, 1]]);
  make('Mining', 'Smithing', 'pickaxe', 'pickaxe', 'pick', level + 2, [[bar, 2], [wood, 1]]);
  make('Foraging', 'Smithing', 'sickle', 'sickle', 'axe', level + 2, [[bar, 1], ['mat.binding.hemp', 1]]);
  make('Fishing', 'Crafting', 'rod', 'rod', 'fish', level + 2, [[wood, 1], ['mat.binding.hemp', 1], [bar, 1]]);
}

// Steel had no tools. They fill the 41–43 gap and are tier 3.
tools('steel', 'Steel', 3, 40, 6.0, 'mat.bar.steel', 'mat.wood.ash');

recipe('recipe.mat.bar.silver', 'Smithing', 45, 6.3, [['mat.ore.silver', 2], ['mat.fuel.charcoal', 1]], [[item('mat.bar.silver', 'Silver bar', 'bar'), 1]]);

const METALS = [
  { key: 'blackiron', name: 'Blackiron', level: 50, seconds: 6.5, ore: 'mat.ore.blackiron', wood: 'mat.wood.yew', tier: 4, edge: 14, body: 12, shield: 6 },
  { key: 'cobalt', name: 'Cobalt', level: 65, seconds: 7.4, ore: 'mat.ore.cobalt', wood: 'mat.wood.cedar', tier: 5, edge: 18, body: 15, shield: 8 },
  { key: 'skyiron', name: 'Skyiron', level: 80, seconds: 8.2, ore: 'mat.ore.skyiron', wood: 'mat.wood.elder', tier: 6, edge: 22, body: 18, shield: 10 },
  { key: 'emberforged', name: 'Emberforged', level: 95, seconds: 9.0, ore: 'mat.ore.emberstone', wood: 'mat.wood.emberwood', tier: 7, edge: 26, body: 21, shield: 12 },
] as const;

for (const metal of METALS) {
  const bar = item(`mat.bar.${metal.key}`, `${metal.name} bar`, 'bar');
  recipe(`recipe.mat.bar.${metal.key}`, 'Smithing', metal.level, metal.seconds, [[metal.ore, 2], ['mat.fuel.coal', 1]], [[bar, 1]]);
  const sword = item(`gear.melee.${metal.key}_sword`, `${metal.name} sword`, 'sword', { kind: 'gear', acc: metal.edge, pow: metal.edge, grd: 0 });
  recipe(`recipe.${sword}`, 'Smithing', metal.level + 1, metal.seconds - 0.3, [[bar, 2]], [[sword, 1]]);
  tools(metal.key, metal.name, metal.tier, metal.level, metal.seconds - 0.2, bar, metal.wood);
  const shield = item(`gear.shield.${metal.key}`, `${metal.name} shield`, 'shield', { kind: 'gear', acc: 0, pow: 0, grd: metal.shield });
  recipe(`recipe.${shield}`, 'Smithing', metal.level + 3, metal.seconds - 0.1, [[bar, 2], [metal.wood, 1]], [[shield, 1]]);
  const body = item(`gear.armour.${metal.key}_body`, `${metal.name} body armour`, 'body', { kind: 'gear', acc: 0, pow: 0, grd: metal.body });
  recipe(`recipe.${body}`, 'Smithing', metal.level + 4, metal.seconds + 0.2, [[bar, 3]], [[body, 1]]);
}
recipe(
  'recipe.gear.melee.heartstone_blade', 'Smithing', 100, 9.4,
  [['mat.bar.emberforged', 2], ['mat.crystal.heartstone', 1]],
  [[item('gear.melee.heartstone_blade', 'Heartstone blade', 'sword', { kind: 'gear', acc: 30, pow: 30, grd: 0 }), 1]],
);

// ── Crafting ─────────────────────────────────────────────────────────────────
function bow(key: string, name: string, level: number, seconds: number, wood: string, stat: number): void {
  const id = item(`gear.ranged.${key}_bow`, name, 'bow', { kind: 'gear', acc: stat, pow: stat, grd: 0 });
  recipe(`recipe.${id}`, 'Crafting', level, seconds, [[wood, 2], ['mat.binding.hemp', 1]], [[id, 1]]);
}
bow('yew', 'Yew bow', 50, 7.3, 'mat.wood.yew', 12);
bow('cedar', 'Cedar bow', 60, 7.9, 'mat.wood.cedar', 15);
bow('ironwood', 'Ironwood bow', 70, 8.5, 'mat.wood.ironwood', 18);
bow('elder', 'Elderwood bow', 80, 9.1, 'mat.wood.elder', 21);
bow('emberwood', 'Emberwood bow', 90, 9.7, 'mat.wood.emberwood', 24);
bow('heartwood', 'Heartwood bow', 100, 10.3, 'mat.wood.heartwood', 28);

function focus(key: string, name: string, level: number, seconds: number, wood: string, gem: string, stat: number): void {
  const id = item(`gear.magic.${key}_focus`, name, 'staff', { kind: 'gear', acc: stat, pow: stat, grd: 0 });
  recipe(`recipe.${id}`, 'Crafting', level, seconds, [[wood, 1], [gem, 1], ['mat.binding.hemp', 1]], [[id, 1]]);
}
focus('amethyst', 'Amethyst focus', 62, 8.0, 'mat.wood.cedar', 'mat.gem.amethyst', 15);
focus('sapphire', 'Sapphire focus', 77, 8.9, 'mat.wood.ironwood', 'mat.gem.sapphire', 20);
focus('opal', 'Ember opal focus', 92, 9.8, 'mat.wood.emberwood', 'mat.gem.ember_opal', 25);

// Jewellery is trade goods: nothing wears a ring yet, and Maker's mark makes it worth selling.
function jewel(id: string, name: string, icon: string, level: number, seconds: number, inputs: Stacks): void {
  recipe(`recipe.${id}`, 'Crafting', level, seconds, inputs, [[item(id, name, icon, { kind: 'gear' }), 1]]);
}
jewel('gear.ring.pearl_ring', 'Pearl ring', 'gem', 46, 7.1, [['mat.bar.silver', 1], ['mat.gem.river_pearl', 2]]);
jewel('gear.neck.amethyst_pendant', 'Amethyst pendant', 'pendant', 61, 8.0, [['mat.bar.silver', 1], ['mat.gem.amethyst', 1]]);
jewel('gear.ring.sapphire_ring', 'Sapphire ring', 'gem', 76, 8.9, [['mat.bar.silver', 1], ['mat.gem.sapphire', 1]]);
jewel('gear.neck.opal_amulet', 'Ember opal amulet', 'pendant', 91, 9.8, [['mat.bar.silver', 2], ['mat.gem.ember_opal', 1]]);
jewel('gear.neck.heartstone_amulet', 'Heartstone amulet', 'pendant', 100, 10.3, [['mat.bar.silver', 2], ['mat.crystal.heartstone', 1], ['mat.gem.river_pearl', 4]]);

// ── Alchemy ──────────────────────────────────────────────────────────────────
function brew(id: string, name: string, level: number, seconds: number, inputs: Stacks): void {
  recipe(`recipe.${id}`, 'Alchemy', level, seconds, inputs, [[item(id, name, 'part'), 2]]);
}
brew('supply.tonic.plum', 'Plum cordial', 45, 5.5, [['mat.fruit.plum', 1], ['mat.herb.emberleaf', 1]]);
brew('supply.tonic.heather', 'Heather tonic', 50, 5.7, [['mat.herb.heather', 2], ['mat.crop.garlic', 1]]);
brew('potion.moorberry_cordial', 'Moorberry cordial', 60, 6.2, [['mat.fruit.moorberry', 1], ['mat.herb.heather', 1]]);
brew('potion.frostcap_draught', 'Frostcap draught', 65, 6.5, [['mat.fungi.frostcap', 1], ['mat.mineral.rock_salt', 1]]);
brew('potion.cinderbloom_elixir', 'Cinderbloom elixir', 75, 7.0, [['mat.herb.cinderbloom', 1], ['mat.herb.emberleaf', 1]]);
brew('reagent.spell.glow', 'Glow reagent', 85, 7.5, [['mat.reagent.glowmoss', 1], ['mat.reagent.spell_moss', 2]]);
brew('potion.ashroot_essence', 'Ashroot essence', 95, 8.0, [['mat.herb.ashroot', 1], ['mat.herb.cinderbloom', 1]]);
brew('potion.heartbloom_elixir', 'Heartbloom elixir', 100, 8.2, [['mat.herb.heartbloom', 2], ['mat.fruit.emberfruit', 1]]);

// ── Enchanting: dust from each new gem, and from Fishing's pearls ────────────
function dust(key: string, name: string, level: number, seconds: number, from: string): void {
  recipe(`recipe.mat.enchant.${key}_dust`, 'Enchanting', level, seconds, [[from, 1]], [[item(`mat.enchant.${key}_dust`, name, 'gem'), 3]]);
}
dust('pearl', 'Pearl dust', 45, 4.2, 'mat.gem.river_pearl');
dust('amethyst', 'Amethyst dust', 60, 4.8, 'mat.gem.amethyst');
dust('sapphire', 'Sapphire dust', 75, 5.4, 'mat.gem.sapphire');
dust('opal', 'Ember opal dust', 90, 6.0, 'mat.gem.ember_opal');
dust('heartstone', 'Heartstone dust', 100, 6.4, 'mat.crystal.heartstone');

// ── Construction: a repeatable kit and a one-time yard building per step ─────
/** New yard buildings and the skill each one speeds up by one ×0.937 step. */
export const CAP100_BUILDINGS: { id: string; name: string; skill: string; level: number }[] = [];

function building(
  key: string, name: string, skill: string, level: number, seconds: number,
  kit: { key: string; name: string; inputs: Stacks }, xpTable: readonly number[],
): void {
  const kitId = item(`con.kit.${kit.key}`, kit.name, 'part');
  recipe(`recipe.${kitId}`, 'Construction', level, seconds, kit.inputs, [[kitId, 1]]);
  const id = `activity.construction.${key}`;
  CAP100_BUILDINGS.push({ id, name, skill, level });
  CAP100_RECIPES.push({
    id, skill: 'Construction', level, seconds: seconds + 1,
    // About one level of XP, like the shipped builds. A rebuild pays none.
    xp: Math.round(1.15 * (xpTable[level + 1] - xpTable[level])),
    inputs: stacks([[kitId, 3]]), outputs: [], oneTime: true, rebuildFee: Math.round(0.7 * level * level),
    title: `Build ${name.toLowerCase()}`,
  });
}

/** Called once by content.ts, which owns the XP table. */
export function addCap100Buildings(xpTable: readonly number[]): void {
  if (CAP100_BUILDINGS.length > 0) return;
  building('timber_yard', 'Timber yard', 'Woodcutting', 50, 7.8,
    { key: 'yew_frame', name: 'Yew frame kit', inputs: [['mat.wood.yew', 3], ['mat.fitting.steel', 2]] }, xpTable);
  building('ore_track', 'Ore cart track', 'Mining', 65, 8.6,
    { key: 'cobalt_rail', name: 'Cobalt rail kit', inputs: [['mat.bar.cobalt', 2], ['mat.wood.cedar', 2]] }, xpTable);
  building('fishing_jetty', 'Fishing jetty', 'Fishing', 80, 9.4,
    { key: 'elder_pier', name: 'Elderwood pier kit', inputs: [['mat.wood.elder', 3], ['mat.bar.skyiron', 1]] }, xpTable);
  building('ley_circle', 'Ley circle', 'Enchanting', 95, 10.2,
    { key: 'ember_ring', name: 'Ember ring kit', inputs: [['mat.bar.emberforged', 2], ['mat.relic.old_ironwork', 1], ['mat.gem.ember_opal', 1]] }, xpTable);
}
