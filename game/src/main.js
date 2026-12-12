// Lantern Deep — game state and rules.
// You are the lantern keeper. Cross five themed depths: find the brass
// key, open the exit gate, and escape before your oil burns out.
// Wraiths patrol the corridors and spill your oil on contact; rune
// portals fold the maze in half; crates pushed onto a pressure plate
// grind open an iron shortcut gate; gems collected in quick succession
// build a score combo; every escape is graded with up to three stars.
// Walk with WASD/arrows (hold Shift to hurry) or click a corridor and
// the keeper pathfinds there. Oil drains per step: wrong turns, traps
// and wraiths are the real enemies. Every maze is seeded, so the same
// seed always deals the same depth.

import { generateMaze, mulberry32, pathTo, farthestCell, scatter, flood, DIRS } from './maze.js';
import { render, formatTime } from './render.js';
import { ensureAudio, sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');
const baseSeed = Number(params.get('seed') || 7);

let W = 1280;
let H = 800;
function resize() {
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = W;
  canvas.height = H;
}
window.addEventListener('resize', resize);
resize();

// Five depths, five moods. `par` is the star-challenge clock.
const LEVELS = [
  { name: 'Ember Deep', cols: 15, rows: 11, gems: 7, oils: 3, traps: 3, wraiths: 2, par: 105 },
  { cols: 19, rows: 13, gems: 9, oils: 3, traps: 5, wraiths: 3, par: 150, name: 'Verdant Ruin' },
  { cols: 23, rows: 15, gems: 11, oils: 4, traps: 7, wraiths: 4, par: 200, name: 'Frost Vault' },
  { cols: 27, rows: 17, gems: 13, oils: 4, traps: 9, wraiths: 5, par: 260, name: 'Gilded Tomb' },
  { cols: 31, rows: 19, gems: 15, oils: 5, traps: 12, wraiths: 6, par: 330, name: 'The Violet Void' },
];

let state = null;
let lastLay = null;
const keys = new Set();

function levelConfig(level) {
  if (level <= LEVELS.length) return LEVELS[level - 1];
  const extra = level - LEVELS.length;
  return {
    name: `Void Deep ${extra + 1}`, cols: 31 + extra * 2, rows: 19 + extra,
    gems: 15 + extra, oils: 5, traps: 12 + extra * 2, wraiths: 6 + extra, par: 330 + extra * 40,
  };
}

const keyOf = (x, y) => `${x},${y}`;

function newLevel(level, keepScore) {
  const cfg = levelConfig(level);
  const seed = baseSeed * 1000 + level * 131;
  const maze = generateMaze(cfg.cols, cfg.rows, seed);
  const rand = mulberry32(seed ^ 0x9e3779b9);
  const start = { x: 0, y: cfg.rows - 1 };
  const exit = farthestCell(maze, start).cell;
  const keyInfo = farthestCell(maze, exit);
  const keyPos = (keyInfo.cell.x === start.x && keyInfo.cell.y === start.y)
    ? scatter(maze, rand, 1, start, 8)[0]
    : keyInfo.cell;

  const taken = new Set([keyOf(start.x, start.y), keyOf(exit.x, exit.y), keyOf(keyPos.x, keyPos.y)]);
  const place = (count, minDist) => scatter(maze, rand, count + 10, start, minDist)
    .filter((p) => !taken.has(keyOf(p.x, p.y)))
    .slice(0, count)
    .map((p) => { taken.add(keyOf(p.x, p.y)); return p; });

  const gems = place(cfg.gems, 4);
  const oils = place(cfg.oils, 5);
  const traps = place(cfg.traps, 5);
  const portals = place(2, Math.floor(cfg.cols * 0.55));
  const torches = place(Math.floor(cfg.cols * 0.55), 3);

  // Iron shortcut gate + pressure plate + crates. The gate cell is only
  // chosen where the key and exit stay reachable with it shut, so the
  // mechanism is always a shortcut, never a soft-lock.
  const gatePick = pickGate(maze, start, keyPos, exit, taken, rand);
  const crates = [];
  let plate = null;
  let gateCell = null;
  if (gatePick) {
    gateCell = gatePick.gate;
    plate = gatePick.plate;
    taken.add(keyOf(gateCell.x, gateCell.y));
    taken.add(keyOf(plate.x, plate.y));
    for (const c of gatePick.crates) { crates.push(c); taken.add(keyOf(c.x, c.y)); }
  }

  const wraithSpawns = place(cfg.wraiths, 9);
  const wraiths = wraithSpawns.map((s, i) => ({
    x: s.x, y: s.y, gx: s.x, gy: s.y, tx: s.x, ty: s.y, moveT: 1,
    path: null, wait: 0.4 + i * 0.35, seed: seed + i * 977, faceX: -1,
  }));

  state = {
    level, cfg, maze, exit, keyPos, start,
    theme: (level - 1) % 5,
    player: {
      x: start.x, y: start.y, gx: start.x, gy: start.y, tx: start.x, ty: start.y,
      moveT: 1, faceX: 1, faceY: 0, moving: false, walkPhase: 0,
    },
    explored: new Set(),
    gems, oils, traps, portals, torches, crates, plate, gateCell,
    gateOpen: false, platePressed: false,
    wraiths,
    gemsGot: 0, gemsTotal: cfg.gems,
    hasKey: false,
    oil: 100, time: 0, steps: 0,
    score: keepScore ? state.score : 0,
    combo: 0, comboTimer: 0, bestCombo: 0,
    phase: 'play', stars: 0, winStats: null,
    message: `Depth ${level} — ${cfg.name}. Find the brass key, then the EXIT. Mind the wraiths!`,
    messageUntil: performance.now() + 6500,
    path: null, particles: [], floaters: [],
    trapCooldown: 0, portalCooldown: 0, invulnUntil: 0, shake: 0, hitFlash: 0,
    rand: mulberry32(seed ^ 0x51ab3),
  };
  revealAround(start.x, start.y);
  announce(`Depth ${level}, ${cfg.name}. Find the brass key, then reach the exit before your oil runs out.`);
  return state;
}

// Find a gate/plate/crate arrangement that is a true shortcut.
function pickGate(maze, start, keyPos, exit, taken, rand) {
  const reachable = (blockedCell) => {
    const blocked = (x, y) => x === blockedCell.x && y === blockedCell.y;
    return pathTo(maze, start, keyPos, blocked) && pathTo(maze, keyPos, exit, blocked);
  };
  const { dist, key } = flood(maze, start);
  const candidates = maze.cells
    .filter((c) => !taken.has(keyOf(c.x, c.y)))
    .filter((c) => (dist.get(key(c.x, c.y)) ?? 0) >= 6)
    .map((c) => ({ x: c.x, y: c.y, r: rand() }))
    .sort((a, b) => a.r - b.r)
    .slice(0, 40);
  for (const gate of candidates) {
    if (!reachable(gate)) continue;
    // Plate + a crate near it, both on the start side, clear of the gate.
    const near = scatter(maze, rand, 14, gate, 3)
      .filter((p) => !taken.has(keyOf(p.x, p.y)) && !(p.x === gate.x && p.y === gate.y))
      .filter((p) => (dist.get(key(p.x, p.y)) ?? 99) < (dist.get(key(gate.x, gate.y)) ?? 0));
    if (near.length < 3) continue;
    const plate = near[0];
    const crateSpots = near.slice(1)
      .filter((p) => Math.abs(p.x - plate.x) + Math.abs(p.y - plate.y) >= 2)
      .filter((p) => {
        const blocked = (x, y) => (x === gate.x && y === gate.y) || (x === p.x && y === p.y);
        return pathTo(maze, start, keyPos, blocked) && pathTo(maze, keyPos, exit, blocked);
      });
    if (crateSpots.length < 1) continue;
    const crates = crateSpots.slice(0, 2).map((p) => ({ x: p.x, y: p.y, gx: p.x, gy: p.y, tx: p.x, ty: p.y, moveT: 1 }));
    return { gate: { x: gate.x, y: gate.y }, plate, crates };
  }
  return null;
}

function announce(msg) { if (statusEl) statusEl.textContent = msg; }

function revealAround(cx, cy) {
  const { maze } = state;
  for (let y = Math.max(0, cy - 3); y <= Math.min(maze.rows - 1, cy + 3); y++) {
    for (let x = Math.max(0, cx - 3); x <= Math.min(maze.cols - 1, cx + 3); x++) {
      if (Math.hypot(x - cx, y - cy) <= 3.45) state.explored.add(y * maze.cols + x);
    }
  }
}

function burst(cellX, cellY, color, count, spread) {
  if (!lastLay) return;
  const px = lastLay.ox + (cellX + 0.5) * lastLay.cell;
  const py = lastLay.oy + (cellY + 0.5) * lastLay.cell;
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = (0.5 + Math.random() * 2.4) * (spread || 1);
    state.particles.push({
      x: px, y: py, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.8,
      r: 1.6 + Math.random() * 3.2, life: 1, color, grav: 0.035,
    });
  }
}

