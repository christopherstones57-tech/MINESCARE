// A bed: a chunky wooden frame with a red blanket and a pillow, one block
// cell of it. Tapping it is handled by the game, which turns the night into
// the morning; the bed itself only stands there.

import * as THREE from 'three';

export class Beds {
  constructor(scene) {
    this.scene = scene;
    this.items = new Map();

    this.frameMaterial = new THREE.MeshLambertMaterial({ color: 0x6f4a26 });
    this.sheetMaterial = new THREE.MeshLambertMaterial({ color: 0xc84848 });
    this.pillowMaterial = new THREE.MeshLambertMaterial({ color: 0xf2efe4 });

    this.frameGeometry = new THREE.BoxGeometry(0.96, 0.7, 0.96);
    this.sheetGeometry = new THREE.BoxGeometry(0.86, 0.18, 0.86);
    this.pillowGeometry = new THREE.BoxGeometry(0.6, 0.1, 0.26);
  }

  add(x, y, z) {
    const key = `${x},${y},${z}`;
    if (this.items.has(key)) return;

    const group = new THREE.Group();
    group.position.set(x + 0.5, y, z + 0.5);

    const frame = new THREE.Mesh(this.frameGeometry, this.frameMaterial);
    frame.position.y = 0.35;
    group.add(frame);

    const sheet = new THREE.Mesh(this.sheetGeometry, this.sheetMaterial);
    sheet.position.y = 0.79;
    group.add(sheet);

    const pillow = new THREE.Mesh(this.pillowGeometry, this.pillowMaterial);
    pillow.position.set(0, 0.9, -0.3);
    group.add(pillow);

    this.scene.add(group);
    this.items.set(key, { group });
  }

  saved() {
    return [...this.items.keys()].map((key) => key.split(',').map(Number));
  }

  restore(entries) {
    if (!Array.isArray(entries)) return;
    for (const entry of entries) {
      if (!Array.isArray(entry) || entry.length < 3) continue;
      const [x, y, z] = entry;
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
      this.add(x, y, z);
    }
  }

  remove(x, y, z) {
    const key = `${x},${y},${z}`;
    const item = this.items.get(key);
    if (!item) return;
    this.items.delete(key);
    this.scene.remove(item.group);
  }
}
