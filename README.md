# lantern-deep

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/wszc180/lantern-deep/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/wszc180/lantern-deep/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Lantern Deep** is a hand-lit dungeon maze game. You are the lantern keeper, descending through five themed depths — Ember Deep, Verdant Ruin, Frost Vault, Gilded Tomb and the Violet Void — each a seeded stone maze in the dark. Your lantern reveals the corridors around you, wall torches gutter, dust drifts through the light, and the parchment minimap charts everywhere you have been. Every step burns oil, so wrong turns are the real enemy.

Find the brass key, open the EXIT gate, and escape before the flame dies — while horned **wraiths** patrol the corridors and hunt you when you stray close (a touch spills 12% of your oil), **rune portals** fold the maze in half, **crates** pushed onto a pressure plate grind open an iron-gate shortcut, and **gems** collected in quick succession build a score combo up to x5. Every escape is graded against the depth's par clock with up to **three stars**. All art is drawn on canvas and all sound — footsteps, portal chimes, wraith whispers, a low dungeon drone — is synthesized with WebAudio: no assets, no network, runs offline from static files.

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

- **WASD / arrow keys** — walk (hold **Shift** to hurry, but it burns oil faster)
- **Click a corridor** — the keeper pathfinds there; glowing dots show the route
- **Push crates** by walking into them; weight the rune plate to open the iron gate (+200)
- **Rune portals** teleport you to their twin — a shortcut or a trap for the unwary
- **R** — restart the depth · **Enter / click** — start, next depth, retry
- Oil drains per step; oil flasks refill 35%, spike traps spill 16%, wraiths spill 12%
- Gems pay 100 × combo; escaping pays for speed, leftover oil and a full gem set
- Beat par, keep your oil, gather the gems: three stars is the keeper's mark
