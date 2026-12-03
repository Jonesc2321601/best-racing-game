// One racing car: an arcade model that keeps a forward and a sideways velocity in the car's
// own frame, so the tail steps out under throttle and the grip pulls it back. It also owns
// its skid trail, its distance along the lap and the lap it is on.

import { CAR_SIZE, PHYSICS } from './config.js';

const TAU = Math.PI * 2;

function wrapAngle(angle) {
  let value = angle;
  while (value > Math.PI) value -= TAU;
  while (value < -Math.PI) value += TAU;
  return value;
}

export class Car {
  constructor(spec, pose) {
    this.spec = spec;
    this.id = spec.id;
    this.name = spec.name;
    this.color = spec.color;
    this.trim = spec.trim;
    this.isPlayer = Boolean(spec.isPlayer);
    this.topSpeed = spec.topSpeed;
    this.accel = spec.accel;
    this.grip = spec.grip;

    this.x = pose.x;
    this.y = pose.y;
    this.heading = pose.heading;
    this.forwardSpeed = 0;
    this.lateralSpeed = 0;
    this.steer = 0;
    this.throttle = 0;
    this.braking = false;

    this.offTrack = false;
    this.lap = 0;
    this.progress = pose.s ?? 0;
    this.hintIndex = pose.index ?? 0;
    this.lapStart = 0;
    this.lapTimes = [];
    this.finished = false;
    this.finishTime = 0;
    this.bestLap = Infinity;
    this.skid = [];
    this.dustTimer = 0;
    this.wheelAngle = 0;
    this.slipAmount = 0;
    this.place = 1;
  }

  get speed() {
    return Math.abs(this.forwardSpeed);
  }

  get kmh() {
    return Math.round(this.speed * PHYSICS.kmhPerPixelSecond);
  }

  /** Steering authority falls off a little with speed, like a real rack. */
  steeringAuthority() {
    const speedRatio = Math.min(this.speed / this.topSpeed, 1);
    const launch = Math.min(this.speed / 55, 1);
    return PHYSICS.steeringRateMax * launch * (1 - PHYSICS.steeringFalloff * speedRatio);
  }

  /** Advance one fixed step. `controls` holds throttle (-1..1) and steer (-1..1). */
  step(dt, track, controls) {
    if (this.finished) {
      this.forwardSpeed *= Math.exp(-2.4 * dt);
      this.lateralSpeed *= Math.exp(-4.0 * dt);
      this.integrate(dt);
      return;
    }
    const throttle = Math.max(-1, Math.min(1, controls.throttle));
    const steer = Math.max(-1, Math.min(1, controls.steer));
    this.throttle = throttle;
    this.steer = steer;
    this.braking = throttle < -0.15 && this.forwardSpeed > 8;

    let forward = this.forwardSpeed;
    const limit = this.topSpeed * (this.offTrack ? PHYSICS.offTrackSpeedFactor : 1);

    if (throttle > 0) {
      forward += this.accel * throttle * dt;
    } else if (throttle < 0) {
      forward += PHYSICS.brakePower * throttle * dt;
    }

    const dragRate = this.offTrack
      ? PHYSICS.dragOffTrack
      : throttle > 0
        ? PHYSICS.dragOnThrottle
        : PHYSICS.dragCoasting;
    forward -= forward * dragRate * dt;
    forward = Math.min(forward, limit);
    forward = Math.max(forward, -PHYSICS.reverseTopSpeed);

    let lateral = this.lateralSpeed;
    const gripRate = this.offTrack ? PHYSICS.lateralGripOffRoad : PHYSICS.lateralGripOnRoad;
    lateral *= Math.exp(-gripRate * this.grip * dt);

    const direction = forward < -2 ? -1 : 1;
    this.heading += steer * this.steeringAuthority() * dt * direction;
    this.wheelAngle += (steer - this.wheelAngle) * Math.min(1, dt * 12);

    // Throttle in a corner pushes the tail out: the sideways impulse grows with the slip.
    const slip = Math.min(Math.abs(lateral) / 260, 1);
    if (throttle > 0.2 && Math.abs(steer) > 0.35) {
      lateral += steer * throttle * 46 * dt * (0.4 + slip);
    }

    this.forwardSpeed = forward;
    this.lateralSpeed = lateral;
    this.slipAmount += (Math.abs(lateral) / 260 - this.slipAmount) * Math.min(1, dt * 8);
    this.integrate(dt);
    this.followTrack(dt, track);
  }

