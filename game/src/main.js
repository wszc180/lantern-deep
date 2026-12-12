// Lantern Deep — game state, movement, pickups and level flow.
// Walk with WASD/arrows or click a corridor and the keeper pathfinds
// there. Oil drains as you move: wrong turns are the real enemy.

import { generateMaze, mulberry32, pathTo, farthestCell, scatter, DIRS } from './maze.js';
import { render, layout, formatTime } from './render.js';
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

const LEVELS = [
  { cols: 15, rows: 11, gems: 6, oils: 3, traps: 3 },
  { cols: 19, rows: 13, gems: 8, oils: 3, traps: 5 },
  { cols: 23, rows: 15, gems: 10, oils: 4, traps: 7 },
  { cols: 27, rows: 17, gems: 12, oils: 4, traps: 9 },
  { cols: 31, rows: 19, gems: 14, oils: 5, traps: 12 },
];

let state = null;
let lastLay = null;
const keys = new Set();
let lastStepCell = '';

function levelConfig(level) {
  if (level <= LEVELS.length) return LEVELS[level - 1];
  const extra = level - LEVELS.length;
  return { cols: 31 + extra * 2, rows: 19 + extra, gems: 14 + extra, oils: 5, traps: 12 + extra * 2 };
}

function newLevel(level, keepScore) {
  const cfg = levelConfig(level);
  const seed = baseSeed * 1000 + level * 131;
  const maze = generateMaze(cfg.cols, cfg.rows, seed);
  const rand = mulberry32(seed ^ 0x9e3779b9);
  const start = { x: 0, y: cfg.rows - 1 };
  const exitInfo = farthestCell(maze, start);
  const exit = exitInfo.cell;
  const keyInfo = farthestCell(maze, exit);
  const keyPos = (keyInfo.cell.x === start.x && keyInfo.cell.y === start.y)
    ? scatter(maze, rand, 1, start, 8)[0]
    : keyInfo.cell;
  const taken = new Set([`${start.x},${start.y}`, `${exit.x},${exit.y}`, `${keyPos.x},${keyPos.y}`]);
  const place = (count, minDist) => scatter(maze, rand, count + 6, start, minDist)
    .filter((p) => !taken.has(`${p.x},${p.y}`))
    .slice(0, count)
    .map((p) => { taken.add(`${p.x},${p.y}`); return p; });
  state = {
    level, maze, exit, keyPos,
    player: { x: start.x, y: start.y, faceX: 1, faceY: 0 },
    explored: new Set(),
    gems: place(cfg.gems, 4),
    oils: place(cfg.oils, 5),
    traps: place(cfg.traps, 5),
    gemsGot: 0, gemsTotal: cfg.gems,
    hasKey: false,
    oil: 100, time: 0, steps: 0,
    score: keepScore ? state.score : 0,
    phase: 'play',
    message: `Level ${level}: find the brass key 🗝, then the EXIT. Oil burns as you walk!`,
    messageUntil: performance.now() + 6000,
    path: null, particles: [],
    trapCooldown: 0,
  };
  revealAround(start.x, start.y);
  announce(`Level ${level}. Find the brass key, then reach the exit before your oil runs out.`);
  return state;
}

function announce(msg) { if (statusEl) statusEl.textContent = msg; }

function revealAround(cx, cy) {
  const { maze } = state;
  for (let y = Math.max(0, cy - 3); y <= Math.min(maze.rows - 1, cy + 3); y++) {
    for (let x = Math.max(0, cx - 3); x <= Math.min(maze.cols - 1, cx + 3); x++) {
      if (Math.hypot(x - cx, y - cy) <= 3.4) state.explored.add(y * maze.cols + x);
    }
  }
}

function burst(cellX, cellY, color, count) {
  if (!lastLay) return;
  const px = lastLay.ox + (cellX + 0.5) * lastLay.cell;
  const py = lastLay.oy + (cellY + 0.5) * lastLay.cell;
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 0.6 + Math.random() * 2.2;
    state.particles.push({
      x: px, y: py, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.7,
      r: 2 + Math.random() * 3, life: 1, color,
    });
  }
}

function say(msg, seconds) {
  state.message = msg;
  state.messageUntil = performance.now() + (seconds || 4) * 1000;
  announce(msg);
}

