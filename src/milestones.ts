import {
  ENEMY_BY_ID,
  HABITATS,
  NODE_BY_ID,
  NODES,
  RECIPE_BY_ID,
  RECIPES,
  XP_TABLE,
  actionTitle,
  habitatByMasteryId,
  habitatMasteryId,
  itemName,
  levelCapFor,
  areaGate,
  areaOpen,
  AREA_DEFS,
  type SkillId,
} from './content';
import type { Save } from './engine';
import { QUIRK_BY_TRACK } from './quirks';
import { habitatPace, overclockState, skillLevel } from './engine';
import {
  ENEMY_MASTERY_XP,
  MASTERY_CAP,
  PERK_LABEL,
  PERK_LEVELS,
  actionMasteryXp,
  enemyLootBonus,
  masteryLevel,
  masteryThreshold,
} from './mastery';
import { HARVEST_FACTOR, PLOT_GATES, isPlotCrop } from './plots';

/** Kills that reach each tenth mastery level, at 102 MXP a kill. The first four are 60, 266, 619 and 1,118. */
const ENEMY_PERK_KILLS: readonly number[] = PERK_LEVELS.map((level) => Math.ceil(masteryThreshold(level) / ENEMY_MASTERY_XP));

function enemyPerkLabel(level: number): string {
  const bonus = enemyLootBonus(level);
  const earlier = enemyLootBonus(level - 10);
  return bonus > earlier ? ` · +${Math.round(bonus * 100)}% loot coins` : '';
}

export interface UnlockItem {
  id: string;
  title: string;
  level: number;
  reached: boolean;
  note: string;
}

export interface UnlockGroup {
  level: number;
  items: UnlockItem[];
}

function joinNames(titles: string[]): string {
  const names = titles.map((title) => title.toLowerCase());
  if (names.length <= 1) return names[0] ?? '';
  if (names.length === 2) return `${cap(names[0])} and ${names[1]}`;
  return `${cap(names[0])}, ${names.slice(1, -1).join(', ')} and ${names[names.length - 1]}`;
}

