// Torches: a burning stick standing in a block cell, with a warm glow that
// pushes the dark back. The world at night is darkened by its material, so the
// glow is drawn additively on top of it: a halo around the flame and a pool of
// light on the ground.
//
// No shader, no light in the world passes through: additive planes are cheap
// and read as a glow on a phone.

import * as THREE from 'three';

function makeGlowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const center = size / 2;
  const gradient = context.createRadialGradient(center, center, 2, center, center, center);
  gradient.addColorStop(0, 'rgba(255, 248, 218, 1)');
  gradient.addColorStop(0.3, 'rgba(255, 196, 96, 0.6)');
  gradient.addColorStop(0.65, 'rgba(255, 138, 40, 0.22)');
  gradient.addColorStop(1, 'rgba(255, 110, 20, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class Torches {
  constructor(scene) {
    this.scene = scene;
    this.time = 0;
    this.items = new Map();

    this.glowTexture = makeGlowTexture();
    this.postGeometry = new THREE.BoxGeometry(0.1, 0.62, 0.1);
    this.flameGeometry = new THREE.BoxGeometry(0.18, 0.22, 0.18);
    this.poolGeometry = new THREE.PlaneGeometry(6.4, 6.4);
    this.haloGeometry = new THREE.PlaneGeometry(2.4, 2.4);
    this.postMaterial = new THREE.MeshLambertMaterial({ color: 0x51381f });
    this.flameMaterial = new THREE.MeshBasicMaterial({ color: 0xffe6a0, fog: false });
  }

  key(x, y, z) {
    return `${x},${y},${z}`;
  }

  add(x, y, z) {
    const key = this.key(x, y, z);
    if (this.items.has(key)) return;

    const group = new THREE.Group();
    group.position.set(x + 0.5, y, z + 0.5);

    const post = new THREE.Mesh(this.postGeometry, this.postMaterial);
    post.position.y = 0.31;
    group.add(post);

    const flame = new THREE.Mesh(this.flameGeometry, this.flameMaterial);
    flame.position.y = 0.68;
    group.add(flame);

    const haloMaterial = new THREE.MeshBasicMaterial({
      map: this.glowTexture,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const halo = new THREE.Mesh(this.haloGeometry, haloMaterial);
    halo.position.y = 0.72;
    group.add(halo);

    const poolMaterial = new THREE.MeshBasicMaterial({
      map: this.glowTexture,
      transparent: true,
      opacity: 0.4,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const pool = new THREE.Mesh(this.poolGeometry, poolMaterial);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.03;
    group.add(pool);

    this.scene.add(group);
    this.items.set(key, {
      group,
      halo,
      haloMaterial,
      pool,
      poolMaterial,
      flame,
      phase: Math.random() * Math.PI * 2,
    });
  }

  remove(x, y, z) {
    const key = this.key(x, y, z);
    const torch = this.items.get(key);
    if (!torch) return;
    this.items.delete(key);
    this.scene.remove(torch.group);
    torch.haloMaterial.dispose();
    torch.poolMaterial.dispose();
  }

  update(dt, camera, night) {
    this.time += dt;
    const strength = 0.16 + night * 0.84;

    for (const torch of this.items.values()) {
      const flicker = 0.88
        + Math.sin(this.time * 9 + torch.phase) * 0.07
        + Math.sin(this.time * 23 + torch.phase * 2) * 0.05;

      torch.haloMaterial.opacity = 0.55 * strength * flicker;
      torch.poolMaterial.opacity = 0.42 * strength * flicker;
      torch.halo.quaternion.copy(camera.quaternion);
      torch.flame.scale.set(0.9 + flicker * 0.25, 0.9 + flicker * 0.35, 0.9 + flicker * 0.25);
    }
  }
}
