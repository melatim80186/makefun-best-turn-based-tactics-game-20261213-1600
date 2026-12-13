// Glassharbor Tactics — hit math, damage preview, and shot resolution.
// The preview is the contract: every modifier that will apply is listed
// before the player commits, and the miss log repeats the reason, so a
// lost roll always teaches something (cover, height, flank, mark).

import { coverAgainst, manhattan, rangeFrom, shotBlockReason, tileAt, unitAt } from './terrain-and-sight.js';

export const BASE_HIT = 85;

export function isFlanked(state, attacker, defender) {
  // Another ally of the attacker standing next to the defender.
  return state.units.some(u => u.alive && u !== attacker && u.side === attacker.side
    && u.kind !== 'cart' && manhattan(u, defender) === 1);
}

// Full preview of `attacker` shooting `defender` from a hypothetical
// position (defaults to where the attacker stands). Pure: no RNG used,
// so the AI and the intent telegraph can call it freely.
export function previewAttack(state, attacker, defender, opts = {}) {
  const from = opts.from || attacker;
  const range = opts.range || rangeFrom(state, attacker, from.x, from.y);
  const lobbed = !!attacker.def.lobbed;
  const blocked = shotBlockReason(state, from, defender, range, lobbed);
  const mods = [{ label: 'Base aim', value: BASE_HIT }];
  let hit = BASE_HIT;
  const cover = opts.ignoreCover ? { amount: 0, source: null }
    : coverAgainst(state, from, defender);
  if (cover.amount) { hit -= cover.amount; mods.push({ label: 'Cover (' + cover.source + ')', value: -cover.amount }); }
  const onGantry = tileAt(state, from.x, from.y) === 'g' && attacker.def.range[1] > 1;
  if (onGantry) { hit += 10; mods.push({ label: 'High gantry', value: 10 }); }
  const flank = isFlanked(state, attacker, defender);
  if (flank) { hit += 15; mods.push({ label: 'Flanked by ally', value: 15 }); }
  if (defender.status.marked > 0) { hit += 15; mods.push({ label: 'Marked target', value: 15 }); }
  if (opts.reaction) { hit -= 15; mods.push({ label: 'Overwatch reaction', value: -15 }); }
  if (opts.hitBonus) { hit += opts.hitBonus; mods.push({ label: opts.hitBonusLabel || 'Ability aim', value: opts.hitBonus }); }
  hit = Math.max(35, Math.min(98, hit));

  let [dMin, dMax] = opts.dmg || attacker.def.dmg;
  if (onGantry) { dMin += 2; dMax += 2; }
  if (opts.dmgBonus) { dMin += opts.dmgBonus; dMax += opts.dmgBonus; }
  const crit = Math.min(90, attacker.def.crit + (attacker.status.buff > 0 ? 35 : 0));
  const avg = (dMin + dMax) / 2;
  const expected = (hit / 100) * avg * (1 + 0.5 * crit / 100);
  const effHp = defender.hp + defender.status.shield;
  // Counterattack warning: defender survives an average hit and the
  // attacker stands inside the defender's own weapon range.
  let counter = null;
  if (!opts.noCounter && defender.kind !== 'cart' && avg < effHp) {
    const dRange = rangeFrom(state, defender, defender.x, defender.y);
    if (!shotBlockReason(state, defender, from, dRange, !!defender.def.lobbed)) {
      counter = Math.round(((defender.def.dmg[0] + defender.def.dmg[1]) / 2) / 2);
    }
  }
  return {
    blocked, hit, mods, dMin, dMax, crit, expected,
    kill: dMin >= effHp, likelyKill: avg >= effHp,
    counter, cover, flank, onGantry,
    distance: manhattan(from, defender),
  };
}

// Apply damage through shield. Returns the HP actually lost.
export function applyDamage(state, target, amount, sourceLabel) {
  if (!target.alive || amount <= 0) return 0;
  let remaining = amount;
  if (target.status.shield > 0) {
    const absorbed = Math.min(target.status.shield, remaining);
    target.status.shield -= absorbed;
    remaining -= absorbed;
    if (absorbed > 0) state.emit('shieldHit', { unit: target, amount: absorbed });
  }
  target.hp -= remaining;
  state.emit('damage', { unit: target, amount, hpLost: remaining, label: sourceLabel });
  if (target.hp <= 0) {
    target.hp = 0;
    target.alive = false;
    target.status.overwatch = 0;
    state.emit('death', { unit: target });
    state.log(target.name + ' is shattered and sinks.', target.side === 'crew' ? 'bad' : 'good');
    if (target.side === 'crew') state.stats.crewLost++;
  }
  return remaining;
}

