// The chests: what each one holds, by the block it stands in. A chest is a
// block like any other, so its store is kept here and written down with the
// world, and anything still inside it is there again on the next launch.

import { ITEMS } from './items.js';

export class Chests {
  constructor() {
    this.items = new Map();
  }

  key(x, y, z) {
    return `${x},${y},${z}`;
  }

  ensure(x, y, z) {
    const key = this.key(x, y, z);
    let store = this.items.get(key);
    if (!store) {
      store = new Map();
      this.items.set(key, store);
    }
    return store;
  }

  // The store of one chest, or null for a chest that has never been opened and
  // still holds nothing.
  get(x, y, z) {
    return this.items.get(this.key(x, y, z)) || null;
  }

  remove(x, y, z) {
    this.items.delete(this.key(x, y, z));
  }

  add(x, y, z, item, count = 1) {
    if (!ITEMS[item] || count <= 0) return;
    const store = this.ensure(x, y, z);
    store.set(item, (store.get(item) || 0) + count);
  }

  take(x, y, z, item, count = 1) {
    const store = this.items.get(this.key(x, y, z));
    if (!store) return;
    const left = (store.get(item) || 0) - count;
    if (left > 0) store.set(item, left);
    else store.delete(item);
  }

  saved() {
    const list = [];
    for (const [key, store] of this.items) {
      const [x, y, z] = key.split(',').map(Number);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
      const contents = [...store.entries()]
        .filter(([item, count]) => ITEMS[item] && count > 0);
      if (contents.length === 0) continue;
      list.push([x, y, z, contents]);
    }
    return list;
  }

  restore(entries) {
    this.items = new Map();
    if (!Array.isArray(entries)) return;
    for (const entry of entries) {
      if (!Array.isArray(entry) || entry.length !== 4) continue;
      const [x, y, z, contents] = entry;
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
      if (!Array.isArray(contents)) continue;
      const store = this.ensure(Math.floor(x), Math.floor(y), Math.floor(z));
      for (const pair of contents) {
        if (!Array.isArray(pair) || pair.length !== 2) continue;
        const [item, count] = pair;
        if (!ITEMS[item] || !Number.isFinite(count) || count <= 0) continue;
        store.set(item, Math.floor(count));
      }
    }
  }
}
