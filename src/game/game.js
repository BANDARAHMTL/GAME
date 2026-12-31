import * as THREE from 'three';
import { FollowCamera } from './camera.js';
import { createWorld } from './world.js';
import { Player } from './player.js';
import { Jeep } from './jeep.js';
import { Input } from './input.js';
import { CONFIG } from './config.js';
import { WORLD_SIZE, roadX, heightAt } from './environment/layout.js';

// Ties the modules together and runs the game loop.
// Step 03: environment + 3D animated player + third-person camera.
const isMobile = /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent) ||
  window.matchMedia('(pointer: coarse)').matches;

const WALK_LIMIT = WORLD_SIZE - 3; // keep the player inside the village

export class Game {
  constructor(container) {
    this.renderer = new THREE.WebGLRenderer({ antialias: !isMobile, powerPreference: 'high-performance' });
    // Cap pixel ratio so mobile devices stay fast.
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.view = new FollowCamera(window.innerWidth / window.innerHeight, this.renderer.domElement);
    this.input = new Input();
    this.player = new Player();
    this.jeep = new Jeep();
    this.driving = false;
    this.promptEl = document.getElementById('vehicle-prompt');
    this.enterBtn = document.getElementById('enter-btn');
    this.world = null; // built in start(), because models load asynchronously
    this.clock = new THREE.Clock();
    window.addEventListener('resize', () => this._onResize());
    // Pause the loop's time jump when the tab is hidden.
    document.addEventListener('visibilitychange', () => this.clock.getDelta());
  }

  async start() {
    const loading = document.getElementById('loading');
    try {
      this.world = await createWorld(this.scene, { isMobile });
      console.log('Village built:', this.world.stats);
    } catch (err) {
      console.error('Failed to build the village:', err);
      if (loading) loading.textContent = 'Failed to load the village. See the console.';
      return;
    }

    if (loading) loading.textContent = 'Loading the villager...';
    await Promise.all([
      this.player.load(), // never throws
      this.jeep.load({ isMobile }), // never throws
    ]);
    if (this.player.loadError) this._showError(this.player.loadError);

    // Place the jeep on the road just ahead of the player, facing north (-Z).
    if (this.jeep.loaded) {
      const jz = CONFIG.jeep.spawnZ;
      const jx = roadX(jz);
      const slope = roadX(jz - 0.5) - roadX(jz + 0.5); // road dx when heading north (dz = -1)
      const jeepYaw = Math.atan2(slope, -1);
      this.jeep.place(jx, jz, jeepYaw);
      this.scene.add(this.jeep.mesh);
    }

    // Spawn on the road at the south end of the village, facing north (-Z).
    const spawnZ = 38;
    const p = this.player.mesh.position;
    p.set(roadX(spawnZ), heightAt(roadX(spawnZ), spawnZ), spawnZ);
    this.player.mesh.rotation.y = Math.PI;
    this.scene.add(this.player.mesh);
    this.view.snapTo(p);

    if (loading) loading.remove();
    this.renderer.setAnimationLoop(() => this._frame());

    // Handy for debugging in the browser console.
    window.__game = this;
  }

  _toggleVehicle() {
    if (!this.jeep.loaded) return;
    if (!this.driving) {
      if (!this.jeep.isNear(this.player.mesh.position)) return;
      this.driving = true;
      this.jeep.setDriverActive(true);
      this.player.enterVehicle(this.jeep.seatMount);
      this.view.setMode({
        distance: CONFIG.jeep.cameraDistance,
        height: CONFIG.jeep.cameraHeight,
      });
    } else {
      this.driving = false;
      this.jeep.setDriverActive(false);
      const exitPos = this.jeep.getExitPosition(this.world.colliders);
      this.player.exitVehicle(this.scene, exitPos, this.jeep.mesh.rotation.y);
      this.view.setMode({
        distance: CONFIG.camera.distance,
        height: CONFIG.camera.height,
      });
    }
  }

  _updatePrompt(nearJeep) {
    if (this.promptEl) {
      if (this.driving) {
        this.promptEl.textContent = 'Arrows / WASD: drive   •   Press ENTER to exit jeep';
        this.promptEl.classList.add('visible');
      } else if (nearJeep) {
        this.promptEl.textContent = 'Press ENTER to drive jeep';
        this.promptEl.classList.add('visible');
      } else {
        this.promptEl.classList.remove('visible');
      }
    }
    if (this.enterBtn) {
      const show = this.driving || nearJeep;
      this.enterBtn.classList.toggle('visible', show);
      this.enterBtn.textContent = this.driving ? 'EXIT' : 'DRIVE';
    }
  }

  _frame() {
    const dt = Math.min(this.clock.getDelta(), 0.1);

    if (this.input.consumeEnter()) this._toggleVehicle();

    if (this.driving) {
      const drive = this.input.getDrive();
      this.jeep.update(dt, drive, WALK_LIMIT, this.world.colliders);
      this.player.updateDriving(dt);

      // Keep camera smoothly behind the jeep while driving.
      if (drive.throttle !== 0 || drive.steer !== 0 || Math.abs(this.jeep.speed) > 0.3) {
        const target = this.jeep.mesh.rotation.y + Math.PI;
        const diff = Math.atan2(Math.sin(target - this.view.yaw), Math.cos(target - this.view.yaw));
        this.view.yaw += diff * (1 - Math.exp(-3.5 * dt));
      }
      this.view.update(dt, this.jeep.mesh.position, heightAt);
      this._updatePrompt(true);
    } else {
      this.jeep.update(dt, { throttle: 0, steer: 0 }, WALK_LIMIT, this.world.colliders);
      const tank = this.input.getTank();
      this.player.update(dt, this.input.getMove(), this.view.yaw, this.input.isRunning(), WALK_LIMIT, this.world.colliders, tank);
      // Keep on-foot player outside the jeep body.
      this.jeep.resolvePlayerCollision(this.player.mesh.position, CONFIG.player.radius);
      this.player.mesh.position.y = heightAt(this.player.mesh.position.x, this.player.mesh.position.z);

      // While using the arrows, the camera swings round to stay behind the character.
      if (tank.turn !== 0 || tank.forward !== 0) {
        const target = this.player.mesh.rotation.y + Math.PI;
        const diff = Math.atan2(Math.sin(target - this.view.yaw), Math.cos(target - this.view.yaw));
        this.view.yaw += diff * (1 - Math.exp(-3 * dt));
      }
      this.view.update(dt, this.player.mesh.position, heightAt);
      this._updatePrompt(this.jeep.isNear(this.player.mesh.position));
    }

    this.world.update(this.view.camera);
    this.renderer.render(this.scene, this.view.camera);
  }

  _showError(text) {
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;left:10px;right:10px;top:40px;padding:10px;background:rgba(120,20,20,.85);' +
      'color:#fff;font:14px sans-serif;z-index:10;border-radius:6px;';
    el.textContent = 'Player character could not be shown: ' + text;
    document.body.appendChild(el);
  }

  _onResize() {
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.view.resize(window.innerWidth / window.innerHeight);
  }
}
