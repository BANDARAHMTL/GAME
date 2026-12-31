import { MathUtils } from 'three';
import { CONFIG } from '../config.js';

// Shared "map" of the village. Every module reads positions from here,
// so houses, fences, trees and the road always agree with each other.

export const WORLD_SIZE = CONFIG.worldSize;
export const ROAD_HALF_WIDTH = 2.6;
export const HOUSE_SETBACK = 11.5; // distance from road center to house center

// The road gently curves along the Z axis.
export function roadX(z) {
  return 4 * Math.sin(z * 0.06);
}

// side: -1 = left of road, +1 = right. w = width, d = depth, h = wall height.
export const HOUSE_SPECS = [
  { z: -28, side: -1, w: 7.0, d: 6.0, h: 3.2, color: 0x5a4636, seed: 1, damaged: false, glow: false },
  { z: -14, side: 1, w: 6.4, d: 5.6, h: 3.0, color: 0x4d4438, seed: 2, damaged: true, glow: false },
  { z: 0, side: -1, w: 7.6, d: 6.4, h: 3.4, color: 0x56473a, seed: 3, damaged: false, glow: true },
  { z: 14, side: 1, w: 6.8, d: 6.0, h: 3.1, color: 0x4a4036, seed: 4, damaged: false, glow: false },
  { z: 28, side: -1, w: 7.2, d: 5.8, h: 3.3, color: 0x52463c, seed: 5, damaged: true, glow: false },
];

export function houseCenter(spec) {
  return { x: roadX(spec.z) + spec.side * HOUSE_SETBACK, z: spec.z };
}

const { smoothstep } = MathUtils;

// Ground height at any point. Flat near the road and houses, hilly far away
// (the hills help hide the world edge inside the fog).
export function heightAt(x, z) {
  const dRoad = Math.abs(x - roadX(z));
  let flat = smoothstep(dRoad, 6, 13);
  for (const spec of HOUSE_SPECS) {
    const c = houseCenter(spec);
    flat *= smoothstep(Math.hypot(x - c.x, z - c.z), 6, 11);
  }
  const hills = 1 + smoothstep(Math.hypot(x, z), 35, 75) * 3;
  const n =
    0.5 * Math.sin(x * 0.11 + 1.3) * Math.cos(z * 0.13) +
    0.25 * Math.sin(x * 0.29 + z * 0.23) +
    0.12 * Math.sin(x * 0.7 - z * 0.6);
  return flat * n * hills;
}

export function distanceToRoad(x, z) {
  return Math.abs(x - roadX(z));
}

export function distanceToNearestHouse(x, z) {
  let best = Infinity;
  for (const spec of HOUSE_SPECS) {
    const c = houseCenter(spec);
    best = Math.min(best, Math.hypot(x - c.x, z - c.z));
  }
  return best;
}
