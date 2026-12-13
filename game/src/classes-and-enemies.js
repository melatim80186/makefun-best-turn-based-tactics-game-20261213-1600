// Glassharbor Tactics — unit classes, enemy kinds, terrain definitions.
// Every number that defines a fighter lives here so balance can be tuned
// in one place. Abilities are described for the UI; their effects are
// implemented in abilities-and-status.js.

export const TILE = 64;
export const COLS = 12;
export const ROWS = 9;

// Terrain legend used by the campaign maps.
// move: action-point movement cost to enter. cover: hit-chance penalty
// for shots at a unit standing here. blocksSight: stops ranged lines.
export const TERRAIN = {
  '.': { id: 'dock',    name: 'Dock planks',  move: 1, cover: 0,  passable: true,  blocksSight: false,
         blurb: 'Open dock. No cover.' },
  'k': { id: 'kelp',    name: 'Kelp grove',   move: 1, cover: 25, passable: true,  blocksSight: false,
         blurb: 'Cover: shots at you lose 25 hit.' },
  'g': { id: 'gantry',  name: 'High gantry',  move: 1, cover: 0,  passable: true,  blocksSight: false,
         blurb: 'Height: +1 range, +10 hit, +2 damage.' },
  '~': { id: 'tide',    name: 'Shallow tide', move: 2, cover: 0,  passable: true,  blocksSight: false,
         blurb: 'Flooded boards. Costs 2 move to enter.' },
  '#': { id: 'wall',    name: 'Stone wall',   move: 99, cover: 0, passable: false, blocksSight: true,
         blurb: 'Impassable. Blocks line of sight.' },
  'c': { id: 'crate',   name: 'Glass crate',  move: 99, cover: 0, passable: false, blocksSight: false,
         blurb: 'Destructible. Stand behind it for 25 cover.' },
  'v': { id: 'vent',    name: 'Steam vent',   move: 1, cover: 0,  passable: true,  blocksSight: false,
         blurb: 'Hazard: 3 damage when your activation starts here.' },
  'b': { id: 'beacon',  name: 'Tide beacon',  move: 1, cover: 0,  passable: true,  blocksSight: false,
         blurb: 'Objective tile. Hold it to claim the dock.' },
};

export const CRATE_HP = 12;

// The six harbor crew. range is [min, max] in Manhattan tiles; a min
// above 1 means the weapon cannot fire point-blank.
export const CLASSES = {
  warden: {
    name: 'Warden', crewName: 'Bram', glyph: 'W', color: '#ff6b4a', dark: '#b83a1f',
    hp: 36, move: 4, range: [1, 1], dmg: [9, 12], speed: 5, crit: 10,
    role: 'Tank · melee anchor',
    ability: { id: 'aegis', name: 'Aegis Slam', cooldown: 3, target: 'enemy', range: [1, 1],
      desc: 'Slam for damage, 60% stun, and shield you + adjacent allies for 6.' },
  },
  lancer: {
    name: 'Lancer', crewName: 'Sella', glyph: 'L', color: '#ffb020', dark: '#b97a08',
    hp: 27, move: 5, range: [1, 2], dmg: [7, 10], speed: 7, crit: 10,
    role: 'Reach striker · line attacks',
    ability: { id: 'pierce', name: 'Piercing Line', cooldown: 3, target: 'line', range: [1, 4],
      desc: 'Skewer every enemy in a straight line up to 4 tiles. Ignores cover.' },
  },
  arbalist: {
    name: 'Arbalist', crewName: 'Mira', glyph: 'A', color: '#2ec4b6', dark: '#178a7e',
    hp: 23, move: 4, range: [2, 5], dmg: [8, 11], speed: 6, crit: 15,
    role: 'Long range · no point-blank shots',
    ability: { id: 'pin', name: 'Pinning Bolt', cooldown: 3, target: 'enemy', range: [2, 5],
      desc: 'Damage, then slowed (half move) and marked (+15 to be hit).' },
  },
  tidecaller: {
    name: 'Tidecaller', crewName: 'Juno', glyph: 'T', color: '#4da3ff', dark: '#2563b8',
    hp: 25, move: 4, range: [1, 3], dmg: [5, 7], speed: 6, crit: 10,
    role: 'Healer · battlefield shoves',
    ability: { id: 'mend', name: 'Mend Tide', cooldown: 3, target: 'ally', range: [0, 4],
      desc: 'Heal an ally (or the cart) for 10 and cleanse burn/stun/slow/mark.' },
    ability2: { id: 'push', name: 'Riptide Push', cooldown: 2, target: 'enemy', range: [1, 3],
      desc: 'Shove an enemy 2 tiles. Walls and vents add bonus damage.' },
  },
  sapper: {
    name: 'Sapper', crewName: 'Pip', glyph: 'S', color: '#ff8fab', dark: '#c24d6d',
    hp: 25, move: 4, range: [2, 4], dmg: [6, 9], speed: 5, crit: 10, lobbed: true,
    role: 'Lobbed bombs · arcs over walls',
    ability: { id: 'bomb', name: 'Glass Bomb', cooldown: 3, target: 'tile', range: [2, 4],
      desc: 'Blast radius 1: heavy damage, burn, and shatters crates.' },
  },
  skirmisher: {
    name: 'Skirmisher', crewName: 'Ves', glyph: 'V', color: '#b8e62e', dark: '#7ba313',
    hp: 25, move: 7, range: [1, 1], dmg: [7, 10], speed: 9, crit: 20,
    role: 'Fast flanker · huge move',
    ability: { id: 'slip', name: 'Slipstream', cooldown: 3, target: 'self', range: [0, 0],
      desc: 'Dash up to 4 extra tiles; your next attack gains +35 crit.' },
  },
};

