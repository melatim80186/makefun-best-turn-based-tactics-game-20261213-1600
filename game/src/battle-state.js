// Glassharbor Tactics: REWIND THE REEF — battle state and turn engine.
// One rewind charge per mission undoes a whole round, death included.
// Individual initiative: every fighter activates in speed order, two
// action points each, move and act in any order. This module owns AP,
// overwatch reactions, objectives, waves, and win/lose checks. The UI
// and the AI both drive the same action functions, so rules cannot
// drift between what the player does and what the enemy does.

import { CLASSES, ENEMIES, DIFFICULTIES, CRATE_HP } from './classes-and-enemies.js';
import { MISSIONS } from './campaign-maps.js';
import { key, manhattan, tileAt, unitAt, beaconTile } from './terrain-and-sight.js';
import { reachableTiles } from './pathfinding.js';
import { previewAttack, resolveAttack, attackCrate } from './combat-preview.js';
import { freshStatus, tickStatuses, movePointsFor, executeAbility } from './abilities-and-status.js';

// Deterministic seeded RNG (mulberry32) so battles, screenshots, and
// simulations reproduce exactly from a seed.
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  const rng = function rng() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // The rewind snapshot must restore the dice too, or a rewound round
  // would silently reroll every shot the player already saw.
  rng.getState = () => a;
  rng.setState = value => { a = value | 0; };
  return rng;
}

let nextId = 1;
export function makeUnit(state, side, kind, x, y) {
  const base = CLASSES[kind] || ENEMIES[kind];
  const def = { ...base, dmg: [...base.dmg], range: [...base.range] };
  let hp = base.hp;
  if (side === 'reef') {
    hp = Math.round(base.hp * state.diff.enemyHp);
    def.dmg = def.dmg.map(d => Math.max(1, Math.round(d * state.diff.enemyDmg)));
  }
  const unit = {
    id: nextId++, side, kind, def, x, y,
    name: base.crewName || base.name,
    hp, maxHp: hp, ap: 0, alive: true,
    status: freshStatus(), abilityCd: 0, ability2Cd: 0, dashPoints: 0,
    drawX: x, drawY: y, flash: 0, lunge: 0,
  };
  state.units.push(unit);
  return unit;
}

export function createBattle(missionIndex, difficultyId, seed) {
  const mission = MISSIONS[missionIndex];
  const state = {
    mission, missionIndex,
    diff: DIFFICULTIES[difficultyId] || DIFFICULTIES.standard,
    difficultyId: difficultyId || 'standard',
    seed, rng: makeRng(seed),
    tiles: mission.map.map(row => row.split('')),
    crates: {}, units: [], order: [], turnIdx: 0, round: 1,
    phase: 'battle', // battle | victory | defeat
    logLines: [], fx: [], version: 0,
    stats: { shots: 0, hits: 0, damage: 0, crewLost: 0, activations: 0 },
    beaconHold: null, bossSummoned: [false, false], wavesSpawned: {},
    cart: null,
    // REWIND THE REEF: one charge per mission undoes the whole round.
    rewindCharges: 1, rewindPoint: null, snapshotRound: 0,
    actionsThisRound: 0, rewindsUsed: 0,
  };
  state.log = (text, cls) => {
    state.logLines.push({ text, cls: cls || '' });
    if (state.logLines.length > 60) state.logLines.shift();
  };
  state.emit = (type, data) => {
    state.fx.push({ type, ...data });
    if (state.fx.length > 200) state.fx.splice(0, state.fx.length - 200);
  };
  for (let y = 0; y < state.tiles.length; y++) {
    for (let x = 0; x < state.tiles[y].length; x++) {
      if (state.tiles[y][x] === 'c') state.crates[key(x, y)] = CRATE_HP;
    }
  }
  mission.roster.forEach((kind, i) => {
    const [x, y] = mission.crewAt[i];
    makeUnit(state, 'crew', kind, x, y);
  });
  if (mission.cartAt) {
    state.cart = makeUnit(state, 'crew', 'cart', mission.cartAt[0], mission.cartAt[1]);
  }
  for (const [kind, x, y] of mission.foes) makeUnit(state, 'reef', kind, x, y);
  rebuildOrder(state);
  state.log('Mission ' + mission.id + ': ' + mission.title + '.', 'sys');
  state.log(mission.objective, 'sys');
  beginActivation(state, true);
  return state;
}

