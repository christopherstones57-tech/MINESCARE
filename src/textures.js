// The block atlas: every texture in the game is painted pixel by pixel into one
// canvas, so the whole world is a single texture and a single draw call.
//
// Three has no image loading here and nothing ships in assets/, so the look of
// every block is code: a 16×16 tile of coloured pixels, packed into a 256×256
// sheet. Nearest filtering keeps it crisp like blocks should be.

import * as THREE from 'three';
import { hashInt } from './noise.js';

const TILE = 16;
const COLS = 16;
const ATLAS_SIZE = TILE * COLS;

const TILE_INDEX = {
  grass_top: 0,
  grass_side: 1,
  dirt: 2,
  stone: 3,
  sand: 4,
  log_side: 5,
  log_top: 6,
  leaves: 7,
  planks: 8,
  table_top: 9,
  table_side: 10,
  cable: 11,
  power: 12,
  power_top: 13,
  piston_side: 14,
  piston_top: 15,
  bouncy: 16,
  lamp_off: 17,
  lamp_on: 18,
  torch: 19,
  water: 20,
  door: 21,
  trapdoor: 22,
  ladder: 23,
  bed: 24,
  coal_ore: 25,
  iron_ore: 26,
  lift: 27,
  gravel: 28,
  leaves_apple: 29,
  leaves_pine: 30,
  log_pine: 31,
  apple: 32,
  sapling_oak: 33,
  sapling_apple: 34,
  sapling_pine: 35,
  chest_side: 36,
  chest_top: 37,
  furnace_side: 38,
  furnace_top: 39,
  lava: 40,
};

// Which tile a block item shows in the bag and the hotbar.
const ITEM_TILES = {
  dirt: 'dirt',
  stone: 'stone',
  sand: 'sand',
  log: 'log_side',
  planks: 'planks',
  table: 'table_top',
  cable: 'cable',
  power: 'power_top',
  piston: 'piston_top',
  bouncy: 'bouncy',
  lamp: 'lamp_on',
  torch: 'torch',
  door: 'door',
  trapdoor: 'trapdoor',
  ladder: 'ladder',
  bed: 'bed',
  lift: 'lift',
  gravel: 'gravel',
  apple: 'apple',
  chest: 'chest_side',
  furnace: 'furnace_side',
};

function clamp255(value) {
  return value < 0 ? 0 : value > 255 ? 255 : Math.round(value);
}

function shade(base, noise, amount) {
  return clamp255(base + (noise - 0.5) * 2 * amount);
}

function planksColors(x, y, noise) {
  const row = Math.floor(y / 4);
  const seam = (row * 5 + 3) % TILE;
  let darken = 1;
  if (y % 4 === 3) darken = 0.74;
  else if (x === seam) darken = 0.82;
  return [
    shade(184, noise, 10) * darken,
    shade(142, noise, 10) * darken,
    shade(92, noise, 8) * darken,
  ];
}

