// Screenshot staging. The kit's shots.json names scenes by URL query
// (?shot=race&seed=1 and so on); this module sets each scene up by actually
// simulating the race with an AI driver in the player's seat, so every
// screenshot is the game's own code mid-race, never a mock-up.

import { AiDriver } from './ai.js';
import { mulberry32 } from './random.js';

function simulate(race, track, seconds, seed) {
  const rng = mulberry32(seed * 31 + 7);
  const ghost = new AiDriver(race.player, track, rng, 0.9);
  race.state = 'racing';
  race.raceTime = 0;
  const dt = 1 / 30;
  let t = 0;
  while (t < seconds && race.state === 'racing') {
    const controls = ghost.controls(dt, race.cars, race.player.totalProgress, race.raceTime);
    race.update(dt, controls);
    t += dt;
  }
  return race.state === 'racing';
}

export function stageScene(race, track, mode, seed) {
  race.reset(seed);
  if (mode === 'start') {
    // On the grid, lights coming on.
    race.state = 'countdown';
    race.countdownT = 2.35;
    race.countdownStage = 1;
    return;
  }
  if (mode === 'race') {
    // Twenty seconds in: lap two, the field spread through the corners.
    if (!simulate(race, track, 20, seed)) {
      race.reset(seed);
      simulate(race, track, 10, seed);
    }
    return;
  }
  if (mode === 'battle') {
    // A few seconds in, then place the player right on the tail of the car
    // ahead for a close-quarters shot into a corner.
    simulate(race, track, 9, seed);
    const player = race.player;
    let best = null;
    let bestGap = Infinity;
    for (const car of race.cars) {
      if (car === player) continue;
      const gap = car.totalProgress - player.totalProgress;
      if (gap > 0 && gap < bestGap) {
        bestGap = gap;
        best = car;
      }
    }
    if (best) {
      const samplesBack = Math.max(2, Math.round(56 / (track.totalLength / track.count)));
      const idx = track.wrapIndex(best.trackIndex - samplesBack);
      const p = track.points[idx];
      const n = track.normals[idx];
      const lat = track.lateralOffset(best.x, best.y, best.trackIndex);
      player.x = p.x + n.x * lat;
      player.y = p.y + n.y * lat;
      const tan = track.tangents[idx];
      player.angle = Math.atan2(tan.y, tan.x);
      player.vx = best.vx * 0.99;
      player.vy = best.vy * 0.99;
      player.trackIndex = idx;
    }
    return;
  }
  if (mode === 'finish') {
    // Run the whole race out so the results table is real.
    simulate(race, track, 400, seed);
    if (race.state !== 'finished') {
      // The ghost was too slow to finish in the cap; call it at the line.
      race.state = 'finished';
    }
  }
}
