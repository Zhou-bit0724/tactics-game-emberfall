// state.js — building a battle: units from a mission, turn bookkeeping,
// status effects ticking, and win/lose checks.

import { CLASSES, PLAYER_SQUAD } from './config.js';

let nextId = 1;

export function makeUnit(cls, name, side, x, y) {
  const c = CLASSES[cls];
  return {
    id: nextId++, cls, name, side, x, y,
    px: x, py: y,               // pixel-space position for smooth movement
    hp: c.hp, maxHp: c.hp,
    atk: c.atk, def: c.def, move: c.move,
    level: 1, xp: 0,
    acted: false, moved: false, cooldown: 0,
    statuses: {},                // burn / poison / shield / blessed / smoked
    flash: 0,                    // hit-flash timer for the renderer
  };
}

/** A fresh battle state for one mission. Player squad keeps names across missions. */
export function createBattle(mission, missionIndex) {
  nextId = 1;
  const units = [];
  mission.player.forEach((spot, i) => {
    const member = PLAYER_SQUAD[i];
    units.push(makeUnit(member.cls, member.name, 'player', spot.x, spot.y));
  });
  for (const e of mission.enemies) units.push(makeUnit(e.cls, e.name, 'enemy', e.x, e.y));
  return {
    mission, missionIndex,
    grid: mission.grid,
    units,
    turn: 1,
    phase: 'player',             // 'player' | 'enemy' | 'over'
    reinforced: false,
    stats: { dealt: 0, taken: 0, kills: 0, lost: 0, hits: 0, shots: 0 },
    log: [],
    result: null,                // 'victory' | 'defeat'
  };
}

export const living = (state, side) =>
  state.units.filter((u) => u.hp > 0 && (!side || u.side === side));

export const unitById = (state, id) => state.units.find((u) => u.id === id) || null;

/** Add a line to the battle log (kept short; the UI shows the last two). */
export function log(state, text, kind = '') {
  state.log.push({ text, kind });
  if (state.log.length > 40) state.log.shift();
}

/**
 * Start-of-phase upkeep for one side: shrine healing, vent burns,
 * damage-over-time statuses, cooldowns, and refreshing who may act.
 * Returns event strings for floating text: [{unit, text, kind}].
 */
export function phaseUpkeep(state, side, terrainAtFn) {
  const events = [];
  for (const u of living(state, side)) {
    u.acted = false; u.moved = false;
    if (u.cooldown > 0) u.cooldown--;
    const ground = terrainAtFn(state, u.x, u.y).id;
    if (ground === 'shrine' && u.hp < u.maxHp) {
      u.hp = Math.min(u.maxHp, u.hp + 4);
      events.push({ unit: u, text: '+4 shrine', kind: 'heal' });
    }
    if (ground === 'vent') {
      u.hp -= 3;
      events.push({ unit: u, text: '−3 vent', kind: 'hurt' });
    }
    for (const dot of ['burn', 'poison']) {
      if (u.statuses[dot]) {
        u.hp -= u.statuses[dot];
        events.push({ unit: u, text: `−${u.statuses[dot]} ${dot}`, kind: 'hurt' });
        delete u.statuses[dot];
      }
    }
    if (side === 'player') { delete u.statuses.shield; delete u.statuses.smoked; }
  }
  return events;
}

/** Has the battle ended? Sets state.result and returns it (or null). */
export function checkBattleEnd(state) {
  if (state.result) return state.result;
  const players = living(state, 'player').length;
  const enemies = living(state, 'enemy');
  const obj = state.mission.objective;
  if (players === 0) state.result = 'defeat';
  else if (enemies.length === 0) state.result = 'victory';
  else if (obj.type === 'boss' && !enemies.some((u) => u.cls === 'herald')) state.result = 'victory';
  else if (obj.type === 'survive' && state.turn > obj.turns) state.result = 'victory';
  if (state.result) state.phase = 'over';
  return state.result;
}

/** Stars for the victory screen: speed and keeping the squad alive. */
export function victoryStars(state) {
  let stars = 1;
  if (state.stats.lost === 0) stars++;
  if (state.turn <= 6) stars++;
  return stars;
}
