// Drawing only: the world's state and the current screen in, pixels out.
// The 1280x480 arena is scaled to fit the window and centred. Every bit of
// motion on screen comes from the world's own clock (state.elapsed), never
// from performance.now() or Math.random(), so the same seeded state always
// paints the same frame.

import { FIELD, FONT, MAX_HULL, PALETTE, PICKUP, PLAYER } from './config.js';
import { KIND_CHASER, KIND_MINE, KIND_SNIPER, KIND_WEAVER, PICKUP_GEM, PICKUP_OVERCHARGE, PICKUP_REPAIR } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 30, bottom: 64 };
const HEART_SIZE = 13;

function heartPath(context, cx, cy, size) {
  context.beginPath();
  context.moveTo(cx, cy + size * 0.9);
  context.bezierCurveTo(cx - size * 1.3, cy + size * 0.1, cx - size * 0.8, cy - size, cx, cy - size * 0.35);
  context.bezierCurveTo(cx + size * 0.8, cy - size, cx + size * 1.3, cy + size * 0.1, cx, cy + size * 0.9);
  context.closePath();
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight = 700) {
    const key = `${weight}/${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function drawBackdrop(state) {
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const nebula of state.nebulas) {
      const gradient = context.createRadialGradient(nebula.x, nebula.y, 0, nebula.x, nebula.y, nebula.r);
      gradient.addColorStop(0, nebula.color);
      gradient.addColorStop(1, 'rgba(5, 6, 15, 0)');
      context.fillStyle = gradient;
      context.fillRect(nebula.x - nebula.r, nebula.y - nebula.r, nebula.r * 2, nebula.r * 2);
    }
    for (const star of state.stars) {
      const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(state.elapsed * star.speed + star.phase));
      context.globalAlpha = twinkle;
      context.fillStyle = '#cfe6ff';
      context.fillRect(star.x, star.y, star.size, star.size);
    }
    context.globalAlpha = 1;
    context.strokeStyle = PALETTE.arenaEdgeDim;
    context.lineWidth = 2;
    context.strokeRect(4, 30, FIELD.width - 8, FIELD.height - 34);
    context.strokeStyle = PALETTE.arenaEdge;
    context.globalAlpha = 0.35 + 0.25 * Math.sin(state.elapsed * 1.6);
    context.strokeRect(4, 30, FIELD.width - 8, FIELD.height - 34);
    context.globalAlpha = 1;
  }

  function drawPickups(state) {
    for (const p of state.pickups) {
      if (!p.active) continue;
      const blink = p.life < 3 ? (Math.floor(state.elapsed * 6) % 2 === 0 ? 0.35 : 1) : 1;
      context.globalAlpha = blink;
      const pulse = 1 + 0.12 * Math.sin(state.elapsed * 5 + p.x);
      if (p.kind === PICKUP_GEM) {
        context.fillStyle = PALETTE.gem;
        context.save();
        context.translate(p.x, p.y);
        context.rotate(Math.PI / 4);
        const s = 7 * pulse;
        context.fillRect(-s, -s, s * 2, s * 2);
        context.restore();
      } else if (p.kind === PICKUP_REPAIR) {
        context.strokeStyle = PALETTE.repair;
        context.lineWidth = 3;
        context.beginPath();
        context.arc(p.x, p.y, 11 * pulse, 0, Math.PI * 2);
        context.stroke();
        context.fillStyle = PALETTE.repair;
        context.fillRect(p.x - 2, p.y - 7, 4, 14);
        context.fillRect(p.x - 7, p.y - 2, 14, 4);
      } else if (p.kind === PICKUP_OVERCHARGE) {
        context.fillStyle = PALETTE.overcharge;
        context.save();
        context.translate(p.x, p.y);
        context.rotate(Math.sin(state.elapsed * 3) * 0.3);
        context.beginPath();
        context.moveTo(2, -12);
        context.lineTo(-6, 1);
        context.lineTo(-1, 1);
        context.lineTo(-2, 12);
        context.lineTo(6, -1);
        context.lineTo(1, -1);
        context.closePath();
        context.fill();
        context.restore();
      }
      context.globalAlpha = 1;
    }
  }

  function drawEnemies(state) {
    for (const e of state.enemies) {
      if (!e.active) continue;
      const flash = e.flash > 0;
      if (e.kind === KIND_CHASER) {
        context.fillStyle = flash ? '#ffffff' : PALETTE.chaser;
        context.save();
        context.translate(e.x, e.y);
        context.rotate(e.angle);
        const r = e.radius;
        context.beginPath();
        context.moveTo(r, 0);
        context.lineTo(0, r * 0.8);
        context.lineTo(-r, 0);
        context.lineTo(0, -r * 0.8);
        context.closePath();
        context.fill();
        context.fillStyle = flash ? '#ffffff' : PALETTE.chaserCore;
        context.beginPath();
        context.arc(0, 0, r * 0.35, 0, Math.PI * 2);
        context.fill();
        context.restore();
      } else if (e.kind === KIND_WEAVER) {
        context.fillStyle = flash ? '#ffffff' : PALETTE.weaver;
        context.save();
        context.translate(e.x, e.y);
        context.rotate(e.angle);
        const r = e.radius;
        context.beginPath();
        context.moveTo(r * 1.2, 0);
        context.lineTo(-r, r * 0.85);
        context.lineTo(-r * 0.45, 0);
        context.lineTo(-r, -r * 0.85);
        context.closePath();
        context.fill();
        context.fillStyle = flash ? '#ffffff' : PALETTE.weaverCore;
        context.beginPath();
        context.arc(0, 0, r * 0.3, 0, Math.PI * 2);
        context.fill();
        context.restore();
      } else if (e.kind === KIND_SNIPER) {
        context.strokeStyle = flash ? '#ffffff' : PALETTE.sniper;
        context.lineWidth = 4;
        context.beginPath();
        context.moveTo(e.x, e.y);
        context.lineTo(e.x + Math.cos(e.angle) * (e.radius + 12), e.y + Math.sin(e.angle) * (e.radius + 12));
        context.stroke();
        context.fillStyle = flash ? '#ffffff' : PALETTE.sniper;
        context.save();
        context.translate(e.x, e.y);
        context.rotate(e.angle);
        const r = e.radius;
        context.beginPath();
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2;
          if (i === 0) context.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else context.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        context.closePath();
        context.fill();
        context.fillStyle = flash ? '#ffffff' : PALETTE.sniperCore;
        context.beginPath();
        context.arc(0, 0, r * 0.32, 0, Math.PI * 2);
        context.fill();
        context.restore();
      } else if (e.kind === KIND_MINE) {
        context.fillStyle = flash ? '#ffffff' : PALETTE.mine;
        context.save();
        context.translate(e.x, e.y);
        context.rotate(e.angle);
        const r = e.radius;
        context.beginPath();
        for (let i = 0; i < 8; i += 1) {
          const a = (i / 8) * Math.PI * 2;
          const outer = i % 2 === 0 ? r + 6 : r;
          if (i === 0) context.moveTo(Math.cos(a) * outer, Math.sin(a) * outer);
          else context.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
        }
        context.closePath();
        context.fill();
        context.fillStyle = flash ? '#ffffff' : PALETTE.mineCore;
        context.beginPath();
        context.arc(0, 0, r * 0.4, 0, Math.PI * 2);
        context.fill();
        context.restore();
      }
      if (e.hp > 1) {
        const specMax = e.kind === KIND_SNIPER ? 3 : 2;
        context.fillStyle = 'rgba(255, 255, 255, 0.25)';
        context.fillRect(e.x - 14, e.y - e.radius - 10, 28, 3);
        context.fillStyle = '#ffffff';
        context.fillRect(e.x - 14, e.y - e.radius - 10, 28 * (e.hp / specMax), 3);
      }
    }
  }

  function drawBullets(state) {
    context.lineCap = 'round';
    for (const b of state.playerBullets) {
      if (!b.active) continue;
      const speed = Math.hypot(b.vx, b.vy) || 1;
      const nx = b.vx / speed;
      const ny = b.vy / speed;
      context.strokeStyle = PALETTE.playerBullet;
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(b.x - nx * 12, b.y - ny * 12);
      context.lineTo(b.x, b.y);
      context.stroke();
      context.strokeStyle = '#ffffff';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(b.x - nx * 8, b.y - ny * 8);
      context.lineTo(b.x, b.y);
      context.stroke();
    }
    for (const b of state.enemyBullets) {
      if (!b.active) continue;
      context.fillStyle = PALETTE.enemyBullet;
      context.beginPath();
      context.arc(b.x, b.y, 5, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#ffd7de';
      context.beginPath();
      context.arc(b.x, b.y, 2.2, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawPlayer(state) {
    const player = state.player;
    if (state.over) return;
    const blink = player.invulnerable > 0 && player.dashTimer <= 0 && Math.floor(state.elapsed * 12) % 2 === 0;
    if (blink) return;
    const flame = 10 + 6 * Math.sin(state.elapsed * 42);
    const speed = Math.hypot(player.vx, player.vy);
    context.save();
    context.translate(player.x, player.y);
    context.rotate(player.angle);
    if (speed > 40) {
      context.fillStyle = '#ff9a3d';
      context.beginPath();
      context.moveTo(-PLAYER.radius * 0.7, 4);
      context.lineTo(-PLAYER.radius * 0.7 - flame, 0);
      context.lineTo(-PLAYER.radius * 0.7, -4);
      context.closePath();
      context.fill();
    }
    context.fillStyle = PALETTE.player;
    context.beginPath();
    context.moveTo(PLAYER.radius + 6, 0);
    context.lineTo(-PLAYER.radius * 0.6, PLAYER.radius * 0.85);
    context.lineTo(-PLAYER.radius * 0.25, 0);
    context.lineTo(-PLAYER.radius * 0.6, -PLAYER.radius * 0.85);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.playerCore;
    context.beginPath();
    context.arc(2, 0, 5, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(125, 249, 255, 0.7)';
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(PLAYER.radius + 6, 0);
    context.lineTo(-PLAYER.radius * 0.6, PLAYER.radius * 0.85);
    context.lineTo(-PLAYER.radius * 0.25, 0);
    context.lineTo(-PLAYER.radius * 0.6, -PLAYER.radius * 0.85);
    context.closePath();
    context.stroke();
    context.restore();
    if (player.dashCooldown > 0 && player.dashTimer <= 0) {
      const ready = 1 - player.dashCooldown / PLAYER.dashCooldown;
      context.strokeStyle = 'rgba(125, 249, 255, 0.5)';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(player.x, player.y, PLAYER.radius + 9, -Math.PI / 2, -Math.PI / 2 + ready * Math.PI * 2);
      context.stroke();
    }
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      if (!p.active) continue;
      const alpha = Math.max(0, p.life / p.maxLife);
      context.globalAlpha = alpha;
      context.fillStyle = p.color;
      if (p.spark) {
        context.fillRect(p.x - p.size, p.y - p.size * 0.3, p.size * 2, p.size * 0.6);
        context.fillRect(p.x - p.size * 0.3, p.y - p.size, p.size * 0.6, p.size * 2);
      } else {
        context.beginPath();
        context.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        context.fill();
      }
    }
    context.globalAlpha = 1;
    for (const f of state.floaters) {
      if (!f.active) continue;
      const alpha = Math.max(0, f.life / f.maxLife);
      context.globalAlpha = alpha;
      text(f.text, f.x, f.y, 16, f.color, 'center');
    }
    context.globalAlpha = 1;
  }

  function drawHud(state, best, muted) {
    context.textBaseline = 'alphabetic';
    text(`WAVE ${state.wave}`, 20, 24, 22, PALETTE.text, 'left');
    if (state.phase === 'breather') {
      text(`WAVE ${state.wave} CLEAR`, FIELD.width / 2, 52, 18, PALETTE.gold, 'center');
    }
    text(`SCORE ${state.score}`, FIELD.width / 2, 26, 26, PALETTE.text, 'center');
    if (state.combo >= 2) {
      const mult = Math.min(8, state.combo);
      text(`COMBO x${mult}`, FIELD.width / 2, 50, 17, PALETTE.gold, 'center');
    }
    const firstHeart = FIELD.width - 20 - MAX_HULL * (HEART_SIZE * 2 + 8);
    text('HULL', firstHeart - 10, 24, 18, PALETTE.muted, 'right');
    for (let i = 0; i < MAX_HULL; i += 1) {
      const cx = firstHeart + HEART_SIZE + i * (HEART_SIZE * 2 + 8);
      heartPath(context, cx, 20, HEART_SIZE);
      context.fillStyle = i < state.player.hull ? '#ff5d7a' : 'rgba(255, 255, 255, 0.14)';
      context.fill();
    }
    if (muted) text('MUTED', FIELD.width - 20, FIELD.height - 14, 14, PALETTE.muted, 'right');
    const player = state.player;
    if (player.overcharge > 0) {
      const w = 130;
      const x = 20;
      const y = FIELD.height - 26;
      context.fillStyle = 'rgba(255, 255, 255, 0.16)';
      context.fillRect(x, y, w, 8);
      context.fillStyle = PALETTE.overcharge;
      context.fillRect(x, y, w * Math.max(0, player.overcharge / PICKUP.overchargeSeconds), 8);
      text('OVERCHARGE', x, y - 6, 13, PALETTE.overcharge, 'left');
    } else if (player.dashCooldown > 0) {
      const w = 130;
      const x = 20;
      const y = FIELD.height - 26;
      context.fillStyle = 'rgba(255, 255, 255, 0.16)';
      context.fillRect(x, y, w, 8);
      context.fillStyle = PALETTE.player;
      context.fillRect(x, y, w * (1 - player.dashCooldown / PLAYER.dashCooldown), 8);
      text('DASH', x, y - 6, 13, PALETTE.player, 'left');
    }
  }

  function drawPanel(title, lines, prompt, accent, elapsed) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = accent ?? PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 72, 44, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 19, PALETTE.muted, 'center', 500);
    }
    const pulse = 0.65 + 0.35 * Math.sin(elapsed * 3);
    context.globalAlpha = pulse;
    text(prompt, FIELD.width / 2, y + height - 34, 21, PALETTE.gold, 'center');
    context.globalAlpha = 1;
  }

  /** Paint one frame: the field, the HUD, and a panel for the screen the game is on. */
  function draw(state, screen, best, muted) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const shakeX = state.shake > 0 ? Math.sin(state.elapsed * 97) * state.shake * 7 : 0;
    const shakeY = state.shake > 0 ? Math.cos(state.elapsed * 83) * state.shake * 7 : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);
    drawBackdrop(state);
    drawPickups(state);
    drawEnemies(state);
    drawBullets(state);
    drawPlayer(state);
    drawParticles(state);
    // The HUD shows on every screen, title included: score at the top,
    // the wave at top-left, the hull hearts at top-right.
    drawHud(state, best, muted);
    if (screen === SCREEN_TITLE) {
      drawPanel('STARLIGHT SALVAGE', [
        'Salvage the drifting scrap. Survive the drone waves.',
        'WASD / arrows — fly      Mouse — aim      Hold click / Space — fire',
        'Shift — dash      P — pause      M — mute      R — restart',
        'Chain kills to raise your combo up to x8. Grab repair cells to stay alive.',
        `BEST ${best}`,
      ], 'CLICK OR PRESS SPACE TO LAUNCH', undefined, state.elapsed);
      return;
    }
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The drones hold their fire.', ''], 'PRESS P TO RESUME', undefined, state.elapsed);
    } else if (screen === SCREEN_OVER) {
      drawPanel('GAME OVER', [
        `FINAL SCORE ${state.score}`,
        `WAVE REACHED ${state.wave}      KILLS ${state.kills}`,
        `BEST COMBO x${Math.min(8, Math.max(1, state.bestCombo))}      BEST ${best}`,
        '',
      ], 'PRESS R TO SALVAGE AGAIN', PALETTE.danger, state.elapsed);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
