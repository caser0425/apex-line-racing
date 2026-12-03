// The race itself: the grid, the countdown, lap and progress bookkeeping for
// every car, live positions, collisions, skid marks and the final results.
// Rendering and input live elsewhere; this module is pure race state.

import { AI_COUNT, AI_LIVERIES, COLORS, PLAYER_NAME, RACE_LAPS } from './config.js';
import { Car, collideCars } from './car.js';
import { AiDriver } from './ai.js';
import { mulberry32 } from './random.js';

const PLAYER_LIVERY = { body: COLORS.accent, stripe: '#f4f2ec', name: PLAYER_NAME };

export class Race {
  constructor(track, seed = 1) {
    this.track = track;
    this.reset(seed);
  }

  reset(seed) {
    const track = this.track;
    const rng = mulberry32(seed * 7919 + 13);
    this.state = 'title'; // title | countdown | racing | finished
    this.countdownT = 0;
    this.countdownStage = -1;
    this.raceTime = 0;
    this.events = [];
    this.skidMarks = [];
    this.message = null;
    this.messageT = 0;

    // Grid: two columns behind the start line, the quickest AI at the front,
    // the player in the middle of the pack.
    const slots = [];
    const total = AI_COUNT + 1;
    for (let s = 0; s < total; s++) slots.push(s);
    const playerSlot = 3;
    this.cars = [];
    this.drivers = [];
    let aiIdx = 0;
    for (let s = 0; s < total; s++) {
      const row = Math.floor(s / 2);
      const col = s % 2;
      const indexFloat = track.startIndex - 5 - row * 3.4;
      const centre = track.pointAt(indexFloat);
      const idx = track.wrapIndex(Math.round(indexFloat));
      const nrm = track.normals[idx];
      const lateral = col === 0 ? -27 : 27;
      const x = centre.x + nrm.x * lateral;
      const y = centre.y + nrm.y * lateral;
      const tan = track.tangents[idx];
      const angle = Math.atan2(tan.y, tan.x);
      const isPlayer = s === playerSlot;
      const livery = isPlayer ? PLAYER_LIVERY : AI_LIVERIES[aiIdx];
      const car = new Car(x, y, angle, livery, livery.name, isPlayer);
      car.trackIndex = idx;
      const raw = track.progressOfIndex(idx);
      car.totalProgress = raw > 0.5 ? raw - 1 : raw;
      car.prevRaw = raw;
      car.lapTimes = [];
      car.lapStart = 0;
      this.cars.push(car);
      if (isPlayer) {
        this.player = car;
        this.drivers.push(null);
      } else {
        const skill = 1 - aiIdx / AI_COUNT; // front of the grid is quicker
        this.drivers.push(new AiDriver(car, track, rng, skill));
        aiIdx++;
      }
    }
    this.updatePositions();
  }

  startCountdown() {
    this.state = 'countdown';
    this.countdownT = 3.4;
    this.countdownStage = -1;
  }

