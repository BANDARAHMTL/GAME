// Simple 2D (top-down) collision for the player.
// A "collider set" has:
//   circles: [{ x, z, r }]                 (trees, lamp posts)
//   boxes:   [{ x, z, hx, hz }]            (houses; axis-aligned half sizes)
// Everything is cheap math, no physics engine, so it is fine on mobile.

export function createColliderSet() {
  return { circles: [], boxes: [] };
}

export function mergeColliders(target, extra) {
  if (!extra) return target;
  if (extra.circles) target.circles.push(...extra.circles);
  if (extra.boxes) target.boxes.push(...extra.boxes);
  return target;
}

// Pushes a circle (the player) at pos {x, z} out of every collider.
// Mutates pos. Returns true if the player was pushed.
export function resolveCollisions(pos, radius, set) {
  let pushed = false;

  for (const c of set.circles) {
    const dx = pos.x - c.x, dz = pos.z - c.z;
    const min = radius + c.r;
    const d2 = dx * dx + dz * dz;
    if (d2 >= min * min) continue;
    const d = Math.sqrt(d2) || 0.0001;
    pos.x = c.x + (dx / d) * min;
    pos.z = c.z + (dz / d) * min;
    pushed = true;
  }

  for (const b of set.boxes) {
    const cx = Math.max(b.x - b.hx, Math.min(pos.x, b.x + b.hx));
    const cz = Math.max(b.z - b.hz, Math.min(pos.z, b.z + b.hz));
    const dx = pos.x - cx, dz = pos.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= radius * radius) continue;
    pushed = true;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2);
      pos.x = cx + (dx / d) * radius;
      pos.z = cz + (dz / d) * radius;
    } else {
      // Center is inside the box: leave through the nearest side.
      const left = pos.x - (b.x - b.hx), right = b.x + b.hx - pos.x;
      const near = pos.z - (b.z - b.hz), far = b.z + b.hz - pos.z;
      const m = Math.min(left, right, near, far);
      if (m === left) pos.x = b.x - b.hx - radius;
      else if (m === right) pos.x = b.x + b.hx + radius;
      else if (m === near) pos.z = b.z - b.hz - radius;
      else pos.z = b.z + b.hz + radius;
    }
  }
  return pushed;
}