function floater(cellX, cellY, text, color) {
  state.floaters.push({ x: cellX, y: cellY, text, color, life: 1 });
}

function say(msg, seconds) {
  state.message = msg;
  state.messageUntil = performance.now() + (seconds || 4) * 1000;
  announce(msg);
}

function crateAt(x, y) { return state.crates.find((c) => c.gx === x && c.gy === y); }
function isGateShut(x, y) {
  return state.gateCell && !state.gateOpen && state.gateCell.x === x && state.gateCell.y === y;
}
function blockedForPath(x, y) {
  if (x === state.exit.x && y === state.exit.y && !state.hasKey) return true;
  if (isGateShut(x, y)) return true;
  if (crateAt(x, y)) return true;
  return false;
}

// Can the keeper step from cell `from` in direction `dir`? Handles the
// locked exit, the shut iron gate and pushing crates.
function tryStep(from, dir) {
  const cell = state.maze.at(from.x, from.y);
  if (!cell || cell.walls[dir.wall]) return false;
  const nx = from.x + dir.x;
  const ny = from.y + dir.y;
  if (nx === state.exit.x && ny === state.exit.y && !state.hasKey) {
    say('The exit gate is locked. Find the brass key first!', 3);
    sfx.locked();
    return false;
  }
  if (isGateShut(nx, ny)) {
    say('An iron gate bars the shortcut. Weight the rune plate to open it.', 3.5);
    sfx.locked();
    return false;
  }
  const crate = crateAt(nx, ny);
  if (crate) {
    const bx = nx + dir.x;
    const by = ny + dir.y;
    const crateCell = state.maze.at(nx, ny);
    const beyondOk = crateCell && !crateCell.walls[dir.wall]
      && !crateAt(bx, by) && !isGateShut(bx, by)
      && !(bx === state.exit.x && by === state.exit.y)
      && !(bx === state.keyPos.x && by === state.keyPos.y && !state.hasKey)
      && !state.portals.some((p) => p.x === bx && p.y === by);
    if (!beyondOk) { sfx.bump(); return false; }
    crate.fx = nx; crate.fy = ny;
    crate.gx = bx; crate.gy = by; crate.tx = bx; crate.ty = by; crate.moveT = 0;
    sfx.push();
    burst(nx, ny, '#c9a06a', 8, 0.6);
  }
  return true;
}

