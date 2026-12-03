// DUSTLINE GP — central tuning: race format, physics constants, palette.
// Every other module reads its numbers from here so the game can be
// rebalanced in one place.

// ---- race format -----------------------------------------------------------
export const RACE_LAPS = 3;          // laps of Serpent's Pass per race
export const FIELD_SIZE = 8;         // cars on the grid, player included
export const TRACK_SEED = 20261202;  // the canyon is the same for everyone

// ---- road geometry ---------------------------------------------------------
export const SEGMENT_LENGTH = 200;   // world units per road segment
export const RUMBLE_LENGTH = 3;      // segments per red/white rumble alternation
export const ROAD_WIDTH = 2100;      // half-width of the tarmac in world units
export const DRAW_DISTANCE = 190;    // segments drawn ahead of the camera
export const CAMERA_HEIGHT = 1350;   // camera height above the road
export const CAR_WORLD_WIDTH = 1180; // every car is this wide in world units
export const FIELD_OF_VIEW = 100;    // degrees; drives the projection depth
export const CAMERA_DEPTH = 1 / Math.tan(((FIELD_OF_VIEW / 2) * Math.PI) / 180);
export const PLAYER_Z = CAMERA_HEIGHT * CAMERA_DEPTH; // camera-to-player gap

// ---- speed and handling ----------------------------------------------------
export const MAX_SPEED = SEGMENT_LENGTH * 60;        // 12000 u/s on tarmac
export const BOOST_MAX_SPEED = MAX_SPEED * 1.18;     // with a full boost burn
export const OFFROAD_MAX_SPEED = MAX_SPEED / 4.4;    // crawling in the sand
export const ACCEL = MAX_SPEED / 4.6;                // throttle rate per second
export const BRAKE = -MAX_SPEED / 1.15;              // brake rate per second
export const COAST_DECEL = -MAX_SPEED / 7;           // engine braking
export const OFFROAD_DECEL = -MAX_SPEED / 1.4;       // sand drag
export const STEER_RATE = 2.35;                      // lateral speed at full pace
export const CENTRIFUGAL = 0.315;                    // how hard corners push out
export const DRIFT_STEER_MULT = 1.55;                // steering bite while drifting
export const DISPLAY_TOP_SPEED = 324;                // km/h shown at MAX_SPEED

// ---- boost economy ---------------------------------------------------------
export const BOOST_MAX = 100;
export const BOOST_DRAIN = 34;        // per second while boosting
export const BOOST_FROM_DRIFT = 26;   // per second of held drift
export const BOOST_FROM_NEAR_MISS = 12;
export const DRIFT_BOOST_BURST = 14;  // bonus on a clean drift release

// ---- palette: Ember Canyon at sunset ---------------------------------------
export const COLORS = {
  skyTop: '#2e1a47',
  skyMid: '#8a3b63',
  skyLow: '#e2703a',
  sun: '#ffd98a',
  sunCore: '#fff3c4',
  mesaFar: '#6e3350',
  mesaNear: '#8f443f',
  sand: '#c98a4b',
  sandDark: '#bd7f42',
  road: '#4c4145',
  roadDark: '#463c40',
  rumbleRed: '#c93b2e',
  rumbleWhite: '#f3e9d2',
  laneLine: '#e8dcc0',
  startLine: '#f5f0e6',
  hudPanel: 'rgba(16,10,24,0.62)',
  hudText: '#ffeeda',
  hudAccent: '#ffb347',
  hudBoost: '#57e6ff',
  dust: '#d9a05f',
  spark: '#ffd23e',
};
