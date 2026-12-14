// Glassharbor Tactics — deterministic screenshot staging.
// Each shot builds a real mid-battle state through the game's own
// state (units placed, wounded, statuses applied, a unit selected
// with overlays and preview up, log lines written) and freezes the
// effects layer at a readable frame. Nothing here is a mock image:
// the same code paths render these frames as live play.

export const SHOT_SETUP = {
  1: { mission: 1, difficulty: 'standard' }, // seize the beacon, cover shot
  2: { mission: 0, difficulty: 'standard' }, // sapper glass bomb
  3: { mission: 3, difficulty: 'standard' }, // protect the cart
  4: { mission: 4, difficulty: 'standard' }, // victory over the boss board
};

function byKind(state, kind, nth) {
  const list = state.units.filter(u => u.kind === kind);
  return list[nth || 0];
}

function place(unit, x, y, hp) {
  unit.x = x; unit.y = y;
  unit.drawX = x; unit.drawY = y;
  if (hp !== undefined) unit.hp = Math.min(hp, unit.maxHp);
  unit.alive = unit.hp > 0;
}

function makeActive(state, unit) {
  state.turnIdx = state.order.indexOf(unit.id);
  unit.ap = 2;
  state.version++;
}

function setLog(state, lines) {
  state.logLines = lines.map(([text, cls]) => ({ text, cls: cls || '' }));
}

