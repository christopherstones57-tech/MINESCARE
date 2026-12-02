// The world itself: digging, building, crafting, animals, and the thing in the
// fog. Every control is both a touch control and a key, and every readout is a
// DOM element over the canvas, because Three has no text and no hit-testing.

import * as THREE from 'three';
import { Scene } from '../scene.js';
import { addButton, addText } from '../hud.js';
import { registerIcons } from '../icons.js';
import { haptic } from '../haptics.js';
import { buildAtlas } from '../textures.js';
import { World, WORLD_HEIGHT, SEA_LEVEL } from '../world.js';
import { Player } from '../player.js';
import { Mobs } from '../mobs.js';
import { Stalker } from '../stalker.js';
import { AudioEngine } from '../audio.js';
import { Inventory, ITEMS, RECIPES, HOTBAR } from '../items.js';
import { BLOCK, blockId, BLOCK_INFO, isSolid, encloses } from '../blocks.js';
import { Machines } from '../machines.js';
import { Torches } from '../torches.js';
import { Doors } from '../doors.js';
import { Beds } from '../beds.js';
import { Lifts } from '../lifts.js';
import { Chests } from '../chests.js';
import { Furnaces, smelts } from '../furnaces.js';
import { Sand } from '../sand.js';
import { Saplings } from '../saplings.js';
import { Weather } from '../weather.js';
import { writeSave } from '../save.js';
import { BootScene } from './BootScene.js';

const MACHINE_BLOCKS = new Set([
  BLOCK.CABLE,
  BLOCK.POWER,
  BLOCK.PISTON,
  BLOCK.BOUNCY,
  BLOCK.LAMP_OFF,
]);

