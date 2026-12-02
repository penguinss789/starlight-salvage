# Starlight Salvage

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/penguinss789/starlight-salvage/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/penguinss789/starlight-salvage/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

A neon arena wave shooter for the make.fun **best-arcade-game** bounty.
Pilot a salvage skiff through escalating waves of rogue drones, chain kills
into a combo multiplier up to x8, and grab repair cells, overcharges and
scrap gems to stay alive one wave longer.

## How to play

Serve the game and open it in a desktop browser — no build step, no network:

```sh
node serve.ts
# open http://localhost:8080
```

- **WASD / arrow keys** — fly the skiff
- **Mouse** — aim
- **Hold click / Space** — fire
- **Shift** — dash (brief shield, ~1.1 s cooldown)
- **P** — pause · **M** — mute · **R** — restart after game over

## The drones

- **Chaser** — homes in on the skiff, faster every wave.
- **Weaver** — closes in on a sine drift, hard to lead.
- **Sniper** — keeps its distance and fires aimed shots.
- **Mine** — drifts and detonates; its blast chains into nearby drones.

Kills inside a 3-second window raise the combo (up to x8) and multiply every
score gain. Clearing a wave earns a breather before the horn sounds for the
next, harder one.

## What's inside

- `game/` — the playable game as static files: `index.html`, `style.css` and
  the ES modules under `game/src/` (config, seeded RNG, input, synthesised
  WebAudio sound, world rules, canvas renderer, deterministic screenshot
  scenes). All art is drawn on canvas, all sound is synthesised, system
  fonts only — zero network requests.
- `screenshots/` — three real renders of the game's own code at 1280x480:
  title, mid-wave play, game over. They are staged deterministically with
  `?shot=start|play|end&seed=1` (see `shots.json`).
- `main.ts` — the Node 22 hand-in program: copies `game/` and `screenshots/`
  to the output directory and writes `dossier.json`.
- `vendor/makefun-game.ts` — the kit's dossier library, copied unchanged.

## License

MIT — see [LICENSE](LICENSE).
