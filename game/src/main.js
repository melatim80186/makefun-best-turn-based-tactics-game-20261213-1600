// Glassharbor Tactics — entry point and game controller.
// Wires the engine (battle-state), planner (enemy-ai), board renderer,
// HUD, input, effects, and audio into one loop. Also hosts the two
// headless modes: ?shot=N stages a deterministic screenshot state and
// ?sim=N runs AI-versus-AI battles for balance measurement.

import { TILE, COLS, ROWS } from './classes-and-enemies.js';
import { createBattle, activeUnit, actionMove, actionAttack, actionAttackCrate,
  actionAbility, actionOverwatch, actionDefend, endActivation,
  canRewind, actionRewind } from './battle-state.js';
import { reachableTiles, tilesInRadius } from './pathfinding.js';
import { key, manhattan, unitAt, tileAt } from './terrain-and-sight.js';
import { previewAttack, enemiesInRange } from './combat-preview.js';
import { movePointsFor } from './abilities-and-status.js';
import { runAiActivation, nextEnemyIntent } from './enemy-ai.js';
import { drawBoard } from './render-board.js';
import { drawUnits } from './render-units.js';
import { renderTopBar, renderTurnStrip, renderUnitCard, renderActions,
  renderPreview, renderIntent, renderLog, showBanner, showRewindBanner,
  overlayHtml } from './render-hud.js';
import { Effects, AudioSynth } from './effects-and-audio.js';
import { attachInput } from './input-controls.js';
import { SHOT_SETUP, stageShot } from './shot-staging.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const effects = new Effects();
const audio = new AudioSynth();
const campaign = { cleared: [false, false, false, false, false] };

let difficultyId = params.get('difficulty') || 'standard';
let missionIndex = Math.max(0, Math.min(4, (parseInt(params.get('mission') || '1', 10) - 1) || 0));
let seed = parseInt(params.get('seed') || '7', 10) || 7;
let state = null;
let overlayKind = null;
let aiTimer = null;
let lastActiveId = null;
let intentCache = { version: -1, intent: null };

const ui = {
  mode: 'move', abilityWhich: 1, hover: null, hoverUnit: null,
  cursor: { x: 1, y: 4 }, frozen: false, time: 0,
};

function newBattle(mission, difficulty, battleSeed) {
  missionIndex = mission;
  difficultyId = difficulty;
  seed = battleSeed;
  state = createBattle(mission, difficulty, battleSeed);
  ui.mode = 'move';
  ui.hover = null;
  ui.hoverUnit = null;
  ui.frozen = false;
  lastActiveId = null;
  intentCache = { version: -1, intent: null };
  effects.floaters = [];
  effects.particles = [];
  effects.projectiles = [];
  refresh();
}

function isPlayerTurn() {
  const unit = activeUnit(state);
  return state.phase === 'battle' && unit && unit.side === 'crew' && !overlayKind;
}

function currentIntent() {
  if (state.phase !== 'battle') return null;
  if (intentCache.version !== state.version) {
    intentCache = { version: state.version, intent: nextEnemyIntent(state) };
  }
  return intentCache.intent;
}

function abilityOf(unit, which) {
  return which === 2 ? unit.def.ability2 : unit.def.ability;
}

// ---- action buttons -------------------------------------------------

