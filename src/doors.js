// Doors, trapdoors and ladders: the way in and out of a safe house.
//
// A closed door is a wall in the voxel grid and an open one is a doorway, so
// the two states are two block ids and the gate itself swings as its own mesh.
// A ladder is not solid at all: walking into it climbs.

import * as THREE from 'three';
import { BLOCK } from './blocks.js';

const WOOD = 0x9c6b3a;
const WOOD_DARK = 0x6f4a26;
const HANDLE = 0xc9a24a;

function cellKey(x, y, z) {
  return `${x},${y},${z}`;
}

export class Doors {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.items = new Map();
    this.changed = false;

    this.woodMaterial = new THREE.MeshLambertMaterial({ color: WOOD });
    this.darkMaterial = new THREE.MeshLambertMaterial({ color: WOOD_DARK });
    this.handleMaterial = new THREE.MeshLambertMaterial({ color: HANDLE });

    this.panelGeometry = new THREE.BoxGeometry(0.86, 0.94, 0.1);
    this.stileGeometry = new THREE.BoxGeometry(0.09, 0.94, 0.12);
    this.handleGeometry = new THREE.BoxGeometry(0.06, 0.06, 0.06);
    this.hatchGeometry = new THREE.BoxGeometry(0.9, 0.1, 0.9);
    this.railGeometry = new THREE.BoxGeometry(0.08, 1, 0.08);
    this.rungGeometry = new THREE.BoxGeometry(0.64, 0.06, 0.06);
  }

  addDoor(x, y, z, alongX, open = false) {
    const group = new THREE.Group();
    group.position.set(x + 0.5, y, z + 0.5);
    group.rotation.y = alongX ? 0 : Math.PI / 2;

    const pivot = new THREE.Group();
    pivot.position.set(-0.46, 0, 0);
    pivot.rotation.y = open ? -Math.PI * 0.48 : 0;
    group.add(pivot);

    const panel = new THREE.Mesh(this.panelGeometry, this.woodMaterial);
    panel.position.set(0.45, 0.5, 0);
    pivot.add(panel);

    const stile = new THREE.Mesh(this.stileGeometry, this.darkMaterial);
    stile.position.set(0.88, 0.5, 0);
    pivot.add(stile);

    const handle = new THREE.Mesh(this.handleGeometry, this.handleMaterial);
    handle.position.set(0.74, 0.5, 0.08);
    pivot.add(handle);

    this.scene.add(group);
    this.items.set(cellKey(x, y, z), {
      kind: 'door',
      x,
      y,
      z,
      group,
      pivot,
      open: open ? 1 : 0,
      target: open ? 1 : 0,
      solid: !open,
    });
  }

  addTrapdoor(x, y, z, open = false) {
    const group = new THREE.Group();
    group.position.set(x + 0.5, y, z + 0.5);

    const pivot = new THREE.Group();
    pivot.position.set(0, 0.95, -0.45);
    pivot.rotation.x = open ? Math.PI * 0.48 : 0;
    group.add(pivot);

    const hatch = new THREE.Mesh(this.hatchGeometry, this.woodMaterial);
    hatch.position.set(0, 0, 0.45);
    pivot.add(hatch);

    const handle = new THREE.Mesh(this.handleGeometry, this.handleMaterial);
    handle.position.set(0, 0.07, 0.78);
    pivot.add(handle);

    this.scene.add(group);
    this.items.set(cellKey(x, y, z), {
      kind: 'trapdoor',
      x,
      y,
      z,
      group,
      pivot,
      open: open ? 1 : 0,
      target: open ? 1 : 0,
      solid: !open,
    });
  }

  addLadder(x, y, z, normal) {
    const group = new THREE.Group();
    group.position.set(x + 0.5, y, z + 0.5);
    group.rotation.y = Math.atan2(normal[0], normal[2]);

    for (const offset of [-0.3, 0.3]) {
      const rail = new THREE.Mesh(this.railGeometry, this.darkMaterial);
      rail.position.set(offset, 0.5, -0.42);
      group.add(rail);
    }
    for (const height of [0.16, 0.42, 0.68, 0.92]) {
      const rung = new THREE.Mesh(this.rungGeometry, this.woodMaterial);
      rung.position.set(0, height, -0.42);
      group.add(rung);
    }

    this.scene.add(group);
    this.items.set(cellKey(x, y, z), {
      kind: 'ladder',
      x,
      y,
      z,
      group,
      open: 0,
      target: 0,
      solid: false,
    });
  }

  // A tap swings a door or a trapdoor; a ladder is dug, not opened.
  toggle(x, y, z) {
    const item = this.items.get(cellKey(x, y, z));
    if (!item || item.kind === 'ladder') return false;

    item.target = item.target > 0.5 ? 0 : 1;
    this.changed = true;
    if (item.target === 1) {
      this.world.setBlock(
        x,
        y,
        z,
        item.kind === 'door' ? BLOCK.DOOR_OPEN : BLOCK.TRAPDOOR_OPEN
      );
      item.solid = false;
    }
    return true;
  }

  update(dt, player) {
    for (const item of this.items.values()) {
      if (item.kind === 'ladder') continue;

      const difference = item.target - item.open;
      item.open += difference * Math.min(1, dt * 5);
      if (Math.abs(difference) < 0.01) item.open = item.target;

      if (item.kind === 'door') {
        item.pivot.rotation.y = -item.open * Math.PI * 0.48;
      } else {
        item.pivot.rotation.x = item.open * Math.PI * 0.48;
      }

      // Closing only finishes once nobody is standing in the way; otherwise
      // the door swings back open instead of trapping the player in it.
      if (item.target === 0 && item.open < 0.3 && !item.solid) {
        if (player && this.overlaps(player, item.x, item.y, item.z)) {
          item.target = 1;
          item.open = 1;
        } else {
          this.world.setBlock(
            item.x,
            item.y,
            item.z,
            item.kind === 'door' ? BLOCK.DOOR : BLOCK.TRAPDOOR
          );
          item.solid = true;
          this.changed = true;
        }
      }
    }
  }

  overlaps(player, x, y, z) {
    const p = player.position;
    return x + 1 > p.x - 0.3 && x < p.x + 0.3
      && y + 1 > p.y && y < p.y + 1.78
      && z + 1 > p.z - 0.3 && z < p.z + 0.3;
  }

  saved() {
    const list = [];
    for (const item of this.items.values()) {
      if (item.kind === 'door') {
        list.push([
          'door', item.x, item.y, item.z,
          item.group.rotation.y === 0 ? 1 : 0, 0,
          item.solid ? 0 : 1,
        ]);
      } else if (item.kind === 'trapdoor') {
        list.push([
          'trapdoor', item.x, item.y, item.z, 0, 0,
          item.solid ? 0 : 1,
        ]);
      } else {
        list.push([
          'ladder', item.x, item.y, item.z,
          item.group.rotation.y, 0, 0,
        ]);
      }
    }
    return list;
  }

  restore(entries) {
    if (!Array.isArray(entries)) return;
    for (const entry of entries) {
      if (!Array.isArray(entry) || entry.length < 4) continue;
      const [kind, x, y, z, a, b, open] = entry;
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
      if (kind === 'door') this.addDoor(x, y, z, a === 1, open === 1);
      else if (kind === 'trapdoor') this.addTrapdoor(x, y, z, open === 1);
      else if (kind === 'ladder') {
        this.addLadder(x, y, z, [Math.sin(a || 0), 0, Math.cos(a || 0)]);
      }
    }
  }

  remove(x, y, z) {
    const cell = cellKey(x, y, z);
    const item = this.items.get(cell);
    if (!item) return;
    this.items.delete(cell);
    this.scene.remove(item.group);
  }
}
