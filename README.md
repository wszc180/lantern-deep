# lantern-deep

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/wszc180/lantern-deep/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/wszc180/lantern-deep/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Lantern Deep** is a first-person 3D dungeon maze game (Three.js, vendored). You are the lantern keeper, descending through five themed depths — Ember Deep, Verdant Ruin, Frost Vault, Gilded Tomb and the Violet Void — each a seeded stone maze in the dark. Your lantern swings in your hand and lights the brick corridors, wall torches gutter with real point lights, dust drifts through the fog, and the parchment minimap charts everywhere you have been. Every step burns oil, so wrong turns are the real enemy.

Find the brass key, open the EXIT gate, and escape before the flame dies — while horned **wraiths** patrol the corridors in 3D and hunt you when you stray close (a touch spills 12% of your oil) and **gems** and oil flasks float glowing in the dark. Every escape is graded against the depth's par clock with up to **three stars**. Every texture is painted on canvas at runtime and all sound — footsteps, gem chimes, wraith whispers, a low dungeon drone — is synthesized with WebAudio: no assets, no network, runs offline from static files.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or hand it in the make.fun way:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## How to play

- **WASD** — walk · **Mouse** — look (click to capture the pointer) · **←/→** — turn
- Hold **Shift** to hurry, but it burns oil faster
- **R** — restart the depth · **Enter / click** — start, next depth, retry
- Oil drains as you walk; oil flasks refill 35%, a wraith's touch spills 12%
- Gems pay 100 each; escaping pays for speed, leftover oil and a full gem set
- Beat par, keep your oil, gather the gems: three stars is the keeper's mark