  updatePositions() {
    // Finishers rank by their finish time; everyone else by race progress.
    const order = [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });
    order.forEach((car, i) => {
      car.place = i + 1;
    });
    this.order = order;
  }

  update(dt, playerControls) {
    if (this.messageT > 0) this.messageT -= dt;

    if (this.state === 'countdown') {
      this.countdownT -= dt;
      const stage = Math.ceil(this.countdownT);
      if (stage !== this.countdownStage && stage >= 1 && stage <= 3) {
        this.countdownStage = stage;
        this.events.push('beep');
      }
      if (this.countdownT <= 0) {
        this.state = 'racing';
        this.raceTime = 0;
        for (const car of this.cars) car.lapStart = 0;
        this.events.push('go');
      }
      return;
    }
    if (this.state !== 'racing') return;

    this.raceTime += dt;
    const track = this.track;

    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      if (car.finished) {
        // Finished cars roll to a stop off the racing line.
        car.update(dt, { throttle: false, brake: car.speed() > 30, left: false, right: false, handbrake: false }, false);
        continue;
      }
      const controls = car.isPlayer
        ? playerControls
        : this.drivers[i].controls(dt, this.cars, this.player.totalProgress, this.raceTime);
      const near = track.nearestIndex(car.x, car.y, car.trackIndex);
      car.trackIndex = near.index;
      const prevX = car.x;
      const prevY = car.y;
      car.update(dt, controls, track.isOffTrack(near.distance));
      if (car.drifting || car.skid > 0.62) {
        this.skidMarks.push({ x1: prevX, y1: prevY, x2: car.x, y2: car.y, a: 0.34 });
        if (this.skidMarks.length > 900) this.skidMarks.splice(0, this.skidMarks.length - 900);
      }

      // Progress: unwrap the raw lap fraction into a continuous total.
      const raw = track.progressOfIndex(car.trackIndex);
      let delta = raw - car.prevRaw;
      if (delta > 0.5) delta -= 1;
      if (delta < -0.5) delta += 1;
      car.totalProgress += delta;
      car.prevRaw = raw;

      const lapsDone = Math.floor(Math.max(car.totalProgress, 0));
      if (car.totalProgress >= (car.lapsDone || 0) + 1 && car.totalProgress >= 0) {
        // Crossed the start/finish line: bank the lap time.
        car.lapsDone = (car.lapsDone || 0) + 1;
        car.lapTimes.push(this.raceTime - car.lapStart);
        car.lapStart = this.raceTime;
        if (car.isPlayer) {
          this.events.push('lap');
          if (car.lapsDone === RACE_LAPS - 1) this.flash('FINAL LAP');
          else if (car.lapsDone < RACE_LAPS) this.flash(`LAP ${car.lapsDone + 1}`);
        }
      }
      car.lap = Math.min(lapsDone + 1, RACE_LAPS);

      if (!car.finished && car.totalProgress >= RACE_LAPS) {
        car.finished = true;
        car.finishTime = this.raceTime;
        if (car.isPlayer) {
          this.state = 'finished';
          this.events.push('finish');
        }
      }
    }

    for (let a = 0; a < this.cars.length; a++) {
      for (let b = a + 1; b < this.cars.length; b++) {
        collideCars(this.cars[a], this.cars[b]);
      }
    }
    this.updatePositions();
  }

  flash(text) {
    this.message = text;
    this.messageT = 2.2;
  }

  playerStats() {
    const p = this.player;
    const times = p.lapTimes;
    return {
      place: p.place,
      field: this.cars.length,
      lap: p.lap,
      laps: RACE_LAPS,
      speedKmh: Math.round(Math.abs(p.forwardSpeed()) * 0.55),
      speedRatio: Math.min(1, Math.abs(p.forwardSpeed()) / 525),
      lastLap: times.length ? times[times.length - 1] : null,
      bestLap: times.length ? Math.min(...times) : null,
      currentLapTime: this.raceTime - p.lapStart,
      raceTime: this.raceTime,
    };
  }

  // Final standings. Everyone gets a virtual finish time — the real one for
  // finishers, and for the rest the moment they would cross the line at the
  // winner's average pace — so the classification and its gaps always agree.
  results() {
    const finishers = this.cars.filter((c) => c.finished);
    if (finishers.length === 0) return [];
    const winner = finishers.reduce((a, b) => (a.finishTime <= b.finishTime ? a : b));
    const base = winner.finishTime;
    const winnerPace = (RACE_LAPS * this.track.totalLength) / base; // units per second
    const rows = this.cars.map((car) => {
      const virtual = car.finished
        ? car.finishTime
        : this.raceTime + ((RACE_LAPS - car.totalProgress) * this.track.totalLength) / winnerPace;
      return { car, virtual };
    });
    rows.sort((a, b) => a.virtual - b.virtual);
    return rows.map(({ car, virtual }) => ({
      name: car.name,
      body: car.livery.body,
      isPlayer: car.isPlayer,
      detail: car === winner ? formatTime(car.finishTime) : `+${(virtual - base).toFixed(1)}s`,
    }));
  }
}

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined) return '—';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
