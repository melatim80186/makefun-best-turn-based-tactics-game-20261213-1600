// Glassharbor Tactics — the five-mission campaign.
// Maps are 12x9 strings; see TERRAIN in classes-and-enemies.js for the
// legend. Crew spawn on the left dock, the reef holds the right side.
// Each mission has a different objective so positioning goals change:
// rout, seize-and-hold, survive waves, escort, and a boss finale.

export const MISSIONS = [
  {
    id: 1,
    title: 'Rout the Husks',
    objective: 'Defeat every reef husk on the dock.',
    briefing: 'Reef husks have crawled onto the glass docks at low tide. '
      + 'Use the kelp for cover, flank for +15 hit, and clear the pier.',
    type: 'rout',
    roster: ['warden', 'lancer', 'arbalist', 'tidecaller', 'sapper'],
    crewAt: [[1, 2], [1, 4], [0, 3], [0, 5], [1, 6]],
    map: [
      '............',
      '..kk....cc..',
      '..k...##....',
      '....c....k..',
      '.gg...~~..k.',
      '.gg.c.~~....',
      '....c...##..',
      '..kk....cc..',
      '............',
    ],
    foes: [
      ['husk', 9, 2], ['husk', 10, 4], ['husk', 9, 6],
      ['spitter', 11, 3], ['spitter', 11, 5], ['acolyte', 10, 7],
    ],
  },
  {
    id: 2,
    title: 'Seize the Beacon',
    objective: 'End an activation on the beacon and hold it 1 full round — before round 8 ends.',
    briefing: 'The tide beacon guides the guild barges. Take the gantry, '
      + 'stand on the beacon, and keep the reef off it for a full round.',
    type: 'seize',
    turnLimit: 8,
    roster: ['warden', 'lancer', 'arbalist', 'tidecaller', 'skirmisher'],
    crewAt: [[1, 2], [1, 6], [0, 4], [0, 6], [1, 4]],
    map: [
      '....kk......',
      '..c....##.c.',
      '....~~...k..',
      '.gg.~~.c....',
      '.gg....cc.b.',
      '....~~.c....',
      '..c.~~...k..',
      '....kk.##.c.',
      '............',
    ],
    foes: [
      ['husk', 8, 3], ['husk', 8, 5], ['spitter', 10, 2], ['spitter', 10, 6],
      ['wraith', 9, 4], ['acolyte', 11, 7], ['husk', 7, 1],
    ],
  },
  {
    id: 3,
    title: 'Hold the Dock',
    objective: 'Survive 6 rounds. Waves crawl out of the tide at rounds 2 and 4.',
    briefing: 'The glass shipment leaves at dawn. Hold the pier through '
      + 'three waves — overwatch the tide lanes and guard the vents.',
    type: 'hold',
    roundsToSurvive: 6,
    roster: ['warden', 'arbalist', 'tidecaller', 'sapper', 'skirmisher'],
    crewAt: [[2, 2], [1, 4], [2, 6], [1, 6], [2, 4]],
    map: [
      '..kk....~~..',
      '..k..cc.~~..',
      '....c....v..',
      '.gg...##....',
      '.gg..c......',
      '....c...##..',
      '..kk....v...',
      '..k..cc.~~..',
      '........~~..',
    ],
    foes: [
      ['husk', 9, 2], ['husk', 10, 4], ['husk', 9, 6], ['spitter', 11, 4],
    ],
    waves: {
      2: [['husk', 11, 1], ['wraith', 11, 7], ['spitter', 11, 4]],
      4: [['brute', 10, 4], ['husk', 11, 2], ['husk', 11, 6], ['acolyte', 11, 0]],
    },
  },
  {
    id: 4,
    title: 'Protect the Lantern Cart',
    objective: 'Keep the lantern cart alive and rout the reef. The reef hunts the cart.',
    briefing: 'The lantern cart carries the harbor light. Wraiths will dive '
      + 'for it — screen it with bodies, shields, and overwatch.',
    type: 'protect',
    roster: ['warden', 'lancer', 'arbalist', 'tidecaller', 'sapper'],
    crewAt: [[2, 2], [3, 4], [1, 4], [2, 6], [1, 6]],
    cartAt: [2, 4],
    map: [
      '...kk...cc..',
      '..c....#....',
      '....~~...k..',
      '.gg.~~.cc...',
      '....~~....v.',
      '.gg.~~.cc...',
      '....~~...k..',
      '..c....#....',
      '...kk...cc..',
    ],
    foes: [
      ['wraith', 9, 2], ['wraith', 9, 6], ['husk', 9, 4], ['spitter', 11, 3],
      ['spitter', 11, 5], ['acolyte', 10, 4], ['brute', 10, 7], ['husk', 10, 1],
    ],
  },
  {
    id: 5,
    title: 'Captain of the Reef',
    objective: 'Defeat the Captain of the Reef. It summons husks as it bleeds.',
    briefing: 'The Captain rides the storm surge into Glassharbor. Break '
      + 'its guard, dodge the tide wave, and end the reef war tonight.',
    type: 'boss',
    roster: ['warden', 'lancer', 'arbalist', 'tidecaller', 'skirmisher'],
    crewAt: [[1, 2], [1, 6], [0, 4], [0, 6], [1, 4]],
    map: [
      '..kk..~~....',
      '..k.c.~~.cc.',
      '....#.~~....',
      '.gg..c...k..',
      '.gg....v.b..',
      '....c....k..',
      '..k.#.~~....',
      '..kkc.~~.cc.',
      '.....~~.....',
    ],
    foes: [
      ['boss', 10, 4], ['brute', 9, 2], ['acolyte', 11, 6],
      ['spitter', 11, 2], ['wraith', 8, 6], ['husk', 8, 3],
    ],
  },
];
