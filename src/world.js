// The voxel world: blocks in chunks, a deterministic terrain, the tree that grows
// on it, and the mesh that draws it all in a handful of draw calls.
//
// Three has no world, no chunks and no collision: the ground is this file.

import * as THREE from 'three';
import { BLOCK, BLOCK_INFO, isSolid, hittable } from './blocks.js';
import { fbm, hashInt } from './noise.js';

export const CHUNK_SIZE = 16;
export const WORLD_HEIGHT = 48;
export const RENDER_RADIUS = 4;
export const SEA_LEVEL = 12;

const DEFAULT_SEED = 48271;
const CHUNK_VOLUME = CHUNK_SIZE * CHUNK_SIZE * WORLD_HEIGHT;

// One face of a cube: which way it points, how bright it is, its four corners in
// the chunk's local space, and which atlas corner each vertex takes. Corners are
// wound counter-clockwise seen from outside, which is what the renderer culls by.
const FACES = [
  {
    dir: [1, 0, 0], kind: 'side', light: 0.84,
    corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]],
    uvs: [[1, 0], [0, 0], [0, 1], [1, 1]],
  },
  {
    dir: [-1, 0, 0], kind: 'side', light: 0.72,
    corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
  },
  {
    dir: [0, 1, 0], kind: 'top', light: 1,
    corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]],
    uvs: [[0, 1], [1, 1], [1, 0], [0, 0]],
  },
  {
    dir: [0, -1, 0], kind: 'bottom', light: 0.5,
    corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
  },
  {
    dir: [0, 0, 1], kind: 'side', light: 0.94,
    corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
  },
  {
    dir: [0, 0, -1], kind: 'side', light: 0.64,
    corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
  },
];

export class World {
  constructor(scene, atlas, seed = DEFAULT_SEED) {
    this.scene = scene;
    this.atlas = atlas;
    // The same seed always raises the same hills, so a world can be typed and
    // found again later.
    this.seed = seed >>> 0;
    this.chunks = new Map();

    // Every block the player has changed, by position, so the world can be
    // written down and raised again on the next launch.
    this.changes = new Map();

    // One material for every chunk: vertex colours bake the little bit of shading
    // each face gets, so no light has to run over a million triangles.
    this.material = new THREE.MeshBasicMaterial({
      map: atlas.texture,
      vertexColors: true,
      fog: true,
    });

    // Water is see-through, so it gets its own pass: drawn after the solid
    // ground and never writing depth, so the lake bed stays visible below it.
    this.waterMaterial = new THREE.MeshBasicMaterial({
      map: atlas.texture,
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: true,
    });

    // Lava gets a pass of its own as well: it is solid rock, so it hides what is
    // under it, and it is never darkened, so a pool keeps glowing at night.
    this.lavaMaterial = new THREE.MeshBasicMaterial({
      map: atlas.texture,
      vertexColors: true,
      fog: true,
    });

    // Every tile a block can show, resolved once instead of per face.
    this.rects = {};
    for (const info of Object.values(BLOCK_INFO)) {
      for (const tile of Object.values(info.tiles)) {
        if (!this.rects[tile]) this.rects[tile] = atlas.uv(tile);
      }
    }

    // The chunks to keep loaded, nearest first, so the ground under the player
    // arrives before the horizon does.
    this.offsets = [];
    const limit = (RENDER_RADIUS + 0.5) ** 2;
    for (let dx = -RENDER_RADIUS; dx <= RENDER_RADIUS; dx++) {
      for (let dz = -RENDER_RADIUS; dz <= RENDER_RADIUS; dz++) {
        const distance = dx * dx + dz * dz;
        if (distance <= limit) this.offsets.push({ dx, dz, distance });
      }
    }
    this.offsets.sort((a, b) => a.distance - b.distance);
  }

  key(cx, cz) {
    return `${cx},${cz}`;
  }

  offsetFor(lx, lz, y) {
    return (lx * CHUNK_SIZE + lz) * WORLD_HEIGHT + y;
  }

  heightAt(x, z) {
    const broad = fbm(x * 0.0085, z * 0.0085, this.seed, 3);
    const detail = fbm(x * 0.04, z * 0.04, this.seed + 17, 2);
    const height = 10 + broad * 18 + detail * 4;
    return Math.max(3, Math.min(WORLD_HEIGHT - 12, Math.floor(height)));
  }

