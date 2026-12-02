// Every block and what it gives when dug.

export const BLOCK = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  SAND: 4,
  LOG: 5,
  LEAVES: 6,
  PLANKS: 7,
  TABLE: 8,
  CABLE: 9,
  POWER: 10,
  PISTON: 11,
  BOUNCY: 12,
  LAMP_OFF: 13,
  LAMP_ON: 14,
  TORCH: 15,
  WATER: 16,
  DOOR: 17,
  DOOR_OPEN: 18,
  TRAPDOOR: 19,
  TRAPDOOR_OPEN: 20,
  LADDER: 21,
  BED: 22,
  COAL_ORE: 23,
  IRON_ORE: 24,
  LIFT: 25,
  GRAVEL: 26,
  LEAVES_APPLE: 27,
  LEAVES_PINE: 28,
  LOG_PINE: 29,
  APPLE: 30,
  SAPLING_OAK: 31,
  SAPLING_APPLE: 32,
  SAPLING_PINE: 33,
  CHEST: 34,
  FURNACE: 35,
  LAVA: 36,
};

// `tiles` names the atlas tile for each of the three faces a cube can show.
// `drop` is the item the block turns into when dug, or null for nothing.
// `tool` is the tool needed to break it, or null for bare hands.
export const BLOCK_INFO = {
  [BLOCK.GRASS]: {
    name: 'Grass',
    tiles: { top: 'grass_top', side: 'grass_side', bottom: 'dirt' },
    drop: 'dirt',
    tool: null,
  },
  [BLOCK.DIRT]: {
    name: 'Dirt',
    tiles: { top: 'dirt', side: 'dirt', bottom: 'dirt' },
    drop: 'dirt',
    tool: null,
  },
  [BLOCK.STONE]: {
    name: 'Stone',
    tiles: { top: 'stone', side: 'stone', bottom: 'stone' },
    drop: 'stone',
    tool: 'pickaxe',
  },
  [BLOCK.SAND]: {
    name: 'Sand',
    tiles: { top: 'sand', side: 'sand', bottom: 'sand' },
    drop: 'sand',
    tool: null,
  },
  [BLOCK.LOG]: {
    name: 'Log',
    tiles: { top: 'log_top', side: 'log_side', bottom: 'log_top' },
    drop: 'log',
    tool: null,
  },
  [BLOCK.LEAVES]: {
    name: 'Leaves',
    tiles: { top: 'leaves', side: 'leaves', bottom: 'leaves' },
    drop: 'oak_seed',
    dropChance: 0.35,
    tool: null,
  },
  [BLOCK.PLANKS]: {
    name: 'Planks',
    tiles: { top: 'planks', side: 'planks', bottom: 'planks' },
    drop: 'planks',
    tool: null,
  },
  [BLOCK.TABLE]: {
    name: 'Crafting Table',
    tiles: { top: 'table_top', side: 'table_side', bottom: 'planks' },
    drop: 'table',
    tool: null,
  },
  [BLOCK.CABLE]: {
    name: 'Electric Cable',
    tiles: { top: 'cable', side: 'cable', bottom: 'cable' },
    drop: 'cable',
    tool: null,
  },
  [BLOCK.POWER]: {
    name: 'Power Block',
    tiles: { top: 'power_top', side: 'power', bottom: 'power' },
    drop: 'power',
    tool: null,
  },
  [BLOCK.PISTON]: {
    name: 'Piston',
    tiles: { top: 'piston_top', side: 'piston_side', bottom: 'piston_side' },
    drop: 'piston',
    tool: null,
  },
  [BLOCK.BOUNCY]: {
    name: 'Bouncy Block',
    tiles: { top: 'bouncy', side: 'bouncy', bottom: 'bouncy' },
    drop: 'bouncy',
    tool: null,
  },
  [BLOCK.LAMP_OFF]: {
    name: 'Lamp',
    tiles: { top: 'lamp_off', side: 'lamp_off', bottom: 'lamp_off' },
    drop: 'lamp',
    tool: null,
  },
  [BLOCK.LAMP_ON]: {
    name: 'Lamp',
    tiles: { top: 'lamp_on', side: 'lamp_on', bottom: 'lamp_on' },
    drop: 'lamp',
    tool: null,
  },
  [BLOCK.TORCH]: {
    name: 'Torch',
    tiles: { top: 'torch', side: 'torch', bottom: 'torch' },
    drop: 'torch',
    tool: null,
  },
  [BLOCK.WATER]: {
    name: 'Water',
    tiles: { top: 'water', side: 'water', bottom: 'water' },
    drop: null,
    tool: null,
  },
  [BLOCK.DOOR]: {
    name: 'Door',
    tiles: { top: 'door', side: 'door', bottom: 'door' },
    drop: 'door',
    tool: null,
  },
  [BLOCK.DOOR_OPEN]: {
    name: 'Door',
    tiles: { top: 'door', side: 'door', bottom: 'door' },
    drop: 'door',
    tool: null,
  },
  [BLOCK.TRAPDOOR]: {
    name: 'Trapdoor',
    tiles: { top: 'trapdoor', side: 'trapdoor', bottom: 'trapdoor' },
    drop: 'trapdoor',
    tool: null,
  },
  [BLOCK.TRAPDOOR_OPEN]: {
    name: 'Trapdoor',
    tiles: { top: 'trapdoor', side: 'trapdoor', bottom: 'trapdoor' },
    drop: 'trapdoor',
    tool: null,
  },
  [BLOCK.LADDER]: {
    name: 'Ladder',
    tiles: { top: 'ladder', side: 'ladder', bottom: 'ladder' },
    drop: 'ladder',
    tool: null,
  },
  [BLOCK.BED]: {
    name: 'Bed',
    tiles: { top: 'bed', side: 'bed', bottom: 'bed' },
    drop: 'bed',
    tool: null,
  },
  [BLOCK.COAL_ORE]: {
    name: 'Coal Ore',
    tiles: { top: 'coal_ore', side: 'coal_ore', bottom: 'coal_ore' },
    drop: 'coal',
    tool: 'stone-pickaxe',
  },
  [BLOCK.IRON_ORE]: {
    name: 'Iron Ore',
    tiles: { top: 'iron_ore', side: 'iron_ore', bottom: 'iron_ore' },
    drop: 'iron_ore',
    tool: 'stone-pickaxe',
  },
  [BLOCK.LIFT]: {
    name: 'Lift',
    tiles: { top: 'lift', side: 'lift', bottom: 'lift' },
    drop: 'lift',
    tool: null,
  },
  [BLOCK.GRAVEL]: {
    name: 'Gravel',
    tiles: { top: 'gravel', side: 'gravel', bottom: 'gravel' },
    drop: 'gravel',
    tool: null,
  },
  [BLOCK.LEAVES_APPLE]: {
    name: 'Apple Leaves',
    tiles: { top: 'leaves_apple', side: 'leaves_apple', bottom: 'leaves_apple' },
    drop: 'apple_seed',
    dropChance: 0.35,
    tool: null,
  },
  [BLOCK.LEAVES_PINE]: {
    name: 'Pine Leaves',
    tiles: { top: 'leaves_pine', side: 'leaves_pine', bottom: 'leaves_pine' },
    drop: 'pine_seed',
    dropChance: 0.35,
    tool: null,
  },
  [BLOCK.LOG_PINE]: {
    name: 'Pine Log',
    tiles: { top: 'log_pine', side: 'log_pine', bottom: 'log_pine' },
    drop: 'log',
    tool: null,
  },
  [BLOCK.APPLE]: {
    name: 'Apple',
    tiles: { top: 'apple', side: 'apple', bottom: 'apple' },
    drop: 'apple',
    tool: null,
  },
  [BLOCK.SAPLING_OAK]: {
    name: 'Oak Sapling',
    tiles: { top: 'sapling_oak', side: 'sapling_oak', bottom: 'sapling_oak' },
    drop: 'oak_seed',
    tool: null,
  },
  [BLOCK.SAPLING_APPLE]: {
    name: 'Apple Sapling',
    tiles: { top: 'sapling_apple', side: 'sapling_apple', bottom: 'sapling_apple' },
    drop: 'apple_seed',
    tool: null,
  },
  [BLOCK.SAPLING_PINE]: {
    name: 'Pine Sapling',
    tiles: { top: 'sapling_pine', side: 'sapling_pine', bottom: 'sapling_pine' },
    drop: 'pine_seed',
    tool: null,
  },
  [BLOCK.CHEST]: {
    name: 'Chest',
    tiles: { top: 'chest_top', side: 'chest_side', bottom: 'chest_top' },
    drop: 'chest',
    tool: null,
  },
  [BLOCK.FURNACE]: {
    name: 'Furnace',
    tiles: { top: 'furnace_top', side: 'furnace_side', bottom: 'stone' },
    drop: 'furnace',
    tool: null,
  },
  [BLOCK.LAVA]: {
    name: 'Lava',
    tiles: { top: 'lava', side: 'lava', bottom: 'lava' },
    drop: null,
    tool: null,
  },
};

