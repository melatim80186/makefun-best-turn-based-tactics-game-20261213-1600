// Glassharbor Tactics — signature abilities and status effects.
// Each class owns one decision that bends the rules: the Lancer ignores
// cover in a line, the Sapper arcs bombs over walls and breaks crates,
// the Tidecaller heals or shoves people into vents, and so on. Enemy
// abilities mirror the same verbs so the AI fights with real tools.

import { applyDamage, healUnit, resolveAttack } from './combat-preview.js';
import { key, manhattan, tileAt, unitAt, isPassable } from './terrain-and-sight.js';
import { tilesInRadius } from './pathfinding.js';

export function freshStatus() {
  return { burn: 0, stun: 0, shield: 0, marked: 0, slowed: 0, overwatch: 0, buff: 0 };
}

// Ticks at the start of a unit's activation. Returns AP lost to stun.
export function tickStatuses(state, unit) {
  let apLoss = 0;
  if (unit.status.burn > 0) {
    unit.status.burn--;
    state.log(unit.name + ' burns for 3.', unit.side === 'crew' ? 'bad' : 'good');
    applyDamage(state, unit, 3, 'BURN 3');
  }
  if (unit.alive && tileAt(state, unit.x, unit.y) === 'v') {
    state.log(unit.name + ' is scalded by the steam vent for 3.',
      unit.side === 'crew' ? 'bad' : 'good');
    applyDamage(state, unit, 3, 'VENT 3');
  }
  if (unit.status.stun > 0) { unit.status.stun--; apLoss = 1; }
  if (unit.status.marked > 0) unit.status.marked--;
  if (unit.status.slowed > 0) unit.status.slowed--;
  unit.status.overwatch = 0; // watch ends when your own activation begins
  return apLoss;
}

export function movePointsFor(unit) {
  const base = unit.def.move;
  return unit.status.slowed > 0 ? Math.max(1, Math.floor(base / 2)) : base;
}

// Shove a unit away from a source point; walls, crates, units, and the
// board edge stop the slide and add collision damage.
export function pushUnit(state, target, fromX, fromY, distance) {
  const dx = Math.sign(target.x - fromX);
  const dy = Math.sign(target.y - fromY);
  if (dx === 0 && dy === 0) return;
  let moved = 0;
  for (let i = 0; i < distance; i++) {
    const nx = target.x + dx, ny = target.y + dy;
    if (!isPassable(state, nx, ny) || unitAt(state, nx, ny)) {
      applyDamage(state, target, 4, 'SLAM 4');
      state.log(target.name + ' slams into an obstacle for 4.', 'sys');
      break;
    }
    target.x = nx; target.y = ny; moved++;
    if (tileAt(state, nx, ny) === 'v') {
      applyDamage(state, target, 3, 'VENT 3');
      state.log(target.name + ' lands on a steam vent!', 'sys');
    }
  }
  if (moved > 0) state.emit('push', { unit: target });
}

// Area blast centred on a tile: damages both sides (allies of the
// thrower take half), applies burn, and shatters crates in the radius.
export function blast(state, thrower, cx, cy, radius, dmgRange, opts = {}) {
  state.emit('explosion', { x: cx, y: cy, radius });
  for (const t of tilesInRadius(cx, cy, radius)) {
    const k = key(t.x, t.y);
    if (state.crates[k]) {
      delete state.crates[k];
      state.emit('crateBreak', { x: t.x, y: t.y });
      state.log('A glass crate shatters in the blast.', 'sys');
    }
    const victim = unitAt(state, t.x, t.y);
    if (!victim || victim === thrower) continue;
    if (state.rng() * 100 > 88) {
      state.log(victim.name + ' dives clear of the blast.', 'sys');
      state.emit('miss', { unit: victim });
      continue;
    }
    let dmg = dmgRange[0] + Math.floor(state.rng() * (dmgRange[1] - dmgRange[0] + 1));
    if (victim.side === thrower.side) dmg = Math.max(1, Math.round(dmg / 2));
    if (thrower.side === 'crew') state.stats.damage += dmg;
    applyDamage(state, victim, dmg, String(dmg));
    if (victim.alive && opts.burn) victim.status.burn = Math.max(victim.status.burn, 2);
    if (victim.alive && opts.push) pushUnit(state, victim, cx, cy, 1);
  }
}

