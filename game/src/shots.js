// The screenshot scenes behind ?shot=start|play|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered
// by a simple autopilot, so the frame is what a short game really looks like
// and the same seed always gives the same frame. The autopilot only reads
// the world's state — no clock, no Math.random — so a scene is a pure
// function of its seed.

import { FIELD, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 26;
const END_LIMIT_SECONDS = 600;

/** The idle control: no thrust, no fire, aim at the arena's centre. */
const IDLE = { mx: 0, my: 0, aimX: FIELD.width / 2, aimY: FIELD.height / 2, firing: false, dash: false };

/** The nearest live drone to the skiff, or null when the arena is empty. */
function nearestEnemy(state) {
  let best = null;
  let bestD2 = Infinity;
  for (const e of state.enemies) {
    if (!e.active) continue;
    const dx = e.x - state.player.x;
    const dy = e.y - state.player.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = e;
    }
  }
  return best;
}

/**
 * The play-scene pilot: keep the nearest drone at mid range, strafe across
 * its line of approach, fire at it constantly, and dash away when one gets
 * on top of the skiff. It survives wave 1 and into wave 2, so the frame
 * shows a busy mid-wave fight with a score, a combo and bullets in the air.
 */
function playPilot(state) {
  const player = state.player;
  const enemy = nearestEnemy(state);
  if (enemy === null) {
    return {
      mx: (FIELD.width / 2 - player.x) / 200,
      my: (FIELD.height / 2 - player.y) / 200,
      aimX: FIELD.width / 2,
      aimY: FIELD.height / 2,
      firing: false,
      dash: false,
    };
  }
  const dx = enemy.x - player.x;
  const dy = enemy.y - player.y;
  const d = Math.hypot(dx, dy) || 1;
  const ux = dx / d;
  const uy = dy / d;
  let mx = 0;
  let my = 0;
  if (d < 140) {
    mx = -ux;
    my = -uy;
  } else if (d > 300) {
    mx = ux;
    my = uy;
  } else {
    const side = Math.sin(state.elapsed * 0.9) >= 0 ? 1 : -1;
    mx = -uy * side;
    my = ux * side;
  }
  // Lead the shot a little: aim where the drone will be when the bolt arrives.
  const lead = Math.min(0.25, d / 760);
  return {
    mx,
    my,
    aimX: enemy.x + enemy.vx * lead,
    aimY: enemy.y + enemy.vy * lead,
    firing: true,
    dash: d < 85 && player.dashCooldown <= 0,
  };
}

/**
 * The end-scene pilot: it holds its ground and keeps firing, so it banks a
 * real score — and then the drones close in and finish it, as they do to a
 * pilot who never moves. The frame it leaves behind is the game-over panel.
 */
function endPilot(state) {
  const enemy = nearestEnemy(state);
  if (enemy === null) return { ...IDLE, firing: false };
  return {
    mx: 0,
    my: 0,
    aimX: enemy.x,
    aimY: enemy.y,
    firing: true,
    dash: false,
  };
}

/**
 * Set `world` to the named scene (start, play or end; any other name is
 * start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, IDLE, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    for (let i = 0; i < PLAY_SECONDS / STEP; i += 1) {
      const events = world.step(STEP, playPilot(world.state), false);
      if (events & EVENT_OVER) break;
    }
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
    if (world.step(STEP, endPilot(world.state), false) & EVENT_OVER) break;
  }
  return { screen: SCREEN_OVER, best: world.state.score };
}
