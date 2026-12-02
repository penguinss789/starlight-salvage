// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens:
// title, play, paused and game over.
//
// ?seed=N fixes the spawn pattern. ?shot=start|play|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { BEST_KEY, FIELD, STEP } from './config.js';
import { createSeededRandom } from './rng.js';
import { createWorld, EVENT_DASH, EVENT_ENEMY_SHOOT, EVENT_HIT, EVENT_KILL, EVENT_MINE_BLAST, EVENT_OVER, EVENT_OVERCHARGE, EVENT_PICKUP, EVENT_REPAIR, EVENT_SHOOT, EVENT_WAVE_CLEAR, EVENT_WAVE_START } from './world.js';
import { ACTION_CONFIRM, ACTION_DASH, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createSeededRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let muted = false;
  let accumulator = 0;
  let last = performance.now();

  // The browser only lets sound start after a gesture: unlock on the first of either.
  window.addEventListener('keydown', () => audio.unlock(), { once: false });
  window.addEventListener('pointerdown', () => audio.unlock(), { once: false });

  // A handle the play-test driver reads (screen, score, hull, wave) — the game never reads it.
  window.__salvage = {
    state: world.state,
    get screen() {
      return screen;
    },
    get best() {
      return best;
    },
    get muted() {
      return muted;
    },
  };

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Three hull. Good hunting, salvager.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Game over. Final score ${world.state.score}, wave ${world.state.wave}. Best ${best}.`);
  }

  function playSounds(events) {
    if (events & EVENT_SHOOT) audio.shoot();
    if (events & EVENT_ENEMY_SHOOT) audio.enemyShoot();
    if (events & EVENT_KILL) audio.explosion(false);
    if (events & EVENT_MINE_BLAST) audio.explosion(true);
    if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_REPAIR) audio.repair();
    if (events & EVENT_OVERCHARGE) audio.overcharge();
    if (events & EVENT_DASH) audio.dash();
    if (events & EVENT_WAVE_START) audio.waveHorn();
    if (events & EVENT_WAVE_CLEAR) audio.waveClear();
    if (events & EVENT_OVER) audio.gameOver();
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_RESTART && (screen === SCREEN_OVER || screen === SCREEN_PAUSED)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    return actions;
  }

  function stepWorld(actions) {
    const move = input.move();
    const aim = input.aim();
    const control = {
      mx: move.x,
      my: move.y,
      aimX: aim.x,
      aimY: aim.y,
      firing: input.isFiring(),
      dash: Boolean(actions & ACTION_DASH),
    };
    if (screen === SCREEN_TITLE) {
      const events = world.step(STEP, { mx: 0, my: 0, aimX: FIELD.width / 2, aimY: FIELD.height / 2, firing: false, dash: false }, true);
      playSounds(events);
      return;
    }
    const events = world.step(STEP, control, false);
    playSounds(events);
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_HIT) {
      announce(world.state.player.hull === 1 ? 'Hit. 1 hull left.' : `Hit. ${world.state.player.hull} hull left.`);
    } else if (events & EVENT_WAVE_CLEAR) {
      announce(`Wave ${world.state.wave} clear.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        stepWorld(actions);
        accumulator -= STEP;
      }
    } else if (screen === SCREEN_OVER) {
      // Let the wreck's explosion finish behind the panel.
      while (accumulator >= STEP) {
        world.step(STEP, { mx: 0, my: 0, aimX: FIELD.width / 2, aimY: FIELD.height / 2, firing: false, dash: false }, true);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, muted);
  }

  // Leaving the tab pauses a running game rather than letting drones hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Starlight Salvage. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
