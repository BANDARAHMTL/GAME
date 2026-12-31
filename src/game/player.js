import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { CONFIG } from './config.js';
import { publicUrl } from './environment/models.js';
import { heightAt } from './environment/layout.js';
import { resolveCollisions } from './environment/colliders.js';

const URLS = {
  idle: 'models/player/player-idle.fbx',
  walk: 'models/player/player-walk.fbx',
  run: 'models/player/player-run.fbx',
  driving: 'models/player/player-driving.fbx',
  model: 'models/player/player-model.fbx', // optional skinned character
};

// 1x1 transparent gif, used instead of the (unneeded) textures of the animation files.
const BLANK_IMAGE = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

function hasMesh(obj) {
  let found = false;
  obj.traverse((o) => { if (o.isMesh || o.isSkinnedMesh) found = true; });
  return found;
}

// The 3D player: loads the FBX character + animations, moves, collides,
// and blends between idle / walk / run.
export class Player {
  constructor() {
    this.mesh = new THREE.Group(); // world position + facing (yaw)
    this.mixer = null;
    this.actions = {};
    this.state = null;
    this.usingFallback = false;
    this.moving = false;
    this.inVehicle = false;
  }

  // Loads the three FBX files. On any error, a simple placeholder is used
  // so the game still runs (the error is logged to the console).
  async load() {
    try {
      const loader = new FBXLoader();
      // These Mixamo files embed huge textures (~50 MB each). Only the idle file is
      // used as the visible character, so for walk/run we skip decoding the textures.
      const animManager = new THREE.LoadingManager();
      animManager.setURLModifier((url) => (url.startsWith('blob:') || url.startsWith('data:') ? BLANK_IMAGE : url));
      const animLoader = new FBXLoader(animManager);
      const [idle, walk, run, driving, skinned] = await Promise.all([
        loader.loadAsync(publicUrl(URLS.idle)),
        animLoader.loadAsync(publicUrl(URLS.walk)),
        animLoader.loadAsync(publicUrl(URLS.run)),
        animLoader.loadAsync(publicUrl(URLS.driving)).catch((err) => {
          console.warn('[player] Driving animation failed to load:', err);
          return null;
        }),
        // Optional: a Mixamo character downloaded WITH skin (e.g. T-pose).
        loader.loadAsync(publicUrl(URLS.model)).catch(() => null),
      ]);
      // The base character is whichever file really contains a skinned mesh.
      const base = [skinned, idle].find((m) => m && hasMesh(m));
      if (!base) {
        throw new Error(
          'player-idle.fbx has no mesh (it was exported "Without Skin", so it only holds a skeleton). ' +
          'Download a Mixamo character WITH skin and save it as public/models/player/player-model.fbx ' +
          '(or re-export player-idle.fbx with "With Skin").'
        );
      }
      const clips = {
        idle: idle.animations[0],
        walk: walk.animations[0],
        run: run.animations[0],
      };
      for (const k of Object.keys(clips)) {
        if (!clips[k]) throw new Error(`No animation found inside ${URLS[k]}`);
      }
      if (driving?.animations?.[0]) {
        clips.driving = driving.animations[0];
      }

      this._setupModel(base);
      this.mixer = new THREE.AnimationMixer(base);
      for (const k of Object.keys(clips)) {
        const clip = clips[k].clone();
        clip.name = k;
        makeInPlace(clip); // the code moves the player, not the animation
        const action = this.mixer.clipAction(clip);
        action.setLoop(THREE.LoopRepeat, Infinity);
        this.actions[k] = action;
      }
      this._setState('idle', 0);
    } catch (err) {
      console.error('[player] FBX loading failed:', err);
      this.loadError = err.message;
    }
    return this;
  }

