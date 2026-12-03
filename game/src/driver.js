// Rival drivers. Each one looks a fixed distance up the road, aims at a point on its own
// lane of the track and trims its throttle to the sharpest corner in front of it, so the
// pack spreads out, closes up in the slow section and can be overtaken. The screenshot
// presets reuse the same driver to steer the player car, so a captured frame is a real frame.

import { PHYSICS } from './config.js';

const TAU = Math.PI * 2;

function wrapAngle(angle) {
  let value = angle;
  while (value > Math.PI) value -= TAU;
  while (value < -Math.PI) value += TAU;
  return value;
}

export class Driver {
  constructor(car, track, options = {}) {
    this.car = car;
    this.track = track;
    this.skill = options.skill ?? 1;
    this.lane = options.lane ?? 0;
    this.lateralAccel = PHYSICS.lateralAccel * this.skill;
    this.lookaheadScale = options.lookaheadScale ?? 0.30;
    this.drift = Math.random() * TAU;
  }

  /** Controls for one car at this step: the pack's rubber-band is deliberately mild. */
  controls(dt, cars) {
    const car = this.car;
    const track = this.track;
    const speed = Math.max(car.speed, 1);
    const lookahead = Math.min(Math.max(speed * this.lookaheadScale, 42), 118);

    this.drift += dt * 0.9;
    const laneShift = Math.sin(this.drift) * 6;
    const target = track.offsetPoint(car.progress + lookahead, this.avoid(cars) + laneShift);

    const toTargetX = target.x - car.x;
    const toTargetY = target.y - car.y;
    const desired = Math.atan2(toTargetY, toTargetX);
    const error = wrapAngle(desired - car.heading);
    const steer = Math.max(-1, Math.min(1, error * 2.6 - car.lateralSpeed / 420));

    const brakingZone = Math.max(speed * 1.15, 150);
    const cornerLimit = track.cornerSpeed(car.progress, brakingZone, this.lateralAccel);
    const aimSpeed = Math.min(car.topSpeed * 0.995, cornerLimit);
    let throttle;
    if (speed > aimSpeed * 1.04) {
      throttle = -Math.min(1, (speed - aimSpeed) / 90);
    } else {
      const wobble = 0.92 + 0.08 * Math.sin(this.drift * 2.3);
      throttle = Math.min(1, Math.max(0.35, (aimSpeed - speed) / 60)) * wobble;
    }
    if (Math.abs(error) > 0.5) throttle = Math.min(throttle, 0.45);
    return { throttle, steer };
  }

  /** Sideways target that pulls a driver around a car it is about to touch. */
  avoid(cars) {
    let lane = this.lane;
    for (const other of cars) {
      if (other === this.car || other.finished) continue;
      const gap = other.progress - this.car.progress;
      const ahead = gap > -30 && gap < 95;
      if (!ahead) continue;
      const myLane = this.car.progress > 0 ? this.lane : this.lane;
      const sideways = (other.lateral ?? 0) - myLane;
      if (Math.abs(sideways) < 26) {
        lane += sideways >= 0 ? -30 : 30;
      }
    }
    const limit = this.track.halfWidth - 18;
    return Math.max(-limit, Math.min(limit, lane));
  }
}

export { wrapAngle, PHYSICS };