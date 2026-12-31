import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { mulberry32 } from './utils.js';
import { createMoonTexture, createGlowTexture } from './textures.js';

// Night sky: gradient dome + stars + moon with glow.
// The whole sky is moved with the camera every frame, so it always looks infinitely far away.
export function createSky(scene, { isMobile }) {
  const group = new THREE.Group();

  // Gradient dome (dark blue at the top, fog color at the horizon)
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(300, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x040a1c) },
        midColor: { value: new THREE.Color(0x0b1a3a) },
        horizonColor: { value: new THREE.Color(CONFIG.fog.color) },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y, 0.0, 1.0);
          vec3 c = mix(horizonColor, midColor, smoothstep(0.0, 0.25, h));
          c = mix(c, topColor, smoothstep(0.2, 0.9, h));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    })
  );
  dome.renderOrder = -10;
  group.add(dome);

  // Stars (random points on the upper half of a sphere)
  const rng = mulberry32(5);
  const count = isMobile ? 250 : 500;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const theta = rng() * Math.PI * 2;
    const y = 0.06 + rng() * 0.94;
    const r = Math.sqrt(1 - y * y);
    positions.set([Math.cos(theta) * r * 280, y * 280, Math.sin(theta) * r * 280], i * 3);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({ color: 0xcfdcff, size: 1.8, sizeAttenuation: false, fog: false, depthWrite: false })
  );
  stars.renderOrder = -9;
  group.add(stars);

  // Moon
  const dir = moonDirection(CONFIG.moon.skyElevation);
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(18, 32, 24),
    new THREE.MeshBasicMaterial({ map: createMoonTexture(), fog: false, toneMapped: false })
  );
  moon.position.copy(dir).multiplyScalar(220);
  group.add(moon);

  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createGlowTexture(),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      transparent: true,
    })
  );
  glow.position.copy(dir).multiplyScalar(225);
  glow.scale.setScalar(130);
  group.add(glow);

  scene.add(group);
  return {
    update(camera) {
      group.position.copy(camera.position);
    },
  };
}

// Unit vector pointing to the moon, given its elevation in degrees.
export function moonDirection(elevationDeg) {
  const [x, z] = CONFIG.moon.dirXZ;
  const len = Math.hypot(x, z);
  const el = THREE.MathUtils.degToRad(elevationDeg);
  return new THREE.Vector3((x / len) * Math.cos(el), Math.sin(el), (z / len) * Math.cos(el));
}
