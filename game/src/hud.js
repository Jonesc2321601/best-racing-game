// The dashboard: it writes the live numbers into the DOM overlay (lap counter, position,
// speed, race and lap clocks, the running order) and opens the result panel when the
// chequered flag falls. Keeping the readouts as DOM text keeps them crisp at any size while
// the track stays on the canvas.

function pad(value) {
  return String(Math.floor(value)).padStart(2, '0');
}

export function formatClock(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '--:--.--';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  const whole = Math.floor(rest);
  const hundredths = Math.floor((rest - whole) * 100);
  return `${pad(minutes)}:${pad(whole)}.${pad(hundredths)}`;
}

export class Hud {
  constructor(race) {
    this.race = race;
    this.elements = {
      lap: document.getElementById('hud-lap'),
      pos: document.getElementById('hud-pos'),
      speed: document.getElementById('hud-speed'),
      time: document.getElementById('hud-time'),
      lapTime: document.getElementById('hud-lap-time'),
      best: document.getElementById('hud-best'),
      standings: document.getElementById('hud-standings'),
      panel: document.getElementById('finish-panel'),
      panelTitle: document.getElementById('finish-title'),
      panelLaps: document.getElementById('finish-laps'),
      panelTotal: document.getElementById('finish-total'),
      panelBest: document.getElementById('finish-best'),
      banner: document.getElementById('race-banner'),
    };
    this.lastStandingsKey = '';
  }

  update() {
    const player = this.race.player;
    const laps = this.race.lapCount;
    const currentLap = Math.min(Math.max(player.lap, 1), laps);
    const el = this.elements;

    if (el.lap) el.lap.textContent = `${currentLap}/${laps}`;
    if (el.pos) el.pos.textContent = `${player.place}/${this.race.cars.length}`;
    if (el.speed) el.speed.textContent = String(player.kmh);
    if (el.time) el.time.textContent = formatClock(this.race.state === 'countdown' ? 0 : this.race.raceTime);
    if (el.lapTime) {
      // On the run to the flag the last completed lap is the interesting number; mid-race it
      // is the live clock of the lap being driven right now.
      const lastLap = player.lapTimes[player.lapTimes.length - 1];
      const lapClock = player.finished && lastLap ? lastLap : this.race.raceTime - player.lapStart;
      el.lapTime.textContent = formatClock(Math.max(0, this.race.state === 'countdown' ? 0 : lapClock));
    }
    if (el.best) {
      el.best.textContent = player.bestLap === Infinity ? '--:--.--' : formatClock(player.bestLap);
    }
    this.updateStandings();
    this.updateBanner();
    this.updatePanel();
  }

  updateStandings() {
    const el = this.elements.standings;
    if (!el) return;
    const key = this.race.standings
      .map((car) => `${car.place}:${car.id}:${car.lap}:${Math.round(car.progress / 10)}`)
      .join('|');
    if (key === this.lastStandingsKey) return;
    this.lastStandingsKey = key;
    el.innerHTML = '';
    for (const car of this.race.standings) {
      const row = document.createElement('div');
      row.className = `standing${car.isPlayer ? ' me' : ''}`;
      row.innerHTML = `
        <span class="place">${car.place}</span>
        <span class="chip" style="background:${car.color}"></span>
        <span class="who">${car.name}</span>
        <span class="lap">${Math.min(Math.max(car.lap, 1), this.race.lapCount)}/${this.race.lapCount}</span>`;
      el.appendChild(row);
    }
  }

  updateBanner() {
    const banner = this.elements.banner;
    if (!banner) return;
    if (this.race.state === 'finished') {
      banner.textContent = 'CHEQUERED FLAG';
      banner.classList.add('show');
    } else if (this.race.state === 'racing' && this.race.raceTime < 3) {
      banner.textContent = 'ROLLING START';
      banner.classList.add('show');
    } else {
      banner.classList.remove('show');
    }
  }

  updatePanel() {
    const panel = this.elements.panel;
    if (!panel) return;
    if (this.race.state !== 'finished') {
      panel.classList.remove('show');
      return;
    }
    const player = this.race.player;
    const results = this.race.results();
    const el = this.elements;
    if (el.panelTitle) {
      el.panelTitle.textContent = `P${player.place} OF ${this.race.cars.length} — RACE COMPLETE`;
    }
    if (el.panelTotal) el.panelTotal.textContent = formatClock(player.finishTime);
    if (el.panelBest) {
      el.panelBest.textContent = player.bestLap === Infinity ? '--:--.--' : formatClock(player.bestLap);
    }
    if (el.panelLaps) {
      el.panelLaps.innerHTML = '';
      results.forEach((row) => {
        const line = document.createElement('div');
        line.className = `result-row${row.isPlayer ? ' me' : ''}`;
        const best = row.bestLap ? formatClock(row.bestLap) : '--:--.--';
        line.innerHTML = `
          <span class="place">${row.place}</span>
          <span class="chip" style="background:${row.color}"></span>
          <span class="who">${row.name}</span>
          <span class="laps">${row.lapTimes.length}/${this.race.lapCount}</span>
          <span class="best">${best}</span>`;
        el.panelLaps.appendChild(line);
      });
    }
    panel.classList.add('show');
  }
}