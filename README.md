# Rewind the Reef — Glassharbor Tactics

**Undo one whole round per mission, death included.** Every enemy
telegraphs its next move; you hold a single rewind charge. Burn it to
erase a round where your warden died, the cart smashed, or the lethal
shot whiffed — the dice rewind too, so replay it differently. Spend it
early and every later round is played for keeps.

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/melatim80186/makefun-best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/melatim80186/makefun-best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

A complete turn-based tactics game in the browser. The tide-lock harbor
guild of Glassharbor defends its glass docks from reef husks crawling
out of the shallows. Every fighter activates in individual initiative
order with 2 action points; cover, height, flanking, overwatch,
counterattacks, status effects, and a telegraphed enemy plan make every
activation a real decision.

![Cover screenshot](screenshots/1-cover-rewind.jpg)

## How to play

Open `game/index.html` in desktop Chrome. It runs fully offline — no
network requests, no external assets, all art and sound synthesized in
code.

Pick a mission and difficulty, then fight. On a crew member's
activation, blue tiles are reachable moves (numbers are movement cost),
red-ringed enemies can be attacked, and hovering any enemy shows the
full damage preview: hit chance with every modifier listed, damage
range, crit chance, lethal marker, and counterattack warning. The
dashed red line and the Enemy Intent panel show the next reef unit's
actual plan — move the target, break line of sight, or kill it first.

### Controls

- Mouse: click a blue tile to move, click a red-ringed enemy to attack,
  hover for previews, right-click / Esc cancels targeting.
- Keys: `1`-`5` actions, `O` overwatch, `D` defend, `R` rewind the
  round (once per mission), `Space` end
  activation, arrows/WASD move the cursor, `Enter` confirm at cursor,
  `Tab` cycle attackable targets, `H` help, `M` mute.

## Features

- **⏪ One rewind per mission**: a full round snapshot (positions, HP,
  statuses, crates, cooldowns, log, and RNG state) restored on demand,
  even from the defeat screen. The decision is when to burn it.
- **5 campaign missions** with different objectives: rout, seize and
  hold the beacon against a turn limit, survive 6 rounds of waves,
  protect the lantern cart, and a boss finale. Mission select,
  campaign progress pips, star ratings, and battle stats.
- **3 difficulties** (Story / Standard / Brutal) scaling enemy health,
  enemy damage, and player healing.
- **6 crew classes** with distinct silhouettes and signature abilities:
  Warden (Aegis Slam), Lancer (Piercing Line), Arbalist (Pinning Bolt),
  Tidecaller (Mend Tide + Riptide Push), Sapper (Glass Bomb),
  Skirmisher (Slipstream dash). Five fielded per mission.
- **6 enemy kinds**: Reef Husk, Acid Spitter, Dock Brute, Mist Wraith,
  Reef Acolyte, and the Captain of the Reef boss, who summons husks as
  it bleeds and calls tide waves.
- **8 terrain types** on a 12x9 grid: dock planks, kelp cover, high
  gantry (+1 range / +10 hit / +2 damage), shallow tide (move cost 2),
  stone walls (block sight), destructible glass crates (directional
  cover), steam vents (hazard), and the tide beacon objective.
- **Deep combat math**: base 85 hit, cover -25, height +10, flank +15,
  marked +15, overwatch reaction -15, clamped 35-98; 10-30% crits for
  +50%; half-damage counterattacks; minimum ranges; line of sight.
- **6 status effects**: burn, stun, shield, marked, slowed, overwatch
  (plus a focused-crit buff), with icons and explanatory log lines.
- **Planning enemy AI** that evaluates every reachable tile and action:
  expected damage, kills, wounded focus, healing, cover/height,
  hazard and overwatch avoidance, and objective pressure. The same
  planner drives both sides in `?sim=N` balance simulations.
- **Honest enemy intent**: the telegraph shows the exact plan the AI
  will execute if the board does not change.
- **Feel**: move tweens, attack lunges and projectile arcs, hit flash,
  floating damage numbers, particles, screen shake, turn banners, a
  reason-giving combat log, and WebAudio-synthesized sound with mute.
- **Deterministic**: seeded RNG (`?seed=`), staged screenshot states
  (`?shot=1..4`), and AI-versus-AI simulation mode (`?sim=N`).

## Source layout

One job per file under `game/src/`: `classes-and-enemies` (data),
`campaign-maps`, `terrain-and-sight` (cover/LOS), `pathfinding`,
`combat-preview` (hit math + resolution), `abilities-and-status`,
`battle-state` (turn engine/objectives), `enemy-ai` (planner/intent),
`render-board`, `render-units`, `render-hud`, `effects-and-audio`,
`input-controls`, `shot-staging`, and `main` (controller).

`main.ts` is the hand-in program: it copies `game/` and
`screenshots/` to the output directory and writes `dossier.json` via
the vendor kit helper.

## License

MIT — see `LICENSE`.
