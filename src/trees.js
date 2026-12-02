// Growing trees at a place, for saplings planted by the player. The same shapes
// the world generator draws, but written into a living world one block at a time.

import { BLOCK } from './blocks.js';

const HEIGHT = 48;

export function growTree(world, x, baseY, z, species) {
  const set = (bx, by, bz, id) => {
    if (by < 0 || by >= HEIGHT) return;
    world.setBlock(bx, by, bz, id);
  };

  if (species === 'pine') {
    const trunk = 6 + Math.floor(Math.random() * 3);
    for (let i = 0; i < trunk; i++) set(x, baseY + i, z, BLOCK.LOG_PINE);
    for (let layer = 0; layer < 5; layer++) {
      const y = baseY + trunk - 1 - layer;
      const radius = layer < 2 ? 2 : layer < 4 ? 1 : 0;
      for (let ox = -radius; ox <= radius; ox++) {
        for (let oz = -radius; oz <= radius; oz++) {
          if (Math.abs(ox) === radius && Math.abs(oz) === radius) continue;
          if (ox === 0 && oz === 0) continue;
          set(x + ox, y, z + oz, BLOCK.LEAVES_PINE);
        }
      }
    }
    set(x, baseY + trunk, z, BLOCK.LEAVES_PINE);
    return;
  }

  const trunk = (species === 'apple' ? 3 : 4) + Math.floor(Math.random() * 3);
  for (let i = 0; i < trunk; i++) set(x, baseY + i, z, BLOCK.LOG);

  const leaves = species === 'apple' ? BLOCK.LEAVES_APPLE : BLOCK.LEAVES;
  const leafBase = baseY + trunk - 2;
  for (let dy = 0; dy < 4; dy++) {
    const y = leafBase + dy;
    const radius = dy < 2 ? 2 : 1;
    for (let ox = -radius; ox <= radius; ox++) {
      for (let oz = -radius; oz <= radius; oz++) {
        if (radius === 2 && Math.abs(ox) === 2 && Math.abs(oz) === 2) continue;
        if (radius === 1 && Math.abs(ox) + Math.abs(oz) > 1) continue;
        if (ox === 0 && oz === 0 && dy < 2) continue;
        set(x + ox, y, z + oz, leaves);
      }
    }
  }

  if (species === 'apple') {
    for (const [ox, oz] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) {
      if (Math.random() < 0.5) continue;
      set(x + ox, leafBase, z + oz, BLOCK.APPLE);
    }
  }
}
