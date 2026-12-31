import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { CONFIG } from './config.js';
import { publicUrl } from './environment/models.js';
import { heightAt } from './environment/layout.js';
import { resolveCollisions } from './environment/colliders.js';

const JEEP_URL = 'models/environment/jeep.fbx';

// Adjusts the raw (very dark) FBX materials so the jeep reads cleanly in moonlight.
function tuneJeepMaterial(mat) {
  const name = mat.name || '';
  if (name === 'DarkGreen_Jeep') {
    return new THREE.MeshLambertMaterial({ color: 0x526b46 });
  }
  if (name === 'LightGreen_Jeep') {
    return new THREE.MeshLambertMaterial({ color: 0x626e48 }); // canvas seats
  }
  if (name === 'DarkBlue_Jeep') {
    return new THREE.MeshLambertMaterial({ color: 0x2a2e35 }); // tires
  }
  if (name === 'Black_Jeep') {
    return new THREE.MeshLambertMaterial({ color: 0x353940 }); // frame / steering wheel
  }
  if (name === 'GasTank_Jeep') {
    return new THREE.MeshLambertMaterial({ color: 0x85261c }); // red jerrycan
  }
  if (name === 'White_Jeep') {
    return new THREE.MeshLambertMaterial({
      color: 0xfff0c8,
      emissive: new THREE.Color(0xffd27a),
      emissiveIntensity: 1.1,
    });
  }
  if (name === 'Orange_Jeep') {
    return new THREE.MeshLambertMaterial({
      color: 0xd9381c,
      emissive: new THREE.Color(0x991808),
      emissiveIntensity: 0.7,
    });
  }
  if (name === 'Windows_Jeep') {
    return new THREE.MeshLambertMaterial({
      color: 0x88b8d8,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
    });
  }
  return new THREE.MeshLambertMaterial({
    color: mat.color ? mat.color.clone() : 0x555555,
  });
}

// Driveable jeep placed on the village road.
// Local coordinate system after normalization:
//   - Front points to +Z (headlights at z ≈ +2.2, windshield at z ≈ +0.7)
//   - Tires rest on y = 0
//   - Driver seat (right-hand drive) is at x ≈ -0.385, z ≈ -0.32
export class Jeep {
  constructor() {
    this.mesh = new THREE.Group(); // world position + heading (rotation.y)
    this.body = new THREE.Group(); // terrain tilt / subtle bounce
    this.mesh.add(this.body);

    this.seatMount = new THREE.Object3D();
    this.seatMount.position.set(
      CONFIG.jeep.seatOffset.x,
      CONFIG.jeep.seatOffset.y,
      CONFIG.jeep.seatOffset.z
    );
    this.body.add(this.seatMount);

    this.speed = 0;
    this.hasDriver = false;
    this.loaded = false;
    this.loadError = null;
    this.halfWidth = 1.05;
    this.halfLength = 2.3;
    this._tailMat = null;
    this._headLight = null;
    this._beamMat = null;
  }

  async load({ isMobile = false } = {}) {
    try {
      const loader = new FBXLoader();
      const raw = await loader.loadAsync(publicUrl(JEEP_URL));

      raw.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true;
        o.receiveShadow = true;
        const mats = Array.isArray(o.material)
          ? o.material.map(tuneJeepMaterial)
          : tuneJeepMaterial(o.material);
        // Save taillight material ref so braking lights glow brighter.
        if (Array.isArray(o.material)) {
          o.material.forEach((orig, idx) => {
            if (orig.name === 'Orange_Jeep') this._tailMat = mats[idx];
          });
        }
        o.material = mats;
      });

      raw.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(raw, true);
      const size = box.getSize(new THREE.Vector3());
      const scale = CONFIG.jeep.length / (size.z || 1);
      raw.scale.multiplyScalar(scale);

      raw.updateMatrixWorld(true);
      const box2 = new THREE.Box3().setFromObject(raw, true);
      const center = box2.getCenter(new THREE.Vector3());
      raw.position.set(
        raw.position.x - center.x,
        raw.position.y - box2.min.y,
        raw.position.z - center.z
      );

      const finalSize = box2.getSize(new THREE.Vector3());
      this.halfWidth = finalSize.x / 2;
      this.halfLength = finalSize.z / 2;

