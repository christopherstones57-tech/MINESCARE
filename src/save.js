// The world in device storage: the seed, the blocks the player has changed,
// the bag and the hotbar. It is written as they change, and the title screen's
// Continue button reads it back.
//
// Storage can be missing or full: a read that fails is simply no save, and a
// write that fails leaves the game running without one.

const STORAGE_KEY = 'blockcraft.world.v1';

export function readSave() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || data.version !== 1) return null;
    if (!Number.isFinite(data.seedNumber)) return null;
    return data;
  } catch {
    return null;
  }
}

export function writeSave(data) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