function cap(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function fmt(n: number): string {
  return Math.max(0, Math.round(n)).toLocaleString('en-US');
}

function masteryLabel(id: string): string {
  const habitat = habitatByMasteryId(id);
  if (habitat) return habitat.name;
  const enemy = ENEMY_BY_ID[id];
  if (enemy) return enemy.name;
  const raw = NODE_BY_ID[id] ? itemName(id) : actionTitle(RECIPE_BY_ID[id] ?? { id, outputs: [] });
  return raw.replace(/ logs$/, '');
}

/** Heading over the four perk rows. A nameless track is just "Mastery". */
export function masteryHeading(id: string): string {
  const name = masteryLabel(id).trim();
  return name ? `${name} mastery` : 'Mastery';
}

function itemNote(id: string, level: number, skillLevelNow: number, xpNow: number): { reached: boolean; note: string } {
  const recipe = RECIPE_BY_ID[id];
  if (recipe?.comingLater) return { reached: false, note: 'Coming later' };
  if (recipe?.locked) return { reached: false, note: recipe.locked };
  if (skillLevelNow < level) {
    const left = Math.max(0, (XP_TABLE[level] ?? 0) - xpNow);
    return { reached: false, note: `${fmt(left)} XP to go` };
  }
  return { reached: true, note: 'Reached' };
}

/** Shipped unlocks of one skill, in catalogue order, grouped by level. */
export function unlockGroups(state: Save, skill: SkillId): UnlockGroup[] {
  const now = skillLevel(state, skill);
  const xpNow = state.xp[skill] ?? 0;
  const items: UnlockItem[] = [];
  for (const node of NODES) {
    if (node.skill !== skill) continue;
    const mark = itemNote(node.id, node.level, now, xpNow);
    items.push({ id: node.id, title: itemName(node.id), level: node.level, ...mark });
  }
  for (const recipe of RECIPES) {
    if (recipe.skill !== skill) continue;
    const mark = itemNote(recipe.id, recipe.level, now, xpNow);
    items.push({ id: recipe.id, title: actionTitle(recipe), level: recipe.level, ...mark });
  }
  if (skill === 'Farming') {
    for (const gate of PLOT_GATES) {
      const bought = state.plotsBought >= gate.plot - 1;
      if (bought) {
        items.push({ id: `plot.${gate.plot}`, title: `Plot ${gate.plot}`, level: gate.level, reached: true, note: 'Bought' });
        continue;
      }
      if (now < gate.level) {
        const left = Math.max(0, (XP_TABLE[gate.level] ?? 0) - xpNow);
        items.push({
          id: `plot.${gate.plot}`,
          title: `Plot ${gate.plot}`,
          level: gate.level,
          reached: false,
          note: `${fmt(left)} XP to go · ${fmt(gate.cost)} coins`,
        });
        continue;
      }
      items.push({
        id: `plot.${gate.plot}`,
        title: `Plot ${gate.plot}`,
        level: gate.level,
        reached: true,
        note: `${fmt(gate.cost)} coins`,
      });
    }
  }
  const levels = [...new Set(items.map((item) => item.level))].sort((a, b) => a - b);
  return levels.map((level) => ({
    level,
    items: items.filter((item) => item.level === level),
  }));
}

function skillProduces(skill: SkillId): Set<string> {
  const ids = new Set<string>();
  for (const node of NODES) if (node.skill === skill) ids.add(node.id);
  for (const recipe of RECIPES) {
    if (recipe.skill !== skill) continue;
    for (const output of recipe.outputs) ids.add(output.id);
  }
  return ids;
}

export interface UsedBy {
  id: string;
  title: string;
  skill: SkillId;
  level: number;
}

/** Cross-skill tools that consume this skill's outputs. Not candidates for the Next row. */
export function usedBy(skill: SkillId): UsedBy[] {
  const made = skillProduces(skill);
  const rows: UsedBy[] = [];
  for (const recipe of RECIPES) {
    if (recipe.skill === skill || !recipe.tool) continue;
    if (!recipe.inputs.some((input) => made.has(input.id))) continue;
    const output = recipe.outputs[0];
    rows.push({
      id: recipe.id,
      title: output ? itemName(output.id) : actionTitle(recipe),
      skill: recipe.skill,
      level: recipe.level,
    });
  }
  return rows;
}

export function activityTrack(state: Save): { id: string; skill: SkillId; seconds: number } | null {
  const activity = state.activity;
  if (!activity || activity.kind === 'combat') return null;
  if (activity.kind === 'forage') {
    const pace = habitatPace(state, activity.habitatId);
    if (!pace || !state.owned.includes('Foraging')) return null;
    return { id: habitatMasteryId(activity.habitatId), skill: 'Foraging', seconds: pace.seconds };
  }
  if (activity.kind === 'gather') {
    const node = NODE_BY_ID[activity.nodeId];
    if (!node || !state.owned.includes(node.skill)) return null;
    return { id: node.id, skill: node.skill, seconds: node.seconds };
  }
  const recipe = RECIPE_BY_ID[activity.recipeId];
  if (!recipe || !state.owned.includes(recipe.skill)) return null;
  return { id: recipe.id, skill: recipe.skill, seconds: recipe.seconds };
}

/** Next Foraging level that adds an entry. Null at the cap. */
function nextForagingLevel(now: number): number | null {
  let next: number | null = null;
  for (const habitat of HABITATS) {
    for (const entry of habitat.entries) {
      const level = NODE_BY_ID[entry.nodeId].level;
      if (level > now && (next == null || level < next)) next = level;
    }
  }
  return next;
}

/**
 * A level that opens a habitat is named as that habitat.
 * Other entries at the same level keep their item names.
 */
function foragingNextLabels(level: number): string[] {
  const labels: string[] = [];
  for (const habitat of HABITATS) {
    const opensHere = NODE_BY_ID[habitat.entries[0].nodeId].level === level;
    if (opensHere) {
      labels.push(habitat.name);
      continue;
    }
    for (const entry of habitat.entries) {
      const node = NODE_BY_ID[entry.nodeId];
      if (node.level === level) labels.push(itemName(node.id));
    }
  }
  return labels;
}

function skillHalf(state: Save, skill: SkillId): string {
  const now = skillLevel(state, skill);
  if (skill === 'Foraging') {
    const next = nextForagingLevel(now);
    if (next == null) return `${skill} ${levelCapFor(skill)} (max)`;
    const names = joinNames(foragingNextLabels(next));
    const xpLeft = Math.max(0, (XP_TABLE[next] ?? 0) - (state.xp[skill] ?? 0));
    return `${names} at ${skill} ${next} (${fmt(xpLeft)} XP)`;
  }
  const groups = unlockGroups(state, skill);
  const next = groups.find((group) => group.level > now);
  if (!next) return `${skill} ${levelCapFor(skill)} (max)`;
  const names = joinNames(next.items.map((item) => item.title));
  const xpLeft = Math.max(0, (XP_TABLE[next.level] ?? 0) - (state.xp[skill] ?? 0));
  return `${names} at ${skill} ${next.level} (${fmt(xpLeft)} XP)`;
}

function masteryHalf(state: Save, id: string, skill: SkillId, seconds: number, unit = 'actions'): string {
  const mxp = state.mastery[id] ?? 0;
  const level = masteryLevel(mxp);
  const name = masteryLabel(id);
  const next = PERK_LEVELS.find((perk) => level < perk);
  if (!next) {
    return `${name} mastery ${MASTERY_CAP} (maxed): no XP falloff · +3% ${skill} XP (cap +15%)`;
  }
  const remaining = Math.max(0, masteryThreshold(next) - mxp);
  const gain = actionMasteryXp(seconds);
  const actions = gain > 0 ? Math.ceil(remaining / gain) : remaining;
  return `${name} mastery ${next}: ${PERK_LABEL[next]} (${fmt(remaining)} MXP, ${fmt(actions)} ${unit})`;
}

/** Activity-screen Next row. Null when nothing gatherable or producible is selected. */
export function activityNextLine(state: Save): string | null {
  const track = activityTrack(state);
  if (!track) return null;
  if (track.skill === 'Farming') {
    const planted = state.plots.find((plot) => plot && isPlotCrop(plot.recipeId));
    const recipe = planted ? RECIPE_BY_ID[planted.recipeId] : null;
    if (planted && recipe) {
      const seconds = planted.legacy ? recipe.seconds : recipe.seconds * HARVEST_FACTOR;
      const unit = planted.legacy ? 'actions' : 'harvests';
      return `Next: ${skillHalf(state, track.skill)} · ${masteryHalf(state, planted.recipeId, track.skill, seconds, unit)}.`;
    }
  }
  return `Next: ${skillHalf(state, track.skill)} · ${masteryHalf(state, track.id, track.skill, track.seconds)}.`;
}

/** Next row for the Enchanting screen. Mastery follows the selected mark. */
export function enchantingNextLine(state: Save, recipeId: string): string | null {
  const recipe = RECIPE_BY_ID[recipeId];
  if (!recipe || recipe.skill !== 'Enchanting') return null;
  return `Next: ${skillHalf(state, 'Enchanting')} · ${masteryHalf(state, recipeId, 'Enchanting', recipe.seconds)}.`;
}

/** Next row for one Exploration route. The running activity is a different skill. */
export function explorationNextLine(state: Save, routeId: string): string | null {
  const seconds = trackSeconds(routeId);
  if (seconds <= 0) return null;
  const skill = NODE_BY_ID[routeId]?.skill ?? RECIPE_BY_ID[routeId]?.skill;
  if (skill !== 'Exploration') return null;
  return `Next: ${skillHalf(state, 'Exploration')} · ${masteryHalf(state, routeId, 'Exploration', seconds)}.`;
}

/** Combat Next row for the selected enemy. Does not repeat the 12-kill ladder. */
export function combatNextLine(state: Save, enemyId: string): string | null {
  const enemy = ENEMY_BY_ID[enemyId];
  if (!enemy) return null;
  const kills = state.enemyKills[enemyId] ?? 0;
  const level = masteryLevel(kills * ENEMY_MASTERY_XP);
  const next = PERK_LEVELS.find((perk) => level < perk);
  if (!next) return `${enemy.name} mastery ${MASTERY_CAP} (maxed) · +25% loot coins.`;
  const reachKills = Math.ceil(masteryThreshold(next) / ENEMY_MASTERY_XP);
  const perk = enemyPerkLabel(next);
  const bonus = perk ? `${perk} from kill ${fmt(reachKills + 1)}` : '';
  return `${enemy.name} mastery ${next} in ${fmt(reachKills - kills)} kills${bonus}.`;
}

export function enemyPerkKills(): readonly number[] {
  return ENEMY_PERK_KILLS;
}

export function trackChoices(skill: SkillId): { id: string; title: string }[] {
  if (skill === 'Foraging') {
    return HABITATS.map((habitat) => ({ id: habitatMasteryId(habitat.id), title: habitat.name }));
  }
  const rows: { id: string; title: string }[] = [];
  for (const node of NODES) {
    if (node.skill === skill) rows.push({ id: node.id, title: itemName(node.id) });
  }
  for (const recipe of RECIPES) {
    if (recipe.skill === skill) rows.push({ id: recipe.id, title: actionTitle(recipe) });
  }
  return rows;
}

export function trackSeconds(id: string): number {
  const habitat = habitatByMasteryId(id);
  if (habitat) return NODE_BY_ID[habitat.entries[0].nodeId]?.seconds ?? 0;
  return NODE_BY_ID[id]?.seconds ?? RECIPE_BY_ID[id]?.seconds ?? 0;
}

/** The track's quirk as one sheet row, or nothing. */
function quirkLine(mastery: Record<string, number>, id: string, unit: (left: number) => string): { label: string; detail: string }[] {
  const quirk = QUIRK_BY_TRACK[id];
  if (!quirk) return [];
  const left = Math.max(0, masteryThreshold(quirk.level) - (mastery[id] ?? 0));
  return [{ label: `Quirk at mastery ${quirk.level} · ${quirk.name}: ${quirk.text}`, detail: left <= 0 ? 'Active' : unit(left) }];
}

export function masterySheetLines(state: Save, id: string): { label: string; detail: string }[] {
  const mxp = state.mastery[id] ?? 0;
  const level = masteryLevel(mxp);
  return [...ladderLines(state, id, mxp, level), ...quirkLine(state.mastery, id, (left) => `${fmt(left)} MXP to go`)];
}

function ladderLines(state: Save, id: string, mxp: number, level: number): { label: string; detail: string }[] {
  return PERK_LEVELS.map((perk) => {
    const reached = level >= perk;
    const remaining = Math.max(0, masteryThreshold(perk) - mxp);
    const clock = perk === 90 && reached ? overclockState(state, id) : null;
    const detail = clock
      ? clock.queued > 0
        ? `Burst running · ${clock.queued} actions left`
        : `Reached · next burst after ${Math.ceil(clock.leftMs / 60000)} min of work`
      : reached
        ? 'Reached'
        : `${fmt(remaining)} MXP to go`;
    return { label: `Mastery ${perk}: ${PERK_LABEL[perk]}`, detail };
  });
}

export function combatSheetLines(state: Save, enemyId: string): { label: string; detail: string }[] {
  const kills = state.enemyKills[enemyId] ?? 0;
  const lines = ENEMY_PERK_KILLS.map((need, index) => {
    const perk = PERK_LEVELS[index];
    return {
      label: `${fmt(need)} kills · mastery ${perk}${enemyPerkLabel(perk)}`,
      detail: kills >= need ? 'Reached' : `${fmt(need - kills)} kills to go`,
    };
  });
  lines.push(...quirkLine(state.enemyMastery, enemyId, (left) => `${fmt(Math.ceil(left / ENEMY_MASTERY_XP))} kills to go`));
  // The gate out of this enemy's area: one kill of its boss opens the next one.
  const index = AREA_DEFS.findIndex((area) => area.name === ENEMY_BY_ID[enemyId]?.area);
  const next = AREA_DEFS[index + 1];
  const gate = next ? areaGate(next.name) : null;
  if (next && gate) {
    lines.push({
      label: `First ${gate.name} kill opens ${next.name}`,
      detail: areaOpen(state.enemyKills, next.name) ? 'Reached' : 'Locked',
    });
  }
  return lines;
}
