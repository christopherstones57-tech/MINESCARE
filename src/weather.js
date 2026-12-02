// Weather rolling over the day: a shower that builds, patters down around the
// player, darkens the ground it wets and clears again a few minutes later. Now
// and then the thunder rolls, and at night its lightning flashes the screen.
//
// Three has no particles and no weather, so the rain is one Points cloud of
// drops moved every frame around the camera.

import * as THREE from 'three';

const DROP_COUNT = 900;
const BOX = 18;      // how far to either side of the player the rain falls
const TOP = 9;       // how far above the player a drop appears
const BOTTOM = 8;     // how far below the player a drop is sent to the top
const MIN_SPEED = 12;
const MAX_SPEED = 20;

export class Weather {
  constructor(scene, audio = null) {
    this.scene = scene;
    this.audio = audio;
    this.rainLevel = 0;   // how hard it is falling right now, 0 to 1
    this.target = 0;      // where it is heading, 0 to 1
    this.wetness = 0;     // how soaked the ground is, 0 to 1
    this.timer = 20 + Math.random() * 40;
    this.thunderTimer = 4 + Math.random() * 8;
    this.flash = 0;       // the lightning still lighting the sky, 0 to 1
    this.announce = false;
    this.onChange = null; // told 'raining' as a shower comes and goes
    this.onFlash = null;  // told when the lightning strikes

    this.speeds = new Float32Array(DROP_COUNT);
    this.positions = new Float32Array(DROP_COUNT * 3);
    for (let i = 0; i < DROP_COUNT; i++) {
      const base = i * 3;
      this.positions[base] = (Math.random() * 2 - 1) * BOX;
      this.positions[base + 1] = Math.random() * (TOP + BOTTOM) - BOTTOM;
      this.positions[base + 2] = (Math.random() * 2 - 1) * BOX;
      this.speeds[i] = MIN_SPEED + Math.random() * (MAX_SPEED - MIN_SPEED);
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));

    this.baseColor = new THREE.Color(0xb3cfe8);
    this.material = new THREE.PointsMaterial({
      color: this.baseColor.clone(),
      size: 0.1,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      sizeAttenuation: true,
      fog: true,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    // The drops are moved in place, so the box they started in means nothing.
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.scene.add(this.points);
  }

  // True while a shower is heavy enough for the thunder to roll: a storm is
  // what calls the night creatures out while the sun is still up.
  get storm() {
    return this.rainLevel > 0.35;
  }

  // `night` is the day-and-night cycle's own 0 to 1, so the thunder knows to
  // light the screen when it is dark, and `muffled` quietens the patter for a
  // player standing inside a safe house.
  update(dt, camera, night = 0, muffled = false) {
    this.timer -= dt;
    if (this.timer <= 0) {
      const raining = this.target <= 0.5;
      this.target = raining ? 0.65 + Math.random() * 0.35 : 0;
      // A shower holds for a minute or two, then the sky is clear as long.
      this.timer = raining ? 40 + Math.random() * 60 : 55 + Math.random() * 80;
      this.announce = true;
    }

    if (this.announce) {
      this.announce = false;
      if (this.onChange) this.onChange(this.target > 0.5);
    }

    // Rain arrives and clears over a few seconds, never in one jump.
    this.rainLevel += (this.target - this.rainLevel) * Math.min(1, dt * 0.12);
    if (this.rainLevel < 0.001) this.rainLevel = 0;

    // The ground darkens while it is wet and dries off slowly once it stops.
    const soaking = this.target > this.rainLevel ? 0.09 : 0.02;
    this.wetness += (this.rainLevel - this.wetness) * Math.min(1, dt * soaking);
    if (this.wetness < 0.001) this.wetness = 0;

    this.updateDrops(dt, camera, night);

    // Thunder rolls only in a real shower, and the lightning flashes the
    // screen only at night.
    if (this.rainLevel > 0.35) {
      this.thunderTimer -= dt;
      if (this.thunderTimer <= 0) {
        this.thunderTimer = 7 + Math.random() * 16;
        this.flash = 1;
        if (this.audio) this.audio.thunder();
        if (this.onFlash) this.onFlash(night);
      }
    } else {
      this.thunderTimer = Math.max(this.thunderTimer, 5);
    }
    this.flash = Math.max(0, this.flash - dt * 3.4);

    if (this.audio) this.audio.updateRain(this.rainLevel * (muffled ? 0.3 : 1));
  }

  updateDrops(dt, camera, night) {
    this.points.visible = this.rainLevel > 0.02;
    if (!this.points.visible) return;

    this.material.opacity = 0.5 * Math.min(1, this.rainLevel * 1.4);
    this.material.color.copy(this.baseColor).multiplyScalar(0.4 + (1 - night) * 0.6);

    const drops = this.positions;
    const camX = camera.position.x;
    const camY = camera.position.y;
    const camZ = camera.position.z;
    const span = BOX * 2;

    for (let i = 0; i < DROP_COUNT; i++) {
      const base = i * 3;
      drops[base + 1] -= this.speeds[i] * dt;

      // A drop that reaches the ground, or is left behind by a lift, goes back
      // up into the cloud above the player.
      if (drops[base + 1] < camY - BOTTOM || drops[base + 1] > camY + TOP) {
        drops[base + 1] = camY + TOP - Math.random() * 3;
      }

      // The curtain of rain travels with the player, so no drop is ever left
      // falling miles behind them.
      if (drops[base] < camX - BOX) drops[base] += span;
      else if (drops[base] > camX + BOX) drops[base] -= span;
      if (drops[base + 2] < camZ - BOX) drops[base + 2] += span;
      else if (drops[base + 2] > camZ + BOX) drops[base + 2] -= span;
    }

    this.geometry.attributes.position.needsUpdate = true;
  }

  dispose() {
    this.scene.remove(this.points);
    this.geometry.dispose();
    this.material.dispose();
    if (this.audio) this.audio.updateRain(0);
  }
}