// Each painter receives `set(x, y, r, g, b)` and fills one 16×16 tile.
const painters = {
  grass_top: (set, x, y) => {
    const noise = hashInt(x, y, 101);
    const patch = hashInt(x >> 1, y >> 1, 202);
    let r = 88;
    let g = 174;
    let b = 58;
    if (patch > 0.74) {
      r -= 18;
      g -= 24;
      b -= 12;
    }
    set(x, y, shade(r, noise, 24), shade(g, noise, 28), shade(b, noise, 18));
  },
  grass_side: (set, x, y) => {
    const noise = hashInt(x, y, 303);
    const edge = 3 + Math.floor(hashInt(x, 0, 404) * 3);
    if (y < edge) set(x, y, shade(88, noise, 22), shade(174, noise, 26), shade(58, noise, 18));
    else set(x, y, shade(134, noise, 18), shade(104, noise, 16), shade(70, noise, 12));
  },
  dirt: (set, x, y) => {
    const noise = hashInt(x, y, 505);
    const pebble = hashInt(x >> 1, y >> 1, 606);
    let r = 134;
    let g = 104;
    let b = 70;
    if (pebble > 0.86) {
      r += 18;
      g += 12;
      b += 8;
    }
    set(x, y, shade(r, noise, 18), shade(g, noise, 16), shade(b, noise, 12));
  },
  stone: (set, x, y) => {
    const noise = hashInt(x, y, 707);
    const crack = hashInt(x >> 1, y >> 1, 808);
    let value = 132;
    if (crack > 0.87) value -= 24;
    set(x, y, shade(value, noise, 14), shade(value, noise, 14), shade(value, noise, 14));
  },
  sand: (set, x, y) => {
    const noise = hashInt(x, y, 909);
    set(x, y, shade(232, noise, 12), shade(206, noise, 12), shade(118, noise, 10));
  },
  log_side: (set, x, y) => {
    const noise = hashInt(x, y, 111);
    const grain = hashInt(x, y >> 2, 222);
    const stripe = x % 5 === 2;
    let r = 112;
    let g = 80;
    let b = 48;
    if (stripe) {
      r -= 16;
      g -= 12;
      b -= 8;
    }
    if (grain > 0.82) {
      r -= 8;
      g -= 6;
      b -= 4;
    }
    set(x, y, shade(r, noise, 14), shade(g, noise, 12), shade(b, noise, 10));
  },
  log_top: (set, x, y) => {
    const noise = hashInt(x, y, 333);
    const dx = x - 7.5;
    const dy = y - 7.5;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const ring = Math.sin(distance * 1.9) * 0.5 + 0.5;
    if (distance > 7.2) {
      set(x, y, shade(104, noise, 12), shade(74, noise, 10), shade(44, noise, 8));
    } else {
      set(x, y, shade(150 + ring * 26, noise, 10), shade(112 + ring * 18, noise, 10), shade(66 + ring * 12, noise, 8));
    }
  },
  leaves: (set, x, y) => {
    const noise = hashInt(x, y, 444);
    const clump = hashInt(x >> 1, y >> 1, 555);
    let r = 60;
    let g = 122;
    let b = 50;
    if (clump > 0.72) {
      r -= 16;
      g -= 22;
      b -= 12;
    }
    set(x, y, shade(r, noise, 26), shade(g, noise, 30), shade(b, noise, 18));
  },
  planks: (set, x, y) => {
    const noise = hashInt(x, y, 666);
    const [r, g, b] = planksColors(x, y, noise);
    set(x, y, r, g, b);
  },
  table_top: (set, x, y) => {
    const noise = hashInt(x, y, 777);
    const [r, g, b] = planksColors(x, y, noise);
    const line = x === 3 || x === 4 || x === 11 || x === 12 || y === 3 || y === 4 || y === 11 || y === 12;
    const border = x === 0 || y === 0 || x === 15 || y === 15;
    const darken = border ? 0.6 : line ? 0.46 : 1;
    set(x, y, clamp255(r * darken + 26), clamp255(g * darken + 20), clamp255(b * darken + 14));
  },
  table_side: (set, x, y) => {
    const noise = hashInt(x, y, 888);
    const [r, g, b] = planksColors(x, y, noise);
    let darken = 1;
    if (y < 2) darken = 0.66;
    else if (x === 4 || x === 11) darken = 0.7;
    else if (y > 11 && x > 4 && x < 11) darken = 0.55;
    set(x, y, clamp255(r * darken), clamp255(g * darken), clamp255(b * darken));
  },
  cable: (set, x, y) => {
    const noise = hashInt(x, y, 1001);
    const core = y >= 6 && y <= 9;
    if (core) {
      set(x, y, shade(214, noise, 18), shade(140, noise, 14), shade(64, noise, 10));
    } else if (y < 3 || y > 12) {
      set(x, y, shade(48, noise, 10), shade(52, noise, 10), shade(58, noise, 10));
    } else {
      set(x, y, shade(30, noise, 8), shade(34, noise, 8), shade(38, noise, 8));
    }
  },
  power: (set, x, y) => {
    const noise = hashInt(x, y, 1010);
    const band = y >= 4 && y <= 11 && x >= 3 && x <= 12;
    if (band) set(x, y, shade(232, noise, 30), shade(168, noise, 26), shade(48, noise, 16));
    else if (y === 2 || y === 13) set(x, y, shade(92, noise, 10), shade(94, noise, 10), shade(98, noise, 10));
    else set(x, y, shade(44, noise, 10), shade(46, noise, 10), shade(50, noise, 10));
  },
  power_top: (set, x, y) => {
    const noise = hashInt(x, y, 1011);
    const bolt =
      (x === 7 && y >= 3 && y <= 12) ||
      (x === 8 && y >= 3 && y <= 8) ||
      (x === 6 && y >= 8 && y <= 12) ||
      (x === 5 && y >= 9 && y <= 12);
    if (bolt) set(x, y, shade(255, noise, 20), shade(228, noise, 20), shade(108, noise, 20));
    else set(x, y, shade(46, noise, 10), shade(48, noise, 10), shade(52, noise, 10));
  },
  piston_side: (set, x, y) => {
    const noise = hashInt(x, y, 1020);
    if (y >= 6 && y <= 9) {
      set(x, y, shade(168, noise, 16), shade(172, noise, 16), shade(178, noise, 16));
    } else {
      const plate = x < 2 || x > 13;
      const value = plate ? 118 : 70;
      set(x, y, shade(value, noise, 12), shade(value, noise, 12), shade(value + 4, noise, 10));
    }
  },
  piston_top: (set, x, y) => {
    const noise = hashInt(x, y, 1021);
    const dx = x - 7.5;
    const dy = y - 7.5;
    const distance = Math.sqrt(dx * dx + dy * dy);
    if (distance > 6.6) set(x, y, shade(60, noise, 10), shade(62, noise, 10), shade(66, noise, 10));
    else if (distance > 5.4) set(x, y, shade(150, noise, 14), shade(154, noise, 14), shade(160, noise, 14));
    else set(x, y, shade(198, noise, 18), shade(202, noise, 18), shade(208, noise, 18));
  },
  bouncy: (set, x, y) => {
    const noise = hashInt(x, y, 1030);
    let r = 224;
    let g = 70;
    let b = 150;
    if (y < 4) {
      r += 20;
      g += 40;
      b += 30;
    }
    if (y > 12 || x < 2 || x > 13) {
      r -= 60;
      g -= 30;
      b -= 40;
    }
    set(x, y, shade(r, noise, 16), shade(g, noise, 14), shade(b, noise, 14));
  },
  lamp_off: (set, x, y) => {
    const noise = hashInt(x, y, 1040);
    const frame = x < 2 || x > 13 || y < 2 || y > 13;
    if (frame) set(x, y, shade(72, noise, 10), shade(74, noise, 10), shade(78, noise, 10));
    else set(x, y, shade(38, noise, 8), shade(40, noise, 8), shade(44, noise, 8));
  },
  lamp_on: (set, x, y) => {
    const noise = hashInt(x, y, 1041);
    const frame = x < 2 || x > 13 || y < 2 || y > 13;
    if (frame) set(x, y, shade(150, noise, 12), shade(128, noise, 12), shade(70, noise, 10));
    else set(x, y, shade(255, noise, 10), shade(232, noise, 14), shade(140, noise, 16));
  },
  torch: (set, x, y) => {
    const noise = hashInt(x, y, 1050);
    const stick = x >= 7 && x <= 8 && y >= 7 && y <= 14;
    const flame =
      (x >= 6 && x <= 9 && y >= 2 && y <= 6) ||
      (x >= 5 && x <= 10 && y >= 3 && y <= 5);
    if (stick) {
      set(x, y, shade(126, noise, 12), shade(90, noise, 10), shade(54, noise, 8));
    } else if (flame) {
      const hot = y <= 4 && x >= 7 && x <= 8;
      if (hot) set(x, y, shade(255, noise, 8), shade(246, noise, 10), shade(190, noise, 12));
      else set(x, y, shade(255, noise, 14), shade(206, noise, 20), shade(88, noise, 16));
    } else {
      set(x, y, 16, 18, 22);
    }
  },
  water: (set, x, y) => {
    const noise = hashInt(x, y, 1060);
    const wave = Math.sin((x + y * 0.6) * 0.9) * 0.5 + 0.5;
    const deep = y > 9;
    let r = 38 + wave * 16;
    let g = 108 + wave * 26;
    let b = 192 + wave * 24;
    if (deep) {
      r -= 12;
      g -= 18;
      b -= 10;
    }
    set(x, y, shade(r, noise, 10), shade(g, noise, 10), shade(b, noise, 8));
  },
  door: (set, x, y) => {
    const noise = hashInt(x, y, 1070);
    const [r, g, b] = planksColors(x, y, noise);
    const border = x === 0 || x === 15 || y === 0 || y === 15;
    const seam = x === 7 || x === 8;
    const knob = x >= 11 && x <= 12 && y >= 8 && y <= 9;
    if (knob) set(x, y, shade(214, noise, 12), shade(172, noise, 12), shade(80, noise, 10));
    else if (border) set(x, y, clamp255(r * 0.6), clamp255(g * 0.6), clamp255(b * 0.6));
    else if (seam) set(x, y, clamp255(r * 0.78), clamp255(g * 0.78), clamp255(b * 0.78));
    else set(x, y, r, g, b);
  },
  trapdoor: (set, x, y) => {
    const noise = hashInt(x, y, 1080);
    const [r, g, b] = planksColors(x, y, noise);
    const border = x < 2 || x > 13 || y < 2 || y > 13;
    const seam = y === 7 || y === 8;
    if (border) set(x, y, clamp255(r * 0.58), clamp255(g * 0.58), clamp255(b * 0.58));
    else if (seam) set(x, y, clamp255(r * 0.8), clamp255(g * 0.8), clamp255(b * 0.8));
    else set(x, y, r, g, b);
  },
  ladder: (set, x, y) => {
    const noise = hashInt(x, y, 1090);
    const rail = x === 4 || x === 5 || x === 10 || x === 11;
    const rung = y === 3 || y === 7 || y === 11;
    if (rail) set(x, y, shade(132, noise, 12), shade(94, noise, 10), shade(56, noise, 8));
    else if (rung && x >= 4 && x <= 11) set(x, y, shade(178, noise, 12), shade(134, noise, 10), shade(82, noise, 8));
    else set(x, y, 30, 32, 38);
  },
  bed: (set, x, y) => {
    const noise = hashInt(x, y, 1100);
    const frame = y >= 11;
    const sheet = y >= 5 && y <= 10;
    const pillow = y >= 2 && y <= 4 && x >= 3 && x <= 12;
    if (frame) set(x, y, shade(112, noise, 10), shade(78, noise, 10), shade(44, noise, 8));
    else if (pillow) set(x, y, shade(244, noise, 8), shade(240, noise, 8), shade(226, noise, 8));
    else if (sheet) set(x, y, shade(206, noise, 12), shade(72, noise, 12), shade(72, noise, 12));
    else set(x, y, shade(58, noise, 8), shade(38, noise, 8), shade(28, noise, 8));
  },
  coal_ore: (set, x, y) => {
    const noise = hashInt(x, y, 1110);
    const fleck = hashInt(x >> 1, y >> 1, 1120);
    if (fleck > 0.7) {
      set(x, y, 26, 26, 30);
    } else {
      const value = 128;
      set(x, y, shade(value, noise, 12), shade(value, noise, 12), shade(value, noise, 12));
    }
  },
  iron_ore: (set, x, y) => {
    const noise = hashInt(x, y, 1130);
    const fleck = hashInt(x >> 1, y >> 1, 1140);
    if (fleck > 0.7) {
      set(x, y, shade(206, noise, 12), shade(166, noise, 10), shade(120, noise, 10));
    } else {
      const value = 128;
      set(x, y, shade(value, noise, 12), shade(value, noise, 12), shade(value, noise, 12));
    }
  },
  lift: (set, x, y) => {
    const noise = hashInt(x, y, 1150);
    const border = x < 2 || x > 13 || y < 2 || y > 13;
    const arrow = (y >= 5 && y <= 11 && (x === 7 || x === 8))
      || (y === 4 && (x === 6 || x === 9));
    if (arrow) {
      set(x, y, 255, 215, 94);
    } else if (border) {
      set(x, y, shade(92, noise, 8), shade(96, noise, 8), shade(102, noise, 8));
    } else {
      set(x, y, shade(140, noise, 10), shade(146, noise, 10), shade(154, noise, 10));
    }
  },
  gravel: (set, x, y) => {
    const noise = hashInt(x, y, 1160);
    const pebble = hashInt(x, y >> 1, 1170);
    let value = 118;
    if (pebble > 0.7) value += 28;
    else if (pebble > 0.4) value -= 16;
    set(x, y, shade(value, noise, 12), shade(value, noise, 12), shade(value - 2, noise, 10));
  },
  leaves_apple: (set, x, y) => {
    const noise = hashInt(x, y, 1180);
    const clump = hashInt(x >> 1, y >> 1, 1190);
    let r = 96;
    let g = 150;
    let b = 74;
    if (clump > 0.72) {
      r -= 18;
      g -= 26;
      b -= 12;
    }
    set(x, y, shade(r, noise, 26), shade(g, noise, 30), shade(b, noise, 18));
  },
  leaves_pine: (set, x, y) => {
    const noise = hashInt(x, y, 1200);
    const clump = hashInt(x >> 1, y >> 1, 1210);
    let r = 42;
    let g = 104;
    let b = 74;
    if (clump > 0.7) {
      r -= 12;
      g -= 20;
      b -= 12;
    }
    set(x, y, shade(r, noise, 22), shade(g, noise, 26), shade(b, noise, 18));
  },
  log_pine: (set, x, y) => {
    const noise = hashInt(x, y, 1220);
    const stripe = x % 4 === 1;
    let r = 78;
    let g = 56;
    let b = 40;
    if (stripe) {
      r -= 12;
      g -= 8;
      b -= 6;
    }
    set(x, y, shade(r, noise, 12), shade(g, noise, 10), shade(b, noise, 8));
  },
  apple: (set, x, y) => {
    const noise = hashInt(x, y, 1230);
    const dx = x - 7.5;
    const dy = y - 8.5;
    const distance = Math.sqrt(dx * dx + dy * dy);
    if (distance < 5.5) {
      set(x, y, shade(214, noise, 14), shade(52, noise, 12), shade(52, noise, 12));
    } else if (distance < 7.2) {
      set(x, y, shade(150, noise, 12), shade(168, noise, 60), shade(70, noise, 10));
    } else {
      set(x, y, 26, 30, 34);
    }
  },
  sapling_oak: (set, x, y) => {
    const noise = hashInt(x, y, 1240);
    if (x >= 7 && x <= 8 && y >= 6) set(x, y, shade(120, noise, 10), shade(90, noise, 10), shade(54, noise, 8));
    else if (x >= 4 && x <= 11 && y >= 2 && y <= 7) set(x, y, shade(78, noise, 18), shade(140, noise, 22), shade(62, noise, 14));
    else set(x, y, 24, 28, 30);
  },
  sapling_apple: (set, x, y) => {
    const noise = hashInt(x, y, 1250);
    if (x >= 7 && x <= 8 && y >= 6) set(x, y, shade(120, noise, 10), shade(90, noise, 10), shade(54, noise, 8));
    else if (x >= 4 && x <= 11 && y >= 2 && y <= 7) set(x, y, shade(110, noise, 20), shade(168, noise, 24), shade(76, noise, 14));
    else set(x, y, 24, 28, 30);
  },
  sapling_pine: (set, x, y) => {
    const noise = hashInt(x, y, 1260);
    if (x >= 7 && x <= 8 && y >= 6) set(x, y, shade(110, noise, 10), shade(84, noise, 10), shade(52, noise, 8));
    else if (x >= 5 && x <= 10 && y >= 1 && y <= 9) set(x, y, shade(48, noise, 16), shade(108, noise, 20), shade(74, noise, 14));
    else set(x, y, 24, 28, 30);
  },
  chest_side: (set, x, y) => {
    const noise = hashInt(x, y, 1270);
    const border = x === 0 || x === 15 || y === 0 || y === 15;
    const seam = y === 6 || y === 7;
    const latch = (x === 7 || x === 8) && y >= 4 && y <= 9;
    const strap = x === 3 || x === 12;
    if (border) set(x, y, shade(74, noise, 8), shade(51, noise, 8), shade(29, noise, 6));
    else if (latch) set(x, y, shade(232, noise, 14), shade(190, noise, 14), shade(92, noise, 12));
    else if (seam) set(x, y, shade(92, noise, 8), shade(62, noise, 8), shade(34, noise, 6));
    else if (strap) set(x, y, shade(112, noise, 8), shade(76, noise, 8), shade(40, noise, 6));
    else set(x, y, shade(152, noise, 14), shade(104, noise, 12), shade(56, noise, 10));
  },
  chest_top: (set, x, y) => {
    const noise = hashInt(x, y, 1280);
    const border = x === 0 || x === 15 || y === 0 || y === 15;
    const seam = x === 7 || x === 8;
    const strap = y === 3 || y === 12;
    if (border) set(x, y, shade(74, noise, 8), shade(51, noise, 8), shade(29, noise, 6));
    else if (seam) set(x, y, shade(100, noise, 8), shade(68, noise, 8), shade(38, noise, 6));
    else if (strap) set(x, y, shade(112, noise, 8), shade(76, noise, 8), shade(40, noise, 6));
    else set(x, y, shade(158, noise, 12), shade(110, noise, 12), shade(60, noise, 10));
  },
  furnace_side: (set, x, y) => {
    const noise = hashInt(x, y, 1290);
    const border = x === 0 || x === 15 || y === 0 || y === 15;
    const mouth = y >= 8 && y <= 13 && x >= 3 && x <= 12;
    const grate = (x === 5 || x === 8 || x === 11) && y >= 9 && y <= 13;
    if (border) {
      set(x, y, shade(84, noise, 8), shade(86, noise, 8), shade(90, noise, 8));
    } else if (mouth) {
      if (grate) set(x, y, shade(66, noise, 10), shade(68, noise, 10), shade(72, noise, 10));
      else set(x, y, shade(22, noise, 6), shade(22, noise, 6), shade(26, noise, 6));
    } else {
      set(x, y, shade(136, noise, 12), shade(138, noise, 12), shade(144, noise, 12));
    }
  },
  furnace_top: (set, x, y) => {
    const noise = hashInt(x, y, 1300);
    const dx = x - 7.5;
    const dy = y - 7.5;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const border = x === 0 || x === 15 || y === 0 || y === 15;
    if (border) {
      set(x, y, shade(84, noise, 8), shade(86, noise, 8), shade(90, noise, 8));
    } else if (distance < 3.4) {
      set(x, y, shade(20, noise, 6), shade(20, noise, 6), shade(24, noise, 6));
    } else if (distance < 4.6) {
      set(x, y, shade(72, noise, 8), shade(74, noise, 8), shade(78, noise, 8));
    } else {
      set(x, y, shade(128, noise, 10), shade(130, noise, 10), shade(136, noise, 10));
    }
  },
  lava: (set, x, y) => {
    const noise = hashInt(x, y, 1310);
    const crust = hashInt(x >> 1, y >> 1, 1320);
    let r = 244;
    let g = 112;
    let b = 24;
    if (crust > 0.74) {
      r = 168;
      g = 46;
      b = 12;
    } else if (crust > 0.5) {
      r = 255;
      g = 168;
      b = 52;
    }
    set(x, y, shade(r, noise, 16), shade(g, noise, 22), shade(b, noise, 16));
  },
};

