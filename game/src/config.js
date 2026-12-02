// Starlight Salvage — every tuning number and colour in one place.
// The arena is a fixed 1280x480 logical field; the renderer scales it to
// the window, so no rule below depends on the screen size.

/** The arena the skiff flies in, in logical pixels. */
export const FIELD = { width: 1280, height: 480 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** Hull the skiff starts (and restarts) with; repair cells never exceed this. */
export const MAX_HULL = 3;

export const PLAYER = {
  radius: 15,
  accel: 2600,
  maxSpeed: 390,
  drag: 3.2,
  /** Seconds between shots, and the faster rate while overcharged. */
  fireInterval: 0.16,
  overchargeFireInterval: 0.06,
  bulletSpeed: 760,
  bulletRadius: 4,
  /** Dash: burst speed, how long it lasts, cooldown, and the brief shield it gives. */
  dashSpeed: 980,
  dashTime: 0.16,
  dashCooldown: 1.1,
  /** Seconds the skiff cannot be hit again after taking a hit. */
  invulnerable: 1.4,
};

export const ENEMY = {
  chaser: { hp: 2, speed: 165, speedPerWave: 9, radius: 15, score: 50 },
  weaver: { hp: 2, speed: 140, speedPerWave: 7, radius: 14, score: 75 },
  sniper: { hp: 3, speed: 115, speedPerWave: 6, radius: 16, score: 100, keepDistance: 330, fireInterval: 2.3, bulletSpeed: 310 },
  mine: { hp: 1, speed: 42, radius: 13, score: 25, blastRadius: 85, chainRadius: 110 },
};

/** How many of each drone a wave fields, by wave number. */
export const WAVE = {
  chasers: (n) => 3 + n,
  weavers: (n) => 1 + Math.floor(n / 2),
  snipers: (n) => (n >= 2 ? Math.floor(n / 2) : 0),
  mines: (n) => (n >= 3 ? Math.floor(n / 2) : 0),
  /** Seconds between spawns at the wave's start, shrinking as waves climb. */
  spawnGap: (n) => Math.max(0.32, 0.75 - n * 0.045),
  /** Seconds of calm between one wave's last kill and the next wave's horn. */
  breather: 2.6,
};

/** Kills chained inside this window raise the combo; the multiplier caps here. */
export const COMBO = { window: 3.0, max: 8 };

export const PICKUP = {
  gemScore: 25,
  overchargeSeconds: 8,
  /** Drop chances on a kill: repair cell, overcharge, scrap gem. */
  repairChance: 0.1,
  overchargeChance: 0.1,
  gemChance: 0.28,
  magnetRadius: 130,
  magnetSpeed: 320,
  lifeSeconds: 12,
};

/** Pool sizes: everything is allocated once, at boot, and reused. */
export const POOLS = { enemies: 48, playerBullets: 128, enemyBullets: 128, particles: 320, pickups: 40, floaters: 24 };

export const PALETTE = {
  backdrop: '#05060f',
  deep: '#0a0d24',
  nebulaA: '#1b1440',
  nebulaB: '#0e2a3a',
  arenaEdge: '#2de2ff',
  arenaEdgeDim: '#14425c',
  player: '#7df9ff',
  playerCore: '#eafcff',
  playerBullet: '#aefcff',
  enemyBullet: '#ff5d7a',
  chaser: '#ff4fd8',
  chaserCore: '#ffd7f6',
  weaver: '#39e6a3',
  weaverCore: '#d8fff0',
  sniper: '#ffb02e',
  sniperCore: '#fff3d6',
  mine: '#ff5346',
  mineCore: '#ffe1de',
  gem: '#ffd94d',
  repair: '#59ffa0',
  overcharge: '#ffe95e',
  text: '#eef6ff',
  muted: '#93a7c4',
  gold: '#ffd94d',
  danger: '#ff5d7a',
  panel: 'rgba(8, 14, 34, 0.88)',
  panelEdge: '#2de2ff',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'starlight-salvage.best';
