// The night creatures that wander the hills: vampires, ghosts and werewolves.
//
// Three has no creatures and no rig, so every one of them is a handful of boxes
// animated in code. Each kind moves differently: a vampire keeps its distance
// and stares, a ghost drifts through walls, a werewolf hunts and swipes.

import * as THREE from 'three';
import { BLOCK, isSolid, blocksMob } from './blocks.js';
import { WORLD_HEIGHT, SEA_LEVEL } from './world.js';

const TYPES = [
  { name: 'vampire', kind: 'walker', speed: 1.15, height: 2.1 },
  { name: 'ghost', kind: 'ghost', speed: 0.75, height: 1.2 },
  { name: 'werewolf', kind: 'prowler', speed: 1.9, height: 1.7 },
];

const CHICKEN = { name: 'chicken', kind: 'chicken', speed: 1.3, height: 0.7 };

export class Mobs {
  constructor(scene, world, effects = {}) {
    this.scene = scene;
    this.world = world;
    this.onScratch = effects.onScratch || null;
    this.onGrunt = effects.onGrunt || null;

    this.list = [];
    this.max = 6;
    this.spawnTimer = 26;
    this.chickenTimer = 12;
    this.geometries = new Map();
    this.materials = new Map();
  }

  geometry(width, height, depth) {
    const key = `${width},${height},${depth}`;
    let geometry = this.geometries.get(key);
    if (!geometry) {
      geometry = new THREE.BoxGeometry(width, height, depth);
      this.geometries.set(key, geometry);
    }
    return geometry;
  }

  material(color, opacity = 1) {
    const key = `${color},${opacity}`;
    let material = this.materials.get(key);
    if (!material) {
      material = new THREE.MeshLambertMaterial({
        color,
        transparent: opacity < 1,
        opacity,
      });
      this.materials.set(key, material);
    }
    return material;
  }

  part(group, width, height, depth, color, x, y, z, opacity = 1) {
    const mesh = new THREE.Mesh(this.geometry(width, height, depth), this.material(color, opacity));
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  }

  buildVampire() {
    const group = new THREE.Group();
    const coat = 0x16121b;

    this.part(group, 0.46, 0.8, 0.3, coat, 0, 1.32, 0);
    this.part(group, 0.66, 1.2, 0.06, 0x330f16, 0, 1.22, -0.2);
    this.part(group, 0.5, 0.12, 0.3, 0x8c1f2d, 0, 1.72, 0);
    this.part(group, 0.3, 0.32, 0.28, 0xe8e2dc, 0, 1.9, 0);
    this.part(group, 0.32, 0.14, 0.3, 0x1a1016, 0, 2.06, 0);

    for (const x of [-0.07, 0.07]) {
      this.part(group, 0.06, 0.05, 0.04, 0xd22b3a, x, 1.94, 0.15);
      this.part(group, 0.03, 0.06, 0.03, 0xf5f2ea, x, 1.8, 0.15);
    }

    const legs = [];
    for (const x of [-0.12, 0.12]) {
      legs.push(this.part(group, 0.13, 0.85, 0.15, coat, x, 0.42, 0));
    }

    const arms = [];
    for (const x of [-0.29, 0.29]) {
      arms.push(this.part(group, 0.1, 0.75, 0.1, coat, x, 1.35, 0));
    }

    return { group, legs, arms };
  }

  buildGhost() {
    const group = new THREE.Group();
    const sheet = 0xdfe8ea;

    this.part(group, 0.66, 0.86, 0.5, sheet, 0, 0.35, 0, 0.62);
    this.part(group, 0.5, 0.5, 0.46, sheet, 0, 0.95, 0, 0.7);
    this.part(group, 0.5, 0.32, 0.4, sheet, 0, -0.12, 0, 0.52);
    this.part(group, 0.2, 0.22, 0.2, sheet, -0.14, -0.34, 0, 0.36);
    this.part(group, 0.2, 0.22, 0.2, sheet, 0.14, -0.3, 0, 0.36);

    for (const x of [-0.12, 0.12]) {
      this.part(group, 0.1, 0.12, 0.05, 0x0a0d0e, x, 0.98, 0.24, 0.85);
    }
    this.part(group, 0.12, 0.06, 0.04, 0x0a0d0e, 0, 0.85, 0.24, 0.85);

    const arms = [];
    for (const x of [-0.36, 0.36]) {
      arms.push(this.part(group, 0.12, 0.44, 0.12, sheet, x, 0.5, 0, 0.55));
    }

    return { group, legs: [], arms };
  }