// Execute an ability. `target` is { unit } or { x, y } depending on the
// ability definition. Caller has already validated range and cooldown.
export function executeAbility(state, unit, ability, target) {
  const id = ability.id;
  state.emit('abilityFx', { unit, ability: id, target });
  switch (id) {
    case 'aegis': {
      const res = resolveAttack(state, unit, target.unit, { dmgBonus: 2 });
      if (res.hit && target.unit.alive && state.rng() < 0.6) {
        target.unit.status.stun = Math.max(target.unit.status.stun, 1);
        state.log(target.unit.name + ' is stunned by the Aegis Slam!', 'good');
      }
      unit.status.shield += 6;
      for (const ally of state.units) {
        if (ally.alive && ally.side === unit.side && ally !== unit
          && manhattan(ally, unit) === 1) ally.status.shield += 6;
      }
      state.log(unit.name + ' raises an aegis over the line (+6 shield).', 'good');
      return true;
    }
    case 'pierce': {
      const dx = Math.sign(target.x - unit.x);
      const dy = Math.sign(target.y - unit.y);
      let hitAny = false;
      for (let i = 1; i <= 4; i++) {
        const x = unit.x + dx * i, y = unit.y + dy * i;
        if (tileAt(state, x, y) === '#') break;
        const victim = unitAt(state, x, y);
        if (victim && victim.side !== unit.side) {
          hitAny = true;
          resolveAttack(state, unit, victim,
            { ignoreCover: true, hitBonus: 5, hitBonusLabel: 'Piercing line', noCounter: true });
        }
      }
      if (!hitAny) state.log(unit.name + ' skewers empty air.', 'bad');
      return true;
    }
    case 'pin': {
      const res = resolveAttack(state, unit, target.unit, { dmgBonus: -1 });
      if (res.hit && target.unit.alive) {
        target.unit.status.slowed = Math.max(target.unit.status.slowed, 2);
        target.unit.status.marked = Math.max(target.unit.status.marked, 2);
        state.log(target.unit.name + ' is pinned: slowed and marked.', 'good');
      }
      return true;
    }
    case 'mend': {
      const amount = Math.round(10 * (unit.side === 'crew' ? state.diff.healMul : 1));
      const healed = healUnit(state, target.unit, amount);
      target.unit.status.burn = 0;
      target.unit.status.stun = 0;
      target.unit.status.slowed = 0;
      target.unit.status.marked = 0;
      state.log(unit.name + ' mends ' + target.unit.name + ' for ' + healed
        + ' and cleanses every ailment.', 'good');
      return true;
    }
    case 'mendreef': {
      const healed = healUnit(state, target.unit, 9);
      state.log(unit.name + ' mends ' + target.unit.name + ' for ' + healed + '.', 'bad');
      return true;
    }
    case 'push': {
      applyDamage(state, target.unit, 2, '2');
      state.log(unit.name + ' riptides ' + target.unit.name + ' backward.', 'good');
      if (target.unit.alive) pushUnit(state, target.unit, unit.x, unit.y, 2);
      return true;
    }
    case 'bomb': {
      state.log(unit.name + ' lobs a glass bomb!', 'sys');
      blast(state, unit, target.x, target.y, 1, [8, 11], { burn: true });
      return true;
    }
    case 'wave': {
      state.log(unit.name + ' calls a tide wave!', 'bad');
      blast(state, unit, target.x, target.y, 1, [7, 10], { push: true });
      return true;
    }
    case 'slam': {
      state.log(unit.name + ' slams the dock!', 'bad');
      blast(state, unit, unit.x, unit.y, 1, [6, 9], {});
      return true;
    }
    case 'acid': {
      const res = resolveAttack(state, unit, target.unit, { dmgBonus: 1 });
      if (res.hit && target.unit.alive) {
        target.unit.status.burn = Math.max(target.unit.status.burn, 2);
        state.log(target.unit.name + ' is coated in burning acid.', 'bad');
      }
      return true;
    }
    case 'brace': {
      unit.status.shield += 8;
      state.log(unit.name + ' braces behind its shell (+8 shield).', 'bad');
      return true;
    }
    case 'slip':
    case 'mist': {
      unit.dashPoints = 4;
      unit.status.buff = 1;
      state.log(unit.name + ' slips through the mist — dash ready, next hit focused.',
        unit.side === 'crew' ? 'good' : 'bad');
      return true;
    }
    default:
      return false;
  }
}
