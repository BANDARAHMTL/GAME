import * as THREE from 'three';
import {
  WORLD_SIZE, HOUSE_SPECS, houseCenter, HOUSE_SETBACK,
  roadX, heightAt, distanceToRoad, distanceToNearestHouse,
} from './layout.js';
import { mulberry32, createInstanced } from './utils.js';

// Small details: rocks, bushes and wooden fences (all instanced = cheap).
export function createProps(scene, { isMobile }) {
  const rng = mulberry32(2024);

  // ---- Rocks ----
  const rocks = [];
  while (rocks.length < (isMobile ? 30 : 50)) {
    const x = (rng() * 2 - 1) * (WORLD_SIZE - 6);
    const z = (rng() * 2 - 1) * (WORLD_SIZE - 6);
    if (distanceToRoad(x, z) < 3.8 || distanceToNearestHouse(x, z) < 5.5) continue;
    const s = 0.3 + rng() * rng() * 1.6;
    rocks.push({
      pos: new THREE.Vector3(x, heightAt(x, z) + s * 0.2, z),
      ry: rng() * 6.28, rx: rng() * 0.4, rz: rng() * 0.4,
      scale: [s, s * 0.6, s * (0.8 + rng() * 0.4)],
      tint: 0.7 + rng() * 0.5,
    });
  }
  scene.add(createInstanced(
    new THREE.DodecahedronGeometry(1, 0),
    new THREE.MeshLambertMaterial({ color: 0x555a5f, flatShading: true }),
    rocks, { receive: true }
  ));

  // ---- Bushes ----
  const bushes = [];
  while (bushes.length < (isMobile ? 40 : 70)) {
    const x = (rng() * 2 - 1) * (WORLD_SIZE - 6);
    const z = (rng() * 2 - 1) * (WORLD_SIZE - 6);
    if (distanceToRoad(x, z) < 4.2 || distanceToNearestHouse(x, z) < 5.5) continue;
    const s = 0.5 + rng() * 0.8;
    bushes.push({
      pos: new THREE.Vector3(x, heightAt(x, z) + s * 0.3, z),
      ry: rng() * 6.28,
      scale: [s * 1.2, s * 0.8, s * 1.2],
      tint: 0.6 + rng() * 0.6,
    });
  }
  scene.add(createInstanced(
    new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshLambertMaterial({ color: 0x1d3d22, flatShading: true }),
    bushes
  ));

  // ---- Fences ----
  const posts = [], rails = [];
  for (const spec of HOUSE_SPECS) {
    const c = houseCenter(spec);
    const half = spec.w / 2 + 1.6;
    const roadSide = (z) => roadX(z) + spec.side * 6.2;
    // front fence along the road, with a gap (gate) in the middle
    fenceLine(roadSide(c.z - half), c.z - half, roadSide(c.z + half), c.z + half, rng, posts, rails, [0.42, 0.58]);
    // side fences running back toward the house
    for (const sz of [-half, half]) {
      fenceLine(roadSide(c.z + sz), c.z + sz, c.x, c.z + sz, rng, posts, rails, null);
    }
  }
  const fenceMat = new THREE.MeshLambertMaterial({ color: 0x3b2e24, flatShading: true });
  scene.add(createInstanced(new THREE.BoxGeometry(0.14, 1.3, 0.14), fenceMat, posts, { receive: true }));
  scene.add(createInstanced(new THREE.BoxGeometry(1, 0.09, 0.06), fenceMat, rails, { receive: true }));

  return { rocks: rocks.length, bushes: bushes.length, fencePosts: posts.length };
}

// Adds posts and rails between two points. Some parts are randomly broken/missing.
function fenceLine(x1, z1, x2, z2, rng, posts, rails, gap) {
  const dx = x2 - x1, dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  const n = Math.max(1, Math.round(len / 1.7));
  const step = len / n;
  const ry = Math.atan2(-dz, dx); // local X axis points along the fence
  const inGap = (t) => gap && t > gap[0] && t < gap[1];

  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (inGap(t) || rng() < 0.08) continue;
    const x = x1 + dx * t, z = z1 + dz * t;
    const hgt = 0.8 + rng() * 0.5;
    posts.push({
      pos: new THREE.Vector3(x, heightAt(x, z) + hgt / 2 - 0.1, z),
      ry, rz: (rng() - 0.5) * 0.15, rx: (rng() - 0.5) * 0.1,
      scale: [1, hgt / 1.3, 1],
      tint: 0.7 + rng() * 0.5,
    });
  }
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    if (inGap(t)) continue;
    const x = x1 + dx * t, z = z1 + dz * t;
    const y = heightAt(x, z);
    for (const level of [0.35, 0.8]) {
      if (rng() < 0.2) continue; // missing rail
      rails.push({
        pos: new THREE.Vector3(x, y + level, z),
        ry, rz: (rng() - 0.5) * (rng() < 0.15 ? 0.7 : 0.08),
        scale: [step, 1, 1],
        tint: 0.7 + rng() * 0.5,
      });
    }
  }
}