function cellOf(pos) { return { x: Math.round(pos.x), y: Math.round(pos.y) }; }

function canEnter(from, dir) {
  const cell = state.maze.at(from.x, from.y);
  if (!cell || cell.walls[dir.wall]) return false;
  const nx = from.x + dir.x;
  const ny = from.y + dir.y;
  if (nx === state.exit.x && ny === state.exit.y && !state.hasKey) {
    say('🔒 The exit gate is locked. Find the brass key first!', 3);
    sfx.locked();
    return false;
  }
  return true;
}

function onEnterCell(cell) {
  revealAround(cell.x, cell.y);
  const id = `${cell.x},${cell.y}`;
  if (id === lastStepCell) return;
  lastStepCell = id;
  state.steps += 1;
  sfx.step();
  const gemIdx = state.gems.findIndex((g) => g.x === cell.x && g.y === cell.y);
  if (gemIdx >= 0) {
    state.gems.splice(gemIdx, 1);
    state.gemsGot += 1;
    state.score += 100;
    burst(cell.x, cell.y, '#4de3ff', 16);
    say(`◆ Gem ${state.gemsGot}/${state.gemsTotal} — +100 pts`, 2.5);
    sfx.gem();
  }
  const oilIdx = state.oils.findIndex((o) => o.x === cell.x && o.y === cell.y);
  if (oilIdx >= 0) {
    state.oils.splice(oilIdx, 1);
    state.oil = Math.min(100, state.oil + 35);
    burst(cell.x, cell.y, '#ffb454', 14);
    say('🛢 Oil flask — flame steadies, +35% oil', 2.5);
    sfx.oil();
  }
  if (!state.hasKey && cell.x === state.keyPos.x && cell.y === state.keyPos.y) {
    state.hasKey = true;
    state.score += 150;
    burst(cell.x, cell.y, '#ffd166', 22);
    say('🗝 Brass key found! The EXIT gate will open now — go!', 4);
    sfx.key();
  }
  if (state.traps.some((t) => t.x === cell.x && t.y === cell.y) && performance.now() > state.trapCooldown) {
    state.trapCooldown = performance.now() + 2500;
    state.oil = Math.max(0, state.oil - 18);
    burst(cell.x, cell.y, '#ff5d73', 16);
    say('▲ Spike trap! Oil spills — −18%', 3);
    sfx.trap();
  }
  if (cell.x === state.exit.x && cell.y === state.exit.y && state.hasKey) {
    const timeBonus = Math.max(0, 600 - Math.floor(state.time) * 2);
    const oilBonus = Math.floor(state.oil) * 3;
    state.score += 300 + timeBonus + oilBonus;
    state.phase = 'win';
    burst(cell.x, cell.y, '#52ffa8', 42);
    sfx.win();
    announce(`You escaped level ${state.level} in ${formatTime(state.time)}. Score ${state.score}.`);
  }
}

function movePlayer(dt) {
  const speed = (keys.has('shift') ? 7.2 : 4.6) * dt;
  let want = null;
  if (keys.has('left')) want = DIRS[1];
  else if (keys.has('right')) want = DIRS[0];
  else if (keys.has('up')) want = DIRS[3];
  else if (keys.has('down')) want = DIRS[2];
  const p = state.player;
  if (want) {
    state.path = null;
    // Snap to the corridor centre line before turning, like a good maze game.
    if (want.x !== 0) p.y += (Math.round(p.y) - p.y) * Math.min(1, dt * 14);
    if (want.y !== 0) p.x += (Math.round(p.x) - p.x) * Math.min(1, dt * 14);
    const cell = cellOf(p);
    const ahead = want.x !== 0
      ? Math.sign(p.x - cell.x) === want.x && Math.abs(p.x - cell.x) > 0.02
      : Math.sign(p.y - cell.y) === want.y && Math.abs(p.y - cell.y) > 0.02;
    if (ahead || canEnter(cell, want)) {
      p.x += want.x * speed;
      p.y += want.y * speed;
      p.faceX = want.x; p.faceY = want.y;
      burnOil(speed);
    } else {
      // Slide up to the wall and stop flush.
      if (want.x !== 0) p.x = cell.x;
      if (want.y !== 0) p.y = cell.y;
    }
    p.x = Math.max(0, Math.min(state.maze.cols - 1, p.x));
    p.y = Math.max(0, Math.min(state.maze.rows - 1, p.y));
  } else if (state.path && state.path.length > 1) {
    const target = state.path[1];
    const dx = target.x - p.x;
    const dy = target.y - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.04) {
      state.path.shift();
      if (state.path.length <= 1) state.path = null;
    } else {
      const step = Math.min(speed, dist);
      p.x += (dx / dist) * step;
      p.y += (dy / dist) * step;
      p.faceX = Math.sign(dx) || p.faceX;
      p.faceY = Math.sign(dy);
      burnOil(step);
    }
  }
  onEnterCell(cellOf(p));
}

