import { describe, expect, it } from 'vitest';
import {
  REST_CAP_MS,
  actionDurationMs,
  advanceOpenTab,
  bestActionLevel,
  creditOffline,
  deserialize,
  newGame,
  restedFor,
  restedMs,
  serialize,
  setSkillLevel,
  startGather,
  stopActivity,
  type Save,
} from '../src/engine';
import { mainHtml, type View } from '../src/ui';

const PINE = 'mat.wood.pine';
const MAPLE = 'mat.wood.maple';
const HOUR = 3_600_000;

function woodcutter(): Save {
  const state = newGame(0);
  setSkillLevel(state, 'Woodcutting', 10);
  state.nodes.push(MAPLE);
  state.mastery = {};
  return state;
}

/** Tick the open tab in 1s steps until one action lands. Returns the XP it gave. */
function oneOnlineAction(state: Save): number {
  const before = state.xp.Woodcutting ?? 0;
  const actions = state.stats.actions;
  let now = state.lastCredited;
  while (state.stats.actions === actions) {
    now += 1_000;
    advanceOpenTab(state, now, 5_000);
  }
  return (state.xp.Woodcutting ?? 0) - before;
}

function view(): View {
  return { tab: 'skill', skill: 'Woodcutting', filter: 'all', selected: null, area: 'Meadow verge', style: null, message: '' };
}

describe('rested XP', () => {
  it('builds an eighth of the time away, up to one hour, only for skills not being worked', () => {
    const idle = woodcutter();
    creditOffline(idle, 2 * HOUR);
    expect(restedMs(idle, 'Woodcutting')).toBe(15 * 60_000);
    creditOffline(idle, 30 * HOUR);
    expect(restedMs(idle, 'Woodcutting')).toBe(REST_CAP_MS);

    const busy = woodcutter();
    expect(startGather(busy, PINE)).toBe(true);
    creditOffline(busy, 8 * HOUR);
    expect(restedMs(busy, 'Woodcutting')).toBe(0);

    const unowned = woodcutter();
    creditOffline(unowned, 8 * HOUR);
    expect(restedMs(unowned, 'Mining')).toBe(0);
  });

  it('doubles online XP on a node other than the last one worked, and drains by action time', () => {
    const plain = woodcutter();
    startGather(plain, PINE);
    stopActivity(plain);
    startGather(plain, MAPLE);
    const baseXp = oneOnlineAction(plain);

    const rested = woodcutter();
    startGather(rested, PINE);
    stopActivity(rested);
    rested.rest!.pool.Woodcutting = 10 * 60_000;
    expect(restedFor(rested, 'Woodcutting', MAPLE)).toBe(true);
    expect(restedFor(rested, 'Woodcutting', PINE)).toBe(false);
    startGather(rested, MAPLE);
    // Read before the chop: Momentum makes the next one shorter.
    const spent = actionDurationMs(rested, MAPLE);
    expect(oneOnlineAction(rested)).toBeCloseTo(baseXp * 2, 6);
    expect(restedMs(rested, 'Woodcutting')).toBeCloseTo(10 * 60_000 - spent, 6);
  });

  it('does not double the first node ever worked in a skill', () => {
    const state = woodcutter();
    creditOffline(state, HOUR);
    expect(restedMs(state, 'Woodcutting')).toBeGreaterThan(0);
    expect(restedFor(state, 'Woodcutting', PINE)).toBe(false);
    startGather(state, PINE);
    const held = restedMs(state, 'Woodcutting');
    oneOnlineAction(state);
    expect(restedMs(state, 'Woodcutting')).toBe(held);
  });

  it('gives nothing extra when the same node is restarted', () => {
    const state = woodcutter();
    startGather(state, MAPLE);
    const base = oneOnlineAction(state);
    stopActivity(state);
    state.rest!.pool.Woodcutting = 10 * 60_000;
    startGather(state, MAPLE);
    expect(restedFor(state, 'Woodcutting', MAPLE)).toBe(false);
    expect(oneOnlineAction(state)).toBeCloseTo(base, 1);
    expect(restedMs(state, 'Woodcutting')).toBe(10 * 60_000);
  });

  it('shares one pool across the skill, so hopping nodes does not refill it', () => {
    const state = woodcutter();
    startGather(state, PINE);
    state.rest!.pool.Woodcutting = 5_000;
    stopActivity(state);
    startGather(state, MAPLE);
    oneOnlineAction(state);
    oneOnlineAction(state);
    expect(restedMs(state, 'Woodcutting')).toBe(0);
    stopActivity(state);
    startGather(state, PINE);
    expect(restedFor(state, 'Woodcutting', PINE)).toBe(false);
  });

  it('does not spend rest during offline catch-up', () => {
    const state = woodcutter();
    startGather(state, PINE);
    stopActivity(state);
    state.rest!.pool.Woodcutting = REST_CAP_MS;
    startGather(state, MAPLE);
    creditOffline(state, state.lastCredited + HOUR);
    expect(restedMs(state, 'Woodcutting')).toBe(REST_CAP_MS);
  });

  it('round-trips through the save and loads a bad rest block as empty', () => {
    const state = woodcutter();
    startGather(state, PINE);
    state.rest!.pool.Woodcutting = 1_234;
    const loaded = deserialize(serialize(state))!;
    expect(loaded.rest).toEqual({ pool: { Woodcutting: 1_234 }, last: { Woodcutting: PINE }, eligible: null });

    const raw = JSON.parse(serialize(state));
    raw.rest = { pool: { Woodcutting: 'lots' }, last: 7 };
    const bad = deserialize(JSON.stringify(raw));
    expect(bad).not.toBeNull();
    expect(bad!.rest).toEqual({ pool: {}, last: {}, eligible: null });

    delete raw.rest;
    expect(deserialize(JSON.stringify(raw))!.rest).toEqual({ pool: {}, last: {}, eligible: null });
  });

  it('tags a node row that would spend rest', () => {
    const state = woodcutter();
    startGather(state, PINE);
    state.rest!.pool.Woodcutting = 30 * 60_000;
    const html = mainHtml(state, view(), 0);
    const maple = html.slice(html.indexOf('<b>Maple'), html.indexOf('<div class="row', html.indexOf('<b>Maple')));
    expect(maple).toContain('Rested 2× XP · 30m');
  });

  it('measures falloff from the best action the level allows', () => {
    expect(bestActionLevel('Woodcutting', 9)).toBe(1);
    expect(bestActionLevel('Woodcutting', 29)).toBe(20);
    expect(bestActionLevel('Woodcutting', 30)).toBe(30);
    expect(bestActionLevel('Cooking', 30)).toBe(26);
  });
});
