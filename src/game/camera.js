import * as THREE from 'three';
import { CONFIG } from './config.js';

// Third-person camera that sits behind and above the target and follows smoothly.
// Drag on the screen (mouse or finger) to orbit around the player.
export class FollowCamera {
  constructor(aspect, domElement) {
    this.camera = new THREE.PerspectiveCamera(CONFIG.camera.fov, aspect, 0.1, 400);
    this.yaw = 0;
    this.pitchOffset = 0; // extra height from vertical drag
    this.distance = CONFIG.camera.distance;
    this.height = CONFIG.camera.height;
    this.targetDistance = CONFIG.camera.distance;
    this.targetHeight = CONFIG.camera.height;
    this.camera.position.set(0, CONFIG.camera.height, CONFIG.camera.distance);
    this._look = new THREE.Vector3();
    this._desired = new THREE.Vector3();
    if (domElement) this._setupDrag(domElement);
  }

  resize(aspect) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  // Snap right behind the target (used at spawn).
  snapTo(target) {
    this._compute(target);
    this.camera.position.copy(this._desired);
    this.camera.lookAt(this._look);
  }

  setMode({ distance, height }) {
    this.targetDistance = distance;
    this.targetHeight = height;
  }

  _compute(target, groundAt) {
    // Back up a bit on narrow (portrait) screens so the player stays in view.
    const aspect = this.camera.aspect;
    const dist = this.distance * (aspect < 1 ? 1 + (1 - aspect) * 0.5 : 1);
    this._desired.set(
      target.x + Math.sin(this.yaw) * dist,
      target.y + this.height + this.pitchOffset,
      target.z + Math.cos(this.yaw) * dist
    );
    if (groundAt) this._desired.y = Math.max(this._desired.y, groundAt(this._desired.x, this._desired.z) + 0.6);
    this._look.set(target.x, target.y + 1.35, target.z);
  }

  update(dt, target, groundAt) {
    const mk = 1 - Math.exp(-4 * dt);
    this.distance += (this.targetDistance - this.distance) * mk;
    this.height += (this.targetHeight - this.height) * mk;
    this._compute(target, groundAt);
    const k = 1 - Math.exp(-CONFIG.camera.smoothing * dt); // frame-rate independent
    this.camera.position.lerp(this._desired, k);
    this.camera.lookAt(this._look);
  }

  _setupDrag(el) {
    let id = null, lastX = 0, lastY = 0;
    el.addEventListener('pointerdown', (e) => { id = e.pointerId; lastX = e.clientX; lastY = e.clientY; });
    window.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      this.yaw -= (e.clientX - lastX) * 0.006;
      this.pitchOffset = THREE.MathUtils.clamp(this.pitchOffset + (e.clientY - lastY) * 0.02, -1.5, 4);
      lastX = e.clientX; lastY = e.clientY;
    });
    const end = (e) => { if (e.pointerId === id) id = null; };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }
}
