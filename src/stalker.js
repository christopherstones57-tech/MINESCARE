// The thing in the fog.
//
// It arrives somewhere out of sight, walks towards the player with heavy steps
// that get louder and louder as it closes in, and if it reaches exactly where
// the player is, the game jumps out of its skin. A closed room with a roof and
// walls makes it lose the scent and wander off.
//
// No model can be generated, so it is built from boxes: a gaunt, too tall figure
// with long thin limbs and a pale face with hollow eyes.

import * as THREE from 'three';
import { haptic } from './haptics.js';
import { SEA_LEVEL } from './world.js';

const TOUCH_DISTANCE = 1.5;
const SCARE_HEIGHT = 2.55;

export class Stalker {
  constructor(scene, world, audio) {
    this.scene = scene;
    this.world = world;
    this.audio = audio;

    this.group = new THREE.Group();
    this.buildModel();
    this.group.visible = false;
    this.scene.add(this.group);

    this.position = this.group.position;
    this.direction = new THREE.Vector3();

    this.active = false;
    this.scaring = false;
    this.timer = 48 + Math.random() * 26;
    this.stepTimer = 0;
    this.heartTimer = 0;
    this.walkTime = 0;
    this.distance = 999;
    this.proximity = 0;
    this.lostTimer = 0;
    this.look = new THREE.Vector3();
  }