function buildActions() {
  const unit = activeUnit(state);
  const mine = isPlayerTurn();
  const ap = mine ? unit.ap : 0;
  const actions = [
    { id: 'move', name: 'Move', hotkey: '1', desc: 'Move up to ' + (unit ? movePointsFor(unit) : 0)
      + ' tiles (tide costs 2). Blue tiles.', disabled: !mine || (ap <= 0 && unit.dashPoints <= 0),
      selected: ui.mode === 'move' },
    { id: 'attack', name: 'Attack', hotkey: '2',
      desc: unit ? 'Range ' + unit.def.range[0] + '-' + unit.def.range[1] + ', '
        + unit.def.dmg[0] + '-' + unit.def.dmg[1] + ' damage. Red-ringed foes.' : '',
      disabled: !mine || ap <= 0, selected: ui.mode === 'attack' },
  ];
  if (unit && unit.def.ability) {
    actions.push({ id: 'ability1', name: unit.def.ability.name, hotkey: '3',
      desc: unit.def.ability.desc, disabled: !mine || ap <= 0 || unit.abilityCd > 0,
      selected: ui.mode === 'ability' && ui.abilityWhich === 1,
      cooldown: unit.abilityCd > 0 ? unit.abilityCd : 0 });
  }
  if (unit && unit.def.ability2) {
    actions.push({ id: 'ability2', name: unit.def.ability2.name, hotkey: '4',
      desc: unit.def.ability2.desc, disabled: !mine || ap <= 0 || unit.ability2Cd > 0,
      selected: ui.mode === 'ability' && ui.abilityWhich === 2,
      cooldown: unit.ability2Cd > 0 ? unit.ability2Cd : 0 });
  }
  actions.push({ id: 'overwatch', name: 'Overwatch', hotkey: 'O',
    desc: unit && unit.def.range[1] >= 2
      ? 'Reaction shot (-15 hit) at the first enemy moving in range.'
      : 'Needs a ranged weapon (range 2+).',
    disabled: !mine || ap <= 0 || !unit || unit.def.range[1] < 2,
    selected: false });
  actions.push({ id: 'defend', name: 'Defend', hotkey: 'D',
    desc: 'Gain 8 shield until it is chewed through.',
    disabled: !mine || ap <= 0, selected: false });
  actions.push({ id: 'rewind', wide: true,
    name: '⏪ REWIND THE ROUND ×' + state.rewindCharges, hotkey: 'R',
    desc: state.rewindCharges > 0
      ? 'Undo this whole round — every move, shot, and death. Once per mission, so spend it like it matters.'
      : 'Spent. The rest of this mission is played for keeps.',
    disabled: !mine || !canRewind(state), selected: false });
  return actions;
}

function onAction(id) {
  if (id.startsWith('slot')) {
    const actions = buildActions();
    const idx = parseInt(id.slice(4), 10) - 1;
    if (actions[idx] && !actions[idx].disabled) onAction(actions[idx].id);
    return;
  }
  if (!isPlayerTurn()) return;
  const unit = activeUnit(state);
  audio.ensure();
  if (id === 'move') { ui.mode = 'move'; audio.play('select'); }
  else if (id === 'attack') { ui.mode = 'attack'; audio.play('select'); }
  else if (id === 'ability1' || id === 'ability2') {
    const which = id === 'ability1' ? 1 : 2;
    const ability = abilityOf(unit, which);
    if (!ability) return;
    if (ability.target === 'self') {
      if (actionAbility(state, unit, which, {})) {
        ui.mode = 'move'; // dash tiles now show
        afterPlayerAction();
        return;
      }
    } else {
      ui.mode = 'ability';
      ui.abilityWhich = which;
      audio.play('select');
    }
  } else if (id === 'overwatch') {
    if (actionOverwatch(state, unit)) { afterPlayerAction(); return; }
  } else if (id === 'defend') {
    if (actionDefend(state, unit)) { afterPlayerAction(); return; }
  } else if (id === 'rewind') {
    doRewind();
    return;
  }
  refresh();
}

function doRewind() {
  if (!actionRewind(state)) return;
  clearTimeout(aiTimer);
  ui.mode = 'move';
  ui.hover = null;
  ui.hoverUnit = null;
  lastActiveId = null;
  intentCache = { version: -1, intent: null };
  effects.floaters = [];
  effects.particles = [];
  effects.projectiles = [];
  const unit = activeUnit(state);
  if (unit) {
    effects.ring(unit.x, unit.y, '#b79cff');
    effects.floater(unit.x, unit.y, '⏪ REWOUND', '#d9c8ff', true);
  }
  audio.play('select');
  consumeFx();
  showRewindBanner(state.round);
  refresh();
  scheduleAi();
}

// ---- targeting --------------------------------------------------------

function abilityTargetValid(unit, ability, x, y) {
  const d = manhattan(unit, { x, y });
  if (d < ability.range[0] || d > ability.range[1]) return false;
  if (ability.target === 'line') {
    return (x === unit.x || y === unit.y) && d >= 1;
  }
  return true;
}

