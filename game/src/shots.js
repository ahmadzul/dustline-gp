// Staged scenes for the maker's screenshots: ?shot=title|race|drift|finish
// freezes the game in a composed, deterministic moment that shows the
// racing game complete — grid, chase, drift and results. The browser game
// itself never reads these; they exist so the screenshots are real renders
// of the game's own code, taken through its own render path.

import { SEGMENT_LENGTH, MAX_SPEED, RACE_LAPS } from './config.js';
import { updateLapState } from './cars.js';
import { spawnDust, spawnSparks } from './effects.js';

function sectionStart(track, name, occurrence = 0) {
  const matches = track.sections.filter((s) => s.name === name);
  const section = matches[Math.min(occurrence, matches.length - 1)];
  return section ? section.from : 0;
}

function placeCar(car, dist, x, speed, raceTime) {
  car.dist = dist;
  car.x = x;
  car.speed = speed;
  car.finished = false;
  car.finishTime = 0;
  updateLapState(car, raceTime);
}

// The grid as the title screen shows it: player last, the field ahead,
// the gantry over the start line a few segments up the road. The camera
// car sits a few extra segments back so the whole grid breathes.
function stageTitle(state) {
  state.mode = 'title';
  state.raceTime = 0;
  state.player.dist -= SEGMENT_LENGTH * 3.5;
}

function stageRace(state) {
  const { track, player, rivals } = state;
  const lapLength = track.length;
  const base = lapLength + (sectionStart(track, 'Twin Fangs') + 10) * SEGMENT_LENGTH;
  state.mode = 'race';
  state.raceTime = 96.4;
  state.bestLap = 61.28;
  placeCar(player, base, 0.18, MAX_SPEED * 0.74, state.raceTime);
  player.boost = 62;
  const ahead1 = rivals[1]; // Ferreira, teal wing car
  const ahead2 = rivals[0]; // Kade, violet fin car
  placeCar(ahead1, base + SEGMENT_LENGTH * 3.4, -0.34, MAX_SPEED * 0.72, state.raceTime);
  placeCar(ahead2, base + SEGMENT_LENGTH * 7.0, 0.38, MAX_SPEED * 0.75, state.raceTime);
  const gaps = [2.2, 5.5, 9.0, 13.5, 19.0];
  rivals.slice(2).forEach((car, i) => {
    placeCar(car, base - SEGMENT_LENGTH * gaps[i], i % 2 ? 0.44 : -0.4, MAX_SPEED * 0.7, state.raceTime);
  });
  state.steerVisual = 0.6;
  spawnDust(state.fx, player.dist - SEGMENT_LENGTH * 0.5, player.x, 5);
}

function stageDrift(state) {
  const { track, player, rivals } = state;
  const lapLength = track.length;
  const base = lapLength + (sectionStart(track, "Widow's Hairpin") + 24) * SEGMENT_LENGTH;
  state.mode = 'race';
  state.raceTime = 74.2;
  state.bestLap = 62.03;
  placeCar(player, base, 0.52, MAX_SPEED * 0.55, state.raceTime);
  player.drifting = true;
  player.driftTime = 1.25;
  player.boost = 78;
  const alongside = rivals[4]; // Rook, navy — just up the road, in frame
  placeCar(alongside, base + SEGMENT_LENGTH * 1.8, 0.05, MAX_SPEED * 0.53, state.raceTime);
  const ahead = rivals[2]; // Brandt, lime open car
  placeCar(ahead, base + SEGMENT_LENGTH * 4.6, 0.1, MAX_SPEED * 0.6, state.raceTime);
  const gaps = [3.4, 7.2, 11.0, 16.5];
  [rivals[0], rivals[1], rivals[3], rivals[5], rivals[6]].forEach((car, i) => {
    if (i < gaps.length) placeCar(car, base - SEGMENT_LENGTH * gaps[i], i % 2 ? -0.36 : 0.4, MAX_SPEED * 0.58, state.raceTime);
    else placeCar(car, base + SEGMENT_LENGTH * 9.5, -0.2, MAX_SPEED * 0.62, state.raceTime);
  });
  state.steerVisual = -1;
  state.message = 'DRIFT!';
  state.messageT = 1.6;
  for (let n = 0; n < 4; n++) spawnDust(state.fx, player.dist - SEGMENT_LENGTH * (0.3 + n * 0.22), player.x - 0.1, 4);
  spawnSparks(state.fx, player.dist + SEGMENT_LENGTH * 0.2, player.x + 0.3, 8);
}

function stageFinish(state) {
  const { track, player, rivals } = state;
  const raceLength = track.length * RACE_LAPS;
  state.mode = 'finished';
  state.raceTime = 189.05;
  state.bestLap = 58.42;
  state.menuTime = 1.3; // keep the "race again" prompt lit for the render
  const times = [187.42, 190.31, 192.87, 195.12, 197.44, 200.18];
  const rolls = [6.5, 3.4, 2.8, 2.2, 1.6, 1.0]; // segments past the line, in finish order
  placeCar(player, raceLength + SEGMENT_LENGTH * 4.2, 0.05, MAX_SPEED * 0.66, state.raceTime);
  player.finished = true;
  player.finishTime = 189.05;
  rivals.forEach((car, i) => {
    if (i === 6) {
      placeCar(car, raceLength * 0.962, -0.3, MAX_SPEED * 0.7, state.raceTime);
      return;
    }
    placeCar(car, raceLength + SEGMENT_LENGTH * rolls[i], i % 2 ? 0.4 : -0.38, MAX_SPEED * 0.5, state.raceTime);
    car.finished = true;
    car.finishTime = times[i];
  });
  for (let n = 0; n < 3; n++) spawnSparks(state.fx, player.dist - SEGMENT_LENGTH * n, player.x + 0.4, 6);
}

const STAGERS = { title: stageTitle, race: stageRace, drift: stageDrift, finish: stageFinish };

export function stageShot(state, name) {
  const stage = STAGERS[name];
  if (!stage) return false;
  stage(state);
  return true;
}

export const SHOT_NAMES = Object.keys(STAGERS);
