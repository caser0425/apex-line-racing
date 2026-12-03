// The AI drivers. Each one steers for a target point on the racing line a
// lookahead distance ahead, holds a personal lateral offset (so the field
// spreads across the road and shuffles as offsets drift), slows for the
// curvature ahead, checks its mirrors for the car in front, and gets a small
// rubber-band so a race stays a race for all three laps.

import { AI, TRACK_HALF_WIDTH } from './config.js';
import { angleDelta, clamp, randRange } from './random.js';

export class AiDriver {
  constructor(car, track, rng, skill) {
    this.car = car;
    this.track = track;
    this.skill = skill; // 0..1, set at the grid
    this.topSpeed = randRange(rng, AI.baseSpeedMin, AI.baseSpeedMax);
    this.baseOffset = randRange(rng, -TRACK_HALF_WIDTH * 0.45, TRACK_HALF_WIDTH * 0.45);
    this.offsetPhase = randRange(rng, 0, Math.PI * 2);
    this.offsetSpeed = randRange(rng, 0.05, 0.11);
  }

  controls(dt, allCars, playerProgress, raceTime) {
    const car = this.car;
    const track = this.track;

    // Wandering lateral offset: each driver prefers a slightly different line
    // and drifts across it slowly, which makes overtakes happen on its own.
    const offset = this.baseOffset + Math.sin(raceTime * this.offsetSpeed + this.offsetPhase) * TRACK_HALF_WIDTH * 0.22;

    // Target: a point lookahead samples ahead of the car's nearest sample.
    const look = Math.round(AI.lookahead / (track.totalLength / track.count));
    const targetIndex = track.wrapIndex(car.trackIndex + look);
    const centre = track.points[targetIndex];
    const nrm = track.normals[targetIndex];
    const tx = centre.x + nrm.x * offset;
    const ty = centre.y + nrm.y * offset;

    const desired = Math.atan2(ty - car.y, tx - car.x);
    const delta = angleDelta(car.angle, desired);
    const steer = {
      left: delta < -0.03,
      right: delta > 0.03,
      throttle: false,
      brake: false,
      handbrake: false,
    };

    // Speed for the corner ahead: read the worst curvature in the lookahead
    // window and pick a speed for it, eased by driver skill.
    let worst = 0;
    for (let k = 4; k < look; k += 4) {
      worst = Math.max(worst, track.curvature[track.wrapIndex(car.trackIndex + k)]);
    }
    let target = this.topSpeed * clamp(1.12 - worst * AI.cornerCaution * (1.06 - this.skill * 0.12), 0.34, 1);

    // Rubber-band: fall behind the player and you find a little pace; run far
    // ahead and you lose a little. Keeps the field close for the whole race.
    const gap = playerProgress - car.totalProgress; // in laps
    const band = clamp(gap * track.totalLength / AI.rubberBandRange, -1, 1) * AI.rubberBand;
    target *= 1 + band;

    // Traffic: if the car ahead is close and slower, match it and step aside.
    for (const other of allCars) {
      if (other === car) continue;
      const dx = other.x - car.x;
      const dy = other.y - car.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 74) {
        const ahead = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
        if (ahead > 6 && other.speed() < car.speed() - 8) {
          target = Math.min(target, other.speed() * 0.96);
        }
      }
    }

    const fSpeed = car.forwardSpeed();
    if (fSpeed < target - 6) steer.throttle = true;
    else if (fSpeed > target + 26) steer.brake = true;
    // A dab of handbrake in the sharpest corners gives the AI a visible slide.
    if (worst > 0.62 && fSpeed > 300 && Math.abs(delta) > 0.35) steer.handbrake = true;
    return steer;
  }
}
