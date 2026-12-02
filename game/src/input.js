// Keyboard and pointer input for a twin-stick shooter. Held keys give a
// thrust vector; the mouse gives the aim point and the fire button; one-shot
// presses (start, pause, mute, restart, dash) are queued as bit flags and
// taken once by the loop, so a press between two frames is never lost and
// never counted twice.

import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_RESTART = 8;
export const ACTION_DASH = 16;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);
const RESTART = new Set(['KeyR']);
const DASH = new Set(['ShiftLeft', 'ShiftRight']);

/** Read the mouse position in logical field coordinates from the canvas box. */
function fieldPoint(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = FIELD.width / Math.max(1, rect.width);
  const scaleY = FIELD.height / Math.max(1, rect.height);
  return { x: (clientX - rect.left) * scaleX, y: (clientY - rect.top) * scaleY };
}

export function createInput(canvas) {
  const held = { up: false, down: false, left: false, right: false };
  let actions = 0;
  let firing = false;
  let mouseX = FIELD.width / 2;
  let mouseY = FIELD.height / 2;
  let mouseInside = false;

  function mark(code, value) {
    if (UP.has(code)) held.up = value;
    else if (DOWN.has(code)) held.down = value;
    else if (LEFT.has(code)) held.left = value;
    else if (RIGHT.has(code)) held.right = value;
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code)) {
      mark(event.code, true);
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
      firing = true;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else if (DASH.has(event.code)) {
      if (!event.repeat) actions |= ACTION_DASH;
    } else {
      return;
    }
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code)) {
      mark(event.code, false);
    } else if (CONFIRM.has(event.code)) {
      firing = false;
    }
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.up = false;
    held.down = false;
    held.left = false;
    held.right = false;
    firing = false;
  });

  canvas.addEventListener('pointermove', (event) => {
    const point = fieldPoint(canvas, event.clientX, event.clientY);
    mouseX = point.x;
    mouseY = point.y;
    mouseInside = true;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const point = fieldPoint(canvas, event.clientX, event.clientY);
    mouseX = point.x;
    mouseY = point.y;
    mouseInside = true;
    firing = true;
    actions |= ACTION_CONFIRM;
    event.preventDefault();
  });
  window.addEventListener('pointerup', () => {
    firing = false;
  });
  canvas.addEventListener('pointerleave', () => {
    mouseInside = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    /** Thrust vector, each component -1, 0 or 1 (normalised by the world). */
    move() {
      return {
        x: (held.right ? 1 : 0) - (held.left ? 1 : 0),
        y: (held.down ? 1 : 0) - (held.up ? 1 : 0),
      };
    },
    /** Where the mouse is aiming, in field coordinates. */
    aim() {
      return { x: mouseX, y: mouseY, inside: mouseInside };
    },
    /** Whether the fire button (mouse or Space) is held right now. */
    isFiring() {
      return firing;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