// A typed seed becomes a number: digits are used as they are, words are hashed,
// and an empty box rolls a short seed the player can write down and reuse.
function parseSeed(text) {
  const trimmed = text.trim();

  if (trimmed === '') {
    const number = Math.floor(Math.random() * 900000) + 1000;
    return { number, label: String(number) };
  }

  const asNumber = Number(trimmed);
  if (Number.isFinite(asNumber)) {
    return { number: Math.floor(Math.abs(asNumber)) >>> 0, label: trimmed };
  }

  let hash = 2166136261;
  for (let i = 0; i < trimmed.length; i++) {
    hash ^= trimmed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return { number: (hash >>> 0) || 1, label: trimmed };
}

// A smooth 0 to 1 ramp between two edges, for the dusk and the dawn.
function smoothstep(edge0, edge1, value) {
  const x = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return x * x * (3 - 2 * x);
}

export class GameScene extends Scene {
  constructor(game, seedText = '', saveData = null) {
    super(game);
    this.seedText = seedText;
    this.saveData = saveData;
  }

  create() {
    registerIcons(['arrow-up', 'arrow-left', 'arrow-right', 'box', 'backpack', 'shield-check', 'hand', 'hammer', 'map', 'x']);

    const camera = this.game.camera;
    camera.rotation.order = 'YXZ';
    camera.fov = 74;
    camera.near = 0.1;
    camera.far = 420;
    camera.rotation.set(0, 0, 0);
    camera.updateProjectionMatrix();

    this.daySky = new THREE.Color(0x9fd0f2);
    this.nightSky = new THREE.Color(0x070a16);
    this.darkSky = new THREE.Color(0x150a16);
    this.rainSky = new THREE.Color(0x66717f);
    this.flashSky = new THREE.Color(0xd8e6ff);
    this.skyColor = new THREE.Color();
    this.root.background = this.daySky.clone();
    this.root.fog = new THREE.Fog(this.daySky.getHex(), 30, 60);

    this.ambientLight = new THREE.AmbientLight(0xffffff, 1.15);
    this.root.add(this.ambientLight);
    this.sunLight = new THREE.DirectionalLight(0xffffff, 2.1);
    this.sunLight.position.set(40, 70, 20);
    this.root.add(this.sunLight);

    this.atlas = buildAtlas();
    if (this.saveData && Number.isFinite(this.saveData.seedNumber)) {
      this.seed = {
        number: this.saveData.seedNumber >>> 0,
        label: typeof this.saveData.seedLabel === 'string'
          ? this.saveData.seedLabel
          : String(this.saveData.seedNumber),
      };
    } else {
      this.seed = parseSeed(this.seedText);
    }
    this.world = new World(this.root, this.atlas, this.seed.number);
    this.sand = new Sand(this.world);
    this.player = new Player(this.world);
    this.inventory = new Inventory();
    if (this.saveData) this.inventory.restore(this.saveData.inventory);
    this.audio = new AudioEngine();
    this.audio.unlock();
    this.machines = new Machines(this.root, this.world);
    this.torches = new Torches(this.root);
    this.doors = new Doors(this.root, this.world);
    this.beds = new Beds(this.root);
    this.lifts = new Lifts(this.root);
    this.chests = new Chests();
    this.furnaces = new Furnaces();
    this.saplings = new Saplings(this.root, this.world);
    this.weather = new Weather(this.root, this.audio);
    this.weather.onChange = (raining) => {
      this.toast(raining ? 'Rain rolls over the hills' : 'The rain passes');
      haptic('tick');
    };
    this.weather.onFlash = () => haptic('thunder');
    this.mobs = new Mobs(this.root, this.world, {
      onScratch: (player, mob) => {
        const dx = player.position.x - mob.group.position.x;
        const dz = player.position.z - mob.group.position.z;
        const length = Math.max(0.001, Math.hypot(dx, dz));
        player.velocity.x = (dx / length) * 8.5;
        player.velocity.z = (dz / length) * 8.5;
        player.velocity.y = 4.2;
        player.onGround = false;
        this.audio.grunt();
        haptic('impact');
        this.damage(3);
        this.toast('The werewolf swipes at you');
      },
      onGrunt: () => this.audio.grunt(),
    });
    this.stalker = new Stalker(this.root, this.world, this.audio);

    if (this.saveData) this.restoreWorld();

    this.spawn = this.findSpawn();
    this.player.position.copy(this.spawn);
    this.settleSpawn();
    this.spawn.copy(this.player.position);
    this.player.yaw = Math.random() * Math.PI * 2;
    this.world.update(this.player.position, 30);
    this.plantStarterTrees();

    this.hotbar = HOTBAR.slice();
    this.selected = 0;
    if (this.saveData) {
      if (Array.isArray(this.saveData.hotbar)) {
        for (let index = 0; index < this.hotbar.length; index++) {
          const item = this.saveData.hotbar[index];
          if (typeof item === 'string' && ITEMS[item]) this.hotbar[index] = item;
        }
      }
      if (Number.isFinite(this.saveData.selected)) {
        this.selected = Math.max(
          0,
          Math.min(this.hotbar.length - 1, Math.floor(this.saveData.selected))
        );
      }
    }
    this.seen = new Set();
    this.keys = new Set();
    this.jumpHeld = false;
    this.joyX = 0;
    this.joyY = 0;
    this.joyPointer = null;
    this.lookPointer = null;
    this.panelOpen = false;
    this.panelMode = 'bag';
    this.chestOpen = false;
    this.chestAt = null;
    this.furnaceOpen = false;
    this.furnaceAt = null;
    this.furnaceTimer = 0;
    this.craftTab = 'blocks';
    this.mode = 'dig';
    this.health = 20;
    this.hunger = 20;
    this.starveTimer = 2;
    this.lastHungerX = null;
    this.lastHungerZ = null;
    this.dead = false;
    this.hurtTime = 0;
    this.lavaTime = 0;
    this.glideTime = 0;
    this.glideDuration = 0.7;
    this.glideFrom = new THREE.Vector3();
    this.glideTo = new THREE.Vector3();
    this.mapOpen = false;
    this.explored = new Map();
    this.exploreTimer = 0;
    this.mapTimer = 0;
    this.lastBed = null;
    this.ready = false;
    this.sheltered = false;
    this.shelterTimer = 0;
    this.fov = 74;
    this.scareTime = 0;
    this.scareTotal = 2.6;
    this.respawned = false;
    this.lookDirection = new THREE.Vector3();
    this.dayLength = 240;
    this.timeOfDay = 0.04;
    this.night = 0;
    this.nightToast = false;
    this.sleepTime = 0;
    this.slept = false;
    this.savePending = false;
    this.saveTimer = 0;

    this.highlight = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.01, 1.01, 1.01)),
      new THREE.LineBasicMaterial({ color: 0x101418, transparent: true, opacity: 0.5 })
    );
    this.highlight.visible = false;
    this.root.add(this.highlight);

    this.buildHUD();
    this.bindInput();

    this.flushSave = () => {
      if (this.ready && this.savePending) {
        this.savePending = false;
        this.saveWorld();
      }
    };
    window.addEventListener('pagehide', this.flushSave);
    document.addEventListener('visibilitychange', this.flushSave);

    this.player.syncCamera(camera);
  }

  findSpawn() {
    for (let radius = 0; radius < 40; radius++) {
      const candidates = [];
      if (radius === 0) {
        candidates.push([0, 0]);
      } else {
        const count = radius < 6 ? 8 : 12;
        for (let i = 0; i < count; i++) {
          const angle = (i / count) * Math.PI * 2;
          candidates.push([
            Math.round(Math.cos(angle) * radius),
            Math.round(Math.sin(angle) * radius),
          ]);
        }
      }

      for (const [x, z] of candidates) {
        if (!this.isGoodSpawn(x, z)) continue;
        return new THREE.Vector3(x + 0.5, this.world.highestSolid(x, z) + 1, z + 0.5);
      }
    }

    // No dry land within reach, which is rare but possible on a seed of open
    // sea: raise a sand island well above the waterline, so no seed can ever
    // put the player into the water.
    const surface = SEA_LEVEL + 2;
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        this.world.setBlock(dx, surface, dz, BLOCK.SAND);
        this.world.setBlock(dx, surface - 1, dz, BLOCK.SAND);
        for (let dy = 1; dy <= 3; dy++) {
          this.world.setBlock(dx, surface + dy, dz, BLOCK.AIR);
        }
      }
    }
    this.world.update(new THREE.Vector3(0.5, surface + 4, 0.5), 60);
    return new THREE.Vector3(0.5, surface + 1, 0.5);
  }

  // A good spawn is real land a little above the waterline, on grass or sand,
  // below the bare stone peaks, and on a flat-ish patch: a needle of stone
  // leaves the camera in the fog with sky where the ground should be.
  isGoodSpawn(x, z) {
    const top = this.world.highestSolid(x, z);
    if (top < SEA_LEVEL + 2 || top > 24) return false;

    const ground = this.world.getBlock(x, top, z);
    if (ground !== BLOCK.GRASS && ground !== BLOCK.SAND) return false;
    if (this.world.getBlock(x, top + 1, z) !== BLOCK.AIR) return false;
    if (this.world.getBlock(x, top + 2, z) !== BLOCK.AIR) return false;

    let land = 0;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const neighbour = this.world.highestSolid(x + dx, z + dz);
      if (neighbour >= SEA_LEVEL + 1 && Math.abs(neighbour - top) <= 3) land++;
    }
    return land >= 3;
  }

  // Puts the player on top of the ground and out of anything solid, so no
  // spawn and no restored world can leave the camera inside the terrain.
  settleSpawn() {
    const p = this.player.position;
    const x = Math.floor(p.x);
    const z = Math.floor(p.z);

    let guard = 0;
    while (guard++ < WORLD_HEIGHT) {
      const head = Math.floor(p.y + 1.78);
      let blocked = false;
      for (let y = Math.max(0, Math.floor(p.y + 0.02)); y <= head; y++) {
        if (isSolid(this.world.getBlock(x, y, z))) {
          blocked = true;
          break;
        }
      }
      if (!blocked) break;
      p.y += 1;
    }

    let top = -1;
    for (let y = Math.floor(p.y) - 1; y >= 0; y--) {
      if (isSolid(this.world.getBlock(x, y, z))) {
        top = y;
        break;
      }
    }

    // No ground under the player at all (open sea or a hole in the world):
    // raise a patch of dirt, so they always stand on the ground instead of
    // falling into nothing with sky where the ground should be.
    if (top < 0) {
      const level = SEA_LEVEL + 2;
      for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
          this.world.setBlock(x + dx, level, z + dz, BLOCK.DIRT);
          this.world.setBlock(x + dx, level + 1, z + dz, BLOCK.AIR);
          this.world.setBlock(x + dx, level + 2, z + dz, BLOCK.AIR);
        }
      }
      this.world.update(new THREE.Vector3(x + 0.5, level + 3, z + 0.5), 40);
      top = level;
      p.x = x + 0.5;
      p.z = z + 0.5;
    }

    if (top >= 0 && p.y > top + 1.001) p.y = top + 1;
    if (top >= 0) {
      this.spawn.set(Math.floor(p.x) + 0.5, top + 1, Math.floor(p.z) + 0.5);
    }

    this.player.velocity.set(0, 0, 0);
    this.player.onGround = true;
  }

  // A starter tree or two beside the spawn, so a new world begins with wood:
  // punching a trunk with bare hands gives a log, and a log becomes planks in
  // the bag's hand crafting.
  plantStarterTrees() {
    const p = this.player.position;
    let logs = 0;
    for (let dx = -10; dx <= 10; dx += 2) {
      for (let dz = -10; dz <= 10; dz += 2) {
        const x = Math.floor(p.x) + dx;
        const z = Math.floor(p.z) + dz;
        const top = this.world.highestSolid(x, z);
        if (this.world.getBlock(x, top, z) === BLOCK.LOG) logs++;
      }
    }
    if (logs >= 3) return;

    let planted = 0;
    for (let radius = 2; radius <= 10 && planted < 2; radius++) {
      for (let i = 0; i < 10 && planted < 2; i++) {
        const angle = (i / 10) * Math.PI * 2 + radius * 0.7;
        const x = Math.floor(p.x) + Math.round(Math.cos(angle) * radius);
        const z = Math.floor(p.z) + Math.round(Math.sin(angle) * radius);
        const top = this.world.highestSolid(x, z);
        if (top < SEA_LEVEL + 1 || top > 26) continue;

        const ground = this.world.getBlock(x, top, z);
        if (ground !== BLOCK.GRASS && ground !== BLOCK.SAND) continue;

        let clear = true;
        for (let y = top + 1; y <= top + 5; y++) {
          if (isSolid(this.world.getBlock(x, y, z))) {
            clear = false;
            break;
          }
        }
        if (!clear) continue;

        for (let y = 1; y <= 3; y++) this.world.setBlock(x, top + y, z, BLOCK.LOG);
        for (let dx = -1; dx <= 1; dx++) {
          for (let dz = -1; dz <= 1; dz++) {
            if (dx === 0 && dz === 0) continue;
            this.world.setBlock(x + dx, top + 3, z + dz, BLOCK.LEAVES);
            if (Math.abs(dx) + Math.abs(dz) < 2) {
              this.world.setBlock(x + dx, top + 4, z + dz, BLOCK.LEAVES);
            }
          }
        }
        this.world.setBlock(x, top + 4, z, BLOCK.LEAVES);

        planted++;
      }
    }

    if (planted > 0) this.world.update(p, 40);
  }

  buildHUD() {
    const hud = document.getElementById('hud');
    this.hudElements = [];
    const add = (element) => {
      hud.appendChild(element);
      this.hudElements.push(element);
      return element;
    };

    const crosshair = document.createElement('div');
    crosshair.className = 'crosshair';
    crosshair.style.pointerEvents = 'none';
    crosshair.append(document.createElement('span'), document.createElement('span'));
    add(crosshair);

    // Ten pips, each worth two points of health.
    this.healthBar = document.createElement('div');
    this.healthBar.className = 'health';
    this.healthBar.style.pointerEvents = 'none';
    this.healthPips = [];
    for (let index = 0; index < 10; index++) {
      const pip = document.createElement('span');
      pip.className = 'pip';
      this.healthBar.appendChild(pip);
      this.healthPips.push(pip);
    }
    add(this.healthBar);

    // Ten pips of hunger, each worth two points, sitting under the health.
    this.hungerBar = document.createElement('div');
    this.hungerBar.className = 'hunger';
    this.hungerBar.style.pointerEvents = 'none';
    this.hungerPips = [];
    for (let index = 0; index < 10; index++) {
      const pip = document.createElement('span');
      pip.className = 'pip';
      this.hungerBar.appendChild(pip);
      this.hungerPips.push(pip);
    }
    add(this.hungerBar);

    this.safeBadge = document.createElement('div');
    this.safeBadge.className = 'status';
    this.safeBadge.style.pointerEvents = 'none';
    this.safeBadge.style.opacity = '0';
    const safeIcon = document.createElement('span');
    safeIcon.className = 'status-icon';
    const safeLabel = document.createElement('span');
    safeLabel.textContent = 'Safe house';
    this.safeBadge.append(safeIcon, safeLabel);
    add(this.safeBadge);

    this.vignette = add(document.createElement('div'));
    this.vignette.className = 'vignette';
    this.vignette.style.pointerEvents = 'none';

    this.flash = add(document.createElement('div'));
    this.flash.className = 'flash';
    this.flash.style.pointerEvents = 'none';

    // The lightning sits under the black of the sleep and the scare, so neither
    // is ever lit up by a flash left over from a shower.
    this.lightning = add(document.createElement('div'));
    this.lightning.className = 'lightning';
    this.lightning.style.pointerEvents = 'none';

    this.fade = add(document.createElement('div'));
    this.fade.className = 'fade';
    this.fade.style.pointerEvents = 'none';

    this.hint = addText('', {
      top: 'calc(env(safe-area-inset-top) + 54px)',
      left: '0',
      right: '0',
      textAlign: 'center',
      color: '#ffffff',
      fontSize: '13px',
      fontWeight: '700',
      textShadow: '0 1px 3px rgba(0, 0, 0, 0.8)',
      pointerEvents: 'none',
    });
    this.hudElements.push(this.hint);

    this.progress = addText('Building world…', {
      top: 'calc(env(safe-area-inset-top) + 16px)',
      left: '0',
      right: '0',
      textAlign: 'center',
      color: '#ffffff',
      fontSize: '14px',
      fontWeight: '800',
      textShadow: '0 1px 3px rgba(0, 0, 0, 0.8)',
      pointerEvents: 'none',
    });
    this.hudElements.push(this.progress);

    this.joy = document.createElement('div');
    this.joy.className = 'joy';
    this.joy.style.pointerEvents = 'auto';
    this.knob = document.createElement('div');
    this.knob.className = 'knob';
    this.joy.appendChild(this.knob);
    add(this.joy);

    this.hotbarBar = document.createElement('div');
    this.hotbarBar.className = 'hotbar';
    this.hotbarBar.style.pointerEvents = 'none';
    add(this.hotbarBar);

    this.slots = [];
    for (let index = 0; index < this.hotbar.length; index++) {
      const slot = document.createElement('button');
      slot.type = 'button';
      slot.className = 'slot';
      slot.style.pointerEvents = 'auto';
      const icon = document.createElement('img');
      icon.alt = '';
      const badge = document.createElement('span');
      badge.className = 'badge';
      slot.append(icon, badge);
      slot.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        this.selected = index;
        this.renderHotbar();
        this.scheduleSave();
      });
      this.hotbarBar.appendChild(slot);
      this.slots.push({ slot, icon, badge });
    }

    this.toasts = document.createElement('div');
    this.toasts.className = 'toasts';
    this.toasts.style.pointerEvents = 'none';
    add(this.toasts);

    this.panel = document.createElement('div');
    this.panel.className = 'panel hidden';
    this.panel.style.pointerEvents = 'auto';
    this.card = document.createElement('div');
    this.card.className = 'card';
    this.panel.appendChild(this.card);
    this.panel.addEventListener('pointerdown', (event) => {
      if (event.target === this.panel) this.closePanel();
    });
    add(this.panel);

    this.jumpButton = addButton({
      icon: 'arrow-up',
      label: 'Jump',
      onPress: () => {
        this.jumpHeld = true;
      },
      onRelease: () => {
        this.jumpHeld = false;
      },
      style: {
        position: 'absolute',
        right: 'calc(env(safe-area-inset-right) + 16px)',
        bottom: 'calc(env(safe-area-inset-bottom) + 96px)',
        width: '68px',
        height: '68px',
      },
    });
    this.hudElements.push(this.jumpButton);

    this.placeButton = addButton({
      icon: 'box',
      label: 'Place block',
      onPress: () => this.place(),
      style: {
        position: 'absolute',
        right: 'calc(env(safe-area-inset-right) + 96px)',
        bottom: 'calc(env(safe-area-inset-bottom) + 160px)',
        width: '60px',
        height: '60px',
      },
    });
    this.hudElements.push(this.placeButton);

    this.bagButton = addButton({
      icon: 'backpack',
      label: 'Bag and crafting',
      onPress: () => {
        if (this.panelOpen) this.closePanel();
        else this.openPanel('bag');
      },
      style: {
        position: 'absolute',
        right: 'calc(env(safe-area-inset-right) + 14px)',
        top: 'calc(env(safe-area-inset-top) + 12px)',
        width: '54px',
        height: '54px',
      },
    });
    this.hudElements.push(this.bagButton);

    this.craftButton = addButton({
      icon: 'hammer',
      label: 'Crafting',
      onPress: () => this.openPanel('craft'),
      style: {
        position: 'absolute',
        right: 'calc(env(safe-area-inset-right) + 14px)',
        top: 'calc(env(safe-area-inset-top) + 74px)',
        width: '48px',
        height: '48px',
      },
    });
    this.hudElements.push(this.craftButton);

    this.mapButton = addButton({
      icon: 'map',
      label: 'Map',
      onPress: () => {
        if (this.mapOpen) this.closeMap();
        else this.openMap();
      },
      style: {
        position: 'absolute',
        right: 'calc(env(safe-area-inset-right) + 74px)',
        top: 'calc(env(safe-area-inset-top) + 12px)',
        width: '48px',
        height: '48px',
      },
    });
    this.hudElements.push(this.mapButton);

    this.mapScreen = document.createElement('div');
    this.mapScreen.className = 'map-screen hidden';
    this.mapScreen.style.pointerEvents = 'auto';
    this.mapCanvas = document.createElement('canvas');
    this.mapCanvas.className = 'map-canvas';
    const mapClose = document.createElement('button');
    mapClose.type = 'button';
    mapClose.className = 'map-close';
    mapClose.setAttribute('aria-label', 'Close the map');
    mapClose.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.closeMap();
    });
    this.mapScreen.append(this.mapCanvas, mapClose);
    add(this.mapScreen);

    this.modeButton = addButton({
      icon: 'hand',
      label: 'Dig mode: tap the world to dig',
      onPress: () => this.toggleMode(),
      style: {
        position: 'absolute',
        left: 'calc(env(safe-area-inset-left) + 16px)',
        bottom: 'calc(env(safe-area-inset-bottom) + 232px)',
        width: '54px',
        height: '54px',
      },
    });
    this.hudElements.push(this.modeButton);

    // The chest screen: what one chest holds on the left and the bag on the
    // right, with one row of buttons that moves a whole stack across.
    this.chestScreen = document.createElement('div');
    this.chestScreen.className = 'chest-screen hidden';
    this.chestScreen.style.pointerEvents = 'auto';
    this.chestScreen.addEventListener('pointerdown', (event) => {
      if (event.target === this.chestScreen) this.closeChest();
    });

    const chestPanel = document.createElement('div');
    chestPanel.className = 'chest-panel';

    const chestTitle = document.createElement('div');
    chestTitle.className = 'chest-title';
    chestTitle.textContent = 'Chest';

    const chestColumns = document.createElement('div');
    chestColumns.className = 'chest-cols';

    const chestSide = document.createElement('div');
    chestSide.className = 'chest-col';
    const chestLabel = document.createElement('div');
    chestLabel.className = 'chest-label';
    chestLabel.textContent = 'Chest';
    this.chestGrid = document.createElement('div');
    this.chestGrid.className = 'grid';
    chestSide.append(chestLabel, this.chestGrid);

    const bagSide = document.createElement('div');
    bagSide.className = 'chest-col';
    const bagLabel = document.createElement('div');
    bagLabel.className = 'chest-label';
    bagLabel.textContent = 'Bag';
    this.chestBagGrid = document.createElement('div');
    this.chestBagGrid.className = 'grid';
    bagSide.append(bagLabel, this.chestBagGrid);

    chestColumns.append(chestSide, bagSide);

    this.moveRow = document.createElement('div');
    this.moveRow.className = 'move-row';

    const chestClose = document.createElement('button');
    chestClose.type = 'button';
    chestClose.className = 'close';
    chestClose.textContent = 'Close';
    chestClose.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.closeChest();
    });

    chestPanel.append(chestTitle, chestColumns, this.moveRow, chestClose);
    this.chestScreen.appendChild(chestPanel);
    add(this.chestScreen);

    // The furnace screen: the ore at the top left with the coal under it, the
    // flame flickering between them, and the bar it has made on the right.
    this.furnaceScreen = document.createElement('div');
    this.furnaceScreen.className = 'furnace-screen hidden';
    this.furnaceScreen.style.pointerEvents = 'auto';
    this.furnaceScreen.addEventListener('pointerdown', (event) => {
      if (event.target === this.furnaceScreen) this.closeFurnace();
    });

    const furnacePanel = document.createElement('div');
    furnacePanel.className = 'furnace-panel';

    const furnaceTitle = document.createElement('div');
    furnaceTitle.className = 'furnace-title';
    furnaceTitle.textContent = 'Furnace';

    const furnaceBody = document.createElement('div');
    furnaceBody.className = 'furnace-body';

    const furnaceIn = document.createElement('div');
    furnaceIn.className = 'furnace-in';
    this.oreSlot = this.makeFurnaceSlot(() => this.toggleOre());
    this.flame = document.createElement('div');
    this.flame.className = 'furnace-flame';
    this.fuelSlot = this.makeFurnaceSlot(() => this.toggleFuel());
    furnaceIn.append(this.oreSlot, this.flame, this.fuelSlot);

    const furnaceOut = document.createElement('div');
    furnaceOut.className = 'furnace-out';
    this.resultSlot = this.makeFurnaceSlot(() => this.takeBars());
    furnaceOut.append(this.resultSlot);

    furnaceBody.append(furnaceIn, furnaceOut);

    const furnaceClose = document.createElement('button');
    furnaceClose.type = 'button';
    furnaceClose.className = 'close';
    furnaceClose.textContent = 'Close';
    furnaceClose.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.closeFurnace();
    });

    furnacePanel.append(furnaceTitle, furnaceBody, furnaceClose);
    this.furnaceScreen.appendChild(furnacePanel);
    add(this.furnaceScreen);

    this.renderHotbar();
  }

  bindInput() {
    this.keyDown = (event) => {
      if (event.code === 'Escape') {
        if (this.furnaceOpen) this.closeFurnace();
        else if (this.chestOpen) this.closeChest();
        else if (this.mapOpen) this.closeMap();
        else this.closePanel();
        return;
      }
      if (event.code === 'KeyE') {
        event.preventDefault();
        if (this.furnaceOpen) this.closeFurnace();
        else if (this.chestOpen) this.closeChest();
        else if (this.panelOpen) this.closePanel();
        else this.openPanel('bag');
        return;
      }
      if (event.code === 'KeyC') {
        event.preventDefault();
        if (this.furnaceOpen) this.closeFurnace();
        else if (this.chestOpen) this.closeChest();
        else if (this.panelOpen) this.closePanel();
        else this.openPanel('craft');
        return;
      }
      if (event.code === 'KeyM') {
        event.preventDefault();
        this.toggleMode();
        return;
      }
      if (event.code === 'KeyT') {
        event.preventDefault();
        if (this.mapOpen) this.closeMap();
        else this.openMap();
        return;
      }
      if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
      this.keys.add(event.code);

      if (event.code === 'KeyF') this.place();
      if (event.code.startsWith('Digit')) {
        const index = Number(event.code.slice(5)) - 1;
        if (index >= 0 && index < this.hotbar.length) {
          this.selected = index;
          this.renderHotbar();
        }
      }
    };
    this.keyUp = (event) => this.keys.delete(event.code);
    this.blur = () => this.keys.clear();
    window.addEventListener('keydown', this.keyDown);
    window.addEventListener('keyup', this.keyUp);
    window.addEventListener('blur', this.blur);

    const canvas = this.game.renderer.domElement;
    this.canvas = canvas;
    this.lastX = 0;
    this.lastY = 0;
    this.downX = 0;
    this.downY = 0;
    this.downTime = 0;

    this.onCanvasDown = (event) => {
      this.audio.unlock();
      if (event.pointerType === 'mouse' && event.button === 2) {
        event.preventDefault();
        this.place();
        return;
      }
      if (this.lookPointer !== null) return;
      this.lookPointer = event.pointerId;
      this.lastX = this.downX = event.clientX;
      this.lastY = this.downY = event.clientY;
      this.downTime = performance.now();
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        // the pointer is already gone, which the tap check handles
      }
      event.preventDefault();
    };

    this.onCanvasMove = (event) => {
      if (event.pointerId !== this.lookPointer) return;
      const dx = event.clientX - this.lastX;
      const dy = event.clientY - this.lastY;
      this.lastX = event.clientX;
      this.lastY = event.clientY;
      if (this.scareTime > 0 || this.panelOpen || this.mapOpen) return;

      this.player.yaw -= dx * 0.0045;
      this.player.pitch -= dy * 0.0045;
      this.player.pitch = Math.max(-1.45, Math.min(1.45, this.player.pitch));
    };

    this.onCanvasUp = (event) => {
      if (event.pointerId !== this.lookPointer) return;
      this.lookPointer = null;
      const moved = Math.hypot(event.clientX - this.downX, event.clientY - this.downY);
      if (moved < 18 && performance.now() - this.downTime < 450) this.handleTap();
    };

    this.onContextMenu = (event) => event.preventDefault();

    canvas.addEventListener('pointerdown', this.onCanvasDown);
    canvas.addEventListener('pointermove', this.onCanvasMove);
    canvas.addEventListener('pointerup', this.onCanvasUp);
    canvas.addEventListener('pointercancel', this.onCanvasUp);
    canvas.addEventListener('contextmenu', this.onContextMenu);

    this.moveJoystick = (clientX, clientY) => {
      const rect = this.joy.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      let dx = clientX - centerX;
      let dy = clientY - centerY;
      const max = rect.width * 0.34;
      const length = Math.hypot(dx, dy);
      if (length > max) {
        dx = (dx / length) * max;
        dy = (dy / length) * max;
      }
      this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.joyX = dx / max;
      this.joyY = dy / max;
    };

    this.resetJoystick = () => {
      this.knob.style.transform = 'translate(0px, 0px)';
      this.joyX = 0;
      this.joyY = 0;
      this.joyPointer = null;
    };

    this.onJoyDown = (event) => {
      if (this.joyPointer !== null) return;
      this.joyPointer = event.pointerId;
      this.joy.setPointerCapture(event.pointerId);
      this.moveJoystick(event.clientX, event.clientY);
      event.preventDefault();
    };
    this.onJoyMove = (event) => {
      if (event.pointerId !== this.joyPointer) return;
      this.moveJoystick(event.clientX, event.clientY);
    };
    this.onJoyUp = (event) => {
      if (event.pointerId !== this.joyPointer) return;
      this.resetJoystick();
    };

    this.joy.addEventListener('pointerdown', this.onJoyDown);
    this.joy.addEventListener('pointermove', this.onJoyMove);
    this.joy.addEventListener('pointerup', this.onJoyUp);
    this.joy.addEventListener('pointercancel', this.onJoyUp);
  }

  renderHotbar() {
    this.slots.forEach(({ slot, icon, badge }, index) => {
      const item = this.hotbar[index];
      const count = this.inventory.count(item);
      icon.src = this.atlas.iconDataURL(item);
      icon.alt = ITEMS[item].name;
      badge.textContent = count > 0 ? String(count) : '';
      slot.classList.toggle('selected', index === this.selected);
      slot.classList.toggle('empty', count === 0);
    });
  }

  openPanel(mode = 'bag') {
    this.panelMode = mode;
    if (this.panelOpen) {
      this.renderPanel();
      return;
    }
    this.panelOpen = true;
    this.panel.classList.remove('hidden');
    this.renderPanel();
  }

  closePanel() {
    if (!this.panelOpen) return;
    this.panelOpen = false;
    this.panel.classList.add('hidden');
  }

  assignToSlot(item) {
    this.hotbar[this.selected] = item;
    this.renderHotbar();
    this.scheduleSave();
    this.toast(`${ITEMS[item].name} in slot ${this.selected + 1}`);
    this.renderPanel();
  }

  renderPanel() {
    const card = this.card;
    card.replaceChildren();

    const title = document.createElement('div');
    title.className = 'card-title';
    title.textContent = this.panelMode === 'craft' ? 'Crafting' : 'Bag';
    card.appendChild(title);

    const grid = document.createElement('div');
    grid.className = 'grid';

    const entries = [...this.inventory.items.entries()]
      .filter(([, count]) => count > 0)
      .sort((a, b) => ITEMS[a[0]].name.localeCompare(ITEMS[b[0]].name));

    if (entries.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'muted';
      empty.textContent = 'Empty. Tap a block to dig it.';
      grid.appendChild(empty);
    }

    for (const [id, count] of entries) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cell';
      cell.style.pointerEvents = 'auto';
      cell.setAttribute('aria-label', `${ITEMS[id].name}, ${count}`);
      const icon = document.createElement('img');
      icon.src = this.atlas.iconDataURL(id);
      icon.alt = '';
      const badge = document.createElement('span');
      badge.textContent = String(count);
      cell.append(icon, badge);
      cell.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        const item = ITEMS[id];
        if (item.food) {
          if (this.hunger >= 20 && this.health >= 20) {
            this.toast('Not hungry');
            return;
          }
          // Eating fills the pips, and a little of the health comes back too.
          this.hunger = Math.min(20, this.hunger + item.food);
          this.health = Math.min(20, this.health + item.food);
          this.inventory.remove(id, 1);
          this.renderHealth();
          this.renderHunger();
          this.renderPanel();
          this.scheduleSave();
          this.toast(`Ate ${item.name}`);
          return;
        }
        // A tool or a bucket goes in a hotbar slot the same as a block: it is
        // held in the hand rather than placed in the world.
        if (blockId(id) !== BLOCK.AIR || ITEMS[id].tool || ITEMS[id].hold) {
          this.assignToSlot(id);
        } else this.toast(`${item.name} is not a block`);
      });
      grid.appendChild(cell);
    }
    card.appendChild(grid);

    const tools = ['wood_pickaxe', 'stone_pickaxe', 'iron_pickaxe']
      .filter((tool) => this.inventory.count(tool) > 0);
    const toolLine = document.createElement('p');
    toolLine.className = 'muted';
    toolLine.textContent = tools.length
      ? `Tools: ${tools.map((tool) => ITEMS[tool].name).join(', ')}`
      : 'No pickaxe yet — stone stays solid.';
    card.appendChild(toolLine);

    const reduction = Math.round(this.armourReduction() * 100);
    const armourLine = document.createElement('p');
    armourLine.className = 'muted';
    armourLine.textContent = reduction > 0
      ? `Armour: ${reduction}% less damage`
      : 'No armour yet — a mob hurts.';
    card.appendChild(armourLine);

    if (this.panelMode === 'craft') {
      const tabs = document.createElement('div');
      tabs.className = 'tabs';
      for (const tab of ['items', 'blocks', 'armour']) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `tab${this.craftTab === tab ? ' active' : ''}`;
        button.textContent = tab.charAt(0).toUpperCase() + tab.slice(1);
        button.style.pointerEvents = 'auto';
        button.addEventListener('pointerdown', (event) => {
          event.preventDefault();
          this.craftTab = tab;
          this.renderPanel();
        });
        tabs.appendChild(button);
      }
      card.appendChild(tabs);

      const recipes = RECIPES.filter((recipe) => recipe.tab === this.craftTab);
      for (const recipe of recipes) {
        const row = document.createElement('div');
        row.className = 'recipe';

        const icon = document.createElement('img');
        icon.src = this.atlas.iconDataURL(recipe.out.item);
        icon.alt = '';

        const info = document.createElement('div');
        info.className = 'recipe-info';

        const name = document.createElement('div');
        name.className = 'recipe-name';
        const bonus = recipe.bonus && this.inventory.count(recipe.bonus.tool) > 0
          ? recipe.bonus.count
          : 0;
        const total = recipe.out.count + bonus;
        name.textContent = `${ITEMS[recipe.out.item].name}${total > 1 ? ` ×${total}` : ''}`;

        const need = document.createElement('div');
        need.className = 'recipe-need';
        need.textContent = recipe.in
          .map((part) => `${ITEMS[part.item].name} ${this.inventory.count(part.item)}/${part.count}`)
          .join('  ·  ');

        info.append(name, need);

        const craft = document.createElement('button');
        craft.type = 'button';
        craft.className = 'craft';
        craft.style.pointerEvents = 'auto';
        const can = this.inventory.canCraft(recipe);
        craft.disabled = !can;
        craft.textContent = can ? 'Craft' : 'Need more';
        craft.addEventListener('pointerdown', (event) => {
          event.preventDefault();
          if (!this.inventory.craft(recipe)) return;
          this.audio.craft();
          haptic('tick');
          this.toast(`Crafted ${ITEMS[recipe.out.item].name}`);
          this.renderHotbar();
          this.renderPanel();
          this.scheduleSave();
        });

        row.append(icon, info, craft);
        card.appendChild(row);
      }
    } else {
      const openCraft = document.createElement('button');
      openCraft.type = 'button';
      openCraft.className = 'play';
      openCraft.style.marginTop = '10px';
      openCraft.style.pointerEvents = 'auto';
      openCraft.textContent = 'Open crafting';
      openCraft.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        this.panelMode = 'craft';
        this.renderPanel();
      });
      card.appendChild(openCraft);

      const note = document.createElement('p');
      note.className = 'muted';
      note.textContent = 'Tap a block above to put it in a hotbar slot.';
      card.appendChild(note);
    }

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'close';
    close.style.pointerEvents = 'auto';
    close.textContent = 'Close';
    close.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.closePanel();
    });
    card.appendChild(close);
  }

  // One square of the chest screen: the icon of a thing and how many there are.
  chestCell(id, count) {
    const cell = document.createElement('div');
    cell.className = 'cell';
    const icon = document.createElement('img');
    icon.src = this.atlas.iconDataURL(id);
    icon.alt = ITEMS[id].name;
    const badge = document.createElement('span');
    badge.textContent = String(count);
    cell.append(icon, badge);
    return cell;
  }

  openChest(x, y, z) {
    if (this.scareTime > 0 || this.sleepTime > 0) return;
    this.closePanel();
    this.closeMap();
    this.chests.ensure(x, y, z);
    this.chestAt = { x, y, z };
    this.chestOpen = true;
    this.chestScreen.classList.remove('hidden');
    this.renderChest();
    this.audio.place();
    haptic('tick');
  }

  closeChest() {
    if (!this.chestOpen) return;
    this.chestOpen = false;
    this.chestAt = null;
    this.chestScreen.classList.add('hidden');
    this.scheduleSave();
  }

  // A whole stack crosses at once: out of the bag into the chest, or out of the
  // chest back into the bag.
  moveStack(item, intoChest) {
    const at = this.chestAt;
    if (!at) return;

    if (intoChest) {
      const count = this.inventory.count(item);
      if (count <= 0) return;
      this.inventory.remove(item, count);
      this.chests.add(at.x, at.y, at.z, item, count);
    } else {
      const store = this.chests.get(at.x, at.y, at.z);
      const count = store ? store.get(item) || 0 : 0;
      if (count <= 0) return;
      this.chests.take(at.x, at.y, at.z, item, count);
      this.inventory.add(item, count);
    }

    this.renderHotbar();
    this.renderChest();
    this.audio.place();
    haptic('tick');
    this.scheduleSave();
  }

  renderChest() {
    if (!this.chestOpen || !this.chestAt) return;
    const at = this.chestAt;
    const store = this.chests.get(at.x, at.y, at.z);

    const inChest = [...(store ? store.entries() : [])]
      .filter(([, count]) => count > 0)
      .sort((a, b) => ITEMS[a[0]].name.localeCompare(ITEMS[b[0]].name));
    const inBag = [...this.inventory.items.entries()]
      .filter(([, count]) => count > 0)
      .sort((a, b) => ITEMS[a[0]].name.localeCompare(ITEMS[b[0]].name));

    this.chestGrid.replaceChildren();
    if (inChest.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'muted';
      empty.textContent = 'Empty';
      this.chestGrid.appendChild(empty);
    }
    for (const [id, count] of inChest) this.chestGrid.appendChild(this.chestCell(id, count));

    this.chestBagGrid.replaceChildren();
    if (inBag.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'muted';
      empty.textContent = 'Nothing to store';
      this.chestBagGrid.appendChild(empty);
    }
    for (const [id, count] of inBag) this.chestBagGrid.appendChild(this.chestCell(id, count));

    // One row of buttons, one for each thing either side holds: a button moves
    // that whole stack across, and its arrow says which way.
    const moves = new Map();
    for (const [id, count] of inBag) moves.set(id, { count, intoChest: true });
    for (const [id, count] of inChest) {
      if (moves.has(id)) continue;
      moves.set(id, { count, intoChest: false });
    }
    const ordered = [...moves.entries()]
      .sort((a, b) => ITEMS[a[0]].name.localeCompare(ITEMS[b[0]].name));

    this.moveRow.replaceChildren();
    for (const [id, move] of ordered) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `move-stack${move.intoChest ? '' : ' to-bag'}`;
      button.style.pointerEvents = 'auto';
      button.setAttribute(
        'aria-label',
        move.intoChest
          ? `Put all ${move.count} ${ITEMS[id].name} in the chest`
          : `Take all ${move.count} ${ITEMS[id].name} back into the bag`
      );
      const icon = document.createElement('img');
      icon.src = this.atlas.iconDataURL(id);
      icon.alt = '';
      const badge = document.createElement('span');
      badge.className = 'move-count';
      badge.textContent = String(move.count);
      const arrow = document.createElement('span');
      arrow.className = 'move-arrow';
      button.append(icon, badge, arrow);
      button.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        this.moveStack(id, move.intoChest);
      });
      this.moveRow.appendChild(button);
    }
  }

  makeFurnaceSlot(action) {
    const slot = document.createElement('button');
    slot.type = 'button';
    slot.className = 'furnace-slot empty';
    slot.style.pointerEvents = 'auto';
    slot.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      action();
    });
    return slot;
  }

  fillFurnaceSlot(slot, id, count) {
    slot.replaceChildren();
    slot.classList.toggle('empty', !id || count <= 0);
    if (!id || count <= 0) return;
    const icon = document.createElement('img');
    icon.src = this.atlas.iconDataURL(id);
    icon.alt = ITEMS[id].name;
    const badge = document.createElement('span');
    badge.textContent = String(count);
    slot.append(icon, badge);
  }

  openFurnace(x, y, z) {
    if (this.scareTime > 0 || this.sleepTime > 0) return;
    this.closePanel();
    this.closeMap();
    this.closeChest();
    this.furnaces.ensure(x, y, z);
    this.furnaceAt = { x, y, z };
    this.furnaceOpen = true;
    this.furnaceScreen.classList.remove('hidden');
    this.furnaceTimer = 0;
    this.renderFurnace();
    this.audio.place();
    haptic('tick');
  }

  closeFurnace() {
    if (!this.furnaceOpen) return;
    this.furnaceOpen = false;
    this.furnaceAt = null;
    this.furnaceScreen.classList.add('hidden');
    this.scheduleSave();
  }

  // The top slot: a tap puts the smeltable thing in the bag in it — what is in
  // the hand, or else the iron ore, or else the chicken to cook — and a tap on
  // a loaded slot takes it all back.
  toggleOre() {
    const at = this.furnaceAt;
    if (!at) return;
    const state = this.furnaces.ensure(at.x, at.y, at.z);

    if (state.ore && state.oreCount > 0) {
      this.inventory.add(state.ore, state.oreCount);
      state.ore = null;
      state.oreCount = 0;
      state.progress = 0;
    } else {
      const item = this.smeltableInBag();
      if (!item) {
        this.toast('Nothing to smelt');
        return;
      }
      const count = this.inventory.count(item);
      this.inventory.remove(item, count);
      state.ore = item;
      state.oreCount = count;
      state.progress = 0;
    }
    this.afterFurnace();
  }

  // What the furnace would take next: a smeltable thing held in the selected
  // hotbar slot, or else the iron ore at hand, or else a chicken to cook.
  smeltableInBag() {
    for (const item of [this.hotbar[this.selected], 'iron_ore', 'chicken']) {
      if (smelts(item) && this.inventory.count(item) > 0) return item;
    }
    return null;
  }

  // The slot under the flame: the coal the fire burns, one load at a time.
  toggleFuel() {
    const at = this.furnaceAt;
    if (!at) return;
    const state = this.furnaces.ensure(at.x, at.y, at.z);

    if (state.coal > 0) {
      this.inventory.add('coal', state.coal);
      state.coal = 0;
      state.progress = 0;
    } else {
      const count = this.inventory.count('coal');
      if (count <= 0) {
        this.toast('No coal for the fire');
        return;
      }
      this.inventory.remove('coal', count);
      state.coal = count;
    }
    this.afterFurnace();
  }

  // The right slot: the bars it has made, taken into the bag.
  takeBars() {
    const at = this.furnaceAt;
    if (!at) return;
    const state = this.furnaces.ensure(at.x, at.y, at.z);
    if (!state.bar || state.barCount <= 0) return;
    this.inventory.add(state.bar, state.barCount);
    state.bar = null;
    state.barCount = 0;
    this.afterFurnace();
  }

  afterFurnace() {
    this.renderHotbar();
    this.renderFurnace();
    this.audio.place();
    haptic('tick');
    this.scheduleSave();
  }

  renderFurnace() {
    if (!this.furnaceOpen || !this.furnaceAt) return;
    const at = this.furnaceAt;
    const state = this.furnaces.ensure(at.x, at.y, at.z);

    this.fillFurnaceSlot(this.oreSlot, state.ore, state.oreCount);
    this.fillFurnaceSlot(this.fuelSlot, state.coal > 0 ? 'coal' : null, state.coal);
    this.fillFurnaceSlot(this.resultSlot, state.bar, state.barCount);

    this.oreSlot.setAttribute('aria-label', state.ore
      ? `Take the ${ITEMS[state.ore].name} back into the bag`
      : 'Put your ore or chicken in the furnace');
    this.fuelSlot.setAttribute('aria-label', state.coal > 0
      ? 'Take the coal back into the bag'
      : 'Put all your coal under the furnace');
    this.resultSlot.setAttribute('aria-label', state.bar
      ? `Take the ${ITEMS[state.bar].name} into the bag`
      : 'What it has made appears here');

    this.flame.classList.toggle('burning', this.furnaces.working(state));
  }

  toast(text) {
    const element = document.createElement('div');
    element.className = 'toast';
    element.textContent = text;
    this.toasts.appendChild(element);
    window.setTimeout(() => element.remove(), 2200);
    while (this.toasts.children.length > 4) this.toasts.firstChild.remove();
  }

  // A closed room with a roof and at least three walls is a safe house: the
  // thing in the fog cannot reach the player inside it.
  checkShelter() {
    const p = this.player.position;
    const px = Math.floor(p.x);
    const pz = Math.floor(p.z);
    const feet = Math.floor(p.y + 0.1);
    const head = Math.floor(p.y + 1.6);
    const solid = (x, y, z) => encloses(this.world.getBlock(x, y, z));

    let roof = false;
    for (let y = head + 1; y <= head + 4; y++) {
      if (solid(px, y, pz)) {
        roof = true;
        break;
      }
    }
    if (!roof) return false;

    let walls = 0;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      let wall = false;
      for (let d = 1; d <= 3 && !wall; d++) {
        for (let y = feet; y <= head; y++) {
          if (solid(px + dx * d, y, pz + dz * d)) {
            wall = true;
            break;
          }
        }
      }
      if (wall) walls++;
    }

    return walls >= 3;
  }

  intersectsPlayer(x, y, z) {
    const p = this.player.position;
    return x + 1 > p.x - 0.3 && x < p.x + 0.3
      && y + 1 > p.y && y < p.y + 1.78
      && z + 1 > p.z - 0.3 && z < p.z + 0.3;
  }

  // The sword is the item in the selected hotbar slot, and it has to be in the
  // bag to be swung.
  holdingSword() {
    const item = this.hotbar[this.selected];
    return item === 'sword' && this.inventory.count(item) > 0;
  }

  dig() {
    if (!this.ready || this.scareTime > 0 || this.panelOpen || this.chestOpen
      || this.furnaceOpen) return;

    const camera = this.game.camera;
    camera.getWorldDirection(this.lookDirection);

    const blockHit = this.world.raycast(camera.position, this.lookDirection, 6);
    const mobHit = this.mobs.pick(camera.position, this.lookDirection, 4.5);
    const blockDistance = blockHit
      ? camera.position.distanceTo(
        new THREE.Vector3(blockHit.x + 0.5, blockHit.y + 0.5, blockHit.z + 0.5)
      )
      : Infinity;

    // A chicken under the crosshair is killed for food. Every other creature
    // only gives way: the block always wins the tap, so digging the ground
    // works even with something in the way.
    if (mobHit && mobHit.mob.type.name === 'chicken' && mobHit.distance < blockDistance) {
      this.mobs.kill(mobHit.mob);
      this.inventory.add('chicken', 1);
      if (!this.seen.has('chicken')) {
        this.seen.add('chicken');
        this.toast('Found Chicken');
      }
      this.audio.grunt();
      haptic('impact');
      this.renderHotbar();
      this.scheduleSave();
      return;
    }

    // A sword in hand turns the tap into a blow: the creature is driven off far
    // enough to be out of reach for a few seconds, not merely startled.
    if (mobHit && mobHit.distance < blockDistance && this.holdingSword()) {
      this.mobs.drive(mobHit.mob, this.player);
      this.audio.swoosh();
      haptic('impact');
      return;
    }

    // A bucket in hand scoops a lake, and a full bucket pours it out again.
    const held = this.hotbar[this.selected];
    if (held === 'water_bucket' && this.inventory.count(held) > 0) {
      this.pour();
      return;
    }
    if (held === 'bucket' && this.inventory.count(held) > 0 && this.scoop()) return;

    if (blockHit) {
      this.mine(blockHit);
      return;
    }

    if (mobHit) {
      this.mobs.startle(mobHit.mob);
      this.audio.grunt();
      haptic('tick');
    }
  }

  mine(hit) {
    if (hit.id === BLOCK.TABLE) {
      this.openPanel('craft');
      return;
    }

    if (hit.id === BLOCK.BED) {
      this.lastBed = { x: hit.x, z: hit.z };
      this.sleep();
      return;
    }

    if (hit.id === BLOCK.CHEST) {
      this.openChest(hit.x, hit.y, hit.z);
      return;
    }

    if (hit.id === BLOCK.FURNACE) {
      this.openFurnace(hit.x, hit.y, hit.z);
      return;
    }

    if (hit.id === BLOCK.DOOR || hit.id === BLOCK.DOOR_OPEN) {
      this.doors.toggle(hit.x, hit.y, hit.z);
      this.audio.place();
      haptic('tick');
      this.scheduleSave();
      return;
    }

    if (hit.id === BLOCK.TRAPDOOR || hit.id === BLOCK.TRAPDOOR_OPEN) {
      this.doors.toggle(hit.x, hit.y, hit.z);
      this.audio.place();
      haptic('tick');
      this.scheduleSave();
      return;
    }

    const info = BLOCK_INFO[hit.id];
    if (!info) return;

    if (info.tool === 'pickaxe' && !this.inventory.hasTool()) {
      this.toast('Stone needs a pickaxe');
      return;
    }

    if (info.tool === 'stone-pickaxe' && this.inventory.pickTier() < 1) {
      this.toast('Ore needs a stone pickaxe');
      return;
    }

    this.world.setBlock(hit.x, hit.y, hit.z, BLOCK.AIR);
    this.machines.remove(hit.x, hit.y, hit.z);
    this.torches.remove(hit.x, hit.y, hit.z);
    this.doors.remove(hit.x, hit.y, hit.z);
    this.lifts.remove(hit.x, hit.y, hit.z);
    this.saplings.remove(hit.x, hit.y, hit.z);
    this.sand.markColumn(hit.x, hit.y, hit.z);
    this.audio.dig();
    haptic('impact');

    // Digging burns food as walking does.
    this.hunger = Math.max(0, this.hunger - 0.3);
    this.renderHunger();

    if (info.drop && Math.random() < (info.dropChance ?? 1)) {
      this.inventory.add(info.drop, 1);
      if (!this.seen.has(info.drop)) {
        this.seen.add(info.drop);
        this.toast(`Found ${ITEMS[info.drop].name}`);
      }
      this.renderHotbar();
      if (this.panelOpen) this.renderPanel();
    }
    this.scheduleSave();
  }

  place() {
    if (!this.ready || this.scareTime > 0 || this.panelOpen || this.chestOpen
      || this.furnaceOpen) return;

    const item = this.hotbar[this.selected];
    if (!item) return;
    if (this.inventory.count(item) <= 0) {
      this.toast(`No ${ITEMS[item].name} left`);
      return;
    }
    // A full bucket pours instead of placing: it is the water that goes down,
    // and an empty one scoops a lake the same in this mode as in digging.
    if (item === 'water_bucket') {
      this.pour();
      return;
    }
    if (item === 'bucket') {
      this.scoop();
      return;
    }

    const camera = this.game.camera;
    camera.getWorldDirection(this.lookDirection);
    const hit = this.world.raycast(camera.position, this.lookDirection, 6);
    if (!hit) return;

    const x = hit.x + hit.normal[0];
    const y = hit.y + hit.normal[1];
    const z = hit.z + hit.normal[2];
    if (y < 0 || y >= WORLD_HEIGHT) return;
    if (this.world.getBlock(x, y, z) !== BLOCK.AIR) return;
    if (this.intersectsPlayer(x, y, z)) return;

    const id = blockId(item);
    if (id === BLOCK.AIR) return;
    // A torch stands on the ground: its flame and pool of light only make sense
    // on the flat top of a block, never glued to a wall.
    if (id === BLOCK.TORCH && hit.normal[1] !== 1) return;
    if (id === BLOCK.LADDER && hit.normal[1] !== 0) {
      this.toast('A ladder needs a wall');
      return;
    }
    if (id === BLOCK.SAPLING_OAK || id === BLOCK.SAPLING_APPLE || id === BLOCK.SAPLING_PINE) {
      if (hit.normal[1] !== 1 || (hit.id !== BLOCK.GRASS && hit.id !== BLOCK.DIRT)) {
        this.toast('Plant a seed in the ground');
        return;
      }
    }

    this.world.setBlock(x, y, z, id);
    if (MACHINE_BLOCKS.has(id)) this.machines.add(x, y, z, id);
    if (id === BLOCK.TORCH) this.torches.add(x, y, z);
    if (id === BLOCK.DOOR) {
      const alongX = Math.abs(Math.cos(this.player.yaw)) >= Math.abs(Math.sin(this.player.yaw));
      this.doors.addDoor(x, y, z, alongX);
    } else if (id === BLOCK.TRAPDOOR) {
      this.doors.addTrapdoor(x, y, z);
    } else if (id === BLOCK.LADDER) {
      this.doors.addLadder(x, y, z, hit.normal);
    } else if (id === BLOCK.BED) {
      this.beds.add(x, y, z);
    } else if (id === BLOCK.CHEST) {
      this.chests.ensure(x, y, z);
    } else if (id === BLOCK.FURNACE) {
      this.furnaces.ensure(x, y, z);
    } else if (id === BLOCK.LIFT) {
      this.lifts.add(x, y, z);
    } else if (id === BLOCK.SAPLING_OAK) {
      this.saplings.add(x, y, z, 'oak');
    } else if (id === BLOCK.SAPLING_APPLE) {
      this.saplings.add(x, y, z, 'apple');
    } else if (id === BLOCK.SAPLING_PINE) {
      this.saplings.add(x, y, z, 'pine');
    }

    this.sand.markColumn(x, y, z);
    this.inventory.remove(item, 1);
    this.audio.place();
    haptic('tick');
    this.renderHotbar();
    if (this.panelOpen) this.renderPanel();
    this.scheduleSave();
  }

  // A bucket in hand: tapping the lake scoops one block of water into it, so
  // the empty bucket becomes the full one in the hand.
  scoop() {
    const camera = this.game.camera;
    camera.getWorldDirection(this.lookDirection);
    const water = this.world.raycast(
      camera.position,
      this.lookDirection,
      6,
      (id) => id === BLOCK.WATER
    );
    if (!water) return false;

    this.world.setBlock(water.x, water.y, water.z, BLOCK.AIR);
    this.inventory.remove('bucket', 1);
    this.inventory.add('water_bucket', 1);
    this.hotbar[this.selected] = 'water_bucket';
    this.audio.dig();
    haptic('impact');
    this.renderHotbar();
    if (this.panelOpen) this.renderPanel();
    this.scheduleSave();
    this.toast('Scooped a block of water');
    return true;
  }

  // A full bucket pours that block of water onto the ground it is tapped
  // against, and the water it leaves is like any water in a lake.
  pour() {
    if (!this.ready || this.scareTime > 0 || this.panelOpen || this.chestOpen
      || this.furnaceOpen) return;
    if (this.inventory.count('water_bucket') <= 0) return;

    const camera = this.game.camera;
    camera.getWorldDirection(this.lookDirection);
    const hit = this.world.raycast(camera.position, this.lookDirection, 6);
    if (!hit) return;

    const x = hit.x + hit.normal[0];
    const y = hit.y + hit.normal[1];
    const z = hit.z + hit.normal[2];
    if (y < 0 || y >= WORLD_HEIGHT) return;
    if (this.world.getBlock(x, y, z) !== BLOCK.AIR) return;
    if (this.intersectsPlayer(x, y, z)) {
      this.toast('Not under your feet');
      return;
    }

    this.world.setBlock(x, y, z, BLOCK.WATER);
    this.inventory.remove('water_bucket', 1);
    this.inventory.add('bucket', 1);
    this.hotbar[this.selected] = 'bucket';
    this.audio.place();
    haptic('tick');
    this.renderHotbar();
    if (this.panelOpen) this.renderPanel();
    this.scheduleSave();
    this.toast('Poured the bucket');
  }

  scheduleSave() {
    this.savePending = true;
  }

  saveWorld() {
    if (!this.world) return;
    writeSave({
      version: 1,
      seedNumber: this.seed.number,
      seedLabel: this.seed.label,
      changes: this.world.changesArray(),
      inventory: [...this.inventory.items.entries()],
      hotbar: this.hotbar.slice(),
      selected: this.selected,
      doors: this.doors.saved(),
      beds: this.beds.saved(),
      chests: this.chests.saved(),
      furnaces: this.furnaces.saved(),
    });
  }

  restoreWorld() {
    const data = this.saveData;
    if (!data) return;

    this.world.restoreChanges(data.changes);

    if (Array.isArray(data.changes)) {
      for (const entry of data.changes) {
        if (!Array.isArray(entry) || entry.length !== 4) continue;
        const [x, y, z, raw] = entry;
        const id = raw | 0;
        if (id === BLOCK.TORCH) {
          this.torches.add(x, y, z);
        } else if (id === BLOCK.LIFT) {
          this.lifts.add(x, y, z);
        } else if (id === BLOCK.SAPLING_OAK) {
          this.saplings.add(x, y, z, 'oak');
        } else if (id === BLOCK.SAPLING_APPLE) {
          this.saplings.add(x, y, z, 'apple');
        } else if (id === BLOCK.SAPLING_PINE) {
          this.saplings.add(x, y, z, 'pine');
        } else if (id === BLOCK.CABLE || id === BLOCK.POWER
          || id === BLOCK.PISTON || id === BLOCK.BOUNCY
          || id === BLOCK.LAMP_OFF || id === BLOCK.LAMP_ON) {
          this.machines.add(x, y, z, id);
        }
      }
    }

    this.doors.restore(data.doors);
    this.beds.restore(data.beds);
    this.chests.restore(data.chests);
    this.furnaces.restore(data.furnaces);

    if (Array.isArray(data.changes)) {
      for (const entry of data.changes) {
        if (!Array.isArray(entry) || entry.length !== 4) continue;
        const [x, y, z] = entry;
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
        this.sand.markColumn(x, y, z);
      }
    }
  }

  armourReduction() {
    let reduction = 0;
    for (const slot of ['helmet', 'chest', 'legs', 'boots']) {
      if (this.inventory.count(`stone_${slot}`) > 0) reduction += 0.1;
      else if (this.inventory.count(`wood_${slot}`) > 0) reduction += 0.05;
    }
    return Math.min(0.5, reduction);
  }

  renderHealth() {
    if (!this.healthPips) return;
    const full = Math.ceil(this.health / 2);
    for (let index = 0; index < this.healthPips.length; index++) {
      this.healthPips[index].classList.toggle('empty', index >= full);
    }
  }

  renderHunger() {
    if (!this.hungerPips) return;
    const full = Math.ceil(this.hunger / 2);
    for (let index = 0; index < this.hungerPips.length; index++) {
      this.hungerPips[index].classList.toggle('empty', index >= full);
    }
  }

  // Food burns as the player covers ground: far walking empties the pips and
  // standing still costs nothing. With them empty, the health drains away until
  // something is eaten.
  updateHunger(dt) {
    const p = this.player.position;
    if (this.lastHungerX === null) {
      this.lastHungerX = p.x;
      this.lastHungerZ = p.z;
    }

    const moved = Math.hypot(p.x - this.lastHungerX, p.z - this.lastHungerZ);
    this.lastHungerX = p.x;
    this.lastHungerZ = p.z;

    // A lift or a glide moves the player in one jump, and that is no walk.
    if (moved > 0 && moved < 20) {
      const wasFed = this.hunger > 0;
      this.hunger = Math.max(0, this.hunger - moved * 0.035);
      if (this.hunger < 0.05) this.hunger = 0;
      this.renderHunger();
      if (wasFed && this.hunger <= 0) this.toast('Out of food — you are starving');
    }

    if (this.hunger > 0) {
      this.starveTimer = 2;
      return;
    }

    this.starveTimer -= dt;
    if (this.starveTimer > 0) return;
    this.starveTimer = 2;
    this.health = Math.max(0, this.health - 1);
    this.hurtTime = 0.45;
    this.renderHealth();
    haptic('tick');
    if (this.health <= 0) this.die();
  }

  // A lava pool is molten rock, and it is almost instantly lethal: standing in
  // one takes the whole bar away in a moment, and no armour and no food holds it
  // back. There is nothing to do about it but burn, and the run is over.
  updateLava(dt) {
    if (this.dead || this.scareTime > 0 || this.sleepTime > 0) return;
    if (!this.player.inLava) {
      this.lavaTime = 0;
      return;
    }

    if (this.lavaTime === 0) {
      this.audio.sizzle();
      haptic('burn');
    }
    this.lavaTime += dt;
    this.damage(70 * dt, true);
  }

  damage(amount, ignoresArmour = false) {
    if (this.dead || this.scareTime > 0 || this.sleepTime > 0) return;
    const dealt = ignoresArmour ? amount : amount * (1 - this.armourReduction());
    this.health = Math.max(0, this.health - dealt);
    this.hurtTime = 0.45;
    this.renderHealth();
    if (this.health <= 0) this.die();
  }

  // One life: a death, whether from the health bar or the thing in the fog,
  // ends the run and goes back to the title, saving the world first.
  die() {
    if (this.dead) return;
    this.dead = true;
    this.saveWorld();
    this.game.start(BootScene);
  }

  toggleMode() {
    this.setMode(this.mode === 'dig' ? 'place' : 'dig');
  }

  setMode(mode) {
    this.mode = mode;
    const placing = mode === 'place';
    if (this.modeButton) {
      this.modeButton.style.backgroundImage = placing ? 'var(--icon-box)' : 'var(--icon-hand)';
      this.modeButton.setAttribute(
        'aria-label',
        placing ? 'Build mode: tap the world to place' : 'Dig mode: tap the world to dig'
      );
    }
    this.toast(placing ? 'Build mode — tap the world to place' : 'Dig mode — tap the world to dig');
    haptic('tick');
  }

  // A tap on the world does whichever the mode button is showing.
  handleTap() {
    if (this.mode === 'place') this.place();
    else this.dig();
  }

  // A tap on the world does whichever the mode button is showing, unless the
  // player stands on a lift: then the tap rides the lift instead.
  handleTap() {
    const lift = this.liftUnderfoot();
    if (lift && this.glideTime <= 0) {
      this.rideLift(lift);
      return;
    }
    if (this.mode === 'place') this.place();
    else this.dig();
  }

  liftUnderfoot() {
    const p = this.player.position;
    const x = Math.floor(p.x);
    const z = Math.floor(p.z);
    const y = Math.floor(p.y + 0.05) - 1;
    if (y >= 0 && this.world.getBlock(x, y, z) === BLOCK.LIFT) return { x, y, z };
    return null;
  }

  // Glide to the next lift above (or the nearest below): looking up or down
  // picks the way, and looking level goes up when there is anything above.
  rideLift(lift) {
    if (this.glideTime > 0 || this.scareTime > 0 || this.sleepTime > 0) return;

    let above = null;
    for (let y = lift.y + 1; y < WORLD_HEIGHT; y++) {
      if (this.world.getBlock(lift.x, y, lift.z) === BLOCK.LIFT) {
        above = y;
        break;
      }
    }

    let below = null;
    for (let y = lift.y - 1; y >= 0; y--) {
      if (this.world.getBlock(lift.x, y, lift.z) === BLOCK.LIFT) {
        below = y;
        break;
      }
    }

    let target = null;
    if (this.player.pitch > 0.12 && above !== null) target = above;
    else if (this.player.pitch < -0.12 && below !== null) target = below;
    else if (above !== null) target = above;
    else if (below !== null) target = below;

    if (target === null) {
      this.toast('No other lift in this column');
      return;
    }

    this.glideFrom.copy(this.player.position);
    this.glideTo.set(lift.x + 0.5, target + 1, lift.z + 0.5);
    this.glideTime = this.glideDuration;
    this.player.velocity.set(0, 0, 0);
    this.player.onGround = false;
    this.audio.place();
    haptic('tick');
  }

  openMap() {
    if (this.mapOpen) return;
    this.closePanel();
    this.closeChest();
    this.closeFurnace();
    this.mapOpen = true;
    this.mapScreen.classList.remove('hidden');
    this.exploreAround();
    this.drawMap();
  }

  closeMap() {
    if (!this.mapOpen) return;
    this.mapOpen = false;
    this.mapScreen.classList.add('hidden');
  }

  // 0 grass green, 1 stone grey, 2 sand yellow, 3 water blue.
  surfaceColor(x, z) {
    const top = this.world.highestSolid(x, z);
    if (top < SEA_LEVEL) return 3;
    const block = this.world.getBlock(x, top, z);
    if (block === BLOCK.GRASS) return 0;
    if (block === BLOCK.SAND) return 2;
    if (block === BLOCK.GRAVEL) return 1;
    if (block === BLOCK.STONE) return 1;
    if (block === BLOCK.WATER) return 3;
    return 1;
  }

  // The map fills in as the player walks: the ground around them is written
  // down once, with the colour of its surface.
  exploreAround() {
    const p = this.player.position;
    const px = Math.floor(p.x);
    const pz = Math.floor(p.z);
    const radius = 8;
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dz = -radius; dz <= radius; dz++) {
        const x = px + dx;
        const z = pz + dz;
        const key = `${x},${z}`;
        if (this.explored.has(key)) continue;
        this.explored.set(key, this.surfaceColor(x, z));
      }
    }
  }

  drawMap() {
    const canvas = this.mapCanvas;
    if (!canvas) return;
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.floor(width * ratio)
      || canvas.height !== Math.floor(height * ratio)) {
      canvas.width = Math.floor(width * ratio);
      canvas.height = Math.floor(height * ratio);
    }
    const context = canvas.getContext('2d');
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.fillStyle = '#0b0f14';
    context.fillRect(0, 0, width, height);

    const scale = 5;
    const cx = width / 2;
    const cy = height / 2;
    const p = this.player.position;
    const colors = ['#5fa84a', '#8a9096', '#d8b44a', '#3a7bd5'];

    for (const [key, color] of this.explored) {
      const comma = key.indexOf(',');
      const x = Number(key.slice(0, comma));
      const z = Number(key.slice(comma + 1));
      const sx = cx + (x + 0.5 - p.x) * scale;
      const sy = cy + (z + 0.5 - p.z) * scale;
      if (sx < -scale || sy < -scale || sx > width + scale || sy > height + scale) continue;
      context.fillStyle = colors[color] || colors[1];
      context.fillRect(sx - scale / 2, sy - scale / 2, scale, scale);
    }

    if (this.lastBed) {
      const bx = cx + (this.lastBed.x + 0.5 - p.x) * scale;
      const by = cy + (this.lastBed.z + 0.5 - p.z) * scale;
      context.fillStyle = '#f2efe4';
      context.fillRect(bx - 5, by - 1, 10, 7);
      context.beginPath();
      context.moveTo(bx - 7, by - 1);
      context.lineTo(bx, by - 8);
      context.lineTo(bx + 7, by - 1);
      context.closePath();
      context.fill();
    }

    for (const mob of this.mobs.list) {
      const mx = cx + (mob.group.position.x - p.x) * scale;
      const my = cy + (mob.group.position.z - p.z) * scale;
      context.fillStyle = '#e5484d';
      context.beginPath();
      context.arc(mx, my, 4, 0, Math.PI * 2);
      context.fill();
    }

    context.save();
    context.translate(cx, cy);
    context.rotate(-this.player.yaw);
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.moveTo(0, -10);
    context.lineTo(7, 8);
    context.lineTo(0, 4);
    context.lineTo(-7, 8);
    context.closePath();
    context.fill();
    context.restore();
  }

  sleep() {
    if (this.sleepTime > 0 || this.scareTime > 0 || this.panelOpen) return;
    this.sleepTime = 1.4;
    this.slept = false;
    this.audio.craft();
    haptic('tick');
  }

  updateSleep(dt) {
    const camera = this.game.camera;
    this.sleepTime -= dt;
    const elapsed = 1.4 - this.sleepTime;

    let fade = 0;
    if (elapsed < 0.4) fade = elapsed / 0.4;
    else if (elapsed < 0.7) fade = 1;
    else fade = Math.max(0, 1 - (elapsed - 0.7) / 0.7);
    this.fade.style.opacity = String(fade * 0.95);

    this.player.syncCamera(camera);

    if (!this.slept && elapsed >= 0.55) {
      this.slept = true;
      // Morning comes under the black: the sky brightens, the night creatures
      // drift off, and the thing in the fog loses the trail for a while.
      this.timeOfDay = 0.03;
      this.night = 0;
      this.mobs.clear();
      this.stalker.vanish();
      this.stalker.timer = 50 + Math.random() * 30;
      this.skyColor.copy(this.daySky);
      this.root.background.copy(this.daySky);
      this.root.fog.color.copy(this.daySky);
      this.root.fog.near = 30;
      this.root.fog.far = 60;
      this.world.material.color.setScalar(1);
      this.world.waterMaterial.color.setScalar(1);
      this.audio.stopDrone();
      this.vignette.style.opacity = '0';
      this.toast('You sleep until morning');
    }

    if (this.sleepTime <= 0) {
      this.sleepTime = 0;
      this.slept = false;
      this.fade.style.opacity = '0';
    }
  }

  startScare() {
    if (this.scareTime > 0) return;
    this.closePanel();
    this.closeChest();
    this.closeFurnace();
    this.scareTime = this.scareTotal;
    this.respawned = false;
    this.sheltered = false;
    this.safeBadge.style.opacity = '0';
    this.highlight.visible = false;
    this.audio.screech();
    haptic('scare');
    this.stalker.beginScare(this.game.camera);
  }

  updateScare(dt) {
    this.scareTime -= dt;
    const camera = this.game.camera;
    const elapsed = this.scareTotal - this.scareTime;

    this.player.syncCamera(camera);

    const shake = Math.max(0, 1 - elapsed / 1.4) * 0.1;
    camera.position.x += (Math.random() - 0.5) * shake;
    camera.position.y += (Math.random() - 0.5) * shake;
    camera.position.z += (Math.random() - 0.5) * shake;
    camera.rotation.z = (Math.random() - 0.5) * shake * 0.6;

    this.flash.style.opacity = String(Math.max(0, 1 - elapsed / 0.9));

    let fade = 0;
    if (elapsed >= 1.25 && elapsed < 1.6) fade = (elapsed - 1.25) / 0.35;
    else if (elapsed >= 1.6 && elapsed < 2.1) fade = 1;
    else if (elapsed >= 2.1) fade = Math.max(0, 1 - (elapsed - 2.1) / (this.scareTotal - 2.1));
    this.fade.style.opacity = String(fade);

    if (elapsed < 1.6) {
      this.stalker.holdScare(camera);
      camera.fov = 92 + (Math.random() - 0.5) * 4;
    } else {
      camera.fov = this.fov;
    }
    camera.updateProjectionMatrix();

    if (elapsed >= 1.6 && !this.respawned) {
      this.respawned = true;
    }

    if (this.scareTime <= 0) {
      // One life: the scare that finds you ends the run, back to the title.
      this.saveWorld();
      this.game.start(BootScene);
    }
  }

  updateHighlight() {
    if (this.panelOpen) {
      this.highlight.visible = false;
      return;
    }
    const camera = this.game.camera;
    camera.getWorldDirection(this.lookDirection);
    const hit = this.world.raycast(camera.position, this.lookDirection, 6);
    if (hit) {
      this.highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
      this.highlight.visible = true;
    } else {
      this.highlight.visible = false;
    }
  }

  update(dt) {
    const camera = this.game.camera;

    if (!this.ready) {
      this.world.update(this.player.position, 12);
      const stats = this.world.stats(this.player.position);
      const percent = stats.total ? Math.round((stats.built / stats.total) * 100) : 100;
      this.progress.textContent = `Building world… ${percent}%`;
      if (stats.built >= stats.total) {
        this.ready = true;
        this.settleSpawn();
        this.progress.textContent = '';
        this.toast(`Seed: ${this.seed.label}`);
        this.hint.textContent = 'Tap to dig · The hand button switches to building';
        window.setTimeout(() => {
          if (this.hint) this.hint.textContent = '';
        }, 9000);
      }
      this.player.syncCamera(camera);
      return;
    }

    this.world.update(this.player.position, 6);
    this.machines.update(dt);
    this.doors.update(dt, this.player);
    this.sand.update(dt);
    this.furnaces.update(dt);
    if (this.furnaces.changed) {
      this.furnaces.changed = false;
      this.scheduleSave();
    }
    this.saplings.update(dt);

    if (this.doors.changed) {
      this.doors.changed = false;
      this.scheduleSave();
    }

    this.saveTimer -= dt;
    if (this.savePending && this.saveTimer <= 0) {
      this.saveTimer = 0.5;
      this.savePending = false;
      this.saveWorld();
    }

    if (this.hurtTime > 0) {
      this.hurtTime -= dt;
      this.flash.style.opacity = String(Math.max(0, this.hurtTime) * 0.7);
      if (this.hurtTime <= 0) this.flash.style.opacity = '0';
    }

    this.exploreTimer -= dt;
    if (this.exploreTimer <= 0) {
      this.exploreTimer = 0.35;
      this.exploreAround();
    }

    if (this.mapOpen) {
      this.mapTimer -= dt;
      if (this.mapTimer <= 0) {
        this.mapTimer = 0.2;
        this.drawMap();
      }
    }

    // A furnace works on its own, so the screen follows it while it is open.
    if (this.furnaceOpen) {
      this.furnaceTimer -= dt;
      if (this.furnaceTimer <= 0) {
        this.furnaceTimer = 0.2;
        this.renderFurnace();
      }
    }

    if (this.sleepTime > 0) {
      this.updateSleep(dt);
      return;
    }

    if (this.glideTime > 0) {
      this.glideTime = Math.max(0, this.glideTime - dt);
      const t = this.glideDuration > 0 ? 1 - this.glideTime / this.glideDuration : 1;
      const eased = t * t * (3 - 2 * t);
      this.player.position.lerpVectors(this.glideFrom, this.glideTo, eased);
      this.player.velocity.set(0, 0, 0);
      this.player.onGround = this.glideTime <= 0;
      this.player.syncCamera(camera);
      this.updateHighlight();
      return;
    }

    if (this.scareTime > 0) {
      this.updateScare(dt);
      return;
    }

    this.shelterTimer -= dt;
    if (this.shelterTimer <= 0) {
      this.shelterTimer = 0.3;
      const sheltered = this.checkShelter();
      if (sheltered && !this.sheltered) this.toast('Safe house — it cannot get in');
      this.sheltered = sheltered;
    }
    this.safeBadge.style.opacity = this.sheltered ? '1' : '0';

    const keys = this.keys;
    const joyActive = this.joyPointer !== null;
    const keyForward = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0)
      - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const keyStrafe = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0)
      - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const forward = (joyActive ? -this.joyY : 0) + keyForward;
    const strafe = (joyActive ? this.joyX : 0) + keyStrafe;
    const magnitude = Math.hypot(forward, strafe);
    const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight')
      || (joyActive && Math.hypot(this.joyX, this.joyY) > 0.92);

    this.player.update(dt, {
      forward,
      strafe,
      jump: this.jumpHeld || keys.has('Space'),
      sprint,
      frozen: this.panelOpen || this.mapOpen || this.chestOpen || this.furnaceOpen,
    });

    this.machines.carry(this.player);
    this.updateHunger(dt);
    this.updateLava(dt);

    if (this.player.onGround) {
      const bx = Math.floor(this.player.position.x);
      const bz = Math.floor(this.player.position.z);
      const feet = Math.floor(this.player.position.y + 0.05);
      const below = this.world.getBlock(bx, feet - 1, bz);
      if (below === BLOCK.BOUNCY || this.world.getBlock(bx, feet, bz) === BLOCK.BOUNCY) {
        this.player.velocity.y = 14;
        this.player.onGround = false;
        this.audio.bounce();
        haptic('tick');
      }
    }

    this.player.syncCamera(camera);

    const targetFov = magnitude > 0.1 && sprint ? 82 : 74;
    this.fov += (targetFov - this.fov) * Math.min(1, dt * 8);
    camera.fov = this.fov;
    camera.updateProjectionMatrix();

    // The day rolls into night over a few minutes: the sky, the fog and every
    // block darken, torches glow, and the thing in the fog gets faster.
    this.timeOfDay = (this.timeOfDay + dt / this.dayLength) % 1;
    const dusk = smoothstep(0.6, 0.72, this.timeOfDay);
    const dawn = smoothstep(0.95, 1, this.timeOfDay);
    this.night += (dusk * (1 - dawn) - this.night) * Math.min(1, dt * 1.6);

    if (this.night > 0.55 && !this.nightToast) {
      this.nightToast = true;
      this.toast('Night falls — a torch keeps the dark back');
    }
    if (this.night < 0.25) this.nightToast = false;

    this.safeBadge.classList.toggle('night', this.night > 0.5);
    this.torches.update(dt, camera, this.night);

    // A shower rolls over the day on its own: it builds, patters down, soaks the
    // ground and clears. Its lightning only shows at night.
    this.weather.update(dt, camera, this.night, this.sheltered);
    this.lightning.style.opacity = String(this.weather.flash * this.night * 0.8);
    this.ambientLight.intensity = 1.15
      * (1 - this.night * 0.6) * (1 - this.weather.rainLevel * 0.2);
    this.sunLight.intensity = 2.1
      * (1 - this.night * 0.75) * (1 - this.weather.rainLevel * 0.45);

    this.stalker.update(dt, this.player.position, this.player.yaw, this.sheltered, this.night);
    if (!this.stalker.scaring && !this.sheltered && this.stalker.active && this.stalker.distance < 1.5) {
      this.startScare();
      return;
    }

    this.mobs.update(dt, this.player, this.night, this.weather.storm);

    const proximity = this.sheltered ? 0 : this.stalker.proximity;
    this.audio.updateDrone(proximity);
    this.vignette.style.opacity = String(proximity * 0.85);

    this.skyColor.copy(this.daySky).lerp(this.nightSky, this.night);
    // Rain greys the sky and closes the fog in, and the wet ground goes darker.
    this.skyColor.lerp(this.rainSky, this.weather.rainLevel * 0.6);
    this.root.background.copy(this.skyColor).lerp(this.darkSky, proximity * 0.6);
    if (this.weather.flash > 0.01) {
      this.root.background.lerp(this.flashSky, this.weather.flash * 0.9);
    }
    this.root.fog.color.copy(this.root.background);
    this.root.fog.near = 30 - this.night * 12 - this.weather.rainLevel * 8;
    this.root.fog.far = 60 - this.night * 22 - this.weather.rainLevel * 16;
    const shade = (1 - this.night * 0.78) * (1 - this.weather.wetness * 0.18);
    this.world.material.color.setScalar(shade);
    this.world.waterMaterial.color.setScalar(shade);

    this.updateHighlight();
  }

  dispose() {
    for (const element of this.hudElements) element.remove();
    this.hudElements = [];

    window.removeEventListener('keydown', this.keyDown);
    window.removeEventListener('keyup', this.keyUp);
    window.removeEventListener('blur', this.blur);
    window.removeEventListener('pagehide', this.flushSave);
    document.removeEventListener('visibilitychange', this.flushSave);

    this.canvas.removeEventListener('pointerdown', this.onCanvasDown);
    this.canvas.removeEventListener('pointermove', this.onCanvasMove);
    this.canvas.removeEventListener('pointerup', this.onCanvasUp);
    this.canvas.removeEventListener('pointercancel', this.onCanvasUp);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);

    this.joy.removeEventListener('pointerdown', this.onJoyDown);
    this.joy.removeEventListener('pointermove', this.onJoyMove);
    this.joy.removeEventListener('pointerup', this.onJoyUp);
    this.joy.removeEventListener('pointercancel', this.onJoyUp);

    this.weather.dispose();
    this.audio.dispose();
  }
}
