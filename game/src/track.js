// The Meridian Circuit: a closed loop defined by control points, smoothed with
// a Catmull-Rom spline and sampled into evenly spaced points. Everything the
// game needs from the track — tangents, edges, curvature, a car's progress
// around the lap — is precomputed here from those samples.

import { SAMPLES_PER_SEGMENT, TRACK_HALF_WIDTH } from './config.js';
import { clamp } from './random.js';

// Control points of the circuit, clockwise, world units. The bottom straight
// (points 0 to 2) holds the start/finish line and the grid.
const CONTROL_POINTS = [
  [500, 1500], [1100, 1525], [1700, 1480], [2150, 1330], [2380, 1050],
  [2300, 760], [1980, 640], [1750, 420], [1380, 330], [1050, 470],
  [820, 430], [560, 560], [430, 850], [470, 1150], [430, 1350],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

export class Track {
  constructor() {
    const pts = CONTROL_POINTS.map(([x, y]) => ({ x, y }));
    const raw = [];
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p3 = pts[(i + 2) % n];
      for (let j = 0; j < SAMPLES_PER_SEGMENT; j++) {
        raw.push(catmullRom(p0, p1, p2, p3, j / SAMPLES_PER_SEGMENT));
      }
    }
    this.points = raw;
    this.count = raw.length;

    // Tangents, normals, cumulative length.
    this.tangents = [];
    this.normals = [];
    this.lengths = [0];
    for (let i = 0; i < this.count; i++) {
      const prev = raw[(i - 1 + this.count) % this.count];
      const next = raw[(i + 1) % this.count];
      let tx = next.x - prev.x;
      let ty = next.y - prev.y;
      const len = Math.hypot(tx, ty) || 1;
      tx /= len;
      ty /= len;
      this.tangents.push({ x: tx, y: ty });
      this.normals.push({ x: -ty, y: tx });
      const a = raw[i];
      const b = raw[(i + 1) % this.count];
      this.lengths.push(this.lengths[i] + Math.hypot(b.x - a.x, b.y - a.y));
    }
    this.totalLength = this.lengths[this.count];

    // Curvature per sample: angle between tangents a few samples apart.
    this.curvature = [];
    for (let i = 0; i < this.count; i++) {
      const a = this.tangents[(i - 4 + this.count) % this.count];
      const b = this.tangents[(i + 4) % this.count];
      const dot = clamp(a.x * b.x + a.y * b.y, -1, 1);
      this.curvature.push(Math.acos(dot));
    }

    // Edge polylines for rendering.
    this.leftEdge = raw.map((p, i) => ({
      x: p.x + this.normals[i].x * TRACK_HALF_WIDTH,
      y: p.y + this.normals[i].y * TRACK_HALF_WIDTH,
    }));
    this.rightEdge = raw.map((p, i) => ({
      x: p.x - this.normals[i].x * TRACK_HALF_WIDTH,
      y: p.y - this.normals[i].y * TRACK_HALF_WIDTH,
    }));

    // The start/finish line sits on the bottom straight, near x = 1000.
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < this.count; i++) {
      const d = Math.hypot(raw[i].x - 1000, raw[i].y - 1515);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    this.startIndex = best;

    // World bounds, for the camera and the minimap.
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of raw) {
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    }
    this.bounds = { minX: minX - 260, minY: minY - 260, maxX: maxX + 260, maxY: maxY + 260 };
  }

  wrapIndex(i) {
    return ((i % this.count) + this.count) % this.count;
  }

  pointAt(indexFloat) {
    const i = Math.floor(indexFloat);
    const f = indexFloat - i;
    const a = this.points[this.wrapIndex(i)];
    const b = this.points[this.wrapIndex(i + 1)];
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
  }

  tangentAt(indexFloat) {
    const i = this.wrapIndex(Math.round(indexFloat));
    return this.tangents[i];
  }

  // Distance along the lap (in samples) from the start line to an index.
  progressOfIndex(i) {
    return this.wrapIndex(i - this.startIndex) / this.count;
  }

  // Find the sample nearest to (x, y), searching a window around a hint index
  // first and falling back to a full scan. Returns { index, distance }.
  nearestIndex(x, y, hint) {
    let best = -1;
    let bestDist = Infinity;
    const scan = (from, to) => {
      for (let k = from; k <= to; k++) {
        const i = this.wrapIndex(k);
        const p = this.points[i];
        const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
        if (d < bestDist) {
          bestDist = d;
          best = i;
        }
      }
    };
    if (hint !== undefined && hint >= 0) scan(hint - 30, hint + 30);
    if (bestDist > 90 * 90 || hint === undefined) scan(0, this.count - 1);
    return { index: best, distance: Math.sqrt(bestDist) };
  }

  // Signed lateral offset of a point from the centreline at an index:
  // positive to the left of the direction of travel.
  lateralOffset(x, y, index) {
    const p = this.points[index];
    const nrm = this.normals[index];
    return (x - p.x) * nrm.x + (y - p.y) * nrm.y;
  }

  isOffTrack(distance) {
    return distance > TRACK_HALF_WIDTH - 12;
  }
}