  buildWerewolf() {
    const group = new THREE.Group();
    const fur = 0x4a382a;
    const furDark = 0x33261c;
    const furLight = 0x6b5544;

    const torso = this.part(group, 0.66, 0.66, 0.56, fur, 0, 1.06, 0);
    torso.rotation.x = 0.28;
    this.part(group, 0.8, 0.3, 0.6, furDark, 0, 1.3, 0.02);
    this.part(group, 0.4, 0.36, 0.42, fur, 0, 1.4, 0.34);
    this.part(group, 0.2, 0.16, 0.24, furLight, 0, 1.34, 0.6);
    this.part(group, 0.1, 0.16, 0.06, furDark, -0.13, 1.6, 0.3);
    this.part(group, 0.1, 0.16, 0.06, furDark, 0.13, 1.6, 0.3);

    for (const x of [-0.09, 0.09]) {
      this.part(group, 0.07, 0.05, 0.04, 0xe6c34a, x, 1.44, 0.56);
      this.part(group, 0.03, 0.05, 0.03, 0xf6f2e6, x, 1.28, 0.6);
    }

    const arms = [];
    for (const x of [-0.4, 0.4]) {
      arms.push(this.part(group, 0.16, 0.85, 0.16, fur, x, 0.92, 0.05));
      this.part(group, 0.1, 0.08, 0.14, 0xf6f2e6, x, 0.52, 0.13);
    }

    const legs = [];
    for (const x of [-0.18, 0.18]) {
      legs.push(this.part(group, 0.2, 0.6, 0.24, fur, x, 0.3, 0.02));
    }

    const tail = this.part(group, 0.12, 0.5, 0.12, furDark, 0, 0.85, -0.4);
    tail.rotation.x = 0.7;

    return { group, legs, arms };
  }

  buildChicken() {
    const group = new THREE.Group();
    const feather = 0xf2f0e6;
    const beak = 0xf0a43a;
    const wattle = 0xd24040;
    const feet = 0xd08a3a;

    this.part(group, 0.5, 0.42, 0.6, feather, 0, 0.35, 0);
    this.part(group, 0.3, 0.3, 0.3, feather, 0, 0.63, 0.34);
    this.part(group, 0.1, 0.08, 0.14, beak, 0, 0.6, 0.52);
    this.part(group, 0.07, 0.12, 0.06, wattle, 0, 0.5, 0.5);
    this.part(group, 0.06, 0.1, 0.3, feather, 0.28, 0.38, 0);
    this.part(group, 0.06, 0.1, 0.3, feather, -0.28, 0.38, 0);

    const legs = [];
    for (const x of [-0.14, 0.14]) {
      legs.push(this.part(group, 0.08, 0.28, 0.08, feet, x, 0.14, 0));
    }

    return { group, legs, arms: [] };
  }

  build(type) {
    if (type.name === 'vampire') return this.buildVampire();
    if (type.name === 'ghost') return this.buildGhost();
    if (type.name === 'chicken') return this.buildChicken();
    return this.buildWerewolf();
  }

  spawnNear(origin, type = null) {
    if (this.list.length >= this.max) return null;

    for (let attempt = 0; attempt < 14; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      const distance = 11 + Math.random() * 18;
      const x = Math.floor(origin.x + Math.cos(angle) * distance);
      const z = Math.floor(origin.z + Math.sin(angle) * distance);
      const top = this.world.highestSolid(x, z);
      if (top < 1 || top >= WORLD_HEIGHT - 4) continue;
      if (top <= SEA_LEVEL) continue;

      const ground = this.world.getBlock(x, top, z);
      if (ground !== BLOCK.GRASS && ground !== BLOCK.SAND && ground !== BLOCK.DIRT) continue;
      if (this.world.getBlock(x, top + 1, z) !== BLOCK.AIR) continue;

      const mobType = type || TYPES[Math.floor(Math.random() * TYPES.length)];
      const { group, legs, arms } = this.build(mobType);
      const y = mobType.kind === 'ghost' ? top + 1 + 1.05 : top + 1;
      group.position.set(x + 0.5, y, z + 0.5);

      const dir = Math.random() * Math.PI * 2;
      group.rotation.y = dir;
      this.scene.add(group);

      const mob = {
        type: mobType,
        kind: mobType.kind,
        group,
        legs,
        arms,
        baseSpeed: mobType.speed,
        dir,
        speed: 0,
        timer: Math.random() * 2,
        velocityY: 0,
        onGround: mobType.kind !== 'ghost',
        flee: 0,
        scratchTimer: 1 + Math.random() * 2,
        walkTime: 0,
        lifeTime: 0,
      };

      this.list.push(mob);
      return mob;
    }
    return null;
  }

  countKind(kind) {
    let count = 0;
    for (const mob of this.list) if (mob.kind === kind) count++;
    return count;
  }