export function stageShot(n, state, ui, effects, campaign) {
  ui.frozen = true;
  if (n === 1) {
    // Mira on the high gantry, lining up a husk hiding behind a crate.
    const mira = byKind(state, 'arbalist');
    const bram = byKind(state, 'warden');
    const sella = byKind(state, 'lancer');
    const juno = byKind(state, 'tidecaller');
    const ves = byKind(state, 'skirmisher');
    place(mira, 2, 3, 17);
    place(bram, 4, 5, 24);
    bram.status.shield = 8;
    place(sella, 5, 6, 19);
    place(juno, 1, 6, 25);
    place(ves, 4, 2, 21);
    ves.status.buff = 1;
    const huskA = byKind(state, 'husk', 0);
    const huskB = byKind(state, 'husk', 1);
    const huskC = byKind(state, 'husk', 2);
    place(huskA, 8, 3, 15);          // behind the crate at (7,3): cover
    place(huskB, 5, 1, 21);
    place(huskC, 8, 6, 9);
    huskC.status.marked = 2;
    place(byKind(state, 'spitter', 0), 10, 2, 19);
    place(byKind(state, 'spitter', 1), 9, 6, 12);
    place(byKind(state, 'wraith'), 6, 5, 17);
    place(byKind(state, 'acolyte'), 11, 7, 21);
    state.round = 3;
    state.rewindCharges = 1;
    state.actionsThisRound = 4;
    makeActive(state, mira);
    ui.mode = 'move';
    ui.hover = { x: 8, y: 3 };
    ui.hoverUnit = huskA;
    setLog(state, [
      ['⏪ Rewind ready — undo this whole round, once.', 'sys'],
      ['Bram defends (+8 shield).', 'good'],
      ['Acid Spitter misses Sella (60% — the kelp grove swallowed the shot).', 'good'],
      ['Ves slips through the mist — dash ready, next hit focused.', 'good'],
      ['Mira claims the high gantry: +1 range, +10 hit, +2 damage.', 'sys'],
    ]);
  } else if (n === 2) {
    // Pip's glass bomb about to land on a husk cluster by the crates.
    const pip = byKind(state, 'sapper');
    const bram = byKind(state, 'warden');
    const mira = byKind(state, 'arbalist');
    const sella = byKind(state, 'lancer');
    const juno = byKind(state, 'tidecaller');
    place(pip, 3, 4, 25);
    place(bram, 4, 3, 28);
    place(mira, 1, 3, 23);
    mira.status.overwatch = 1;
    place(sella, 4, 6, 20);
    place(juno, 2, 6, 18);
    const huskA = byKind(state, 'husk', 0);
    const huskB = byKind(state, 'husk', 1);
    const huskC = byKind(state, 'husk', 2);
    place(huskA, 6, 4, 14);
    huskA.status.burn = 2;
    place(huskB, 7, 4, 21);
    place(huskC, 6, 5, 8);
    huskC.status.burn = 1;
    place(byKind(state, 'spitter', 0), 9, 3, 19);
    place(byKind(state, 'spitter', 1), 10, 6, 11);
    place(byKind(state, 'acolyte'), 9, 7, 21);
    state.round = 2;
    makeActive(state, pip);
    ui.mode = 'ability';
    ui.abilityWhich = 1;
    ui.hover = { x: 6, y: 4 };
    ui.hoverUnit = huskA;
    setLog(state, [
      ['Sella hits Reef Husk for 9 (flanked).', 'good'],
      ['Pip lobs a glass bomb over the wall!', 'sys'],
      ['Reef Husk burns for 3.', 'good'],
      ['Glass Bomb: radius 1, burn, and shatters crates.', 'sys'],
    ]);
    effects.floater(6, 4, '10', '#ffd54f', true);
    effects.floater(7, 4, 'MISS', '#eceff1', false);
    effects.floater(6, 5, 'BURN', '#ff8a65', false);
    effects.burst(6, 4, '#ffb74d', 26, 150);
    effects.ring(6, 4, '#ffcc80');
  } else if (n === 3) {
    // The lantern cart is hurt; Juno is about to mend it while Mira
    // watches the lane and the wraiths dive for the light.
    const juno = byKind(state, 'tidecaller');
    const bram = byKind(state, 'warden');
    const mira = byKind(state, 'arbalist');
    const sella = byKind(state, 'lancer');
    const pip = byKind(state, 'sapper');
    place(state.cart, 2, 4, 16);
    place(juno, 2, 6, 22);
    place(bram, 3, 3, 30);
    bram.status.shield = 8;
    place(mira, 1, 4, 19);
    mira.status.overwatch = 1;
    place(sella, 4, 5, 24);
    sella.status.overwatch = 1;
    place(pip, 1, 6, 25);
    place(byKind(state, 'wraith', 0), 6, 3, 17);
    place(byKind(state, 'wraith', 1), 7, 6, 10);
    byKind(state, 'wraith', 1).status.marked = 2;
    place(byKind(state, 'husk'), 8, 4, 21);
    place(byKind(state, 'spitter', 0), 8, 2, 19);
    place(byKind(state, 'spitter', 1), 10, 5, 14);
    place(byKind(state, 'acolyte'), 9, 4, 21);
    place(byKind(state, 'brute'), 10, 7, 46);
    state.round = 3;
    makeActive(state, juno);
    ui.mode = 'ability';
    ui.abilityWhich = 1;
    ui.hover = { x: 2, y: 4 };
    ui.hoverUnit = state.cart;
    setLog(state, [
      ['Mist Wraith hits Lantern Cart for 8.', 'bad'],
      ['Mira settles into overwatch.', 'good'],
      ['Bram defends (+8 shield) beside the cart.', 'good'],
      ['The reef hunts the lantern — screen it!', 'sys'],
    ]);
    effects.floater(2, 4, '-8', '#ff5252', true);
  } else if (n === 4) {
    // The Captain is shattered; victory panel over the boss board.
    const bram = byKind(state, 'warden');
    const mira = byKind(state, 'arbalist');
    const sella = byKind(state, 'lancer');
    const juno = byKind(state, 'tidecaller');
    const ves = byKind(state, 'skirmisher');
    place(bram, 10, 4, 18);
    place(mira, 1, 3, 15);
    place(sella, 10, 6, 12);
    place(juno, 1, 6, 20);
    place(ves, 10, 2, 9);
    makeActive(state, bram);
    bram.ap = 0;
    const boss = byKind(state, 'boss');
    place(boss, 10, 4, 0);
    place(byKind(state, 'brute'), 9, 2, 0);
    place(byKind(state, 'acolyte'), 11, 6, 7);
    place(byKind(state, 'spitter'), 11, 2, 0);
    place(byKind(state, 'wraith'), 8, 6, 0);
    place(byKind(state, 'husk'), 8, 3, 0);
    state.round = 7;
    state.phase = 'victory';
    state.endReason = 'The Captain of the Reef is shattered!';
    state.stats = { shots: 31, hits: 24, damage: 212, crewLost: 0, activations: 58 };
    campaign.cleared = [true, true, true, true, true];
    ui.mode = 'move';
    ui.hover = null;
    ui.hoverUnit = null;
    setLog(state, [
      ['Mira CRITS Captain of the Reef for 16.', 'good'],
      ['The Captain of the Reef is shattered!', 'good'],
    ]);
    effects.burst(10, 4, '#9575cd', 30, 140);
    effects.floater(10, 4, '16', '#ffd54f', true);
  }
  state.fx = [];
}