function startStep(dir) {
  const p = state.player;
  const from = { x: p.gx, y: p.gy };
  p.faceX = dir.x; p.faceY = dir.y;
  if (!tryStep(from, dir)) return false;
  p.tx = from.x + dir.x;
  p.ty = from.y + dir.y;
  p.moveT = 0;
  p.moving = true;
  state.steps += 1;
  const running = keys.has('shift');
  burnOil(running ? 0.85 : 0.58);
  sfx.step(running);
  return true;
}

function onArrive(cell) {
  revealAround(cell.x, cell.y);
  const now = performance.now();

  const gemIdx = state.gems.findIndex((g) => g.x === cell.x && g.y === cell.y);
  if (gemIdx >= 0) {
    state.gems.splice(gemIdx, 1);
    state.gemsGot += 1;
    state.combo = state.comboTimer > 0 ? Math.min(5, state.combo + 1) : 1;
    state.comboTimer = 6;
    state.bestCombo = Math.max(state.bestCombo, state.combo);
    const pts = 100 * state.combo;
    state.score += pts;
    burst(cell.x, cell.y, '#5ee7ff', 18);
    floater(cell.x, cell.y, state.combo > 1 ? `+${pts}  COMBO x${state.combo}` : `+${pts}`, '#8ff1ff');
    say(state.combo > 1
      ? `Gem ${state.gemsGot}/${state.gemsTotal} — combo x${state.combo}! Keep the chain alive.`
      : `Gem ${state.gemsGot}/${state.gemsTotal} — +${pts} pts. Chain gems for combo points!`, 2.6);
    sfx.gem(state.combo);
  }
  const oilIdx = state.oils.findIndex((o) => o.x === cell.x && o.y === cell.y);
  if (oilIdx >= 0) {
    state.oils.splice(oilIdx, 1);
    state.oil = Math.min(100, state.oil + 35);
    burst(cell.x, cell.y, '#ffb454', 16);
    floater(cell.x, cell.y, '+35% OIL', '#ffcf8a');
    say('Oil flask — the flame steadies, +35% oil.', 2.6);
    sfx.oil();
  }
  if (!state.hasKey && cell.x === state.keyPos.x && cell.y === state.keyPos.y) {
    state.hasKey = true;
    state.score += 150;
    burst(cell.x, cell.y, '#ffd166', 30, 1.3);
    floater(cell.x, cell.y, 'BRASS KEY +150', '#ffd166');
    say('Brass key found! The EXIT gate will open now — go, before the oil dies!', 4.5);
    sfx.key();
  }
  if (state.traps.some((t) => t.x === cell.x && t.y === cell.y) && now > state.trapCooldown) {
    state.trapCooldown = now + 2500;
    state.oil = Math.max(0, state.oil - 16);
    state.shake = Math.max(state.shake, 7);
    state.hitFlash = 1;
    burst(cell.x, cell.y, '#ff5d73', 18);
    floater(cell.x, cell.y, '-16% OIL', '#ff8fa0');
    say('Spike trap! Oil spills across the stones — −16%.', 3);
    sfx.trap();
    checkOilDeath();
  }
  // Rune portals fold the maze: step in one, out the other.
  const portalIdx = state.portals.findIndex((p) => p.x === cell.x && p.y === cell.y);
  if (portalIdx >= 0 && state.portals.length === 2 && now > state.portalCooldown) {
    const other = state.portals[1 - portalIdx];
    burst(cell.x, cell.y, '#c792ff', 26, 1.2);
    const p = state.player;
    p.x = other.x; p.y = other.y; p.gx = other.x; p.gy = other.y; p.tx = other.x; p.ty = other.y;
    state.portalCooldown = now + 1600;
    state.path = null;
    revealAround(other.x, other.y);
    burst(other.x, other.y, '#c792ff', 26, 1.2);
    floater(other.x, other.y, 'PORTAL!', '#d9b3ff');
    say('The rune portal folds the deep — you step out elsewhere.', 3);
    sfx.portal();
  }
  updatePlate();
  if (cell.x === state.exit.x && cell.y === state.exit.y && state.hasKey) winLevel();
}