  kill(mob) {
    this.scene.remove(mob.group);
    const index = this.list.indexOf(mob);
    if (index >= 0) this.list.splice(index, 1);
  }

  // A sword drives a creature off: it turns and runs for a few seconds, far
  // enough to be out of reach rather than only startled.
  drive(mob, player) {
    mob.flee = 4;
    mob.timer = 4;
    mob.dir = Math.atan2(
      mob.group.position.x - player.position.x,
      mob.group.position.z - player.position.z
    );
    mob.speed = mob.baseSpeed * 2;
    if (mob.kind !== 'ghost' && mob.onGround) mob.velocityY = 5;
    if (this.onGrunt) this.onGrunt(mob);
  }

  startle(mob) {
    mob.flee = mob.kind === 'ghost' ? 2.2 : 2.6;
    mob.timer = 0.5;
    if (mob.kind !== 'ghost' && mob.onGround) mob.velocityY = 4.5;
    if (this.onGrunt) this.onGrunt(mob);
  }

  // Sending the night away: every creature drifts off, and the hills stay
  // empty for a little while afterwards.
  clear() {
    for (const mob of this.list) this.scene.remove(mob.group);
    this.list = [];
    this.spawnTimer = 26;
  }

  // Each kind decides where to go on its own: the vampire keeps its distance,
  // the werewolf chases, the ghost drifts.
  steer(mob, distance, towardX, towardZ) {
    if (mob.flee > 0) {
      mob.dir = Math.atan2(-towardX, -towardZ);
      mob.speed = mob.baseSpeed * 2;
      return;
    }

    if (mob.kind === 'prowler') {
      if (distance < 2.8) {
        mob.speed = 0;
        mob.dir = Math.atan2(towardX, towardZ);
        return;
      }
      if (distance < 18) {
        mob.dir = Math.atan2(towardX, towardZ);
        mob.speed = mob.baseSpeed * (1.3 + (1 - distance / 18) * 1.1);
        return;
      }
    }

    if (mob.kind === 'walker' && distance < 16) {
      mob.dir = Math.atan2(towardX, towardZ);
      mob.speed = distance > 4.5 ? mob.baseSpeed : 0;
      return;
    }

    if (mob.kind === 'ghost' && distance < 12) {
      mob.dir = Math.atan2(towardX, towardZ);
      mob.speed = mob.baseSpeed;
      return;
    }

    if (mob.timer <= 0) {
      mob.timer = 2 + Math.random() * 3;
      if (Math.random() < 0.3) {
        mob.speed = 0;
      } else {
        mob.dir = Math.random() * Math.PI * 2;
        mob.speed = mob.baseSpeed * (0.6 + Math.random() * 0.6);
      }
    }
  }

