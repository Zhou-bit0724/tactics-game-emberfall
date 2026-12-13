// config.js — terrain rules and every unit class in Emberfall Tactics.
// One clear job: the numbers. Maps, combat and rendering all read from here.

export const BOARD_W = 14;
export const BOARD_H = 10;
export const TILE = 58; // 14 x 58 = 812, 10 x 58 = 580 — the canvas size.

/** Terrain by map character. cost = movement points to enter; cover = hit% the defender gains. */
export const TERRAIN = {
  '.': { id: 'plain',  name: 'Meadow',      cost: 1, cover: 0,  def: 0, desc: 'Open ground. No cover, no bonus — just honest footing.' },
  '=': { id: 'road',   name: 'Lantern Road', cost: 1, cover: 0, def: 0, desc: 'The old vale road. Fast to cross, but you stand in the open.' },
  'F': { id: 'forest', name: 'Pinewood',    cost: 2, cover: 20, def: 1, desc: 'Forest cover: attackers suffer −20% hit, and you gain +1 defence.' },
  'H': { id: 'hill',   name: 'High Ground', cost: 2, cover: 10, def: 1, desc: 'High ground: +10% hit and +1 damage when you attack from here; +1 defence.' },
  '~': { id: 'water',  name: 'River',       cost: 99, cover: 0, def: 0, desc: 'Cold, fast water. Nobody crosses except at a bridge.' },
  'B': { id: 'bridge', name: 'Stone Bridge', cost: 1, cover: 0, def: 0, desc: 'A narrow bridge — a chokepoint one knight can hold.' },
  '#': { id: 'wall',   name: 'Ruined Wall', cost: 99, cover: 0, def: 0, desc: 'Broken masonry. Blocks movement and ranged shots.' },
  'S': { id: 'shrine', name: 'Ember Shrine', cost: 1, cover: 10, def: 1, desc: 'A lit shrine: restores 4 HP at the start of your phase, +1 defence.' },
  'V': { id: 'vent',   name: 'Ash Vent',    cost: 1, cover: 0, def: 0, desc: 'Smouldering vent: standing here burns for 3 HP each phase.' },
};

/**
 * Unit classes. range = [min, max] Manhattan distance for the basic attack.
 * ability = the signature skill, on a cooldown, that makes classes combine.
 */
export const CLASSES = {
  // ---- the Lantern Knights (player) ----
  knight: {
    name: 'Lantern Knight', glyph: '♞', hp: 30, atk: 9, def: 5, move: 4, range: [1, 1], hit: 90, crit: 5,
    weapon: 'Ember Sword', blurb: 'Armoured front line. Holds bridges, shields friends.',
    ability: { id: 'aegis', name: 'Aegis of Embers', cooldown: 3, target: 'self',
      desc: 'You and adjacent allies gain +3 defence until your next phase.' },
  },
  archer: {
    name: 'Ember Archer', glyph: '➶', hp: 21, atk: 8, def: 2, move: 5, range: [2, 3], hit: 88, crit: 15,
    weapon: 'Cinder Bow', blurb: 'Long reach from hills and pinewood. Fragile up close.',
    ability: { id: 'pierce', name: 'Piercing Shot', cooldown: 2, target: 'enemy', range: [2, 4],
      desc: 'A shot at range 2–4 that ignores forest cover and hits for 130%.' },
  },
  mage: {
    name: 'Cinder Mage', glyph: '✦', hp: 19, atk: 10, def: 1, move: 4, range: [1, 2], hit: 86, crit: 10,
    weapon: 'Ember Staff', blurb: 'Burns clustered wraiths. Keep her behind the knight.',
    ability: { id: 'emberfall', name: 'Emberfall', cooldown: 3, target: 'tile', range: [2, 3],
      desc: 'Rain fire on a tile and its neighbours: 7 damage and Burning.' },
  },
  cleric: {
    name: 'Dawn Cleric', glyph: '☀', hp: 22, atk: 6, def: 3, move: 5, range: [1, 2], hit: 90, crit: 0,
    weapon: 'Dawn Mace', blurb: 'Mends wounds and blesses the line. The squad’s heart.',
    ability: { id: 'mend', name: 'Mend & Bless', cooldown: 2, target: 'ally', range: [0, 2],
      desc: 'Heal an ally (or yourself) for 11 HP and grant +2 attack.' },
  },
  rogue: {
    name: 'Shade Rogue', glyph: '♟', hp: 23, atk: 8, def: 2, move: 6, range: [1, 1], hit: 94, crit: 30,
    weapon: 'Twin Daggers', blurb: 'Fast, lucky, lethal from the flank. Crits for 150%.',
    ability: { id: 'smoke', name: 'Smoke Step', cooldown: 3, target: 'tile', range: [1, 3], free: true,
      desc: 'Slip to a tile within 3 and gain +30 evasion — you may still attack.' },
  },
  // ---- the Ashen Host (enemy) ----
  husk: {
    name: 'Ash Husk', glyph: '♜', hp: 20, atk: 8, def: 2, move: 4, range: [1, 1], hit: 84, crit: 5,
    weapon: 'Rust Blade', blurb: 'A hollow soldier of ash. Slow, stubborn, many.',
    ability: { id: 'none', name: '—', cooldown: 99, target: 'self', desc: '' },
  },
  spitter: {
    name: 'Cinder Spitter', glyph: '♝', hp: 16, atk: 7, def: 1, move: 4, range: [2, 3], hit: 82, crit: 5,
    weapon: 'Ash Spit', blurb: 'Lobs burning ash from behind its kin. Poisonous.',
    ability: { id: 'venom', name: 'Venom Spit', cooldown: 3, target: 'enemy', range: [2, 3],
      desc: 'Poisons the target for 3 HP a phase.' },
  },
  wraith: {
    name: 'Dusk Wraith', glyph: '♛', hp: 17, atk: 9, def: 1, move: 6, range: [1, 1], hit: 90, crit: 15,
    weapon: 'Grave Claws', blurb: 'Drifts over the field and strikes the weakest first.',
    ability: { id: 'none', name: '—', cooldown: 99, target: 'self', desc: '' },
  },
  brute: {
    name: 'Ash Brute', glyph: '♜', hp: 36, atk: 11, def: 4, move: 3, range: [1, 1], hit: 80, crit: 5,
    weapon: 'Cinder Maul', blurb: 'A walking pyre. Soften it with arrows and fire first.',
    ability: { id: 'slam', name: 'Pyre Slam', cooldown: 3, target: 'enemy', range: [1, 1],
      desc: 'A crushing blow that also scorches neighbours.' },
  },
  herald: {
    name: 'The Ashen Herald', glyph: '♚', hp: 44, atk: 12, def: 4, move: 4, range: [1, 2], hit: 88, crit: 10,
    weapon: 'Herald’s Brand', blurb: 'Voice of the ash. Where it stands, the vale darkens.',
    ability: { id: 'nova', name: 'Ash Nova', cooldown: 3, target: 'tile', range: [0, 0],
      desc: 'Burns every knight beside it.' },
  },
};

export const PLAYER_SQUAD = [
  { cls: 'knight', name: 'Ser Branna' },
  { cls: 'archer', name: 'Wren' },
  { cls: 'mage',   name: 'Old Tam' },
  { cls: 'cleric', name: 'Sister Lio' },
  { cls: 'rogue',  name: 'Pip' },
];
