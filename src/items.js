// The bag and the crafting recipes. Every item is a block you can place, a tool,
// a piece of armour, or a stick the next recipe needs.

export const ITEMS = {
  dirt: { name: 'Dirt' },
  stone: { name: 'Stone' },
  sand: { name: 'Sand' },
  gravel: { name: 'Gravel' },
  oak_seed: { name: 'Oak Seed' },
  apple_seed: { name: 'Apple Seed' },
  pine_seed: { name: 'Pine Seed' },
  apple: { name: 'Apple', food: 4 },
  chicken: { name: 'Chicken', food: 3 },
  cooked_chicken: { name: 'Cooked Chicken', food: 10 },
  log: { name: 'Log' },
  planks: { name: 'Planks' },
  table: { name: 'Crafting Table' },
  stick: { name: 'Stick' },
  wood_pickaxe: { name: 'Wooden Pickaxe', tool: 'pickaxe' },
  stone_pickaxe: { name: 'Stone Pickaxe', tool: 'pickaxe' },
  cable: { name: 'Electric Cable' },
  power: { name: 'Power Block' },
  piston: { name: 'Piston' },
  bouncy: { name: 'Bouncy Block' },
  lamp: { name: 'Lamp' },
  torch: { name: 'Torch' },
  door: { name: 'Door' },
  trapdoor: { name: 'Trapdoor' },
  ladder: { name: 'Ladder' },
  bed: { name: 'Bed' },
  lift: { name: 'Lift' },
  chest: { name: 'Chest' },
  furnace: { name: 'Furnace' },
  coal: { name: 'Coal' },
  iron_ore: { name: 'Iron Ore' },
  iron: { name: 'Iron Bar' },
  iron_pickaxe: { name: 'Iron Pickaxe', tool: 'pickaxe' },
  sword: { name: 'Iron Sword', tool: 'sword' },
  bucket: { name: 'Bucket', hold: true },
  water_bucket: { name: 'Bucket of Water', hold: true },
  wood_helmet: { name: 'Wooden Helmet' },
  wood_chest: { name: 'Wooden Chestplate' },
  wood_legs: { name: 'Wooden Leggings' },
  wood_boots: { name: 'Wooden Boots' },
  stone_helmet: { name: 'Stone Helmet' },
  stone_chest: { name: 'Stone Chestplate' },
  stone_legs: { name: 'Stone Leggings' },
  stone_boots: { name: 'Stone Boots' },
};

// The six blocks a thumb can reach without opening the bag.
export const HOTBAR = ['dirt', 'stone', 'sand', 'log', 'planks', 'table'];