function onTileClick(x, y) {
  if (!isPlayerTurn()) return;
  const unit = activeUnit(state);
  const clicked = unitAt(state, x, y);
  audio.ensure();

  if (ui.mode === 'ability') {
    const ability = abilityOf(unit, ui.abilityWhich);
    if (!ability || !abilityTargetValid(unit, ability, x, y)) return;
    let target = null;
    if (ability.target === 'enemy') {
      if (!clicked || clicked.side === unit.side) return;
      target = { unit: clicked };
    } else if (ability.target === 'ally') {
      if (!clicked || clicked.side !== unit.side) return;
      target = { unit: clicked };
    } else {
      target = { x, y };
    }
    if (actionAbility(state, unit, ui.abilityWhich, target)) {
      ui.mode = 'move';
      afterPlayerAction();
    }
    return;
  }

  // Attack a ringed enemy (works from move mode too: click red ring).
  if (clicked && clicked.side !== unit.side && unit.ap > 0) {
    if (actionAttack(state, unit, clicked)) { afterPlayerAction(); return; }
    if (ui.mode === 'attack') return;
  }
  // Smash a crate for cover denial.
  if (tileAt(state, x, y) === 'c' && state.crates[key(x, y)] && unit.ap > 0) {
    if (actionAttackCrate(state, unit, x, y)) { afterPlayerAction(); return; }
  }
  // Move.
  if (ui.mode === 'move' && (unit.ap > 0 || unit.dashPoints > 0)) {
    if (actionMove(state, unit, x, y)) {
      audio.play('move');
      afterPlayerAction();
    }
  }
}

function afterPlayerAction() {
  consumeFx();
  refresh();
  const unit = activeUnit(state);
  if (state.phase === 'battle' && unit && unit.side === 'crew'
    && unit.ap <= 0 && unit.dashPoints <= 0) {
    setTimeout(() => {
      if (state.phase === 'battle' && activeUnit(state) === unit) {
        endActivation(state);
        consumeFx();
        refresh();
        scheduleAi();
      }
    }, 480);
  }
  scheduleAi();
}

function scheduleAi() {
  if (ui.frozen || overlayKind) return;
  clearTimeout(aiTimer);
  const unit = activeUnit(state);
  if (state.phase === 'battle' && unit && unit.side === 'reef') {
    aiTimer = setTimeout(() => {
      runAiActivation(state, unit);
      consumeFx();
      refresh();
      scheduleAi();
    }, 720);
  }
}

function consumeFx() {
  const events = state.fx.splice(0, state.fx.length);
  effects.consume(events, audio);
  for (const ev of events) {
    if (ev.type === 'banner' && !ui.frozen) showBanner(ev.unit);
  }
}

// ---- preview ----------------------------------------------------------

