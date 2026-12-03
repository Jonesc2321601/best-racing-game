// The painter. It draws the night ground, the circuit's asphalt with its red-and-white
// kerbs, the start/finish chequer, the rubber the cars have laid down and the cars
// themselves, all through one camera transform so the same scene works as an overhead map
// or as a chase view.

import { CANVAS, CAR_SIZE, PALETTE, PHYSICS, TRACK } from './config.js';

const TAU = Math.PI * 2;

function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}

export class Renderer {
  constructor(canvas, track) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.track = track;
    this.camera = { mode: 'overview', zoom: 1, x: CANVAS.width / 2, y: CANVAS.height / 2 };
    this.centerline = this.buildCenterlinePath();
    this.time = 0;
    this.shake = { x: 0, y: 0 };
    this.reducedMotion =
      typeof globalThis.matchMedia === 'function' &&
      globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  buildCenterlinePath() {
    const path = new Path2D();
    const points = this.track.points;
    path.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) path.lineTo(points[i].x, points[i].y);
    path.closePath();
    return path;
  }

  setCamera(camera) {
    this.camera = { ...this.camera, ...camera };
  }

  draw(state) {
    const ctx = this.ctx;
    this.time = state.time;
    // Hitting a barrier nudges the whole view. Readers who ask their system for less motion
    // get the same information from the car itself, so the kick is switched off for them.
    const player = state.cars.find((car) => car.isPlayer);
    const kick = player ? Math.min(player.wallHit ?? 0, 0.35) : 0;
    this.shake =
      kick > 0 && !this.reducedMotion
        ? { x: (Math.random() * 2 - 1) * 34 * kick, y: (Math.random() * 2 - 1) * 34 * kick }
        : { x: 0, y: 0 };
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.drawGround();
    this.applyCamera();
    this.drawVenue();
    this.drawTrackAstray();
    this.drawStartFinish();
    this.drawSkids(state.cars);
    for (const car of state.cars) this.drawCar(car);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.drawCountdown(state);
    this.drawCorner();
  }

  applyCamera() {
    const ctx = this.ctx;
    const camera = this.camera;
    const shake = this.reducedMotion ? { x: 0, y: 0 } : this.shake;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.translate(CANVAS.width / 2 + shake.x, CANVAS.height / 2 + shake.y);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.x, -camera.y);
  }

  drawGround() {
    const ctx = this.ctx;
    const gradient = ctx.createLinearGradient(0, 0, 0, CANVAS.height);
    gradient.addColorStop(0, PALETTE.nightTop);
    gradient.addColorStop(1, PALETTE.nightBottom);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);

    ctx.strokeStyle = PALETTE.hazeLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= CANVAS.width; x += 64) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, CANVAS.height);
    }
    for (let y = 0; y <= CANVAS.height; y += 64) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(CANVAS.width, y + 0.5);
    }
    ctx.stroke();

    const glow = ctx.createRadialGradient(640, 430, 80, 640, 430, 720);
    glow.addColorStop(0, 'rgba(58, 92, 128, 0.18)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
  }

  /** Ground shadow, kerb stones, edge line and asphalt, widest first. */
  drawTrackAstray() {
    const ctx = this.ctx;
    const half = TRACK.halfWidth;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.save();
    ctx.shadowColor = PALETTE.trackShadow;
    ctx.shadowBlur = 26;
    ctx.strokeStyle = 'rgba(0,0,0,0.9)';
    ctx.lineWidth = half * 2 + TRACK.kerbWidth * 2 + 22;
    ctx.stroke(this.centerline);
    ctx.restore();

    this.drawKerbStones(half, TRACK.kerbWidth);

    ctx.strokeStyle = PALETTE.edgeLine;
    ctx.lineWidth = half * 2 + TRACK.edgeLineWidth;
    ctx.stroke(this.centerline);

    const asphalt = ctx.createLinearGradient(0, 0, CANVAS.width, CANVAS.height);
    asphalt.addColorStop(0, PALETTE.asphalt);
    asphalt.addColorStop(0.5, PALETTE.asphaltEdge);
    asphalt.addColorStop(1, PALETTE.asphalt);
    ctx.strokeStyle = asphalt;
    ctx.lineWidth = half * 2;
    ctx.stroke(this.centerline);

    // Two faint rubbered-in lines where the cars actually run, and a cool sheen on the asphalt.
    ctx.save();
    ctx.globalAlpha = 0.4;
    ctx.strokeStyle = 'rgba(10, 14, 20, 0.6)';
    ctx.lineWidth = 10;
    const points = this.track.points;
    for (const side of [-19, 19]) {
      const lane = new Path2D();
      for (let i = 0; i < points.length; i += 2) {
        const heading = this.track.heading[i];
        const x = points[i].x - Math.sin(heading) * side;
        const y = points[i].y + Math.cos(heading) * side;
        if (i === 0) lane.moveTo(x, y);
        else lane.lineTo(x, y);
      }
      lane.closePath();
      ctx.stroke(lane);
    }
    ctx.restore();
  }

  /** The red-and-white kerb stones: alternating quads a few steps long, both sides. */
  drawKerbStones(half, width) {
    const ctx = this.ctx;
    const points = this.track.points;
    const count = points.length;
    const stride = 7;
    const inner = half + 1;
    const outer = half + width;
    for (let i = 0; i < count; i += stride) {
      const j = (i + stride) % count;
      const a = points[i];
      const b = points[j];
      const aHeading = this.track.heading[i];
      const bHeading = this.track.heading[j];
      const normalA = { x: -Math.sin(aHeading), y: Math.cos(aHeading) };
      const normalB = { x: -Math.sin(bHeading), y: Math.cos(bHeading) };
      const stone = Math.floor(i / stride) % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
      for (const side of [-1, 1]) {
        ctx.fillStyle = stone;
        ctx.beginPath();
        ctx.moveTo(a.x + normalA.x * inner * side, a.y + normalA.y * inner * side);
        ctx.lineTo(b.x + normalB.x * inner * side, b.y + normalB.y * inner * side);
        ctx.lineTo(b.x + normalB.x * outer * side, b.y + normalB.y * outer * side);
        ctx.lineTo(a.x + normalA.x * outer * side, a.y + normalA.y * outer * side);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  drawStartFinish() {
    const ctx = this.ctx;
    const pose = this.track.poseAt(0);
    const half = TRACK.halfWidth;
    const depth = TRACK.startRowDepth;
    const columns = 12;
    const rows = 2;
    const cell = (half * 2) / columns;
    const rowDepth = depth / rows;

    ctx.save();
    ctx.translate(pose.x, pose.y);
    ctx.rotate(pose.heading);
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < columns; col += 1) {
        ctx.fillStyle = (row + col) % 2 === 0 ? PALETTE.chequerLight : PALETTE.chequerDark;
        ctx.fillRect(-depth / 2 + row * rowDepth, col * cell - half, rowDepth + 0.6, cell + 0.4);
      }
    }
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillRect(-depth / 2 - 6, -half, 3, half * 2);
    ctx.fillRect(depth / 2 + 3, -half, 3, half * 2);
    ctx.restore();

    // The tarmac lettering either side of the chequer, so the line reads as a start line.
    for (const [sign, label] of [[-1, 'START'], [1, 'FINISH']]) {
      ctx.save();
      ctx.translate(pose.x - Math.sin(pose.heading) * 0, pose.y + Math.cos(pose.heading) * 0);
      ctx.rotate(pose.heading);
      ctx.font = '700 13px "Consolas", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(238, 244, 251, 0.85)';
      ctx.fillText(label, sign * (depth / 2 + 30), 0);
      ctx.restore();
    }
  }

  /** The venue around the circuit: grandstands by the line, tyre stacks, a painted name. */
  drawVenue() {
    const ctx = this.ctx;
    const track = this.track;
    const half = TRACK.halfWidth;

    // Pit lane: a service road running inside the start straight, with four garages and a
    // painted label. It is offset along the infield normal, so it follows the straight's curve.
    const laneOffset = -(half + 34);
    const laneHalf = 13;
    const lane = [];
    for (let s = -300; s <= 300; s += 10) {
      const pose = track.poseAt(track.wrapDistance(s));
      const normalX = -Math.sin(pose.heading);
      const normalY = Math.cos(pose.heading);
      lane.push({ x: pose.x + normalX * laneOffset, y: pose.y + normalY * laneOffset, heading: pose.heading });
    }
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const lanePath = new Path2D();
    lane.forEach((point, index) => (index === 0 ? lanePath.moveTo(point.x, point.y) : lanePath.lineTo(point.x, point.y)));
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = laneHalf * 2;
    ctx.stroke(lanePath);
    ctx.strokeStyle = 'rgba(226, 238, 250, 0.5)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([15, 13]);
    ctx.stroke(lanePath);
    ctx.setLineDash([]);

    for (const s of [-210, -140, -70, 0]) {
      const pose = track.poseAt(track.wrapDistance(s));
      const normalX = -Math.sin(pose.heading);
      const normalY = Math.cos(pose.heading);
      ctx.save();
      ctx.translate(
        pose.x + normalX * (laneOffset - laneHalf - 12),
        pose.y + normalY * (laneOffset - laneHalf - 12),
      );
      ctx.rotate(pose.heading);
      ctx.fillStyle = PALETTE.stand;
      ctx.beginPath();
      roundRect(ctx, -24, -11, 48, 22, 4);
      ctx.fill();
      ctx.fillStyle = PALETTE.standLight;
      ctx.fillRect(-18, -5, 24, 3);
      ctx.restore();
    }

    const label = lane[Math.floor(lane.length * 0.18)];
    ctx.save();
    ctx.translate(label.x, label.y - 26);
    ctx.fillStyle = 'rgba(180, 205, 228, 0.5)';
    ctx.font = '700 11px "Consolas", ui-monospace, monospace';
    ctx.letterSpacing = '4px';
    ctx.textAlign = 'left';
    ctx.fillText('PIT LANE', -40, 0);
    ctx.restore();
    ctx.restore();

    const stacks = [0.14, 0.18, 0.29, 0.33, 0.52, 0.56, 0.72, 0.81, 0.86];
    for (const t of stacks) {
      const pose = track.poseAt(track.total * t);
      const normalX = -Math.sin(pose.heading);
      const normalY = Math.cos(pose.heading);
      for (const side of [-1, 1]) {
        for (let k = 0; k < 3; k += 1) {
          const offset = half + 22 + k * 9;
          ctx.fillStyle = k % 2 === 0 ? PALETTE.tyre : PALETTE.tyreDark;
          ctx.beginPath();
          ctx.arc(pose.x + normalX * offset * side, pose.y + normalY * offset * side, 5.4, 0, TAU);
          ctx.fill();
        }
      }
    }

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(150, 180, 210, 0.17)';
    ctx.font = '800 42px "Segoe UI", system-ui, sans-serif';
    ctx.letterSpacing = '13px';
    ctx.fillText('APEX CIRCUIT', TRACK.cx, TRACK.cy + 104);
    ctx.fillStyle = 'rgba(150, 180, 210, 0.24)';
    ctx.font = '600 14px "Consolas", ui-monospace, monospace';
    ctx.letterSpacing = '7px';
    ctx.fillText('NIGHT RACE · 3 LAPS · 4 CARS', TRACK.cx, TRACK.cy + 132);
    ctx.restore();
  }

  drawSkids(cars) {
    const ctx = this.ctx;
    ctx.save();
    for (const car of cars) {
      for (const mark of car.skid) {
        const alpha = clamp(mark.life, 0, 1);
        ctx.globalAlpha = alpha * (mark.dust ? 0.5 : 0.9);
        ctx.fillStyle = mark.dust ? PALETTE.dust : PALETTE.skid;
        ctx.beginPath();
        ctx.arc(mark.x, mark.y, mark.dust ? 5 : 2.6, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  drawCar(car) {
    const ctx = this.ctx;
    const length = CAR_SIZE.length;
    const width = CAR_SIZE.width;

    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.heading);

    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(2, 3, length * 0.55, width * 0.62, 0, 0, TAU);
    ctx.fill();

    if (car.throttle > 0.25 && car.speed > 30) {
      const flicker = 0.7 + 0.3 * Math.sin(this.time * 42 + car.slot);
      const flame = (10 + car.speed * 0.035) * flicker;
      const flameGradient = ctx.createLinearGradient(-length / 2, 0, -length / 2 - flame, 0);
      flameGradient.addColorStop(0, 'rgba(255, 214, 120, 0.95)');
      flameGradient.addColorStop(0.55, 'rgba(255, 122, 40, 0.75)');
      flameGradient.addColorStop(1, 'rgba(255, 60, 20, 0)');
      ctx.fillStyle = flameGradient;
      ctx.beginPath();
      ctx.moveTo(-length / 2 + 1, -width * 0.3);
      ctx.lineTo(-length / 2 - flame, 0);
      ctx.lineTo(-length / 2 + 1, width * 0.3);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = '#0c0f14';
    ctx.fillRect(-length / 2 - 1, -width / 2 - 2.4, 7, 3.2);
    ctx.fillRect(-length / 2 - 1, width / 2 - 0.8, 7, 3.2);
    ctx.fillRect(length / 2 - 7, -width / 2 - 2.4, 6.5, 3.2);
    ctx.fillRect(length / 2 - 7, width / 2 - 0.8, 6.5, 3.2);

    ctx.fillStyle = car.color;
    ctx.beginPath();
    roundRect(ctx, -length / 2, -width / 2, length, width, 4);
    ctx.fill();

    ctx.fillStyle = car.trim;
    ctx.beginPath();
    ctx.moveTo(length / 2 - 1, -width * 0.34);
    ctx.lineTo(length / 2 - 8, -width * 0.2);
    ctx.lineTo(length / 2 - 8, width * 0.2);
    ctx.lineTo(length / 2 - 1, width * 0.34);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(8, 12, 18, 0.85)';
    ctx.beginPath();
    roundRect(ctx, -length * 0.12, -width * 0.32, length * 0.34, width * 0.64, 2.5);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(-length * 0.46, -width * 0.42, 2.2, width * 0.84);

    ctx.fillStyle = '#0c0f14';
    ctx.fillRect(-length / 2 - 2.5, -width * 0.62, CAR_SIZE.wing * 0.10, width * 1.24);
    ctx.fillRect(-length / 2 + 3, -width * 0.5, 3, width);

    if (car.isPlayer) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, length * 0.78, width * 1.05, 0, 0, TAU);
      ctx.stroke();
    }
    if (car.wallHit > 0) {
      ctx.strokeStyle = `rgba(255, 120, 60, ${car.wallHit * 2})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, length * 0.9, width * 1.2, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();

    if (car.isPlayer && this.camera.mode === 'overview') {
      ctx.save();
      ctx.font = '600 11px "Consolas", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(10, 16, 24, 0.8)';
      const label = 'YOU';
      const width2 = ctx.measureText(label).width + 10;
      ctx.fillRect(car.x - width2 / 2, car.y - 32, width2, 15);
      ctx.fillStyle = '#bfefff';
      ctx.fillText(label, car.x, car.y - 20);
      ctx.restore();
    }
  }

  drawCountdown(state) {
    const remaining = state.countdown;
    if (state.state !== 'countdown' || remaining <= 0) return;
    const ctx = this.ctx;
    const number = Math.ceil(remaining - 0.2);
    const text = number > 0 ? String(Math.min(number, 3)) : 'GO!';
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 132px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(8, 12, 18, 0.55)';
    ctx.fillText(text, CANVAS.width / 2 + 4, CANVAS.height / 2 + 6);
    ctx.fillStyle = text === 'GO!' ? '#7dff9b' : PALETTE.accent;
    ctx.fillText(text, CANVAS.width / 2, CANVAS.height / 2);
    ctx.restore();
  }

  drawCorner() {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fillRect(0, 0, CANVAS.width, 1);
    ctx.restore();
  }
}

function roundRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  return ctx;
}

export { roundRect, PHYSICS };