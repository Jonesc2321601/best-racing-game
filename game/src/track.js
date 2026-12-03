// The circuit itself: a closed centre line sampled once into an arclength table, plus the
// queries the rest of the game needs — a point and heading at a distance, the nearest
// sample to a car, the curvature ahead, and the start/finish band's geometry.

import { TRACK } from './config.js';

const TAU = Math.PI * 2;

/** Radius multiplier of the ellipse at parameter t (0..1), from the harmonic series. */
function radialScale(t) {
  const angle = TAU * t;
  let scale = 1;
  for (const term of TRACK.harmonics) {
    scale += term.amp * Math.cos(term.order * angle + term.phase);
  }
  return scale;
}

/** Exact centre-line point at parameter t, in screen pixels. */
export function pointAtParam(t) {
  const theta = TRACK.startPhase - TAU * t;
  const scale = radialScale(t);
  return {
    x: TRACK.cx + TRACK.rx * scale * Math.cos(theta),
    y: TRACK.cy + TRACK.ry * scale * Math.sin(theta),
  };
}

/** Unit tangent of the centre line at parameter t, pointing the way the cars drive. */
export function tangentAtParam(t) {
  const epsilon = 1 / 8192;
  const ahead = pointAtParam(t + epsilon);
  const behind = pointAtParam(t - epsilon);
  const dx = ahead.x - behind.x;
  const dy = ahead.y - behind.y;
  const length = Math.hypot(dx, dy) || 1;
  return { x: dx / length, y: dy / length };
}

export class Track {
  constructor() {
    this.count = TRACK.samples;
    this.halfWidth = TRACK.halfWidth;
    this.points = [];
    this.heading = [];
    this.distance = [];
    this.curvature = [];
    this.build();
    this.total = this.distance[this.count - 1] + this.lastSegment();
  }

  build() {
    const count = this.count;
    for (let i = 0; i < count; i += 1) {
      this.points.push(pointAtParam(i / count));
    }
    for (let i = 0; i < count; i += 1) {
      const next = this.points[(i + 1) % count];
      const here = this.points[i];
      this.heading.push(Math.atan2(next.y - here.y, next.x - here.x));
    }
    let run = 0;
    for (let i = 0; i < count; i += 1) {
      const next = this.points[(i + 1) % count];
      const here = this.points[i];
      this.distance.push(run);
      run += Math.hypot(next.x - here.x, next.y - here.y);
    }
    for (let i = 0; i < count; i += 1) {
      const behind = this.heading[(i - 1 + count) % count];
      const ahead = this.heading[(i + 1) % count];
      let delta = ahead - behind;
      while (delta > Math.PI) delta -= TAU;
      while (delta < -Math.PI) delta += TAU;
      const span = 2 * (run / count);
      this.curvature.push(Math.abs(delta) / Math.max(span, 1));
    }
    this.smoothedCurvature = this.curvature.map((_, i) => {
      let sum = 0;
      for (let k = -6; k <= 6; k += 1) {
        sum += this.curvature[(i + k + count) % count];
      }
      return sum / 13;
    });
  }

  lastSegment() {
    const last = this.points[this.count - 1];
    const first = this.points[0];
    return Math.hypot(first.x - last.x, first.y - last.y);
  }

  wrapDistance(s) {
    const total = this.total;
    return ((s % total) + total) % total;
  }

  /** Distance along the lap of sample i (0..total). */
  distanceOfIndex(i) {
    return this.distance[((i % this.count) + this.count) % this.count];
  }

  /** Interpolated centre-line pose at arclength s (pixels along the lap). */
  poseAt(s) {
    const total = this.total;
    const wrapped = this.wrapDistance(s);
    const step = total / this.count;
    const raw = wrapped / step;
    const index = Math.floor(raw) % this.count;
    const next = (index + 1) % this.count;
    const blend = raw - Math.floor(raw);
    const a = this.points[index];
    const b = this.points[next];
    let headingA = this.heading[index];
    let headingB = this.heading[next];
    let delta = headingB - headingA;
    while (delta > Math.PI) delta -= TAU;
    while (delta < -Math.PI) delta += TAU;
    return {
      x: a.x + (b.x - a.x) * blend,
      y: a.y + (b.y - a.y) * blend,
      heading: headingA + delta * blend,
      index,
    };
  }

  /** Nearest sample index to (x, y). With a hint, only a window around it is searched. */
  nearestIndex(x, y, hint = -1) {
    let best = -1;
    let bestDistance = Infinity;
    if (hint >= 0) {
      for (let k = -70; k <= 70; k += 1) {
        const index = (hint + k + this.count * 2) % this.count;
        const point = this.points[index];
        const distance = (point.x - x) ** 2 + (point.y - y) ** 2;
        if (distance < bestDistance) {
          bestDistance = distance;
          best = index;
        }
      }
      if (bestDistance < 96 * 96) return { index: best, distance: Math.sqrt(bestDistance) };
    }
    for (let index = 0; index < this.count; index += 1) {
      const point = this.points[index];
      const distance = (point.x - x) ** 2 + (point.y - y) ** 2;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = index;
      }
    }
    return { index: best < 0 ? 0 : best, distance: Math.sqrt(bestDistance) };
  }

  /** Arclength of the track position nearest (x, y), starting the search at `hint`. */
  progressAt(x, y, hint = -1) {
    const found = this.nearestIndex(x, y, hint);
    const point = this.points[found.index];
    const next = this.points[(found.index + 1) % this.count];
    const segment = Math.hypot(next.x - point.x, next.y - point.y) || 1;
    const along = ((x - point.x) * (next.x - point.x) + (y - point.y) * (next.y - point.y)) / segment;
    const clamped = Math.min(Math.max(along, 0), segment);
    return {
      index: found.index,
      s: this.wrapDistance(this.distanceOfIndex(found.index) + clamped),
      lateral: this.lateralAt(found.index, x, y),
      offTrack: found.distance > this.halfWidth,
      distanceFromCenter: found.distance,
    };
  }

  /** Signed sideways offset from the centre line at sample i (positive = right of travel). */
  lateralAt(index, x, y) {
    const point = this.points[index];
    const heading = this.heading[index];
    const normalX = -Math.sin(heading);
    const normalY = Math.cos(heading);
    return (x - point.x) * normalX + (y - point.y) * normalY;
  }

  /** Highest safe speed through the corner `ahead` pixels in front of arclength s. */
  cornerSpeed(s, ahead, lateralAccel) {
    const step = this.total / this.count;
    let tightest = 0;
    for (let k = 0; k < ahead; k += step * 2) {
      const pose = this.poseAt(s + k);
      tightest = Math.max(tightest, this.smoothedCurvature[pose.index]);
    }
    if (tightest <= 1e-6) return Infinity;
    return Math.sqrt(lateralAccel / tightest);
  }

  /** A point offset sideways from the centre line, used for grids and AI racing lines. */
  offsetPoint(s, lateral) {
    const pose = this.poseAt(s);
    const normalX = -Math.sin(pose.heading);
    const normalY = Math.cos(pose.heading);
    return {
      x: pose.x + normalX * lateral,
      y: pose.y + normalY * lateral,
      heading: pose.heading,
    };
  }

  /** Smallest radius of curvature over the whole lap, for the developer readout. */
  tightestRadius() {
    let tightest = Infinity;
    for (const value of this.smoothedCurvature) {
      if (value > 1e-6) tightest = Math.min(tightest, 1 / value);
    }
    return tightest;
  }
}