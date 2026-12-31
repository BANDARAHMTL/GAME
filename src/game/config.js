// Central place for tweakable numbers. Change values here, not deep in the code.
export const CONFIG = {
  // --- Step 02: environment ---
  fog: { color: 0x101c33, density: 0.014 },
  hemisphere: { sky: 0x4a5f92, ground: 0x1a2418, intensity: 0.75 },
  ambientLight: { color: 0x1a2238, intensity: 0.35 },
  moonLight: { color: 0x9db6e8, intensity: 1.4 },
  // Horizontal direction (x, z) the moon is in, and its angle above the horizon (degrees).
  moon: { dirXZ: [-0.4, -0.92], skyElevation: 13, lightElevation: 38 },
  worldSize: 80, // half-size of the ground (ground is 160 x 160)

  // Camera that shows the village (no player yet).
  overview: {
    fov: 65,
    radius: 38,
    height: 11,
    baseYaw: 0.45,
    sway: 0.4, // how far the camera slowly swings left/right (radians)
    lookAt: [0, 2, -2],
    smoothing: 2.5,
  },

  // --- Step 03: player + follow camera ---
  player: {
    walkSpeed: 2.2, runSpeed: 5, // world units per second
    turnSmoothing: 12,
    tankTurnSpeed: 2.4, // radians/second when turning with Left/Right arrows
    radius: 0.4,  // collision radius
    height: 1.8,  // character is scaled to this height
    fade: 0.25,   // seconds to blend between animations
  },
  camera: { fov: 60, distance: 5.5, height: 2.6, smoothing: 6 },

  // --- Jeep vehicle ---
  jeep: {
    length: 4.6,        // world length (front to rear)
    spawnZ: 30,         // placed on the road just ahead of the player spawn (z = 38)
    enterRadius: 3.8,   // distance within which Enter boards the jeep
    maxSpeed: 11,       // forward top speed
    maxReverse: 5,      // reverse top speed
    accel: 9,
    brake: 16,
    friction: 4.5,
    steerSpeed: 2.0,    // radians/second at speed
    seatOffset: { x: -0.415, y: 0.46, z: 0.0 }, // aligned to driver seat & steering wheel (local +Z front)
    cameraDistance: 8.2,
    cameraHeight: 3.6,
  },
};
