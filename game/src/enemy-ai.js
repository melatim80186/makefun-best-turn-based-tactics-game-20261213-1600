// Glassharbor Tactics — the planning AI for both sides.
// For every reachable destination it scores every action available
// there: expected damage, kills, wounded-target focus, healing value,
// cover and height of the destination, hazard and overwatch danger,
// and distance to the objective. The intent telegraph shows the very
// plan this module will execute, so the dashed line never lies.
// The same planner drives the crew in simulation mode, which is how
// balance is measured: AI versus AI across missions and seeds.

import { previewAttack } from './combat-preview.js';
import { key, manhattan, tileAt, unitAt, tileCoverValue, beaconTile, shotBlockReason, rangeFrom } from './terrain-and-sight.js';
import { reachableTiles, tilesInRadius } from './pathfinding.js';
import { movePointsFor } from './abilities-and-status.js';
import { actionMove, actionAttack, actionAbility, actionOverwatch, actionDefend, endActivation, activeUnit } from './battle-state.js';

function jitter(state, unit, salt) {
  // Deterministic wobble so identical boards plan identically (the
  // intent line must match execution) but units do not move in lockstep.
  let h = (unit.id * 2654435761 + state.round * 97 + salt * 131) >>> 0;
  h ^= h << 13; h >>>= 0; h ^= h >> 17;
  return (h % 100) / 100 * 1.6;
}

function targetValue(state, attacker, target) {
  let v = 0;
  if (target.kind === 'cart') v += 20;                 // hunt the lantern
  if (target.kind === 'acolyte' || target.kind === 'tidecaller') v += 6;
  if (target.kind === 'boss') v += 5;
  if (target.kind === 'arbalist' || target.kind === 'sapper') v += 3;
  v += (1 - target.hp / target.maxHp) * 9;             // finish the wounded
  if (state.mission.type === 'seize' && target.side === 'crew') {
    const b = beaconTile(state);
    if (b && target.x === b.x && target.y === b.y) v += 16;
  }
  return v;
}

function positionScore(state, unit, x, y) {
  let s = tileCoverValue(state, x, y) * 0.14;
  const t = tileAt(state, x, y);
  if (t === 'g' && unit.def.range[1] > 1) s += 3.2;
  if (t === 'v') s -= 9;
  if (t === '~') s -= 0.8;
  const foes = state.units.filter(u => u.alive && u.side !== unit.side);
  let nearest = 99;
  for (const foe of foes) {
    const d = Math.abs(foe.x - x) + Math.abs(foe.y - y);
    nearest = Math.min(nearest, d);
    if (foe.status.overwatch > 0) {
      const pv = previewAttack(state, foe, { ...unit, x, y }, { reaction: true, noCounter: true });
      if (!pv.blocked) s -= 5; // do not stroll through a watched lane
    }
    if (d === 1 && unit.def.range[0] >= 2) s -= 4; // ranged unit in melee
    if (d === 1 && (foe.kind === 'brute' || foe.kind === 'boss') && unit.hp < 18) s -= 5;
  }
  // Objective gravity.
  if (state.mission.type === 'seize') {
    const b = beaconTile(state);
    if (b) {
      const d = Math.abs(b.x - x) + Math.abs(b.y - y);
      if (unit.side === 'crew') s += (d === 0 ? 26 : -d * 1.5);
      else s += -d * 0.7;
    }
  } else if (state.mission.type === 'protect' && unit.side === 'crew' && state.cart?.alive) {
    const d = Math.abs(state.cart.x - x) + Math.abs(state.cart.y - y);
    s += d <= 2 ? 3 : -d * 0.8; // screen the cart
  } else {
    const ideal = unit.def.range[1] > 1 ? unit.def.range[1] - 1 : 1;
    s -= Math.abs(nearest - ideal) * 0.9;
  }
  if (unit.hp / unit.maxHp < 0.35) s += tileCoverValue(state, x, y) * 0.12;
  return s;
}

