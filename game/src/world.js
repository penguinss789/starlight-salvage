// Starlight Salvage — the rules and the state, with no drawing and no
// browser in it: the skiff, the four drone kinds, the mines, bullets,
// pickups, waves, the combo multiplier and the score. step() advances one
// fixed step and returns what happened as bit flags, so the caller can play
// sounds and announce without the world knowing about screens or audio.
// Nothing here allocates after createWorld returns, and every random choice
// goes through the seeded generator, so a seeded run is fully repeatable.

import { COMBO, ENEMY, FIELD, MAX_HULL, PICKUP, PLAYER, POOLS, WAVE } from './config.js';
import { pick, range } from './rng.js';

export const KIND_CHASER = 'chaser';
export const KIND_WEAVER = 'weaver';
export const KIND_SNIPER = 'sniper';
export const KIND_MINE = 'mine';

export const PICKUP_GEM = 'gem';
export const PICKUP_REPAIR = 'repair';
export const PICKUP_OVERCHARGE = 'overcharge';

export const EVENT_SHOOT = 1;
export const EVENT_ENEMY_SHOOT = 2;
export const EVENT_KILL = 4;
export const EVENT_HIT = 8;
export const EVENT_OVER = 16;
export const EVENT_WAVE_CLEAR = 32;
export const EVENT_WAVE_START = 64;
export const EVENT_DASH = 128;
export const EVENT_PICKUP = 256;
export const EVENT_REPAIR = 512;
export const EVENT_OVERCHARGE = 1024;
export const EVENT_MINE_BLAST = 2048;

const TWO_PI = Math.PI * 2;

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function circleHit(ax, ay, ar, bx, by, br) {
  const r = ar + br;
  return dist2(ax, ay, bx, by) < r * r;
}

