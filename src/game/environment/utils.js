import * as THREE from 'three';

// Small seeded random generator so the village looks identical on every load.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Paints a whole geometry one color (stored as vertex colors) so several
// parts (trunk + leaves) can be merged into ONE geometry = fewer draw calls.
export function colored(geometry, hex) {
  const c = new THREE.Color(hex);
  const count = geometry.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geometry;
}

// Creates one InstancedMesh (many copies, one draw call).
// items: [{ pos: Vector3, ry, rx, rz, scale: number | [x,y,z], tint: number }]
export function createInstanced(geometry, material, items, { cast = true, receive = false } = {}) {
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  items.forEach((it, i) => {
    dummy.position.copy(it.pos);
    dummy.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
    const s = it.scale ?? 1;
    if (Array.isArray(s)) dummy.scale.set(s[0], s[1], s[2]);
    else dummy.scale.setScalar(s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (it.tint !== undefined) mesh.setColorAt(i, color.setScalar(it.tint));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}