function buildPreview() {
  const unit = activeUnit(state);
  if (!unit || state.phase !== 'battle') return null;
  const hoverUnit = ui.hoverUnit;
  if (ui.mode === 'ability' && unit.side === 'crew') {
    const ability = abilityOf(unit, ui.abilityWhich);
    if (ability && ui.hover) {
      if (ability.target === 'ally' && hoverUnit && hoverUnit.side === 'crew') {
        const amount = Math.round(10 * state.diff.healMul);
        return { title: ability.name + ' → ' + hoverUnit.name,
          empty: 'Heal ' + amount + ' HP and cleanse burn, stun, slow, and mark. '
            + hoverUnit.name + ' is at ' + hoverUnit.hp + '/' + hoverUnit.maxHp + ' HP.' };
      }
      if (ability.target === 'tile') {
        const d = manhattan(unit, ui.hover);
        const inRange = d >= ability.range[0] && d <= ability.range[1];
        return { title: ability.name + ' — blast radius 1',
          empty: inRange
            ? '8-11 damage, burn, shatters crates. Allies caught inside take half. Click to throw.'
            : 'Out of range: ' + d + ' tiles, needs ' + ability.range[0] + '-' + ability.range[1] + '.' };
      }
      if (ability.target === 'line') {
        return { title: ability.name,
          empty: 'Click a tile in a straight line: every enemy along it is hit, cover ignored.' };
      }
      if (ability.target === 'enemy' && hoverUnit && hoverUnit.side !== unit.side) {
        const pv = previewAttack(state, unit, hoverUnit, { range: ability.range });
        if (!pv.blocked) {
          return { title: ability.name + ' → ' + hoverUnit.name, hit: pv.hit,
            dMin: pv.dMin, dMax: pv.dMax, crit: pv.crit, mods: pv.mods,
            kill: pv.kill, warn: ability.desc };
        }
        return { title: ability.name + ' → ' + hoverUnit.name, empty: pv.blocked };
      }
    }
  }
  if (hoverUnit && unit.side === 'crew' && hoverUnit.side !== unit.side) {
    const pv = previewAttack(state, unit, hoverUnit);
    if (pv.blocked) {
      return { title: unit.name + ' → ' + hoverUnit.name, empty: pv.blocked
        + ' Move into range or pick another target.' };
    }
    return { title: unit.name + ' (' + unit.def.name + ') → ' + hoverUnit.name,
      hit: pv.hit, dMin: pv.dMin, dMax: pv.dMax, crit: pv.crit, mods: pv.mods,
      kill: pv.kill,
      warn: pv.counter ? 'Counterattack warning: ' + hoverUnit.name
        + ' will strike back for ~' + pv.counter + ' if it survives.' : null };
  }
  if (ui.hover && tileAt(state, ui.hover.x, ui.hover.y) === 'c'
    && state.crates[key(ui.hover.x, ui.hover.y)]) {
    return { title: 'Glass crate — ' + state.crates[key(ui.hover.x, ui.hover.y)] + ' HP',
      empty: 'Cover for whoever stands behind it. Click in weapon range to shatter it, '
        + 'or blast it with a Glass Bomb.' };
  }
  return null;
}

// ---- refresh / render ---------------------------------------------------

function refresh() {
  renderTopBar(state, campaign);
  renderTurnStrip(state);
  renderUnitCard(state, activeUnit(state));
  renderActions(buildActions(), onAction);
  renderPreview(buildPreview());
  renderIntent(currentIntent());
  renderLog(state);
  const unit = activeUnit(state);
  document.getElementById('end-btn').disabled = !isPlayerTurn();
  if (unit && unit.id !== lastActiveId) {
    lastActiveId = unit.id;
    ui.cursor = { x: unit.x, y: unit.y };
    if (unit.side === 'crew') ui.mode = 'move';
  }
  if (state.phase !== 'battle' && !overlayKind) {
    if (state.phase === 'victory') campaign.cleared[state.missionIndex] = true;
    showOverlay(state.phase);
  }
}

function showOverlay(kind) {
  overlayKind = kind;
  const overlay = document.getElementById('overlay');
  overlay.innerHTML = overlayHtml(kind, state, campaign, difficultyId);
  overlay.classList.remove('hidden');
  overlay.querySelectorAll('button[data-act]').forEach(btn => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.act;
      const arg = btn.dataset.arg;
      if (act === 'rewind') { hideOverlay(); doRewind(); }
      else if (act === 'start') { hideOverlay(); refresh(); scheduleAi(); }
      else if (act === 'diff') { newBattle(missionIndex, arg, seed); showOverlay('intro'); }
      else if (act === 'mission') { newBattle(parseInt(arg, 10), difficultyId, seed); showOverlay('intro'); }
      else if (act === 'next') { hideOverlay(); newBattle(missionIndex + 1, difficultyId, seed + 1); showOverlay('intro'); }
      else if (act === 'retry') { hideOverlay(); newBattle(missionIndex, difficultyId, seed + 13); }
      else if (act === 'menu') { newBattle(missionIndex, difficultyId, seed + 29); showOverlay('intro'); }
      else if (act === 'help') showOverlay('help');
      else if (act === 'close-help') {
        hideOverlay();
        if (state.stats.activations <= 1 && state.round === 1) showOverlay('intro');
        else refresh();
      }
    });
  });
}

function hideOverlay() {
  overlayKind = null;
  const overlay = document.getElementById('overlay');
  overlay.classList.add('hidden');
  overlay.innerHTML = '';
}