function makeTileCanvas(painter) {
  const canvas = document.createElement('canvas');
  canvas.width = TILE;
  canvas.height = TILE;
  const context = canvas.getContext('2d');
  const image = context.createImageData(TILE, TILE);
  const data = image.data;

  const set = (x, y, r, g, b) => {
    const index = (y * TILE + x) * 4;
    data[index] = clamp255(r);
    data[index + 1] = clamp255(g);
    data[index + 2] = clamp255(b);
    data[index + 3] = 255;
  };

  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) painter(set, x, y);
  }

  context.putImageData(image, 0, 0);
  return canvas;
}

// Sticks and pickaxes are not blocks, so their icons are drawn by hand.
function drawTool(context, item, size) {
  const unit = size / 16;
  context.lineCap = 'round';

  if (item === 'oak_seed' || item === 'apple_seed' || item === 'pine_seed') {
    const color = item === 'apple_seed' ? '#c04848' : item === 'pine_seed' ? '#2f5b40' : '#7a5528';
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(8 * unit, 9 * unit, 3 * unit, 4 * unit, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#3a2a18';
    context.fillRect(7.5 * unit, 5.5 * unit, 1.5 * unit, 1.5 * unit);
    return;
  }

  if (item === 'chicken') {
    context.fillStyle = '#e8c9a8';
    context.beginPath();
    context.ellipse(8 * unit, 9 * unit, 4 * unit, 5 * unit, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#f2efe4';
    context.fillRect(10 * unit, 10 * unit, 2 * unit, 2 * unit);
    return;
  }

  if (item === 'iron_ore') {
    context.fillStyle = '#8f9096';
    context.fillRect(4 * unit, 6 * unit, 8 * unit, 7 * unit);
    context.fillStyle = '#c3845c';
    context.fillRect(5 * unit, 7 * unit, 2 * unit, 2 * unit);
    context.fillRect(9 * unit, 10 * unit, 2 * unit, 2 * unit);
    context.fillRect(8 * unit, 8 * unit, 1 * unit, 1 * unit);
    return;
  }

  if (item === 'cooked_chicken') {
    context.fillStyle = '#c9884a';
    context.beginPath();
    context.ellipse(8 * unit, 9 * unit, 4 * unit, 5 * unit, 0, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#8a5a2c';
    context.lineWidth = 1 * unit;
    context.beginPath();
    context.arc(8 * unit, 9 * unit, 4 * unit, 0.3, 2.7);
    context.stroke();
    context.fillStyle = '#f2efe4';
    context.fillRect(10 * unit, 10 * unit, 2 * unit, 2 * unit);
    return;
  }

  if (item === 'coal') {
    context.fillStyle = '#1c1c20';
    context.fillRect(4 * unit, 7 * unit, 8 * unit, 6 * unit);
    context.fillStyle = '#34343c';
    context.fillRect(5 * unit, 8 * unit, 3 * unit, 2 * unit);
    context.fillRect(9 * unit, 10 * unit, 2 * unit, 2 * unit);
    return;
  }

  if (item === 'iron') {
    context.fillStyle = '#c9ced6';
    context.fillRect(4 * unit, 7 * unit, 8 * unit, 5 * unit);
    context.fillStyle = '#9aa1a8';
    context.fillRect(4 * unit, 10 * unit, 8 * unit, 2 * unit);
    context.fillRect(6 * unit, 6 * unit, 4 * unit, 1 * unit);
    return;
  }

  if (item === 'stick') {
    context.strokeStyle = '#a9743c';
    context.lineWidth = 2 * unit;
    context.beginPath();
    context.moveTo(5 * unit, 12 * unit);
    context.lineTo(11 * unit, 4 * unit);
    context.stroke();
    context.strokeStyle = '#7c5228';
    context.lineWidth = 1 * unit;
    context.beginPath();
    context.moveTo(6 * unit, 13 * unit);
    context.lineTo(12 * unit, 5 * unit);
    context.stroke();
    return;
  }

  if (item === 'bucket' || item === 'water_bucket') {
    // a pail: tapered body, a rim across the top and a hoop handle above it
    context.strokeStyle = '#b9c0c8';
    context.lineWidth = 1.8 * unit;
    context.beginPath();
    context.moveTo(4 * unit, 6.5 * unit);
    context.lineTo(5.5 * unit, 13 * unit);
    context.lineTo(10.5 * unit, 13 * unit);
    context.lineTo(12 * unit, 6.5 * unit);
    context.stroke();

    if (item === 'water_bucket') {
      context.fillStyle = '#3a7bd5';
      context.fillRect(5 * unit, 9 * unit, 6 * unit, 4 * unit);
    }

    context.strokeStyle = '#8f979f';
    context.lineWidth = 1.4 * unit;
    context.beginPath();
    context.arc(8 * unit, 6.5 * unit, 4.2 * unit, Math.PI * 1.08, Math.PI * 1.92);
    context.stroke();

    context.fillStyle = '#d7dde3';
    context.fillRect(3.6 * unit, 5.6 * unit, 8.8 * unit, 1.6 * unit);
    return;
  }

  if (item === 'sword') {
    // blade, edge, guard and grip, drawn along one diagonal
    context.strokeStyle = '#c9ced6';
    context.lineWidth = 2.4 * unit;
    context.beginPath();
    context.moveTo(4.6 * unit, 11.4 * unit);
    context.lineTo(11.6 * unit, 3.6 * unit);
    context.stroke();

    context.strokeStyle = '#f2f5fa';
    context.lineWidth = 0.9 * unit;
    context.beginPath();
    context.moveTo(5.6 * unit, 11.6 * unit);
    context.lineTo(11.6 * unit, 4.6 * unit);
    context.stroke();

    context.strokeStyle = '#8a5f34';
    context.lineWidth = 1.8 * unit;
    context.beginPath();
    context.moveTo(3 * unit, 9.4 * unit);
    context.lineTo(7 * unit, 13.4 * unit);
    context.stroke();

    context.strokeStyle = '#6f4a26';
    context.lineWidth = 2 * unit;
    context.beginPath();
    context.moveTo(2.8 * unit, 13.2 * unit);
    context.lineTo(4.8 * unit, 11.2 * unit);
    context.stroke();
    return;
  }

  // handle
  context.strokeStyle = '#a9743c';
  context.lineWidth = 2.2 * unit;
  context.beginPath();
  context.moveTo(5 * unit, 13 * unit);
  context.lineTo(11 * unit, 6 * unit);
  context.stroke();

  // head: wood or stone
  context.strokeStyle = item === 'stone_pickaxe' ? '#9aa1a8' : '#c99a52';
  context.lineWidth = 2.6 * unit;
  context.beginPath();
  context.moveTo(3 * unit, 6 * unit);
  context.lineTo(13 * unit, 3 * unit);
  context.stroke();

  context.lineWidth = 1.6 * unit;
  context.beginPath();
  context.moveTo(6 * unit, 5 * unit);
  context.lineTo(8 * unit, 10 * unit);
  context.stroke();
}

// Wooden and stone armour share simple pixel shapes; only the colour changes.
function drawArmour(context, item, size) {
  const unit = size / 16;
  const stone = item.startsWith('stone_');
  const light = stone ? '#9aa1a8' : '#c08a4e';
  const dark = stone ? '#6f767c' : '#8a5f34';

  context.fillStyle = light;
  if (item.endsWith('helmet')) {
    context.fillRect(4 * unit, 4 * unit, 8 * unit, 6 * unit);
    context.fillStyle = dark;
    context.fillRect(4 * unit, 8 * unit, 8 * unit, 2 * unit);
  } else if (item.endsWith('chest')) {
    context.fillRect(4 * unit, 4 * unit, 8 * unit, 9 * unit);
    context.fillStyle = dark;
    context.fillRect(6 * unit, 6 * unit, 4 * unit, 5 * unit);
  } else if (item.endsWith('legs')) {
    context.fillRect(4 * unit, 3 * unit, 8 * unit, 4 * unit);
    context.fillRect(4 * unit, 7 * unit, 3 * unit, 7 * unit);
    context.fillRect(9 * unit, 7 * unit, 3 * unit, 7 * unit);
  } else {
    context.fillRect(4 * unit, 8 * unit, 3 * unit, 6 * unit);
    context.fillRect(9 * unit, 8 * unit, 3 * unit, 6 * unit);
    context.fillStyle = dark;
    context.fillRect(3 * unit, 12 * unit, 5 * unit, 2 * unit);
    context.fillRect(8 * unit, 12 * unit, 5 * unit, 2 * unit);
  }
}

export function buildAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_SIZE;
  const context = canvas.getContext('2d');
  context.imageSmoothingEnabled = false;

  const tiles = {};
  for (const [name, index] of Object.entries(TILE_INDEX)) {
    const tile = makeTileCanvas(painters[name]);
    tiles[name] = tile;
    context.drawImage(tile, (index % COLS) * TILE, Math.floor(index / COLS) * TILE);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;

  // Half a texel of inset stops nearest filtering from sampling a neighbouring
  // tile along a face edge, which would paint a thin stripe of the wrong block.
  const inset = 0.5 / ATLAS_SIZE;

  function uv(tileName) {
    const index = TILE_INDEX[tileName] ?? 0;
    const column = index % COLS;
    const row = Math.floor(index / COLS);
    return {
      u0: column / COLS + inset,
      u1: (column + 1) / COLS - inset,
      v1: 1 - row / COLS - inset,
      v0: 1 - (row + 1) / COLS + inset,
    };
  }

  const iconCache = new Map();

  function iconDataURL(item) {
    if (iconCache.has(item)) return iconCache.get(item);

    const size = 64;
    const icon = document.createElement('canvas');
    icon.width = size;
    icon.height = size;
    const iconContext = icon.getContext('2d');
    iconContext.imageSmoothingEnabled = false;

    const tileName = ITEM_TILES[item];
    if (tileName && tiles[tileName]) {
      iconContext.drawImage(tiles[tileName], 0, 0, TILE, TILE, 0, 0, size, size);
    } else if (item.endsWith('_helmet') || item.endsWith('_chest')
      || item.endsWith('_legs') || item.endsWith('_boots')) {
      drawArmour(iconContext, item, size);
    } else {
      drawTool(iconContext, item, size);
    }

    const url = icon.toDataURL();
    iconCache.set(item, url);
    return url;
  }

  return { texture, uv, iconDataURL };
}
