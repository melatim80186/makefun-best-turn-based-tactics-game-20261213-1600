// Glassharbor Tactics — DOM heads-up display.
// Top bar (mission + objective), the initiative strip, the active-unit
// card with portrait, action buttons with hotkeys and cooldowns, the
// damage-preview box, the enemy-intent box, and the combat log. Text
// is sized to stay legible when a screenshot shrinks to 768 wide.

import { STATUS_INFO } from './classes-and-enemies.js';
import { activeUnit, upcomingUnits, battleRating, accuracy,
  canRewind } from './battle-state.js';
import { drawFigure } from './render-units.js';

const $ = id => document.getElementById(id);
export const esc = s => String(s).replace(/[&<>"]/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function renderTopBar(state, campaign) {
  $('mission-line').textContent = 'Mission ' + state.mission.id + ' · ' + state.mission.title;
  let objective = state.mission.objective;
  if (state.mission.type === 'hold') {
    objective += '  (Round ' + Math.min(state.round, state.mission.roundsToSurvive)
      + ' of ' + state.mission.roundsToSurvive + ')';
  }
  if (state.mission.type === 'seize') {
    objective += state.beaconHold
      ? '  BEACON HELD — survive to next round!'
      : '  (Round ' + state.round + ' of ' + state.mission.turnLimit + ')';
  }
  $('objective-text').textContent = objective;
  $('round-num').textContent = state.round;
  $('diff-name').textContent = state.diff.name;
  const rewindChip = $('rewind-num');
  if (rewindChip) {
    rewindChip.textContent = '⏪ ×' + state.rewindCharges;
    rewindChip.parentElement.classList.toggle('spent', state.rewindCharges <= 0);
  }
  $('campaign-pips').innerHTML = [0, 1, 2, 3, 4].map(i => {
    const cls = campaign.cleared[i] ? 'done' : i === state.missionIndex ? 'current' : '';
    return '<div class="pip ' + cls + '">' + (i + 1) + '</div>';
  }).join('');
}

export function renderTurnStrip(state) {
  const active = activeUnit(state);
  const units = upcomingUnits(state, 11);
  $('turn-strip').innerHTML = units.map(u => {
    const frac = Math.max(0, Math.round(100 * u.hp / u.maxHp));
    return '<div class="turn-chip ' + u.side + (u === active ? ' active' : '')
      + (u.alive ? '' : ' dead') + '">'
      + (u === active ? '<div class="tc-now">NOW</div>' : '')
      + '<div class="tc-name">' + esc(u.name) + '</div>'
      + '<div class="tc-class">' + esc(u.def.name) + '</div>'
      + '<div class="tc-hp"><i style="width:' + frac + '%"></i></div></div>';
  }).join('');
}

export function showBanner(unit) {
  const banner = $('banner');
  banner.textContent = unit.side === 'crew'
    ? unit.name + ' — ' + unit.def.name
    : 'Enemy: ' + unit.def.name;
  banner.className = 'show' + (unit.side === 'reef' ? ' reef' : '');
  clearTimeout(showBanner.timer);
  showBanner.timer = setTimeout(() => { banner.className = ''; }, 1500);
}

export function showRewindBanner(round, hold) {
  const banner = $('banner');
  banner.textContent = '⏪ REWOUND — Round ' + round + ' begins again';
  banner.className = 'show rewind';
  clearTimeout(showBanner.timer);
  if (!hold) {
    showBanner.timer = setTimeout(() => { banner.className = ''; }, 2200);
  }
}

function statusTags(unit) {
  const tags = [];
  for (const [name, info] of Object.entries(STATUS_INFO)) {
    const v = unit.status[name];
    if (v > 0) {
      tags.push('<span class="status-tag st-' + name + '" title="' + esc(info.blurb) + '">'
        + info.label + (name === 'shield' ? ' ' + v : v > 1 ? ' ' + v : '') + '</span>');
    }
  }
  return tags.length ? tags.join('') : '<span style="font-size:11.5px;color:#8a744a;font-weight:700">No status effects</span>';
}

export function renderUnitCard(state, focusUnit) {
  const unit = focusUnit || activeUnit(state);
  const card = $('unit-card');
  if (!unit) { card.innerHTML = ''; return; }
  const isActive = unit === activeUnit(state) && state.phase === 'battle';
  const frac = Math.max(0, Math.round(100 * unit.hp / unit.maxHp));
  const apPips = [0, 1].map(i =>
    '<span class="ap-pip' + (isActive && unit.ap > i ? ' on' : '') + '"></span>').join('');
  card.innerHTML =
    '<div class="uc-top"><canvas id="portrait" width="62" height="62"></canvas><div style="flex:1;min-width:0">'
    + '<div class="uc-name">' + esc(unit.name) + (isActive ? ' <span style="color:#b98a1d;font-size:13px">ACTING</span>' : '') + '</div>'
    + '<div class="uc-class' + (unit.side === 'reef' ? ' reef' : '') + '">'
    + esc(unit.def.name) + ' · ' + esc(unit.def.role) + '</div>'
    + '<div class="hp-bar' + (unit.side === 'reef' ? ' reef' : '') + '"><i style="width:'
    + frac + '%"></i><span>HP ' + unit.hp + ' / ' + unit.maxHp
    + (unit.status.shield ? '  (+' + unit.status.shield + ' shield)' : '') + '</span></div>'
    + '</div></div>'
    + '<div class="uc-stats">'
    + '<div><label>AP</label><span class="ap-pips">' + apPips + '</span></div>'
    + '<div><label>MOVE</label>' + unit.def.move + '</div>'
    + '<div><label>RANGE</label>' + unit.def.range[0] + '-' + unit.def.range[1] + '</div>'
    + '<div><label>DAMAGE</label>' + unit.def.dmg[0] + '-' + unit.def.dmg[1] + '</div>'
    + '<div><label>CRIT</label>' + unit.def.crit + '%</div>'
    + '</div>'
    + '<div class="status-row">' + statusTags(unit) + '</div>';
  const portrait = $('portrait');
  if (portrait) {
    const pctx = portrait.getContext('2d');
    drawFigure(pctx, unit, 31, 34, 1.1);
  }
}

// actions: [{ id, name, desc, hotkey, disabled, selected, cooldown }]
export function renderActions(actions, onAction) {
  const box = $('actions');
  box.innerHTML = '';
  for (const action of actions) {
    const btn = document.createElement('button');
    btn.className = 'action-btn' + (action.selected ? ' sel' : '')
      + (action.wide ? ' wide rewind-btn' : '');
    btn.disabled = !!action.disabled;
    btn.innerHTML = '<div class="ab-name"><span>' + esc(action.name)
      + (action.cooldown ? ' <span class="ab-cd">CD ' + action.cooldown + '</span>' : '')
      + '</span><kbd>' + esc(action.hotkey) + '</kbd></div>'
      + '<div class="ab-desc">' + esc(action.desc) + '</div>';
    btn.addEventListener('click', () => onAction(action.id));
    box.appendChild(btn);
  }
}

// preview: null | { title, hit, dMin, dMax, crit, mods, warn, kill, empty }
export function renderPreview(preview) {
  const box = $('preview-box');
  if (!preview) {
    box.innerHTML = '<div class="panel-head">DAMAGE PREVIEW</div>'
      + '<div class="pv-empty">Hover an enemy to see hit chance, damage, '
      + 'and every modifier before you commit.</div>';
    return;
  }
  if (preview.empty) {
    box.innerHTML = '<div class="panel-head">DAMAGE PREVIEW</div>'
      + '<div class="pv-title">' + esc(preview.title) + '</div>'
      + '<div class="pv-empty">' + esc(preview.empty) + '</div>';
    return;
  }
  const mods = preview.mods.map(m =>
    '<div>' + esc(m.label) + ' <span class="' + (m.value >= 0 ? 'pos' : 'neg') + '">'
    + (m.value >= 0 ? '+' : '') + m.value + '</span></div>').join('');
  box.innerHTML = '<div class="panel-head">DAMAGE PREVIEW</div>'
    + '<div class="pv-title">' + esc(preview.title) + '</div>'
    + '<div class="pv-big"><div class="pv-hit">' + preview.hit + '%</div>'
    + '<div class="pv-dmg">' + preview.dMin + '-' + preview.dMax + ' dmg'
    + ' · crit ' + preview.crit + '%</div>'
    + (preview.kill ? '<div class="pv-kill">LETHAL</div>' : '') + '</div>'
    + '<div class="pv-lines">' + mods + '</div>'
    + (preview.warn ? '<div class="pv-warn">' + esc(preview.warn) + '</div>' : '');
}

export function renderIntent(intent) {
  const box = $('intent-box');
  if (!intent) {
    box.innerHTML = '<div class="panel-head">ENEMY INTENT</div>'
      + '<div class="intent-text">The battle is decided.</div>';
    return;
  }
  box.innerHTML = '<div class="panel-head">ENEMY INTENT — NEXT REEF ACTIVATION</div>'
    + '<div class="intent-text"><b>' + esc(intent.unit.name) + '</b> will '
    + esc(intent.plan.describe) + '.</div>';
}

export function renderLog(state) {
  const lines = state.logLines.slice(-5);
  $('log-lines').innerHTML = lines.map(l =>
    '<div class="' + (l.cls ? 'lg-' + l.cls : '') + '">' + esc(l.text) + '</div>').join('');
}

// ---- overlays -------------------------------------------------------

export function overlayHtml(kind, state, campaign, difficultyId) {
  if (kind === 'intro') {
    const m = state.mission;
    const diffBtns = ['story', 'standard', 'brutal'].map(d =>
      '<button class="big-btn alt' + (d === difficultyId ? ' sel' : '')
      + '" data-act="diff" data-arg="' + d + '">'
      + d[0].toUpperCase() + d.slice(1) + '</button>').join('');
    const missionBtns = [0, 1, 2, 3, 4].map(i =>
      '<button data-act="mission" data-arg="' + i + '" class="'
      + (i === state.missionIndex ? 'sel' : '') + '">Mission ' + (i + 1)
      + '<small>' + ['Rout', 'Seize', 'Hold', 'Protect', 'Boss'][i]
      + (campaign.cleared[i] ? ' · cleared' : '') + '</small></button>').join('');
    return '<div class="overlay-card"><h2>GLASSHARBOR TACTICS — REWIND THE REEF</h2>'
      + '<h1>Mission ' + m.id + ': ' + esc(m.title) + '</h1>'
      + '<p class="hook-line">Every enemy telegraphs its next move. '
      + 'You hold <b>one rewind</b>: undo a whole round, death included — '
      + 'once per mission, so spend it like it matters.</p>'
      + '<p>' + esc(m.briefing) + '</p>'
      + '<p><b>Objective:</b> ' + esc(m.objective) + '</p>'
      + '<div class="mission-grid">' + missionBtns + '</div>'
      + '<div class="btn-row">' + diffBtns + '</div>'
      + '<div class="btn-row"><button class="big-btn" data-act="start">BEGIN BATTLE</button>'
      + '<button class="big-btn alt" data-act="help">HOW TO PLAY</button></div></div>';
  }
  if (kind === 'victory' || kind === 'defeat') {
    const won = kind === 'victory';
    const stars = battleRating(state);
    const starHtml = won
      ? '<div class="stars">' + [1, 2, 3].map(i =>
          i <= stars ? '★' : '<span class="off">★</span>').join('') + '</div>'
      : '';
    const pips = [0, 1, 2, 3, 4].map(i =>
      '<div class="pip ' + (campaign.cleared[i] ? 'done' : i === state.missionIndex ? 'current' : '')
      + '" style="width:22px;height:22px;font-size:12px">' + (i + 1) + '</div>').join('');
    return '<div class="overlay-card"><h2>MISSION ' + state.mission.id + ' — '
      + esc(state.mission.title.toUpperCase()) + '</h2>'
      + '<h1>' + (won ? 'VICTORY' : 'DEFEAT') + '</h1>' + starHtml
      + '<p>' + esc(state.endReason || '') + '</p>'
      + '<div class="stat-grid">'
      + '<div><label>ROUNDS</label><strong>' + state.round + '</strong></div>'
      + '<div><label>CREW LOST</label><strong>' + state.stats.crewLost + '</strong></div>'
      + '<div><label>DAMAGE DEALT</label><strong>' + state.stats.damage + '</strong></div>'
      + '<div><label>ACCURACY</label><strong>' + accuracy(state) + '%</strong></div>'
      + '</div>'
      + '<div style="display:flex;gap:6px;justify-content:center">' + pips + '</div>'
      + '<div class="btn-row">'
      + (!won && canRewind(state)
          ? '<button class="big-btn rewind-big" data-act="rewind">'
            + '⏪ REWIND THIS ROUND</button>' : '')
      + (won && state.missionIndex < 4
          ? '<button class="big-btn" data-act="next">NEXT MISSION</button>'
          : won ? '<button class="big-btn" data-act="menu">CAMPAIGN COMPLETE</button>' : '')
      + '<button class="big-btn' + (won ? ' alt' : '')
      + '" data-act="retry">' + (won ? 'REPLAY' : 'TRY AGAIN') + '</button>'
      + '<button class="big-btn alt" data-act="menu">MISSION SELECT</button>'
      + '</div></div>';
  }
  if (kind === 'help') {
    return '<div class="overlay-card" style="width:640px"><h2>HOW TO PLAY</h2>'
      + '<div class="help-cols">'
      + '<p><b>Activations.</b> Fighters act in speed order (strip on top). '
      + 'Each gets 2 action points: move, attack, ability, overwatch, or defend, in any order.</p>'
      + '<p><b>Hit math.</b> Base 85. Kelp/crate cover −25, high gantry +10 hit '
      + 'and +2 damage and +1 range, flanking +15, marked +15. Crits deal +50%.</p>'
      + '<p><b>Terrain.</b> Tide costs 2 move. Walls block sight. Crates are '
      + 'destructible cover. Vents burn for 3. The beacon is an objective.</p>'
      + '<p><b>Overwatch.</b> Ranged units fire a reaction shot (−15 hit) at the '
      + 'first enemy crossing their range. Watch the eye icon.</p>'
      + '<p><b>Counterattack.</b> A defender who survives and can reach you '
      + 'strikes back at half damage. The preview warns you first.</p>'
      + '<p><b>Enemy intent.</b> The dashed red line and panel show the next '
      + 'reef unit\'s real plan. Move the target, break line of sight, or kill it first.</p>'
      + '<p><b>⏪ Rewind.</b> Once per mission, undo the entire current round — '
      + 'moves, shots, statuses, even a death or a smashed cart. The dice rewind '
      + 'too, so replay the round differently or the same shots land the same way. '
      + 'Burn it early and every later round is for keeps.</p>'
      + '<p><b>Status.</b> Burn, stun (−1 AP), shield, marked, slowed. '
      + 'Juno\'s Mend Tide cleanses them all.</p>'
      + '<p><b>Keys.</b> Click move/attack · 1-5 actions · O overwatch · D defend · R rewind · '
      + 'Space end · Arrows/WASD cursor · Enter confirm · Tab cycle targets · Esc cancel · M mute.</p>'
      + '</div><div class="btn-row"><button class="big-btn" data-act="close-help">BACK TO BATTLE</button></div></div>';
  }
  return '';
}
