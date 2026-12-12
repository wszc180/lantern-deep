# lantern-deep

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/wszc180/lantern-deep/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/wszc180/lantern-deep/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Lantern Deep is a maze game about a lantern that remembers your light. You are the keeper of a drowned archive, walking seeded mazes in the dark: your lantern reveals the corridors around you, the minimap fills in everywhere you have been, and every step burns oil. Find the brass key, dodge the spike traps, gather gems to pay for your detours, and reach the glowing EXIT portal before the flame dies. Five hand-tuned depths (then endless deeper ones), click-to-pathfind or WASD movement, synthesized sound, no assets and no network.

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

- **WASD / arrow keys** — walk (Shift hurries, but burns oil faster)
- **Click a corridor** — the keeper pathfinds there, dots show the route
- **R** — restart the level · **Enter** — start / next level / retry
- Oil drains as you walk, so a wrong turn costs you; oil flasks refill 35%, spike traps spill 18%, gems are worth 100 points each, and escaping pays for speed and leftover oil.