export function createWorld(random) {
  const player = {
    x: FIELD.width / 2, y: FIELD.height / 2, vx: 0, vy: 0, angle: -Math.PI / 2,
    hull: MAX_HULL, fireTimer: 0, dashTimer: 0, dashCooldown: 0, dashX: 0, dashY: 0,
    invulnerable: 0, overcharge: 0,
  };
  const enemies = [];
  for (let i = 0; i < POOLS.enemies; i += 1) {
    enemies.push({ active: false, kind: KIND_CHASER, x: 0, y: 0, vx: 0, vy: 0, hp: 1, radius: 10, speed: 100, score: 0, t: 0, fireTimer: 0, angle: 0, flash: 0 });
  }
  const playerBullets = [];
  for (let i = 0; i < POOLS.playerBullets; i += 1) playerBullets.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0 });
  const enemyBullets = [];
  for (let i = 0; i < POOLS.enemyBullets; i += 1) enemyBullets.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0 });
  const particles = [];
  for (let i = 0; i < POOLS.particles; i += 1) particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#ffffff', spark: false });
  const pickups = [];
  for (let i = 0; i < POOLS.pickups; i += 1) pickups.push({ active: false, kind: PICKUP_GEM, x: 0, y: 0, vx: 0, vy: 0, life: 0 });
  const floaters = [];
  for (let i = 0; i < POOLS.floaters; i += 1) floaters.push({ active: false, x: 0, y: 0, text: '', life: 0, maxLife: 1, color: '#ffffff' });
  const stars = [];
  for (let i = 0; i < 90; i += 1) {
    stars.push({ x: random() * FIELD.width, y: random() * FIELD.height, size: 0.6 + random() * 1.7, phase: random() * TWO_PI, speed: 0.6 + random() * 2.2 });
  }
  const nebulas = [
    { x: FIELD.width * 0.2, y: FIELD.height * 0.3, r: 260, color: '#1b1440' },
    { x: FIELD.width * 0.82, y: FIELD.height * 0.72, r: 300, color: '#0e2a3a' },
    { x: FIELD.width * 0.55, y: FIELD.height * 0.12, r: 190, color: '#241a4d' },
  ];

  const state = {
    player, enemies, playerBullets, enemyBullets, particles, pickups, floaters, stars, nebulas,
    score: 0, combo: 0, comboTimer: 0, bestCombo: 0, wave: 0,
    phase: 'spawning', spawnQueue: [], spawnTimer: 0, breatherTimer: 0,
    kills: 0, shotsFired: 0, elapsed: 0, shake: 0, over: false,
  };

  function free(pool) {
    for (let i = 0; i < pool.length; i += 1) if (!pool[i].active) return pool[i];
    return null;
  }

  function activeEnemies() {
    let count = 0;
    for (const e of enemies) if (e.active) count += 1;
    return count;
  }

  function spawnExplosion(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const p = free(particles);
      if (p === null) return;
      const angle = random() * TWO_PI;
      const v = speed * (0.3 + random() * 0.7);
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * v;
      p.vy = Math.sin(angle) * v;
      p.maxLife = 0.35 + random() * 0.45;
      p.life = p.maxLife;
      p.size = 1.5 + random() * 2.5;
      p.color = color;
      p.spark = random() < 0.5;
    }
  }

  function addFloater(x, y, text, color) {
    const f = free(floaters);
    if (f === null) return;
    f.active = true;
    f.x = x;
    f.y = y;
    f.text = text;
    f.maxLife = 0.9;
    f.life = f.maxLife;
    f.color = color;
  }

  function dropPickup(x, y) {
    const roll = random();
    let kind = null;
    if (roll < PICKUP.repairChance) kind = PICKUP_REPAIR;
    else if (roll < PICKUP.repairChance + PICKUP.overchargeChance) kind = PICKUP_OVERCHARGE;
    else if (roll < PICKUP.repairChance + PICKUP.overchargeChance + PICKUP.gemChance) kind = PICKUP_GEM;
    if (kind === null) return;
    const p = free(pickups);
    if (p === null) return;
    p.active = true;
    p.kind = kind;
    p.x = x;
    p.y = y;
    const angle = random() * TWO_PI;
    p.vx = Math.cos(angle) * 40;
    p.vy = Math.sin(angle) * 40;
    p.life = PICKUP.lifeSeconds;
  }

  function startWave(n) {
    state.wave = n;
    const queue = [];
    for (let i = 0; i < WAVE.chasers(n); i += 1) queue.push(KIND_CHASER);
    for (let i = 0; i < WAVE.weavers(n); i += 1) queue.push(KIND_WEAVER);
    for (let i = 0; i < WAVE.snipers(n); i += 1) queue.push(KIND_SNIPER);
    for (let i = 0; i < WAVE.mines(n); i += 1) queue.push(KIND_MINE);
    for (let i = queue.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      const tmp = queue[i];
      queue[i] = queue[j];
      queue[j] = tmp;
    }
    state.spawnQueue = queue;
    state.phase = 'spawning';
    state.spawnTimer = 0.4;
  }

  function spawnEnemy(kind) {
    const e = free(enemies);
    if (e === null) return false;
    const spec = ENEMY[kind];
    // Spawn on a random arena edge, kept away from the skiff.
    let x = 0;
    let y = 0;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const edge = Math.floor(random() * 4);
      if (edge === 0) { x = random() * FIELD.width; y = 24; }
      else if (edge === 1) { x = random() * FIELD.width; y = FIELD.height - 24; }
      else if (edge === 2) { x = 24; y = random() * FIELD.height; }
      else { x = FIELD.width - 24; y = random() * FIELD.height; }
      if (dist2(x, y, player.x, player.y) > 240 * 240) break;
    }
    e.active = true;
    e.kind = kind;
    e.x = x;
    e.y = y;
    e.hp = spec.hp;
    e.radius = spec.radius;
    e.speed = spec.speed + spec.speedPerWave * (state.wave - 1);
    e.score = spec.score;
    e.t = random() * 10;
    e.fireTimer = range(random, 1.2, 2.4);
    e.angle = random() * TWO_PI;
    e.flash = 0;
    if (kind === KIND_MINE) {
      const drift = random() * TWO_PI;
      e.vx = Math.cos(drift) * spec.speed;
      e.vy = Math.sin(drift) * spec.speed;
    } else {
      e.vx = 0;
      e.vy = 0;
    }
    return true;
  }

  function firePlayerBullet() {
    const b = free(playerBullets);
    if (b === null) return;
    const nx = player.x + Math.cos(player.angle) * (PLAYER.radius + 6);
    const ny = player.y + Math.sin(player.angle) * (PLAYER.radius + 6);
    b.active = true;
    b.x = nx;
    b.y = ny;
    b.vx = Math.cos(player.angle) * PLAYER.bulletSpeed + player.vx * 0.35;
    b.vy = Math.sin(player.angle) * PLAYER.bulletSpeed + player.vy * 0.35;
    b.life = 1.1;
    state.shotsFired += 1;
  }

  function fireEnemyBullet(x, y, angle) {
    const b = free(enemyBullets);
    if (b === null) return;
    b.active = true;
    b.x = x;
    b.y = y;
    b.vx = Math.cos(angle) * ENEMY.sniper.bulletSpeed;
    b.vy = Math.sin(angle) * ENEMY.sniper.bulletSpeed;
    b.life = 4;
  }

  function multiplier() {
    return Math.max(1, Math.min(COMBO.max, state.combo));
  }

  function damagePlayer(events) {
    if (player.invulnerable > 0 || player.dashTimer > 0 || state.over) return events;
    player.hull -= 1;
    player.invulnerable = PLAYER.invulnerable;
    state.combo = 0;
    state.comboTimer = 0;
    state.shake = 1;
    spawnExplosion(player.x, player.y, '#ff5d7a', 22, 260);
    events |= EVENT_HIT;
    if (player.hull <= 0) {
      state.over = true;
      spawnExplosion(player.x, player.y, '#7df9ff', 60, 420);
      spawnExplosion(player.x, player.y, '#ffd94d', 30, 300);
      events |= EVENT_OVER;
    }
    return events;
  }

  function killEnemy(e, events, awardScore) {
    e.active = false;
    state.kills += 1;
    const color = e.kind === KIND_CHASER ? '#ff4fd8' : e.kind === KIND_WEAVER ? '#39e6a3' : e.kind === KIND_SNIPER ? '#ffb02e' : '#ff5346';
    spawnExplosion(e.x, e.y, color, e.kind === KIND_MINE ? 26 : 16, 240);
    if (awardScore) {
      state.combo = Math.min(COMBO.max, state.combo + 1);
      state.comboTimer = COMBO.window;
      if (state.combo > state.bestCombo) state.bestCombo = state.combo;
      const gained = e.score * multiplier();
      state.score += gained;
      addFloater(e.x, e.y, `+${gained}`, '#ffd94d');
      dropPickup(e.x, e.y);
    }
    events |= EVENT_KILL;
    return events;
  }

  function detonateMine(mine, events) {
    mine.active = false;
    spawnExplosion(mine.x, mine.y, '#ff5346', 30, 340);
    spawnExplosion(mine.x, mine.y, '#ffd94d', 14, 220);
    events |= EVENT_MINE_BLAST;
    if (!state.over && circleHit(mine.x, mine.y, ENEMY.mine.blastRadius, player.x, player.y, PLAYER.radius)) {
      events = damagePlayer(events);
    }
    for (const other of enemies) {
      if (other.active && other !== mine && circleHit(mine.x, mine.y, ENEMY.mine.chainRadius, other.x, other.y, other.radius)) {
        other.hp -= 2;
        other.flash = 0.08;
        if (other.hp <= 0) events = killEnemy(other, events, true);
      }
    }
    return events;
  }

  function reset() {
    player.x = FIELD.width / 2;
    player.y = FIELD.height / 2;
    player.vx = 0;
    player.vy = 0;
    player.angle = -Math.PI / 2;
    player.hull = MAX_HULL;
    player.fireTimer = 0;
    player.dashTimer = 0;
    player.dashCooldown = 0;
    player.invulnerable = 0;
    player.overcharge = 0;
    for (const e of enemies) e.active = false;
    for (const b of playerBullets) b.active = false;
    for (const b of enemyBullets) b.active = false;
    for (const p of particles) p.active = false;
    for (const p of pickups) p.active = false;
    for (const f of floaters) f.active = false;
    state.score = 0;
    state.combo = 0;
    state.comboTimer = 0;
    state.bestCombo = 0;
    state.kills = 0;
    state.shotsFired = 0;
    state.elapsed = 0;
    state.shake = 0;
    state.over = false;
    startWave(1);
  }

  /**
   * One fixed step. `control` carries the thrust vector (-1..1 each axis),
   * the aim point, whether fire is held, and whether dash was pressed.
   * With `harmless` set (the title screen's backdrop) drones drift and
   * spawn but nothing can hurt the skiff and nothing scores.
   */
  function step(dt, control, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 2.2);
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 0;
    }

    // --- the skiff ---
    player.angle = Math.atan2(control.aimY - player.y, control.aimX - player.x);
    if (player.dashCooldown > 0) player.dashCooldown = Math.max(0, player.dashCooldown - dt);
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.overcharge > 0) player.overcharge = Math.max(0, player.overcharge - dt);
    if (control.dash && player.dashCooldown <= 0 && !state.over) {
      let dx = control.mx;
      let dy = control.my;
      if (dx === 0 && dy === 0) {
        dx = Math.cos(player.angle);
        dy = Math.sin(player.angle);
      }
      const len = Math.hypot(dx, dy) || 1;
      player.dashX = (dx / len) * PLAYER.dashSpeed;
      player.dashY = (dy / len) * PLAYER.dashSpeed;
      player.dashTimer = PLAYER.dashTime;
      player.dashCooldown = PLAYER.dashCooldown;
      player.invulnerable = Math.max(player.invulnerable, PLAYER.dashTime + 0.05);
      events |= EVENT_DASH;
    }
    if (player.dashTimer > 0) {
      player.dashTimer -= dt;
      player.vx = player.dashX;
      player.vy = player.dashY;
      const trail = free(particles);
      if (trail !== null) {
        trail.active = true;
        trail.x = player.x;
        trail.y = player.y;
        trail.vx = 0;
        trail.vy = 0;
        trail.maxLife = 0.3;
        trail.life = 0.3;
        trail.size = 3;
        trail.color = '#7df9ff';
        trail.spark = false;
      }
    } else {
      const len = Math.hypot(control.mx, control.my);
      if (len > 0 && !state.over) {
        player.vx += (control.mx / len) * PLAYER.accel * dt;
        player.vy += (control.my / len) * PLAYER.accel * dt;
      }
      const drag = Math.max(0, 1 - PLAYER.drag * dt);
      player.vx *= drag;
      player.vy *= drag;
      const speed = Math.hypot(player.vx, player.vy);
      if (speed > PLAYER.maxSpeed) {
        player.vx = (player.vx / speed) * PLAYER.maxSpeed;
        player.vy = (player.vy / speed) * PLAYER.maxSpeed;
      }
    }
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    const margin = PLAYER.radius + 4;
    if (player.x < margin) { player.x = margin; player.vx = Math.max(0, player.vx); }
    if (player.x > FIELD.width - margin) { player.x = FIELD.width - margin; player.vx = Math.min(0, player.vx); }
    if (player.y < margin + 26) { player.y = margin + 26; player.vy = Math.max(0, player.vy); }
    if (player.y > FIELD.height - margin) { player.y = FIELD.height - margin; player.vy = Math.min(0, player.vy); }

    // --- firing ---
    player.fireTimer -= dt;
    if (control.firing && player.fireTimer <= 0 && !state.over && !harmless) {
      firePlayerBullet();
      player.fireTimer = player.overcharge > 0 ? PLAYER.overchargeFireInterval : PLAYER.fireInterval;
      events |= EVENT_SHOOT;
    }

    // --- waves ---
    if (state.phase === 'spawning' || state.phase === 'fighting') {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        if (state.spawnQueue.length > 0) {
          const kind = state.spawnQueue.shift();
          if (!harmless || activeEnemies() < 10) spawnEnemy(kind);
          state.spawnTimer += WAVE.spawnGap(state.wave);
        } else if (state.phase === 'spawning') {
          state.phase = 'fighting';
        }
      }
      if (state.phase === 'fighting' && state.spawnQueue.length === 0 && activeEnemies() === 0 && !harmless) {
        state.phase = 'breather';
        state.breatherTimer = WAVE.breather;
        events |= EVENT_WAVE_CLEAR;
      }
    } else if (state.phase === 'breather') {
      state.breatherTimer -= dt;
      if (state.breatherTimer <= 0) {
        startWave(state.wave + 1);
        events |= EVENT_WAVE_START;
      }
    }

    // --- drones ---
    for (const e of enemies) {
      if (!e.active) continue;
      e.t += dt;
      if (e.flash > 0) e.flash -= dt;
      const dx = player.x - e.x;
      const dy = player.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      if (e.kind === KIND_CHASER) {
        const steer = Math.min(1, 3.2 * dt);
        e.vx += ((dx / d) * e.speed - e.vx) * steer;
        e.vy += ((dy / d) * e.speed - e.vy) * steer;
        e.angle = Math.atan2(e.vy, e.vx);
      } else if (e.kind === KIND_WEAVER) {
        const px = -dy / d;
        const py = dx / d;
        const sway = Math.sin(e.t * 3.4) * 150;
        const steer = Math.min(1, 2.6 * dt);
        e.vx += (((dx / d) * e.speed + px * sway) - e.vx) * steer;
        e.vy += (((dy / d) * e.speed + py * sway) - e.vy) * steer;
        e.angle = Math.atan2(e.vy, e.vx);
      } else if (e.kind === KIND_SNIPER) {
        const keep = ENEMY.sniper.keepDistance;
        let mx = 0;
        let my = 0;
        if (d > keep) { mx = dx / d; my = dy / d; }
        else if (d < keep * 0.72) { mx = -dx / d; my = -dy / d; }
        else { mx = (-dy / d) * 0.6; my = (dx / d) * 0.6; }
        const steer = Math.min(1, 2.2 * dt);
        e.vx += (mx * e.speed - e.vx) * steer;
        e.vy += (my * e.speed - e.vy) * steer;
        e.angle = Math.atan2(dy, dx);
        e.fireTimer -= dt;
        if (e.fireTimer <= 0 && !harmless && !state.over && d < 560) {
          fireEnemyBullet(e.x + Math.cos(e.angle) * (e.radius + 4), e.y + Math.sin(e.angle) * (e.radius + 4), e.angle);
          e.fireTimer = ENEMY.sniper.fireInterval * (0.9 + random() * 0.25);
          events |= EVENT_ENEMY_SHOOT;
        }
      } else if (e.kind === KIND_MINE) {
        e.vx += Math.cos(e.t * 1.7) * 14 * dt;
        e.vy += Math.sin(e.t * 1.3) * 14 * dt;
        const ms = Math.hypot(e.vx, e.vy);
        if (ms > ENEMY.mine.speed * 1.6) {
          e.vx = (e.vx / ms) * ENEMY.mine.speed * 1.6;
          e.vy = (e.vy / ms) * ENEMY.mine.speed * 1.6;
        }
        e.angle = e.t * 0.8;
      }
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (e.x < e.radius) { e.x = e.radius; e.vx = Math.abs(e.vx); }
      if (e.x > FIELD.width - e.radius) { e.x = FIELD.width - e.radius; e.vx = -Math.abs(e.vx); }
      if (e.y < e.radius + 26) { e.y = e.radius + 26; e.vy = Math.abs(e.vy); }
      if (e.y > FIELD.height - e.radius) { e.y = FIELD.height - e.radius; e.vy = -Math.abs(e.vy); }
    }

    // --- player bullets vs drones ---
    for (const b of playerBullets) {
      if (!b.active) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) {
        b.active = false;
        continue;
      }
      for (const e of enemies) {
        if (!e.active) continue;
        if (!circleHit(b.x, b.y, PLAYER.bulletRadius, e.x, e.y, e.radius)) continue;
        b.active = false;
        e.hp -= 1;
        e.flash = 0.09;
        spawnExplosion(b.x, b.y, '#aefcff', 4, 120);
        if (e.hp <= 0) {
          if (e.kind === KIND_MINE) events = detonateMine(e, events);
          else events = killEnemy(e, events, !harmless);
        }
        break;
      }
    }

    // --- enemy bullets vs the skiff ---
    for (const b of enemyBullets) {
      if (!b.active) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) {
        b.active = false;
        continue;
      }
      if (!harmless && !state.over && circleHit(b.x, b.y, 5, player.x, player.y, PLAYER.radius - 2)) {
        b.active = false;
        events = damagePlayer(events);
      }
    }

    // --- drones touching the skiff ---
    if (!harmless && !state.over) {
      for (const e of enemies) {
        if (!e.active) continue;
        if (!circleHit(e.x, e.y, e.radius, player.x, player.y, PLAYER.radius - 2)) continue;
        if (e.kind === KIND_MINE) {
          events = detonateMine(e, events);
        } else if (player.invulnerable <= 0 && player.dashTimer <= 0) {
          events = killEnemy(e, events, false);
          events = damagePlayer(events);
        }
        if (state.over) break;
      }
    }

    // --- pickups ---
    for (const p of pickups) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      const d2 = dist2(p.x, p.y, player.x, player.y);
      if (d2 < PICKUP.magnetRadius * PICKUP.magnetRadius) {
        const d = Math.sqrt(d2) || 1;
        p.vx += ((player.x - p.x) / d) * PICKUP.magnetSpeed * dt * 3;
        p.vy += ((player.y - p.y) / d) * PICKUP.magnetSpeed * dt * 3;
      } else {
        p.vx *= Math.max(0, 1 - 1.5 * dt);
        p.vy *= Math.max(0, 1 - 1.5 * dt);
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (!harmless && !state.over && circleHit(p.x, p.y, 12, player.x, player.y, PLAYER.radius)) {
        p.active = false;
        if (p.kind === PICKUP_GEM) {
          const gained = PICKUP.gemScore * multiplier();
          state.score += gained;
          addFloater(p.x, p.y, `+${gained}`, '#ffd94d');
          events |= EVENT_PICKUP;
        } else if (p.kind === PICKUP_REPAIR) {
          player.hull = Math.min(MAX_HULL, player.hull + 1);
          addFloater(p.x, p.y, '+1 HULL', '#59ffa0');
          events |= EVENT_REPAIR;
        } else if (p.kind === PICKUP_OVERCHARGE) {
          player.overcharge = PICKUP.overchargeSeconds;
          addFloater(p.x, p.y, 'OVERCHARGE!', '#ffe95e');
          events |= EVENT_OVERCHARGE;
        }
      }
    }

    // --- particles and floating text ---
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.max(0, 1 - 2.4 * dt);
      p.vy *= Math.max(0, 1 - 2.4 * dt);
    }
    for (const f of floaters) {
      if (!f.active) continue;
      f.life -= dt;
      if (f.life <= 0) { f.active = false; continue; }
      f.y -= 34 * dt;
    }

    return events;
  }

  reset();
  return { state, reset, step, startWave, activeEnemies };
}