function updatePlate() {
  if (!state.plate || state.gateOpen) return;
  const weighted = crateAt(state.plate.x, state.plate.y)
    || (state.player.gx === state.plate.x && state.player.gy === state.plate.y);
  if (weighted && !state.platePressed) {
    state.platePressed = true;
    sfx.plate();
    if (crateAt(state.plate.x, state.plate.y)) {
      state.gateOpen = true;
      state.score += 200;
      burst(state.gateCell.x, state.gateCell.y, '#ffd166', 24);
      floater(state.plate.x, state.plate.y, 'GATE OPEN +200', '#ffd166');
      say('The crate weights the rune plate — the iron gate grinds open! +200', 4);
      sfx.gate();
    } else {
      say('The rune plate sinks under your boots… a crate would hold it down.', 3.5);
    }
  } else if (!weighted) {
    state.platePressed = false;
  }
}

function winLevel() {
  const par = state.cfg.par;
  const timeBonus = Math.max(0, Math.round((par - state.time) * 4));
  const oilBonus = Math.floor(state.oil) * 3;
  const gemBonus = state.gemsGot === state.gemsTotal ? 400 : 0;
  state.score += 300 + timeBonus + oilBonus + gemBonus;
  let stars = 1;
  if (state.time <= par || state.oil >= 35) stars += 1;
  if (state.gemsGot >= Math.ceil(state.gemsTotal * 0.7) && state.time <= par * 1.25) stars += 1;
  state.stars = stars;
  state.winStats = {
    time: state.time, oil: Math.floor(state.oil), gems: state.gemsGot,
    gemsTotal: state.gemsTotal, combo: state.bestCombo, par,
    timeBonus, oilBonus, gemBonus, score: state.score,
  };
  state.phase = 'win';
  burst(state.exit.x, state.exit.y, '#52ffa8', 46, 1.5);
  burst(state.exit.x, state.exit.y, '#ffd166', 30, 1.1);
  sfx.win();
  [0, 1, 2].slice(0, stars).forEach((i) => setTimeout(() => sfx.star(i), 350 + i * 300));
  announce(`You escaped depth ${state.level} in ${formatTime(state.time)} with ${stars} stars. Score ${state.score}.`);
}

