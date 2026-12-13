// Glassharbor Tactics — movement pathfinding.
// Dijkstra over the 12x9 board with terrain costs (tide costs 2).
// A unit may slip past allies but never through an enemy, and may not
// end its move on an occupied tile. The same reachable-set powers the
// blue move overlay, hover path preview, and enemy AI planning, so
// what the player sees is exactly what the AI can do.

import { COLS, ROWS } from './classes-and-enemies.js';
import { key, inBoard, isPassable, terrainAt, unitAt } from './terrain-and-sight.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Returns a Map of "x,y" -> { x, y, cost, path:[{x,y}...] } for every
// tile the unit can END a move on with `movePoints` movement.
export function reachableTiles(state, unit, movePoints) {
  const result = new Map();
  if (movePoints <= 0) return result;
  const best = new Map();
  const startKey = key(unit.x, unit.y);
  best.set(startKey, 0);
  const prev = new Map();
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (queue.length) {
    // Tiny board: a linear-scan priority queue is plenty fast.
    let bi = 0;
    for (let i = 1; i < queue.length; i++) if (queue[i].cost < queue[bi].cost) bi = i;
    const cur = queue.splice(bi, 1)[0];
    if (cur.cost > (best.get(key(cur.x, cur.y)) ?? Infinity)) continue;
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBoard(nx, ny) || !isPassable(state, nx, ny)) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue; // enemies block
      const step = terrainAt(state, nx, ny).move;
      const cost = cur.cost + step;
      if (cost > movePoints) continue;
      const k = key(nx, ny);
      if (cost < (best.get(k) ?? Infinity)) {
        best.set(k, cost);
        prev.set(k, key(cur.x, cur.y));
        queue.push({ x: nx, y: ny, cost });
      }
    }
  }
  for (const [k, cost] of best) {
    if (k === startKey || cost === 0) continue;
    const [x, y] = k.split(',').map(Number);
    if (unitAt(state, x, y)) continue; // may pass allies, not stop on them
    // Rebuild the path for tweening and hover preview.
    const path = [];
    let ck = k;
    while (ck && ck !== startKey) {
      const [px, py] = ck.split(',').map(Number);
      path.unshift({ x: px, y: py });
      ck = prev.get(ck);
    }
    result.set(k, { x, y, cost, path });
  }
  return result;
}

// Cheapest route toward a goal tile even when it is out of one move's
// reach — used by the AI to advance with purpose. Returns the furthest
// reachable tile along the best route, or null.
export function advanceToward(state, unit, movePoints, goal) {
  const reach = reachableTiles(state, unit, movePoints);
  let bestTile = null;
  let bestScore = Infinity;
  for (const t of reach.values()) {
    const dist = Math.abs(t.x - goal.x) + Math.abs(t.y - goal.y);
    const score = dist * 10 - t.cost; // prefer progress, then spending move
    if (score < bestScore) { bestScore = score; bestTile = t; }
  }
  return bestTile;
}

export function tilesInRadius(cx, cy, radius) {
  const out = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (Math.abs(x - cx) + Math.abs(y - cy) <= radius) out.push({ x, y });
    }
  }
  return out;
}
