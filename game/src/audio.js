// Tiny original sound set built on WebAudio oscillators: an engine hum whose
// pitch follows speed, countdown beeps and a lap chime. No audio files, and
// nothing plays until the first key press gives the browser a user gesture.

let ctx = null;
let engineOsc = null;
let engineGain = null;
let muted = false;

function ensureContext() {
  if (ctx) return true;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc = ctx.createOscillator();
    engineGain = ctx.createGain();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 60;
    engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
  } catch {
    ctx = null;
    return false;
  }
  return true;
}

export function unlockAudio() {
  if (ensureContext() && ctx.state === 'suspended') ctx.resume();
}

export function setMuted(value) {
  muted = value;
  if (engineGain && ctx) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
}

export function isMuted() {
  return muted;
}

export function updateEngine(speedRatio, running) {
  if (!ctx || !engineOsc || muted) return;
  const t = ctx.currentTime;
  const freq = 55 + speedRatio * 165;
  engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
  engineGain.gain.setTargetAtTime(running ? 0.028 + speedRatio * 0.03 : 0, t, 0.09);
}

function beep(freq, at, dur, type = 'square', vol = 0.06) {
  if (!ctx || muted) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(vol, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}

export function countdownBeep(final) {
  if (!ensureContext()) return;
  const t = ctx.currentTime;
  if (final) {
    beep(880, t, 0.34, 'square', 0.07);
  } else {
    beep(440, t, 0.16, 'square', 0.06);
  }
}

export function lapChime() {
  if (!ensureContext()) return;
  const t = ctx.currentTime;
  beep(660, t, 0.12, 'sine', 0.07);
  beep(990, t + 0.1, 0.2, 'sine', 0.07);
}
