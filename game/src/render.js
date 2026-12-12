// Lantern Deep renderer: a hand-lit dungeon on canvas.
// Cracked stone floors, beveled brick walls with theme trim (ember
// moss, verdant vines, frost rime, gilded inlay, violet crystal),
// flickering wall torches, a hooded keeper with a swinging lantern and
// a walk cycle, horned wraiths, rune portals, wooden crates, an iron
// gate, drifting dust, and lantern-light falloff so the deep stays dark
// beyond your flame. Explored corridors are remembered on the parchment
// minimap. No image assets: everything is drawn, runs offline.

export const THEMES = [
  { bg0: '#171019', bg1: '#2a1a26', floorA: '#4d3944', floorB: '#43313c', crack: '#261b22',
    wall: '#654655', wallHi: '#96707f', wallLo: '#42303b', mortar: '#2e2029', trim: '#ff9a4d',
    accent: '#ffb454', panel: '#22151f', panelEdge: '#7a5240' },
  { bg0: '#0b1712', bg1: '#152a1f', floorA: '#344a3a', floorB: '#25382b', crack: '#18271c',
    wall: '#46654d', wallHi: '#6d9274', wallLo: '#2d4634', mortar: '#1d3023', trim: '#7ee787',
    accent: '#8fe3a0', panel: '#12241a', panelEdge: '#477354' },
  { bg0: '#0a1220', bg1: '#13253f', floorA: '#38506e', floorB: '#314863', crack: '#1a2a42',
    wall: '#4f6e99', wallHi: '#80a2c9', wallLo: '#344c6b', mortar: '#233954', trim: '#9fdcff',
    accent: '#a8e2ff', panel: '#101e33', panelEdge: '#446a96' },
  { bg0: '#171208', bg1: '#2d2010', floorA: '#544527', floorB: '#3f331d', crack: '#2d2313',
    wall: '#75602c', wallHi: '#ab8c46', wallLo: '#4f401d', mortar: '#382b11', trim: '#ffd166',
    accent: '#ffd166', panel: '#251b0a', panelEdge: '#96762f' },
  { bg0: '#130a24', bg1: '#241544', floorA: '#423169', floorB: '#302252', crack: '#21173d',
    wall: '#5a428c', wallHi: '#8768bd', wallLo: '#3e2b66', mortar: '#2b1e4a', trim: '#c792ff',
    accent: '#d0a6ff', panel: '#1c1236', panelEdge: '#684da3' },
];

