# DUSTLINE GP — Ember Canyon Grand Prix

[![Competition](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Rank](https://make.fun/badge/best-racing-game-20261202-2000/ahmadzul/dustline-gp/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Reward](https://make.fun/badge/best-racing-game-20261202-2000/ahmadzul/dustline-gp/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

An original pseudo-3D arcade racer in a sunset canyon, built for the
[make.fun best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000).
Eight cars, three laps of Serpent's Pass — a circuit with a named story:
the Sunrise Sweep, the Widow's Hairpin, the Twin Fangs, a climb up the
mesas and the Coyote Drop back down. Brake early for the hairpin, drift
to charge your boost, burn it on the Ember Straight.

## Play

Open `game/index.html` from any static server (or run `node serve.ts`
and visit localhost:8080). No network, no build step, no assets to load:
every line of the game is a file in `game/`.

- **↑ / W** accelerate · **↓ / S** brake · **← → / A D** steer
- **SPACE** drift (hold it through a corner, release for a boost burst)
- **SHIFT** burn boost · **P** pause · **M** mute
- Near misses and clean drifts refill the boost meter.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  the output directory and writes `dossier.json` with the kit library.
- `game/index.html` — the page; everything visual is drawn on its canvas.
- `game/src/` — one job per file: `track.js` builds Serpent's Pass,
  `cars.js` holds the field and the rival AI, `physics.js` moves the
  player's car, `render.js` draws the world and the HUD, `effects.js`
  runs dust and sparks, `audio.js` synthesises engine, skid and chimes,
  `shots.js` stages the screenshot scenes, `main.js` directs the race.
- `screenshots/` — renders of the game itself: grid, chase, drift, results.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

## License

MIT — see `LICENSE`.