      this.body.add(raw);
      this._addLights(isMobile);
      this.loaded = true;
    } catch (err) {
      console.error('[jeep] FBX loading failed:', err);
      this.loadError = err.message;
    }
    return this;
  }

  _addLights(isMobile) {
    // Subtle translucent headlight cones (cheap on all devices).
    this._beamMat = new THREE.MeshBasicMaterial({
      color: 0xffe8b0,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    for (const sx of [-0.48, 0.48]) {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(1.45, 7.5, 10, 1, true)
          .rotateX(-Math.PI / 2)
          .translate(0, 0, 3.75),
        this._beamMat
      );
      cone.position.set(sx, 1.18, this.halfLength - 0.05);
      cone.rotation.x = 0.08; // angle slightly toward the road
      this.body.add(cone);
    }

    // One real warm headlight SpotLight (desktop only, no shadow map for speed).
    if (!isMobile) {
      const spot = new THREE.SpotLight(0xffe0a0, 14, 28, Math.PI / 5.5, 0.6, 1.3);
      spot.position.set(0, 1.3, this.halfLength - 0.1);
      spot.target.position.set(0, 0.2, this.halfLength + 12);
      this.body.add(spot, spot.target);
      this._headLight = spot;
    }
    this._setLightsActive(false);
  }

  _setLightsActive(active) {
    if (this._beamMat) this._beamMat.opacity = active ? 0.14 : 0.05;
    if (this._headLight) this._headLight.intensity = active ? 22 : 7;
  }

  setDriverActive(active) {
    this.hasDriver = active;
    if (!active) this.speed = 0;
    this._setLightsActive(active);
  }

  // Places the jeep cleanly on the ground at (x, z) with heading yaw.
  place(x, z, yaw) {
    this.mesh.position.set(x, heightAt(x, z), z);
    this.mesh.rotation.y = yaw;
    this._updateTilt(1);
  }

  // World position of a point offset in the jeep's local space.
  localToWorldXZ(lx, lz) {
    const yaw = this.mesh.rotation.y;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    return {
      x: this.mesh.position.x + lx * cos + lz * sin,
      z: this.mesh.position.z - lx * sin + lz * cos,
    };
  }

  // Returns true if the player at world position pos is close enough to board.
  isNear(pos) {
    if (!this.loaded) return false;
    const dx = pos.x - this.mesh.position.x;
    const dz = pos.z - this.mesh.position.z;
    return dx * dx + dz * dz <= CONFIG.jeep.enterRadius * CONFIG.jeep.enterRadius;
  }

  // Pushes an on-foot player circle out of the jeep's oriented bounding box.
  resolvePlayerCollision(pos, radius) {
    if (!this.loaded || this.hasDriver) return;
    const jx = this.mesh.position.x, jz = this.mesh.position.z;
    const yaw = this.mesh.rotation.y;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);

    // Transform player position into jeep local space.
    const dx = pos.x - jx, dz = pos.z - jz;
    let lx = dx * cos - dz * sin;
    let lz = dx * sin + dz * cos;

    const hx = this.halfWidth + 0.05;
    const hz = this.halfLength + 0.05;
    const cx = Math.max(-hx, Math.min(lx, hx));
    const cz = Math.max(-hz, Math.min(lz, hz));
    const ox = lx - cx, oz = lz - cz;
    const d2 = ox * ox + oz * oz;
    if (d2 >= radius * radius) return;

    if (d2 > 1e-8) {
      const d = Math.sqrt(d2);
      lx = cx + (ox / d) * radius;
      lz = cz + (oz / d) * radius;
    } else {
      const left = lx + hx, right = hx - lx, rear = lz + hz, front = hz - lz;
      const m = Math.min(left, right, rear, front);
      if (m === left) lx = -hx - radius;
      else if (m === right) lx = hx + radius;
      else if (m === rear) lz = -hz - radius;
      else lz = hz + radius;
    }

    // Transform back to world space.
    pos.x = jx + lx * cos + lz * sin;
    pos.z = jz - lx * sin + lz * cos;
  }

  // Finds a clear spot beside the jeep for the exiting player.
  getExitPosition(colliders) {
    const candidates = [
      { lx: -this.halfWidth - 0.9, lz: -0.2 }, // driver side (right side in +Z frame)
      { lx: this.halfWidth + 0.9, lz: -0.2 },  // passenger side
      { lx: 0, lz: -this.halfLength - 1.1 },   // rear
      { lx: 0, lz: this.halfLength + 1.1 },    // front
    ];
    for (const c of candidates) {
      const w = this.localToWorldXZ(c.lx, c.lz);
      const test = { x: w.x, z: w.z };
      const pushed = colliders ? resolveCollisions(test, CONFIG.player.radius, colliders) : false;
      if (!pushed) return new THREE.Vector3(w.x, heightAt(w.x, w.z), w.z);
    }
    const fallback = this.localToWorldXZ(-this.halfWidth - 0.9, -0.2);
    return new THREE.Vector3(fallback.x, heightAt(fallback.x, fallback.z), fallback.z);
  }

  // input: { throttle: -1..1 (Up=+1, Down=-1), steer: -1..1 (Left=+1, Right=-1) }
  update(dt, input, limit, colliders) {
    if (!this.loaded) return;
    const cfg = CONFIG.jeep;
    const p = this.mesh.position;

    let braking = false;
    if (this.hasDriver) {
      const throttle = input.throttle;
      const steer = input.steer;

      if (throttle > 0) {
        this.speed = Math.min(cfg.maxSpeed, this.speed + cfg.accel * dt);
      } else if (throttle < 0) {
        braking = this.speed > 0.3;
        const decel = braking ? cfg.brake : cfg.accel * 0.7;
        this.speed = Math.max(-cfg.maxReverse, this.speed - decel * dt);
      } else {
        // Natural rolling friction.
        const drag = cfg.friction * dt;
        if (Math.abs(this.speed) <= drag) this.speed = 0;
        else this.speed -= Math.sign(this.speed) * drag;
      }

      // Steering only turns when the jeep is moving (and flips when reversing).
      if (Math.abs(this.speed) > 0.15 && steer !== 0) {
        const speedFactor = Math.min(1, Math.abs(this.speed) / 4);
        const dir = this.speed >= 0 ? 1 : -1;
        this.mesh.rotation.y += steer * cfg.steerSpeed * speedFactor * dir * dt;
      }

      // Move along heading (+Z in local space).
      const yaw = this.mesh.rotation.y;
      const sin = Math.sin(yaw), cos = Math.cos(yaw);
      p.x = THREE.MathUtils.clamp(p.x + sin * this.speed * dt, -limit, limit);
      p.z = THREE.MathUtils.clamp(p.z + cos * this.speed * dt, -limit, limit);

      // Collide front & rear bumpers against houses, trees, and lampposts.
      if (colliders) {
        const r = this.halfWidth * 0.98;
        const offset = this.halfLength - r;
        let hit = false;
        for (const s of [offset, -offset]) {
          const cx = p.x + sin * s;
          const cz = p.z + cos * s;
          const pt = { x: cx, z: cz };
          if (resolveCollisions(pt, r, colliders)) {
            p.x += pt.x - cx;
            p.z += pt.z - cz;
            hit = true;
          }
        }
        if (hit) {
          p.x = THREE.MathUtils.clamp(p.x, -limit, limit);
          p.z = THREE.MathUtils.clamp(p.z, -limit, limit);
          this.speed *= 0.45; // dampen speed on scrape/bump
        }
      }
    }

    p.y = heightAt(p.x, p.z);
    this._updateTilt(dt);

    // Brighten taillights when braking or reversing.
    if (this._tailMat) {
      this._tailMat.emissiveIntensity = (braking || this.speed < -0.2) ? 2.2 : (this.hasDriver ? 0.9 : 0.4);
    }
  }

  _updateTilt(dt) {
    const yaw = this.mesh.rotation.y;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const px = this.mesh.position.x, pz = this.mesh.position.z;
    const frontY = heightAt(px + sin * 1.6, pz + cos * 1.6);
    const rearY = heightAt(px - sin * 1.6, pz - cos * 1.6);
    const leftY = heightAt(px + cos * 0.9, pz - sin * 0.9);
    const rightY = heightAt(px - cos * 0.9, pz + sin * 0.9);

    const targetPitch = -Math.atan2(frontY - rearY, 3.2);
    const targetRoll = Math.atan2(leftY - rightY, 1.8);
    // Subtle engine vibration while occupied and idling.
    const vib = this.hasDriver ? Math.sin(performance.now() * 0.045) * 0.004 : 0;

    const k = Math.min(1, 10 * dt);
    this.body.rotation.x += (targetPitch - this.body.rotation.x) * k;
    this.body.rotation.z += (targetRoll - this.body.rotation.z) * k;
    this.body.position.y = vib;
  }
}
