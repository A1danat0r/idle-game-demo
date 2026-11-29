/**
 * Mastery quirks. A quirk belongs to one node, recipe, habitat or enemy and switches on when
 * that track's mastery reaches its level. It is added on top of the ten-step ladder, not in place of a step,
 * so each can be tried without losing anything. The engine applies them; this file only says what they are.
 */
import { masteryLevel } from './mastery';

export interface QuirkDef {
  /** Mastery track id: a node, a recipe, `forage.<habitat>`, or an enemy id. */
  track: string;
  level: number;
  name: string;
  text: string;
  /** Read from enemy mastery, not node mastery. */
  enemy?: boolean;
}

export const QUIRKS: readonly QuirkDef[] = [
  { track: 'mat.wood.pine', level: 50, name: 'Kindling', text: 'every 10th pine log also brings 2 charcoal' },
  { track: 'mat.wood.oak', level: 60, name: 'Seasoned', text: 'oak keeps its Momentum for 10 minutes after you leave it' },
  { track: 'mat.wood.heartwood', level: 100, name: 'Heart of the grove', text: 'while you chop it, other gathering skills build rest twice as fast' },
  { track: 'mat.fish.minnow', level: 40, name: 'Live bait', text: 'with 100 minnows banked, other fish give +2% pearl chance; each pearl uses a minnow' },
  { track: 'mat.fish.eel', level: 70, name: 'Rendered', text: 'each pearl found while eeling also gives 1 eel oil' },
  { track: 'mat.ore.copper', level: 50, name: 'Twin veins', text: 'a copper seam drops the same bonus in tin' },
  { track: 'mat.ore.tin', level: 50, name: 'Twin veins', text: 'a tin seam drops the same bonus in copper' },
  { track: 'mat.fuel.coal', level: 60, name: 'Hot seam', text: 'a coal seam makes your next 10 minutes of Smithing 10% faster' },
  { track: 'mat.crystal.heartstone', level: 100, name: 'Fault line', text: 'seams crack every 8th swing, not every 10th' },
  { track: 'forage.meadow', level: 50, name: 'Know the ground', text: 'favour one entry here to double its odds' },
  { track: 'forage.hollow', level: 100, name: 'Second sight', text: 'every tick here rolls a second item' },
  { track: 'recipe.mat.fibre.flax', level: 60, name: 'Self-seeding', text: 'half of flax harvests return the seed' },
  { track: 'recipe.farm.compost', level: 40, name: 'Rich mix', text: 'composted plots yield 1.35× instead of 1.25×' },
  { track: 'recipe.mat.fuel.charcoal', level: 50, name: 'Slow burn', text: 'charcoal makes 3, not 2' },
  { track: 'recipe.mat.bar.bronze', level: 50, name: 'Recast', text: 'Banked coals is twice as likely on bronze' },
  { track: 'recipe.mat.bar.steel', level: 70, name: 'Clean pour', text: 'every 20th steel bar uses no ore' },
  { track: 'recipe.supply.exploration.route_kit', level: 60, name: 'Well packed', text: '15-minute expeditions do not use up the kit' },
  { track: 'recipe.supply.tonic.herbal', level: 50, name: 'Taster', text: 'herbal tonic can be slotted as food and heals 60' },
  { track: 'recipe.mark.grove', level: 50, name: 'Deep study', text: 'every 10th study gives 1 extra Glimmer' },
  { track: 'activity.exploration.stream_survey', level: 70, name: 'Shortcut', text: 'an 8-hour trip comes home in 7 with the full haul' },
  { track: 'meadow.beetle', level: 50, name: 'Shell collector', text: 'carapace drops 1 in 6, not 1 in 8', enemy: true },
  { track: 'wood.poacher', level: 100, name: 'Bounty', text: 'coins from this kill are doubled', enemy: true },
];

export const QUIRK_BY_TRACK: Record<string, QuirkDef> = Object.fromEntries(QUIRKS.map((quirk) => [quirk.track, quirk]));

/** True when this track has a quirk and its mastery has reached it. Pass the map the track lives in. */
export function quirkActive(mastery: Record<string, number>, track: string): boolean {
  const quirk = QUIRK_BY_TRACK[track];
  return !!quirk && masteryLevel(mastery[track] ?? 0) >= quirk.level;
}

export const KINDLING_EVERY = 10;
export const SEASONED_MS = 10 * 60 * 1000;
export const BAIT_STOCK = 100;
export const BAIT_BONUS = 0.02;
export const HOT_SEAM_MS = 10 * 60 * 1000;
export const HOT_FORGE_CAP_MS = 60 * 60 * 1000;
export const HOT_FORGE_FACTOR = 0.9;
export const FAULT_LINE_EVERY = 8;
export const RICH_MIX = 1.35;
export const CLEAN_POUR_EVERY = 20;
export const TASTER_HEAL = 60;
export const TASTER_ID = 'supply.tonic.herbal';
export const DEEP_STUDY_EVERY = 10;
export const SHORTCUT_MS = 7 * 60 * 60 * 1000;

/** Counters and timers the quirks need. All optional; a save with no quirk active has none of it. */
export interface QuirkState {
  kindling?: number;
  pour?: number;
  study?: number;
  /** Milliseconds of faster Smithing still banked from coal seams. */
  hotForgeMs?: number;
  /** Oak streak held after leaving, and the played-time stamp when it was left. */
  seasoned?: { n: number; at: number };
  /** Favoured entry per habitat. */
  favoured?: Record<string, string>;
}
