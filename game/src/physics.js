// Player car physics: throttle, brake, steering, centrifugal push, sand,
// drifting and boost, plus bumps with rivals. Pure movement — rendering
// and race direction live elsewhere; this returns event strings ('crash',
// 'nearMiss', 'driftBoost') for the caller to announce.

import {
  SEGMENT_LENGTH, MAX_SPEED, BOOST_MAX_SPEED, OFFROAD_MAX_SPEED,
  ACCEL, BRAKE, COAST_DECEL, OFFROAD_DECEL, STEER_RATE, CENTRIFUGAL,
  DRIFT_STEER_MULT, BOOST_DRAIN, BOOST_FROM_DRIFT, BOOST_FROM_NEAR_MISS,
  DRIFT_BOOST_BURST,
} from './config.js';
import { clamp } from './random.js';
import { segmentAt } from './track.js';
import { updateLapState } from './cars.js';
import { spawnDust, spawnSparks } from './effects.js';

export function freshDriverState() {
  return {
    boost: 35,
    drifting: false,
    driftTime: 0,
    burstTime: 0,
    boosting: false,
  };
}

export function updatePlayer(track, player, field, input, fx, dt, raceTime) {
  const events = [];
  const segment = segmentAt(track, player.dist);
  const speedPercent = player.speed / MAX_SPEED;
  player.inSand = Math.abs(player.x) > 1;

  // --- boost and drift state -------------------------------------------------
  const wantDrift = input.drift && player.speed > MAX_SPEED * 0.36 && input.steer !== 0;
  if (wantDrift && !player.drifting) {
    player.drifting = true;
    player.driftTime = 0;
  }
  if (player.drifting) {
    if (wantDrift) {
      player.driftTime += dt;
      player.boost = clamp(player.boost + BOOST_FROM_DRIFT * dt, 0, 100);
      if (Math.random() < 0.5) spawnDust(fx, player.dist - SEGMENT_LENGTH * 0.4, player.x, 2);
    } else {
      player.drifting = false;
      if (player.driftTime >= 0.7) {
        player.boost = clamp(player.boost + DRIFT_BOOST_BURST, 0, 100);
        player.burstTime = 0.9;
        events.push('driftBoost');
      }
      player.driftTime = 0;
    }
  }
  if (player.burstTime > 0) player.burstTime -= dt;

  player.boosting = input.boost && player.boost > 0 && player.speed > MAX_SPEED * 0.25;
  if (player.boosting) player.boost = clamp(player.boost - BOOST_DRAIN * dt, 0, 100);
  const burning = player.boosting || player.burstTime > 0;
  const topSpeed = burning ? BOOST_MAX_SPEED : MAX_SPEED;

  // --- longitudinal ----------------------------------------------------------
  if (input.throttle) player.speed += ACCEL * dt * (player.drifting ? 0.55 : 1);
  else if (input.brake) player.speed += BRAKE * dt;
  else player.speed += COAST_DECEL * dt;
  if (player.drifting) player.speed += COAST_DECEL * 0.9 * dt; // tyres scrub speed
  if (player.inSand && player.speed > OFFROAD_MAX_SPEED) {
    player.speed += OFFROAD_DECEL * dt;
    if (Math.random() < 0.65) spawnDust(fx, player.dist - SEGMENT_LENGTH * 0.3, player.x, 3);
  }
  player.speed = clamp(player.speed, 0, topSpeed);

  // --- lateral -----------------------------------------------------------------
  const steerAuthority = STEER_RATE * (0.22 + 0.78 * speedPercent);
  player.x += input.steer * steerAuthority * (player.drifting ? DRIFT_STEER_MULT : 1) * dt;
  if (player.drifting) player.x += input.steer * 0.85 * speedPercent * dt; // the slide itself
  // Corners throw the car outward; the square of speed is why braking early wins.
  player.x -= segment.curve * CENTRIFUGAL * 0.62 * speedPercent * speedPercent * 2 * dt;
  player.x = clamp(player.x, -2.4, 2.4);

  // --- rivals: bumps and near misses -------------------------------------------
  for (const rival of field) {
    if (rival === player) continue;
    if (rival.contactT > 0) rival.contactT -= dt;
    const dz = rival.dist - player.dist;
    const dx = rival.x - player.x;
    if (dz > 0) rival.wasAhead = true;
    if (rival.wasAhead && dz <= 0) {
      rival.wasAhead = false;
      if (Math.abs(dx) > 0.40 && Math.abs(dx) < 0.78 && player.speed > MAX_SPEED * 0.4) {
        player.boost = clamp(player.boost + BOOST_FROM_NEAR_MISS, 0, 100);
        events.push('nearMiss');
      }
    }
    if (Math.abs(dz) < SEGMENT_LENGTH * 0.8 && Math.abs(dx) < 0.40 && !(rival.contactT > 0)) {
      rival.contactT = 0.9; // one bump per rival per moment, never a grind
      player.speed = Math.min(player.speed, rival.speed * 0.94);
      player.x += (dx <= 0 ? -1 : 1) * (0.40 - Math.abs(dx)) * 1.6;
      spawnSparks(fx, player.dist + SEGMENT_LENGTH * 0.4, player.x + dx / 2, 10);
      events.push('crash');
    }
  }

  player.dist += player.speed * dt;
  updateLapState(player, raceTime);
  return events;
}