function boardUi() {
  const unit = activeUnit(state);
  const mine = isPlayerTurn() || ui.frozen;
  let reachable = null;
  let attackIds = null;
  let abilityTiles = null;
  let allyTiles = null;
  let hoverPath = null;
  if (unit && unit.side === 'crew' && state.phase === 'battle' && mine) {
    if (ui.mode === 'move' && (unit.ap > 0 || unit.dashPoints > 0)) {
      const points = unit.dashPoints > 0 ? unit.dashPoints : movePointsFor(unit);
      reachable = reachableTiles(state, unit, points);
      if (ui.hover) {
        const dest = reachable.get(key(ui.hover.x, ui.hover.y));
        if (dest) hoverPath = dest.path;
      }
    }
    if (unit.ap > 0 && ui.mode !== 'ability') {
      attackIds = new Set(enemiesInRange(state, unit).map(u => u.id));
    }
    if (ui.mode === 'ability') {
      const ability = abilityOf(unit, ui.abilityWhich);
      if (ability && ui.hover) {
        if (ability.target === 'tile') abilityTiles = tilesInRadius(ui.hover.x, ui.hover.y, 1);
        else if (ability.target === 'line') {
          const dx = Math.sign(ui.hover.x - unit.x);
          const dy = Math.sign(ui.hover.y - unit.y);
          if ((dx === 0) !== (dy === 0)) {
            abilityTiles = [1, 2, 3, 4].map(i => ({ x: unit.x + dx * i, y: unit.y + dy * i }))
              .filter(t => t.x >= 0 && t.y >= 0 && t.x < COLS && t.y < ROWS);
          }
        } else if (ability.target === 'ally') {
          allyTiles = state.units.filter(u => u.alive && u.side === 'crew'
            && manhattan(unit, u) <= ability.range[1])
            .map(u => ({ x: u.x, y: u.y }));
        } else if (ability.target === 'enemy') {
          attackIds = new Set(state.units.filter(u => u.alive && u.side !== unit.side
            && manhattan(unit, u) >= ability.range[0]
            && manhattan(unit, u) <= ability.range[1]).map(u => u.id));
        }
      }
    }
  }
  // Watched lanes from any overwatching unit.
  const overwatchTiles = [];
  for (const watcher of state.units) {
    if (!watcher.alive || watcher.status.overwatch <= 0) continue;
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const d = Math.abs(x - watcher.x) + Math.abs(y - watcher.y);
      if (d >= watcher.def.range[0] && d <= watcher.def.range[1]) {
        overwatchTiles.push({ x, y });
      }
    }
  }
  const intent = currentIntent();
  let intentLine = null;
  if (intent && intent.plan.targetTile) {
    intentLine = { from: { x: intent.unit.x, y: intent.unit.y }, to: intent.plan.targetTile };
  }
  return { reachable, attackIds, abilityTiles, allyTiles, hoverPath,
    overwatchTiles, intent: intentLine, hover: ui.hover, cursor: ui.cursor,
    activeUnit: unit, time: ui.time };
}

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (!ui.frozen) {
    ui.time += dt;
    effects.update(dt);
    for (const unit of state.units) {
      const k = Math.min(1, dt * 7);
      unit.drawX += (unit.x - unit.drawX) * k;
      unit.drawY += (unit.y - unit.drawY) * k;
      unit.flash = Math.max(0, unit.flash - dt * 3.2);
      unit.lunge = Math.max(0, unit.lunge - dt * 3.4);
    }
  }
  ctx.save();
  if (effects.shake > 0 && !ui.frozen) {
    ctx.translate((Math.random() - 0.5) * effects.shake,
      (Math.random() - 0.5) * effects.shake);
  }
  drawBoard(ctx, state, boardUi());
  drawUnits(ctx, state, { activeId: activeUnit(state)?.id,
    hoverUnit: ui.hoverUnit, time: ui.time });
  effects.draw(ctx);
  ctx.restore();
  requestAnimationFrame(frame);
}

// ---- simulation mode ------------------------------------------------------

