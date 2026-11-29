import { describe, expect, it } from 'vitest';
import {
  AREA_DEFS,
  ENEMIES,
  ENEMY_BY_ID,
  ITEMS,
  XP_TABLE,
  areaDef,
  areaGate,
  areaOpen,
  enemyUnlocked,
  equipSlotFor,
  killXp,
  lockLine,
  weaponFitsStyle,
} from '../src/content';
import { equip, newGame, setFood, setSkillLevel, simulate, startCombat, stepCompletion, type Save } from '../src/engine';
import { combatSheetLines } from '../src/milestones';
import { enemyFigure } from '../src/sprites';

function fighter(level: number, weapon: string, body: string, shield: string): Save {
  const state = newGame(0);
  for (const skill of ['Attack', 'Strength', 'Defence', 'Hitpoints'] as const) setSkillLevel(state, skill, level);
  state.hp = 100 + 20 * level;
  for (const id of [weapon, body, shield]) {
    state.bank[id] = 1;
    expect(equip(state, id), id).toBe(true);
  }
  return state;
}

describe('combat areas to level 100', () => {
  it('chains six areas, each opened by the boss before it', () => {
    expect(AREA_DEFS.map((area) => area.name)).toEqual([
      'Meadow verge', 'Woodland edge', 'Quarry approaches', 'Quarry Undercroft', 'High moor', 'Ember hollow',
    ]);
    expect(AREA_DEFS.map((area) => area.ladder.length)).toEqual([5, 6, 7, 5, 5, 5]);
    expect(ENEMIES).toHaveLength(33);
    expect(AREA_DEFS.slice(1).map((area) => areaGate(area.name)?.id)).toEqual([
      'meadow.beetle', 'wood.poacher', 'quarry.serpent', 'under.warden', 'moor.giant',
    ]);
    // Levels rise through each ladder and from one area to the next, ending on a level-100 boss.
    const levels = AREA_DEFS.slice(2).flatMap((area) => area.ladder.map((id) => ENEMY_BY_ID[id].level));
    for (let i = 1; i < levels.length; i += 1) expect(levels[i]).toBeGreaterThan(levels[i - 1]);
    expect(levels[0]).toBe(16);
    expect(levels[levels.length - 1]).toBe(100);
    for (const enemy of ENEMIES) {
      for (const drop of enemy.drops) expect(ITEMS[drop.itemId], `${enemy.id} drops ${drop.itemId}`).toBeDefined();
      expect(enemyFigure(enemy.id)).toContain(`data-art="${enemy.id}"`);
    }
  });

  it('opens rungs by 12 kills and the next area by one boss kill', () => {
    const kills: Record<string, number> = {};
    expect(areaOpen(kills, 'Quarry approaches')).toBe(false);
    expect(lockLine(kills, 'quarry.lizard')).toBe('Kill the Hedge poacher to open Quarry approaches.');
    kills['wood.poacher'] = 1;
    expect(enemyUnlocked(kills, 'quarry.lizard')).toBe(true);
    expect(enemyUnlocked(kills, 'quarry.toad')).toBe(false);
    expect(lockLine(kills, 'quarry.toad')).toBe('Kill 12 scree lizards to unlock (0/12)');
    kills['quarry.lizard'] = 12;
    expect(enemyUnlocked(kills, 'quarry.toad')).toBe(true);
    expect(lockLine({ ...kills, 'quarry.shellback': 12, 'quarry.leech': 3 }, 'quarry.ram')).toBe('Kill 12 pool leeches to unlock (3/12)');
    expect(enemyUnlocked(kills, 'quarry.serpent')).toBe(false);
    expect(areaOpen(kills, 'Quarry Undercroft')).toBe(false);
    kills['quarry.serpent'] = 1;
    // The boss kill opens the next area and every rung behind it.
    expect(areaOpen(kills, 'Quarry Undercroft')).toBe(true);
    expect(enemyUnlocked(kills, 'quarry.stalker')).toBe(true);
    expect(enemyUnlocked(kills, 'under.bat')).toBe(true);
    expect(enemyUnlocked(kills, 'under.crawler')).toBe(false);
    expect(enemyUnlocked(kills, 'moor.grouse')).toBe(false);
    const sheet = combatSheetLines({ ...newGame(0), enemyKills: kills }, 'under.bat');
    expect(sheet[sheet.length - 1]).toEqual({ label: 'First Undercroft warden kill opens High moor', detail: 'Locked' });
    expect(combatSheetLines(newGame(0), 'hollow.guardian')).toHaveLength(10);
  });

  it('scales kill XP with enemy level and leaves the first eleven enemies at 120', () => {
    for (const enemy of ENEMIES.filter((row) => row.level <= 14)) expect(enemy.xp, enemy.id).toBe(120);
    expect([16, 19, 20, 39, 40, 60, 80, 100].map(killXp)).toEqual([120, 120, 173, 173, 300, 462, 686, 969]);
    const state = fighter(60, 'gear.melee.cobalt_sword', 'gear.armour.cobalt_body', 'gear.shield.cobalt');
    state.enemyKills['under.warden'] = 1;
    expect(startCombat(state, 'moor.grouse', 'Strength')).toBe(true);
    const before = { ...state.xp };
    expect(stepCompletion(state).type).toBe('kill');
    // Level 52 pays 300 to the style and a fifth of that to Hitpoints. Combat now trains past 40.
    expect((state.xp.Strength ?? 0) - (before.Strength ?? 0)).toBeCloseTo(300, 3);
    expect((state.xp.Hitpoints ?? 0) - (before.Hitpoints ?? 0)).toBeCloseTo(60, 3);
    expect(state.xp.Strength).toBeGreaterThan(XP_TABLE[60]);
  });

  it('lets a player with the matching gear tier and a stack of food farm each new boss for an hour', () => {
    const cases: [string, number, string, string, string][] = [
      ['quarry.serpent', 30, 'gear.melee.iron_sword', 'gear.armour.iron_body', 'gear.shield.bronze'],
      ['under.warden', 50, 'gear.melee.blackiron_sword', 'gear.armour.blackiron_body', 'gear.shield.blackiron'],
      ['moor.giant', 75, 'gear.melee.cobalt_sword', 'gear.armour.cobalt_body', 'gear.shield.cobalt'],
      ['hollow.guardian', 100, 'gear.melee.heartstone_blade', 'gear.armour.emberforged_body', 'gear.shield.emberforged'],
    ];
    for (const [boss, level, weapon, body, shield] of cases) {
      const state = fighter(level, weapon, body, shield);
      state.rngState = 11;
      for (const id of areaDef(ENEMY_BY_ID[boss].area)!.ladder) state.enemyKills[id] = 12;
      state.bank['food.baked_carp'] = 60;
      expect(setFood(state, 'food.baked_carp')).toBe(true);
      expect(startCombat(state, boss, 'Attack'), boss).toBe(true);
      simulate(state, 60 * 60 * 1000);
      expect(state.paused, `${boss} paused`).toBe(false);
      expect(state.stats.kills, boss).toBeGreaterThan(200);
      // Regen covers most of it; an hour costs well under the stack.
      expect(state.bank['food.baked_carp'] ?? 0, `${boss} food left`).toBeGreaterThan(20);
    }
  });

  it('wears Undercroft gear in the ordinary slots', () => {
    expect(equipSlotFor('enc.gear.melee.quarry_undercroft_blade')).toBe('weapon');
    expect(equipSlotFor('enc.gear.armour.quarry_undercroft_cuirass')).toBe('body');
    expect(equipSlotFor('enc.gear.shield.quarry_undercroft_shield')).toBe('shield');
    expect(equipSlotFor('enc.mat.undercroft_iron')).toBeNull();
    expect(weaponFitsStyle('enc.gear.magic.quarry_undercroft_staff', 'Magic')).toBe(true);
    expect(weaponFitsStyle('enc.gear.melee.quarry_undercroft_blade', 'Attack')).toBe(true);
    expect(ITEMS['enc.gear.melee.quarry_undercroft_blade']).toMatchObject({ acc: 12, pow: 12 });
    expect(ITEMS['enc.gear.armour.quarry_undercroft_cuirass'].grd).toBe(11);
  });
});
