import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Reusable helpers for loading .glb models and placing many copies cheaply.

const loader = new GLTFLoader();
const cache = new Map();

// Loads a .glb file (cached). Throws a readable error if it fails.
export function loadModel(url) {
  if (!cache.has(url)) {
    const promise = loader.loadAsync(url).then(
      (gltf) => gltf.scene,
      (err) => {
        cache.delete(url); // allow retry
        throw new Error(`Could not load model "${url}": ${err?.message || err}`);
      }
    );
    cache.set(url, promise);
  }
  return cache.get(url);
}

// Resolves a path inside /public (works with Vite's base URL setting).
export function publicUrl(path) {
  return import.meta.env.BASE_URL + path;
}

// Makes any model easy to place:
//  - optional yaw so the model's "front" points to +Z
//  - scaled so its width (X) or height (Y) equals the target
//  - centered on X/Z with its bottom sitting at y = 0
// Returns a Group that is ready to be used by createInstancedFromModel().
export function normalizeModel(source, { targetHeight, targetWidth, frontYaw = 0 }) {
  const pivot = new THREE.Group();
  pivot.add(source.clone(true));
  pivot.rotation.y = frontYaw;

  const wrapper = new THREE.Group();
  wrapper.add(pivot);
  wrapper.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(wrapper);
  const size = box.getSize(new THREE.Vector3());
  const s = targetHeight ? targetHeight / size.y : targetWidth / size.x;
  pivot.scale.setScalar(s);

  wrapper.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(wrapper);
  const center = box.getCenter(new THREE.Vector3());
  pivot.position.set(-center.x, -box.min.y, -center.z);
  wrapper.updateMatrixWorld(true);
  wrapper.userData.size = box.getSize(new THREE.Vector3());
  return wrapper;
}

// Replaces the model's (expensive PBR) materials with cheap Lambert ones,
// keeping colors and textures. Leaves with transparency become cut-outs,
// which avoids sorting problems and is much faster on mobile.
// recolor(color) lets you darken or desaturate colors.
export function simplifyMaterials(model, recolor) {
  const converted = new Map();
  model.traverse((o) => {
    if (!o.isMesh) return;
    const old = o.material;
    if (!converted.has(old)) {
      const mat = new THREE.MeshLambertMaterial({
        color: old.color ? old.color.clone() : 0xffffff,
        map: old.map || null,
        side: old.transparent ? THREE.DoubleSide : THREE.FrontSide,
      });
      if (old.transparent || old.alphaTest > 0) {
        mat.alphaTest = 0.5;
        mat.transparent = false;
      }
      if (recolor) recolor(mat.color, old.name);
      converted.set(old, mat);
    }
    o.material = converted.get(old);
  });
}

// Creates InstancedMeshes (one per mesh inside the model) for many placements.
// items: [{ pos: Vector3, ry, rz, scale: number | [x,y,z], tint }]
// All copies share one geometry and material, so draw calls stay tiny.
export function createInstancedFromModel(model, items, { cast = true, receive = false } = {}) {
  const group = new THREE.Group();
  model.updateMatrixWorld(true);
  const placement = new THREE.Matrix4();
  const combined = new THREE.Matrix4();
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  model.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const inst = new THREE.InstancedMesh(mesh.geometry, mesh.material, items.length);
    items.forEach((it, i) => {
      dummy.position.copy(it.pos);
      dummy.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
      const s = it.scale ?? 1;
      if (Array.isArray(s)) dummy.scale.set(s[0], s[1], s[2]);
      else dummy.scale.setScalar(s);
      dummy.updateMatrix();
      placement.copy(dummy.matrix);
      combined.multiplyMatrices(placement, mesh.matrixWorld); // placement * model-local transform
      inst.setMatrixAt(i, combined);
      if (it.tint !== undefined) inst.setColorAt(i, color.setScalar(it.tint));
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.castShadow = cast;
    inst.receiveShadow = receive;
    group.add(inst);
  });
  return group;
}