  buildModel() {
    const cloth = new THREE.MeshLambertMaterial({ color: 0x1b1722 });
    const skin = new THREE.MeshLambertMaterial({ color: 0xb6aea2 });
    const hollow = new THREE.MeshLambertMaterial({ color: 0x050407 });
    const limb = 0.115;

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.95, 0.3), cloth);
    torso.position.set(0, 1.52, 0);
    this.group.add(torso);

    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.2, 0.36), cloth);
    skirt.position.set(0, 1.04, 0);
    this.group.add(skirt);

    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.2, 0.12), skin);
    neck.position.set(0, 1.99, 0);
    this.group.add(neck);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.32), skin);
    head.position.set(0, 2.3, 0.02);
    this.group.add(head);

    for (const x of [-0.09, 0.09]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.1, 0.04), hollow);
      eye.position.set(x, 2.34, 0.19);
      this.group.add(eye);
    }

    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.055, 0.04), hollow);
    mouth.position.set(0, 2.18, 0.19);
    this.group.add(mouth);

    this.arms = [];
    for (const x of [-0.33, 0.33]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(limb, 1.3, limb), skin);
      arm.position.set(x, 1.37, 0);
      this.group.add(arm);
      this.arms.push(arm);
    }

    this.legs = [];
    for (const x of [-0.15, 0.15]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(limb, 1.04, limb), skin);
      leg.position.set(x, 0.52, 0);
      this.group.add(leg);
      this.legs.push(leg);
    }

    this.group.scale.setScalar(SCARE_HEIGHT / 2.51);
  }

  appear(origin) {
    const angle = Math.random() * Math.PI * 2;
    const distance = 30 + Math.random() * 16;
    const x = origin.x + Math.cos(angle) * distance;
    const z = origin.z + Math.sin(angle) * distance;
    const ground = this.world.highestSolid(Math.floor(x), Math.floor(z)) + 1;
    const y = ground > SEA_LEVEL ? ground : SEA_LEVEL + 1;

    this.position.set(x, y, z);
    this.group.visible = true;
    this.group.scale.setScalar(SCARE_HEIGHT / 2.51);
    this.group.rotation.set(0, Math.random() * Math.PI * 2, 0);
    this.active = true;
    this.scaring = false;
    this.lostTimer = 0;
    this.stepTimer = 1.3;
    this.heartTimer = 1;
    this.walkTime = 0;
    this.distance = distance;
    this.proximity = 0;
    this.audio.startDrone();
  }

  vanish() {
    this.group.visible = false;
    this.active = false;
    this.scaring = false;
    this.timer = 48 + Math.random() * 30;
    this.proximity = 0;
    this.distance = 999;
    this.audio.stopDrone();
  }

  update(dt, target, yaw, sheltered, night = 0) {
    if (this.scaring) return;

    if (!this.active) {
      this.timer -= dt;
      if (this.timer <= 0 && !sheltered) this.appear(target);
      return;
    }

    const dx = target.x - this.position.x;
    const dz = target.z - this.position.z;
    const distance = Math.max(0.001, Math.hypot(dx, dz));
    this.direction.set(dx / distance, 0, dz / distance);
    this.distance = distance;
    this.proximity = sheltered ? 0 : Math.max(0, Math.min(1, 1 - distance / 30));

    if (sheltered) {
      // It cannot get in: it paws at the walls, then loses interest.
      this.lostTimer += dt;
      this.position.x -= this.direction.x * 2.6 * dt;
      this.position.z -= this.direction.z * 2.6 * dt;
      if (this.lostTimer > 4.5) {
        this.vanish();
        return;
      }
    } else {
      this.lostTimer = 0;
      // It creeps in slowly: from where it starts it needs some twenty seconds
      // to reach a player who stands still, so there is time to run, build or
      // finish what you were digging. A walking player still outpaces it.
      const speed = (1.6 + this.proximity * 1.3) * (1 + night * 0.4);
      this.position.x += this.direction.x * speed * dt;
      this.position.z += this.direction.z * speed * dt;
    }

    if (!sheltered && distance > 70) {
      this.vanish();
      return;
    }

    let ground = this.world.highestSolid(Math.floor(this.position.x), Math.floor(this.position.z)) + 1;
    if (ground <= SEA_LEVEL) ground = SEA_LEVEL + 1;
    this.position.y += (ground - this.position.y) * Math.min(1, dt * 5);

    this.group.rotation.y = Math.atan2(this.direction.x, this.direction.z);

    const pace = sheltered ? 1.2 : 1.4 + this.proximity * 2.4;
    this.walkTime += dt * pace;
    const swing = Math.sin(this.walkTime * 3);
    this.arms[0].rotation.x = swing * 0.5;
    this.arms[1].rotation.x = -swing * 0.5;
    this.legs[0].rotation.x = swing * 0.7;
    this.legs[1].rotation.x = -swing * 0.7;

    // Footsteps that get louder and louder.
    this.stepTimer -= dt;
    if (this.stepTimer <= 0) {
      this.stepTimer = (sheltered ? 1.9 : 0.95 - this.proximity * 0.25) * (0.85 + Math.random() * 0.3);
      const pan = (this.direction.x * Math.cos(yaw) - this.direction.z * Math.sin(yaw)) * 0.8;
      const loudness = sheltered ? 0.14 : 0.05 + this.proximity * 0.95;
      this.audio.footstep(loudness, pan, sheltered);
      if (!sheltered && this.proximity > 0.18) {
        haptic(this.proximity > 0.7 ? 'footstep-loud' : this.proximity > 0.4 ? 'footstep-mid' : 'footstep-soft');
      }
    }

    if (!sheltered && this.proximity > 0.35) {
      this.heartTimer -= dt;
      if (this.heartTimer <= 0) {
        this.heartTimer = 1 - this.proximity * 0.55;
        this.audio.heartbeat(this.proximity);
      }
    }
  }

  // It has reached the player: the jump scare.
  beginScare(camera) {
    this.scaring = true;
    this.active = true;
    const forward = this.look;
    camera.getWorldDirection(forward);

    this.position.set(
      camera.position.x + forward.x * 1.9,
      camera.position.y - 1.3 + forward.y * 1.9,
      camera.position.z + forward.z * 1.9
    );
    this.group.position.copy(this.position);
    this.group.visible = true;
    this.group.scale.setScalar((SCARE_HEIGHT / 2.51) * 1.05);
    this.group.rotation.set(0, Math.atan2(
      camera.position.x - this.position.x,
      camera.position.z - this.position.z
    ), 0);

    // arms up, reaching for the camera
    this.arms[0].rotation.x = -1.5;
    this.arms[1].rotation.x = -1.5;
    this.legs[0].rotation.x = 0.2;
    this.legs[1].rotation.x = -0.2;

    this.audio.stopDrone();
  }

  holdScare(camera) {
    const forward = this.look;
    camera.getWorldDirection(forward);
    this.group.position.set(
      camera.position.x + forward.x * 1.9,
      camera.position.y - 1.3 + forward.y * 1.9,
      camera.position.z + forward.z * 1.9
    );
    this.group.rotation.y = Math.atan2(
      camera.position.x - this.group.position.x,
      camera.position.z - this.group.position.z
    );
  }

  endScare() {
    this.group.visible = false;
    this.active = false;
    this.scaring = false;
    this.timer = 58 + Math.random() * 32;
    this.proximity = 0;
    this.distance = 999;
    this.audio.stopDrone();
  }
}