function attackScore(state, unit, from, target, opts = {}) {
  const pv = previewAttack(state, unit, target, { from, ...opts });
  if (pv.blocked) return null;
  let s = pv.expected * 1.35 + targetValue(state, unit, target);
  if (pv.kill) s += 14;
  else if (pv.likelyKill) s += 8;
  if (pv.counter) s -= pv.counter * 0.55;
  if (target.status.shield > 0) s -= 1.5;
  return { score: s, pv };
}

// Score the unit's signature ability from a destination tile.
function abilityOption(state, unit, from, which) {
  const ability = which === 2 ? unit.def.ability2 : unit.def.ability;
  if (!ability) return null;
  if (which === 2 ? unit.ability2Cd > 0 : unit.abilityCd > 0) return null;
  const foes = state.units.filter(u => u.alive && u.side !== unit.side);
  const allies = state.units.filter(u => u.alive && u.side === unit.side);
  const inRange = (u, range) => manhattan(from, u) >= range[0] && manhattan(from, u) <= range[1];
  switch (ability.id) {
    case 'aegis': case 'pin': case 'acid': {
      let best = null;
      for (const foe of foes) {
        if (!inRange(foe, ability.range)) continue;
        const r = attackScore(state, unit, from, foe,
          { range: ability.range, dmgBonus: ability.id === 'aegis' ? 2 : ability.id === 'pin' ? -1 : 1 });
        if (!r) continue;
        const bonus = ability.id === 'aegis' ? 5 : ability.id === 'pin' ? 6 : 5;
        if (!best || r.score + bonus > best.score) {
          best = { score: r.score + bonus, target: { unit: foe },
            describe: 'use ' + ability.name + ' on ' + foe.name };
        }
      }
      return best;
    }
    case 'push': {
      let best = null;
      for (const foe of foes) {
        if (!inRange(foe, ability.range)) continue;
        let s = 5 + targetValue(state, unit, foe) * 0.4;
        const dx = Math.sign(foe.x - from.x), dy = Math.sign(foe.y - from.y);
        const behind = tileAt(state, foe.x + dx, foe.y + dy);
        if (behind === '#' || behind === 'c') s += 6;
        if (behind === 'v' || tileAt(state, foe.x + dx * 2, foe.y + dy * 2) === 'v') s += 7;
        if (!best || s > best.score) {
          best = { score: s, target: { unit: foe },
            describe: 'shove ' + foe.name + ' with Riptide Push' };
        }
      }
      return best;
    }
    case 'mend': case 'mendreef': {
      let best = null;
      for (const ally of allies) {
        const missing = ally.maxHp - ally.hp;
        if (missing < 4 || !inRange(ally, ability.range)) continue;
        const s = Math.min(missing, 10) * 1.5 + (ally.kind === 'cart' ? 10 : 0)
          + (ally.status.burn > 0 || ally.status.stun > 0 ? 4 : 0);
        if (!best || s > best.score) {
          best = { score: s, target: { unit: ally },
            describe: 'heal ' + ally.name + ' with ' + ability.name };
        }
      }
      return best;
    }
    case 'pierce': {
      let best = null;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let s = 0, names = [];
        for (let i = 1; i <= 4; i++) {
          const x = from.x + dx * i, y = from.y + dy * i;
          if (tileAt(state, x, y) === '#') break;
          const victim = unitAt(state, x, y);
          if (victim && victim.side !== unit.side) {
            const r = attackScore(state, unit, from, victim,
              { ignoreCover: true, hitBonus: 5, noCounter: true });
            if (r) { s += r.score; names.push(victim.name); }
          }
        }
        if (names.length && (!best || s > best.score)) {
          best = { score: s + (names.length > 1 ? 6 : 0),
            target: { x: from.x + dx, y: from.y + dy },
            describe: 'skewer ' + names.join(' + ') + ' with Piercing Line' };
        }
      }
      return best;
    }
    case 'bomb': case 'wave': {
      let best = null;
      for (let y = 0; y < 9; y++) for (let x = 0; x < 12; x++) {
        const d = Math.abs(x - from.x) + Math.abs(y - from.y);
        if (d < ability.range[0] || d > ability.range[1]) continue;
        let s = 0, names = [];
        for (const t of tilesInRadius(x, y, 1)) {
          const victim = unitAt(state, t.x, t.y);
          if (!victim || victim === unit) continue;
          if (victim.side !== unit.side) {
            s += 11 + targetValue(state, unit, victim) * 0.6;
            if (victim.hp <= 9) s += 10;
            names.push(victim.name);
          } else s -= 7;
          if (state.crates[key(t.x, t.y)]) s += 1.5;
        }
        if (names.length && (!best || s > best.score)) {
          best = { score: s, target: { x, y },
            describe: 'blast ' + names.join(' + ') + ' with ' + ability.name };
        }
      }
      return best;
    }
    case 'slam': {
      let s = 0, names = [];
      for (const t of tilesInRadius(from.x, from.y, 1)) {
        const victim = unitAt(state, t.x, t.y);
        if (victim && victim.side !== unit.side) { s += 10; names.push(victim.name); }
        if (victim && victim.side === unit.side && victim !== unit) s -= 6;
      }
      return names.length ? { score: s, target: { x: from.x, y: from.y },
        describe: 'slam ' + names.join(' + ') } : null;
    }
    case 'brace': {
      return unit.hp / unit.maxHp < 0.55
        ? { score: 7, target: {}, describe: 'brace behind its shell' } : null;
    }
    case 'slip': case 'mist': {
      const foes2 = foes.filter(f => f.kind !== 'cart');
      const nearest = Math.min(...foes2.map(f => manhattan(unit, f)), 99);
      return nearest > movePointsFor(unit) + 1
        ? { score: 8, target: {}, describe: 'dash closer with ' + ability.name, dash: true }
        : null;
    }
    default: return null;
  }
}

