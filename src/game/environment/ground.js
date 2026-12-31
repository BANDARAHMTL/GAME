import * as THREE from 'three';
import { WORLD_SIZE, heightAt, roadX, ROAD_HALF_WIDTH } from './layout.js';

// Large dark green ground with gentle low-poly bumps (flat near road and houses).
export function createGround(scene) {
  const size = WORLD_SIZE * 2;
  const segments = 80;
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2); // now vertices are in world X/Z

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const dark = new THREE.Color(0x14301a);
  const light = new THREE.Color(0x24492a);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, heightAt(x, z));
    const n = 0.5 + 0.5 * Math.sin(x * 0.37) * Math.cos(z * 0.41 + x * 0.05) + 0.2 * Math.sin(x * 1.3 + z * 0.9);
    c.copy(dark).lerp(light, THREE.MathUtils.clamp(n, 0, 1));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  ground.receiveShadow = true;
  scene.add(ground);
  return ground;
}

// Dirt road: a curved ribbon laid just above the ground.
export function createRoad(scene) {
  const make = (halfWidth, y, colorA, colorB) => {
    const steps = 60;
    const zStart = -WORLD_SIZE, zEnd = WORLD_SIZE;
    const positions = [], colors = [], indices = [];
    const a = new THREE.Color(colorA), b = new THREE.Color(colorB), c = new THREE.Color();
    for (let i = 0; i <= steps; i++) {
      const z = zStart + ((zEnd - zStart) * i) / steps;
      const cx = roadX(z);
      for (const side of [-1, 1]) {
        positions.push(cx + side * halfWidth, y, z);
        c.copy(a).lerp(b, 0.5 + 0.5 * Math.sin(z * 0.9 + side * 2));
        colors.push(c.r, c.g, c.b);
      }
      if (i < steps) {
        const k = i * 2;
        indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    );
    mesh.receiveShadow = true;
    return mesh;
  };

  // wide muddy edge + narrower packed-dirt center
  const edge = make(ROAD_HALF_WIDTH + 1.0, 0.03, 0x2c2a1a, 0x34301e);
  const center = make(ROAD_HALF_WIDTH, 0.05, 0x4a3a28, 0x5a4730);
  scene.add(edge, center);
}
