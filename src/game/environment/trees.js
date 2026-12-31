import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WORLD_SIZE, heightAt, distanceToRoad, distanceToNearestHouse } from './layout.js';
import { mulberry32, colored, createInstanced } from './utils.js';
import { createInstancedFromModel } from './models.js';

// Low-poly pine trees and bare dead trees. Each type is ONE merged geometry
// drawn with InstancedMesh, so 100+ trees cost only a couple of draw calls.
function pineGeometry() {
  const parts = [
    colored(new THREE.CylinderGeometry(0.2, 0.3, 2, 5).translate(0, 1, 0), 0x3a2a1c),
    colored(new THREE.ConeGeometry(1.6, 3.2, 6).translate(0, 3.2, 0), 0x16301e),
    colored(new THREE.ConeGeometry(1.2, 2.6, 6).translate(0, 5.0, 0), 0x1a3822),
    colored(new THREE.ConeGeometry(0.8, 2.0, 6).translate(0, 6.5, 0), 0x1e4026),
  ];
  return mergeGeometries(parts);
}

function deadTreeGeometry() {
  const wood = 0x2c2622;
  const parts = [
    colored(new THREE.CylinderGeometry(0.1, 0.3, 4.5, 5).translate(0, 2.25, 0), wood),
    colored(new THREE.CylinderGeometry(0.04, 0.11, 1.9, 4).translate(0, 0.95, 0).rotateZ(-0.9).translate(0, 3.0, 0), wood),
    colored(new THREE.CylinderGeometry(0.04, 0.1, 1.6, 4).translate(0, 0.8, 0).rotateZ(0.8).rotateY(1.2).translate(0, 3.8, 0), wood),
    colored(new THREE.CylinderGeometry(0.03, 0.08, 1.2, 4).translate(0, 0.6, 0).rotateZ(-0.7).rotateY(-0.6).translate(0, 2.2, 0), wood),
  ];
  return mergeGeometries(parts);
}

// Decides where trees go (same layout every load).
function planTrees(pineTarget, deadTarget, scaleRange) {
  const rng = mulberry32(42);
  const pines = [], dead = [], placed = [];

  const tryPlace = (list, target, minGap, [sMin, sMax]) => {
    let attempts = 0;
    while (list.length < target && attempts++ < 4000) {
      const x = (rng() * 2 - 1) * (WORLD_SIZE - 4);
      const z = (rng() * 2 - 1) * (WORLD_SIZE - 4);
      if (distanceToRoad(x, z) < 6) continue;
      if (distanceToNearestHouse(x, z) < 8) continue;
      // more trees far from the center, so the village center stays open
      const r = Math.hypot(x, z);
      if (rng() > 0.25 + 0.75 * THREE.MathUtils.smoothstep(r, 12, 50)) continue;
      if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < minGap)) continue;
      placed.push({ x, z });
      const s = sMin + rng() * (sMax - sMin); // random size
      list.push({
        pos: new THREE.Vector3(x, heightAt(x, z), z),
        ry: rng() * Math.PI * 2, // random rotation
        rz: (rng() - 0.5) * 0.08,
        scale: [s, s * (0.9 + rng() * 0.4), s],
        tint: 0.75 + rng() * 0.5,
      });
    }
  };
  tryPlace(pines, pineTarget, 3.5, scaleRange);
  tryPlace(dead, deadTarget, 3, [0.8, 1.6]);
  return { pines, dead };
}

// pineModel (optional): a normalized GLB tree. If missing, procedural pines are used.
export function createTrees(scene, { isMobile, pineModel = null }) {
  const pineTarget = pineModel ? (isMobile ? 30 : 40) : isMobile ? 60 : 100;
  const deadTarget = isMobile ? 10 : 18;
  const { pines, dead } = planTrees(pineTarget, deadTarget, pineModel ? [0.8, 1.5] : [0.8, 1.6]);

  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  if (pineModel) scene.add(createInstancedFromModel(pineModel, pines, { cast: true, receive: false }));
  else scene.add(createInstanced(pineGeometry(), mat, pines));
  scene.add(createInstanced(deadTreeGeometry(), mat, dead));
  // Trunk footprints for player collision.
  const circles = [
    ...pines.map((t) => ({ x: t.pos.x, z: t.pos.z, r: 0.5 * t.scale[0] })),
    ...dead.map((t) => ({ x: t.pos.x, z: t.pos.z, r: 0.35 * t.scale[0] })),
  ];
  return { count: pines.length + dead.length, colliders: { circles, boxes: [] } };
}
