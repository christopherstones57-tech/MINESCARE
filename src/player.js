// The player: a box that falls, walks, sprints and climbs a one-block step, and
// the camera that rides at eye height. Three has no physics, so this is it.

import * as THREE from 'three';
import { WORLD_HEIGHT } from './world.js';
import { BLOCK, isSolid } from './blocks.js';

const HEIGHT = 1.78;
const HALF = 0.3;
const EYE = 1.62;
const WALK_SPEED = 5.4;
const SPRINT_SPEED = 8.6;
const GRAVITY = 26;
const JUMP = 8.6;

export class Player {
  constructor(world) {
    this.world = world;
    this.position = new THREE.Vector3(0.5, 30, 0.5);
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.onGround = false;
    this.inWater = false;
    this.inLava = false;
    this.inLiquid = false;
    this.onLadder = false;
    this.walkTime = 0;
    this.horizontalSpeed = 0;
  }

  collides(x, y, z) {
    const minX = Math.floor(x - HALF);
    const maxX = Math.floor(x + HALF);
    const minY = Math.floor(y + 0.001);
    const maxY = Math.floor(y + HEIGHT - 0.001);
    const minZ = Math.floor(z - HALF);
    const maxZ = Math.floor(z + HALF);

    for (let bx = minX; bx <= maxX; bx++) {
      for (let by = minY; by <= maxY; by++) {
        for (let bz = minZ; bz <= maxZ; bz++) {
          if (isSolid(this.world.getBlock(bx, by, bz))) return true;
        }
      }
    }
    return false;
  }

  update(dt, input) {
    const blockX = Math.floor(this.position.x);
    const blockZ = Math.floor(this.position.z);
    const head = this.world.getBlock(blockX, Math.floor(this.position.y + 0.9), blockZ);
    const feet = this.world.getBlock(blockX, Math.floor(this.position.y + 0.2), blockZ);
    // Water and a lava pool are both liquids to wade through, so neither is
    // something to fall through and stand under. A lava pool is molten rock,
    // though, and the game takes the whole health bar away in a moment of it.
    this.inWater = head === BLOCK.WATER || feet === BLOCK.WATER;
    this.inLava = head === BLOCK.LAVA || feet === BLOCK.LAVA;
    this.inLiquid = this.inWater || this.inLava;
    this.onLadder = head === BLOCK.LADDER || feet === BLOCK.LADDER;

    const speed = this.inLiquid
      ? (input.sprint ? 4.4 : 3.2)
      : this.onLadder
        ? 3.2
        : (input.sprint ? SPRINT_SPEED : WALK_SPEED);
    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    let moveX = 0;
    let moveZ = 0;
    if (!input.frozen) {
      moveX = forwardX * input.forward + rightX * input.strafe;
      moveZ = forwardZ * input.forward + rightZ * input.strafe;
      const length = Math.hypot(moveX, moveZ);
      if (length > 1) {
        moveX /= length;
        moveZ /= length;
      }
    }
    this.velocity.x = moveX * speed;
    this.velocity.z = moveZ * speed;

    if (!input.frozen && input.jump && (this.onGround || this.inLiquid || this.onLadder)) {
      this.velocity.y = this.inLiquid ? 4.2 : this.onLadder ? 3.4 : JUMP;
      this.onGround = false;
    }
    const pressing = Math.abs(input.forward) + Math.abs(input.strafe) > 0.15;
    if (this.onLadder) {
      // Walking into a ladder climbs it; holding still slides gently down.
      this.velocity.y = pressing ? 3.1 : Math.max(-2.4, this.velocity.y - 6 * dt);
    } else if (this.inLiquid) {
      // Swimming: slow sinking and a slow push up, so a lake is crossable.
      this.velocity.y = Math.max(-3.2, this.velocity.y - 5 * dt);
    } else {
      this.velocity.y = Math.max(-42, this.velocity.y - GRAVITY * dt);
    }

    // In small steps per frame, a fast fall can never skip through a block.
    const travel = Math.max(
      Math.abs(this.velocity.x),
      Math.abs(this.velocity.y),
      Math.abs(this.velocity.z)
    ) * dt;
    const steps = Math.max(1, Math.min(8, Math.ceil(travel / 0.2)));
    const stepDt = dt / steps;

    for (let i = 0; i < steps; i++) {
      if (this.velocity.x !== 0) {
        const nextX = this.position.x + this.velocity.x * stepDt;
        if (!this.collides(nextX, this.position.y, this.position.z)) this.position.x = nextX;
        else {
          // A wall in front is usually a one-block step: hop up it instead of
          // stopping dead, like walking up a Minecraft hillside.
          if (this.onGround && !input.frozen) this.velocity.y = JUMP;
          this.velocity.x = 0;
        }
      }

      if (this.velocity.z !== 0) {
        const nextZ = this.position.z + this.velocity.z * stepDt;
        if (!this.collides(this.position.x, this.position.y, nextZ)) this.position.z = nextZ;
        else {
          if (this.onGround && !input.frozen) this.velocity.y = JUMP;
          this.velocity.z = 0;
        }
      }

      const nextY = this.position.y + this.velocity.y * stepDt;
      if (!this.collides(this.position.x, nextY, this.position.z)) {
        this.position.y = nextY;
        if (this.velocity.y > 0) this.onGround = false;
      } else {
        if (this.velocity.y < 0) {
          this.position.y = Math.floor(nextY) + 1;
          this.onGround = true;
        }
        this.velocity.y = 0;
      }
    }

    if (this.position.y < 0) {
      this.position.y = WORLD_HEIGHT - 6;
      this.velocity.set(0, 0, 0);
    }

    this.horizontalSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.onGround && this.horizontalSpeed > 0.3) {
      this.walkTime += dt * this.horizontalSpeed * 1.7;
    }
  }

  syncCamera(camera) {
    const bob = this.onGround && this.horizontalSpeed > 0.3
      ? Math.sin(this.walkTime * 2.1) * 0.035 * Math.min(1, this.horizontalSpeed / 5)
      : 0;
    camera.position.set(this.position.x, this.position.y + EYE + bob, this.position.z);
    camera.rotation.set(this.pitch, this.yaw, 0);
  }
}
