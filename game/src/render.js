// Everything the player sees: the world (grass, gravel, kerbs, asphalt, cars,
// skid marks) drawn on the main canvas, the minimap on its own canvas, and the
// DOM heads-up display. The look is flat and quiet — neutral surfaces, white
// line work, one accent colour — so the road stays the loudest thing on screen.

import { COLORS, TRACK_HALF_WIDTH } from './config.js';
import { formatTime } from './race.js';
import { clamp, mulberry32 } from './random.js';

export class Renderer {
  constructor(canvas, minimap) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.minimap = minimap;
    this.mctx = minimap.getContext('2d');
    this.camera = { x: 0, y: 0, scale: 0.85 };
    this.scenery = null;
  }

  // One-time scenery: gravel traps on the outside of the hard corners and a
  // scattering of trees, placed with a fixed seed so the world never changes.
  prepareScenery(track) {
    const rng = mulberry32(4242);
    const traps = [];
    for (let i = 0; i < track.count; i += 6) {
      if (track.curvature[i] > 0.52) {
        // The centre of the turn lies along the direction the tangent is
        // rotating toward (b - a); the trap goes on the opposite, outside.
        const a = track.tangents[track.wrapIndex(i - 6)];
        const b = track.tangents[track.wrapIndex(i + 6)];
        let ox = -(b.x - a.x);
        let oy = -(b.y - a.y);
        const len = Math.hypot(ox, oy);
        if (len < 0.05) continue;
        ox /= len;
        oy /= len;
        const p = track.points[i];
        traps.push({
          x: p.x + ox * (TRACK_HALF_WIDTH + 34),
          y: p.y + oy * (TRACK_HALF_WIDTH + 34),
          r: 74,
        });
      }
    }
    const trees = [];
    let guard = 0;
    while (trees.length < 90 && guard++ < 3000) {
      const x = track.bounds.minX + rng() * (track.bounds.maxX - track.bounds.minX);
      const y = track.bounds.minY + rng() * (track.bounds.maxY - track.bounds.minY);
      const near = track.nearestIndex(x, y);
      if (near.distance > TRACK_HALF_WIDTH + 78) {
        trees.push({ x, y, r: 15 + rng() * 20, shade: rng() });
      }
    }
    this.scenery = { traps, trees };
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(window.innerWidth * dpr);
    this.canvas.height = Math.floor(window.innerHeight * dpr);
    this.dpr = dpr;
  }

  drawWorld(track, race) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const player = race.player;

    // Camera: follows the player with a velocity lookahead, gently smoothed.
    const lookX = player.x + player.vx * 0.34;
    const lookY = player.y + player.vy * 0.34;
    const cam = this.camera;
    cam.x += (lookX - cam.x) * 0.08;
    cam.y += (lookY - cam.y) * 0.08;
    cam.scale = clamp(Math.min(W / 1560, H / 980), 0.45, 1.15);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = COLORS.grass;
    ctx.fillRect(0, 0, W, H);
    ctx.setTransform(cam.scale * this.dpr, 0, 0, cam.scale * this.dpr, W / 2 - cam.x * cam.scale * this.dpr, H / 2 - cam.y * cam.scale * this.dpr);

    const b = track.bounds;
    // Mow stripes: broad alternating bands across the infield and outfield.
    ctx.fillStyle = COLORS.grassDark;
    for (let x = Math.floor(b.minX / 260) * 260; x < b.maxX; x += 520) {
      ctx.fillRect(x, b.minY, 260, b.maxY - b.minY);
    }
    ctx.fillStyle = COLORS.grass;
    ctx.fillRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);
    ctx.fillStyle = COLORS.grassDark;
    for (let x = Math.floor(b.minX / 260) * 260; x < b.maxX; x += 520) {
      ctx.globalAlpha = 0.35;
      ctx.fillRect(x, b.minY, 260, b.maxY - b.minY);
    }
    ctx.globalAlpha = 1;

    if (this.scenery) {
      ctx.fillStyle = COLORS.gravel;
      for (const t of this.scenery.traps) {
        ctx.beginPath();
        ctx.ellipse(t.x, t.y, t.r * 1.25, t.r * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // The road: the centreline stroked thick — first a pale rim that becomes
    // the edge line, then the asphalt on top. A stroked closed loop has no
    // seam and no self-intersection at the tight corners.
    const centreline = () => {
      ctx.beginPath();
      track.points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
    };
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = COLORS.asphaltEdge;
    ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 10;
    centreline();
    ctx.stroke();
    ctx.strokeStyle = COLORS.asphalt;
    ctx.lineWidth = TRACK_HALF_WIDTH * 2;
    centreline();
    ctx.stroke();

    // Kerbs on the corners: short alternating segments hugging both edges.
    this.drawKerbs(track);
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(232,230,223,0.16)';
    ctx.setLineDash([30, 40]);
    ctx.beginPath();
    track.points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);

    this.drawStartLine(track);

    // Skid marks under the cars.
    ctx.strokeStyle = '#1d1f22';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const m of race.skidMarks) {
      ctx.globalAlpha = m.a;
      ctx.beginPath();
      ctx.moveTo(m.x1, m.y1);
      ctx.lineTo(m.x2, m.y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Trees above the road surface but below the cars.
    if (this.scenery) {
      for (const t of this.scenery.trees) {
        ctx.fillStyle = t.shade > 0.5 ? '#75906a' : '#7d9a70';
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(60,80,52,0.5)';
        ctx.beginPath();
        ctx.arc(t.x + t.r * 0.25, t.y + t.r * 0.3, t.r * 0.62, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const sorted = [...race.cars].sort((a, b2) => a.y - b2.y);
    for (const car of sorted) this.drawCar(ctx, car);
  }

  drawKerbs(track) {
    const ctx = this.ctx;
    const seg = 3;
    for (let i = 0; i < track.count; i += seg) {
      if (track.curvature[i] < 0.3) continue;
      const j = track.wrapIndex(i + seg);
      ctx.fillStyle = Math.floor(i / seg) % 2 === 0 ? COLORS.kerbRed : COLORS.kerbWhite;
      for (const [edge, dir] of [[track.leftEdge, 1], [track.rightEdge, -1]]) {
        const a = edge[i];
        const c = edge[j];
        const na = track.normals[i];
        const nc = track.normals[j];
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(c.x, c.y);
        ctx.lineTo(c.x + nc.x * dir * 11, c.y + nc.y * dir * 11);
        ctx.lineTo(a.x + na.x * dir * 11, a.y + na.y * dir * 11);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  drawStartLine(track) {
    const ctx = this.ctx;
    const i = track.startIndex;
    const p = track.points[i];
    const t = track.tangents[i];
    const n = track.normals[i];
    const cols = 10;
    const rows = 2;
    const w = (TRACK_HALF_WIDTH * 2) / cols;
    const d = 11;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#ece9e2' : '#26282c';
        const along = -TRACK_HALF_WIDTH + c * w;
        const back = (r - rows / 2) * d;
        const cx = p.x + n.x * along + t.x * back;
        const cy = p.y + n.y * along + t.y * back;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(Math.atan2(t.y, t.x));
        ctx.fillRect(-d / 2, -w / 2, d, w);
        ctx.restore();
      }
    }
    // Gantry posts either side of the line.
    ctx.fillStyle = '#26282c';
    for (const side of [-1, 1]) {
      const gx = p.x + n.x * side * (TRACK_HALF_WIDTH + 16);
      const gy = p.y + n.y * side * (TRACK_HALF_WIDTH + 16);
      ctx.beginPath();
      ctx.arc(gx, gy, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#26282c';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(p.x - n.x * (TRACK_HALF_WIDTH + 16), p.y - n.y * (TRACK_HALF_WIDTH + 16));
    ctx.lineTo(p.x + n.x * (TRACK_HALF_WIDTH + 16), p.y + n.y * (TRACK_HALF_WIDTH + 16));
    ctx.stroke();
  }

  drawCar(ctx, car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    // Soft shadow.
    ctx.fillStyle = 'rgba(20,22,24,0.28)';
    ctx.beginPath();
    ctx.ellipse(3, 6, 26, 15, car.angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(car.angle);

    // Wheels; the front pair turns with the steering.
    ctx.fillStyle = '#17181a';
    const wheel = (x, y, steer) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(steer || 0);
      ctx.beginPath();
      ctx.roundRect(-6, -3.4, 12, 6.8, 2);
      ctx.fill();
      ctx.restore();
    };
    wheel(14, -13.5, car.steerVisual * 0.42);
    wheel(14, 13.5, car.steerVisual * 0.42);
    wheel(-15, -13.5, 0);
    wheel(-15, 13.5, 0);

    // Rear wing.
    ctx.fillStyle = '#26282c';
    ctx.beginPath();
    ctx.roundRect(-24, -14, 6, 28, 2);
    ctx.fill();

    // Body: a tapered silhouette, nose at +x.
    ctx.fillStyle = car.livery.body;
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.quadraticCurveTo(24, -8, 14, -10.5);
    ctx.lineTo(-8, -11.5);
    ctx.quadraticCurveTo(-20, -11, -21, -5);
    ctx.lineTo(-21, 5);
    ctx.quadraticCurveTo(-20, 11, -8, 11.5);
    ctx.lineTo(14, 10.5);
    ctx.quadraticCurveTo(24, 8, 24, 0);
    ctx.fill();

    // Centre stripe and cockpit.
    ctx.fillStyle = car.livery.stripe;
    ctx.fillRect(-18, -2.6, 34, 5.2);
    ctx.fillStyle = '#202226';
    ctx.beginPath();
    ctx.ellipse(0, 0, 9.5, 6.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(244,242,236,0.85)';
    ctx.beginPath();
    ctx.arc(1.5, 0, 3.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  drawMinimap(track, race) {
    const ctx = this.mctx;
    const w = this.minimap.width;
    const h = this.minimap.height;
    ctx.clearRect(0, 0, w, h);
    const b = track.bounds;
    const sx = (w - 18) / (b.maxX - b.minX);
    const sy = (h - 18) / (b.maxY - b.minY);
    const s = Math.min(sx, sy);
    const ox = (w - (b.maxX - b.minX) * s) / 2;
    const oy = (h - (b.maxY - b.minY) * s) / 2;
    const px = (x) => ox + (x - b.minX) * s;
    const py = (y) => oy + (y - b.minY) * s;
    ctx.strokeStyle = 'rgba(244,242,236,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    track.points.forEach((p, i) => (i === 0 ? ctx.moveTo(px(p.x), py(p.y)) : ctx.lineTo(px(p.x), py(p.y))));
    ctx.closePath();
    ctx.stroke();
    for (const car of race.cars) {
      ctx.fillStyle = car.isPlayer ? COLORS.accent : 'rgba(244,242,236,0.75)';
      ctx.beginPath();
      ctx.arc(px(car.x), py(car.y), car.isPlayer ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// The DOM heads-up display: position and lap on the left, minimap and clock on
// the right, speed at the bottom right, lap times at the bottom left, and a
// centre message for LAP / FINAL LAP flashes.
export class Hud {
  constructor() {
    this.el = {};
    for (const id of ['hud', 'posNow', 'lapNow', 'speedNow', 'speedBar', 'lastLap', 'bestLap', 'raceClock', 'message', 'countLights', 'countNum']) {
      this.el[id] = document.getElementById(id);
    }
  }

  update(race) {
    const s = race.playerStats();
    this.el.posNow.textContent = `P${s.place}`;
    this.el.lapNow.textContent = `LAP ${s.lap}/${s.laps}`;
    this.el.speedNow.textContent = String(s.speedKmh);
    this.el.speedBar.style.width = `${Math.round(s.speedRatio * 100)}%`;
    this.el.lastLap.textContent = `LAST ${formatTime(s.lastLap)}`;
    this.el.bestLap.textContent = `BEST ${formatTime(s.bestLap)}`;
    this.el.raceClock.textContent = formatTime(s.raceTime);
    if (race.messageT > 0 && race.message) {
      this.el.message.textContent = race.message;
      this.el.message.style.opacity = '1';
    } else {
      this.el.message.style.opacity = '0';
    }
  }

  showCountdown(race) {
    const lights = this.el.countLights;
    if (race.state === 'countdown') {
      lights.style.display = 'flex';
      const lit = 3 - Math.ceil(race.countdownT) + 1;
      [...lights.children].forEach((dot, i) => {
        dot.className = 'light' + (i < clamp(lit, 0, 3) ? ' on' : '');
      });
      this.el.countNum.textContent = '';
    } else if (race.state === 'racing' && race.raceTime < 0.7) {
      [...lights.children].forEach((dot) => (dot.className = 'light go'));
      this.el.countNum.textContent = 'GO';
    } else {
      lights.style.display = 'none';
      this.el.countNum.textContent = '';
    }
  }
}
