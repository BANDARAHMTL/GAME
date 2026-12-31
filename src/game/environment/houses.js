import * as THREE from 'three';
import { HOUSE_SPECS, houseCenter, heightAt } from './layout.js';
import { createPlankTexture } from './textures.js';
import { mulberry32 } from './utils.js';

// Builds 5 abandoned wooden houses from simple boxes.
// A house is built facing +Z (front door on +Z), then rotated to face the road.
export function createHouses(scene) {
  const plankTex = createPlankTexture();
  const roofTex = plankTex.clone();
  roofTex.needsUpdate = true;
  roofTex.repeat.set(1, 3);

  const shared = {
    stone: new THREE.MeshLambertMaterial({ color: 0x4a4e52, flatShading: true }),
    roof: new THREE.MeshLambertMaterial({ color: 0x2b211c, map: roofTex, flatShading: true }),
    dark: new THREE.MeshLambertMaterial({ color: 0x0a0807 }),
    frame: new THREE.MeshLambertMaterial({ color: 0x2a1f18, map: plankTex }),
    glow: new THREE.MeshBasicMaterial({ color: 0x7a5420 }), // dim candle-like window
  };

  const houses = new THREE.Group();
  for (const spec of HOUSE_SPECS) {
    const house = buildHouse(spec, plankTex, shared);
    const c = houseCenter(spec);
    house.position.set(c.x, heightAt(c.x, c.z), c.z);
    house.rotation.y = -spec.side * Math.PI / 2; // door faces the road
    houses.add(house);
  }
  houses.traverse((o) => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
  });
  scene.add(houses);
}

function box(w, h, d, material, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  return m;
}

function buildHouse(spec, plankTex, shared) {
  const { w, d, h, damaged, glow } = spec;
  const rng = mulberry32(spec.seed * 101);
  const g = new THREE.Group();
  const base = 0.4; // top of the stone foundation

  const wallTex = plankTex.clone();
  wallTex.needsUpdate = true;
  wallTex.repeat.set(Math.round(w / 1.5), 1);
  const wallMat = new THREE.MeshLambertMaterial({ color: spec.color, map: wallTex, flatShading: true });

  // Foundation + walls
  g.add(box(w + 0.3, 1.0, d + 0.3, shared.stone, 0, -0.1, 0));
  g.add(box(w, h, d, wallMat, 0, base + h / 2, 0));

  // Gable (triangle under the roof) built from an extruded triangle
  const roofH = w * 0.32;
  const tri = new THREE.Shape();
  tri.moveTo(-w / 2, 0); tri.lineTo(w / 2, 0); tri.lineTo(0, roofH);
  const gableGeo = new THREE.ExtrudeGeometry(tri, { depth: d, bevelEnabled: false });
  gableGeo.translate(0, 0, -d / 2);
  const gable = new THREE.Mesh(gableGeo, new THREE.MeshLambertMaterial({ color: spec.color, flatShading: true }));
  gable.position.y = base + h;
  g.add(gable);

  // Two roof panels
  const angle = Math.atan2(roofH, w / 2);
  const len = Math.hypot(w / 2, roofH) + 0.5;
  for (const s of [-1, 1]) {
    const slope = new THREE.Group(); // pivot sits on the roof ridge
    slope.position.set(0, base + h + roofH, 0);
    slope.rotation.z = -s * angle; // right side tilts down toward +X, left toward -X
    slope.add(box(len, 0.16, d + 1.0, shared.roof, s * (len / 2 - 0.05), 0.1, 0));
    if (damaged && s < 0) {
      slope.rotation.z += 0.14; // sagging, collapsed side
      slope.rotation.x = 0.05;
      slope.position.y -= 0.15;
    }
    g.add(slope);
  }
  // ridge cap
  g.add(box(0.2, 0.18, d + 1.0, shared.roof, 0, base + h + roofH + 0.05, 0));

  // Front door + step + porch
  g.add(box(1.1, 2.1, 0.12, shared.dark, 0, base + 1.05, d / 2 + 0.04));
  g.add(box(1.5, 0.2, 1.2, shared.frame, 0, base - 0.1, d / 2 + 0.6));
  for (const px of [-1.1, 1.1]) g.add(box(0.15, 2.5, 0.15, shared.frame, px, base + 1.25, d / 2 + 1.1));
  g.add(box(3.0, 0.12, 1.5, shared.roof, 0, base + 2.55, d / 2 + 0.75));

  // Windows (front + both sides), with crossed boards
  const winY = base + 1.7;
  const windowAt = (x, z, ry, lit) => {
    const grp = new THREE.Group();
    grp.add(box(1.15, 1.15, 0.08, shared.frame, 0, 0, 0));
    grp.add(box(0.85, 0.85, 0.12, lit ? shared.glow : shared.dark, 0, 0, 0.02));
    const b1 = box(1.2, 0.12, 0.06, shared.frame, 0, 0.1, 0.1);
    b1.rotation.z = 0.25 + rng() * 0.2;
    grp.add(b1);
    if (rng() > 0.4) {
      const b2 = box(1.2, 0.12, 0.06, shared.frame, 0, -0.2, 0.1);
      b2.rotation.z = -0.2 - rng() * 0.2;
      grp.add(b2);
    }
    grp.position.set(x, winY, z);
    grp.rotation.y = ry;
    g.add(grp);
  };
  windowAt(-w * 0.3, d / 2 + 0.02, 0, glow);
  windowAt(w * 0.3, d / 2 + 0.02, 0, false);
  windowAt(w / 2 + 0.02, 0, Math.PI / 2, false);
  windowAt(-w / 2 - 0.02, 0, -Math.PI / 2, false);

  // Stone chimney
  const chH = h + roofH * 0.4 + 0.9;
  g.add(box(0.8, chH, 0.8, shared.stone, w / 2 - 0.7, base + chH / 2, -d / 4));

  // Fallen planks around the base
  for (let i = 0; i < 4; i++) {
    const plank = box(1.6 + rng(), 0.08, 0.22, shared.frame, 0, 0.06, 0);
    plank.position.set((rng() - 0.5) * (w + 2), 0.06, d / 2 + 1.6 + rng() * 1.5);
    plank.rotation.set((rng() - 0.5) * 0.3, rng() * Math.PI, (rng() - 0.5) * 0.3);
    g.add(plank);
  }
  return g;
}
