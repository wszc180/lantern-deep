// Canvas rendering for Lantern Deep: lantern fog, a minimap that fills
// as you explore, and a HUD that always shows time, steps, oil and score.

export const PALETTE = {
  bg: '#0a0e1a', panel: '#121a2e', panelEdge: '#2a3a5f',
  floor: '#1b2745', floorSeen: '#141e36', wall: '#7fa6d9', wallDim: '#33507e',
  ink: '#eaf2ff', dim: '#93a7c9', gold: '#ffd166', gem: '#4de3ff',
  oil: '#ffb454', exit: '#52ffa8', danger: '#ff5d73', player: '#fff3c4',
};

export function layout(width, height, maze) {
  const hudH = 64;
  const sideW = Math.min(300, Math.max(210, width * 0.24));
  const areaW = width - sideW - 36;
  const areaH = height - hudH - 28;
  const cell = Math.floor(Math.min(areaW / maze.cols, areaH / maze.rows));
  const mazeW = cell * maze.cols;
  const mazeH = cell * maze.rows;
  return {
    hudH, sideW, cell,
    ox: Math.floor((areaW - mazeW) / 2) + 14,
    oy: hudH + Math.floor((areaH - mazeH) / 2) + 8,
    mazeW, mazeH,
    sideX: width - sideW - 14,
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align, weight) {
  ctx.font = `${weight || 600} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function drawHud(ctx, state, lay, width) {
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(0, 0, width, lay.hudH);
  ctx.fillStyle = PALETTE.panelEdge;
  ctx.fillRect(0, lay.hudH - 2, width, 2);
  text(ctx, '🏮 LANTERN DEEP', 18, lay.hudH / 2, 24, PALETTE.gold, 'left', 800);
  const items = [
    [`LEVEL ${state.level}`, PALETTE.ink],
    [`⏱ ${formatTime(state.time)}`, PALETTE.ink],
    [`👣 ${state.steps} steps`, PALETTE.ink],
    [`◆ ${state.gemsGot}/${state.gemsTotal} gems`, PALETTE.gem],
    [`SCORE ${state.score}`, PALETTE.gold],
  ];
  let x = 330;
  for (const [label, color] of items) {
    text(ctx, label, x, lay.hudH / 2, 20, color, 'left', 700);
    x += ctx.measureText(label).width + 34;
  }
  // Oil gauge on the right of the bar.
  const gw = 190;
  const gx = width - gw - 18;
  text(ctx, 'OIL', gx - 8, lay.hudH / 2, 15, PALETTE.dim, 'right', 700);
  ctx.fillStyle = '#0a0e1a';
  roundRect(ctx, gx, lay.hudH / 2 - 10, gw, 20, 10); ctx.fill();
  const frac = Math.max(0, Math.min(1, state.oil / 100));
  ctx.fillStyle = frac < 0.25 ? PALETTE.danger : PALETTE.oil;
  if (frac > 0) { roundRect(ctx, gx + 2, lay.hudH / 2 - 8, (gw - 4) * frac, 16, 8); ctx.fill(); }
  text(ctx, `${Math.ceil(state.oil)}%`, gx + gw / 2, lay.hudH / 2 + 1, 14, '#10182c', 'center', 800);
}

function cellCenter(lay, x, y) {
  return { px: lay.ox + (x + 0.5) * lay.cell, py: lay.oy + (y + 0.5) * lay.cell };
}

function drawMaze(ctx, state, lay, now) {
  const { maze } = state;
  const key = (x, y) => y * maze.cols + x;
  // Floor tiles: bright near the lantern, dim where explored, dark beyond.
  for (const cell of maze.cells) {
    const px = lay.ox + cell.x * lay.cell;
    const py = lay.oy + cell.y * lay.cell;
    const dist = Math.hypot(cell.x - state.player.x, cell.y - state.player.y);
    const explored = state.explored.has(key(cell.x, cell.y));
    if (!explored && dist > 3.4) { ctx.fillStyle = '#070b16'; }
    else if (dist <= 3.4) {
      const warm = Math.max(0, 1 - dist / 3.4);
      ctx.fillStyle = `rgb(${27 + warm * 58},${39 + warm * 44},${69 + warm * 18})`;
    } else ctx.fillStyle = PALETTE.floorSeen;
    ctx.fillRect(px, py, lay.cell, lay.cell);
    if (explored && (cell.x + cell.y) % 2 === 0 && dist > 3.4) {
      ctx.fillStyle = 'rgba(255,255,255,0.025)';
      ctx.fillRect(px, py, lay.cell, lay.cell);
    }
  }
  // Click-to-move path dots.
  if (state.path && state.path.length > 1) {
    ctx.fillStyle = 'rgba(255,209,102,0.75)';
    for (const step of state.path.slice(1)) {
      if (!state.explored.has(step.y * maze.cols + step.x)) continue;
      const { px, py } = cellCenter(lay, step.x, step.y);
      ctx.beginPath(); ctx.arc(px, py, Math.max(2.5, lay.cell * 0.09), 0, Math.PI * 2); ctx.fill();
    }
  }
  drawPickups(ctx, state, lay, now);
  // Walls, drawn once per edge, glowing near the lantern.
  ctx.lineCap = 'round';
  for (const cell of maze.cells) {
    const dist = Math.hypot(cell.x - state.player.x, cell.y - state.player.y);
    const explored = state.explored.has(key(cell.x, cell.y));
    if (!explored && dist > 3.4) continue;
    const px = lay.ox + cell.x * lay.cell;
    const py = lay.oy + cell.y * lay.cell;
    const c = lay.cell;
    ctx.strokeStyle = dist <= 3.4 ? PALETTE.wall : PALETTE.wallDim;
    ctx.lineWidth = Math.max(3, c * 0.14);
    ctx.shadowColor = dist <= 2.2 ? 'rgba(127,166,217,0.8)' : 'transparent';
    ctx.shadowBlur = dist <= 2.2 ? 8 : 0;
    ctx.beginPath();
    if (cell.walls.n) { ctx.moveTo(px, py); ctx.lineTo(px + c, py); }
    if (cell.walls.w) { ctx.moveTo(px, py); ctx.lineTo(px, py + c); }
    if (cell.x === maze.cols - 1 && cell.walls.e) { ctx.moveTo(px + c, py); ctx.lineTo(px + c, py + c); }
    if (cell.y === maze.rows - 1 && cell.walls.s) { ctx.moveTo(px, py + c); ctx.lineTo(px + c, py + c); }
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
  // Lantern glow over everything.
  const p = cellCenter(lay, state.player.x, state.player.y);
  const flicker = 1 + Math.sin(now / 130) * 0.03 + Math.sin(now / 47) * 0.015;
  const radius = lay.cell * 3.6 * flicker * (0.55 + 0.45 * Math.min(1, state.oil / 45));
  const glow = ctx.createRadialGradient(p.px, p.py, lay.cell * 0.3, p.px, p.py, radius);
  glow.addColorStop(0, 'rgba(255,196,86,0.34)');
  glow.addColorStop(0.55, 'rgba(255,170,60,0.13)');
  glow.addColorStop(1, 'rgba(255,170,60,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(p.px - radius, p.py - radius, radius * 2, radius * 2);
  drawPlayer(ctx, state, lay, now);
  drawParticles(ctx, state);
}

function drawPickups(ctx, state, lay, now) {
  const bob = Math.sin(now / 320) * lay.cell * 0.05;
  const visible = (x, y) => state.explored.has(y * state.maze.cols + x)
    || Math.hypot(x - state.player.x, y - state.player.y) <= 3.4;
  // Exit portal: always beaconed, so the way out is worth finding.
  const ex = cellCenter(lay, state.exit.x, state.exit.y);
  const pulse = 1 + Math.sin(now / 260) * 0.12;
  ctx.save();
  ctx.shadowColor = PALETTE.exit; ctx.shadowBlur = 22;
  ctx.strokeStyle = PALETTE.exit;
  ctx.lineWidth = Math.max(3, lay.cell * 0.11);
  ctx.beginPath();
  ctx.ellipse(ex.px, ex.py, lay.cell * 0.3 * pulse, lay.cell * 0.4 * pulse, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(82,255,168,0.28)';
  ctx.fill();
  ctx.restore();
  text(ctx, 'EXIT', ex.px, ex.py - lay.cell * 0.62, Math.max(11, lay.cell * 0.34), PALETTE.exit, 'center', 800);
  if (!state.hasKey) {
    text(ctx, '🔒', ex.px, ex.py, Math.max(14, lay.cell * 0.5), PALETTE.gold, 'center');
  }
  // Brass key.
  if (!state.hasKey && visible(state.keyPos.x, state.keyPos.y)) {
    const k = cellCenter(lay, state.keyPos.x, state.keyPos.y);
    ctx.save();
    ctx.shadowColor = PALETTE.gold; ctx.shadowBlur = 16;
    text(ctx, '🗝', k.px, k.py + bob, Math.max(18, lay.cell * 0.72), PALETTE.gold, 'center');
    ctx.restore();
  }
  for (const g of state.gems) {
    if (!visible(g.x, g.y)) continue;
    const c = cellCenter(lay, g.x, g.y);
    ctx.save();
    ctx.translate(c.px, c.py + bob);
    ctx.rotate(Math.PI / 4);
    ctx.shadowColor = PALETTE.gem; ctx.shadowBlur = 12;
    ctx.fillStyle = PALETTE.gem;
    const s = lay.cell * 0.2;
    ctx.fillRect(-s, -s, s * 2, s * 2);
    ctx.restore();
  }
  for (const o of state.oils) {
    if (!visible(o.x, o.y)) continue;
    const c = cellCenter(lay, o.x, o.y);
    text(ctx, '🛢', c.px, c.py + bob, Math.max(16, lay.cell * 0.6), PALETTE.oil, 'center');
  }
  for (const t of state.traps) {
    if (!visible(t.x, t.y)) continue;
    const c = cellCenter(lay, t.x, t.y);
    ctx.fillStyle = PALETTE.danger;
    const s = lay.cell * 0.3;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(c.px + i * s * 0.8 - s * 0.32, c.py + s * 0.7);
      ctx.lineTo(c.px + i * s * 0.8, c.py - s * 0.7);
      ctx.lineTo(c.px + i * s * 0.8 + s * 0.32, c.py + s * 0.7);
      ctx.closePath(); ctx.fill();
    }
  }
}

function drawPlayer(ctx, state, lay, now) {
  const p = cellCenter(lay, state.player.x, state.player.y);
  const r = lay.cell * 0.3;
  ctx.save();
  ctx.shadowColor = 'rgba(255,209,102,0.95)';
  ctx.shadowBlur = 20;
  ctx.fillStyle = '#2b3f66';
  ctx.beginPath(); ctx.arc(p.px, p.py, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();
  // Hooded keeper: face, eyes toward travel direction, lantern in hand.
  const dx = state.player.faceX * r * 0.28;
  const dy = state.player.faceY * r * 0.28;
  ctx.fillStyle = PALETTE.player;
  ctx.beginPath(); ctx.arc(p.px + dx, p.py + dy - r * 0.12, r * 0.52, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#22304f';
  ctx.beginPath(); ctx.arc(p.px + dx - r * 0.2, p.py + dy - r * 0.16, r * 0.09, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(p.px + dx + r * 0.2, p.py + dy - r * 0.16, r * 0.09, 0, Math.PI * 2); ctx.fill();
  const lx = p.px + state.player.faceX * r * 1.05;
  const ly = p.py + state.player.faceY * r * 1.05 + Math.sin(now / 180) * 1.5;
  ctx.fillStyle = PALETTE.gold;
  roundRect(ctx, lx - r * 0.22, ly - r * 0.3, r * 0.44, r * 0.6, 3); ctx.fill();
  ctx.fillStyle = '#fff7dd';
  ctx.beginPath(); ctx.arc(lx, ly, r * 0.14, 0, Math.PI * 2); ctx.fill();
}

function drawParticles(ctx, state) {
  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, pt.life);
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawSidebar(ctx, state, lay, width, height) {
  const x = lay.sideX;
  const w = lay.sideW;
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, lay.hudH + 12, w, height - lay.hudH - 24, 14); ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, '🗺  MAP — fills as you go', x + 16, lay.hudH + 38, 16, PALETTE.ink, 'left', 800);
  // Minimap.
  const mapW = w - 32;
  const mapH = mapW * state.maze.rows / state.maze.cols;
  const mx = x + 16;
  const my = lay.hudH + 56;
  const cw = mapW / state.maze.cols;
  const ch = mapH / state.maze.rows;
  ctx.fillStyle = '#070b16';
  ctx.fillRect(mx, my, mapW, mapH);
  for (const cell of state.maze.cells) {
    if (!state.explored.has(cell.y * state.maze.cols + cell.x)) continue;
    ctx.fillStyle = '#2c4470';
    ctx.fillRect(mx + cell.x * cw, my + cell.y * ch, cw, ch);
    ctx.fillStyle = '#8fb4e8';
    if (cell.walls.n) ctx.fillRect(mx + cell.x * cw, my + cell.y * ch, cw, 1.6);
    if (cell.walls.w) ctx.fillRect(mx + cell.x * cw, my + cell.y * ch, 1.6, ch);
  }
  const dot = (cx, cy, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(mx + (cx + 0.5) * cw, my + (cy + 0.5) * ch, r, 0, Math.PI * 2);
    ctx.fill();
  };
  dot(state.exit.x, state.exit.y, PALETTE.exit, 5);
  if (!state.hasKey) dot(state.keyPos.x, state.keyPos.y, PALETTE.gold, 4);
  for (const g of state.gems) if (state.explored.has(g.y * state.maze.cols + g.x)) dot(g.x, g.y, PALETTE.gem, 2.6);
  dot(state.player.x, state.player.y, '#ffffff', 4.5);
  const pct = Math.round(100 * state.explored.size / state.maze.cells.length);
  let y = my + mapH + 26;
  text(ctx, `Explored ${pct}% of the deep`, x + 16, y, 16, PALETTE.dim, 'left', 700); y += 34;
  const quest = state.hasKey
    ? '🗝 Key in hand — reach the EXIT!'
    : '🗝 Find the brass key, then EXIT.';
  text(ctx, quest, x + 16, y, 15, state.hasKey ? PALETTE.exit : PALETTE.gold, 'left', 800); y += 38;
  const legend = [
    ['◆  gem  +100 pts', PALETTE.gem],
    ['🛢  oil flask  +35% oil', PALETTE.oil],
    ['▲  spike trap  −18% oil', PALETTE.danger],
    ['🟢  exit portal (locked)', PALETTE.exit],
  ];
  for (const [label, color] of legend) {
    text(ctx, label, x + 16, y, 15, color, 'left', 600); y += 26;
  }
  y += 8;
  const help = [
    'WASD / arrows — walk',
    'Click a corridor — pathfind there',
    'Shift — hurry (burns oil faster)',
    'R — restart level    N — next level',
    'Oil drains as you walk. Dead ends',
    'cost oil; gems pay for the detour.',
  ];
  for (const line of help) { text(ctx, line, x + 16, y, 14.5, PALETTE.dim, 'left', 500); y += 23; }
  if (state.message) {
    y += 10;
    ctx.fillStyle = 'rgba(255,209,102,0.14)';
    roundRect(ctx, x + 12, y - 16, w - 24, 52, 10); ctx.fill();
    wrapText(ctx, state.message, x + 22, y + 2, w - 44, 17, PALETTE.gold);
  }
}

function wrapText(ctx, str, x, y, maxW, size, color) {
  ctx.font = `700 ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const words = str.split(' ');
  let line = '';
  let yy = y;
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > maxW && line) {
      ctx.fillText(line, x, yy); yy += size + 5; line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) ctx.fillText(line, x, yy);
}