  ensureChunk(cx, cz) {
    const key = this.key(cx, cz);
    let chunk = this.chunks.get(key);
    if (!chunk) {
      chunk = {
        cx,
        cz,
        data: new Uint8Array(CHUNK_VOLUME),
        mesh: null,
        waterMesh: null,
        lavaMesh: null,
        built: false,
        dirty: true,
      };
      this.chunks.set(key, chunk);
      this.generate(chunk);
    }
    return chunk;
  }

  generate(chunk) {
    const { cx, cz, data } = chunk;

    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        const x = cx * CHUNK_SIZE + lx;
        const z = cz * CHUNK_SIZE + lz;
        const top = this.heightAt(x, z);
        for (let y = 0; y <= top; y++) {
          let id = BLOCK.STONE;
          if (y === top) {
            if (top <= SEA_LEVEL + 1) {
              // A shore of sand with patches of loose gravel in it.
              id = hashInt(x, z, this.seed + 211) > 0.7 ? BLOCK.GRAVEL : BLOCK.SAND;
            } else if (top >= 30) {
              id = BLOCK.STONE;
            } else {
              id = BLOCK.GRASS;
            }
          } else if (y > top - 4) {
            id = BLOCK.DIRT;
          }
          data[this.offsetFor(lx, lz, y)] = id;
        }
        // A low place fills with water up to the waterline, so the ground is
        // grass, sand or stone, or a lake on top of it.
        for (let y = top + 1; y <= SEA_LEVEL; y++) {
          data[this.offsetFor(lx, lz, y)] = BLOCK.WATER;
        }
        // Ores hide in the stone under the hills: coal in small flecks and
        // iron in rarer ones, both out of sight until a stone pickaxe breaks
        // in from above.
        for (let y = 2; y <= top - 5; y++) {
          const roll = hashInt(x * 7 + y * 13, z, this.seed + 137);
          if (roll > 0.9985) {
            data[this.offsetFor(lx, lz, y)] = BLOCK.IRON_ORE;
          } else if (roll > 0.995) {
            data[this.offsetFor(lx, lz, y)] = BLOCK.COAL_ORE;
          }
        }
      }
    }

    // Trees are chosen by the column alone, and the padded ring visits every
    // trunk whose canopy can reach into this chunk. Two neighbouring chunks
    // therefore grow exactly the same tree across their border.
    const originX = cx * CHUNK_SIZE;
    const originZ = cz * CHUNK_SIZE;

    const setLocal = (x, y, z, id) => {
      const lx = x - originX;
      const lz = z - originZ;
      if (lx < 0 || lx >= CHUNK_SIZE || lz < 0 || lz >= CHUNK_SIZE) return;
      if (y < 0 || y >= WORLD_HEIGHT) return;
      data[this.offsetFor(lx, lz, y)] = id;
    };

    for (let x = originX - 2; x <= originX + CHUNK_SIZE + 1; x++) {
      for (let z = originZ - 2; z <= originZ + CHUNK_SIZE + 1; z++) {
        if (hashInt(x, z, this.seed + 71) < 0.988) continue;
        const top = this.heightAt(x, z);
        if (top <= SEA_LEVEL + 1 || top >= 30) continue;

        const baseY = top + 1;
        const speciesRoll = hashInt(x, z, this.seed + 223);
        const species = speciesRoll > 0.82 ? 'pine' : speciesRoll > 0.62 ? 'apple' : 'oak';

        if (species === 'pine') {
          const trunk = 6 + Math.floor(hashInt(x, z, this.seed + 91) * 3);
          if (baseY + trunk + 1 >= WORLD_HEIGHT) continue;
          for (let i = 0; i < trunk; i++) setLocal(x, baseY + i, z, BLOCK.LOG_PINE);
          for (let layer = 0; layer < 5; layer++) {
            const y = baseY + trunk - 1 - layer;
            const radius = layer < 2 ? 2 : layer < 4 ? 1 : 0;
            for (let ox = -radius; ox <= radius; ox++) {
              for (let oz = -radius; oz <= radius; oz++) {
                if (Math.abs(ox) === radius && Math.abs(oz) === radius) continue;
                if (ox === 0 && oz === 0) continue;
                setLocal(x + ox, y, z + oz, BLOCK.LEAVES_PINE);
              }
            }
          }
          setLocal(x, baseY + trunk, z, BLOCK.LEAVES_PINE);
          continue;
        }

        const trunk = (species === 'apple' ? 3 : 4)
          + Math.floor(hashInt(x, z, this.seed + 91) * 3);
        if (baseY + trunk + 2 >= WORLD_HEIGHT) continue;
        for (let i = 0; i < trunk; i++) setLocal(x, baseY + i, z, BLOCK.LOG);

        const leaves = species === 'apple' ? BLOCK.LEAVES_APPLE : BLOCK.LEAVES;
        const leafBase = baseY + trunk - 2;
        for (let dy = 0; dy < 4; dy++) {
          const y = leafBase + dy;
          const radius = dy < 2 ? 2 : 1;
          for (let ox = -radius; ox <= radius; ox++) {
            for (let oz = -radius; oz <= radius; oz++) {
              if (radius === 2 && Math.abs(ox) === 2 && Math.abs(oz) === 2) continue;
              if (radius === 1 && Math.abs(ox) + Math.abs(oz) > 1) continue;
              if (ox === 0 && oz === 0 && dy < 2) continue;
              setLocal(x + ox, y, z + oz, leaves);
            }
          }
        }
        if (species === 'apple') {
          for (const [ox, oz] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) {
            if (hashInt(x + ox, z + oz, this.seed + 227) > 0.55) continue;
            setLocal(x + ox, leafBase, z + oz, BLOCK.APPLE);
          }
        }
      }
    }

    // Small pools of lava open in the hills here and there: the ground sinks
    // into a shallow hollow and molten rock fills it, glowing in the dark. Where
    // a pool lies comes from the seed alone, so the same seed always shows the
    // same rock, and two neighbouring chunks melt the same pool across their
    // border, each drawing the part that falls inside its own cells.
    const poolCell = 26;
    const firstPoolX = Math.floor((originX - 4) / poolCell);
    const lastPoolX = Math.floor((originX + CHUNK_SIZE + 3) / poolCell);
    const firstPoolZ = Math.floor((originZ - 4) / poolCell);
    const lastPoolZ = Math.floor((originZ + CHUNK_SIZE + 3) / poolCell);

    for (let px = firstPoolX; px <= lastPoolX; px++) {
      for (let pz = firstPoolZ; pz <= lastPoolZ; pz++) {
        if (hashInt(px, pz, this.seed + 401) > 0.45) continue;

        const poolX = px * poolCell + 4
          + Math.floor(hashInt(px, pz, this.seed + 409) * (poolCell - 8));
        const poolZ = pz * poolCell + 4
          + Math.floor(hashInt(px, pz, this.seed + 419) * (poolCell - 8));
        const radius = 1.5 + hashInt(px, pz, this.seed + 421) * 1.5;

        const middle = this.heightAt(poolX, poolZ);
        if (middle < SEA_LEVEL + 2 || middle > 24) continue;

        const reach = Math.ceil(radius);
        for (let ox = -reach; ox <= reach; ox++) {
          for (let oz = -reach; oz <= reach; oz++) {
            if (ox * ox + oz * oz > radius * radius) continue;
            const x = poolX + ox;
            const z = poolZ + oz;
            const top = this.heightAt(x, z);
            if (top < SEA_LEVEL + 2) continue;
            if (Math.abs(top - middle) > 1) continue;

            // A hollow one block deep, with the rim of grass standing around
            // it, and the air above cleared so no tree grows out of the rock.
            setLocal(x, top, z, BLOCK.AIR);
            setLocal(x, top - 1, z, BLOCK.LAVA);
            for (let y = top + 1; y <= top + 6; y++) setLocal(x, y, z, BLOCK.AIR);
          }
        }
      }
    }
  }

  getBlock(x, y, z) {
    if (y < 0 || y >= WORLD_HEIGHT) return BLOCK.AIR;
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const chunk = this.ensureChunk(cx, cz);
    const lx = x - cx * CHUNK_SIZE;
    const lz = z - cz * CHUNK_SIZE;
    return chunk.data[this.offsetFor(lx, lz, y)];
  }

  setBlock(x, y, z, id) {
    if (y < 0 || y >= WORLD_HEIGHT) return;
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const chunk = this.ensureChunk(cx, cz);
    const lx = x - cx * CHUNK_SIZE;
    const lz = z - cz * CHUNK_SIZE;
    chunk.data[this.offsetFor(lx, lz, y)] = id;
    this.changes.set(`${x},${y},${z}`, [x, y, z, id]);

    // A block on a chunk border hides or reveals a face in the chunk beside it,
    // so the neighbour has to be rebuilt too or a hole stays in the hillside.
    this.markDirty(cx, cz);
    if (lx === 0) this.markDirty(cx - 1, cz);
    if (lx === CHUNK_SIZE - 1) this.markDirty(cx + 1, cz);
    if (lz === 0) this.markDirty(cx, cz - 1);
    if (lz === CHUNK_SIZE - 1) this.markDirty(cx, cz + 1);
  }

  markDirty(cx, cz) {
    const chunk = this.chunks.get(this.key(cx, cz));
    if (chunk) chunk.dirty = true;
  }

  changesArray() {
    return [...this.changes.values()];
  }

  // Writes the saved blocks back over the generated ground, before the first
  // chunk is drawn.
  restoreChanges(entries) {
    if (!Array.isArray(entries)) return;
    for (const entry of entries) {
      if (!Array.isArray(entry) || entry.length !== 4) continue;
      const [x, y, z, id] = entry;
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
      this.setBlock(Math.floor(x), Math.floor(y), Math.floor(z), id | 0);
    }
  }

  highestSolid(x, z) {
    const bx = Math.floor(x);
    const bz = Math.floor(z);
    for (let y = WORLD_HEIGHT - 1; y >= 0; y--) {
      if (isSolid(this.getBlock(bx, y, bz))) return y;
    }
    return 0;
  }

  // The top of the ground under a point, found by looking down from it. Used by
  // everything that walks: a creature snaps to this instead of falling forever.
  groundBelow(x, y, z) {
    const bx = Math.floor(x);
    const bz = Math.floor(z);
    const start = Math.min(WORLD_HEIGHT - 1, Math.floor(y + 0.05));
    for (let by = start; by >= 0; by--) {
      if (isSolid(this.getBlock(bx, by, bz))) return by + 1;
    }
    return 0;
  }

  buildMesh(chunk) {
    const { cx, cz, data } = chunk;
    const positions = [];
    const normals = [];
    const uvs = [];
    const colors = [];
    const indices = [];

    const waterPositions = [];
    const waterUvs = [];
    const waterColors = [];
    const waterIndices = [];

    const lavaPositions = [];
    const lavaUvs = [];
    const lavaColors = [];
    const lavaIndices = [];

    // Water and lava are both drawn the same way, each into its own pass: an
    // object per pass keeps the face loop below out of a nest of ifs.
    const waterLayers = {
      positions: waterPositions,
      uvs: waterUvs,
      colors: waterColors,
      indices: waterIndices,
    };
    const lavaLayers = {
      positions: lavaPositions,
      uvs: lavaUvs,
      colors: lavaColors,
      indices: lavaIndices,
    };

    // Neighbouring chunks are generated on demand, so a face at the border sees
    // the true block beside it instead of a seam of air.
    const blockAt = (x, y, z) => {
      if (y < 0 || y >= WORLD_HEIGHT) return BLOCK.AIR;
      const ncx = Math.floor(x / CHUNK_SIZE);
      const ncz = Math.floor(z / CHUNK_SIZE);
      if (ncx === cx && ncz === cz) {
        return data[this.offsetFor(x - cx * CHUNK_SIZE, z - cz * CHUNK_SIZE, y)];
      }
      const neighbor = this.ensureChunk(ncx, ncz);
      return neighbor.data[this.offsetFor(x - ncx * CHUNK_SIZE, z - ncz * CHUNK_SIZE, y)];
    };

    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        for (let y = 0; y < WORLD_HEIGHT; y++) {
          const id = data[this.offsetFor(lx, lz, y)];
          // A door, a trapdoor and a bed are drawn as their own meshes, so the
          // block itself never becomes a cube.
          if (id === BLOCK.DOOR || id === BLOCK.DOOR_OPEN
            || id === BLOCK.TRAPDOOR || id === BLOCK.TRAPDOOR_OPEN
            || id === BLOCK.BED || id === BLOCK.LIFT) continue;
          const isWater = id === BLOCK.WATER;
          const isLava = id === BLOCK.LAVA;
          if (!isWater && !isLava && !isSolid(id)) continue;
          const info = BLOCK_INFO[id];
          if (!info) continue;

          const x = cx * CHUNK_SIZE + lx;
          const z = cz * CHUNK_SIZE + lz;

          for (let f = 0; f < FACES.length; f++) {
            const face = FACES[f];
            const neighbor = blockAt(
              x + face.dir[0],
              y + face.dir[1],
              z + face.dir[2]
            );
            const rect = this.rects[info.tiles[face.kind]];

            // Water and lava are drawn in their own passes, and only where
            // they touch the air: the inside of a lake is never drawn.
            if (isWater || isLava) {
              if (neighbor !== BLOCK.AIR) continue;
              const layers = isLava ? lavaLayers : waterLayers;
              const start = layers.positions.length / 3;
              for (let i = 0; i < 4; i++) {
                const corner = face.corners[i];
                const pick = face.uvs[i];
                layers.positions.push(
                  lx + corner[0],
                  y + corner[1],
                  lz + corner[2]
                );
                layers.uvs.push(
                  pick[0] === 0 ? rect.u0 : rect.u1,
                  pick[1] === 0 ? rect.v0 : rect.v1
                );
                layers.colors.push(face.light, face.light, face.light);
              }
              layers.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
              continue;
            }

            if (isSolid(neighbor)) continue;

            const start = positions.length / 3;
            for (let i = 0; i < 4; i++) {
              const corner = face.corners[i];
              const pick = face.uvs[i];
              // The block's own place in the chunk, plus the corner of its
              // face: without this every face piles up at the chunk's corner
              // and the land becomes a few tiny cubes far apart.
              positions.push(
                lx + corner[0],
                y + corner[1],
                lz + corner[2]
              );
              normals.push(face.dir[0], face.dir[1], face.dir[2]);
              uvs.push(
                pick[0] === 0 ? rect.u0 : rect.u1,
                pick[1] === 0 ? rect.v0 : rect.v1
              );
              colors.push(face.light, face.light, face.light);
            }
            indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
          }
        }
      }
    }

    if (chunk.mesh) {
      this.scene.remove(chunk.mesh);
      chunk.mesh.geometry.dispose();
      chunk.mesh = null;
    }
    if (chunk.waterMesh) {
      this.scene.remove(chunk.waterMesh);
      chunk.waterMesh.geometry.dispose();
      chunk.waterMesh = null;
    }
    if (chunk.lavaMesh) {
      this.scene.remove(chunk.lavaMesh);
      chunk.lavaMesh.geometry.dispose();
      chunk.lavaMesh = null;
    }

    chunk.built = true;
    chunk.dirty = false;

    if (positions.length > 0) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geometry.setIndex(indices);
      geometry.computeBoundingSphere();

      const mesh = new THREE.Mesh(geometry, this.material);
      mesh.position.set(cx * CHUNK_SIZE, 0, cz * CHUNK_SIZE);
      this.scene.add(mesh);
      chunk.mesh = mesh;
    }

    if (waterPositions.length > 0) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(waterPositions, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(waterUvs, 2));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(waterColors, 3));
      geometry.setIndex(waterIndices);
      geometry.computeBoundingSphere();

      const waterMesh = new THREE.Mesh(geometry, this.waterMaterial);
      waterMesh.position.set(cx * CHUNK_SIZE, 0, cz * CHUNK_SIZE);
      this.scene.add(waterMesh);
      chunk.waterMesh = waterMesh;
    }

    if (lavaPositions.length > 0) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(lavaPositions, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(lavaUvs, 2));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(lavaColors, 3));
      geometry.setIndex(lavaIndices);
      geometry.computeBoundingSphere();

      const lavaMesh = new THREE.Mesh(geometry, this.lavaMaterial);
      lavaMesh.position.set(cx * CHUNK_SIZE, 0, cz * CHUNK_SIZE);
      this.scene.add(lavaMesh);
      chunk.lavaMesh = lavaMesh;
    }
  }

  // Keeps the ground generated and drawn around a point, a little at a time so
  // no single frame carries the whole world and the game stays smooth.
  update(center, budgetMs = 6) {
    const pcx = Math.floor(center.x / CHUNK_SIZE);
    const pcz = Math.floor(center.z / CHUNK_SIZE);

    for (const [key, chunk] of this.chunks) {
      if (Math.abs(chunk.cx - pcx) > RENDER_RADIUS + 2 || Math.abs(chunk.cz - pcz) > RENDER_RADIUS + 2) {
        if (chunk.mesh) {
          this.scene.remove(chunk.mesh);
          chunk.mesh.geometry.dispose();
        }
        if (chunk.waterMesh) {
          this.scene.remove(chunk.waterMesh);
          chunk.waterMesh.geometry.dispose();
        }
        if (chunk.lavaMesh) {
          this.scene.remove(chunk.lavaMesh);
          chunk.lavaMesh.geometry.dispose();
        }
        this.chunks.delete(key);
      }
    }

    const start = performance.now();
    for (const { dx, dz } of this.offsets) {
      const chunk = this.ensureChunk(pcx + dx, pcz + dz);
      if (chunk.built && !chunk.dirty) continue;
      this.buildMesh(chunk);
      if (performance.now() - start > budgetMs) break;
    }
  }

  stats(center) {
    const pcx = Math.floor(center.x / CHUNK_SIZE);
    const pcz = Math.floor(center.z / CHUNK_SIZE);
    let total = 0;
    let built = 0;
    for (const { dx, dz } of this.offsets) {
      total++;
      const chunk = this.chunks.get(this.key(pcx + dx, pcz + dz));
      if (chunk && chunk.built && !chunk.dirty) built++;
    }
    return { built, total };
  }

  // Walks the voxel grid along a ray, like a cursor over a spreadsheet, and
  // returns the first block it enters that `accept` lets through — by default
  // anything the crosshair can land on, and a bucket asks for the lake instead.
  raycast(origin, direction, maxDistance = 6, accept = hittable) {
    let x = Math.floor(origin.x);
    let y = Math.floor(origin.y);
    let z = Math.floor(origin.z);

    const stepX = direction.x > 0 ? 1 : direction.x < 0 ? -1 : 0;
    const stepY = direction.y > 0 ? 1 : direction.y < 0 ? -1 : 0;
    const stepZ = direction.z > 0 ? 1 : direction.z < 0 ? -1 : 0;

    const deltaX = direction.x !== 0 ? Math.abs(1 / direction.x) : Infinity;
    const deltaY = direction.y !== 0 ? Math.abs(1 / direction.y) : Infinity;
    const deltaZ = direction.z !== 0 ? Math.abs(1 / direction.z) : Infinity;

    let maxX = stepX !== 0
      ? (stepX > 0 ? x + 1 - origin.x : origin.x - x) * deltaX
      : Infinity;
    let maxY = stepY !== 0
      ? (stepY > 0 ? y + 1 - origin.y : origin.y - y) * deltaY
      : Infinity;
    let maxZ = stepZ !== 0
      ? (stepZ > 0 ? z + 1 - origin.z : origin.z - z) * deltaZ
      : Infinity;

    let normal = [0, 1, 0];
    let travelled = 0;

    while (travelled <= maxDistance) {
      const id = this.getBlock(x, y, z);
      if (accept(id)) return { x, y, z, id, normal };

      if (maxX < maxY && maxX < maxZ) {
        x += stepX;
        travelled = maxX;
        maxX += deltaX;
        normal = [stepX > 0 ? -1 : 1, 0, 0];
      } else if (maxY < maxZ) {
        y += stepY;
        travelled = maxY;
        maxY += deltaY;
        normal = [0, stepY > 0 ? -1 : 1, 0];
      } else {
        z += stepZ;
        travelled = maxZ;
        maxZ += deltaZ;
        normal = [0, 0, stepZ > 0 ? -1 : 1];
      }
    }

    return null;
  }
}