function runSimulation(seedsPerCell) {
  const lines = [];
  let totalCrew = 0, totalReef = 0, totalDraw = 0;
  for (const diff of ['story', 'standard', 'brutal']) {
    for (let m = 0; m < 5; m++) {
      let crew = 0, reef = 0, draw = 0, rounds = 0;
      for (let s = 1; s <= seedsPerCell; s++) {
        const sim = createBattle(m, diff, s * 101 + m * 17);
        let guard = 0;
        while (sim.phase === 'battle' && guard++ < 600) {
          const unit = activeUnit(sim);
          if (!unit) break;
          runAiActivation(sim, unit);
        }
        if (sim.phase === 'victory') crew++;
        else if (sim.phase === 'defeat') reef++;
        else draw++;
        rounds += sim.round;
      }
      totalCrew += crew; totalReef += reef; totalDraw += draw;
      lines.push('mission ' + (m + 1) + ' ' + diff + ': crew ' + crew
        + ' reef ' + reef + ' draw ' + draw + ' avgRounds '
        + (rounds / seedsPerCell).toFixed(1));
    }
  }
  lines.push('TOTAL crew ' + totalCrew + ' reef ' + totalReef + ' draw ' + totalDraw);
  const out = document.getElementById('sim-output');
  out.textContent = lines.join('\n');
  out.classList.remove('hidden');
  document.title = 'SIM DONE crew ' + totalCrew + ' reef ' + totalReef + ' draw ' + totalDraw;
}

// ---- boot -------------------------------------------------------------------

attachInput(canvas, {
  onHover(tile) {
    if (ui.frozen) return;
    ui.hover = tile;
    ui.hoverUnit = tile ? unitAt(state, tile.x, tile.y) : null;
    if (tile) ui.cursor = tile;
    renderPreview(buildPreview());
  },
  onTileClick,
  onCancel() {
    if (overlayKind === 'help') { hideOverlay(); refresh(); return; }
    ui.mode = 'move';
    refresh();
  },
  onCursorMove(dx, dy) {
    ui.cursor = { x: Math.max(0, Math.min(COLS - 1, ui.cursor.x + dx)),
      y: Math.max(0, Math.min(ROWS - 1, ui.cursor.y + dy)) };
    ui.hover = ui.cursor;
    ui.hoverUnit = unitAt(state, ui.cursor.x, ui.cursor.y);
    renderPreview(buildPreview());
  },
  onConfirmCursor() { onTileClick(ui.cursor.x, ui.cursor.y); },
  onCycleTarget() {
    const unit = activeUnit(state);
    if (!unit || unit.side !== 'crew') return;
    const targets = enemiesInRange(state, unit);
    if (!targets.length) return;
    const idx = targets.findIndex(t => t === ui.hoverUnit);
    const next = targets[(idx + 1) % targets.length];
    ui.hover = { x: next.x, y: next.y };
    ui.hoverUnit = next;
    ui.cursor = ui.hover;
    renderPreview(buildPreview());
  },
  onEndActivation() {
    if (!isPlayerTurn()) return;
    endActivation(state);
    consumeFx();
    refresh();
    scheduleAi();
  },
  onAction,
  onHelp() { if (!overlayKind) showOverlay('help'); },
  onMute() { toggleMute(); },
});

function toggleMute() {
  audio.muted = !audio.muted;
  document.getElementById('mute-btn').textContent = audio.muted ? 'SOUND OFF' : 'SOUND ON';
}
document.getElementById('mute-btn').addEventListener('click', toggleMute);
document.getElementById('help-btn').addEventListener('click', () => {
  if (!overlayKind) showOverlay('help');
});
document.getElementById('end-btn').addEventListener('click', () => {
  if (!isPlayerTurn()) return;
  endActivation(state);
  consumeFx();
  refresh();
  scheduleAi();
});

const shot = parseInt(params.get('shot') || '0', 10);
if (params.get('sim')) {
  newBattle(0, 'standard', 7);
  runSimulation(Math.max(1, parseInt(params.get('sim'), 10) || 4));
} else if (shot && SHOT_SETUP[shot]) {
  const setup = SHOT_SETUP[shot];
  newBattle(setup.mission, setup.difficulty, seed);
  ui.time = 1.35;
  stageShot(shot, state, ui, effects, campaign);
  state.fx = [];
  refresh();
  if (shot === 1) showRewindBanner(state.round, true);
  if (state.phase === 'victory') showOverlay('victory');
} else {
  newBattle(missionIndex, difficultyId, seed);
  if (!params.get('play')) showOverlay('intro');
  else scheduleAi();
}
requestAnimationFrame(frame);
