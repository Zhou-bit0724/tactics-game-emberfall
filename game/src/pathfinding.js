// pathfinding.js — grid maths: terrain lookup, Dijkstra movement range,
// path reconstruction, attack-range diamonds and line of sight.

import { BOARD_W, BOARD_H, TERRAIN } from './config.js';

export const key = (x, y) => `${x},${y}`;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

export function terrainAt(state, x, y) {
  if (!inBounds(x, y)) return TERRAIN['#'];
  return TERRAIN[state.grid[y][x]] || TERRAIN['.'];
}

export function unitAt(state, x, y) {
  return state.units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * Every tile `unit` can reach this turn, with the cheapest cost and parent
 * tile for path drawing. Enemies block passage entirely; allies may be
 * passed through but not stopped on (classic tactics rules).
 */
export function reachableTiles(state, unit) {
  const start = key(unit.x, unit.y);
  const best = new Map([[start, { x: unit.x, y: unit.y, cost: 0, prev: null }]]);
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (cur.cost > best.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const step = terrainAt(state, nx, ny).cost;
      if (step >= 99) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue; // foes block
      const cost = cur.cost + step;
      if (cost > unit.move) continue;
      const k = key(nx, ny);
      if (!best.has(k) || cost < best.get(k).cost) {
        best.set(k, { x: nx, y: ny, cost, prev: key(cur.x, cur.y) });
        frontier.push({ x: nx, y: ny, cost });
      }
    }
  }
  // You may pass through allies, but the tile you end on must be empty.
  for (const [k, tile] of best) {
    const occupant = unitAt(state, tile.x, tile.y);
    if (occupant && occupant !== unit) best.delete(k);
  }
  return best;
}

/** Rebuild the tile-by-tile path from a reachableTiles() result. */
export function pathTo(reachable, x, y) {
  const path = [];
  let k = key(x, y);
  while (k && reachable.has(k)) {
    const tile = reachable.get(k);
    path.unshift({ x: tile.x, y: tile.y });
    k = tile.prev;
  }
  return path;
}

/** All tiles whose Manhattan distance from (x,y) lies in [min, max]. */
export function tilesInRange(x, y, min, max) {
  const tiles = [];
  for (let ty = y - max; ty <= y + max; ty++) {
    for (let tx = x - max; tx <= x + max; tx++) {
      if (!inBounds(tx, ty)) continue;
      const d = manhattan(x, y, tx, ty);
      if (d >= min && d <= max) tiles.push({ x: tx, y: ty });
    }
  }
  return tiles;
}

/**
 * Line of sight for ranged attacks: ruined walls block the shot.
 * Forest does not block — it grants cover instead (see combat.js).
 */
export function hasLineOfSight(state, ax, ay, bx, by) {
  const steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 2;
  for (let i = 1; i < steps; i++) {
    const x = Math.round(ax + ((bx - ax) * i) / steps);
    const y = Math.round(ay + ((by - ay) * i) / steps);
    if ((x === ax && y === ay) || (x === bx && y === by)) continue;
    if (terrainAt(state, x, y).id === 'wall') return false;
  }
  return true;
}

/** True when (x,y) is inside a class range band and the shot is not walled off. */
export function canReach(state, fromX, fromY, target, range) {
  const d = manhattan(fromX, fromY, target.x, target.y);
  if (d < range[0] || d > range[1]) return false;
  if (range[1] > 1 && !hasLineOfSight(state, fromX, fromY, target.x, target.y)) return false;
  return true;
}
