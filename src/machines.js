// The machines: cables carry power from a power block to pistons, lamps and
// anything else that runs on it. A piston is the elevator car — power it and it
// rises three blocks with whatever stands on it, cut the power and it lowers.
//
// Only blocks the player places are machines, so the network is always small and
// this file can flood it every time something changes.

import * as THREE from 'three';
import { BLOCK } from './blocks.js';

const NEIGHBOURS = [
  [1, 0, 0], [-1, 0, 0],
  [0, 1, 0], [0, -1, 0],
  [0, 0, 1], [0, 0, -1],
];

const RISE = 3;
const RISE_SPEED = 4.5;

export class Machines {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.cells = new Map();
    this.heads = new Map();

    this.metalMaterial = new THREE.MeshStandardMaterial({ color: 0x99a2ad, roughness: 0.4, metalness: 0.7 });
    this.shaftMaterial = new THREE.MeshStandardMaterial({ color: 0xb98a42, roughness: 0.35, metalness: 0.8 });
    this.shaftGeometry = new THREE.BoxGeometry(0.34, 1, 0.34);
    this.plateGeometry = new THREE.BoxGeometry(0.94, 0.14, 0.94);
  }

  key(x, y, z) {
    return `${x},${y},${z}`;
  }

  add(x, y, z, id) {
    const machine = { x, y, z, id, powered: false, extension: 0 };
    this.cells.set(this.key(x, y, z), machine);
    if (id === BLOCK.PISTON) this.makePistonHead(machine);
    this.refresh();
    return machine;
  }

  remove(x, y, z) {
    const key = this.key(x, y, z);
    const machine = this.cells.get(key);
    if (!machine) return;
    this.cells.delete(key);
    if (machine.id === BLOCK.PISTON) this.removePistonHead(machine);
    this.refresh();
  }

  makePistonHead(machine) {
    const group = new THREE.Group();
    const plate = new THREE.Mesh(this.plateGeometry, this.metalMaterial);
    plate.position.y = 0.07;
    group.add(plate);
    const shaft = new THREE.Mesh(this.shaftGeometry, this.shaftMaterial);
    group.add(shaft);
    group.position.set(machine.x + 0.5, machine.y + 1, machine.z + 0.5);
    group.visible = false;
    this.scene.add(group);
    this.heads.set(this.key(machine.x, machine.y, machine.z), { group, plate, shaft });
  }

  removePistonHead(machine) {
    const key = this.key(machine.x, machine.y, machine.z);
    const head = this.heads.get(key);
    if (!head) return;
    this.scene.remove(head.group);
    this.heads.delete(key);
  }

  // Power floods out of every power block along cables, then reaches whatever
  // touches one. Called whenever a machine appears or disappears.
  refresh() {
    const powered = new Set();
    const sources = [];
    const cables = new Map();

    for (const [key, machine] of this.cells) {
      if (machine.id === BLOCK.POWER) {
        powered.add(key);
        sources.push(machine);
      } else if (machine.id === BLOCK.CABLE) {
        cables.set(key, machine);
      }
    }

    const queue = sources.slice();
    while (queue.length) {
      const machine = queue.pop();
      for (const [dx, dy, dz] of NEIGHBOURS) {
        const key = this.key(machine.x + dx, machine.y + dy, machine.z + dz);
        if (powered.has(key)) continue;
        const cable = cables.get(key);
        if (!cable) continue;
        powered.add(key);
        queue.push(cable);
      }
    }

    for (const [key, machine] of this.cells) {
      let isPowered = powered.has(key);
      if (!isPowered && machine.id !== BLOCK.POWER) {
        for (const [dx, dy, dz] of NEIGHBOURS) {
          if (powered.has(this.key(machine.x + dx, machine.y + dy, machine.z + dz))) {
            isPowered = true;
            break;
          }
        }
      }
      machine.powered = isPowered;
    }

    // Lamps swap their block so the whole chunk takes the lit texture. The
    // power network only reads cables, so this never runs back into itself.
    for (const machine of this.cells.values()) {
      if (machine.id === BLOCK.LAMP_OFF && machine.powered) {
        machine.id = BLOCK.LAMP_ON;
        this.world.setBlock(machine.x, machine.y, machine.z, BLOCK.LAMP_ON);
      } else if (machine.id === BLOCK.LAMP_ON && !machine.powered) {
        machine.id = BLOCK.LAMP_OFF;
        this.world.setBlock(machine.x, machine.y, machine.z, BLOCK.LAMP_OFF);
      }
    }
  }

  update(dt) {
    for (const [key, machine] of this.cells) {
      if (machine.id !== BLOCK.PISTON) continue;

      const target = machine.powered ? RISE : 0;
      machine.extension += (target - machine.extension) * Math.min(1, dt * RISE_SPEED);
      if (Math.abs(target - machine.extension) < 0.01) machine.extension = target;

      const head = this.heads.get(key);
      if (!head) continue;

      const extension = machine.extension;
      if (extension < 0.02) {
        head.group.visible = false;
        continue;
      }
      head.group.visible = true;
      head.shaft.scale.y = Math.max(0.01, extension);
      head.shaft.position.y = extension / 2;
      head.plate.position.y = extension + 0.07;
    }
  }

  // A raised piston head is a floor that is not in the voxel grid, so the
  // player is set on top of it directly: that is what an elevator car is.
  carry(player) {
    for (const machine of this.cells.values()) {
      if (machine.id !== BLOCK.PISTON) continue;
      if (player.position.x < machine.x - 0.06 || player.position.x > machine.x + 1.06) continue;
      if (player.position.z < machine.z - 0.06 || player.position.z > machine.z + 1.06) continue;

      const top = machine.y + 1 + machine.extension;
      // A wide window, so a player dropped back onto a raised head is caught
      // instead of falling straight through it between two frames.
      if (player.position.y > top - 0.9 && player.position.y < top + 0.35) {
        player.position.y = top;
        if (player.velocity.y < 0) player.velocity.y = 0;
        player.onGround = true;
      }
    }
  }
}
