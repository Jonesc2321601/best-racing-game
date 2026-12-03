// Race control: it builds the circuit, lays the cars out on the grid, runs the countdown,
// counts each car's laps as it crosses the start/finish band, keeps the running order and
// closes the race when the player has done the distance.

import { CARS, PHYSICS, RACE } from './config.js';
import { Car } from './car.js';
import { Driver } from './driver.js';
import { Track } from './track.js';

const LANES = [-18, 18, -18, 18];

export class Race {
  constructor() {
    this.track = new Track();
    this.cars = [];
    this.drivers = new Map();
    this.state = 'countdown';
    this.countdown = RACE.countdownSeconds;
    this.raceTime = 0;
    this.lapCount = RACE.laps;
    this.finishedAt = 0;
    this.events = [];
    this.buildGrid();
  }

  buildGrid() {
    const startLine = this.track.total - 46;
    const specs = [...CARS];
    specs.forEach((spec, order) => {
      const row = Math.floor(order / 2);
      const side = order % 2 === 0 ? -1 : 1;
      const s = startLine - row * RACE.gridGapAlong;
      const lateral = side * RACE.gridGapLateral;
      const pose = this.track.offsetPoint(this.track.wrapDistance(s), lateral);
      const car = new Car(spec, {
        x: pose.x,
        y: pose.y,
        heading: pose.heading,
        s: this.track.wrapDistance(s),
        index: this.track.nearestIndex(pose.x, pose.y).index,
      });
      car.lateral = lateral;
      car.slot = order;
      this.cars.push(car);
      if (!spec.isPlayer) {
        this.drivers.set(car.id, new Driver(car, this.track, {
          skill: 0.93 + order * 0.035,
          lane: LANES[order] ?? 0,
        }));
      }
    });
  }

  /** A driver that can steer the player car too, for attract mode and the shot presets. */
  autopilotFor(car) {
    return new Driver(car, this.track, { skill: 0.99, lane: 0, lookaheadScale: 0.32 });
  }

  update(dt, playerControls) {
    if (this.state === 'countdown') {
      this.countdown -= dt;
      if (this.countdown <= 0) {
        this.state = 'racing';
        for (const car of this.cars) car.lapStart = 0;
      }
      return;
    }
    if (this.state === 'finished') {
      for (const car of this.cars) car.step(dt, this.track, { throttle: 0, steer: 0 });
      this.sortPlaces();
      return;
    }

    this.raceTime += dt;
    for (const car of this.cars) {
      let controls;
      if (car.isPlayer && !car.finished) {
        controls = playerControls ?? { throttle: 0, steer: 0 };
      } else {
        const driver = this.drivers.get(car.id) ?? this.autopilotFor(car);
        controls = driver.controls(dt, this.cars);
      }
      this.stepCar(car, dt, controls);
    }
    this.sortPlaces();
    const player = this.player;
    if (player.finished && this.state === 'racing') {
      this.state = 'finished';
      this.finishedAt = this.raceTime;
      this.events.push({ kind: 'finish', car: player.id, time: this.finishedAt });
    }
  }

  stepCar(car, dt, controls) {
    const before = car.progress;
    car.step(dt, this.track, controls);
    const after = car.progress;
    const half = this.track.total / 2;
    if (after - before < -half) {
      if (!car.finished) car.completeLap(this.raceTime);
      if (car.lap > this.lapCount) this.finish(car);
    } else if (after - before > half) {
      car.lap = Math.max(0, car.lap - 1);
    }
    car.lateral = this.track.lateralAt(car.hintIndex, car.x, car.y);
  }

  finish(car) {
    car.finished = true;
    car.finishTime = this.raceTime;
    car.place = 1;
    car.finishOrder = this.cars.filter((other) => other.finished).length;
  }

  sortPlaces() {
    const order = [...this.cars].sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.lap !== b.lap) return b.lap - a.lap;
      return b.progress - a.progress;
    });
    order.forEach((car, index) => {
      car.place = index + 1;
    });
    this.order = order;
  }

  get player() {
    return this.cars.find((car) => car.isPlayer);
  }

  get standings() {
    return this.order ?? this.cars;
  }

  /** Everything the finish panel needs. */
  results() {
    return this.standings.map((car) => ({
      place: car.place,
      name: car.name,
      color: car.color,
      isPlayer: car.isPlayer,
      lapTimes: car.lapTimes.slice(),
      bestLap: car.bestLap === Infinity ? null : car.bestLap,
      total: car.finished ? car.finishTime : null,
    }));
  }

  get stepSeconds() {
    return PHYSICS.stepSeconds;
  }
}