function drawOverlay(ctx, state, width, height) {
  if (state.phase === 'play') return;
  ctx.fillStyle = 'rgba(5,8,16,0.72)';
  ctx.fillRect(0, 0, width, height);
  const cx = width / 2;
  let y = height * 0.3;
  if (state.phase === 'title') {
    text(ctx, '🏮', cx, y - 70, 64, PALETTE.gold, 'center');
    text(ctx, 'LANTERN DEEP', cx, y, 64, PALETTE.gold, 'center', 900);
    text(ctx, 'A maze that remembers your light.', cx, y + 48, 22, PALETTE.ink, 'center', 600);
    const lines = [
      'Your lantern burns oil with every step. Explore the dark,',
      'grab the brass key 🗝, dodge the spikes, and reach the',
      'glowing EXIT before the flame dies. The map fills in as',
      'you go — dead ends cost oil, gems pay for the detour.',
    ];
    lines.forEach((line, i) => text(ctx, line, cx, y + 104 + i * 30, 19, PALETTE.dim, 'center', 500));
    drawButton(ctx, cx, y + 268, '▶  ENTER THE DEEP  (Enter)');
  } else if (state.phase === 'win') {
    text(ctx, '🌟 YOU ESCAPED THE DEEP!', cx, y, 46, PALETTE.exit, 'center', 900);
    text(ctx, `Level ${state.level} cleared in ${formatTime(state.time)} · ${state.steps} steps · ${state.gemsGot}/${state.gemsTotal} gems`, cx, y + 56, 21, PALETTE.ink, 'center', 600);
    text(ctx, `Score ${state.score}   ·   Oil left ${Math.ceil(state.oil)}%`, cx, y + 92, 21, PALETTE.gold, 'center', 700);
    drawButton(ctx, cx, y + 176, `▶  LEVEL ${state.level + 1} — DEEPER, DARKER  (Enter)`);
  } else if (state.phase === 'lose') {
    text(ctx, '🕯  THE FLAME DIED…', cx, y, 46, PALETTE.danger, 'center', 900);
    text(ctx, `The dark kept level ${state.level}. You explored ${Math.round(100 * state.explored.size / state.maze.cells.length)}% in ${formatTime(state.time)}.`, cx, y + 56, 21, PALETTE.ink, 'center', 600);
    drawButton(ctx, cx, y + 140, '↻  RELIGHT AND RETRY  (Enter)');
  }
}

function drawButton(ctx, cx, cy, label) {
  ctx.font = '800 21px "Segoe UI", system-ui, sans-serif';
  const w = ctx.measureText(label).width + 56;
  ctx.fillStyle = PALETTE.gold;
  roundRect(ctx, cx - w / 2, cy - 28, w, 56, 28); ctx.fill();
  text(ctx, label, cx, cy + 1, 21, '#231a04', 'center', 800);
}

export function render(ctx, state, width, height, now) {
  ctx.fillStyle = PALETTE.bg;
  ctx.fillRect(0, 0, width, height);
  const lay = layout(width, height, state.maze);
  drawMaze(ctx, state, lay, now);
  drawHud(ctx, state, lay, width);
  drawSidebar(ctx, state, lay, width, height);
  drawOverlay(ctx, state, width, height);
  return lay;
}
