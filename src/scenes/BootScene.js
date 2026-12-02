// The title screen: the game's name, how to play, and the seed the next world
// is raised from.

import * as THREE from 'three';
import { Scene } from '../scene.js';
import { GameScene } from './GameScene.js';
import { readSave } from '../save.js';

export class BootScene extends Scene {
  create() {
    this.root.add(new THREE.AmbientLight(0xffffff, 1.3));
    const light = new THREE.DirectionalLight(0xffffff, 2.1);
    light.position.set(3, 6, 4);
    this.root.add(light);

    this.island = new THREE.Group();
    const dirt = new THREE.MeshStandardMaterial({ color: 0x8a6642, roughness: 0.9 });
    const grass = new THREE.MeshStandardMaterial({ color: 0x6fa84e, roughness: 0.9 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x8a5f38, roughness: 0.9 });
    const leaf = new THREE.MeshStandardMaterial({ color: 0x4f8f3c, roughness: 0.9 });
    const pink = new THREE.MeshStandardMaterial({ color: 0xe39aa4, roughness: 0.9 });
    const pinkLight = new THREE.MeshStandardMaterial({ color: 0xf1b8c0, roughness: 0.9 });

    const blockGeometry = new THREE.BoxGeometry(1, 1, 1);
    const capGeometry = new THREE.BoxGeometry(1, 0.18, 1);

    for (let x = -2; x < 2; x++) {
      for (let z = -2; z < 2; z++) {
        const block = new THREE.Mesh(blockGeometry, dirt);
        block.position.set(x + 0.5, -0.5, z + 0.5);
        this.island.add(block);

        const cap = new THREE.Mesh(capGeometry, grass);
        cap.position.set(x + 0.5, 0.09, z + 0.5);
        this.island.add(cap);
      }
    }

    const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.2, 0.5), wood);
    trunk.position.set(-0.7, 1.3, -0.7);
    this.island.add(trunk);

    const crown = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.8, 1.5), leaf);
    crown.position.set(-0.7, 2.7, -0.7);
    this.island.add(crown);

    const pigBody = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 1.1), pink);
    pigBody.position.set(0.7, 0.42, 0.6);
    this.island.add(pigBody);

    const pigHead = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.5, 0.5), pink);
    pigHead.position.set(0.7, 0.55, 0.0);
    this.island.add(pigHead);

    const pigSnout = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.12), pinkLight);
    pigSnout.position.set(0.7, 0.47, -0.28);
    this.island.add(pigSnout);

    for (const [x, z] of [[0.42, 0.36], [0.98, 0.36], [0.42, 0.84], [0.98, 0.84]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.18), pink);
      leg.position.set(x, 0.17, z);
      this.island.add(leg);
    }

    this.island.rotation.y = -0.5;
    this.root.add(this.island);

    this.saved = readSave();

    this.splash = document.createElement('div');
    this.splash.className = 'splash';

    const inner = document.createElement('div');
    inner.className = 'splash-inner';

    const icon = document.createElement('img');
    icon.className = 'splash-icon';
    icon.src = 'assets/icon.png';
    icon.alt = '';

    const title = document.createElement('h1');
    title.textContent = 'MINESCARE';

    const tagline = document.createElement('p');
    tagline.className = 'tagline';
    tagline.textContent = 'Dig, build, craft — and never stop digging.';

    const list = document.createElement('ul');
    list.className = 'controls';
    const rows = [
      ['Drag the screen', 'look around'],
      ['Tap a block', 'dig it'],
      ['Stick', 'walk — push it far to sprint'],
      ['Place', 'set the selected block'],
      ['Bag', 'blocks, tools and crafting'],
    ];
    for (const [action, description] of rows) {
      const item = document.createElement('li');
      const strong = document.createElement('b');
      strong.textContent = action;
      item.append(strong, document.createTextNode(` — ${description}`));
      list.appendChild(item);
    }

    this.input = document.createElement('input');
    this.input.className = 'seed';
    this.input.type = 'text';
    this.input.placeholder = 'World seed (leave blank for one)';
    this.input.setAttribute('aria-label', 'World seed');
    this.input.maxLength = 24;
    this.input.autocapitalize = 'none';
    this.input.autocomplete = 'off';
    this.input.autocorrect = 'off';
    this.input.spellcheck = false;

    const actions = document.createElement('div');
    actions.className = 'splash-actions';

    if (this.saved) {
      const resume = document.createElement('button');
      resume.type = 'button';
      resume.className = 'play continue';
      resume.textContent = 'Continue';
      resume.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        this.startGame(true);
      });
      actions.appendChild(resume);
    }

    const play = document.createElement('button');
    play.type = 'button';
    play.className = 'play';
    play.textContent = 'New World';
    play.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.startGame(false);
    });
    actions.appendChild(play);

    const note = document.createElement('p');
    note.className = 'note';
    note.textContent = 'The same seed always raises the same hills. Continue restores the last world you changed. Something walks out in the fog — a closed room with a roof and walls keeps it out, and pushing the stick all the way lets you outrun its steps.';

    inner.append(icon, title, tagline, list, this.input, actions, note);
    this.splash.appendChild(inner);

    const hud = document.getElementById('hud');
    hud.appendChild(this.splash);

    this.started = false;
    this.onKey = (event) => {
      if (document.activeElement === this.input) {
        if (event.code === 'Enter' || event.code === 'NumpadEnter') {
          event.preventDefault();
          this.startGame(false);
        }
        return;
      }
      if (event.code === 'KeyC' && this.saved) {
        event.preventDefault();
        this.startGame(true);
        return;
      }
      if (event.code === 'Enter' || event.code === 'Space' || event.code === 'NumpadEnter') {
        event.preventDefault();
        this.startGame(false);
      }
    };
    window.addEventListener('keydown', this.onKey);
  }

  startGame(continueSaved = false) {
    if (this.started) return;
    this.started = true;
    this.splash.classList.add('hidden');
    if (continueSaved && this.saved) this.game.start(GameScene, '', this.saved);
    else this.game.start(GameScene, this.input ? this.input.value : '');
  }

  update(dt) {
    if (!this.island) return;
    this.island.rotation.y += dt * 0.35;
    this.island.position.y = Math.sin(this.island.rotation.y * 1.4) * 0.06;
  }

  resize(width, height) {
    const camera = this.game.camera;
    camera.position.set(0, 2.6, width < height ? 9.5 : 8);
    camera.lookAt(0, 0.9, 0);
  }

  dispose() {
    window.removeEventListener('keydown', this.onKey);
    this.splash.remove();
  }
}