// Build the best plan for this unit's remaining action points.
// Returns { steps, describe, targetUnit, targetTile, score } where a
// step is { type:'move'|'attack'|'ability'|'overwatch'|'defend', ... }.
export function planActivation(state, unit) {
  const foes = state.units.filter(u => u.alive && u.side !== unit.side);
  // Intent telegraphs plan for a unit that has not activated yet, so
  // assume a fresh 2 AP when planning ahead of its turn.
  const ap = unit.ap > 0 ? unit.ap : 2;
  if (!foes.length) return { steps: [], describe: 'wait', score: 0 };
  const stay = { x: unit.x, y: unit.y, cost: 0, path: [] };
  const destinations = [stay];
  if (ap >= 1) {
    for (const t of reachableTiles(state, unit, movePointsFor(unit)).values()) {
      destinations.push(t);
    }
  }
  let best = null;
  const consider = (score, steps, describe, targetUnit, targetTile) => {
    const total = score + jitter(state, unit, steps.length * 7 + (targetTile ? targetTile.x + targetTile.y * 12 : 3));
    if (!best || total > best.score) {
      best = { steps, describe, targetUnit: targetUnit || null, targetTile: targetTile || null, score: total };
    }
  };
  for (const dest of destinations) {
    const moved = dest.x !== unit.x || dest.y !== unit.y;
    const apLeft = ap - (moved ? 1 : 0);
    const pos = positionScore(state, unit, dest.x, dest.y);
    const moveStep = moved ? [{ type: 'move', x: dest.x, y: dest.y }] : [];
    const moveText = moved ? 'advance to ' + tileLabel(state, dest.x, dest.y) + ', then ' : '';
    if (apLeft >= 1) {
      // Basic attacks from this destination.
      for (const foe of foes) {
        const r = attackScore(state, unit, dest, foe);
        if (r) {
          consider(pos + r.score, [...moveStep, { type: 'attack', target: foe }],
            moveText + 'attack ' + foe.name + ' (' + r.pv.hit + '% for '
            + r.pv.dMin + '-' + r.pv.dMax + ')', foe, { x: foe.x, y: foe.y });
        }
      }
      // Abilities from this destination.
      for (const which of [1, 2]) {
        const opt = abilityOption(state, unit, dest, which);
        if (opt && !opt.dash) {
          consider(pos + opt.score,
            [...moveStep, { type: 'ability', which, target: opt.target }],
            moveText + opt.describe,
            opt.target.unit || null,
            opt.target.x !== undefined ? { x: opt.target.x, y: opt.target.y }
              : opt.target.unit ? { x: opt.target.unit.x, y: opt.target.unit.y } : null);
        }
      }
      // Overwatch a lane.
      if (unit.def.range[1] >= 2) {
        const watched = foes.filter(f => manhattan(dest, f) <= rangeFrom(state, unit, dest.x, dest.y)[1] + 2).length;
        if (watched > 0) {
          consider(pos + 3.5 + watched * 1.2, [...moveStep, { type: 'overwatch' }],
            moveText + 'set overwatch', null, { x: dest.x, y: dest.y });
        }
      }
      // Defend when hurt.
      if (unit.hp / unit.maxHp < 0.4) {
        consider(pos + 6, [...moveStep, { type: 'defend' }],
          moveText + 'defend behind a shield', null, { x: dest.x, y: dest.y });
      }
    }
    // Pure advance (both AP spent moving, or repositioning).
    if (moved) {
      consider(pos + 1.2, moveStep,
        'advance to ' + tileLabel(state, dest.x, dest.y), null, { x: dest.x, y: dest.y });
    }
  }
  // Dash abilities are planned from the current tile.
  const dashOpt = abilityOption(state, unit, stay, 1);
  if (dashOpt && dashOpt.dash && ap >= 1) {
    const goal = foes.reduce((a, b) => manhattan(unit, a) < manhattan(unit, b) ? a : b);
    consider(9, [{ type: 'ability', which: 1, target: {} }, { type: 'dashToward', goal }],
      dashOpt.describe, goal, { x: goal.x, y: goal.y });
  }
  if (!best) return { steps: [], describe: 'wait', score: 0 };
  return best;
}

