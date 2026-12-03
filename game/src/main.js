// Entry point: it wires the race, the painter, the dashboard and the keyboard together and
// runs the fixed-timestep loop. The simulation always advances in fifths of a sixtieth of a
// second whatever the display does, so a slow machine races the same race as a fast one.

import { CANVAS, PHYSICS } from './config.js';
import { Race } from './race.js';
import { Renderer } from './render.js';
import { Hud } from './hud.js';
import { Input } from './input.js';
import { SHOTS, prepareShot } from './shots.js';

const canvas = document.getElementById('track');
canvas.width = CANVAS.width;
canvas.height = CANVAS.height;

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const shot = shotName && SHOTS[shotName] ? shotName : null;
const diagnostic = params.get('diag') === '1';

let race = new Race();
let renderer = new Renderer(canvas, race.track);
let hud = new Hud(race);
const input = new Input();
let shotInfo = shot ? prepareShot(shot, race, renderer) : null;
let frozen = Boolean(shot);
let simulationTime = 0;
let accumulator = 0;
let lastFrame = 0;
let frames = 0;

function followCamera() {
  if (renderer.camera.mode !== 'follow') return;
  const player = race.player;
  const camera = renderer.camera;
  camera.x += (player.x - camera.x) * 0.25;
  camera.y += (player.y - camera.y) * 0.25;
}

function stepOnce(dt) {
  simulationTime += dt;
  let controls = { throttle: 0, steer: 0 };
  if (!frozen && shot) {
    const driver = race.autopilotFor(race.player);
    controls = driver.controls(dt, race.cars);
  } else if (!shot) {
    controls = input.controls();
  }
  race.update(dt, controls);
  followCamera();
  if (!shot && input.takeRestart()) restart();
}

function restart() {
  race = new Race();
  renderer = new Renderer(canvas, race.track);
  hud = new Hud(race);
  simulationTime = 0;
  accumulator = 0;
}

function frame(now) {
  if (!lastFrame) lastFrame = now;
  const elapsed = Math.min((now - lastFrame) / 1000, 0.25);
  lastFrame = now;

  if (!frozen) {
    accumulator += elapsed;
    let guard = 0;
    while (accumulator >= PHYSICS.stepSeconds && guard < 12) {
      stepOnce(PHYSICS.stepSeconds);
      accumulator -= PHYSICS.stepSeconds;
      guard += 1;
    }
    if (accumulator > PHYSICS.stepSeconds * 12) accumulator = 0;
  }

  hud.update();
  renderer.draw({
    cars: race.cars,
    state: race.state,
    countdown: race.countdown,
    time: frozen ? now / 1000 : simulationTime,
  });

  frames += 1;
  if (frames === 1) announce();
  if (diagnostic && frames === 2) reportDiagnostics();
  requestAnimationFrame(frame);
}

function announce() {
  const player = race.player;
  document.body.dataset.ready = '1';
  const shownLap = Math.min(Math.max(player.displayLap, 1), race.lapCount);
  document.title = `Apex Circuit · LAP ${shownLap}/${race.lapCount} · `
    + `${player.kmh} km/h · ${race.cars.length} cars`;
}

function reportDiagnostics() {
  const track = race.track;
  let pinch = Infinity;
  const points = track.points;
  const step = 8;
  const guard = 220; // pixels of arclength: closer along the road than this is the same corner
  const arc = (index) => track.distance[Math.min(index, points.length - 1)];
  for (let i = 0; i < points.length; i += step) {
    for (let j = i + step; j < points.length; j += step) {
      const along = Math.abs(arc(j) - arc(i));
      if (Math.min(along, track.total - along) < guard) continue;
      const dx = points[i].x - points[j].x;
      const dy = points[i].y - points[j].y;
      pinch = Math.min(pinch, Math.hypot(dx, dy));
    }
  }
  document.body.dataset.diag = JSON.stringify({
    minRadius: Number(track.tightestRadius().toFixed(1)),
    lapLength: Number(track.total.toFixed(1)),
    closestPass: Number(pinch.toFixed(1)),
    samples: track.count,
    cars: race.cars.length,
    hud: ['hud-lap', 'hud-speed', 'hud-pos'].every((id) => Boolean(document.getElementById(id))),
  });
  document.title = `DIAG ${JSON.stringify({
    minRadius: Number(track.tightestRadius().toFixed(1)),
    lapLength: Number(track.total.toFixed(1)),
    closestPass: Number(pinch.toFixed(1)),
    hud: ['hud-lap', 'hud-speed', 'hud-pos'].every((id) => Boolean(document.getElementById(id))),
  })}`;
}

requestAnimationFrame(frame);

window.addEventListener('resize', () => {
  canvas.width = CANVAS.width;
  canvas.height = CANVAS.height;
});