export const ENEMIES = {
  husk: {
    name: 'Reef Husk', glyph: 'H', color: '#9b7ede', dark: '#5e3fa8',
    hp: 21, move: 4, range: [1, 1], dmg: [6, 9], speed: 5, crit: 10,
    role: 'Melee shambler',
    ability: { id: 'brace', name: 'Brace', cooldown: 3, target: 'self', range: [0, 0],
      desc: 'Gain 8 shield.' },
  },
  spitter: {
    name: 'Acid Spitter', glyph: 'P', color: '#c86dd7', dark: '#8a3fa0',
    hp: 19, move: 4, range: [2, 4], dmg: [5, 8], speed: 6, crit: 10,
    role: 'Ranged · acid sets you burning',
    ability: { id: 'acid', name: 'Acid Glob', cooldown: 3, target: 'enemy', range: [2, 4],
      desc: 'Damage and guaranteed burn.' },
  },
  brute: {
    name: 'Dock Brute', glyph: 'B', color: '#7c4dff', dark: '#4527a0',
    hp: 46, move: 3, range: [1, 1], dmg: [10, 14], speed: 3, crit: 10,
    role: 'Slow wall of meat · area slam',
    ability: { id: 'slam', name: 'Harbor Slam', cooldown: 3, target: 'tile', range: [1, 1],
      desc: 'Slam every adjacent foe.' },
  },
  wraith: {
    name: 'Mist Wraith', glyph: 'R', color: '#b39ddb', dark: '#6a4fa3',
    hp: 17, move: 7, range: [1, 1], dmg: [7, 10], speed: 10, crit: 30,
    role: 'Fast assassin · high crit',
    ability: { id: 'mist', name: 'Mist Step', cooldown: 3, target: 'self', range: [0, 0],
      desc: 'Dash up to 4 extra tiles; next attack +35 crit.' },
  },
  acolyte: {
    name: 'Reef Acolyte', glyph: 'Y', color: '#9575cd', dark: '#5e35b1',
    hp: 21, move: 4, range: [2, 3], dmg: [4, 6], speed: 6, crit: 10,
    role: 'Heals the reef · marks targets',
    ability: { id: 'mendreef', name: 'Reef Mend', cooldown: 3, target: 'ally', range: [0, 4],
      desc: 'Heal an ally for 9. Its basic shot marks you.' },
  },
  boss: {
    name: 'Captain of the Reef', glyph: 'C', color: '#5e35b1', dark: '#311b92',
    hp: 78, move: 4, range: [1, 2], dmg: [10, 14], speed: 6, crit: 15,
    role: 'Boss · summons husks · tide wave',
    ability: { id: 'wave', name: 'Tide Wave', cooldown: 3, target: 'tile', range: [1, 3],
      desc: 'Blast radius 1 and push everyone caught.' },
  },
  cart: {
    name: 'Lantern Cart', glyph: 'K', color: '#ffc94d', dark: '#b98a1d',
    hp: 30, move: 0, range: [0, 0], dmg: [0, 0], speed: 0, crit: 0,
    role: 'Protect it',
    ability: null,
  },
};

// Difficulty scales enemy health/damage and player healing.
export const DIFFICULTIES = {
  story:    { name: 'Story',    enemyHp: 0.8,  enemyDmg: 0.75, healMul: 1.4 },
  standard: { name: 'Standard', enemyHp: 1.0,  enemyDmg: 1.0,  healMul: 1.0 },
  brutal:   { name: 'Brutal',   enemyHp: 1.25, enemyDmg: 1.2,  healMul: 0.8 },
};

export function defOf(unit) {
  return unit.side === 'crew' ? CLASSES[unit.kind] : ENEMIES[unit.kind];
}

export const STATUS_INFO = {
  burn:      { label: 'BURN',   blurb: '3 damage at activation start' },
  stun:      { label: 'STUN',   blurb: 'loses 1 action point' },
  shield:    { label: 'SHIELD', blurb: 'absorbs damage' },
  marked:    { label: 'MARKED', blurb: '+15 to be hit' },
  slowed:    { label: 'SLOWED', blurb: 'move halved' },
  overwatch: { label: 'WATCH',  blurb: 'reaction shot at movers' },
  buff:      { label: 'FOCUSED', blurb: 'next attack +35 crit' },
};
