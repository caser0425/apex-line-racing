// One racing car: position, velocity and the arcade physics both the player
// and the AI drive through. The model splits velocity into forward and
// lateral parts; the lateral part is damped by grip, and the handbrake
// loosens that grip so the car drifts.

import { CAR } from './config.js';
import { clamp } from './random.js';

export class Car {
  constructor(x, y, angle, livery, name, isPlayer) {
    this.x = x;
    this.y = y;
    this.angle = angle;
    this.vx = 0;
    this.vy = 0;
    this.livery = livery;
    this.name = name;
    this.isPlayer = isPlayer;
    this.steerVisual = 0;   // smoothed steering, for the front wheels
    this.drifting = false;
    this.offTrack = false;
    this.skid = 0;          // 0..1, how hard the tyres are sliding

    // Race bookkeeping, filled in by race.js.
    this.trackIndex = 0;
    this.totalProgress = 0;
    this.lap = 1;
    this.finished = false;
    this.finishTime = null;
  }

  forwardSpeed() {
    return this.vx * Math.cos(this.angle) + this.vy * Math.sin(this.angle);
  }

  speed() {
    return Math.hypot(this.vx, this.vy);
  }

  // controls: { throttle, brake, left, right, handbrake } each 0..1 or boolean.
  update(dt, controls, offTrack) {
    const fx = Math.cos(this.angle);
    const fy = Math.sin(this.angle);
    let fSpeed = this.vx * fx + this.vy * fy;
    let lSpeed = this.vx * -fy + this.vy * fx;

    // Steering: strongest in the mid-speed band, reversed when reversing.
    const steerInput = (controls.left ? -1 : 0) + (controls.right ? 1 : 0);
    const speedBand = clamp(Math.abs(fSpeed) / 120, 0, 1) * clamp(1.15 - Math.abs(fSpeed) / CAR.maxSpeed, 0.35, 1);
    let turn = steerInput * CAR.turnRate * speedBand * (fSpeed < 0 ? -1 : 1);
    if (controls.handbrake && Math.abs(fSpeed) > 60) turn *= CAR.driftTurnBoost;
    this.angle += turn * dt;
    this.steerVisual += (steerInput - this.steerVisual) * Math.min(1, dt * 10);

    // Recompute axes after turning.
    const nfx = Math.cos(this.angle);
    const nfy = Math.sin(this.angle);
    fSpeed = this.vx * nfx + this.vy * nfy;
    lSpeed = this.vx * -nfy + this.vy * nfx;

    // Engine, brakes and drag.
    if (controls.throttle) fSpeed += CAR.acceleration * dt;
    if (controls.brake) {
      if (fSpeed > 12) fSpeed -= CAR.brake * dt;
      else fSpeed = Math.max(fSpeed - CAR.acceleration * 0.55 * dt, -CAR.maxReverse);
    }
    const dragK = CAR.drag + (offTrack ? CAR.grassDrag : 0);
    fSpeed -= fSpeed * dragK * dt;
    fSpeed -= Math.sign(fSpeed) * Math.min(Math.abs(fSpeed), CAR.rollingDrag * dt);
    const cap = offTrack ? CAR.grassMaxSpeed : CAR.maxSpeed;
    fSpeed = clamp(fSpeed, -CAR.maxReverse, Math.max(cap, fSpeed > cap ? fSpeed : cap));
    if (offTrack && fSpeed > CAR.grassMaxSpeed) fSpeed = Math.max(CAR.grassMaxSpeed, fSpeed - 500 * dt);

    // Grip: lateral velocity decays; the handbrake loosens it into a drift.
    this.drifting = Boolean(controls.handbrake) && Math.abs(fSpeed) > 90 && Math.abs(lSpeed) > 28;
    const grip = controls.handbrake && Math.abs(fSpeed) > 90 ? CAR.driftGrip : CAR.grip;
    lSpeed *= Math.exp(-grip * dt);
    this.skid = clamp(Math.abs(lSpeed) / 130, 0, 1);

    this.vx = nfx * fSpeed + -nfy * lSpeed;
    this.vy = nfy * fSpeed + nfx * lSpeed;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.offTrack = offTrack;
  }
}

// Soft circle collision between two cars: push them apart and trade a little
// speed so a scrape reads as a scrape instead of a wall.
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = 30;
  if (dist === 0 || dist >= minDist) return;
  const push = (minDist - dist) / 2;
  const nx = dx / dist;
  const ny = dy / dist;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const damp = 0.35;
  const avx = a.vx, avy = a.vy;
  a.vx += (b.vx - a.vx) * damp * 0.5;
  a.vy += (b.vy - a.vy) * damp * 0.5;
  b.vx += (avx - b.vx) * damp * 0.5;
  b.vy += (avy - b.vy) * damp * 0.5;
}