function burnOil(amount) {
  state.oil -= amount;
  checkOilDeath();
}
function checkOilDeath() {
  if (state.oil <= 0 && state.phase === 'play') {
    state.oil = 0;
    state.phase = 'lose';
    sfx.lose();
    announce('The flame died. Press Enter to relight and retry.');
  }
}

// Wraiths patrol between far corners; near the keeper they hunt.
function updateWraiths(dt) {
  const p = state.player;
  for (const w of state.wraiths) {
    if (w.moveT < 1) {
      w.moveT = Math.min(1, w.moveT + dt / 0.42);
      const t = w.moveT;
      w.x = w.gx + (w.tx - w.gx) * t;
      w.y = w.gy + (w.ty - w.gy) * t;
      if (w.moveT >= 1) { w.gx = w.tx; w.gy = w.ty; w.x = w.gx; w.y = w.gy; }
    } else {
      w.wait -= dt;
      if (w.wait <= 0) {
        w.wait = 0.12;
        const hunting = Math.hypot(w.gx - p.gx, w.gy - p.gy) <= 4.5;
        let path = null;
        if (hunting) path = pathTo(state.maze, { x: w.gx, y: w.gy }, { x: p.gx, y: p.gy }, blockedForPath);
        if (!path || path.length < 2) {
          if (!w.path || w.path.length < 2) {
            const rand = mulberry32(w.seed + Math.floor(state.time * 7) + w.gx * 31 + w.gy * 17);
            const goals = scatter(state.maze, rand, 6, { x: w.gx, y: w.gy }, 7)
              .filter((g) => !blockedForPath(g.x, g.y));
            for (const g of goals) {
              w.path = pathTo(state.maze, { x: w.gx, y: w.gy }, g, blockedForPath);
              if (w.path && w.path.length > 2) break;
            }
          }
          path = w.path;
        } else {
          w.path = null;
        }
        if (path && path.length > 1) {
          const next = path[1];
          if (!blockedForPath(next.x, next.y)) {
            w.tx = next.x; w.ty = next.y; w.moveT = 0;
            w.faceX = Math.sign(next.x - w.gx) || w.faceX;
            if (w.path) w.path.shift();
          } else if (w.path) w.path = null;
        }
      }
    }
    // Contact: the wraith drinks your light.
    const now = performance.now();
    if (state.phase === 'play' && now > state.invulnUntil
      && Math.hypot(w.x - p.x, w.y - p.y) < 0.55) {
      state.invulnUntil = now + 2200;
      state.oil = Math.max(0, state.oil - 12);
      state.combo = 0; state.comboTimer = 0;
      state.shake = Math.max(state.shake, 10);
      state.hitFlash = 1;
      burst(p.gx, p.gy, '#b388ff', 24, 1.2);
      floater(p.gx, p.gy, 'WRAITH! -12% OIL', '#cdb0ff');
      say('A wraith claws at your lantern — oil spills, −12%! Keep your distance.', 3.5);
      sfx.monster();
      sfx.hurt();
      // Knock the keeper back a corridor if there is room.
      const back = DIRS.find((d) => d.x === -p.faceX && d.y === -p.faceY);
      if (back && !p.moving) startStep(back);
      checkOilDeath();
    }
  }
}

