'use strict';
// Stage layouts. x is the world position (px) along the stage, y the depth on the floor band.
// sections trigger when the hero reaches x: the camera locks and the waves spawn in order.
const LEVELS = [
  {
    nameKey: 'stage1', theme: 'dungeon', music: 'stage1', length: 7600, seed: 11,
    sections: [
      { x: 650, waves: [['bat', 'bat'], ['spider']] },
      { x: 1850, waves: [['spider', 'archer'], ['bat', 'spider', 'bat']] },
      { x: 3050, waves: [['rat', 'bat'], ['archer', 'spider', 'bat']] },
      { x: 4300, waves: [['armor'], ['spider', 'rat'], ['bat', 'bat', 'archer']] },
      { x: 5500, waves: [['armor', 'archer'], ['rat', 'spider', 'bat', 'bat']] },
      { x: 6720, boss: 'arachna', final: true },
    ],
    chests: [
      { x: 1300, y: 560, items: ['fire'] },
      { x: 2650, y: 650, items: ['heart', 'coin', 'coin'] },
      { x: 3700, y: 530, items: ['coin', 'coin', 'gem'] },
      { x: 5050, y: 610, items: ['heart', 'energy'] },
      { x: 6400, y: 590, items: ['heart', 'fire', 'coin'] },
    ],
    dormant: [{ t: 'mimic', x: 4000, y: 630 }],
    spikes: [{ x: 1600, y: 610 }, { x: 2450, y: 530, o: 1.2 }, { x: 4850, y: 650 }, { x: 6150, y: 560, o: 1.6 }],
    lava: [],
  },
  {
    nameKey: 'stage2', theme: 'crypt', music: 'stage2', length: 8000, seed: 23,
    sections: [
      { x: 650, waves: [['ghost', 'ghost'], ['cultist', 'ghost']] },
      { x: 1900, waves: [['pyromancer', 'ghost'], ['eye', 'cultist']] },
      { x: 3150, waves: [['armor', 'cultist'], ['ghost', 'eye', 'ghost']] },
      { x: 4450, waves: [['pyromancer', 'pyromancer', 'ghost'], ['armor', 'eye']] },
      { x: 5750, waves: [['eye', 'cultist', 'ghost'], ['armor', 'pyromancer', 'ghost']] },
      { x: 7120, boss: 'wyrm', final: true },
    ],
    chests: [
      { x: 1350, y: 600, items: ['heart', 'coin'] },
      { x: 2700, y: 540, items: ['fire', 'coin'] },
      { x: 4000, y: 650, items: ['heart', 'gem'] },
      { x: 5300, y: 560, items: ['energy', 'coin', 'coin'] },
      { x: 6750, y: 620, items: ['heart', 'fire', 'life'] },
    ],
    dormant: [{ t: 'gargoyle', x: 3800, y: 560 }, { t: 'mimic', x: 5150, y: 660 }, { t: 'gargoyle', x: 6500, y: 600 }],
    spikes: [{ x: 1650, y: 560 }, { x: 2400, y: 640, o: 1 }, { x: 3500, y: 610, o: 2 }, { x: 5000, y: 540 }, { x: 6300, y: 650, o: 1.4 }],
    lava: [],
  },
  {
    nameKey: 'stage3', theme: 'inferno', music: 'stage3', length: 9200, seed: 37,
    sections: [
      { x: 650, waves: [['imp', 'imp'], ['pyromancer', 'imp']] },
      { x: 1900, waves: [['golem'], ['imp', 'cultist', 'imp']] },
      { x: 3150, waves: [['armor', 'imp'], ['gargoyle', 'pyromancer']] },
      { x: 4500, boss: 'hydra' },
      { x: 5900, waves: [['golem', 'imp'], ['armor', 'cultist', 'imp']] },
      { x: 7100, waves: [['gargoyle', 'pyromancer', 'imp'], ['golem', 'armor']] },
      { x: 8320, boss: 'demon', final: true },
    ],
    chests: [
      { x: 1350, y: 620, items: ['heart', 'fire'] },
      { x: 2700, y: 560, items: ['heart', 'coin', 'coin'] },
      { x: 4150, y: 640, items: ['heart', 'energy'] },
      { x: 5500, y: 560, items: ['fire', 'gem'] },
      { x: 6800, y: 640, items: ['heart', 'coin', 'life'] },
      { x: 7900, y: 590, items: ['heart', 'fire', 'energy'] },
    ],
    dormant: [{ t: 'mimic', x: 3700, y: 640 }],
    spikes: [{ x: 2400, y: 640 }, { x: 6400, y: 560, o: 1.5 }],
    lava: [
      { x: 1600, y: 560, w: 260, h: 70 }, { x: 2950, y: 650, w: 300, h: 70 }, { x: 3550, y: 540, w: 220, h: 60 },
      { x: 5250, y: 640, w: 280, h: 70 }, { x: 6100, y: 540, w: 240, h: 60 }, { x: 7600, y: 650, w: 300, h: 70 },
    ],
  },
];