  // Scales the FBX to a normal human height, puts its feet at y = 0,
  // and swaps the materials for cheap ones (faster on phones).
  _setupModel(model) {
    model.traverse((o) => {
      if (!o.isMesh && !o.isSkinnedMesh) return;
      o.castShadow = true;
      o.frustumCulled = false; // skinned meshes can be culled wrongly
      o.material = Array.isArray(o.material) ? o.material.map(cheapMaterial) : cheapMaterial(o.material);
    });
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model, true);
    const size = box.getSize(new THREE.Vector3());
    const s = CONFIG.player.height / (size.y || 1);
    model.scale.multiplyScalar(s);
    model.updateMatrixWorld(true);
    const box2 = new THREE.Box3().setFromObject(model, true);
    const c = box2.getCenter(new THREE.Vector3());
    model.position.set(model.position.x - c.x, model.position.y - box2.min.y, model.position.z - c.z);
    this.mesh.add(model);
    this.model = model;
  }

  // Smoothly blends from the current animation to the next one.
  _setState(name, fade = CONFIG.player.fade) {
    if (name === this.state) return;
    const next = this.actions[name];
    const prev = this.actions[this.state];
    this.state = name;
    if (!next) return;
    next.enabled = true;
    next.setEffectiveTimeScale(1);
    next.setEffectiveWeight(1);
    if (fade > 0 && prev) {
      next.reset().play();
      prev.crossFadeTo(next, fade, false);
    } else {
      next.reset().play();
    }
  }

  // move: {x, z} from WASD/joystick (camera-relative). tank: {turn, forward} from the
  // arrow keys (Left/Right turn the character, Up/Down walk forward/backward).
  // run: true while Shift / run button is held. colliders: set from colliders.js
  update(dt, move, cameraYaw, run, limit, colliders, tank = { turn: 0, forward: 0 }) {
    const p = this.mesh.position;
    const amount = Math.min(1, Math.hypot(move.x, move.z));
    const useTank = tank.turn !== 0 || tank.forward !== 0;
    this.moving = useTank ? tank.forward !== 0 : amount > 0.05;
    this.turning = useTank && tank.turn !== 0;
    this.backward = false;
    const speed = run ? CONFIG.player.runSpeed : CONFIG.player.walkSpeed;

    if (useTank) {
      // Left = counter-clockwise seen from above (yaw increases).
      this.mesh.rotation.y += tank.turn * CONFIG.player.tankTurnSpeed * dt;
      if (tank.forward !== 0) {
        const f = tank.forward * speed * dt;
        p.x = THREE.MathUtils.clamp(p.x + Math.sin(this.mesh.rotation.y) * f, -limit, limit);
        p.z = THREE.MathUtils.clamp(p.z + Math.cos(this.mesh.rotation.y) * f, -limit, limit);
        if (colliders) resolveCollisions(p, CONFIG.player.radius, colliders);
        this.backward = tank.forward < 0;
      }
    } else if (this.moving) {
      // Rotate input by the camera's yaw so "forward" is away from the camera.
      const sin = Math.sin(cameraYaw), cos = Math.cos(cameraYaw);
      const dx = move.x * cos + move.z * sin;
      const dz = -move.x * sin + move.z * cos;
      p.x = THREE.MathUtils.clamp(p.x + dx * speed * dt, -limit, limit);
      p.z = THREE.MathUtils.clamp(p.z + dz * speed * dt, -limit, limit);
      if (colliders) resolveCollisions(p, CONFIG.player.radius, colliders);

      // Face the movement direction (shortest turn, smoothed).
      const targetYaw = Math.atan2(dx, dz);
      const diff = Math.atan2(Math.sin(targetYaw - this.mesh.rotation.y), Math.cos(targetYaw - this.mesh.rotation.y));
      this.mesh.rotation.y += diff * (1 - Math.exp(-CONFIG.player.turnSmoothing * dt));
    }

    // Stay on the ground.
    p.y = heightAt(p.x, p.z);

    this._setState(this.moving ? (run ? 'run' : 'walk') : 'idle');
    // Walking backward = the walk clip played in reverse.
    const act = this.actions[this.state];
    if (act) act.setEffectiveTimeScale(this.backward ? -1 : 1);
    if (this.mixer) this.mixer.update(dt);
  }

  // Updates only the animation mixer while seated inside a vehicle.
  updateDriving(dt) {
    this.moving = false;
    this.backward = false;
    this._setState(this.actions.driving ? 'driving' : 'idle', 0.15);
    const act = this.actions[this.state];
    if (act) act.setEffectiveTimeScale(1);
    if (this.mixer) this.mixer.update(dt);
  }

  // Seats the player inside a mount Object3D (e.g. jeep.seatMount).
  enterVehicle(seatMount) {
    this.inVehicle = true;
    seatMount.add(this.mesh);
    this.mesh.position.set(0, 0, 0);
    this.mesh.rotation.set(0, 0, 0);
    this._setState(this.actions.driving ? 'driving' : 'idle', 0.15);
  }

  // Returns the player to the scene at exitPos facing exitYaw.
  exitVehicle(scene, exitPos, exitYaw) {
    this.inVehicle = false;
    scene.add(this.mesh);
    this.mesh.position.copy(exitPos);
    this.mesh.rotation.set(0, exitYaw, 0);
    this._setState('idle', 0.15);
  }
}

function cheapMaterial(old) {
  const mat = new THREE.MeshLambertMaterial({
    color: old.color ? old.color.clone() : 0xffffff,
    map: old.map || null,
    transparent: !!old.transparent && old.opacity < 1,
    opacity: old.opacity ?? 1,
  });
  if (old.alphaTest > 0) mat.alphaTest = old.alphaTest;
  return mat;
}

// Removes sideways root motion (Hips position X/Z) so the character
// animates in place while the game code decides where it goes.
function makeInPlace(clip) {
  for (const track of clip.tracks) {
    if (!/hips\.position$/i.test(track.name)) continue;
    const v = track.values;
    const x0 = v[0], z0 = v[2];
    for (let i = 0; i < v.length; i += 3) {
      v[i] = x0;
      v[i + 2] = z0;
    }
  }
}
