// Screenshot presets. Opening the game with ?shot=start|mid|chase|finish places it at a chosen
// moment of a real race: the preset runs the same fixed-step simulation the player runs, with
// a driver steering the player's car, so a captured frame is a frame the game can produce by
// itself. Nothing here draws anything — the frame is whatever the physics has reached.

const STEP_LIMIT_SECONDS = 400;

/** Distance between two cars in pixels. */
function gap(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** The closest rival to the player, or null when the field has already spread out. */
function nearestRival(race, within) {
  let best = null;
  let bestGap = within;
  for (const car of race.cars) {
    if (car === race.player) continue;
    const distance = gap(car, race.player);
    if (distance < bestGap) {
      best = car;
      bestGap = distance;
    }
  }
  return best;
}

export const SHOTS = {
  launch: {
    label: 'off the line',
    countdown: 0,
    until: (race) =>
      race.state === 'racing' &&
      race.player.progress > race.track.total * 0.018 &&
      race.player.progress < race.track.total * 0.075,
    cameraFor: (race) => ({ mode: 'follow', zoom: 1.3, x: race.player.x, y: race.player.y }),
  },
  start: {
    label: 'grid, lights out',
    countdown: 2.5,
    camera: { mode: 'overview' },
  },
  mid: {
    label: 'mid-race, pack in the hairpin',
    until: (race) =>
      race.state === 'racing' &&
      race.player.lap >= 2 &&
      race.player.progress > race.track.total * 0.42 &&
      nearestRival(race, 170) !== null,
    cameraFor: (race) => {
      const rival = nearestRival(race, 170);
      const x = rival ? (race.player.x + rival.x) / 2 : race.player.x;
      const y = rival ? (race.player.y + rival.y) / 2 : race.player.y;
      return { mode: 'follow', zoom: 1.45, x, y };
    },
  },
  chase: {
    label: 'chase view, side by side',
    until: (race) =>
      race.state === 'racing' &&
      race.player.lap >= 1 &&
      race.player.progress > race.track.total * 0.25 &&
      nearestRival(race, 110) !== null,
    cameraFor: (race) => {
      const rival = nearestRival(race, 110);
      const x = rival ? (race.player.x + rival.x) / 2 : race.player.x;
      const y = rival ? (race.player.y + rival.y) / 2 : race.player.y;
      return { mode: 'follow', zoom: 1.9, x, y };
    },
  },
  finish: {
    label: 'chequered flag',
    until: (race) => race.state === 'finished',
    camera: { mode: 'overview' },
  },
};

export function prepareShot(name, race, renderer) {
  const preset = SHOTS[name];
  if (!preset) return null;
  if (preset.countdown) race.countdown = preset.countdown;

  const dt = race.stepSeconds;
  const driver = race.autopilotFor(race.player);
  const limit = Math.round(STEP_LIMIT_SECONDS / dt);

  if (preset.until) {
    for (let steps = 0; steps < limit; steps += 1) {
      if (preset.until(race)) break;
      const controls = race.state === 'countdown' ? { throttle: 0, steer: 0 } : driver.controls(dt, race.cars);
      race.update(dt, controls);
    }
  }

  const camera = preset.cameraFor ? preset.cameraFor(race) : preset.camera;
  renderer.setCamera(camera);
  return { preset, camera };
}