  integrate(dt) {
    const cos = Math.cos(this.heading);
    const sin = Math.sin(this.heading);
    const vx = cos * this.forwardSpeed - sin * this.lateralSpeed;
    const vy = sin * this.forwardSpeed + cos * this.lateralSpeed;
    this.x += vx * dt;
    this.y += vy * dt;
    this.velocityX = vx;
    this.velocityY = vy;
  }

  /** Keep the car inside the barriers, remember its lap, and lay down rubber. */
  followTrack(dt, track) {
    // A car that ever leaves the barrier maths in a broken state is put back on the racing
    // line instead of poisoning the whole field with NaN coordinates.
    if (!Number.isFinite(this.x) || !Number.isFinite(this.y)) {
      const pose = track.poseAt(this.progress || 0);
      this.x = pose.x;
      this.y = pose.y;
      this.heading = pose.heading;
      this.forwardSpeed = 0;
      this.lateralSpeed = 0;
      this.velocityX = 0;
      this.velocityY = 0;
      this.hintIndex = pose.index;
    }
    const info = track.progressAt(this.x, this.y, this.hintIndex);
    this.hintIndex = info.index;
    this.offTrack = info.distanceFromCenter > track.halfWidth - CAR_SIZE.radius * 0.35;
    this.progress = info.s;

    const limit = track.halfWidth - CAR_SIZE.radius;
    if (info.distanceFromCenter > limit) {
      const normalX = -Math.sin(this.heading);
      const normalY = Math.cos(this.heading);
      const overshoot = info.distanceFromCenter - limit;
      const sign = info.lateral > 0 ? 1 : -1;
      this.x -= normalX * overshoot * sign;
      this.y -= normalY * overshoot * sign;

      const sideways = this.velocityX * normalX + this.velocityY * normalY;
      if (sideways * sign > 0) {
        const bounce = -sideways * (1 + PHYSICS.wallBounce);
        this.velocityX += normalX * bounce;
        this.velocityY += normalY * bounce;
        this.forwardSpeed *= 0.72;
        this.lateralSpeed *= -PHYSICS.wallBounce;
        this.wallHit = 0.35;
      }
    }
    if (this.wallHit > 0) this.wallHit = Math.max(0, this.wallHit - dt);

    if (this.offTrack) {
      this.dustTimer -= dt;
      if (this.dustTimer <= 0) {
        this.dustTimer = 0.05;
        this.skid.push({ x: this.x, y: this.y, life: 1, dust: true });
      }
    }

    const sliding = Math.abs(this.lateralSpeed) > 55 || (this.steer > 0.4 && this.speed > 210);
    if (sliding && this.speed > 90) {
      const cos = Math.cos(this.heading);
      const sin = Math.sin(this.heading);
      for (const side of [-1, 1]) {
        this.skid.push({
          x: this.x - cos * 9 - sin * side * 6,
          y: this.y - sin * 9 + cos * side * 6,
          life: 1,
        });
      }
    }
    if (this.skid.length > 220) this.skid.splice(0, this.skid.length - 220);
    for (const mark of this.skid) mark.life -= dt * 0.30;
    this.skid = this.skid.filter((mark) => mark.life > 0);
  }

  /** Called by the race when the car crosses the start/finish band forwards. */
  completeLap(raceTime) {
    const lapTime = raceTime - this.lapStart;
    this.lapStart = raceTime;
    if (this.lap > 0) {
      this.lapTimes.push(lapTime);
      this.bestLap = Math.min(this.bestLap, lapTime);
    }
    this.lap += 1;
  }

  get displayLap() {
    return Math.max(1, Math.min(this.lap, 99));
  }
}