export function healUnit(state, target, amount) {
  if (!target.alive) return 0;
  const healed = Math.min(amount, target.maxHp - target.hp);
  target.hp += healed;
  if (healed > 0) state.emit('heal', { unit: target, amount: healed });
  return healed;
}

// Resolve one attack roll. Handles crit, status riders (spitter burn,
// acolyte mark), stats, the explanatory log line, and counterattacks.
export function resolveAttack(state, attacker, defender, opts = {}) {
  const pv = previewAttack(state, attacker, defender, opts);
  if (pv.blocked) return { ok: false, reason: pv.blocked, preview: pv };
  const rng = state.rng;
  if (attacker.side === 'crew') state.stats.shots++;
  const roll = rng() * 100;
  const hit = roll < pv.hit;
  state.emit('attackFx', { attacker, defender, hit, melee: attacker.def.range[1] <= 2 });
  if (!hit) {
    const why = pv.cover.amount ? 'the ' + pv.cover.source + ' swallowed the shot'
      : pv.onGantry ? 'even from the gantry, the aim drifted'
      : 'the shot went wide';
    state.log(attacker.name + ' misses ' + defender.name + ' (' + pv.hit + '% — ' + why + ').',
      attacker.side === 'crew' ? 'bad' : 'good');
    state.emit('miss', { unit: defender });
    return { ok: true, hit: false, preview: pv };
  }
  if (attacker.side === 'crew') state.stats.hits++;
  const crit = rng() * 100 < pv.crit;
  let dmg = pv.dMin + Math.floor(rng() * (pv.dMax - pv.dMin + 1));
  if (opts.halfDamage) dmg = Math.max(1, Math.round(dmg / 2));
  if (crit) dmg = Math.round(dmg * 1.5);
  if (attacker.status.buff > 0) attacker.status.buff = 0;
  if (attacker.side === 'crew') state.stats.damage += dmg;
  state.log(attacker.name + (crit ? ' CRITS ' : ' hits ') + defender.name
    + ' for ' + dmg + (pv.flank ? ' (flanked)' : '') + '.',
    attacker.side === 'crew' ? 'good' : 'bad');
  applyDamage(state, defender, dmg, crit ? 'CRIT ' + dmg : String(dmg));
  // Status riders baked into certain weapons.
  if (defender.alive && attacker.kind === 'spitter' && rng() < 0.5) {
    defender.status.burn = Math.max(defender.status.burn, 2);
    state.log(defender.name + ' catches fire from the acid.', 'bad');
  }
  if (defender.alive && attacker.kind === 'acolyte') {
    defender.status.marked = Math.max(defender.status.marked, 2);
    state.log(defender.name + ' is marked for the reef.', 'bad');
  }
  // Counterattack at half damage, once, never chaining.
  if (!opts.noCounter && defender.alive && attacker.alive && pv.counter) {
    state.log(defender.name + ' counterattacks!', 'sys');
    resolveAttack(state, defender, attacker, { noCounter: true, halfDamage: true });
  }
  return { ok: true, hit: true, crit, dmg, preview: pv };
}

// Shooting a crate: always hits, it is a box of glass.
export function attackCrate(state, attacker, x, y) {
  const k = x + ',' + y;
  const hp = state.crates[k];
  if (!hp) return false;
  const dmg = attacker.def.dmg[0] + Math.floor(state.rng() * 4);
  state.crates[k] = hp - dmg;
  state.emit('crateHit', { x, y, amount: dmg });
  if (state.crates[k] <= 0) {
    delete state.crates[k];
    state.log(attacker.name + ' shatters the glass crate — cover gone!', 'sys');
    state.emit('crateBreak', { x, y });
  } else {
    state.log(attacker.name + ' cracks the crate (' + state.crates[k] + ' HP left).');
  }
  return true;
}

export function enemiesInRange(state, unit, from) {
  const pos = from || unit;
  const range = rangeFrom(state, unit, pos.x, pos.y);
  return state.units.filter(u => u.alive && u.side !== unit.side
    && !shotBlockReason(state, pos, u, range, !!unit.def.lobbed));
}

export function targetAt(state, x, y) {
  return unitAt(state, x, y);
}