const ITEM_TO_BLOCK = {
  grass: BLOCK.GRASS,
  dirt: BLOCK.DIRT,
  stone: BLOCK.STONE,
  sand: BLOCK.SAND,
  log: BLOCK.LOG,
  leaves: BLOCK.LEAVES,
  planks: BLOCK.PLANKS,
  table: BLOCK.TABLE,
  cable: BLOCK.CABLE,
  power: BLOCK.POWER,
  piston: BLOCK.PISTON,
  bouncy: BLOCK.BOUNCY,
  lamp: BLOCK.LAMP_OFF,
  torch: BLOCK.TORCH,
  door: BLOCK.DOOR,
  trapdoor: BLOCK.TRAPDOOR,
  ladder: BLOCK.LADDER,
  bed: BLOCK.BED,
  lift: BLOCK.LIFT,
  gravel: BLOCK.GRAVEL,
  oak_seed: BLOCK.SAPLING_OAK,
  apple_seed: BLOCK.SAPLING_APPLE,
  pine_seed: BLOCK.SAPLING_PINE,
  chest: BLOCK.CHEST,
  furnace: BLOCK.FURNACE,
};

export function blockId(item) {
  return ITEM_TO_BLOCK[item] ?? BLOCK.AIR;
}

// A torch is a block you can walk through and a block that is not drawn as a
// cube, and water is something you swim through, and an open door or trapdoor
// is a doorway: everything that asks "is this a wall" has to ask this instead.
export function isSolid(id) {
  return id !== BLOCK.AIR
    && id !== BLOCK.TORCH
    && id !== BLOCK.WATER
    && id !== BLOCK.LAVA
    && id !== BLOCK.DOOR_OPEN
    && id !== BLOCK.TRAPDOOR_OPEN
    && id !== BLOCK.LADDER
    && id !== BLOCK.SAPLING_OAK
    && id !== BLOCK.SAPLING_APPLE
    && id !== BLOCK.SAPLING_PINE;
}

// A closed door still encloses a safe house when it swings open: the night
// creatures never use a door, so the room stays sealed either way.
export function encloses(id) {
  return isSolid(id) || id === BLOCK.DOOR_OPEN || id === BLOCK.TRAPDOOR_OPEN;
}

// A door is a way out for the player, not for what walks in the dark.
export function blocksMob(id) {
  return isSolid(id) || id === BLOCK.DOOR_OPEN || id === BLOCK.TRAPDOOR_OPEN;
}

// What the crosshair can land on: a wall, but also the things a tap can open,
// climb or take away, even though they are not solid.
export function hittable(id) {
  return isSolid(id)
    || id === BLOCK.DOOR_OPEN
    || id === BLOCK.TRAPDOOR_OPEN
    || id === BLOCK.LADDER
    || id === BLOCK.TORCH
    || id === BLOCK.SAPLING_OAK
    || id === BLOCK.SAPLING_APPLE
    || id === BLOCK.SAPLING_PINE;
}
