// The field: eight original drivers with distinct cars — silhouette, livery
// and pace all differ — plus the AI that steers the seven rivals. Rivals
// brake for corners, hunt the racing line, get pushed wide by centrifugal
// force like the player, and run a touch hotter on each new lap.

import {
  SEGMENT_LENGTH, MAX_SPEED, OFFROAD_MAX_SPEED, ACCEL, BRAKE,
  CENTRIFUGAL, RACE_LAPS,
} from './config.js';
import { clamp } from './random.js';
import { segmentAt, sharpestCurveAhead } from './track.js';

// style: 'wing' (big rear wing), 'fin' (shark fin), 'open' (open cockpit)
export const PLAYER_DEF = {
  driver: 'Vex Marlowe', short: 'YOU', number: 7,
  color: '#ff7a1a', dark: '#b34d08', accent: '#ffe3b3', style: 'wing',
};

export const RIVAL_DEFS = [
  { driver: 'Sable Kade', short: 'KAD', number: 12, color: '#7a3ffc', dark: '#4a24a3', accent: '#e4d6ff', style: 'fin', skill: 0.968 },
  { driver: 'Juno Ferreira', short: 'FER', number: 3, color: '#00b3a4', dark: '#00736a', accent: '#c8fff8', style: 'wing', skill: 0.957 },
  { driver: 'Milo Brandt', short: 'BRA', number: 21, color: '#9ccc3c', dark: '#628c1d', accent: '#f4ffd2', style: 'open', skill: 0.946 },
  { driver: 'Petra Ilves', short: 'ILV', number: 9, color: '#e8e4da', dark: '#9a958a', accent: '#c93b2e', style: 'fin', skill: 0.939 },
  { driver: 'Cassian Rook', short: 'ROO', number: 5, color: '#2b4acb', dark: '#182c7d', accent: '#bcd0ff', style: 'wing', skill: 0.931 },
  { driver: 'Alba Serrano', short: 'SER', number: 17, color: '#ef5da8', dark: '#a02c6d', accent: '#ffe0f0', style: 'open', skill: 0.923 },
  { driver: 'Tomas Rhee', short: 'RHE', number: 28, color: '#f2c230', dark: '#a37f14', accent: '#4c4145', style: 'fin', skill: 0.914 },
];

function makeCar(def, slot, isPlayer) {
  return {
    ...def,
    isPlayer,
    slot,
    dist: -(1.2 + slot * 1.7) * SEGMENT_LENGTH, // staggered grid behind the line
    x: slot % 2 === 0 ? -0.42 : 0.42,
    speed: 0,
    lap: 1,
    finished: false,
    finishTime: 0,
    inSand: false,
    braking: false,
    contactT: 0,
    lineOffset: 0,
    wobblePhase: 0,
  };
}

export function createField(rng, lapLength) {
  const player = makeCar(PLAYER_DEF, 7, true);
  player.lapLength = lapLength;
  const rivals = RIVAL_DEFS.map((def, i) => {
    const car = makeCar(def, i, false);
    car.lapLength = lapLength;
    car.lineOffset = rng.range(-0.22, 0.22);
    car.wobblePhase = rng.range(0, Math.PI * 2);
    return car;
  });
  return { player, rivals, all: [player, ...rivals] };
}

// Lap and finish bookkeeping shared by every car: call after any movement.
export function updateLapState(car, raceTime) {
  if (car.finished) return;
  const lapLength = car.lapLength;
  if (car.dist >= lapLength * RACE_LAPS) {
    car.finished = true;
    car.finishTime = raceTime;
    car.lap = RACE_LAPS;
  } else {
    car.lap = Math.max(1, Math.floor(Math.max(0, car.dist) / lapLength) + 1);
  }
}

// How fast this rival dares to take the road ahead: full pace on straights,
// a hard trim for the hairpin, and a small escalation each lap.
function rivalTargetSpeed(track, car) {
  const lookAhead = 8 + Math.round((car.speed / MAX_SPEED) * 10);
  const curve = sharpestCurveAhead(track, car.dist + car.speed * 0.55, lookAhead);
  const cornerFactor = clamp(1 - Math.abs(curve) * 0.10, 0.38, 1);
  const lapFactor = 1 + (car.lap - 1) * 0.022;
  let target = MAX_SPEED * car.skill * lapFactor * cornerFactor;
  if (car.inSand) target = Math.min(target, OFFROAD_MAX_SPEED);
  return target;
}

// The lateral target: the inside of the coming corner, plus the driver's
// own line and a slow wander so the field does not move like a train.
function rivalLineTarget(track, car, raceTime) {
  const curve = sharpestCurveAhead(track, car.dist + car.speed * 0.7, 12);
  const inside = clamp(-curve * 0.30, -0.70, 0.70);
  const wander = Math.sin(raceTime * 0.35 + car.wobblePhase) * 0.07;
  return clamp(inside + car.lineOffset + wander, -0.88, 0.88);
}

// Steer one rival for dt seconds. `field` is every car, for avoidance;
// `playerDist` feeds the gentle rubber-band that keeps the pack honest.
export function updateRival(track, car, field, playerDist, raceTime, dt) {
  if (car.finished) {
    // Across the line: lift off and roll, the race is done.
    car.speed = Math.max(0, car.speed - MAX_SPEED * 0.22 * dt);
    car.dist += car.speed * dt;
    return;
  }
  let target = rivalTargetSpeed(track, car);

  // Rubber-band: a rival far behind finds a little pace, one far ahead
  // loses a little, so the race stays a race for all three laps.
  const gap = playerDist - car.dist;
  target *= clamp(1 + (gap / track.length) * 0.13, 0.93, 1.06);

  // Avoidance: a car right ahead in the same lane caps speed and invites
  // a lane change rather than a shunt.
  let laneShift = 0;
  for (const other of field) {
    if (other === car) continue;
    const dz = other.dist - car.dist;
    if (dz > 0 && dz < SEGMENT_LENGTH * 2.6 && Math.abs(other.x - car.x) < 0.42) {
      target = Math.min(target, other.speed * 1.01);
      laneShift = car.x <= other.x ? -0.55 : 0.55;
    }
  }

  if (car.speed < target) car.speed = Math.min(target, car.speed + ACCEL * 0.95 * dt);
  else car.speed = Math.max(target, car.speed + BRAKE * 0.9 * dt);
  car.braking = car.speed > target + MAX_SPEED * 0.02;

  const segment = segmentAt(track, car.dist);
  const speedPercent = car.speed / MAX_SPEED;
  car.x -= dt * speedPercent * segment.curve * CENTRIFUGAL * 0.92;
  const lineTarget = rivalLineTarget(track, car, raceTime) + laneShift;
  const steerRate = 1.45 * (0.35 + speedPercent);
  if (car.x < lineTarget) car.x = Math.min(lineTarget, car.x + steerRate * dt);
  else car.x = Math.max(lineTarget, car.x - steerRate * dt);
  car.x = clamp(car.x, -2.3, 2.3);
  car.inSand = Math.abs(car.x) > 1;

  car.dist += car.speed * dt;
  updateLapState(car, raceTime);
}

// Live standings: race distance covered, best first. Before the line, the
// grid order (least negative distance) leads, which reads correctly.
export function standings(field) {
  return [...field].sort((a, b) => b.dist - a.dist);
}

// Results order once cars start finishing: finishers by their time, then
// the unfinished by distance covered.
export function finalStandings(field) {
  return [...field].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.dist - a.dist;
  });
}

export function playerPosition(field, player) {
  return standings(field).indexOf(player) + 1;
}