  update(dt, player, night = 0, storm = false) {
    const dark = Math.max(0, Math.min(1, night));

    // Daylight sends them away: what came out in the dark drifts off as the sun
    // climbs, and the hills are left with nothing but the chickens by day.
    if (dark < 0.2 && !storm) {
      for (let i = this.list.length - 1; i >= 0; i--) {
        if (this.list[i].kind === 'chicken') continue;
        this.scene.remove(this.list[i].group);
        this.list.splice(i, 1);
      }
    }

    // Only in the dark: the sun keeps the night creatures away, and only a
    // storm, whose thunder calls them out, brings one by day.
    if (dark > 0.35 || storm) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        // Creatures are rare at dusk and come out properly at midnight: a new
        // one every forty seconds at dusk against every eight in the dark.
        this.spawnTimer = 8 + (1 - dark) * 32;
        this.spawnNear(player.position);
      }
    } else {
      this.spawnTimer = Math.max(this.spawnTimer, 6);
    }

    // Chickens are daytime animals and come by more often than the night
    // creatures do in the sun.
    if (night < 0.5) {
      this.chickenTimer -= dt;
      if (this.chickenTimer <= 0) {
        this.chickenTimer = 14;
        if (this.countKind('chicken') < 4) this.spawnNear(player.position, CHICKEN);
      }
    }

    for (let i = this.list.length - 1; i >= 0; i--) {
      const mob = this.list[i];
      const position = mob.group.position;
      mob.lifeTime += dt;

      if (position.distanceToSquared(player.position) > 70 * 70) {
        this.scene.remove(mob.group);
        this.list.splice(i, 1);
        continue;
      }

      const dx = player.position.x - position.x;
      const dz = player.position.z - position.z;
      const distance = Math.max(0.001, Math.hypot(dx, dz));
      const towardX = dx / distance;
      const towardZ = dz / distance;

      if (mob.flee > 0) mob.flee -= dt;
      mob.timer -= dt;

      if (mob.kind === 'prowler' && distance < 3 && mob.scratchTimer <= 0) {
        mob.scratchTimer = 3.2;
        mob.flee = 0.7;
        if (this.onScratch) this.onScratch(player, mob);
      }
      mob.scratchTimer -= dt;

      this.steer(mob, distance, towardX, towardZ);

      const moveX = Math.sin(mob.dir) * mob.speed * dt;
      const moveZ = Math.cos(mob.dir) * mob.speed * dt;

      if (mob.kind === 'ghost') {
        // No walls for a ghost: it drifts straight through the world and keeps
        // a little air under it.
        position.x += moveX;
        position.z += moveZ;
        const ground = this.world.highestSolid(Math.floor(position.x), Math.floor(position.z)) + 1;
        const targetY = ground + 1.05 + Math.sin(mob.lifeTime * 1.6) * 0.22;
        position.y += (targetY - position.y) * Math.min(1, dt * 2.2);
        mob.onGround = false;
      } else {
        const bodyY = Math.floor(position.y + 0.8);

        if (moveX !== 0) {
          const nextX = position.x + moveX;
          if (!blocksMob(this.world.getBlock(Math.floor(nextX), bodyY, Math.floor(position.z)))) {
            position.x = nextX;
          } else {
            mob.dir += Math.PI * 0.6;
            mob.timer = 0.4;
            if (mob.onGround) mob.velocityY = 6.2;
          }
        }

        if (moveZ !== 0) {
          const nextZ = position.z + moveZ;
          if (!blocksMob(this.world.getBlock(Math.floor(position.x), bodyY, Math.floor(nextZ)))) {
            position.z = nextZ;
          } else {
            mob.dir += Math.PI * 0.6;
            mob.timer = 0.4;
            if (mob.onGround) mob.velocityY = 6.2;
          }
        }

        mob.velocityY = Math.max(-30, mob.velocityY - 26 * dt);
        position.y += mob.velocityY * dt;

        const ground = this.world.groundBelow(position.x, position.y, position.z);
        if (position.y <= ground) {
          position.y = ground;
          mob.velocityY = 0;
          mob.onGround = true;
        } else {
          mob.onGround = false;
        }
      }

      // Keep out of the player's face: no creature stands inside the camera,
      // where its body would fill the screen instead of the ground.
      const awayX = position.x - player.position.x;
      const awayZ = position.z - player.position.z;
      const spacing = mob.kind === 'ghost' ? 3.2 : 2.8;
      const apart = Math.hypot(awayX, awayZ);
      if (apart > 0.001 && apart < spacing) {
        const pushX = position.x + (awayX / apart) * (spacing - apart);
        const pushZ = position.z + (awayZ / apart) * (spacing - apart);
        const pushY = Math.floor(position.y + 0.8);
        if (!isSolid(this.world.getBlock(Math.floor(pushX), pushY, Math.floor(pushZ)))) {
          position.x = pushX;
          position.z = pushZ;
        }
      }

      if (mob.speed > 0.02) mob.walkTime += dt * mob.speed * 2.4;
      const swing = mob.speed > 0.02 ? Math.sin(mob.walkTime * 4) : 0;

      if (mob.legs.length === 2) {
        mob.legs[0].rotation.x = swing * 0.5;
        mob.legs[1].rotation.x = -swing * 0.5;
      }

      if (mob.arms.length === 2) {
        if (mob.kind === 'ghost') {
          mob.arms[0].rotation.x = Math.sin(mob.lifeTime * 1.5) * 0.35;
          mob.arms[1].rotation.x = -Math.sin(mob.lifeTime * 1.5) * 0.35;
        } else {
          mob.arms[0].rotation.x = swing * 0.35;
          mob.arms[1].rotation.x = -swing * 0.35;
        }
      }

      mob.group.rotation.y = mob.dir;
    }
  }

  // The nearest creature under the crosshair, for a tap that brushes past it.
  pick(origin, direction, maxDistance = 4.5) {
    let best = null;

    for (const mob of this.list) {
      const centerX = mob.group.position.x - origin.x;
      const centerY = mob.group.position.y + mob.type.height * 0.5 - origin.y;
      const centerZ = mob.group.position.z - origin.z;

      const along = centerX * direction.x + centerY * direction.y + centerZ * direction.z;
      if (along < 0 || along > maxDistance) continue;

      const perpX = centerX - direction.x * along;
      const perpY = centerY - direction.y * along;
      const perpZ = centerZ - direction.z * along;
      const perp = Math.sqrt(perpX * perpX + perpY * perpY + perpZ * perpZ);
      if (perp > mob.type.height * 0.65) continue;

      if (!best || along < best.distance) best = { mob, distance: along };
    }

    return best;
  }
}
