// Central tuning and palette for Apex Line. Every other module reads its
// numbers and colours from here so the game's feel can be adjusted in one place.

export const RACE_LAPS = 3;
export const AI_COUNT = 5;

// Track geometry (world units).
export const TRACK_HALF_WIDTH = 58;
export const SAMPLES_PER_SEGMENT = 20;

// Car physics (units are world units, seconds).
export const CAR = {
  length: 46,
  width: 23,
  maxSpeed: 525,        // forward top speed
  maxReverse: 130,
  acceleration: 350,
  brake: 640,
  drag: 0.35,           // proportional speed loss per second
  rollingDrag: 14,      // constant speed loss per second
  turnRate: 2.75,       // rad/s at the ideal speed band
  grip: 9.0,            // lateral velocity decay per second on asphalt
  driftGrip: 2.1,       // lateral decay while handbraking
  driftTurnBoost: 1.5,
  grassMaxSpeed: 235,
  grassDrag: 1.6,
};

// AI driver tuning.
export const AI = {
  lookahead: 150,       // how far ahead of the car its target point sits
  baseSpeedMin: 468,
  baseSpeedMax: 508,
  cornerCaution: 1.55,  // how much curvature slows an AI car
  rubberBand: 0.045,    // speed fraction gained/lost to keep the field close
  rubberBandRange: 900, // progress distance over which the band fully applies
};

// Palette: quiet neutrals, one accent. No gradients on the cars, no glow.
export const COLORS = {
  grass: '#8fa383',
  grassDark: '#849a78',
  gravel: '#c9bda6',
  asphalt: '#35393f',
  asphaltEdge: '#e9e6df',
  kerbRed: '#b8493a',
  kerbWhite: '#ece9e2',
  lineWhite: '#d8d5cc',
  accent: '#e4572e',    // the single accent: player car, highlights, lights-out
  ink: '#191b1e',
  paper: '#f4f2ec',
  panel: 'rgba(22, 24, 27, 0.82)',
  panelText: '#f4f2ec',
  panelMuted: '#a7a49b',
};

// AI car liveries: muted, told apart by silhouette stripe and colour.
export const AI_LIVERIES = [
  { body: '#4a6fa5', stripe: '#e9e6df', name: 'Vale' },
  { body: '#7a7f52', stripe: '#191b1e', name: 'Okafor' },
  { body: '#8c5a68', stripe: '#e9e6df', name: 'Lindqvist' },
  { body: '#5d5a54', stripe: '#e4572e', name: 'Moreau' },
  { body: '#a08b5a', stripe: '#191b1e', name: 'Tanaka' },
];

export const PLAYER_NAME = 'You';