export function rebuildOrder(state) {
  state.order = state.units
    .filter(u => u.kind !== 'cart')
    .sort((a, b) => b.def.speed - a.def.speed
      || (a.side === b.side ? a.id - b.id : a.side === 'crew' ? -1 : 1))
    .map(u => u.id);
}

export function activeUnit(state) {
  const id = state.order[state.turnIdx];
  return state.units.find(u => u.id === id) || null;
}

export function upcomingUnits(state, count) {
  const out = [];
  const n = state.order.length;
  for (let i = 0; i < Math.min(count, n); i++) {
    const u = state.units.find(v => v.id === state.order[(state.turnIdx + i) % n]);
    if (u) out.push(u);
  }
  return out;
}

// ---- rewind -----------------------------------------------------------
// At the first activation of every round the whole battle is frozen.
// Spending the mission's single rewind charge restores that freeze:
// positions, hit points, statuses, crates, cooldowns, the combat log,
// and the dice themselves. A round that killed your warden, smashed
// the cart, or whiffed the lethal shot simply has not happened yet —
// but the charge is gone, so every later round is played for keeps.
function takeRewindPoint(state) {
  state.snapshotRound = state.round;
  state.actionsThisRound = 0;
  state.rewindPoint = structuredClone({
    units: state.units, crates: state.crates, order: state.order,
    turnIdx: state.turnIdx, round: state.round, stats: state.stats,
    beaconHold: state.beaconHold, bossSummoned: state.bossSummoned,
    wavesSpawned: state.wavesSpawned, logLines: state.logLines,
    rngState: state.rng.getState(),
  });
}

export function canRewind(state) {
  return state.rewindCharges > 0 && state.rewindPoint !== null
    && state.actionsThisRound > 0 && state.phase !== 'victory';
}

export function actionRewind(state) {
  if (!canRewind(state)) return false;
  const point = structuredClone(state.rewindPoint);
  state.rewindCharges--;
  state.rewindsUsed++;
  state.units = point.units;
  state.crates = point.crates;
  state.order = point.order;
  state.turnIdx = point.turnIdx;
  state.round = point.round;
  state.stats = point.stats;
  state.beaconHold = point.beaconHold;
  state.bossSummoned = point.bossSummoned;
  state.wavesSpawned = point.wavesSpawned;
  state.logLines = point.logLines;
  state.cart = state.units.find(u => u.kind === 'cart') || null;
  state.rng.setState(point.rngState);
  state.phase = 'battle';
  state.endReason = null;
  state.fx = [];
  state.actionsThisRound = 0;
  state.log('REWIND — the tide runs backward. Round ' + state.round
    + ' begins again, and the reef remembers nothing.', 'good');
  state.emit('rewind', { round: state.round });
  state.version++;
  beginActivation(state);
  return true;
}

function beginActivation(state, first) {
  if (state.phase === 'battle' && state.snapshotRound !== state.round) {
    takeRewindPoint(state);
  }
  let guard = 0;
  while (state.phase === 'battle' && guard++ < 200) {
    const unit = activeUnit(state);
    if (!unit) break;
    if (!unit.alive) { advancePointer(state); continue; }
    unit.ap = 2;
    unit.dashPoints = 0;
    if (unit.abilityCd > 0) unit.abilityCd--;
    if (unit.ability2Cd > 0) unit.ability2Cd--;
    const apLoss = tickStatuses(state, unit);
    unit.ap = Math.max(0, unit.ap - apLoss);
    if (apLoss) state.log(unit.name + ' is stunned and loses an action point.', 'sys');
    state.stats.activations++;
    state.version++;
    state.emit('banner', { unit });
    checkEnd(state);
    return unit;
  }
  return null;
}

function advancePointer(state) {
  state.turnIdx++;
  if (state.turnIdx >= state.order.length) {
    state.turnIdx = 0;
    state.round++;
    onRoundStart(state);
  }
}