// `tab` is which page of the crafting screen the recipe sits on: items,
// blocks, or armour. Armour is worn as soon as it is made.
export const RECIPES = [
  {
    id: 'planks',
    tab: 'blocks',
    out: { item: 'planks', count: 4 },
    in: [{ item: 'log', count: 1 }],
  },
  {
    id: 'table',
    tab: 'blocks',
    out: { item: 'table', count: 1 },
    in: [{ item: 'planks', count: 4 }],
  },
  {
    id: 'stick',
    tab: 'items',
    out: { item: 'stick', count: 4 },
    in: [{ item: 'planks', count: 2 }],
  },
  {
    id: 'torch',
    tab: 'items',
    out: { item: 'torch', count: 4 },
    in: [{ item: 'planks', count: 1 }, { item: 'stick', count: 1 }],
  },
  {
    id: 'wood_pickaxe',
    tab: 'items',
    out: { item: 'wood_pickaxe', count: 1 },
    in: [{ item: 'planks', count: 3 }, { item: 'stick', count: 2 }],
  },
  {
    id: 'stone_pickaxe',
    tab: 'items',
    out: { item: 'stone_pickaxe', count: 1 },
    in: [{ item: 'stone', count: 3 }, { item: 'stick', count: 2 }],
  },
  {
    id: 'iron_pickaxe',
    tab: 'items',
    out: { item: 'iron_pickaxe', count: 1 },
    in: [{ item: 'iron', count: 3 }, { item: 'stick', count: 2 }],
  },
  {
    id: 'sword',
    tab: 'items',
    out: { item: 'sword', count: 1 },
    in: [{ item: 'iron', count: 2 }, { item: 'stick', count: 1 }],
  },
  {
    id: 'bucket',
    tab: 'items',
    out: { item: 'bucket', count: 1 },
    in: [{ item: 'iron', count: 3 }],
  },
  {
    id: 'ladder',
    tab: 'blocks',
    out: { item: 'ladder', count: 4 },
    in: [{ item: 'planks', count: 3 }, { item: 'stick', count: 2 }],
  },
  {
    id: 'door',
    tab: 'blocks',
    out: { item: 'door', count: 1 },
    in: [{ item: 'planks', count: 4 }, { item: 'stick', count: 1 }],
  },
  {
    id: 'trapdoor',
    tab: 'blocks',
    out: { item: 'trapdoor', count: 2 },
    in: [{ item: 'planks', count: 3 }, { item: 'stick', count: 1 }],
  },
  {
    id: 'bed',
    tab: 'blocks',
    out: { item: 'bed', count: 1 },
    in: [{ item: 'planks', count: 4 }],
  },
  {
    id: 'lift',
    tab: 'blocks',
    out: { item: 'lift', count: 1 },
    in: [{ item: 'planks', count: 2 }, { item: 'stone', count: 2 }],
  },
  {
    id: 'chest',
    tab: 'blocks',
    out: { item: 'chest', count: 1 },
    in: [{ item: 'planks', count: 8 }],
  },
  {
    id: 'furnace',
    tab: 'blocks',
    out: { item: 'furnace', count: 1 },
    in: [{ item: 'stone', count: 8 }],
  },
  {
    id: 'cable',
    tab: 'blocks',
    out: { item: 'cable', count: 6 },
    in: [{ item: 'stone', count: 2 }],
    bonus: { tool: 'iron_pickaxe', count: 6 },
  },
  {
    id: 'power',
    tab: 'blocks',
    out: { item: 'power', count: 1 },
    in: [{ item: 'stone', count: 4 }, { item: 'stick', count: 2 }],
  },
  {
    id: 'power_coal',
    tab: 'blocks',
    out: { item: 'power', count: 1 },
    in: [{ item: 'coal', count: 1 }],
  },
  {
    id: 'piston',
    tab: 'blocks',
    out: { item: 'piston', count: 1 },
    in: [{ item: 'planks', count: 3 }, { item: 'stone', count: 2 }, { item: 'stick', count: 2 }],
  },
  {
    id: 'bouncy',
    tab: 'blocks',
    out: { item: 'bouncy', count: 1 },
    in: [{ item: 'planks', count: 4 }, { item: 'sand', count: 2 }],
  },
  {
    id: 'lamp',
    tab: 'blocks',
    out: { item: 'lamp', count: 1 },
    in: [{ item: 'planks', count: 2 }, { item: 'stone', count: 1 }, { item: 'cable', count: 1 }],
  },
  {
    id: 'wood_helmet',
    tab: 'armour',
    out: { item: 'wood_helmet', count: 1 },
    in: [{ item: 'planks', count: 5 }],
  },
  {
    id: 'wood_chest',
    tab: 'armour',
    out: { item: 'wood_chest', count: 1 },
    in: [{ item: 'planks', count: 8 }],
  },
  {
    id: 'wood_legs',
    tab: 'armour',
    out: { item: 'wood_legs', count: 1 },
    in: [{ item: 'planks', count: 7 }],
  },
  {
    id: 'wood_boots',
    tab: 'armour',
    out: { item: 'wood_boots', count: 1 },
    in: [{ item: 'planks', count: 4 }],
  },
  {
    id: 'stone_helmet',
    tab: 'armour',
    out: { item: 'stone_helmet', count: 1 },
    in: [{ item: 'stone', count: 5 }],
  },
  {
    id: 'stone_chest',
    tab: 'armour',
    out: { item: 'stone_chest', count: 1 },
    in: [{ item: 'stone', count: 8 }],
  },
  {
    id: 'stone_legs',
    tab: 'armour',
    out: { item: 'stone_legs', count: 1 },
    in: [{ item: 'stone', count: 7 }],
  },
  {
    id: 'stone_boots',
    tab: 'armour',
    out: { item: 'stone_boots', count: 1 },
    in: [{ item: 'stone', count: 4 }],
  },
];

export class Inventory {
  constructor() {
    this.items = new Map();
  }

  count(id) {
    return this.items.get(id) || 0;
  }

  add(id, amount = 1) {
    if (!ITEMS[id]) return;
    this.items.set(id, this.count(id) + amount);
  }

  remove(id, amount = 1) {
    const left = this.count(id) - amount;
    if (left > 0) this.items.set(id, left);
    else this.items.delete(id);
  }

  restore(entries) {
    this.items = new Map();
    if (!Array.isArray(entries)) return;
    for (const entry of entries) {
      if (!Array.isArray(entry) || entry.length !== 2) continue;
      const [id, count] = entry;
      if (!ITEMS[id] || !Number.isFinite(count) || count <= 0) continue;
      this.items.set(id, Math.floor(count));
    }
  }

  canCraft(recipe) {
    return recipe.in.every((part) => this.count(part.item) >= part.count);
  }

  craft(recipe) {
    if (!this.canCraft(recipe)) return false;
    for (const part of recipe.in) this.remove(part.item, part.count);
    let count = recipe.out.count;
    if (recipe.bonus && this.count(recipe.bonus.tool) > 0) count += recipe.bonus.count;
    this.add(recipe.out.item, count);
    return true;
  }

  // 2 with iron, 1 with stone, 0 with wood, -1 with no pickaxe at all.
  pickTier() {
    if (this.count('iron_pickaxe') > 0) return 2;
    if (this.count('stone_pickaxe') > 0) return 1;
    if (this.count('wood_pickaxe') > 0) return 0;
    return -1;
  }

  hasTool() {
    return this.pickTier() >= 0;
  }
}