function tileLabel(state, x, y) {
  const t = tileAt(state, x, y);
  return { k: 'the kelp', g: 'the gantry', '~': 'the shallows', b: 'the beacon',
    v: 'a vent', '.': 'the dock' }[t] || 'the dock';
}

// Execute one planned step. Returns false if the step fizzled.
export function executeStep(state, unit, step) {
  switch (step.type) {
    case 'move': return actionMove(state, unit, step.x, step.y);
    case 'attack':
      return step.target.alive ? actionAttack(state, unit, step.target) : false;
    case 'ability': return actionAbility(state, unit, step.which, step.target);
    case 'overwatch': return actionOverwatch(state, unit);
    case 'defend': return actionDefend(state, unit);
    case 'dashToward': {
      if (unit.dashPoints <= 0) return false;
      const reach = reachableTiles(state, unit, unit.dashPoints);
      let bestTile = null, bestScore = -Infinity;
      for (const t of reach.values()) {
        const s = positionScore(state, unit, t.x, t.y)
          - (Math.abs(t.x - step.goal.x) + Math.abs(t.y - step.goal.y)) * 2;
        if (s > bestScore) { bestScore = s; bestTile = t; }
      }
      return bestTile ? actionMove(state, unit, bestTile.x, bestTile.y) : false;
    }
    default: return false;
  }
}

// Run a full AI activation, replanning after each action point so the
// second action reacts to the first (a kill frees it to advance, etc).
export function runAiActivation(state, unit) {
  let guard = 0;
  while (state.phase === 'battle' && unit.alive && unit.ap > 0 && guard++ < 6) {
    const plan = planActivation(state, unit);
    if (!plan.steps.length) break;
    let progressed = false;
    for (const step of plan.steps) {
      if (state.phase !== 'battle' || !unit.alive) break;
      if (executeStep(state, unit, step)) progressed = true;
      else break;
    }
    if (!progressed) break;
  }
  if (state.phase === 'battle' && activeUnit(state) === unit) endActivation(state);
}

// The next reef unit to act and what it intends to do — the telegraph.
export function nextEnemyIntent(state) {
  const n = state.order.length;
  for (let i = 0; i < n; i++) {
    const u = state.units.find(v => v.id === state.order[(state.turnIdx + i) % n]);
    if (u && u.alive && u.side === 'reef') {
      const plan = planActivation(state, u);
      return { unit: u, plan, imminent: i === 0 };
    }
  }
  return null;
}
