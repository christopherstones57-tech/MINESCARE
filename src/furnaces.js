// The furnaces: each one turns iron ore into an iron bar over about eight
// seconds, burning one coal for every load it makes. A furnace keeps working
// while the player walks away, and what it holds is written down with the world.

import { ITEMS } from './items.js';

export const SMELT_TIME = 8;

// What goes in at the top, and the bar it comes out as.
const SMELTING = {
  iron_ore: 'iron',
  chicken: 'cooked_chicken',
};

// True for a thing that can go in the furnace at all.
export function smelts(item) {
  return typeof item === 'string' && Boolean(SMELTING[item]);
}

export class Furnaces {
  constructor() {
    this.items = new Map();
    // Set when a bar comes out, so the world is written down with it in.
    this.changed = false;
  }

  key(x, y, z) {
    return `${x},${y},${z}`;
  }

  ensure(x, y, z) {
    const key = this.key(x, y, z);
    let state = this.items.get(key);
    if (!state) {
      state = {
        x,
        y,
        z,
        ore: null,      // the ore at the top slot
        oreCount: 0,
        coal: 0,        // the coal under it, one for every load
        bar: null,      // the bar waiting at the right slot
        barCount: 0,
        progress: 0,    // seconds into the load being smelted
      };
      this.items.set(key, state);
    }
    return state;
  }

  get(x, y, z) {
    return this.items.get(this.key(x, y, z)) || null;
  }

  // True while a load is actually burning: there is ore to smelt, a bar that
  // can be added to and coal under it.
  working(state) {
    if (!state) return false;
    const out = SMELTING[state.ore];
    if (!out || state.oreCount <= 0) return false;
    if (state.bar && state.bar !== out) return false;
    return state.coal > 0;
  }

  update(dt) {
    for (const state of this.items.values()) this.tick(state, dt);
  }

  tick(state, dt) {
    const out = SMELTING[state.ore];
    if (!out || state.oreCount <= 0) {
      state.progress = 0;
      return;
    }
    // A full output of a different bar is not stacked on: the fire waits.
    if (state.bar && state.bar !== out) return;
    if (state.coal <= 0) {
      state.progress = 0;
      return;
    }

    state.progress += dt;
    if (state.progress < SMELT_TIME) return;

    state.progress = 0;
    state.coal -= 1;
    state.bar = out;
    state.barCount += 1;
    state.oreCount -= 1;
    if (state.oreCount <= 0) {
      state.ore = null;
      state.oreCount = 0;
    }
    this.changed = true;
  }

  saved() {
    const list = [];
    for (const state of this.items.values()) {
      const [x, y, z] = [state.x, state.y, state.z];
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
      if (!Number.isFinite(state.oreCount) || !Number.isFinite(state.coal)) continue;
      if (!Number.isFinite(state.barCount)) continue;
      const empty = state.oreCount <= 0 && state.coal <= 0 && state.barCount <= 0;
      if (empty) continue;
      list.push([
        x,
        y,
        z,
        ITEMS[state.ore] ? state.ore : null,
        Math.max(0, Math.floor(state.oreCount)),
        Math.max(0, Math.floor(state.coal)),
        ITEMS[state.bar] ? state.bar : null,
        Math.max(0, Math.floor(state.barCount)),
      ]);
    }
    return list;
  }

  restore(entries) {
    this.items = new Map();
    if (!Array.isArray(entries)) return;
    for (const entry of entries) {
      if (!Array.isArray(entry) || entry.length !== 8) continue;
      const [x, y, z, ore, oreCount, coal, bar, barCount] = entry;
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
      const state = this.ensure(Math.floor(x), Math.floor(y), Math.floor(z));
      if (typeof ore === 'string' && ITEMS[ore] && Number.isFinite(oreCount) && oreCount > 0) {
        state.ore = ore;
        state.oreCount = Math.floor(oreCount);
      }
      if (Number.isFinite(coal) && coal > 0) state.coal = Math.floor(coal);
      if (typeof bar === 'string' && ITEMS[bar] && Number.isFinite(barCount) && barCount > 0) {
        state.bar = bar;
        state.barCount = Math.floor(barCount);
      }
    }
  }
}
