import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { moonDirection } from './sky.js';

// Ambient + moonlight. Only the moonlight casts shadows.
export function createLighting(scene, { isMobile }) {
  scene.add(new THREE.HemisphereLight(CONFIG.hemisphere.sky, CONFIG.hemisphere.ground, CONFIG.hemisphere.intensity));
  scene.add(new THREE.AmbientLight(CONFIG.ambientLight.color, CONFIG.ambientLight.intensity));

  const moonLight = new THREE.DirectionalLight(CONFIG.moonLight.color, CONFIG.moonLight.intensity);
  moonLight.position.copy(moonDirection(CONFIG.moon.lightElevation)).multiplyScalar(110);
  moonLight.target.position.set(0, 0, 0);

  moonLight.castShadow = true;
  const mapSize = isMobile ? 1024 : 2048;
  moonLight.shadow.mapSize.set(mapSize, mapSize);
  const cam = moonLight.shadow.camera;
  cam.left = -55; cam.right = 55; cam.top = 55; cam.bottom = -55;
  cam.near = 10; cam.far = 260;
  moonLight.shadow.bias = -0.0005;
  moonLight.shadow.normalBias = 0.05;

  scene.add(moonLight, moonLight.target);
  return moonLight;
}
