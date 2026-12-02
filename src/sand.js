// Falling sand and gravel. A block of either falls when the cell beneath it
// stops being solid: one cell every tick, and it slides off a ledge to settle
// into a slope. Nothing falls until the block beneath it is gone.

import { BLOCK } from './blocks.js';
import { WORLD_HEIGHT } from './world.js';

const FALLING = new Set([BLOCK.SAND, BLOCK.GRAVEL]);

export class Sand {
  constructor(world) {
    this.world = world;
    this.pending = new Set();
    this.timer = 0;
    this.tickInterval = 0.1;
    this.movesPerTick = 24;
  }

  key(x, y, z) {
    return `${x},${y},${z}`;
  }

  mark(x, y, z) {
    if (y < 0 || y >= WORLD_HEIGHT) return;
    this.pending.add(this.key(x, y, z));
  }

  // A block changed here: the cell above may fall, the cell itself may be sand
  // that lost its support, and the sand beside the hole may slide into it.
  markColumn(x, y, z) {
    this.mark(x, y + 1, z);
    this.mark(x, y, z);
    this.mark(x + 1, y + 1, z);
    this.mark(x - 1, y + 1, z);
    this.mark(x, y + 1, z + 1);
    this.mark(x, y + 1, z - 1);
  }

  update(dt) {
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = this.tickInterval;
    this.tick();
  }

  tick() {
    if (this.pending.size === 0) return;
    const cells = [...this.pending];
    this.pending.clear();
    let moves = 0;

    for (const cell of cells) {
      if (moves >= this.movesPerTick) {
        this.pending.add(cell);
        continue;
      }

      const first = cell.indexOf(',');
      const second = cell.indexOf(',', first + 1);
      const x = Number(cell.slice(0, first));
      const y = Number(cell.slice(first + 1, second));
      const z = Number(cell.slice(second + 1));

      const id = this.world.getBlock(x, y, z);
      if (!FALLING.has(id)) continue;

      if (this.fall(x, y, z, id)) {
        moves++;
        continue;
      }
      if (this.slide(x, y, z, id)) {
        moves++;
      }
    }
  }

  fall(x, y, z, id) {
    if (y <= 0) return false;
    const below = this.world.getBlock(x, y - 1, z);
    if (below !== BLOCK.AIR && below !== BLOCK.WATER) return false;

    this.world.setBlock(x, y, z, BLOCK.AIR);
    this.world.setBlock(x, y - 1, z, id);
    this.mark(x, y + 1, z);
    this.mark(x, y, z);
    this.mark(x + 1, y - 1, z);
    this.mark(x - 1, y - 1, z);
    this.mark(x, y - 1, z + 1);
    this.mark(x, y - 1, z - 1);
    return true;
  }

  slide(x, y, z, id) {
    if (y <= 0) return false;

    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const target = this.world.getBlock(x + dx, y, z + dz);
      if (target !== BLOCK.AIR && target !== BLOCK.WATER) continue;

      const under = this.world.getBlock(x + dx, y - 1, z + dz);
      if (under !== BLOCK.AIR && under !== BLOCK.WATER) continue;

      this.world.setBlock(x, y, z, BLOCK.AIR);
      this.world.setBlock(x + dx, y, z + dz, id);
      this.mark(x, y + 1, z);
      this.mark(x + dx, y + 1, z + dz);
      this.mark(x, y, z);
      this.mark(x + dx, y, z + dz);
      return true;
    }
    return false;
  }
}
