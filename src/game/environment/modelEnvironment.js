import * as THREE from 'three';
import { HOUSE_SPECS, houseCenter, heightAt, roadX, ROAD_HALF_WIDTH } from './layout.js';
import { loadModel, publicUrl, normalizeModel, simplifyMaterials, createInstancedFromModel } from './models.js';

// Model files (in /public/models/environment/).
const TREE_URL = 'models/environment/tree.glb';
const HOUSE_URL = 'models/environment/house.glb';
const LAMP_URL = 'models/environment/lamppost.glb';
const LAMP_HEIGHT = 5;      // lamp post height in world units
const LAMP_SPACING = 12;    // distance between lamp posts along the road
const LAMP_OFFSET = ROAD_HALF_WIDTH + 1.0; // distance from road center

// Inspected orientation of the models (adjust here if a model faces the wrong way):
//  - tree.glb : Y-up, ~7 units tall, no rotation needed.
//  - house.glb: stored Z-up inside a node that rotates it upright and scales x100.
//    HOUSE_FRONT_YAW turns the house so its door faces +Z (the placement code
//    then rotates each house toward the road).
export const HOUSE_FRONT_YAW = 0;
const TREE_HEIGHT = 8; // normal tree height in world units (before random scaling)
const HOUSE_WIDTH_FACTOR = 1.15; // house width = layout width * this

// Loads both models and returns ready-to-use normalized versions.
// Throws if either file fails to load (the caller then uses the procedural fallback).
export async function loadEnvironmentModels() {
  const [treeRaw, houseRaw, lampRaw] = await Promise.all([
    loadModel(publicUrl(TREE_URL)),
    loadModel(publicUrl(HOUSE_URL)),
    loadModel(publicUrl(LAMP_URL)),
  ]);

  const tree = normalizeModel(treeRaw, { targetHeight: TREE_HEIGHT });
  simplifyMaterials(tree);

  // The house is a bright game "barracks", so we dull and darken it to look abandoned.
  const house = normalizeModel(houseRaw, { targetWidth: 1, frontYaw: HOUSE_FRONT_YAW });
  const grey = new THREE.Color(0.18, 0.17, 0.16);
  simplifyMaterials(house, (color) => color.lerp(grey, 0.45).multiplyScalar(0.7));

  const lamp = normalizeModel(lampRaw, { targetHeight: LAMP_HEIGHT });
  simplifyMaterials(lamp);
  // The white bulb glows warmly.
  lamp.traverse((o) => {
    if (o.isMesh && o.material.color.r > 0.9 && o.material.color.g > 0.9) {
      o.material.color.set(0xffe2a0);
      o.material.emissive = new THREE.Color(0xffc060);
    }
  });

  return { tree, house, lamp };
}

// Places lamp posts on both sides of the road.
export function placeLampPosts(scene, lampModel) {
  const items = [];
  for (let z = -48; z <= 48; z += LAMP_SPACING) {
    for (const side of [-1, 1]) {
      const x = roadX(z) + side * LAMP_OFFSET;
      items.push({ pos: new THREE.Vector3(x, heightAt(x, z), z), ry: 0, scale: 1 });
    }
  }
  const group = createInstancedFromModel(lampModel, items, { cast: true, receive: false });
  group.userData.colliders = {
    circles: items.map((it) => ({ x: it.pos.x, z: it.pos.z, r: 0.35 })),
    boxes: [],
  };
  scene.add(group);
  return group;
}

// Places the 5 houses along the road using one InstancedMesh set (5 copies).
export function placeGlbHouses(scene, houseModel) {
  const items = HOUSE_SPECS.map((spec) => {
    const c = houseCenter(spec);
    return {
      pos: new THREE.Vector3(c.x, heightAt(c.x, c.z) - 0.05, c.z),
      ry: -spec.side * Math.PI / 2, // front faces the road
      rz: spec.damaged ? 0.03 : 0,  // slightly leaning = old and damaged
      scale: spec.w * HOUSE_WIDTH_FACTOR,
      tint: spec.damaged ? 0.75 : 0.95,
    };
  });
  const group = createInstancedFromModel(houseModel, items, { cast: true, receive: true });
  // Footprints for collision. Houses are turned 90 degrees toward the road,
  // so the model's width runs along Z and its depth along X.
  const size = houseModel.userData.size;
  const depthRatio = size ? size.z / size.x : 0.85;
  group.userData.colliders = {
    circles: [],
    boxes: items.map((it) => ({
      x: it.pos.x, z: it.pos.z,
      hx: (it.scale * depthRatio) / 2 + 0.1, hz: it.scale / 2 + 0.1,
    })),
  };
  scene.add(group);
  return group;
}

// Footprints for the procedural (fallback) houses.
export function proceduralHouseColliders() {
  return {
    circles: [],
    boxes: HOUSE_SPECS.map((spec) => {
      const c = houseCenter(spec);
      return { x: c.x, z: c.z, hx: spec.d / 2 + 0.1, hz: spec.w / 2 + 0.1 };
    }),
  };
}
