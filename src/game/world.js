import * as THREE from 'three';
import { CONFIG } from './config.js';
import { createLighting } from './environment/lighting.js';
import { createSky } from './environment/sky.js';
import { createGround, createRoad } from './environment/ground.js';
import { createHouses } from './environment/houses.js';
import { createTrees } from './environment/trees.js';
import { createProps } from './environment/props.js';
import { loadEnvironmentModels, placeGlbHouses, placeLampPosts, proceduralHouseColliders } from './environment/modelEnvironment.js';
import { createColliderSet, mergeColliders } from './environment/colliders.js';

// Builds the whole village environment. Each part lives in its own module
// inside ./environment/. Returns an object with an update() for per-frame work.
// Async because the .glb models must be downloaded first.
export async function createWorld(scene, { isMobile = false } = {}) {
  scene.background = new THREE.Color(CONFIG.fog.color);
  scene.fog = new THREE.FogExp2(CONFIG.fog.color, CONFIG.fog.density);

  createLighting(scene, { isMobile });
  const sky = createSky(scene, { isMobile });
  createGround(scene);
  createRoad(scene);

  // Try the downloaded GLB models; if anything fails, fall back to the
  // procedural (code-made) houses and trees so the game always works.
  let models = null;
  try {
    models = await loadEnvironmentModels();
  } catch (err) {
    console.error('[world] GLB models failed, using procedural fallback.', err);
  }

  // Everything the player must not walk through.
  const colliders = createColliderSet();

  let trees;
  if (models) {
    mergeColliders(colliders, placeGlbHouses(scene, models.house).userData.colliders);
    mergeColliders(colliders, placeLampPosts(scene, models.lamp).userData.colliders);
    trees = createTrees(scene, { isMobile, pineModel: models.tree });
  } else {
    createHouses(scene);
    mergeColliders(colliders, proceduralHouseColliders());
    trees = createTrees(scene, { isMobile });
  }
  mergeColliders(colliders, trees.colliders);
  const props = createProps(scene, { isMobile });

  return {
    colliders,
    stats: { source: models ? 'glb' : 'procedural', trees: trees.count, ...props },
    update(camera) {
      sky.update(camera);
    },
  };
}
