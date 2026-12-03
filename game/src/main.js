// DUSTLINE GP — the race director. Owns the game state and its modes
// (title, countdown, race, paused, finished), steps the field each frame,
// turns physics events into announcements and lap records, and hands the
// state to the renderer. Also stages the ?shot= scenes the maker captures
// screenshots from.

import { RACE_LAPS, MAX_SPEED } from './config.js';
import { makeRng } from './random.js';
import { buildTrack } from './track.js';
import { createField, updateRival } from './cars.js';
import { freshDriverState, updatePlayer } from './physics.js';
import { createEffects, updateEffects, clearEffects } from './effects.js';
import {
  initInput, justPressed, clearPressed, steerInput, throttleInput,
  brakeInput, boostInput, driftInput,
} from './input.js';
import { renderGame } from './render.js';
import { stageShot } from './shots.js';
import {
  initAudio, engineSound, silenceEngine, countdownBeep, boostChime,
  finishJingle, setMuted, isMuted,
} from './audio.js';

const BEST_KEY = 'dustline-gp-best-lap';

function loadBestLap() {
  try {
    const value = Number(localStorage.getItem(BEST_KEY));
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

function saveBestLap(value) {
  try {
    localStorage.setItem(BEST_KEY, String(value));
  } catch { /* private mode: the record just does not persist */ }
}

const track = buildTrack();

function newRaceState() {
  const field = createField(makeRng(987654), track.length);
  Object.assign(field.player, freshDriverState());
  return {
    mode: 'title',
    track,
    player: field.player,
    rivals: field.rivals,
    field: field.all,
    fx: createEffects(),
    raceTime: 0,
    menuTime: 0,
    countdownT: 0,
    lastCountBeep: 4,
    goFlashT: 0,
    message: '',
    messageT: 0,
    steerVisual: 0,
    braking: false,
    boosting: false,
    lapStart: 0,
    lastLap: 0,
    bestLap: loadBestLap(),
    prevDist: field.player.dist,
  };
}

let state = newRaceState();

function startCountdown() {
  const fresh = newRaceState();
  fresh.mode = 'countdown';
  fresh.countdownT = 3.0;
  fresh.bestLap = state.bestLap;
  state = fresh;
  clearEffects(state.fx);
  initAudio();
}

function announce(text, seconds = 1.6) {
  state.message = text;
  state.messageT = seconds;
}

// Lap-line crossings for the player: lap times, the final-lap call and
// the finish all key off the distance boundaries the car just crossed.
function watchLineCrossings() {
  const lapLength = track.length;
  const prev = state.prevDist;
  const now = state.player.dist;
  for (let k = 1; k <= RACE_LAPS; k++) {
    const boundary = lapLength * k;
    if (prev < boundary && now >= boundary) {
      const lapTime = state.raceTime - state.lapStart;
      state.lastLap = lapTime;
      if (lapTime > 5 && (state.bestLap === 0 || lapTime < state.bestLap)) {
        state.bestLap = lapTime;
        saveBestLap(lapTime);
      }
      state.lapStart = state.raceTime;
      if (k === RACE_LAPS - 1) announce('FINAL LAP!', 2.0);
      else if (k < RACE_LAPS) announce(`LAP ${k + 1}`, 1.1);
    }
  }
  state.prevDist = now;
}

function stepRace(dt) {
  state.raceTime += dt;
  const input = {
    steer: steerInput(),
    throttle: throttleInput(),
    brake: brakeInput(),
    boost: boostInput(),
    drift: driftInput(),
  };
  state.braking = input.brake;
  for (const rival of state.rivals) {
    updateRival(track, rival, state.field, state.player.dist, state.raceTime, dt);
  }
  const events = updatePlayer(track, state.player, state.field, input, state.fx, dt, state.raceTime);
  for (const event of events) {
    if (event === 'nearMiss') {
      announce('NEAR MISS — +BOOST', 1.2);
      boostChime();
    } else if (event === 'driftBoost') {
      announce('DRIFT BOOST!', 1.1);
      boostChime();
    } else if (event === 'crash') {
      announce('CONTACT!', 0.8);
    }
  }
  state.boosting = state.player.boosting;
  watchLineCrossings();
  if (state.player.finished) {
    state.mode = 'finished';
    state.menuTime = 0;
    silenceEngine();
    finishJingle();
  }
  engineSound(state.player.speed / MAX_SPEED, state.player.drifting || state.player.inSand);
}

function step(dt) {
  state.menuTime += dt;
  if (state.messageT > 0) state.messageT -= dt;
  if (state.goFlashT > 0) state.goFlashT -= dt;
  updateEffects(state.fx, dt);

  const steer = steerInput();
  state.steerVisual += (steer - state.steerVisual) * Math.min(1, dt * 10);

  if (justPressed('KeyM')) setMuted(!isMuted());

  if (state.mode === 'title') {
    silenceEngine();
    if (justPressed('Enter')) startCountdown();
  } else if (state.mode === 'countdown') {
    state.countdownT -= dt;
    const whole = Math.ceil(state.countdownT);
    if (whole < state.lastCountBeep && whole >= 0) {
      state.lastCountBeep = whole;
      countdownBeep(whole === 0);
    }
    if (state.countdownT <= 0) {
      state.mode = 'race';
      state.goFlashT = 0.9;
      state.lapStart = 0;
    }
  } else if (state.mode === 'race') {
    if (justPressed('KeyP')) {
      state.mode = 'paused';
      silenceEngine();
    } else {
      // Sub-step so a slow frame can never tunnel a car through a rival.
      const steps = Math.max(1, Math.ceil(dt / (1 / 90)));
      const sub = dt / steps;
      for (let i = 0; i < steps; i++) stepRace(sub);
    }
  } else if (state.mode === 'paused') {
    if (justPressed('KeyP')) state.mode = 'race';
  } else if (state.mode === 'finished') {
    if (justPressed('Enter')) startCountdown();
  }
  clearPressed();
}

// ---- boot ------------------------------------------------------------------------

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
initInput(canvas);

const shotName = new URLSearchParams(window.location.search).get('shot');
if (shotName && stageShot(state, shotName)) {
  // One composed frame for the maker's screenshot, then signal the harness.
  updateEffects(state.fx, 0.12);
  renderGame(ctx, state, canvas.width, canvas.height);
  window.__shotReady = true;
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    step(dt);
    renderGame(ctx, state, canvas.width, canvas.height);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