function onRoundStart(state) {
  state.log('— Round ' + state.round + ' —', 'sys');
  const mission = state.mission;
  // Seize: holding the beacon across a full round wins.
  if (mission.type === 'seize' && state.beaconHold) {
    const holder = state.units.find(u => u.id === state.beaconHold.unitId);
    const b = beaconTile(state);
    if (holder && holder.alive && b && holder.x === b.x && holder.y === b.y
      && state.round > state.beaconHold.round) {
      return endBattle(state, true, holder.name + ' held the beacon through the round!');
    }
    state.beaconHold = null;
  }
  if (mission.type === 'hold' && state.round > mission.roundsToSurvive) {
    return endBattle(state, true, 'Dawn breaks — the dock held!');
  }
  if (mission.type === 'seize' && state.round > mission.turnLimit) {
    return endBattle(state, false, 'The tide turned and the beacon went dark.');
  }
  if (mission.waves && mission.waves[state.round] && !state.wavesSpawned[state.round]) {
    state.wavesSpawned[state.round] = true;
    for (const [kind, x, y] of mission.waves[state.round]) {
      let sx = x, sy = y;
      if (unitAt(state, sx, sy)) { sx = 11; sy = (y + 1) % 9; }
      const u = makeUnit(state, 'reef', kind, sx, sy);
      state.order.push(u.id);
      state.emit('spawn', { unit: u });
    }
    state.log('A new wave crawls out of the tide!', 'bad');
  }
}

export function endActivation(state) {
  if (state.phase !== 'battle') return;
  const unit = activeUnit(state);
  if (unit && state.mission.type === 'seize' && unit.side === 'crew' && unit.alive) {
    const b = beaconTile(state);
    if (b && unit.x === b.x && unit.y === b.y) {
      state.beaconHold = { unitId: unit.id, round: state.round };
      state.log(unit.name + ' claims the beacon — hold it one full round!', 'good');
    }
  }
  advancePointer(state);
  if (state.phase === 'battle') beginActivation(state);
  state.version++;
}

function spendAp(state, unit) {
  unit.ap--;
  state.version++;
  checkBossSummons(state);
  checkEnd(state);
}

// Move along a reachable path; enemy overwatch fires as the mover
// crosses watched tiles. Returns true if the move happened.
export function actionMove(state, unit, destX, destY) {
  const usingDash = unit.dashPoints > 0;
  if (!usingDash && unit.ap <= 0) return false;
  const points = usingDash ? unit.dashPoints : movePointsFor(unit);
  const reach = reachableTiles(state, unit, points);
  const dest = reach.get(key(destX, destY));
  if (!dest) return false;
  if (usingDash) unit.dashPoints = 0; else unit.ap--;
  state.actionsThisRound++;
  state.emit('move', { unit, path: dest.path });
  const watchers = state.units.filter(u => u.alive && u.side !== unit.side
    && u.status.overwatch > 0 && u.kind !== 'cart');
  for (const step of dest.path) {
    unit.x = step.x; unit.y = step.y;
    for (const watcher of watchers) {
      if (!unit.alive) break;
      if (watcher.status.overwatch <= 0) continue;
      const pv = previewAttack(state, watcher, unit, { reaction: true, noCounter: true });
      if (!pv.blocked) {
        watcher.status.overwatch = 0;
        state.log(watcher.name + ' fires on overwatch at ' + unit.name + '!', 'sys');
        resolveAttack(state, watcher, unit, { reaction: true, noCounter: true });
      }
    }
    if (!unit.alive) break;
  }
  state.log(unit.name + ' moves to ' + tileName(state, unit.x, unit.y) + '.');
  state.version++;
  checkBossSummons(state);
  checkEnd(state);
  return true;
}

export function tileName(state, x, y) {
  const t = tileAt(state, x, y);
  const names = { '.': 'the dock', k: 'the kelp', g: 'the gantry', '~': 'the shallows',
    v: 'a steam vent', b: 'the beacon' };
  return names[t] || 'the dock';
}

export function actionAttack(state, unit, target) {
  if (unit.ap <= 0) return false;
  const pv = previewAttack(state, unit, target);
  if (pv.blocked) return false;
  unit.ap--;
  state.actionsThisRound++;
  resolveAttack(state, unit, target);
  state.version++;
  checkBossSummons(state);
  checkEnd(state);
  return true;
}