export function layout(width, height, maze) {
  const hudH = 66;
  const sideW = Math.min(322, Math.max(244, width * 0.24));
  const availW = width - sideW - 36;
  const availH = height - hudH - 30;
  const cell = Math.max(14, Math.floor(Math.min(availW / maze.cols, availH / maze.rows)));
  const mazeW = cell * maze.cols;
  const mazeH = cell * maze.rows;
  return {
    cell, hudH, sideW, mazeW, mazeH,
    ox: Math.floor((availW - mazeW) / 2) + 14,
    oy: hudH + Math.floor((availH - mazeH) / 2) + 12,
    sideX: width - sideW - 14,
  };
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function hash(x, y, salt) {
  let h = (x * 374761393 + y * 668265263 + (salt || 0) * 974634211) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align, weight, font) {
  ctx.font = `${weight || 600} ${size}px ${font || '"Segoe UI", system-ui, sans-serif'}`;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function center(lay, x, y) {
  return { px: lay.ox + (x + 0.5) * lay.cell, py: lay.oy + (y + 0.5) * lay.cell };
}

function glowDot(ctx, px, py, r, rgba) {
  const g = ctx.createRadialGradient(px, py, 0, px, py, r);
  g.addColorStop(0, rgba);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
}

function drawBackground(ctx, state, width, height, now) {
  const th = THEMES[state.theme];
  const g = ctx.createRadialGradient(width * 0.42, height * 0.45, 80, width * 0.42, height * 0.5, width * 0.85);
  g.addColorStop(0, th.bg1);
  g.addColorStop(1, th.bg0);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = 'rgba(0,0,0,0.26)';
  for (let i = 0; i < 7; i++) {
    const x = (i / 6) * width + Math.sin(i * 7.3) * 26 - 30;
    const w = 44 + hash(i, 3) * 40;
    ctx.fillRect(x, 0, w, height);
    ctx.fillRect(x - 8, height * 0.12, w + 16, 16);
    ctx.fillRect(x - 8, height * 0.82, w + 16, 16);
  }
  for (let i = 0; i < 46; i++) {
    const speed = 0.004 + hash(i, 11) * 0.01;
    const x = ((hash(i, 5) + now * speed * 0.001) % 1) * width;
    const y = ((hash(i, 9) + Math.sin(now * 0.0002 + i) * 0.02 + 1) % 1) * height;
    ctx.fillStyle = `rgba(255,220,170,${0.05 + hash(i, 13) * 0.1})`;
    ctx.beginPath(); ctx.arc(x, y, 1 + hash(i, 17) * 1.8, 0, Math.PI * 2); ctx.fill();
  }
}

function drawFloor(ctx, state, lay) {
  const th = THEMES[state.theme];
  const { maze } = state;
  const p = state.player;
  for (const cell of maze.cells) {
    const seen = state.explored.has(cell.y * maze.cols + cell.x);
    const x = lay.ox + cell.x * lay.cell;
    const y = lay.oy + cell.y * lay.cell;
    const dist = Math.hypot(cell.x - p.x, cell.y - p.y);
    const lit = Math.max(0, 1 - dist / 5.4);
    if (!seen && lit <= 0.02) {
      ctx.fillStyle = 'rgba(4,4,10,0.94)';
      ctx.fillRect(x, y, lay.cell, lay.cell);
      continue;
    }
    ctx.fillStyle = (cell.x + cell.y) % 2 === 0 ? th.floorA : th.floorB;
    ctx.fillRect(x, y, lay.cell, lay.cell);
    ctx.strokeStyle = 'rgba(0,0,0,0.38)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 1.5, y + 1.5, lay.cell - 3, lay.cell - 3);
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (let i = 0; i < 3; i++) {
      ctx.fillRect(x + hash(cell.x, cell.y, i + 1) * lay.cell, y + hash(cell.x, cell.y, i + 21) * lay.cell, 2, 2);
    }
    if (hash(cell.x, cell.y, 77) > 0.76) {
      ctx.strokeStyle = th.crack;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      let cx = x + hash(cell.x, cell.y, 78) * lay.cell;
      let cy = y + 3;
      ctx.moveTo(cx, cy);
      for (let i = 0; i < 3; i++) {
        cx += (hash(cell.x, cell.y, 80 + i) - 0.5) * lay.cell * 0.5;
        cy += lay.cell / 3.4;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
    const dark = seen ? Math.max(0, 0.42 - lit * 0.42) : 0.8 - lit * 0.45;
    if (dark > 0.01) {
      ctx.fillStyle = `rgba(3,3,9,${dark.toFixed(3)})`;
      ctx.fillRect(x, y, lay.cell, lay.cell);
    }
  }
}

function wallSegment(ctx, th, x, y, w, h, horizontal, seedA, seedB) {
  const grad = ctx.createLinearGradient(x, y, horizontal ? x : x + w, horizontal ? y + h : y);
  grad.addColorStop(0, th.wallHi);
  grad.addColorStop(0.35, th.wall);
  grad.addColorStop(1, th.wallLo);
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  if (horizontal) ctx.fillRect(x, y, w, 2); else ctx.fillRect(x, y, 2, h);
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  if (horizontal) ctx.fillRect(x, y + h - 2, w, 2); else ctx.fillRect(x + w - 2, y, 2, h);
  ctx.strokeStyle = th.mortar;
  ctx.lineWidth = 1.4;
  const len = horizontal ? w : h;
  const joints = Math.max(1, Math.round(len / 26));
  for (let i = 1; i < joints; i++) {
    const t = (i / joints) * len + (hash(seedA, seedB, i) - 0.5) * 5;
    ctx.beginPath();
    if (horizontal) { ctx.moveTo(x + t, y + 1); ctx.lineTo(x + t, y + h - 1); }
    else { ctx.moveTo(x + 1, y + t); ctx.lineTo(x + w - 1, y + t); }
    ctx.stroke();
  }
  if (hash(seedA, seedB, 55) > 0.42) {
    ctx.fillStyle = th.trim;
    ctx.globalAlpha = 0.3 + hash(seedA, seedB, 56) * 0.32;
    for (let i = 0; i < 3; i++) {
      ctx.fillRect(x + hash(seedA, seedB, 60 + i) * Math.max(1, w - 4),
        y + hash(seedA, seedB, 70 + i) * Math.max(1, h - 3), 3.6, 2.4);
    }
    ctx.globalAlpha = 1;
  }
}

function drawWalls(ctx, state, lay) {
  const th = THEMES[state.theme];
  const { maze } = state;
  const t = Math.max(8, lay.cell * 0.26);
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  rr(ctx, lay.ox - t, lay.oy - t + 9, lay.mazeW + t * 2, lay.mazeH + t * 2, 14);
  ctx.fill();
  for (const cell of maze.cells) {
    const x = lay.ox + cell.x * lay.cell;
    const y = lay.oy + cell.y * lay.cell;
    const seen = state.explored.has(cell.y * maze.cols + cell.x)
      || Math.hypot(cell.x - state.player.x, cell.y - state.player.y) < 5.2;
    ctx.globalAlpha = seen ? 1 : 0.055;
    if (cell.walls.n) wallSegment(ctx, th, x - t / 2, y - t / 2, lay.cell + t, t, true, cell.x, cell.y * 3);
    if (cell.walls.w) wallSegment(ctx, th, x - t / 2, y - t / 2, t, lay.cell + t, false, cell.x * 5, cell.y);
    if (cell.y === maze.rows - 1 && cell.walls.s) wallSegment(ctx, th, x - t / 2, y + lay.cell - t / 2, lay.cell + t, t, true, cell.x, cell.y * 3 + 1);
    if (cell.x === maze.cols - 1 && cell.walls.e) wallSegment(ctx, th, x + lay.cell - t / 2, y - t / 2, t, lay.cell + t, false, cell.x * 5 + 1, cell.y);
  }
  ctx.globalAlpha = 1;
}

function drawTorch(ctx, px, py, cell, now, seed) {
  const flick = 0.82 + Math.sin(now * 0.011 + seed * 9) * 0.1 + Math.sin(now * 0.023 + seed * 4) * 0.08;
  glowDot(ctx, px, py, cell * 1.55 * flick, 'rgba(255,150,60,0.30)');
  ctx.strokeStyle = '#2c1d12';
  ctx.lineWidth = Math.max(2, cell * 0.07);
  ctx.beginPath(); ctx.moveTo(px, py + cell * 0.32); ctx.lineTo(px, py + cell * 0.02); ctx.stroke();
  ctx.fillStyle = '#4a3220';
  ctx.beginPath();
  ctx.moveTo(px - cell * 0.14, py + cell * 0.05);
  ctx.lineTo(px + cell * 0.14, py + cell * 0.05);
  ctx.lineTo(px + cell * 0.07, py + cell * 0.22);
  ctx.lineTo(px - cell * 0.07, py + cell * 0.22);
  ctx.closePath(); ctx.fill();
  const fh = cell * 0.46 * flick;
  const sway = Math.sin(now * 0.006 + seed * 7) * cell * 0.045;
  for (const [scale, color] of [[1, 'rgba(255,110,40,0.85)'], [0.66, 'rgba(255,176,66,0.95)'], [0.36, 'rgba(255,236,170,1)']]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(px - cell * 0.14 * scale, py + cell * 0.04);
    ctx.quadraticCurveTo(px - cell * 0.17 * scale, py - fh * 0.55 * scale, px + sway * scale, py - fh * scale);
    ctx.quadraticCurveTo(px + cell * 0.17 * scale, py - fh * 0.55 * scale, px + cell * 0.14 * scale, py + cell * 0.04);
    ctx.closePath(); ctx.fill();
  }
}

function drawPathTrail(ctx, state, lay, now) {
  if (!state.path || state.path.length < 2) return;
  const th = THEMES[state.theme];
  ctx.save();
  for (let i = 1; i < state.path.length; i++) {
    const c = state.path[i];
    const { px, py } = center(lay, c.x, c.y);
    const pulse = 0.55 + Math.sin(now * 0.006 - i * 0.7) * 0.3;
    ctx.fillStyle = th.accent;
    ctx.globalAlpha = pulse * (i === state.path.length - 1 ? 1 : 0.75);
    ctx.beginPath();
    ctx.arc(px, py, i === state.path.length - 1 ? lay.cell * 0.16 : lay.cell * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawGem(ctx, px, py, cell, now, seed) {
  const bob = Math.sin(now * 0.004 + seed * 5) * cell * 0.05;
  const s = cell * 0.31;
  glowDot(ctx, px, py + bob, cell * 0.78, 'rgba(80,220,255,0.36)');
  ctx.save();
  ctx.translate(px, py + bob);
  ctx.rotate(Math.sin(now * 0.002 + seed) * 0.18);
  const grad = ctx.createLinearGradient(-s, -s, s, s);
  grad.addColorStop(0, '#c8f7ff'); grad.addColorStop(0.45, '#4dd8ff'); grad.addColorStop(1, '#1677c8');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -s); ctx.lineTo(s * 0.72, -s * 0.25); ctx.lineTo(s * 0.45, s);
  ctx.lineTo(-s * 0.45, s); ctx.lineTo(-s * 0.72, -s * 0.25);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(220,250,255,0.9)'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-s * 0.72, -s * 0.25); ctx.lineTo(s * 0.72, -s * 0.25);
  ctx.moveTo(0, -s); ctx.lineTo(0, s);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.stroke();
  const tw = (Math.sin(now * 0.008 + seed * 9) + 1) / 2;
  ctx.strokeStyle = `rgba(255,255,255,${0.35 + tw * 0.6})`;
  ctx.lineWidth = 1.6;
  const sp = cell * (0.1 + tw * 0.12);
  ctx.beginPath();
  ctx.moveTo(s * 0.5 - sp, -s * 0.7); ctx.lineTo(s * 0.5 + sp, -s * 0.7);
  ctx.moveTo(s * 0.5, -s * 0.7 - sp); ctx.lineTo(s * 0.5, -s * 0.7 + sp);
  ctx.stroke();
  ctx.restore();
}

function drawOilFlask(ctx, px, py, cell, now) {
  const bob = Math.sin(now * 0.0035 + px) * cell * 0.04;
  glowDot(ctx, px, py + bob, cell * 0.72, 'rgba(255,160,60,0.33)');
  ctx.save(); ctx.translate(px, py + bob);
  const w = cell * 0.35; const h = cell * 0.48;
  const grad = ctx.createLinearGradient(-w, 0, w, 0);
  grad.addColorStop(0, '#8a4d16'); grad.addColorStop(0.5, '#e89a3a'); grad.addColorStop(1, '#7a3f10');
  ctx.fillStyle = grad;
  rr(ctx, -w / 2, -h / 2 + cell * 0.08, w, h, cell * 0.09); ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,170,0.78)'; ctx.lineWidth = 1.3; ctx.stroke();
  ctx.fillStyle = '#5d3a1a';
  ctx.fillRect(-cell * 0.07, -h / 2 - cell * 0.04, cell * 0.14, cell * 0.14);
  ctx.fillStyle = '#ffd9a0';
  ctx.beginPath(); ctx.arc(0, cell * 0.1, cell * 0.09, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.fillRect(-w / 2 + 3, -h / 2 + cell * 0.14, 3, h * 0.55);
  ctx.restore();
}

function drawKey(ctx, px, py, cell, now) {
  const bob = Math.sin(now * 0.004) * cell * 0.06;
  glowDot(ctx, px, py + bob, cell * 0.98, 'rgba(255,205,80,0.46)');
  ctx.save(); ctx.translate(px, py + bob); ctx.rotate(-0.5 + Math.sin(now * 0.0025) * 0.14);
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = Math.max(2.8, cell * 0.1); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(-cell * 0.21, 0, cell * 0.17, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-cell * 0.05, 0); ctx.lineTo(cell * 0.35, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cell * 0.21, 0); ctx.lineTo(cell * 0.21, cell * 0.17); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cell * 0.34, 0); ctx.lineTo(cell * 0.34, cell * 0.23); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,244,200,0.88)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(-cell * 0.21, 0, cell * 0.17, Math.PI * 0.9, Math.PI * 1.7); ctx.stroke();
  ctx.restore();
}

function drawTrap(ctx, px, py, cell, now, seed) {
  ctx.save(); ctx.translate(px, py);
  ctx.fillStyle = '#241a20';
  rr(ctx, -cell * 0.37, cell * 0.12, cell * 0.74, cell * 0.2, 3); ctx.fill();
  const glint = 0.5 + Math.sin(now * 0.005 + seed * 8) * 0.5;
  for (let i = -1; i <= 1; i++) {
    const grad = ctx.createLinearGradient(i * cell * 0.22 - 4, 0, i * cell * 0.22 + 4, 0);
    grad.addColorStop(0, '#5a6472'); grad.addColorStop(0.5, '#e2ecf6'); grad.addColorStop(1, '#48525f');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(i * cell * 0.22 - cell * 0.09, cell * 0.16);
    ctx.lineTo(i * cell * 0.22, -cell * 0.32);
    ctx.lineTo(i * cell * 0.22 + cell * 0.09, cell * 0.16);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = `rgba(255,80,100,${0.3 + glint * 0.45})`;
  ctx.beginPath(); ctx.arc(0, -cell * 0.32, 2.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawPortal(ctx, px, py, cell, now, seed) {
  glowDot(ctx, px, py, cell * 1.08, 'rgba(170,110,255,0.44)');
  ctx.save(); ctx.translate(px, py);
  for (let ring = 3; ring >= 1; ring--) {
    const r = cell * 0.145 * ring;
    ctx.strokeStyle = `rgba(${195 - ring * 22},${135 - ring * 8},255,${0.3 + ring * 0.17})`;
    ctx.lineWidth = cell * 0.075;
    ctx.beginPath();
    const start = now * 0.0022 * (ring % 2 ? 1 : -1) + seed;
    ctx.arc(0, 0, r, start, start + Math.PI * 1.45);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(242,228,255,0.96)';
  ctx.beginPath(); ctx.arc(0, 0, cell * 0.09, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e6ccff';
  for (let i = 0; i < 4; i++) {
    const a = now * 0.0016 + i * Math.PI / 2 + seed;
    const rx = Math.cos(a) * cell * 0.54;
    const ry = Math.sin(a) * cell * 0.54;
    const d = cell * 0.07;
    ctx.beginPath();
    ctx.moveTo(rx, ry - d); ctx.lineTo(rx + d * 0.7, ry); ctx.lineTo(rx, ry + d); ctx.lineTo(rx - d * 0.7, ry);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawCrate(ctx, px, py, cell) {
  const s = cell * 0.8;
  ctx.save(); ctx.translate(px, py);
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath(); ctx.ellipse(0, s * 0.47, s * 0.49, s * 0.14, 0, 0, Math.PI * 2); ctx.fill();
  const grad = ctx.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
  grad.addColorStop(0, '#b3864f'); grad.addColorStop(0.5, '#8a6134'); grad.addColorStop(1, '#6e4a26');
  ctx.fillStyle = grad;
  rr(ctx, -s / 2, -s / 2, s, s, 4); ctx.fill();
  ctx.strokeStyle = '#4c3319'; ctx.lineWidth = Math.max(2, cell * 0.06); ctx.stroke();
  ctx.strokeStyle = 'rgba(76,51,25,0.88)'; ctx.lineWidth = Math.max(1.6, cell * 0.045);
  for (const t of [-0.18, 0.18]) {
    ctx.beginPath(); ctx.moveTo(-s / 2, t * s); ctx.lineTo(s / 2, t * s); ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-s / 2, -s / 2); ctx.lineTo(s / 2, s / 2);
  ctx.moveTo(s / 2, -s / 2); ctx.lineTo(-s / 2, s / 2);
  ctx.stroke();
  ctx.fillStyle = '#3d2a14';
  for (const [cx, cy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    ctx.beginPath(); ctx.arc(cx * s * 0.42, cy * s * 0.42, Math.max(1.6, cell * 0.04), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawPlate(ctx, px, py, cell, now, pressed, open) {
  ctx.save(); ctx.translate(px, py);
  const r = cell * 0.41;
  glowDot(ctx, 0, 0, cell * 0.82, open ? 'rgba(120,255,170,0.32)' : 'rgba(255,205,80,0.28)');
  ctx.fillStyle = pressed ? '#6e5620' : '#93702f';
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = open ? '#7dffb0' : '#ffd166';
  ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2); ctx.stroke();
  ctx.save();
  ctx.rotate(now * 0.0008);
  ctx.fillStyle = open ? '#b8ffd2' : '#ffe6a3';
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    const rx = Math.cos(a) * r * 0.58;
    const ry = Math.sin(a) * r * 0.58;
    const d = r * 0.17;
    ctx.beginPath();
    ctx.moveTo(rx, ry - d); ctx.lineTo(rx + d * 0.7, ry); ctx.lineTo(rx, ry + d); ctx.lineTo(rx - d * 0.7, ry);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = '#fff3cf';
  ctx.beginPath(); ctx.arc(0, 0, r * 0.16, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawGate(ctx, px, py, cell, open) {
  ctx.save(); ctx.translate(px, py);
  const w = cell * 0.94; const h = cell;
  if (open) {
    ctx.strokeStyle = 'rgba(125,255,176,0.55)';
    ctx.lineWidth = 2;
    rr(ctx, -w / 2, -h / 2, w, h, 6); ctx.stroke();
    ctx.restore();
    return;
  }
  glowDot(ctx, 0, 0, cell * 0.82, 'rgba(255,90,90,0.22)');
  ctx.fillStyle = 'rgba(10,10,16,0.74)';
  rr(ctx, -w / 2, -h / 2, w, h, 6); ctx.fill();
  for (let i = 0; i < 5; i++) {
    const bx = -w / 2 + (i + 0.5) * (w / 5);
    const grad = ctx.createLinearGradient(bx - 3, 0, bx + 3, 0);
    grad.addColorStop(0, '#3c4450'); grad.addColorStop(0.5, '#bcc7d4'); grad.addColorStop(1, '#323a44');
    ctx.fillStyle = grad;
    ctx.fillRect(bx - cell * 0.045, -h / 2 + 3, cell * 0.09, h - 6);
    ctx.beginPath();
    ctx.moveTo(bx - cell * 0.07, h / 2 - cell * 0.14);
    ctx.lineTo(bx, h / 2 - 2);
    ctx.lineTo(bx + cell * 0.07, h / 2 - cell * 0.14);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#626d7a';
  ctx.fillRect(-w / 2, -h * 0.28, w, cell * 0.09);
  ctx.fillRect(-w / 2, h * 0.2, w, cell * 0.09);
  ctx.fillStyle = '#93702f';
  ctx.beginPath(); ctx.arc(0, 0, cell * 0.18, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#241a08';
  ctx.beginPath(); ctx.arc(0, -cell * 0.03, cell * 0.055, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(-cell * 0.03, -cell * 0.02, cell * 0.06, cell * 0.11);
  ctx.restore();
}

function drawExit(ctx, px, py, cell, now, hasKey) {
  const pulse = 0.85 + Math.sin(now * 0.004) * 0.15;
  glowDot(ctx, px, py, cell * 1.4 * pulse, hasKey ? 'rgba(70,255,165,0.52)' : 'rgba(70,255,165,0.28)');
  ctx.save(); ctx.translate(px, py);
  ctx.strokeStyle = '#8b99a9'; ctx.lineWidth = Math.max(3, cell * 0.12); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, cell * 0.08, cell * 0.43, Math.PI, 0); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-cell * 0.43, cell * 0.08); ctx.lineTo(-cell * 0.43, cell * 0.49);
  ctx.moveTo(cell * 0.43, cell * 0.08); ctx.lineTo(cell * 0.43, cell * 0.49);
  ctx.stroke();
  for (let ring = 3; ring >= 1; ring--) {
    ctx.strokeStyle = `rgba(${60 + ring * 18},255,${165 + ring * 12},${0.32 + ring * 0.18})`;
    ctx.lineWidth = cell * 0.07;
    ctx.beginPath();
    const start = now * 0.0026 * (ring % 2 ? 1 : -1);
    ctx.arc(0, cell * 0.04, cell * 0.12 * ring, start, start + Math.PI * 1.5);
    ctx.stroke();
  }
  ctx.fillStyle = hasKey ? '#eafff3' : '#9fd8ba';
  ctx.beginPath(); ctx.arc(0, cell * 0.04, cell * 0.085, 0, Math.PI * 2); ctx.fill();
  if (!hasKey) {
    ctx.fillStyle = '#93702f';
    rr(ctx, -cell * 0.13, -cell * 0.02, cell * 0.26, cell * 0.24, 3); ctx.fill();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(0, -cell * 0.02, cell * 0.1, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#241a08';
    ctx.beginPath(); ctx.arc(0, cell * 0.08, cell * 0.04, 0, Math.PI * 2); ctx.fill();
  }
  text(ctx, 'EXIT', 0, -cell * 0.64, Math.max(10, cell * 0.31), hasKey ? '#7dffb0' : '#63b98a', 'center', 800);
  ctx.restore();
}

function drawWraith(ctx, px, py, cell, now, seed, faceX) {
  const hover = Math.sin(now * 0.005 + seed) * cell * 0.06;
  glowDot(ctx, px, py + hover, cell * 0.85, 'rgba(150,90,255,0.34)');
  ctx.save();
  ctx.translate(px, py + hover);
  ctx.scale(faceX >= 0 ? 1 : -1, 1);
  const s = cell;
  // Wispy tail.
  ctx.fillStyle = 'rgba(38,26,64,0.92)';
  ctx.beginPath();
  ctx.moveTo(-s * 0.3, s * 0.05);
  for (let i = 0; i <= 4; i++) {
    const tx = -s * 0.3 + i * (s * 0.6 / 4);
    const ty = s * (0.42 + (i % 2 ? 0.14 : 0) + Math.sin(now * 0.008 + seed + i * 1.7) * 0.05);
    ctx.lineTo(tx, ty);
  }
  ctx.lineTo(s * 0.3, s * 0.05);
  ctx.closePath(); ctx.fill();
  // Cloak body.
  const grad = ctx.createLinearGradient(0, -s * 0.5, 0, s * 0.45);
  grad.addColorStop(0, '#4b3578'); grad.addColorStop(0.55, '#2e2050'); grad.addColorStop(1, 'rgba(30,20,56,0.9)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-s * 0.32, s * 0.18);
  ctx.quadraticCurveTo(-s * 0.36, -s * 0.34, 0, -s * 0.46);
  ctx.quadraticCurveTo(s * 0.36, -s * 0.34, s * 0.32, s * 0.18);
  ctx.quadraticCurveTo(0, s * 0.3, -s * 0.32, s * 0.18);
  ctx.closePath(); ctx.fill();
  // Horns.
  ctx.strokeStyle = '#cbb8ea'; ctx.lineWidth = Math.max(2, s * 0.06); ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * s * 0.2, -s * 0.38);
    ctx.quadraticCurveTo(side * s * 0.42, -s * 0.52, side * s * 0.4, -s * 0.68);
    ctx.stroke();
  }
  // Face void + burning eyes + jagged mouth.
  ctx.fillStyle = '#120a24';
  ctx.beginPath(); ctx.ellipse(s * 0.04, -s * 0.16, s * 0.2, s * 0.24, 0, 0, Math.PI * 2); ctx.fill();
  const eyeGlow = 0.75 + Math.sin(now * 0.009 + seed) * 0.25;
  ctx.fillStyle = `rgba(255,90,120,${eyeGlow})`;
  for (const ex of [-0.05, 0.14]) {
    ctx.beginPath(); ctx.ellipse(s * ex, -s * 0.2, s * 0.045, s * 0.07, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(230,210,255,0.9)'; ctx.lineWidth = Math.max(1.4, s * 0.035);
  ctx.beginPath();
  for (let i = 0; i <= 4; i++) {
    const mx = s * (-0.06 + i * 0.055);
    const my = s * (0.02 + (i % 2 ? 0.05 : 0));
    if (i === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
  }
  ctx.stroke();
  // Claws reaching for the light.
  ctx.strokeStyle = '#cbb8ea'; ctx.lineWidth = Math.max(1.8, s * 0.045);
  for (const side of [-1, 1]) {
    const reach = Math.sin(now * 0.007 + seed + side) * s * 0.04;
    for (let f = -1; f <= 1; f++) {
      ctx.beginPath();
      ctx.moveTo(side * s * 0.3, s * 0.08);
      ctx.quadraticCurveTo(side * s * 0.46, s * (0.12 + f * 0.07), side * (s * 0.52 + reach), s * (0.2 + f * 0.1));
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawKeeper(ctx, state, lay, now) {
  const p = state.player;
  const { px, py } = center(lay, p.x, p.y);
  const cell = lay.cell;
  const invuln = performance.now() < state.invulnUntil;
  const flick = 0.86 + Math.sin(now * 0.013) * 0.08 + Math.sin(now * 0.031) * 0.06;
  const lightR = cell * (2.6 + state.oil / 100 * 2.4) * flick;
  glowDot(ctx, px, py, lightR, `rgba(255,176,84,${0.34 + state.oil / 100 * 0.16})`);
  glowDot(ctx, px, py, cell * 1.15, 'rgba(255,214,140,0.4)');

  const moving = p.moving;
  const bob = moving ? Math.abs(Math.sin(p.walkPhase)) * cell * 0.07 : Math.sin(now * 0.003) * cell * 0.02;
  const sway = moving ? Math.sin(p.walkPhase) * 0.09 : Math.sin(now * 0.002) * 0.03;
  const face = p.faceX !== 0 ? Math.sign(p.faceX) : 1;

  ctx.save();
  ctx.translate(px, py - bob);
  if (invuln && Math.floor(now / 110) % 2 === 0) ctx.globalAlpha = 0.45;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.ellipse(0, cell * 0.46 + bob, cell * 0.3, cell * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(sway);
  ctx.scale(face, 1);
  const s = cell;
  // Boots stepping.
  const stepA = moving ? Math.sin(p.walkPhase) * s * 0.16 : s * 0.08;
  const stepB = moving ? Math.sin(p.walkPhase + Math.PI) * s * 0.16 : -s * 0.08;
  ctx.fillStyle = '#3a2a1c';
  rr(ctx, stepA - s * 0.09, s * 0.34, s * 0.18, s * 0.13, 3); ctx.fill();
  rr(ctx, stepB - s * 0.09, s * 0.34, s * 0.18, s * 0.13, 3); ctx.fill();
  // Cloak: layered, hem fluttering.
  const flutter = Math.sin(now * 0.008) * s * 0.03;
  const cloak = ctx.createLinearGradient(0, -s * 0.42, 0, s * 0.42);
  cloak.addColorStop(0, '#2e6f73'); cloak.addColorStop(0.55, '#1f4f57'); cloak.addColorStop(1, '#14363e');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(-s * 0.1, -s * 0.4);
  ctx.quadraticCurveTo(-s * 0.34, -s * 0.1, -s * 0.3 + flutter, s * 0.4);
  ctx.quadraticCurveTo(-s * 0.12, s * 0.32, 0, s * 0.42);
  ctx.quadraticCurveTo(s * 0.14, s * 0.32, s * 0.28 - flutter, s * 0.4);
  ctx.quadraticCurveTo(s * 0.32, -s * 0.08, s * 0.12, -s * 0.4);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(140,230,220,0.35)'; ctx.lineWidth = 1.6; ctx.stroke();
  // Belt + pouch.
  ctx.fillStyle = '#6e4a26';
  ctx.fillRect(-s * 0.2, s * 0.08, s * 0.42, s * 0.09);
  ctx.fillStyle = '#8a6134';
  rr(ctx, -s * 0.24, s * 0.14, s * 0.16, s * 0.18, 3); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(s * 0.02, s * 0.09, s * 0.09, s * 0.07);
  // Scarf.
  ctx.fillStyle = '#c75146';
  ctx.beginPath();
  ctx.moveTo(-s * 0.16, -s * 0.3);
  ctx.quadraticCurveTo(0, -s * 0.2, s * 0.18, -s * 0.3);
  ctx.quadraticCurveTo(s * 0.2, -s * 0.16, s * 0.05, -s * 0.14);
  ctx.quadraticCurveTo(-s * 0.1, -s * 0.16, -s * 0.16, -s * 0.3);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-s * 0.12, -s * 0.18);
  ctx.quadraticCurveTo(-s * 0.3 - flutter, s * 0.05, -s * 0.24, s * 0.22);
  ctx.quadraticCurveTo(-s * 0.12, s * 0.12, -s * 0.05, -s * 0.14);
  ctx.closePath(); ctx.fill();
  // Hood + face.
  const hood = ctx.createLinearGradient(0, -s * 0.62, 0, -s * 0.2);
  hood.addColorStop(0, '#3a858a'); hood.addColorStop(1, '#1f4f57');
  ctx.fillStyle = hood;
  ctx.beginPath();
  ctx.moveTo(-s * 0.24, -s * 0.18);
  ctx.quadraticCurveTo(-s * 0.3, -s * 0.58, s * 0.02, -s * 0.64);
  ctx.quadraticCurveTo(s * 0.3, -s * 0.58, s * 0.26, -s * 0.18);
  ctx.quadraticCurveTo(0, -s * 0.28, -s * 0.24, -s * 0.18);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath(); ctx.ellipse(s * 0.05, -s * 0.36, s * 0.155, s * 0.18, 0, 0, Math.PI * 2); ctx.fill();
  // Hair fringe + eyes + blush.
  ctx.fillStyle = '#5a3a22';
  ctx.beginPath();
  ctx.ellipse(s * 0.05, -s * 0.47, s * 0.16, s * 0.09, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#2b1c12';
  for (const ex of [-0.015, 0.115]) {
    ctx.beginPath(); ctx.ellipse(s * ex, -s * 0.36, s * 0.026, s * 0.042, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (const ex of [-0.005, 0.125]) {
    ctx.beginPath(); ctx.arc(s * ex, -s * 0.375, s * 0.011, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = 'rgba(240,130,110,0.5)';
  ctx.beginPath(); ctx.ellipse(s * 0.16, -s * 0.3, s * 0.045, s * 0.026, 0, 0, Math.PI * 2); ctx.fill();
  // Arm + swinging lantern.
  const swing = Math.sin(p.walkPhase * 0.9 + 0.6) * (moving ? 0.32 : 0.12);
  const handX = s * 0.3;
  const handY = -s * 0.02 + Math.sin(p.walkPhase) * (moving ? s * 0.03 : 0);
  ctx.strokeStyle = '#1f4f57'; ctx.lineWidth = Math.max(3, s * 0.11); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(s * 0.14, -s * 0.22); ctx.quadraticCurveTo(s * 0.3, -s * 0.14, handX, handY); ctx.stroke();
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath(); ctx.arc(handX, handY, s * 0.06, 0, Math.PI * 2); ctx.fill();
  const lx = handX + Math.sin(swing) * s * 0.3;
  const ly = handY + Math.cos(swing) * s * 0.3;
  ctx.strokeStyle = '#3a2a1c'; ctx.lineWidth = Math.max(1.6, s * 0.04);
  ctx.beginPath(); ctx.moveTo(handX, handY); ctx.lineTo(lx, ly - s * 0.14); ctx.stroke();
  glowDot(ctx, lx, ly, s * 0.85 * flick, 'rgba(255,180,80,0.55)');
  ctx.fillStyle = '#4a3220';
  rr(ctx, lx - s * 0.11, ly - s * 0.16, s * 0.22, s * 0.07, 2); ctx.fill();
  rr(ctx, lx - s * 0.11, ly + s * 0.1, s * 0.22, s * 0.07, 2); ctx.fill();
  const glass = ctx.createRadialGradient(lx, ly, 0, lx, ly, s * 0.16);
  glass.addColorStop(0, '#fff6d8'); glass.addColorStop(0.55, '#ffcf7a'); glass.addColorStop(1, '#e07f2e');
  ctx.fillStyle = glass;
  rr(ctx, lx - s * 0.09, ly - s * 0.1, s * 0.18, s * 0.21, 3); ctx.fill();
  ctx.strokeStyle = '#3a2a1c'; ctx.lineWidth = Math.max(1.4, s * 0.035);
  rr(ctx, lx - s * 0.09, ly - s * 0.1, s * 0.18, s * 0.21, 3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(lx, ly - s * 0.1); ctx.lineTo(lx, ly + s * 0.11); ctx.stroke();
  // Flame heart.
  ctx.fillStyle = '#fffbe8';
  ctx.beginPath();
  ctx.moveTo(lx - s * 0.035, ly + s * 0.06);
  ctx.quadraticCurveTo(lx, ly - s * 0.09 * flick, lx + s * 0.035, ly + s * 0.06);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  // Ember sparks rising from the lantern.
  for (let i = 0; i < 7; i++) {
    const t = ((now * 0.00045 + hash(i, 31)) % 1);
    const ex = px + Math.sin(now * 0.004 + i * 2.4) * cell * 0.22 + cell * 0.3;
    const ey = py - t * cell * 1.15;
    ctx.fillStyle = `rgba(255,${170 + Math.floor(t * 60)},90,${(1 - t) * 0.75})`;
    ctx.beginPath(); ctx.arc(ex, ey, 1.7 - t, 0, Math.PI * 2); ctx.fill();
  }
}

function drawEntities(ctx, state, lay, now) {
  const seen = (x, y) => state.explored.has(y * state.maze.cols + x)
    || Math.hypot(x - state.player.x, y - state.player.y) < 5.4;
  drawPathTrail(ctx, state, lay, now);
  if (state.plate && seen(state.plate.x, state.plate.y)) {
    const { px, py } = center(lay, state.plate.x, state.plate.y);
    drawPlate(ctx, px, py, lay.cell, now, state.platePressed, state.gateOpen);
  }
  state.traps.forEach((t, i) => {
    if (!seen(t.x, t.y)) return;
    const { px, py } = center(lay, t.x, t.y);
    drawTrap(ctx, px, py, lay.cell, now, i * 1.37);
  });
  state.portals.forEach((p, i) => {
    if (!seen(p.x, p.y)) return;
    const { px, py } = center(lay, p.x, p.y);
    drawPortal(ctx, px, py, lay.cell, now, i * 2.1);
  });
  state.gems.forEach((g, i) => {
    if (!seen(g.x, g.y)) return;
    const { px, py } = center(lay, g.x, g.y);
    drawGem(ctx, px, py, lay.cell, now, i * 1.61);
  });
  state.oils.forEach((o) => {
    if (!seen(o.x, o.y)) return;
    const { px, py } = center(lay, o.x, o.y);
    drawOilFlask(ctx, px, py, lay.cell, now);
  });
  if (!state.hasKey && seen(state.keyPos.x, state.keyPos.y)) {
    const { px, py } = center(lay, state.keyPos.x, state.keyPos.y);
    drawKey(ctx, px, py, lay.cell, now);
  }
  if (seen(state.exit.x, state.exit.y)) {
    const { px, py } = center(lay, state.exit.x, state.exit.y);
    drawExit(ctx, px, py, lay.cell, now, state.hasKey);
  }
  if (state.gateCell && seen(state.gateCell.x, state.gateCell.y)) {
    const { px, py } = center(lay, state.gateCell.x, state.gateCell.y);
    drawGate(ctx, px, py, lay.cell, state.gateOpen);
  }
  for (const c of state.crates) {
    if (!seen(c.gx, c.gy)) continue;
    const { px, py } = center(lay, c.x, c.y);
    drawCrate(ctx, px, py, lay.cell);
  }
  state.torches.forEach((t, i) => {
    if (!seen(t.x, t.y)) return;
    if (Math.hypot(t.x - state.player.x, t.y - state.player.y) > 6.5) return;
    const { px, py } = center(lay, t.x, t.y);
    drawTorch(ctx, px + lay.cell * 0.32, py - lay.cell * 0.3, lay.cell * 0.8, now, i * 1.93);
  });
  // Wraiths sort with the keeper by depth.
  const actors = [
    ...state.wraiths.filter((w) => seen(Math.round(w.x), Math.round(w.y)))
      .map((w) => ({ y: w.y, draw: () => {
        const { px, py } = center(lay, w.x, w.y);
        drawWraith(ctx, px, py, lay.cell, now, w.seed % 10, w.faceX);
      } })),
    { y: state.player.y, draw: () => drawKeeper(ctx, state, lay, now) },
  ].sort((a, b) => a.y - b.y);
  for (const a of actors) a.draw();
}

function drawParticles(ctx, state, lay) {
  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, pt.life);
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r * pt.life + 0.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of state.floaters) {
    const { px, py } = center(lay, f.x, f.y);
    const rise = (1 - f.life) * lay.cell * 1.1;
    ctx.globalAlpha = Math.min(1, f.life * 1.6);
    text(ctx, f.text, px + 1, py - lay.cell * 0.7 - rise + 1, Math.max(13, lay.cell * 0.42), 'rgba(0,0,0,0.75)', 'center', 800);
    text(ctx, f.text, px, py - lay.cell * 0.7 - rise, Math.max(13, lay.cell * 0.42), f.color, 'center', 800);
  }
  ctx.globalAlpha = 1;
}

function panel(ctx, th, x, y, w, h, r) {
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  rr(ctx, x + 3, y + 5, w, h, r || 14); ctx.fill();
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, th.panel);
  grad.addColorStop(1, 'rgba(8,6,14,0.94)');
  ctx.fillStyle = grad;
  rr(ctx, x, y, w, h, r || 14); ctx.fill();
  ctx.strokeStyle = th.panelEdge;
  ctx.lineWidth = 1.6;
  rr(ctx, x, y, w, h, r || 14); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,220,170,0.14)';
  rr(ctx, x + 4, y + 4, w - 8, h - 8, (r || 14) - 4); ctx.stroke();
}

function drawHud(ctx, state, lay, width, now) {
  const th = THEMES[state.theme];
  panel(ctx, th, 10, 8, width - 20, 52, 14);
  // Lantern crest + title.
  drawTorch(ctx, 38, 36, 34, now, 3.3);
  text(ctx, 'LANTERN DEEP', 60, 26, 21, '#ffd98f', 'left', 800, 'Georgia, serif');
  text(ctx, `Depth ${state.level} · ${state.cfg.name}`, 61, 47, 12.5, '#cbb8a0', 'left', 600);
  const items = [
    ['TIME', formatTime(state.time), state.time <= state.cfg.par ? '#eaf2ff' : '#ffb0a0'],
    ['PAR', formatTime(state.cfg.par), '#cbb8a0'],
    ['STEPS', String(state.steps), '#eaf2ff'],
    ['GEMS', `${state.gemsGot}/${state.gemsTotal}`, '#8ff1ff'],
    ['KEY', state.hasKey ? 'YES' : '—', state.hasKey ? '#ffd166' : '#8a7f72'],
    ['SCORE', String(state.score), '#ffe6a3'],
  ];
  let x = Math.max(330, width * 0.3);
  for (const [label, value, color] of items) {
    text(ctx, label, x, 22, 10.5, '#9a8a76', 'left', 700);
    text(ctx, value, x, 44, 19, color, 'left', 800);
    x += label === 'SCORE' ? 96 : 82;
  }
  // Combo meter.
  if (state.combo > 1 && state.comboTimer > 0) {
    const cw = 118;
    const cx = width - 362;
    text(ctx, `COMBO x${state.combo}`, cx, 22, 13, '#8ff1ff', 'left', 800);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    rr(ctx, cx, 36, cw, 9, 5); ctx.fill();
    ctx.fillStyle = '#4dd8ff';
    rr(ctx, cx, 36, cw * Math.min(1, state.comboTimer / 6), 9, 5); ctx.fill();
  }
  // Oil gauge with flame.
  const ow = 168;
  const ox = width - ow - 26;
  text(ctx, 'OIL', ox, 22, 10.5, '#9a8a76', 'left', 700);
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  rr(ctx, ox, 34, ow, 15, 8); ctx.fill();
  const oilFrac = Math.max(0, Math.min(1, state.oil / 100));
  const og = ctx.createLinearGradient(ox, 0, ox + ow, 0);
  og.addColorStop(0, state.oil < 25 ? '#ff5d47' : '#e07f2e');
  og.addColorStop(1, state.oil < 25 ? '#ff9a5c' : '#ffc46b');
  ctx.fillStyle = og;
  if (oilFrac > 0.01) { rr(ctx, ox, 34, ow * oilFrac, 15, 8); ctx.fill(); }
  text(ctx, `${Math.ceil(state.oil)}%`, ox + ow / 2, 42, 12.5, '#fff3d8', 'center', 800);
  if (state.oil < 25 && state.phase === 'play' && Math.floor(now / 420) % 2 === 0) {
    text(ctx, 'FLAME DYING!', ox + ow / 2, 22, 12, '#ff8f7a', 'center', 800);
  }
}

function drawSidebar(ctx, state, lay, width, height, now) {
  const th = THEMES[state.theme];
  const x = lay.sideX;
  const y = lay.hudH + 8;
  const w = lay.sideW;
  const h = height - y - 14;
  panel(ctx, th, x, y, w, h, 16);
  text(ctx, 'MAP OF THE DEEP', x + 18, y + 26, 15, '#ffd98f', 'left', 800, 'Georgia, serif');
  const exploredPct = Math.round((state.explored.size / (state.maze.cols * state.maze.rows)) * 100);
  text(ctx, `${exploredPct}% charted`, x + w - 18, y + 26, 12.5, '#cbb8a0', 'right', 600);

  // Parchment minimap.
  const mapX = x + 16;
  const mapY = y + 44;
  const mapW = w - 32;
  const mapH = Math.min(h * 0.34, mapW * (state.maze.rows / state.maze.cols));
  const pg = ctx.createLinearGradient(mapX, mapY, mapX, mapY + mapH);
  pg.addColorStop(0, '#2b2118'); pg.addColorStop(1, '#1c150f');
  ctx.fillStyle = pg;
  rr(ctx, mapX, mapY, mapW, mapH, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,143,0.35)'; ctx.lineWidth = 1.4;
  rr(ctx, mapX, mapY, mapW, mapH, 10); ctx.stroke();
  const cw = mapW / state.maze.cols;
  const ch = mapH / state.maze.rows;
  for (const cell of state.maze.cells) {
    if (!state.explored.has(cell.y * state.maze.cols + cell.x)) continue;
    const cx = mapX + cell.x * cw;
    const cy = mapY + cell.y * ch;
    ctx.fillStyle = 'rgba(232,205,160,0.2)';
    ctx.fillRect(cx, cy, cw, ch);
    ctx.strokeStyle = 'rgba(255,217,143,0.75)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    if (cell.walls.n) { ctx.moveTo(cx, cy); ctx.lineTo(cx + cw, cy); }
    if (cell.walls.w) { ctx.moveTo(cx, cy); ctx.lineTo(cx, cy + ch); }
    if (cell.y === state.maze.rows - 1 && cell.walls.s) { ctx.moveTo(cx, cy + ch); ctx.lineTo(cx + cw, cy + ch); }
    if (cell.x === state.maze.cols - 1 && cell.walls.e) { ctx.moveTo(cx + cw, cy); ctx.lineTo(cx + cw, cy + ch); }
    ctx.stroke();
  }
  const dot = (cellX, cellY, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(mapX + (cellX + 0.5) * cw, mapY + (cellY + 0.5) * ch, r || 3.4, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const p of state.portals) if (state.explored.has(p.y * state.maze.cols + p.x)) dot(p.x, p.y, '#c792ff', 3.6);
  if (!state.hasKey && state.explored.has(state.keyPos.y * state.maze.cols + state.keyPos.x)) dot(state.keyPos.x, state.keyPos.y, '#ffd166', 4);
  dot(state.exit.x, state.exit.y, '#52ffa8', 4.4);
  for (const wr of state.wraiths) {
    if (state.explored.has(Math.round(wr.y) * state.maze.cols + Math.round(wr.x))) dot(wr.x, wr.y, '#ff5d7a', 3.2);
  }
  const pulse = 3.6 + Math.sin(now * 0.008) * 1.1;
  dot(state.player.x, state.player.y, '#ffffff', pulse);
  dot(state.player.x, state.player.y, '#ffb454', 2.2);

  // Objective + legend.
  let ly = mapY + mapH + 30;
  text(ctx, state.hasKey ? 'OBJECTIVE — REACH THE EXIT' : 'OBJECTIVE — FIND THE BRASS KEY',
    x + 18, ly, 13, state.hasKey ? '#7dffb0' : '#ffd166', 'left', 800);
  ly += 26;
  const legend = [
    ['#8ff1ff', 'Gem — chain them for combo x5'],
    ['#ffcf8a', 'Oil flask — +35% flame'],
    ['#c792ff', 'Rune portal — folds the maze'],
    ['#ff8fa0', 'Wraith — touch spills 12% oil'],
    ['#e8cda0', 'Crate + rune plate — opens gate'],
    ['#ffb0a0', 'Spike trap — −16% oil'],
  ];
  for (const [color, label] of legend) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(x + 26, ly, 4.5, 0, Math.PI * 2); ctx.fill();
    text(ctx, label, x + 40, ly, 13, '#e6d9c4', 'left', 550);
    ly += 21;
  }
  ly += 6;
  ctx.strokeStyle = 'rgba(255,217,143,0.22)';
  ctx.beginPath(); ctx.moveTo(x + 18, ly); ctx.lineTo(x + w - 18, ly); ctx.stroke();
  ly += 24;
  const controls = [
    'WASD / arrows — walk',
    'Shift — hurry (burns more oil)',
    'Click a corridor — pathfind there',
    'Push crates onto the rune plate',
    'R — restart depth · Enter — go on',
  ];
  for (const line of controls) {
    text(ctx, line, x + 18, ly, 12.5, '#b7a68c', 'left', 550);
    ly += 19;
  }
  // Message banner pinned to the sidebar foot.
  if (state.message) {
    const bh = 64;
    const by = y + h - bh - 14;
    ctx.fillStyle = 'rgba(255,180,84,0.13)';
    rr(ctx, x + 14, by, w - 28, bh, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(255,180,84,0.45)'; ctx.lineWidth = 1.3;
    rr(ctx, x + 14, by, w - 28, bh, 12); ctx.stroke();
    wrapText(ctx, state.message, x + 26, by + 20, w - 52, 13.5, '#ffe2b0');
  }
}

function wrapText(ctx, str, x, y, maxW, size, color) {
  ctx.font = `600 ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  const words = str.split(' ');
  let line = '';
  let ly = y;
  for (const word of words) {
    const testLine = line ? `${line} ${word}` : word;
    if (ctx.measureText(testLine).width > maxW && line) {
      ctx.fillText(line, x, ly);
      line = word;
      ly += size + 5;
    } else line = testLine;
  }
  if (line) ctx.fillText(line, x, ly);
}

function star(ctx, cx, cy, r, filled, now, idx) {
  const pop = filled ? 1 + Math.max(0, Math.sin(now * 0.006 - idx)) * 0.06 : 1;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(pop, pop);
  if (filled) glowDot(ctx, 0, 0, r * 1.7, 'rgba(255,205,80,0.4)');
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.46;
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const sx = Math.cos(a) * rad;
    const sy = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
  }
  ctx.closePath();
  if (filled) {
    const grad = ctx.createLinearGradient(0, -r, 0, r);
    grad.addColorStop(0, '#fff0b8'); grad.addColorStop(0.55, '#ffd166'); grad.addColorStop(1, '#e09a2e');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = '#fff6d8'; ctx.lineWidth = 1.8; ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1.6; ctx.stroke();
  }
  ctx.restore();
}

function drawOverlay(ctx, state, width, height, now) {
  const th = THEMES[state.theme];
  if (state.phase === 'play') return;
  ctx.fillStyle = 'rgba(4,3,10,0.58)';
  ctx.fillRect(0, 0, width, height);
  const cx = (width - Math.min(322, Math.max(244, width * 0.24))) / 2;
  const cy = height / 2;
  if (state.phase === 'title') {
    drawTorch(ctx, cx - 190, cy - 118, 64, now, 1.1);
    drawTorch(ctx, cx + 190, cy - 118, 64, now, 2.2);
    text(ctx, 'LANTERN DEEP', cx + 2, cy - 112 + 2, 58, 'rgba(0,0,0,0.7)', 'center', 800, 'Georgia, serif');
    text(ctx, 'LANTERN DEEP', cx, cy - 112, 58, '#ffd98f', 'center', 800, 'Georgia, serif');
    text(ctx, 'a maze that remembers your light', cx, cy - 66, 19, '#e6d9c4', 'center', 550, 'Georgia, serif');
    panel(ctx, th, cx - 300, cy - 34, 600, 196, 18);
    const lines = [
      'You are the keeper. Five depths of stone, wraiths and rune-portals',
      'stand between you and the dawn. Find the brass key, open the',
      'EXIT gate, and escape before your lantern oil burns out.',
      '',
      'Chain gems for combo points · push crates onto rune plates ·',
      'step through portals · earn up to ★★★ on every depth.',
    ];
    lines.forEach((line, i) => text(ctx, line, cx, cy + 2 + i * 25, 15.5, '#efe3cc', 'center', 550));
    const pulse = 0.75 + Math.sin(now * 0.005) * 0.25;
    ctx.globalAlpha = pulse;
    text(ctx, '—  CLICK OR PRESS ENTER TO DESCEND  —', cx, cy + 196, 17, '#ffb454', 'center', 800);
    ctx.globalAlpha = 1;
    return;
  }
  const pw = 520;
  const ph = state.phase === 'win' ? 380 : 300;
  panel(ctx, th, cx - pw / 2, cy - ph / 2, pw, ph, 20);
  if (state.phase === 'win' && state.winStats) {
    const s = state.winStats;
    text(ctx, `DEPTH ${state.level} ESCAPED`, cx, cy - ph / 2 + 48, 32, '#7dffb0', 'center', 800, 'Georgia, serif');
    text(ctx, state.cfg.name, cx, cy - ph / 2 + 80, 15, '#cbb8a0', 'center', 600);
    for (let i = 0; i < 3; i++) {
      star(ctx, cx + (i - 1) * 86, cy - ph / 2 + 138, i === 1 ? 40 : 33, i < state.stars, now, i);
    }
    const rows = [
      ['Time', `${formatTime(s.time)}  (par ${formatTime(s.par)})`, s.timeBonus ? `+${s.timeBonus}` : ''],
      ['Oil left', `${s.oil}%`, `+${s.oilBonus}`],
      ['Gems', `${s.gems}/${s.gemsTotal}${s.gemBonus ? '  — full set!' : ''}`, s.gemBonus ? `+${s.gemBonus}` : ''],
      ['Best combo', `x${Math.max(1, s.combo)}`, ''],
      ['TOTAL SCORE', String(s.score), ''],
    ];
    rows.forEach(([label, value, bonus], i) => {
      const ry = cy - ph / 2 + 196 + i * 30;
      const last = i === rows.length - 1;
      text(ctx, label, cx - 200, ry, last ? 17 : 15, last ? '#ffd98f' : '#b7a68c', 'left', last ? 800 : 600);
      text(ctx, value, cx + 40, ry, last ? 20 : 15.5, last ? '#ffe6a3' : '#efe3cc', 'left', last ? 800 : 650);
      if (bonus) text(ctx, bonus, cx + 200, ry, 14, '#7dffb0', 'right', 700);
    });
    const pulse = 0.75 + Math.sin(now * 0.005) * 0.25;
    ctx.globalAlpha = pulse;
    text(ctx, 'CLICK OR PRESS ENTER — NEXT DEPTH', cx, cy + ph / 2 - 34, 16, '#ffb454', 'center', 800);
    ctx.globalAlpha = 1;
  } else if (state.phase === 'lose') {
    text(ctx, 'THE FLAME DIED', cx, cy - 92, 36, '#ff8f7a', 'center', 800, 'Georgia, serif');
    text(ctx, `Depth ${state.level} · ${state.cfg.name} keeps its secrets… this time.`, cx, cy - 48, 15.5, '#e6d9c4', 'center', 550);
    const tips = [
      'Wrong turns burn oil — chart the map as you go.',
      'Wraiths drink 12% oil a touch. Give them a wide berth.',
      'Portals and the iron-gate shortcut save precious steps.',
    ];
    tips.forEach((line, i) => text(ctx, line, cx, cy + 2 + i * 27, 14.5, '#cbb8a0', 'center', 550));
    const pulse = 0.75 + Math.sin(now * 0.005) * 0.25;
    ctx.globalAlpha = pulse;
    text(ctx, 'CLICK OR PRESS ENTER — RELIGHT & RETRY', cx, cy + 112, 16, '#ffb454', 'center', 800);
    ctx.globalAlpha = 1;
  }
}

export function render(ctx, state, width, height, now) {
  const lay = layout(width, height, state.maze);
  drawBackground(ctx, state, width, height, now);
  ctx.save();
  if (state.shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  drawFloor(ctx, state, lay);
  drawWalls(ctx, state, lay);
  drawEntities(ctx, state, lay, now);
  drawParticles(ctx, state, lay);
  ctx.restore();
  // Warm lantern vignette over the play field.
  const { px, py } = center(lay, state.player.x, state.player.y);
  const vg = ctx.createRadialGradient(px, py, lay.cell * 3.2, px, py, Math.max(width, height) * 0.72);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(2,2,8,0.34)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, width, height);
  if (state.hitFlash > 0) {
    ctx.fillStyle = `rgba(255,60,80,${(state.hitFlash * 0.16).toFixed(3)})`;
    ctx.fillRect(0, 0, width, height);
  }
  if (state.oil < 22 && state.phase === 'play') {
    const pulse = 0.1 + Math.sin(now * 0.006) * 0.06;
    const rg = ctx.createRadialGradient(width / 2, height / 2, height * 0.32, width / 2, height / 2, height * 0.78);
    rg.addColorStop(0, 'rgba(0,0,0,0)');
    rg.addColorStop(1, `rgba(120,10,10,${pulse.toFixed(3)})`);
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, width, height);
  }
  drawHud(ctx, state, lay, width, now);
  drawSidebar(ctx, state, lay, width, height, now);
  drawOverlay(ctx, state, width, height, now);
  return lay;
}
