// Senja Cup — boot, screens and the game loop.
// One job: own the frame loop and the menu; the world owns the rules and
// render.js owns the pixels. With ?shot=<name> it stages one real-sim frame
// and stops, so a screenshot is a frozen moment of a real match.

import { CANVAS_W, CANVAS_H, STEP, MODES } from './config.js';
import { World, EVENT_GOAL, EVENT_FULLTIME, EVENT_SAVE, EVENT_KICK } from './world.js';
import { drawWorld } from './render.js';
import { Input } from './input.js';
import { SoundFX } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(globalThis.location.search);
const seedParam = Number(params.get('seed') || '7');
const seed = Number.isFinite(seedParam) && seedParam > 0 ? seedParam : 7;
const shotName = params.get('shot');

const world = new World(seed, 'kickoff');
const input = new Input(canvas);
const sfx = new SoundFX();
const ui = { screen: 'title', menuIndex: 0 };

globalThis.addEventListener('error', (e) => {
  document.title = `ERR:${e.message}`;
});

function startMode(key) {
  sfx.ensure();
  sfx.click();
  if (key === 'kickoff') world.startKickoff();
  else if (key === 'shootout') world.startShootout();
  else if (key === 'ladder') world.startLadder();
  else if (key === 'training') world.startTraining();
  ui.screen = 'game';
}

function backToMenu() {
  world.phase = 'title';
  ui.screen = 'title';
}

function handleMenuKeys(frame) {
  if (!frame.anyKey && !frame.passPressed) return;
  // Number keys pick a mode directly.
  for (const k of ['1', '2', '3', '4']) {
    if (input.keys.has(k)) {
      startMode(MODES[Number(k) - 1].key);
      return;
    }
  }
  if (frame.passPressed) {
    startMode(MODES[ui.menuIndex].key);
  }
}

function handleKeys(frame) {
  if (frame.pausePressed) {
    if (ui.screen === 'game') ui.screen = 'paused';
    else if (ui.screen === 'paused') ui.screen = 'game';
  }
  if (frame.mutePressed) sfx.muted = !sfx.muted;
  if (ui.screen === 'title') {
    if (input.keys.has('arrowup') || input.keys.has('w')) {
      ui.menuIndex = (ui.menuIndex + MODES.length - 1) % MODES.length;
    }
    if (input.keys.has('arrowdown') || input.keys.has('s')) {
      ui.menuIndex = (ui.menuIndex + 1) % MODES.length;
    }
    if (input.keys.has('enter')) {
      startMode(MODES[ui.menuIndex].key);
      return;
    }
    handleMenuKeys(frame);
    return;
  }
  if (world.phase === 'fulltime') {
    if (input.keys.has('enter')) backToMenu();
    if (input.keys.has('r')) {
      const mode = world.mode;
      if (mode === 'shootout') world.startShootout();
      else if (mode === 'ladder') world.startLadder();
      else if (mode === 'training') world.startTraining();
      else world.startKickoff();
    }
  }
}

function playSounds(events) {
  if (events & EVENT_GOAL) {
    sfx.cheer(1);
    sfx.whistle('short');
  }
  if (events & EVENT_FULLTIME) sfx.whistle('long');
  if (events & EVENT_SAVE) sfx.save();
  if (events & EVENT_KICK) sfx.kick(0.5);
}

if (shotName) {
  // Screenshot mode: stage the scene from the real sim, draw once, stop.
  const staged = stageShot(shotName, world);
  ui.screen = staged.screen;
  drawWorld(ctx, world, ui);
  document.title = 'SHOT-READY';
} else {
  // Normal play: fixed-step loop with an accumulator.
  let acc = 0;
  let last = performance.now();
  function frame(now) {
    const frameInput = input.frame();
    handleKeys(frameInput);
    const elapsed = Math.min(0.25, (now - last) / 1000);
    last = now;
    if (ui.screen === 'game' && (world.phase === 'play' || world.phase === 'goal' || world.phase === 'shootout' || world.phase === 'training')) {
      acc += elapsed;
      while (acc >= STEP) {
        const events = world.step(STEP, frameInput);
        playSounds(events);
        acc -= STEP;
      }
    }
    drawWorld(ctx, world, ui);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