export function actionAttackCrate(state, unit, x, y) {
  if (unit.ap <= 0) return false;
  if (manhattan(unit, { x, y }) > unit.def.range[1]) return false;
  unit.ap--;
  state.actionsThisRound++;
  attackCrate(state, unit, x, y);
  state.version++;
  checkEnd(state);
  return true;
}

export function actionAbility(state, unit, which, target) {
  if (unit.ap <= 0) return false;
  const ability = which === 2 ? unit.def.ability2 : unit.def.ability;
  if (!ability) return false;
  if (which === 2 ? unit.ability2Cd > 0 : unit.abilityCd > 0) return false;
  unit.ap--;
  state.actionsThisRound++;
  if (which === 2) unit.ability2Cd = ability.cooldown + 1;
  else unit.abilityCd = ability.cooldown + 1;
  executeAbility(state, unit, ability, target);
  state.version++;
  checkBossSummons(state);
  checkEnd(state);
  return true;
}

export function actionOverwatch(state, unit) {
  if (unit.ap <= 0 || unit.def.range[1] < 2) return false;
  unit.ap--;
  state.actionsThisRound++;
  unit.status.overwatch = 1;
  state.log(unit.name + ' settles into overwatch.', unit.side === 'crew' ? 'good' : 'bad');
  state.version++;
  return true;
}

export function actionDefend(state, unit) {
  if (unit.ap <= 0) return false;
  unit.ap--;
  state.actionsThisRound++;
  unit.status.shield += 8;
  state.log(unit.name + ' defends (+8 shield).', unit.side === 'crew' ? 'good' : 'bad');
  state.version++;
  return true;
}

function checkBossSummons(state) {
  const boss = state.units.find(u => u.kind === 'boss' && u.alive);
  if (!boss) return;
  const frac = boss.hp / boss.maxHp;
  const thresholds = [0.66, 0.33];
  thresholds.forEach((th, i) => {
    if (frac <= th && !state.bossSummoned[i]) {
      state.bossSummoned[i] = true;
      let spawned = 0;
      for (const [dx, dy] of [[-1, 0], [0, -1], [0, 1], [1, 0], [-1, -1], [-1, 1]]) {
        if (spawned >= 2) break;
        const x = boss.x + dx, y = boss.y + dy;
        if (x < 0 || y < 0 || x > 11 || y > 8) continue;
        if (unitAt(state, x, y) || tileAt(state, x, y) === '#' || tileAt(state, x, y) === 'c') continue;
        const u = makeUnit(state, 'reef', 'husk', x, y);
        state.order.push(u.id);
        state.emit('spawn', { unit: u });
        spawned++;
      }
      state.log('The Captain shrieks and husks answer!', 'bad');
    }
  });
}

export function checkEnd(state) {
  if (state.phase !== 'battle') return;
  const crewAlive = state.units.some(u => u.alive && u.side === 'crew' && u.kind !== 'cart');
  const reefAlive = state.units.some(u => u.alive && u.side === 'reef');
  if (state.cart && !state.cart.alive) {
    return endBattle(state, false, 'The lantern cart is smashed — the harbor goes dark.');
  }
  if (!crewAlive) return endBattle(state, false, 'The harbor crew has fallen.');
  if (state.mission.type === 'boss') {
    const boss = state.units.find(u => u.kind === 'boss');
    if (boss && !boss.alive) return endBattle(state, true, 'The Captain of the Reef is shattered!');
  } else if (state.mission.type !== 'hold' && state.mission.type !== 'seize' && !reefAlive) {
    return endBattle(state, true, 'The dock is clear of the reef.');
  } else if (state.mission.type === 'seize' && !reefAlive) {
    return endBattle(state, true, 'The reef is routed — the beacon is yours.');
  }
}

function endBattle(state, won, reason) {
  state.phase = won ? 'victory' : 'defeat';
  state.endReason = reason;
  state.log(reason, won ? 'good' : 'bad');
  state.emit(won ? 'victory' : 'defeat', {});
  state.version++;
}

export function battleRating(state) {
  if (state.phase !== 'victory') return 0;
  let stars = 3;
  if (state.stats.crewLost >= 1) stars--;
  if (state.stats.crewLost >= 2 || state.round >= 9) stars--;
  return Math.max(1, stars);
}

export function accuracy(state) {
  return state.stats.shots ? Math.round(100 * state.stats.hits / state.stats.shots) : 100;
}
