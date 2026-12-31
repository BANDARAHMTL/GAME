// Reads keyboard (WASD / arrows) and a touch joystick.
// Exposes one thing: getMove() -> { x, z } with values from -1 to 1.
export class Input {
  constructor() {
    this.keys = new Set();
    this.touch = { x: 0, z: 0 };
    this.touchRun = false;
    this.enterQueued = false;
    window.addEventListener('keydown', (e) => {
      if (e.code.startsWith('Arrow')) e.preventDefault();
      if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !e.repeat) {
        this.enterQueued = true;
      }
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    this._setupJoystick();
    this._setupRunButton();
    this._setupEnterButton();
  }

  // Returns true once per Enter press (keyboard or on-screen mobile button).
  consumeEnter() {
    if (!this.enterQueued) return false;
    this.enterQueued = false;
    return true;
  }

  // Driving controls: Arrows or WASD (or touch joystick).
  getDrive() {
    const k = this.keys;
    let throttle = (k.has('ArrowUp') || k.has('KeyW') ? 1 : 0) - (k.has('ArrowDown') || k.has('KeyS') ? 1 : 0);
    let steer = (k.has('ArrowLeft') || k.has('KeyA') ? 1 : 0) - (k.has('ArrowRight') || k.has('KeyD') ? 1 : 0);
    if (Math.abs(this.touch.z) > 0.1) throttle -= this.touch.z;
    if (Math.abs(this.touch.x) > 0.1) steer -= this.touch.x;
    return {
      throttle: Math.max(-1, Math.min(1, throttle)),
      steer: Math.max(-1, Math.min(1, steer)),
    };
  }

  _setupEnterButton() {
    const btn = document.getElementById('enter-btn');
    if (!btn) return;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.enterQueued = true;
    });
  }

  // Arrow keys: Left/Right turn the character, Up/Down walk forward/backward.
  getTank() {
    const k = this.keys;
    return {
      turn: (k.has('ArrowLeft') ? 1 : 0) - (k.has('ArrowRight') ? 1 : 0),
      forward: (k.has('ArrowUp') ? 1 : 0) - (k.has('ArrowDown') ? 1 : 0),
    };
  }

  // Shift (keyboard) or the on-screen RUN button (touch).
  isRunning() {
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchRun;
  }

  _setupRunButton() {
    const btn = document.getElementById('run-btn');
    if (!btn) return;
    const set = (v) => (e) => { e.preventDefault(); this.touchRun = v; btn.classList.toggle('active', v); };
    btn.addEventListener('pointerdown', set(true));
    btn.addEventListener('pointerup', set(false));
    btn.addEventListener('pointercancel', set(false));
    btn.addEventListener('pointerleave', set(false));
  }

  getMove() {
    const k = this.keys;
    let x = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
    let z = (k.has('KeyS') ? 1 : 0) - (k.has('KeyW') ? 1 : 0);
    x += this.touch.x;
    z += this.touch.z;
    const len = Math.hypot(x, z);
    return len > 1 ? { x: x / len, z: z / len } : { x, z };
  }

  _setupJoystick() {
    const zone = document.getElementById('joystick');
    const knob = document.getElementById('joystick-knob');
    if (!zone || !knob) return;
    const radius = 40;
    let activeId = null;

    const update = (e) => {
      const r = zone.getBoundingClientRect();
      let dx = e.clientX - (r.left + r.width / 2);
      let dy = e.clientY - (r.top + r.height / 2);
      const len = Math.hypot(dx, dy);
      if (len > radius) { dx = (dx / len) * radius; dy = (dy / len) * radius; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.touch.x = dx / radius;
      this.touch.z = dy / radius;
    };
    const end = (e) => {
      if (e.pointerId !== activeId) return;
      activeId = null;
      knob.style.transform = 'translate(0, 0)';
      this.touch.x = 0;
      this.touch.z = 0;
    };

    zone.addEventListener('pointerdown', (e) => {
      activeId = e.pointerId;
      zone.setPointerCapture(e.pointerId);
      update(e);
    });
    zone.addEventListener('pointermove', (e) => { if (e.pointerId === activeId) update(e); });
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
  }
}
