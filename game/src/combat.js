// combat.js — damage forecasts, attack resolution, counterattacks,
// abilities, healing and experience. Every number the forecast card shows
// is computed here, so the preview never lies about the resolution.

import { CLASSES } from './config.js';
import { terrainAt, canReach, manhattan } from './pathfinding.js';
import { living, log } from './state.js';

/** Allies standing beside a unit: +5% hit each (max +10) — positioning pays. */
export function supportBonus(state, unit) {
  const neighbours = living(state, unit.side).filter(
    (u) => u !== unit && manhattan(u.x, u.y, unit.x, unit.y) === 1);
  return Math.min(10, neighbours.length * 5);
}

function effectiveDef(state, unit) {
  return unit.def + terrainAt(state, unit.x, unit.y).def + (unit.statuses.shield ? 3 : 0);
}

/**
 * The full forecast for attacker → defender from the attacker's current tile.
 * opts: { pierce } ignores cover, { mult } scales damage (abilities).
 * Returns hit%, damage, crit%, the counterattack (if any) and plain-English
 * notes explaining every modifier — so a miss always has a visible reason.
 */
export function forecast(state, attacker, defender, opts = {}) {
  const aCls = CLASSES[attacker.cls];
  const notes = [];
  let hit = aCls.hit + supportBonus(state, attacker);
  if (supportBonus(state, attacker)) notes.push(`allies beside ${attacker.name}: +${supportBonus(state, attacker)}% hit`);
  const aGround = terrainAt(state, attacker.x, attacker.y);
  const dGround = terrainAt(state, defender.x, defender.y);
  if (aGround.id === 'hill') { hit += 10; notes.push('high ground: +10% hit, +1 damage'); }
  if (!opts.pierce && dGround.cover) {
    hit -= dGround.cover;
    notes.push(`${dGround.name.toLowerCase()} cover: −${dGround.cover}% hit`);
  }
  if (opts.pierce) notes.push('piercing shot ignores cover');
  if (defender.statuses.smoked) { hit -= 30; notes.push('smoke: −30% hit'); }
  hit = Math.max(5, Math.min(100, hit));

  let dmg = attacker.atk + (attacker.statuses.blessed ? 2 : 0)
    + (aGround.id === 'hill' ? 1 : 0) - effectiveDef(state, defender);
  if (defender.statuses.shield) notes.push('aegis shield: −3 damage');
  dmg = Math.max(1, Math.round(dmg * (opts.mult || 1)));

  let counter = null;
  const dCls = CLASSES[defender.cls];
  if (defender.hp > dmg * 0 && canReach(state, defender.x, defender.y, attacker, dCls.range)
      && defender.hp - dmg > 0) {
    const back = forecastNoCounter(state, defender, attacker);
    counter = { hit: back.hit, dmg: back.dmg };
  } else if (defender.hp - dmg <= 0) {
    notes.push('a hit would finish them — no counterattack');
  }
  return { hit, dmg, crit: aCls.crit, counter, notes, lethal: dmg >= defender.hp };
}

function forecastNoCounter(state, attacker, defender) {
  const aCls = CLASSES[attacker.cls];
  let hit = aCls.hit + supportBonus(state, attacker);
  if (terrainAt(state, attacker.x, attacker.y).id === 'hill') hit += 10;
  hit -= terrainAt(state, defender.x, defender.y).cover;
  if (defender.statuses.smoked) hit -= 30;
  const dmg = Math.max(1, attacker.atk + (attacker.statuses.blessed ? 2 : 0)
    - effectiveDef(state, defender));
  return { hit: Math.max(5, Math.min(100, hit)), dmg };
}

/** Why a shot missed, in words, for the log and floating text. */
function missReason(state, defender, fc) {
  const ground = terrainAt(state, defender.x, defender.y);
  if (defender.statuses.smoked) return 'lost in the smoke';
  if (ground.id === 'forest') return 'the pines swallowed the shot';
  if (ground.id === 'hill') return 'ducked behind the ridge';
  if (fc.hit >= 85) return 'a whisker wide — cruel luck';
  return 'dodged aside';
}

/**
 * Resolve one attack (and the counterattack). Returns a list of visual
 * events for main.js to animate: {type:'hit'|'miss'|'crit'|'death', unit, text}
 * and writes the story into the battle log.
 */
export function resolveAttack(state, attacker, defender, opts = {}) {
  const events = [];
  const fc = forecast(state, attacker, defender, opts);
  const strike = (from, to, f, isCounter) => {
    if (from.side === 'player') state.stats.shots++;
    const roll = Math.random() * 100;
    if (roll < f.hit) {
      const crit = Math.random() * 100 < CLASSES[from.cls].crit;
      const dmg = crit ? Math.ceil(f.dmg * 1.5) : f.dmg;
      to.hp -= dmg; to.flash = 1;
      if (from.side === 'player') { state.stats.dealt += dmg; state.stats.hits++; }
      if (to.side === 'player') state.stats.taken += dmg;
      events.push({ type: crit ? 'crit' : 'hit', unit: to, from, text: crit ? `${dmg} CRIT!` : `−${dmg}` });
      log(state, `${isCounter ? '↩ Counter: ' : ''}${from.name} hits ${to.name} for ${dmg}${crit ? ' — a critical blow!' : ''}.`,
        from.side === 'player' ? 'good' : 'bad');
      if (to.hp <= 0) {
        events.push({ type: 'death', unit: to, from, text: 'fallen' });
        log(state, `${to.name} falls${to.side === 'enemy' ? ' into ash' : ''}!`, to.side === 'enemy' ? 'good' : 'bad');
        if (to.side === 'enemy') { state.stats.kills++; gainXp(state, from, 34); }
        if (to.side === 'player') state.stats.lost++;
      } else if (from.side === 'player') gainXp(state, from, 12);
    } else {
      events.push({ type: 'miss', unit: to, from, text: 'MISS' });
      log(state, `${from.name} misses ${to.name} (${f.hit}%) — ${missReason(state, to, f)}.`,
        from.side === 'player' ? 'bad' : 'good');
      if (from.side === 'player') gainXp(state, from, 6);
    }
  };
  strike(attacker, defender, fc, false);
  if (defender.hp > 0 && fc.counter) {
    const back = forecastNoCounter(state, defender, attacker);
    strike(defender, attacker, { ...back, crit: CLASSES[defender.cls].crit }, true);
  }
  return events;
}

/** Experience and level-ups: +1 attack, +2 max HP (and heal 2), sometimes +1 defence. */
export function gainXp(state, unit, amount) {
  if (unit.side !== 'player' || unit.hp <= 0) return null;
  unit.xp += amount;
  if (unit.xp >= 100) {
    unit.xp -= 100; unit.level++;
    unit.atk += 1; unit.maxHp += 2; unit.hp = Math.min(unit.maxHp, unit.hp + 4);
    if (unit.level % 2 === 0) unit.def += 1;
    log(state, `★ ${unit.name} reaches level ${unit.level}! (+1 attack, +2 HP)`, 'note');
    return unit;
  }
  return null;
}

/** Enemies the unit could attack from a given tile (defaults to its own). */
export function attackTargetsFrom(state, unit, x = unit.x, y = unit.y, range = CLASSES[unit.cls].range) {
  return living(state, unit.side === 'player' ? 'enemy' : 'player')
    .filter((foe) => canReach(state, x, y, foe, range));
}

/** Allies the cleric could mend from her current tile. */
export function healTargets(state, unit) {
  return living(state, unit.side)
    .filter((ally) => manhattan(unit.x, unit.y, ally.x, ally.y) <= 2 && ally.hp < ally.maxHp);
}
