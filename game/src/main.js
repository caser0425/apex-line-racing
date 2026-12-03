// Apex Line — entry point. Wires the track, race, renderer, HUD, input and
// sound together and runs the frame loop. States flow title -> countdown ->
// racing -> finished, with R restarting and P pausing at any point.

import { Track } from './track.js';
import { Race } from './race.js';
import { Renderer, Hud } from './render.js';
import { initInput, readControls, endFrameInput } from './input.js';
import * as audio from './audio.js';
import { stageScene } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = Number.parseInt(params.get('seed') || '1', 10) || 1;
const shotMode = params.get('shot');

const canvas = document.getElementById('game');
const track = new Track();
const race = new Race(track, seed);
const renderer = new Renderer(canvas, document.getElementById('minimap'));
renderer.prepareScenery(track);
renderer.resize();
window.addEventListener('resize', () => renderer.resize());
const hud = new Hud();
initInput(canvas);

const titleEl = document.getElementById('title');
const resultsEl = document.getElementById('results');
const resultsTable = document.getElementById('resultsTable');
const pausedEl = document.getElementById('paused');
const hudEl = document.getElementById('hud');
let paused = false;
let resultsShown = false;

if (shotMode) {
  stageScene(race, track, shotMode, seed);
  titleEl.classList.add('hidden');
  renderer.camera.x = race.player.x;
  renderer.camera.y = race.player.y;
  if (race.state === 'finished') showResults();
} else {
  hudEl.classList.add('hidden');
}

function showResults() {
  resultsShown = true;
  resultsTable.innerHTML = race
    .results()
    .map(
      (r, i) =>
        `<tr class="${r.isPlayer ? 'you' : ''}"><td>${i + 1}</td><td><span class="dot" style="background:${r.body}"></span>${r.name}</td><td>${r.detail}</td></tr>`,
    )
    .join('');
  resultsEl.classList.remove('hidden');
}

function startRace() {
  titleEl.classList.add('hidden');
  resultsEl.classList.add('hidden');
  resultsShown = false;
  hudEl.classList.remove('hidden');
  race.reset(seed);
  race.startCountdown();
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  const controls = readControls();

  if (controls.startTap) audio.unlockAudio();
  if (controls.muteTap) audio.setMuted(!audio.isMuted());

  if (race.state === 'title' && controls.startTap) startRace();
  else if (race.state === 'finished' && controls.restartTap) startRace();
  else if (race.state === 'racing' || race.state === 'countdown') {
    if (controls.pauseTap) {
      paused = !paused;
      pausedEl.classList.toggle('hidden', !paused);
    }
    if (controls.restartTap) startRace();
  }

  if (!paused) {
    // Physics in fixed steps of at most 1/60s for a stable feel at any rate.
    while (dt > 0) {
      const step = Math.min(dt, 1 / 60);
      race.update(step, controls);
      dt -= step;
    }
  }

  for (const ev of race.events.splice(0)) {
    if (ev === 'beep') audio.countdownBeep(false);
    else if (ev === 'go') audio.countdownBeep(true);
    else if (ev === 'lap') audio.lapChime();
    else if (ev === 'finish' && !resultsShown) showResults();
  }

  const stats = race.playerStats();
  audio.updateEngine(stats.speedRatio, race.state === 'racing' && !paused);
  renderer.drawWorld(track, race);
  renderer.drawMinimap(track, race);
  hud.update(race);
  hud.showCountdown(race);
  endFrameInput();
}
requestAnimationFrame(frame);
