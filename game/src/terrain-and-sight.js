// Glassharbor Tactics — terrain queries, line of sight, and cover.
// Cover is directional: kelp hides you from every side, while a glass
// crate only protects you when it sits between you and the shooter.
// That single rule makes flanking around crates a real decision.

import { TERRAIN, COLS, ROWS } from './classes-and-enemies.js';

export const key = (x, y) => x + ',' + y;
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function tileAt(state, x, y) {
  if (!inBoard(x, y)) return '#';
  return state.tiles[y][x];
}

export function terrainAt(state, x, y) {
  return TERRAIN[tileAt(state, x, y)];
}

export function unitAt(state, x, y) {
  return state.units.find(u => u.alive && u.x === x && u.y === y) || null;
}

export function isPassable(state, x, y) {
  if (!inBoard(x, y)) return false;
  const t = tileAt(state, x, y);
  if (t === 'c') return !state.crates[key(x, y)]; // shattered crate = open dock
  return TERRAIN[t].passable;
}

// Bresenham line between tile centres. Walls block; the endpoints
// themselves never block, so standing next to a wall is fine.
export function hasLineOfSight(state, from, to) {
  let x0 = from.x, y0 = from.y;
  const x1 = to.x, y1 = to.y;
  const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  for (let guard = 0; guard < 64; guard++) {
    if (x0 === x1 && y0 === y1) return true;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x0 += sx; }
    if (e2 < dx) { err += dx; y0 += sy; }
    if (x0 === x1 && y0 === y1) return true;
    if (tileAt(state, x0, y0) === '#') return false;
  }
  return true;
}

// Why a shot is impossible, in words the preview panel can show.
export function shotBlockReason(state, attacker, target, range, lobbed) {
  const d = manhattan(attacker, target);
  if (d < range[0]) return 'Too close — minimum range ' + range[0] + '.';
  if (d > range[1]) return 'Out of range — ' + d + ' tiles, max ' + range[1] + '.';
  if (!lobbed && range[1] > 1 && !hasLineOfSight(state, attacker, target)) {
    return 'No line of sight — a stone wall blocks the shot.';
  }
  return null;
}

// Effective weapon range from a tile: the gantry stretches ranged arms.
export function rangeFrom(state, unit, x, y) {
  const def = unit.def;
  let max = def.range[1];
  if (max > 1 && tileAt(state, x, y) === 'g') max += 1;
  return [def.range[0], max];
}

// Cover protecting `defender` against a shot from `attackerPos`.
// Returns { amount, source } with source naming the terrain for the log.
export function coverAgainst(state, attackerPos, defender) {
  const here = tileAt(state, defender.x, defender.y);
  if (here === 'k') return { amount: 25, source: 'kelp grove' };
  // Crate cover: a living crate adjacent to the defender on the side
  // facing the attacker.
  const dx = Math.sign(attackerPos.x - defender.x);
  const dy = Math.sign(attackerPos.y - defender.y);
  const probes = [];
  if (dx !== 0) probes.push([defender.x + dx, defender.y]);
  if (dy !== 0) probes.push([defender.x, defender.y + dy]);
  if (dx !== 0 && dy !== 0) probes.push([defender.x + dx, defender.y + dy]);
  for (const [cx, cy] of probes) {
    if (tileAt(state, cx, cy) === 'c' && state.crates[key(cx, cy)]) {
      return { amount: 25, source: 'glass crate' };
    }
  }
  return { amount: 0, source: null };
}

// Best cover a tile offers against the nearest threat — used by the AI
// to value destinations without knowing who will shoot first.
export function tileCoverValue(state, x, y) {
  const t = tileAt(state, x, y);
  if (t === 'k') return 25;
  if (t === 'g') return 8; // height is its own kind of safety
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const cx = x + dx, cy = y + dy;
    if (tileAt(state, cx, cy) === 'c' && state.crates[key(cx, cy)]) return 18;
  }
  return 0;
}

export function beaconTile(state) {
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (state.tiles[y][x] === 'b') return { x, y };
    }
  }
  return null;
}