function burnOil(distance) {
  state.oil -= distance * (keys.has('shift') ? 1.05 : 0.62);
  if (state.oil <= 0 && state.phase === 'play') {
    state.oil = 0;
    state.phase = 'lose';
    sfx.lose();
    announce('The flame died. Press Enter to relight and retry.');
  }
}

function clickToMove(clientX, clientY) {
  if (!lastLay || state.phase !== 'play') return;
  const cx = Math.floor((clientX - lastLay.ox) / lastLay.cell);
  const cy = Math.floor((clientY - lastLay.oy) / lastLay.cell);
  if (cx < 0 || cy < 0 || cx >= state.maze.cols || cy >= state.maze.rows) return;
  const from = cellOf(state.player);
  const blocked = (x, y) => x === state.exit.x && y === state.exit.y && !state.hasKey;
  const path = pathTo(state.maze, from, { x: cx, y: cy }, blocked);
  if (path && path.length > 1) {
    state.path = path;
    say(`Path marked — ${path.length - 1} corridors to walk.`, 2);
  } else if (cx === state.exit.x && cy === state.exit.y && !state.hasKey) {
    say('🔒 Locked. The brass key 🗝 opens that gate.', 3);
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

// Screenshot staging: ?shot=cover|play|map|win renders a seeded run in
// progress, so the maker's screenshots show the real game mid-exploration.
function stageShot(mode) {
  newLevel(mode === 'map' ? 3 : 1, false);
  const from = cellOf(state.player);
  const toKey = pathTo(state.maze, from, state.keyPos) || [];
  const walk = (path, upto) => {
    for (const cell of path.slice(0, upto)) {
      state.player.x = cell.x;
      state.player.y = cell.y;
      revealAround(cell.x, cell.y);
      state.steps += 1;
    }
  };
  if (mode === 'cover' || mode === 'play') {
    walk(toKey, Math.floor(toKey.length * 0.62));
    state.time = 74; state.oil = 63; state.score = 250; state.gemsGot = 2;
    state.gems = state.gems.slice(2);
    const target = pathTo(state.maze, cellOf(state.player), state.keyPos);
    state.path = target;
    state.message = '🗝 The brass key glints ahead — oil at 63%, keep moving!';
    state.messageUntil = performance.now() + 60000;
  } else if (mode === 'map') {
    walk(toKey, toKey.length);
    state.hasKey = true;
    const toExit = pathTo(state.maze, state.keyPos, state.exit) || [];
    walk(toExit, Math.floor(toExit.length * 0.55));
    state.time = 168; state.oil = 41; state.score = 720; state.gemsGot = 6;
    state.gems = state.gems.slice(4);
    state.path = pathTo(state.maze, cellOf(state.player), state.exit);
    state.message = '🗝 Key in hand — the EXIT portal is marked on your map!';
    state.messageUntil = performance.now() + 60000;
  } else if (mode === 'win') {
    walk(toKey, toKey.length);
    state.hasKey = true;
    const toExit = pathTo(state.maze, state.keyPos, state.exit) || [];
    walk(toExit, toExit.length);
    state.time = 132; state.oil = 38; state.gemsGot = 5; state.score = 1480;
    state.phase = 'win';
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
    movePlayer(dt);
  }
  if (state.message && now > state.messageUntil && !shotMode) state.message = '';
  for (const pt of state.particles) {
    pt.x += pt.vx; pt.y += pt.vy; pt.vy += 0.03; pt.life -= dt * 1.4;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  lastLay = render(ctx, state, W, H, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
