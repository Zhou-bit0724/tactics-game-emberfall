// ai.js — the Ashen Host's brain. Simple but sensible: take a kill when
// offered, gang up on the weakest knight in reach, prefer cover and high
// ground, and otherwise advance on the nearest lantern.

import { CLASSES } from './config.js';
import { reachableTiles, terrainAt, manhattan } from './pathfinding.js';
import { forecast, attackTargetsFrom } from './combat.js';
import { living } from './state.js';

/** Score one (tile, target) attack: expected damage, kills, safety. */
function attackScore(state, unit, tile, target) {
  const ghost = { ...unit, x: tile.x, y: tile.y };
  const fc = forecast(state, ghost, target);
  let score = (fc.hit / 100) * fc.dmg * 2;
  if (fc.lethal) score += 60;                                  // finish them
  score += (1 - target.hp / target.maxHp) * 14;                // focus the wounded
  if (target.cls === 'cleric' || target.cls === 'mage') score += 7; // hunt the soft
  if (fc.counter) score -= (fc.counter.hit / 100) * fc.counter.dmg * 1.1;
  const ground = terrainAt(state, tile.x, tile.y);
  score += ground.cover * 0.12 + ground.def * 1.5;             // stand somewhere safe
  score -= tile.cost * 0.15;
  return score;
}

/**
 * Plan one enemy's whole activation.
 * Returns { path: [tiles], target: unit|null, ability: 'nova'|'venom'|null }.
 * The boss novas when knights crowd it; spitters poison healthy targets.
 */
export function planEnemyActivation(state, unit) {
  const knights = living(state, 'player');
  if (!knights.length) return { path: [{ x: unit.x, y: unit.y }], target: null };
  const reachable = reachableTiles(state, unit);

  // Boss special: Ash Nova when two or more knights stand beside it.
  if (unit.cls === 'herald' && unit.cooldown === 0) {
    const beside = knights.filter((k) => manhattan(k.x, k.y, unit.x, unit.y) === 1);
    if (beside.length >= 2) return { path: [{ x: unit.x, y: unit.y }], target: null, ability: 'nova' };
  }

  // Best attack from any reachable tile.
  let best = null;
  for (const tile of reachable.values()) {
    for (const target of attackTargetsFrom(state, unit, tile.x, tile.y)) {
      const score = attackScore(state, unit, tile, target);
      if (!best || score > best.score) best = { tile, target, score };
    }
  }
  if (best) {
    const ability = unit.cls === 'spitter' && unit.cooldown === 0
      && best.target.hp > best.target.maxHp * 0.6 && !best.target.statuses.poison
      ? 'venom' : null;
    return { tile: best.tile, reachable, target: best.target, ability };
  }

  // No attack in reach: advance toward the nearest knight, favouring cover,
  // and stop at a tile that threatens them next turn.
  let bestTile = { x: unit.x, y: unit.y, cost: 0 };
  let bestScore = -Infinity;
  for (const tile of reachable.values()) {
    const nearest = Math.min(...knights.map((k) => manhattan(tile.x, tile.y, k.x, k.y)));
    const ground = terrainAt(state, tile.x, tile.y);
    let score = -nearest * 3 + ground.cover * 0.1 + ground.def;
    // Ranged units keep a little distance instead of hugging knights.
    if (CLASSES[unit.cls].range[0] >= 2 && nearest < 2) score -= 8;
    if (score > bestScore) { bestScore = score; bestTile = tile; }
  }
  return { tile: bestTile, reachable, target: null };
}

/** Tiles the whole enemy host threatens next turn (for the danger overlay). */
export function threatTiles(state) {
  const threatened = new Set();
  for (const foe of living(state, 'enemy')) {
    const reach = reachableTiles(state, foe);
    const range = CLASSES[foe.cls].range;
    for (const tile of reach.values()) {
      for (let y = tile.y - range[1]; y <= tile.y + range[1]; y++) {
        for (let x = tile.x - range[1]; x <= tile.x + range[1]; x++) {
          const d = manhattan(tile.x, tile.y, x, y);
          if (d >= range[0] && d <= range[1]) threatened.add(`${x},${y}`);
        }
      }
    }
  }
  return threatened;
}