function updatePlayer(dt) {
  const p = state.player;
  if (p.moving) {
    const stepTime = keys.has('shift') ? 0.105 : 0.155;
    p.moveT = Math.min(1, p.moveT + dt / stepTime);
    const t = p.moveT;
    const ease = t * t * (3 - 2 * t);
    p.x = p.gx + (p.tx - p.gx) * ease;
    p.y = p.gy + (p.ty - p.gy) * ease;
    p.walkPhase += dt * (keys.has('shift') ? 15 : 11);
    if (p.moveT >= 1) {
      p.gx = p.tx; p.gy = p.ty; p.x = p.gx; p.y = p.gy; p.moving = false;
      onArrive({ x: p.gx, y: p.gy });
    }
    return;
  }
  let want = null;
  if (keys.has('left')) want = DIRS[1];
  else if (keys.has('right')) want = DIRS[0];
  else if (keys.has('up')) want = DIRS[3];
  else if (keys.has('down')) want = DIRS[2];
  if (want) {
    state.path = null;
    startStep(want);
  } else if (state.path && state.path.length > 1) {
    const next = state.path[1];
    if (next.x === p.gx && next.y === p.gy) { state.path.shift(); return; }
    const dir = DIRS.find((d) => d.x === Math.sign(next.x - p.gx) && d.y === Math.sign(next.y - p.gy)
      && Math.abs(next.x - p.gx) + Math.abs(next.y - p.gy) === 1);
    if (!dir || !startStep(dir)) {
      // Route went stale (crate, gate, portal): replan or give up.
      const goal = state.path[state.path.length - 1];
      state.path = pathTo(state.maze, { x: p.gx, y: p.gy }, goal, blockedForPath);
      if (state.path && state.path.length <= 1) state.path = null;
    } else {
      state.path.shift();
    }
  }
}

function clickToMove(clientX, clientY) {
  if (!lastLay || state.phase !== 'play') return;
  const cx = Math.floor((clientX - lastLay.ox) / lastLay.cell);
  const cy = Math.floor((clientY - lastLay.oy) / lastLay.cell);
  if (cx < 0 || cy < 0 || cx >= state.maze.cols || cy >= state.maze.rows) return;
  const from = { x: state.player.gx, y: state.player.gy };
  const path = pathTo(state.maze, from, { x: cx, y: cy }, blockedForPath);
  if (path && path.length > 1) {
    state.path = path;
    say(`Path marked — ${path.length - 1} corridors to walk.`, 2);
  } else if (cx === state.exit.x && cy === state.exit.y && !state.hasKey) {
    say('Locked. The brass key opens that gate.', 3);
    sfx.locked();
  } else if (isGateShut(cx, cy)) {
    say('Iron gate — weight the rune plate with a crate to open it.', 3.5);
    sfx.locked();
  }
}

function advance() {
  ensureAudio();
  if (state.phase === 'title') { state.phase = 'play'; sfx.level(); }
  else if (state.phase === 'win') { newLevel(state.level + 1, true); sfx.level(); }
  else if (state.phase === 'lose') { newLevel(state.level, false); sfx.level(); }
}

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  ensureAudio();
  if (k === 'arrowleft' || k === 'a') keys.add('left');
  else if (k === 'arrowright' || k === 'd') keys.add('right');
  else if (k === 'arrowup' || k === 'w') keys.add('up');
  else if (k === 'arrowdown' || k === 's') keys.add('down');
  else if (k === 'shift') keys.add('shift');
  else if (k === 'enter' || k === ' ') advance();
  else if (k === 'r' && state.phase === 'play') newLevel(state.level, false);
  else if (k === 'n' && state.phase === 'win') advance();
  if (k.startsWith('arrow') || k === ' ') e.preventDefault();
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'arrowleft' || k === 'a') keys.delete('left');
  else if (k === 'arrowright' || k === 'd') keys.delete('right');
  else if (k === 'arrowup' || k === 'w') keys.delete('up');
  else if (k === 'arrowdown' || k === 's') keys.delete('down');
  else if (k === 'shift') keys.delete('shift');
});
canvas.addEventListener('pointerdown', (e) => {
  ensureAudio();
  if (state.phase !== 'play') { advance(); return; }
  clickToMove(e.clientX, e.clientY);
});

