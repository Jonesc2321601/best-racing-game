// Every tunable number of Apex Circuit lives here: canvas geometry, the palette, the
// track's shape parameters, each car's spec sheet and the race rules. Nothing else in the
// game hard-codes a colour or a speed, so the whole feel can be re-tuned from one file.

export const CANVAS = { width: 1280, height: 800 };

export const PALETTE = {
  nightTop: '#070a0f',
  nightBottom: '#111823',
  hazeLine: 'rgba(120, 170, 220, 0.055)',
  asphalt: '#2d323d',
  asphaltEdge: '#262b34',
  edgeLine: '#eef3fa',
  kerbRed: '#d33f28',
  kerbWhite: '#f4f7fb',
  trackShadow: 'rgba(0, 0, 0, 0.55)',
  ink: '#e9eef7',
  dim: '#8ea2b8',
  accent: '#ffb020',
  danger: '#ff5a3c',
  skid: 'rgba(10, 12, 16, 0.42)',
  dust: 'rgba(196, 176, 140, 0.30)',
  chequerLight: '#f4f7fb',
  chequerDark: '#151920',
  stand: 'rgba(30, 42, 58, 0.92)',
  standEdge: 'rgba(120, 168, 214, 0.45)',
  standLight: 'rgba(255, 216, 138, 0.75)',
  tyre: 'rgba(48, 54, 64, 0.95)',
  tyreDark: 'rgba(26, 30, 38, 0.95)',
};

// The circuit is a closed radial curve: an ellipse whose radius is modulated by four
// harmonics. That keeps the centre line free of self-intersection (every ray from the
// centre crosses it once) while still giving long straights, a hairpin and a chicane.
export const TRACK = {
  cx: 640,
  cy: 452,
  rx: 442,
  ry: 244,
  startPhase: Math.PI / 2,
  harmonics: [
    { order: 2, amp: 0.028, phase: 0.85 },
    { order: 3, amp: -0.0385, phase: 2.30 },
    { order: 5, amp: 0.0196, phase: 0.35 },
    { order: 7, amp: 0.0105, phase: 2.95 },
  ],
  samples: 1440,
  halfWidth: 52,
  kerbWidth: 9,
  edgeLineWidth: 7,
  shadowWidth: 12,
  startRowDepth: 26,
};

export const PHYSICS = {
  stepSeconds: 1 / 120,
  dragOnThrottle: 0.20,
  dragCoasting: 1.15,
  dragOffTrack: 3.10,
  lateralGripOnRoad: 9.5,
  lateralGripOffRoad: 3.0,
  brakePower: 620,
  reverseTopSpeed: 90,
  offTrackSpeedFactor: 0.55,
  steeringRateMax: 3.85,
  steeringFalloff: 0.16,
  wallBounce: 0.34,
  kmhPerPixelSecond: 0.62,
  // How hard a rival is willing to corner, in px/s^2: the entry speed for a corner of radius r
  // is sqrt(lateralAccel * r), so this one number sets how early the AI has to brake.
  lateralAccel: 430,
};

// Four cars: the player and three rivals with slightly different top speeds so the order
// changes during a race instead of the field freezing on the grid.
export const CARS = [
  {
    id: 'apex',
    name: 'YOU',
    color: '#3fd0ff',
    trim: '#0d2c3a',
    topSpeed: 344,
    accel: 232,
    grip: 1.00,
    gridSlot: 0,
    isPlayer: true,
  },
  {
    id: 'blaze',
    name: 'BLAZE',
    color: '#ff8a3d',
    trim: '#3a1d0c',
    topSpeed: 338,
    accel: 226,
    grip: 0.99,
    gridSlot: 1,
  },
  {
    id: 'viper',
    name: 'VIPER',
    color: '#b58cff',
    trim: '#241238',
    topSpeed: 349,
    accel: 219,
    grip: 1.02,
    gridSlot: 2,
  },
  {
    id: 'nitro',
    name: 'NITRO',
    color: '#7dff9b',
    trim: '#0f2a17',
    topSpeed: 333,
    accel: 238,
    grip: 1.01,
    gridSlot: 3,
  },
];

export const CAR_SIZE = { length: 34, width: 18, radius: 9.6, wing: 20 };

export const RACE = {
  laps: 5,
  countdownSeconds: 3.2,
  gridGapAlong: 34,
  gridGapLateral: 22,
  gridRowOffset: 12,
};