// Planted seeds: a small sprout standing in a cell. After half a minute or so
// it grows into a whole tree, of whichever kind its seed was.

import * as THREE from 'three';
import { BLOCK } from './blocks.js';
import { growTree } from './trees.js';

const LEAF_COLORS = {
  oak: 0x4f8f3c,
  apple: 0x7fb86a,
  pine: 0x2f6b4a,
};

export class Saplings {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.items = new Map();

    this.stemGeometry = new THREE.BoxGeometry(0.1, 0.45, 0.1);
    this.leafGeometry = new THREE.BoxGeometry(0.36, 0.3, 0.36);
    this.stemMaterial = new THREE.MeshLambertMaterial({ color: 0x6f4a26 });
    this.leafMaterials = {};
    for (const [name, color] of Object.entries(LEAF_COLORS)) {
      this.leafMaterials[name] = new THREE.MeshLambertMaterial({ color });
    }
  }

  add(x, y, z, species = 'oak') {
    const key = `${x},${y},${z}`;
    if (this.items.has(key)) return;

    const group = new THREE.Group();
    group.position.set(x + 0.5, y, z + 0.5);

    const stem = new THREE.Mesh(this.stemGeometry, this.stemMaterial);
    stem.position.y = 0.22;
    group.add(stem);

    const leaves = new THREE.Mesh(
      this.leafGeometry,
      this.leafMaterials[species] || this.leafMaterials.oak
    );
    leaves.position.y = 0.52;
    group.add(leaves);

    this.scene.add(group);
    this.items.set(key, {
      x,
      y,
      z,
      species,
      group,
      timer: 40 + Math.random() * 25,
    });
  }

  remove(x, y, z) {
    const key = `${x},${y},${z}`;
    const item = this.items.get(key);
    if (!item) return;
    this.items.delete(key);
    this.scene.remove(item.group);
  }

  update(dt) {
    for (const [key, item] of this.items) {
      item.timer -= dt;
      if (item.timer > 0) continue;
      this.items.delete(key);
      this.scene.remove(item.group);
      this.world.setBlock(item.x, item.y, item.z, BLOCK.AIR);
      growTree(this.world, item.x, item.y, item.z, item.species);
    }
  }
}