// Screenshot staging: ?shot=cover|map|win renders a seeded run in
// progress, so the maker's screenshots show the real game mid-exploration
// — wraiths closing in, portal lit, combo burning.
function stageShot(mode) {
  newLevel(mode === 'map' ? 3 : 1, false);
  const from = { x: state.player.gx, y: state.player.gy };
  const toKey = pathTo(state.maze, from, state.keyPos) || [];
  const walk = (path, upto) => {
    for (const cell of path.slice(0, upto)) {
      state.player.x = cell.x; state.player.y = cell.y;
      state.player.gx = cell.x; state.player.gy = cell.y;
      state.player.tx = cell.x; state.player.ty = cell.y;
      revealAround(cell.x, cell.y);
      state.steps += 1;
    }
  };
  if (mode === 'cover' || mode === 'play') {
    walk(toKey, Math.floor(toKey.length * 0.58));
    state.time = 64; state.oil = 66; state.score = 650; state.gemsGot = 3;
    state.combo = 3; state.comboTimer = 4.2; state.bestCombo = 3;
    state.gems = state.gems.slice(3);
    state.path = pathTo(state.maze, { x: state.player.gx, y: state.player.gy }, state.keyPos);
    // A wraith drifts into the lantern light behind the keeper.
    const behind = toKey[Math.max(0, Math.floor(toKey.length * 0.58) - 4)];
    if (behind && state.wraiths[0]) {
      Object.assign(state.wraiths[0], { x: behind.x, y: behind.y, gx: behind.x, gy: behind.y, tx: behind.x, ty: behind.y, moveT: 1 });
      revealAround(behind.x, behind.y);
    }
    state.message = 'The brass key glints ahead — combo x3, oil 66%. A wraith is close…';
    state.messageUntil = performance.now() + 60000;
  } else if (mode === 'map') {
    walk(toKey, toKey.length);
    state.hasKey = true;
    const toExit = pathTo(state.maze, state.keyPos, state.exit) || [];
    walk(toExit, Math.floor(toExit.length * 0.52));
    state.time = 141; state.oil = 47; state.score = 1240; state.gemsGot = 7;
    state.combo = 2; state.comboTimer = 3.4; state.bestCombo = 4;
    state.gems = state.gems.slice(4);
    state.path = pathTo(state.maze, { x: state.player.gx, y: state.player.gy }, state.exit);
    for (const p of state.portals) revealAround(p.x, p.y);
    state.message = 'Key in hand — the EXIT portal burns on your map. Frost Vault, depth 3.';
    state.messageUntil = performance.now() + 60000;
  } else if (mode === 'win') {
    walk(toKey, toKey.length);
    state.hasKey = true;
    const toExit = pathTo(state.maze, state.keyPos, state.exit) || [];
    walk(toExit, toExit.length);
    state.time = 118; state.oil = 44; state.gemsGot = 6; state.bestCombo = 4;
    state.gems = state.gems.slice(6);
    state.score = 980;
    winLevel();
  }
  state.player.faceX = 1;
  state.player.faceY = 0;
}

if (shotMode) {
  stageShot(shotMode);
} else {
  newLevel(1, false);
  state.phase = 'title';
}

let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  if (state.phase === 'play' && !shotMode) {
    state.time += dt;
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 0;
    }
    updatePlayer(dt);
    updateWraiths(dt);
    for (const c of state.crates) {
      if (c.moveT < 1) {
        c.moveT = Math.min(1, c.moveT + dt / 0.16);
        const fx = c.fx ?? c.gx;
        const fy = c.fy ?? c.gy;
        c.x = fx + (c.gx - fx) * c.moveT;
        c.y = fy + (c.gy - fy) * c.moveT;
        if (c.moveT >= 1) { c.x = c.gx; c.y = c.gy; updatePlate(); }
      }
    }
  }
  if (shotMode) {
    // Gentle idle animation for staged screenshots: lantern sway, wraith
    // hover and portal spin all read `now` in the renderer.
    state.player.walkPhase = now / 140;
  }
  if (state.message && now > state.messageUntil && !shotMode) state.message = '';
  state.shake = Math.max(0, state.shake - dt * 26);
  state.hitFlash = Math.max(0, state.hitFlash - dt * 2.6);
  for (const pt of state.particles) {
    pt.x += pt.vx; pt.y += pt.vy; pt.vy += pt.grav || 0.03; pt.life -= dt * 1.25;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  for (const f of state.floaters) f.life -= dt * 0.75;
  state.floaters = state.floaters.filter((f) => f.life > 0);
  lastLay = render(ctx, state, W, H, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
