import * as THREE from 'three';
import { CONFIG } from './config.js';

// Third-person style "village viewer" camera (used until the player exists).
// It slowly sways around the village and you can drag to look around.
export class OverviewCamera {
  constructor(aspect, domElement) {
    const o = CONFIG.overview;
    this.camera = new THREE.PerspectiveCamera(o.fov, aspect, 0.5, 400);
    this.lookAt = new THREE.Vector3(...o.lookAt);
    this.time = 0;
    this.aspect = aspect;
    this.dragYaw = 0; this.targetDragYaw = 0;
    this.dragHeight = 0; this.targetDragHeight = 0;
    this._setupDrag(domElement);
    this.camera.position.copy(this._desiredPosition());
    this.camera.lookAt(this.lookAt);
  }

  resize(aspect) {
    this.aspect = aspect;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  _desiredPosition() {
    const o = CONFIG.overview;
    // Back up a bit on narrow (portrait/mobile) screens so the village still fits.
    const radius = o.radius * (this.aspect < 1.3 ? 1 + (1.3 - this.aspect) * 0.6 : 1);
    const yaw = o.baseYaw + Math.sin(this.time * 0.12) * o.sway + this.dragYaw;
    const height = o.height + this.dragHeight;
    return new THREE.Vector3(
      this.lookAt.x + Math.sin(yaw) * radius,
      height,
      this.lookAt.z + Math.cos(yaw) * radius
    );
  }

  update(dt) {
    this.time += dt;
    this.dragYaw += (this.targetDragYaw - this.dragYaw) * Math.min(1, 8 * dt);
    this.dragHeight += (this.targetDragHeight - this.dragHeight) * Math.min(1, 8 * dt);
    // Frame-rate independent smoothing
    const k = 1 - Math.exp(-CONFIG.overview.smoothing * dt);
    this.camera.position.lerp(this._desiredPosition(), k);
    this.camera.lookAt(this.lookAt);
  }

  _setupDrag(el) {
    let id = null, lastX = 0, lastY = 0;
    el.addEventListener('pointerdown', (e) => { id = e.pointerId; lastX = e.clientX; lastY = e.clientY; });
    window.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      this.targetDragYaw -= (e.clientX - lastX) * 0.005;
      this.targetDragHeight = THREE.MathUtils.clamp(this.targetDragHeight + (e.clientY - lastY) * 0.05, -6, 14);
      lastX = e.clientX; lastY = e.clientY;
    });
    const end = (e) => { if (e.pointerId === id) id = null; };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }
}
