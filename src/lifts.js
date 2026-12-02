// A lift: a metal pad with two yellow chevrons, one block cell of it.
//
// It needs no power. A column of these pads at the same place is a lift shaft:
// stand on one, tap, and the game glides the player to the next pad above, or
// to the nearest one below, without one cable in sight.

import * as THREE from 'three';

export class Lifts {
  constructor(scene) {
    this.scene = scene;
    this.items = new Map();

    this.baseMaterial = new THREE.MeshLambertMaterial({ color: 0x6f7883 });
    this.padMaterial = new THREE.MeshLambertMaterial({ color: 0x99a2ad });
    this.arrowMaterial = new THREE.MeshBasicMaterial({ color: 0xffd75e });

    this.baseGeometry = new THREE.BoxGeometry(0.96, 0.16, 0.96);
    this.padGeometry = new THREE.BoxGeometry(0.84, 0.1, 0.84);
    this.arrowGeometry = new THREE.BoxGeometry(0.1, 0.04, 0.34);
  }

  add(x, y, z) {
    const key = `${x},${y},${z}`;
    if (this.items.has(key)) return;

    const group = new THREE.Group();
    group.position.set(x + 0.5, y, z + 0.5);

    const base = new THREE.Mesh(this.baseGeometry, this.baseMaterial);
    base.position.y = 0.86;
    group.add(base);

    const pad = new THREE.Mesh(this.padGeometry, this.padMaterial);
    pad.position.y = 0.94;
    group.add(pad);

    for (const [zOffset, tilt] of [[-0.11, 0.8], [0.11, -0.8]]) {
      const arrow = new THREE.Mesh(this.arrowGeometry, this.arrowMaterial);
      arrow.position.set(0, 1, zOffset);
      arrow.rotation.set(-0.5, tilt, 0);
      group.add(arrow);
    }

    this.scene.add(group);
    this.items.set(key, { group });
  }

  remove(x, y, z) {
    const key = `${x},${y},${z}`;
    const item = this.items.get(key);
    if (!item) return;
    this.items.delete(key);
    this.scene.remove(item.group);
  }
}
