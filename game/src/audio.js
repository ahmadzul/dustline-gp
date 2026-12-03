// Procedural sound: a two-oscillator engine note that follows speed, a
// noise skid while drifting, countdown beeps and a finish arpeggio. All
// WebAudio, no audio files — and every call is guarded, so a browser that
// refuses audio (or the headless screenshot harness) just stays silent.

let ctx = null;
let engineOsc = null;
let engineGain = null;
let skidGain = null;
let muted = false;

export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return;
  }
  try {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    ctx = new Ctor();

    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 640;
    engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();

    const noiseLength = ctx.sampleRate * 1;
    const noiseBuffer = ctx.createBuffer(1, noiseLength, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseLength; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;
    skidGain = ctx.createGain();
    skidGain.gain.value = 0;
    const skidFilter = ctx.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 900;
    noise.connect(skidFilter).connect(skidGain).connect(ctx.destination);
    noise.start();
  } catch {
    ctx = null;
  }
}

export function setMuted(value) {
  muted = value;
  if (engineGain && ctx) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
}

export const isMuted = () => muted;

// Called every frame while racing: pitch climbs with speed, the skid
// fades in only while the car is actually sliding or in the sand.
export function engineSound(speedPercent, sliding) {
  if (!ctx || !engineOsc || muted) return;
  try {
    const now = ctx.currentTime;
    engineOsc.frequency.setTargetAtTime(52 + speedPercent * 148, now, 0.06);
    engineGain.gain.setTargetAtTime(0.015 + speedPercent * 0.05, now, 0.08);
    skidGain.gain.setTargetAtTime(sliding ? 0.05 : 0, now, 0.09);
  } catch { /* a closed context stays silent */ }
}

export function silenceEngine() {
  if (!ctx || !engineGain) return;
  try {
    engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    if (skidGain) skidGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  } catch { /* ignore */ }
}

function beep(freq, at, dur, type = 'square', volume = 0.06) {
  if (!ctx || muted) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, ctx.currentTime + at);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + at + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(ctx.currentTime + at);
    osc.stop(ctx.currentTime + at + dur + 0.02);
  } catch { /* ignore */ }
}

export function countdownBeep(final) {
  beep(final ? 880 : 440, 0, final ? 0.42 : 0.16);
}

export function boostChime() {
  beep(660, 0, 0.09, 'triangle', 0.05);
  beep(990, 0.07, 0.12, 'triangle', 0.05);
}

export function finishJingle() {
  const notes = [523, 659, 784, 1047];
  notes.forEach((freq, i) => beep(freq, i * 0.13, 0.3, 'triangle', 0.07));
}
