// Keyboard handling: the arrow keys (and WASD) drive, R restarts, and the input is sampled
// once a frame into a plain { throttle, steer } pair the car model can use.

const THROTTLE_KEYS = new Set(['ArrowUp', 'KeyW']);
const BRAKE_KEYS = new Set(['ArrowDown', 'KeyS']);
const LEFT_KEYS = new Set(['ArrowLeft', 'KeyA']);
const RIGHT_KEYS = new Set(['ArrowRight', 'KeyD']);

export class Input {
  constructor(target = window) {
    this.down = new Set();
    this.restartRequested = false;
    target.addEventListener('keydown', (event) => {
      if (THROTTLE_KEYS.has(event.code) || BRAKE_KEYS.has(event.code)
        || LEFT_KEYS.has(event.code) || RIGHT_KEYS.has(event.code) || event.code === 'KeyR') {
        event.preventDefault();
      }
      this.down.add(event.code);
      if (event.code === 'KeyR') this.restartRequested = true;
    });
    target.addEventListener('keyup', (event) => {
      this.down.delete(event.code);
    });
    target.addEventListener('blur', () => this.down.clear());
  }

  controls() {
    let throttle = 0;
    if ([...THROTTLE_KEYS].some((key) => this.down.has(key))) throttle += 1;
    if ([...BRAKE_KEYS].some((key) => this.down.has(key))) throttle -= 1;
    let steer = 0;
    if ([...LEFT_KEYS].some((key) => this.down.has(key))) steer -= 1;
    if ([...RIGHT_KEYS].some((key) => this.down.has(key))) steer += 1;
    return { throttle, steer };
  }

  takeRestart() {
    if (!this.restartRequested) return false;
    this.restartRequested = false;
    return true;
  }
}