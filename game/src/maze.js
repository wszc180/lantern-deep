// Maze generation and pathfinding for Lantern Deep.
// A seeded recursive-backtracker maze with a few loops knocked through,
// so a wrong turn costs oil but never ends the run outright.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DIRS = [
  { x: 1, y: 0, wall: 'e', opposite: 'w' },
  { x: -1, y: 0, wall: 'w', opposite: 'e' },
  { x: 0, y: 1, wall: 's', opposite: 'n' },
  { x: 0, y: -1, wall: 'n', opposite: 's' },
];

export function generateMaze(cols, rows, seed) {
  const rand = mulberry32(seed);
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: { n: true, s: true, e: true, w: true }, seen: false });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? null : cells[y * cols + x]);
  const stack = [at(0, 0)];
  stack[0].seen = true;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = DIRS
      .map((d) => ({ d, cell: at(cur.x + d.x, cur.y + d.y) }))
      .filter((o) => o.cell && !o.cell.seen);
    if (options.length === 0) { stack.pop(); continue; }
    const { d, cell } = options[Math.floor(rand() * options.length)];
    cur.walls[d.wall] = false;
    cell.walls[d.opposite] = false;
    cell.seen = true;
    stack.push(cell);
  }
  // Knock through a few extra walls: loops make escapes and shortcuts.
  const loops = Math.floor(cols * rows * 0.06);
  for (let i = 0; i < loops; i++) {
    const cell = cells[Math.floor(rand() * cells.length)];
    const d = DIRS[Math.floor(rand() * DIRS.length)];
    const next = at(cell.x + d.x, cell.y + d.y);
    if (next) { cell.walls[d.wall] = false; next.walls[d.opposite] = false; }
  }
  for (const cell of cells) cell.seen = false;
  return { cols, rows, cells, at };
}

// Breadth-first distances from a cell; also yields the parent map for paths.
export function flood(maze, start, blocked) {
  const dist = new Map();
  const parent = new Map();
  const key = (x, y) => y * maze.cols + x;
  const queue = [start];
  dist.set(key(start.x, start.y), 0);
  while (queue.length > 0) {
    const cur = queue.shift();
    const cell = maze.at(cur.x, cur.y);
    for (const d of DIRS) {
      if (cell.walls[d.wall]) continue;
      const nx = cur.x + d.x;
      const ny = cur.y + d.y;
      if (blocked && blocked(nx, ny)) continue;
      const k = key(nx, ny);
      if (dist.has(k)) continue;
      dist.set(k, dist.get(key(cur.x, cur.y)) + 1);
      parent.set(k, cur);
      queue.push({ x: nx, y: ny });
    }
  }
  return { dist, parent, key };
}

export function pathTo(maze, start, goal, blocked) {
  const { dist, parent, key } = flood(maze, start, blocked);
  if (!dist.has(key(goal.x, goal.y))) return null;
  const path = [goal];
  let cur = goal;
  while (!(cur.x === start.x && cur.y === start.y)) {
    cur = parent.get(key(cur.x, cur.y));
    if (!cur) return null;
    path.push(cur);
  }
  return path.reverse();
}

// Pick the cell farthest (by corridor distance) from a start cell.
export function farthestCell(maze, start, blocked) {
  const { dist, key } = flood(maze, start, blocked);
  let best = start;
  let bestDist = -1;
  for (const cell of maze.cells) {
    const d = dist.get(key(cell.x, cell.y));
    if (d !== undefined && d > bestDist) { bestDist = d; best = { x: cell.x, y: cell.y }; }
  }
  return { cell: best, distance: bestDist };
}

// Scatter pickups on dead ends and far corners, away from the start.
export function scatter(maze, rand, count, avoid, minDist) {
  const { dist, key } = flood(maze, avoid);
  const spots = maze.cells
    .filter((c) => (dist.get(key(c.x, c.y)) ?? 0) >= minDist)
    .map((c) => ({ x: c.x, y: c.y, r: rand() }))
    .sort((a, b) => a.r - b.r);
  const picked = [];
  for (const spot of spots) {
    if (picked.length >= count) break;
    if (picked.some((p) => Math.abs(p.x - spot.x) + Math.abs(p.y - spot.y) < 3)) continue;
    picked.push({ x: spot.x, y: spot.y });
  }
  return picked;
}

export function deadEnds(maze) {
  return maze.cells.filter((c) => Object.values(c.walls).filter(Boolean).length === 3);
}
