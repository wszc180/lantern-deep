// Lantern Deep 3D — first-person lantern maze.
// You are the keeper: descend five themed depths in true 3D, find the
// brass key, open the glowing EXIT portal and escape before the oil
// dies. Wraiths patrol and hunt, gems pay, the parchment minimap charts
// everywhere you have been. Three.js is vendored; every texture is
// painted on canvas and every sound synthesized — no network, no assets.
import * as THREE from 'three';
import { generateMaze, pathTo, farthestCell, scatter, mulberry32, DIRS } from './maze.js';
import { ensureAudio, sfx } from './audio.js';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const BASE_SEED = Number(params.get('seed') || 7);
const CELL = 4, WALL_H = 3.4, EYE = 1.62;

const THEMES = [
  { name: 'EMBER DEEP', cols: 13, rows: 10, par: 105, gems: 7, wraiths: 2, fog: 0x0a0605, fogD: 0.052, wall: '#5d4a3c', trim: 0xff9a3c, floor: '#3d2c22', light: 0xffb36b, accent: 0xff8c3a },
  { name: 'VERDANT RUIN', cols: 14, rows: 11, par: 120, gems: 8, wraiths: 2, fog: 0x04100a, fogD: 0.05, wall: '#4a5d43', trim: 0x9fe870, floor: '#2c3a28', light: 0xcfffa8, accent: 0x7ee06b },
  { name: 'FROST VAULT', cols: 15, rows: 11, par: 135, gems: 8, wraiths: 3, fog: 0x050a14, fogD: 0.048, wall: '#46617d', trim: 0x8fd8ff, floor: '#26384a', light: 0xbfe6ff, accent: 0x5fc4ff },
  { name: 'GILDED TOMB', cols: 16, rows: 12, par: 150, gems: 9, wraiths: 3, fog: 0x100a03, fogD: 0.046, wall: '#6e5a33', trim: 0xffd34d, floor: '#40341c', light: 0xffe08a, accent: 0xffc94d },
  { name: 'VIOLET VOID', cols: 17, rows: 12, par: 170, gems: 10, wraiths: 4, fog: 0x0d0518, fogD: 0.045, wall: '#54406e', trim: 0xc99aff, floor: '#322448', light: 0xd9b8ff, accent: 0xb47aff },
];

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(SHOT ? 1 : Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, 1, 0.1, 120);
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// ---------- procedural textures ----------
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * f), g = Math.min(255, ((n >> 8) & 255) * f), b = Math.min(255, (n & 255) * f);
  return `rgb(${r|0},${g|0},${b|0})`;
}
function brickTexture(base, seed) {
  const rand = mulberry32(seed);
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = shade(base, 0.42); g.fillRect(0, 0, w, h);
    const bh = 64, bw = 128;
    for (let row = 0; row < h / bh; row++) {
      const off = (row % 2) * bw / 2;
      for (let col = -1; col < w / bw + 1; col++) {
        const x = col * bw + off, y = row * bh;
        g.fillStyle = shade(base, 0.82 + rand() * 0.42);
        g.fillRect(x + 3, y + 3, bw - 6, bh - 6);
        g.fillStyle = 'rgba(255,255,255,0.13)';
        g.fillRect(x + 3, y + 3, bw - 6, 5);
        g.fillStyle = 'rgba(0,0,0,0.35)';
        g.fillRect(x + 3, y + bh - 9, bw - 6, 6);
        for (let i = 0; i < 26; i++) {
          g.fillStyle = rand() > 0.5 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.07)';
          g.fillRect(x + 6 + rand() * (bw - 14), y + 6 + rand() * (bh - 14), 2 + rand() * 5, 2);
        }
        if (rand() > 0.72) {
          g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 1.6; g.beginPath();
          let cx = x + 20 + rand() * (bw - 40), cy = y + 4; g.moveTo(cx, cy);
          while (cy < y + bh - 6) { cy += 9 + rand() * 10; cx += (rand() - 0.5) * 16; g.lineTo(cx, cy); }
          g.stroke();
        }
      }
    }
  });
}
function floorTexture(base, seed) {
  const rand = mulberry32(seed);
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = shade(base, 0.5); g.fillRect(0, 0, w, h);
    const s = 128;
    for (let y = 0; y < h / s; y++) for (let x = 0; x < w / s; x++) {
      g.fillStyle = shade(base, ((x + y) % 2 ? 0.92 : 1.12) * (0.9 + rand() * 0.2));
      g.fillRect(x * s + 3, y * s + 3, s - 6, s - 6);
      g.strokeStyle = 'rgba(255,255,255,0.08)'; g.strokeRect(x * s + 10, y * s + 10, s - 20, s - 20);
      for (let i = 0; i < 40; i++) {
        g.fillStyle = rand() > 0.5 ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.05)';
        g.fillRect(x * s + rand() * s, y * s + rand() * s, 2 + rand() * 6, 2);
      }
    }
  });
}
function glowSprite(color, size) {
  const tex = canvasTex(128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.25, color);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.set(size, size, 1);
  return s;
}

// ---------- game state ----------
let level = SHOT === 'map' ? 2 : 0;
let maze, theme, group, wallBoxes = [], torches = [], pickups = [], wraiths = [];
let exitCell, keyCell, exitGroup, gateBars, portalDisc, gateOpen = 0;
let player, visited, started = false, finished = false, elapsed = 0;
let oil, score, gemsGot, hasKey, steps, distWalked, hurtAt = -99, totalScore = 0;
const keys = {};

const lantern = new THREE.PointLight(0xffb36b, 42, 26, 1.7);
lantern.castShadow = true;
lantern.shadow.mapSize.set(1024, 1024);
scene.add(lantern);
scene.add(new THREE.AmbientLight(0x33405e, 0.55));

// View-model lantern in the lower right of the frame.
const viewLantern = new THREE.Group();
{
  const metal = new THREE.MeshStandardMaterial({ color: 0x2c2418, roughness: 0.55, metalness: 0.75 });
  const glass = new THREE.MeshStandardMaterial({ color: 0xffc94d, emissive: 0xff9a2d, emissiveIntensity: 2.6, roughness: 0.2 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.105, 0.05, 10), metal);
  const top = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.1, 10), metal); top.position.y = 0.3;
  const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.072, 0.2, 10), glass); bulb.position.y = 0.15;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.012, 6, 18, Math.PI), metal);
  handle.position.y = 0.34;
  const glow = glowSprite('rgba(255,170,60,0.85)', 0.85); glow.position.y = 0.15;
  viewLantern.add(base, top, bulb, handle, glow);
  viewLantern.position.set(0.42, -0.46, -0.85);
  camera.add(viewLantern);
  scene.add(camera);
}

function cellCenter(c) { return { x: (c.x + 0.5) * CELL, z: (c.y + 0.5) * CELL }; }
function fmtTime(s) { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }

function buildLevel(lv) {
  level = lv; theme = THEMES[lv % THEMES.length];
  if (group) { scene.remove(group); group.traverse((o) => { o.geometry?.dispose?.(); }); }
  group = new THREE.Group(); scene.add(group);
  wallBoxes = []; torches = []; pickups = []; wraiths = []; gateOpen = 0;
  scene.fog = new THREE.FogExp2(theme.fog, theme.fogD);
  scene.background = new THREE.Color(theme.fog);
  lantern.color.set(theme.light);

  const seed = BASE_SEED * 1000 + lv * 77 + 13;
  maze = generateMaze(theme.cols, theme.rows, seed);
  const rand = mulberry32(seed * 3 + 5);
  const start = { x: 0, y: theme.rows - 1 };
  exitCell = farthestCell(maze, start).cell;
  keyCell = farthestCell(maze, exitCell).cell;
  if (keyCell.x === start.x && keyCell.y === start.y) keyCell = farthestCell(maze, start).cell;

  const wallTex = brickTexture(theme.wall, seed); wallTex.repeat.set(2, 1.6);
  const floorTex = floorTexture(theme.floor, seed + 1);
  floorTex.repeat.set(theme.cols * 2, theme.rows * 2);
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.92, bumpMap: wallTex, bumpScale: 0.6 });
  const trimMat = new THREE.MeshStandardMaterial({ color: theme.trim, emissive: theme.trim, emissiveIntensity: 0.28, roughness: 0.4 });
  const pillarMat = new THREE.MeshStandardMaterial({ map: brickTexture(theme.wall, seed + 9), roughness: 0.9 });

  const W = theme.cols * CELL, D = theme.rows * CELL;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.85 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(W / 2, 0, D / 2); floor.receiveShadow = true;
  const ceilTex = floorTexture(theme.floor, seed + 2); ceilTex.repeat.set(theme.cols * 2, theme.rows * 2);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 1 }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(W / 2, WALL_H, D / 2);
  group.add(floor, ceil);

  const seenSeg = new Set();
  const wallGeoH = new THREE.BoxGeometry(CELL + 0.42, WALL_H, 0.42);
  const wallGeoV = new THREE.BoxGeometry(0.42, WALL_H, CELL + 0.42);
  const trimGeoH = new THREE.BoxGeometry(CELL + 0.44, 0.07, 0.46);
  const trimGeoV = new THREE.BoxGeometry(0.46, 0.07, CELL + 0.44);
  for (const c of maze.cells) {
    const segs = [];
    if (c.walls.n) segs.push(['h', c.x, c.y]);
    if (c.walls.s) segs.push(['h', c.x, c.y + 1]);
    if (c.walls.w) segs.push(['v', c.x, c.y]);
    if (c.walls.e) segs.push(['v', c.x + 1, c.y]);
    for (const [kind, gx, gy] of segs) {
      const k = `${kind}${gx},${gy}`;
      if (seenSeg.has(k)) continue; seenSeg.add(k);
      const px = kind === 'h' ? (gx + 0.5) * CELL : gx * CELL;
      const pz = kind === 'h' ? gy * CELL : (gy + 0.5) * CELL;
      const mesh = new THREE.Mesh(kind === 'h' ? wallGeoH : wallGeoV, wallMat);
      mesh.position.set(px, WALL_H / 2, pz);
      mesh.castShadow = mesh.receiveShadow = true;
      const trim = new THREE.Mesh(kind === 'h' ? trimGeoH : trimGeoV, trimMat);
      trim.position.set(px, WALL_H - 0.32, pz);
      group.add(mesh, trim);
      wallBoxes.push(kind === 'h'
        ? { minX: px - CELL / 2 - 0.21, maxX: px + CELL / 2 + 0.21, minZ: pz - 0.21, maxZ: pz + 0.21 }
        : { minX: px - 0.21, maxX: px + 0.21, minZ: pz - CELL / 2 - 0.21, maxZ: pz + CELL / 2 + 0.21 });
    }
  }
  const pillarGeo = new THREE.CylinderGeometry(0.3, 0.36, WALL_H, 8);
  for (let gy = 0; gy <= theme.rows; gy++) for (let gx = 0; gx <= theme.cols; gx++) {
    if (rand() > 0.4) continue;
    const p = new THREE.Mesh(pillarGeo, pillarMat);
    p.position.set(gx * CELL, WALL_H / 2, gy * CELL);
    p.castShadow = p.receiveShadow = true;
    group.add(p);
  }

  for (const s of scatter(maze, rand, 6, start, 2)) {
    const c = maze.at(s.x, s.y);
    const dirs = DIRS.filter((d) => c.walls[d.wall]);
    if (!dirs.length) continue;
    const d = dirs[Math.floor(rand() * dirs.length)];
    const ctr = cellCenter(s);
    const tx = ctr.x + d.x * (CELL / 2 - 0.42), tz = ctr.z + d.y * (CELL / 2 - 0.42);
    const bracket = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 0.62, 6),
      new THREE.MeshStandardMaterial({ color: 0x3a2a18, roughness: 0.8 }));
    bracket.position.set(tx, 2.05, tz); bracket.rotation.z = d.x * 0.35; bracket.rotation.x = -d.y * 0.35;
    const flame = glowSprite('rgba(255,150,50,0.9)', 1.25);
    flame.position.set(tx - d.x * 0.14, 2.48, tz - d.y * 0.14);
    const light = new THREE.PointLight(theme.accent, 14, 13, 1.8);
    light.position.copy(flame.position);
    group.add(bracket, flame, light);
    torches.push({ flame, light, phase: rand() * 9 });
  }

  {
    const n = 700, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = rand() * W; pos[i * 3 + 1] = 0.2 + rand() * 2.9; pos[i * 3 + 2] = rand() * D; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    group.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffd9a0, size: 0.035, transparent: true, opacity: 0.55 })));
  }

  buildExit(); buildPickups(rand, start); buildWraiths(rand, start);

  const sc = cellCenter(start);
  player = { x: sc.x, z: sc.z, yaw: Math.PI, pitch: 0, cell: { ...start } };
  let bestYaw = Math.PI, bestLen = -1;
  for (const d of DIRS) {
    if (maze.at(start.x, start.y).walls[d.wall]) continue;
    let len = 0, cx = start.x, cy = start.y;
    while (maze.at(cx, cy) && !maze.at(cx, cy).walls[d.wall]) { cx += d.x; cy += d.y; len++; }
    if (len > bestLen) { bestLen = len; bestYaw = Math.atan2(-d.x, -d.y); }
  }
  player.yaw = bestYaw;
  visited = new Set(); markVisited();
  oil = 100; score = 0; gemsGot = 0; hasKey = false; steps = 0; distWalked = 0;
  elapsed = 0; finished = false;
  $('subtitle').textContent = `DEPTH ${lv + 1} · ${theme.name}`;
  $('st-par').textContent = fmtTime(theme.par);
  $('objective').textContent = '🗝 Find the brass key, then reach the EXIT.';
  updateHud();
}

function buildExit() {
  const ctr = cellCenter(exitCell);
  exitGroup = new THREE.Group();
  exitGroup.position.set(ctr.x, 0, ctr.z);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.13, 12, 40),
    new THREE.MeshStandardMaterial({ color: 0x1d5c3a, emissive: 0x2dff8f, emissiveIntensity: 1.5, roughness: 0.3, metalness: 0.4 }));
  ring.position.y = 1.55;
  portalDisc = new THREE.Mesh(new THREE.CircleGeometry(1.18, 36),
    new THREE.MeshBasicMaterial({ color: 0x1fae62, transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
  portalDisc.position.y = 1.55;
  const glow = glowSprite('rgba(60,255,150,0.8)', 4.2); glow.position.y = 1.55;
  const light = new THREE.PointLight(0x3dff96, 20, 14, 1.8); light.position.y = 1.7;
  const signTex = canvasTex(512, 128, (g) => {
    g.fillStyle = 'rgba(4,26,14,0.92)'; g.fillRect(0, 0, 512, 128);
    g.strokeStyle = '#2dff8f'; g.lineWidth = 6; g.strokeRect(8, 8, 496, 112);
    g.fillStyle = '#baffd9'; g.font = 'bold 76px Georgia'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = '#2dff8f'; g.shadowBlur = 22; g.fillText('EXIT', 256, 68);
  });
  signTex.wrapS = signTex.wrapT = THREE.ClampToEdgeWrapping;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.48),
    new THREE.MeshBasicMaterial({ map: signTex, transparent: true, side: THREE.DoubleSide }));
  sign.position.y = 3.05;
  gateBars = new THREE.Group();
  const barMat = new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.45, metalness: 0.85 });
  for (let i = -3; i <= 3; i++) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.9, 6), barMat);
    bar.position.set(i * 0.34, 1.45, 0.1);
    gateBars.add(bar);
  }
  const cross = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.1), barMat);
  cross.position.set(0, 1.5, 0.1); gateBars.add(cross);
  exitGroup.add(ring, portalDisc, glow, light, sign, gateBars);
  // Face the portal toward the corridor you arrive from.
  const open = DIRS.find((d) => !maze.at(exitCell.x, exitCell.y).walls[d.wall]);
  if (open) exitGroup.rotation.y = Math.atan2(open.x, open.y);
  group.add(exitGroup);
}

function buildPickups(rand, start) {
  const gold = new THREE.MeshStandardMaterial({ color: 0xd8a83c, emissive: 0x9a6a10, emissiveIntensity: 0.7, roughness: 0.25, metalness: 0.9 });
  {
    const ctr = cellCenter(keyCell);
    const key = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.075, 10, 24), gold);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.85, 8), gold);
    shaft.rotation.z = Math.PI / 2; shaft.position.x = 0.68;
    const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.3, 0.09), gold); tooth1.position.set(0.92, -0.16, 0);
    const tooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.22, 0.09), gold); tooth2.position.set(1.08, -0.12, 0);
    const glow = glowSprite('rgba(255,200,70,0.9)', 2.6);
    const light = new THREE.PointLight(0xffc94d, 10, 9, 1.8);
    key.add(ring, shaft, tooth1, tooth2, glow, light);
    key.position.set(ctr.x, 1.35, ctr.z);
    group.add(key);
    pickups.push({ kind: 'key', cell: keyCell, obj: key, taken: false });
  }
  const gemColors = [0x39d5ff, 0xff5fa2, 0x8dff57, 0xb47aff, 0xffc94d];
  scatter(maze, rand, theme.gems, start, 3).forEach((s, i) => {
    const ctr = cellCenter(s);
    const col = gemColors[i % gemColors.length];
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.34),
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.15, roughness: 0.15, metalness: 0.2, flatShading: true }));
    gem.scale.y = 1.55;
    const holder = new THREE.Group();
    holder.add(gem, glowSprite('rgba(160,220,255,0.75)', 1.7));
    holder.position.set(ctr.x, 1.15, ctr.z);
    group.add(holder);
    pickups.push({ kind: 'gem', cell: s, obj: holder, spin: gem, taken: false });
  });
  for (const s of scatter(maze, rand, 4, start, 3)) {
    const ctr = cellCenter(s);
    const flask = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0x8a4d16, emissive: 0xcc6a10, emissiveIntensity: 0.45, roughness: 0.35, metalness: 0.5 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 0.72, 10), mat);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, 0.28, 8), mat);
    neck.position.y = 0.48;
    flask.add(body, neck, glowSprite('rgba(255,160,60,0.8)', 1.9));
    flask.position.set(ctr.x, 0.85, ctr.z);
    group.add(flask);
    pickups.push({ kind: 'oil', cell: s, obj: flask, taken: false });
  }
}

function buildWraiths(rand, start) {
  for (const s of scatter(maze, rand, theme.wraiths, start, 6)) {
    const g = new THREE.Group();
    const robe = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.9, 10, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x14101f, roughness: 0.95, side: THREE.DoubleSide, transparent: true, opacity: 0.96 }));
    robe.position.y = 0.95;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 12),
      new THREE.MeshStandardMaterial({ color: 0x1d1830, roughness: 0.85 }));
    head.position.y = 2.02;
    const hornMat = new THREE.MeshStandardMaterial({ color: 0xd8cfb8, roughness: 0.5 });
    g.add(robe, head);
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.62, 6), hornMat);
      horn.position.set(side * 0.3, 2.42, 0); horn.rotation.z = -side * 0.65;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff2a2a }));
      eye.position.set(side * 0.13, 2.06, 0.33);
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.55, 6),
        new THREE.MeshStandardMaterial({ color: 0x241c3d, roughness: 0.8 }));
      claw.position.set(side * 0.66, 1.25, 0.18); claw.rotation.z = side * 0.9;
      g.add(horn, eye, claw);
    }
    const glow = glowSprite('rgba(150,80,255,0.55)', 2.4); glow.position.y = 1.3;
    g.add(glow);
    const ctr = cellCenter(s);
    g.position.set(ctr.x, 0, ctr.z);
    group.add(g);
    wraiths.push({ obj: g, cell: { ...s }, x: ctr.x, z: ctr.z, path: [], repath: rand() * 2, phase: rand() * 9 });
  }
}

// ---------- HUD / minimap ----------
function updateHud() {
  $('st-time').textContent = fmtTime(elapsed);
  $('st-steps').textContent = steps;
  $('st-gems').textContent = `${gemsGot}/${theme.gems}`;
  $('st-key').textContent = hasKey ? '🗝' : '—';
  $('st-score').textContent = score;
  $('oilfill').style.width = `${Math.max(0, oil)}%`;
  $('oilfill').style.background = oil < 25 ? 'linear-gradient(90deg,#d92b2b,#ff7b2d)' : 'linear-gradient(90deg,#ff7b2d,#ffc94d)';
  drawMinimap();
}
let msgTimer = 0;
function showMsg(text) {
  const el = $('msg'); el.textContent = text; el.style.opacity = 1;
  clearTimeout(msgTimer); msgTimer = setTimeout(() => { el.style.opacity = 0; }, 2600);
  $('status').textContent = text;
}
function markVisited() {
  const pc = { x: Math.floor(player.x / CELL), y: Math.floor(player.z / CELL) };
  player.cell = pc;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = pc.x + dx, y = pc.y + dy;
    if (x >= 0 && y >= 0 && x < theme.cols && y < theme.rows) visited.add(y * theme.cols + x);
  }
}
function drawMinimap() {
  const c = $('minimap'), g = c.getContext('2d');
  const cw = c.width / theme.cols, ch = c.height / theme.rows;
  g.clearRect(0, 0, c.width, c.height);
  g.fillStyle = 'rgba(38,28,16,0.9)'; g.fillRect(0, 0, c.width, c.height);
  for (const cell of maze.cells) {
    if (!visited.has(cell.y * theme.cols + cell.x)) continue;
    g.fillStyle = 'rgba(214,178,106,0.20)';
    g.fillRect(cell.x * cw, cell.y * ch, cw, ch);
    g.strokeStyle = '#e8cf96'; g.lineWidth = 2.4; g.beginPath();
    if (cell.walls.n) { g.moveTo(cell.x * cw, cell.y * ch); g.lineTo((cell.x + 1) * cw, cell.y * ch); }
    if (cell.walls.s) { g.moveTo(cell.x * cw, (cell.y + 1) * ch); g.lineTo((cell.x + 1) * cw, (cell.y + 1) * ch); }
    if (cell.walls.w) { g.moveTo(cell.x * cw, cell.y * ch); g.lineTo(cell.x * cw, (cell.y + 1) * ch); }
    if (cell.walls.e) { g.moveTo((cell.x + 1) * cw, cell.y * ch); g.lineTo((cell.x + 1) * cw, (cell.y + 1) * ch); }
    g.stroke();
  }
  const dot = (cell, color, r) => {
    g.fillStyle = color; g.beginPath();
    g.arc((cell.x + 0.5) * cw, (cell.y + 0.5) * ch, r, 0, 7); g.fill();
  };
  if (visited.has(exitCell.y * theme.cols + exitCell.x)) dot(exitCell, '#2dff8f', 6);
  if (!hasKey && visited.has(keyCell.y * theme.cols + keyCell.x)) dot(keyCell, '#ffc94d', 5);
  for (const p of pickups) if (!p.taken && p.kind === 'gem' && visited.has(p.cell.y * theme.cols + p.cell.x)) dot(p.cell, '#7fe3ff', 3.4);
  // Player arrow.
  const px = player.x / CELL * cw, py = player.z / CELL * ch;
  g.save(); g.translate(px, py); g.rotate(Math.atan2(-Math.cos(player.yaw), -Math.sin(player.yaw)) + Math.PI / 2);
  g.fillStyle = '#fff2d0'; g.beginPath();
  g.moveTo(0, -8); g.lineTo(5.5, 6); g.lineTo(-5.5, 6); g.closePath(); g.fill(); g.restore();
  $('charted').textContent = `${Math.round(visited.size / (theme.cols * theme.rows) * 100)}%`;
}

// ---------- movement & collision ----------
function collide(x, z, r) {
  for (const b of wallBoxes) {
    const nx = Math.max(b.minX, Math.min(x, b.maxX));
    const nz = Math.max(b.minZ, Math.min(z, b.maxZ));
    const dx = x - nx, dz = z - nz;
    if (dx * dx + dz * dz < r * r) return true;
  }
  return false;
}
let bobPhase = 0, stepAcc = 0;
function movePlayer(dt) {
  const turn = (keys.ArrowLeft ? 1 : 0) - (keys.ArrowRight ? 1 : 0);
  player.yaw += turn * 2.1 * dt;
  const fwd = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const strafe = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  if (!fwd && !strafe) return;
  const hurry = keys.ShiftLeft || keys.ShiftRight;
  const speed = hurry ? 6.4 : 4.1;
  const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
  let vx = (-sin * fwd + cos * strafe), vz = (-cos * fwd - sin * strafe);
  const len = Math.hypot(vx, vz) || 1; vx = vx / len * speed * dt; vz = vz / len * speed * dt;
  const r = 0.42;
  if (!collide(player.x + vx, player.z, r)) player.x += vx;
  if (!collide(player.x, player.z + vz, r)) player.z += vz;
  const moved = Math.hypot(vx, vz);
  distWalked += moved; bobPhase += moved * 1.9; stepAcc += moved;
  steps = Math.floor(distWalked / 1.6);
  oil -= moved * (hurry ? 0.34 : 0.2);
  if (stepAcc > 1.7) { stepAcc = 0; if (started) sfx.step(hurry); }
  markVisited();
}

function updateWraiths(dt, t) {
  for (const w of wraiths) {
    w.repath -= dt;
    const pc = player.cell;
    const distCells = Math.abs(w.cell.x - pc.x) + Math.abs(w.cell.y - pc.y);
    if (w.repath <= 0 || !w.path.length) {
      w.repath = 1.6;
      const goal = distCells <= 5 ? pc
        : { x: Math.floor(Math.random() * theme.cols), y: Math.floor(Math.random() * theme.rows) };
      w.path = (pathTo(maze, w.cell, goal) || []).slice(1);
    }
    if (w.path.length) {
      const target = cellCenter(w.path[0]);
      const dx = target.x - w.x, dz = target.z - w.z;
      const d = Math.hypot(dx, dz);
      const speed = distCells <= 5 ? 2.55 : 1.55;
      if (d < 0.15) { w.cell = w.path.shift(); }
      else {
        w.x += dx / d * speed * dt; w.z += dz / d * speed * dt;
        w.obj.rotation.y = Math.atan2(dx, dz);
      }
    }
    w.obj.position.set(w.x, 0.14 + Math.sin(t * 2.2 + w.phase) * 0.1, w.z);
    const pd = Math.hypot(player.x - w.x, player.z - w.z);
    if (started && !finished && pd < 1.05 && t - hurtAt > 2.2) {
      hurtAt = t; oil -= 12; score = Math.max(0, score - 50);
      sfx.hurt(); sfx.monster();
      $('hurt').style.opacity = 1;
      setTimeout(() => { $('hurt').style.opacity = 0; }, 350);
      showMsg('👹 A wraith spills your oil! −12%');
      const dx = player.x - w.x, dz = player.z - w.z, d = Math.hypot(dx, dz) || 1;
      if (!collide(player.x + dx / d * 1.4, player.z + dz / d * 1.4, 0.42)) {
        player.x += dx / d * 1.4; player.z += dz / d * 1.4;
      }
      updateHud();
    }
  }
}

function checkPickups() {
  for (const p of pickups) {
    if (p.taken) continue;
    const d = Math.hypot(player.x - p.obj.position.x, player.z - p.obj.position.z);
    if (d > 1.25) continue;
    p.taken = true; p.obj.visible = false;
    if (p.kind === 'key') {
      hasKey = true; score += 300; sfx.key(); sfx.gate();
      $('objective').textContent = '🟢 The gate grinds open — reach the EXIT portal!';
      showMsg('🗝 Brass key! The EXIT gate opens…');
    } else if (p.kind === 'gem') {
      gemsGot++; score += 100; sfx.gem(gemsGot);
      showMsg(`◆ Gem ${gemsGot}/${theme.gems} · +100`);
    } else {
      oil = Math.min(100, oil + 35); sfx.oil();
      showMsg('🛢 Oil flask · +35%');
    }
    updateHud();
  }
  const ec = cellCenter(exitCell);
  if (Math.hypot(player.x - ec.x, player.z - ec.z) < 1.35) {
    if (hasKey && !finished) winLevel();
    else if (!hasKey && started) showMsg('🔒 Locked. Find the brass key first.');
  }
}

function winLevel() {
  finished = true;
  const timeBonus = Math.max(0, Math.round((theme.par - elapsed) * 4));
  const oilBonus = Math.round(Math.max(0, oil) * 3);
  const gemBonus = gemsGot === theme.gems ? 400 : 0;
  score += 500 + timeBonus + oilBonus + gemBonus;
  totalScore += score;
  const stars = 1 + (elapsed <= theme.par || oil >= 45 ? 1 : 0) + (gemsGot >= Math.ceil(theme.gems * 0.7) ? 1 : 0);
  sfx.win();
  document.exitPointerLock?.();
  $('win-title').textContent = level >= THEMES.length - 1 ? 'YOU ESCAPED THE DEEP!' : 'ESCAPED!';
  $('stars').textContent = '★★★'.slice(0, stars) + '☆☆☆'.slice(0, 3 - stars);
  $('win-detail').innerHTML =
    `Depth ${level + 1} · ${theme.name} — time <b>${fmtTime(elapsed)}</b> (par ${fmtTime(theme.par)}) · steps <b>${steps}</b><br>` +
    `gems <b>${gemsGot}/${theme.gems}</b> · oil left <b>${Math.max(0, Math.round(oil))}%</b> · score <b>${score}</b> (total ${totalScore})`;
  $('win-go').textContent = level >= THEMES.length - 1 ? 'CLICK TO DESCEND AGAIN' : 'CLICK FOR THE NEXT DEPTH';
  $('win').style.display = 'flex';
  updateHud();
}
function loseLevel() {
  finished = true;
  sfx.lose();
  document.exitPointerLock?.();
  $('win-title').textContent = 'THE FLAME DIES…';
  $('stars').textContent = '☆☆☆';
  $('win-detail').innerHTML = `Depth ${level + 1} · ${theme.name} — the dark takes the keeper at <b>${fmtTime(elapsed)}</b>, ${steps} steps in.<br>gems <b>${gemsGot}/${theme.gems}</b> · score <b>${score}</b>`;
  $('win-go').textContent = 'CLICK TO TRY THIS DEPTH AGAIN';
  $('win').style.display = 'flex';
}

// ---------- input ----------
addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'KeyR' && started) { buildLevel(level); showMsg('↻ Depth restarted'); }
  if (e.code === 'Enter' && !started) startGame();
  else if (e.code === 'Enter' && finished) nextAfterWin();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas || !started || finished) return;
  player.yaw -= e.movementX * 0.0023;
  player.pitch = Math.max(-1.1, Math.min(1.1, player.pitch - e.movementY * 0.0023));
});
function startGame() {
  ensureAudio();
  started = true;
  $('start').style.display = 'none';
  canvas.requestPointerLock?.();
  sfx.level();
  showMsg('🗝 Find the brass key, then reach the EXIT.');
}
function nextAfterWin() {
  const won = $('win-title').textContent !== 'THE FLAME DIES…';
  $('win').style.display = 'none';
  buildLevel(won ? (level + 1) % THEMES.length : level);
  started = true;
  canvas.requestPointerLock?.();
  sfx.level();
}
$('start').addEventListener('click', startGame);
$('win').addEventListener('click', nextAfterWin);
canvas.addEventListener('click', () => {
  if (started && !finished && document.pointerLockElement !== canvas) canvas.requestPointerLock?.();
});

// ---------- screenshot staging ----------
// ?shot=cover|map|win stages a real in-game moment for the dossier:
// same renderer, same HUD, a keeper mid-run with charted map.
function stageShot() {
  $('start').style.display = 'none';
  started = true;
  if (SHOT === 'cover' || SHOT === 'map') {
    // Stand two cells into the maze looking down a corridor, wraith in
    // frame ahead, minimap well charted, run in progress.
    const start = { x: 0, y: theme.rows - 1 };
    const path = pathTo(maze, start, exitCell) || [start];
    // Find a straight run of corridor so the shot looks down its length.
    let runAt = 0, runLen = 0;
    for (let i = 0; i + 1 < path.length; i++) {
      const dx = Math.sign(path[i + 1].x - path[i].x), dy = Math.sign(path[i + 1].y - path[i].y);
      let len = 0;
      while (i + len + 1 < path.length
        && Math.sign(path[i + len + 1].x - path[i + len].x) === dx
        && Math.sign(path[i + len + 1].y - path[i + len].y) === dy) len++;
      if (len > runLen) { runLen = len; runAt = i; }
    }
    const at = path[runAt];
    const ahead = path[Math.min(runAt + runLen, path.length - 1)];
    const ctr = cellCenter(at), actr = cellCenter(ahead);
    player.x = ctr.x; player.z = ctr.z;
    player.yaw = Math.atan2(-(actr.x - ctr.x), -(actr.z - ctr.z));
    player.pitch = -0.04;
    for (const c of path.slice(0, 16)) {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = c.x + dx, y = c.y + dy;
        if (x >= 0 && y >= 0 && x < theme.cols && y < theme.rows) visited.add(y * theme.cols + x);
      }
    }
    markVisited();
    if (wraiths[0]) {
      const wp = path[Math.min(runAt + Math.max(2, runLen - 1), path.length - 1)];
      const wc = cellCenter(wp);
      wraiths[0].x = wc.x; wraiths[0].z = wc.z; wraiths[0].cell = { ...wp };
      wraiths[0].obj.position.set(wc.x, 0.14, wc.z);
      wraiths[0].obj.lookAt(player.x, 0.14, player.z);
      wraiths[0].path = [];
    }
    elapsed = SHOT === 'map' ? 96 : 64;
    steps = SHOT === 'map' ? 141 : 86;
    distWalked = steps * 1.6;
    gemsGot = 3; score = 650; oil = SHOT === 'map' ? 58 : 66;
    showMsg(SHOT === 'map' ? '❄ Frost Vault — the key glints ahead…' : '👹 A wraith is close — combo of gems behind you');
  } else if (SHOT === 'win') {
    const ec = cellCenter(exitCell);
    const path = pathTo(maze, { x: 0, y: theme.rows - 1 }, exitCell) || [exitCell];
    const stand = cellCenter(path[Math.max(0, path.length - 2)]);
    player.x = stand.x; player.z = stand.z;
    player.yaw = Math.atan2(-(ec.x - stand.x), -(ec.z - stand.z)); player.pitch = 0.02;
    hasKey = true; gateOpen = 1;
    for (const c of maze.cells) visited.add(c.y * theme.cols + c.x);
    markVisited();
    elapsed = 88; steps = 122; gemsGot = theme.gems; oil = 54; score = 1150;
    winLevel();
  }
  updateHud();
}

// ---------- main loop ----------
buildLevel(level);
if (SHOT) stageShot();
let last = performance.now();
let shotFrames = 0;
function frame(now) {
  // Screenshot staging renders a bounded number of real frames, then
  // holds the frame so headless capture can finish.
  if (SHOT && ++shotFrames > 10) return;
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const t = now / 1000;
  if (started && !finished && !SHOT) {
    elapsed += dt;
    oil -= dt * 0.32;
    movePlayer(dt);
    checkPickups();
    if (oil <= 0) { oil = 0; loseLevel(); }
    if ((frame.n = (frame.n || 0) + 1) % 12 === 0) updateHud();
  }
  if (!SHOT) updateWraiths(dt, t);
  // Gate bars sink once the key turns.
  if (hasKey && gateOpen < 1) gateOpen = Math.min(1, gateOpen + dt * 0.55);
  if (gateBars) gateBars.position.y = -2.75 * gateOpen;
  if (portalDisc) {
    portalDisc.rotation.z = t * 0.7;
    portalDisc.material.opacity = 0.42 + Math.sin(t * 3) * 0.14;
  }
  for (const p of pickups) {
    if (p.taken) continue;
    p.obj.rotation.y = t * 1.6;
    p.obj.position.y = (p.kind === 'key' ? 1.35 : p.kind === 'gem' ? 1.15 : 0.85) + Math.sin(t * 2.4 + p.obj.position.x) * 0.09;
  }
  for (const torch of torches) {
    const f = 0.82 + Math.sin(t * 11 + torch.phase) * 0.1 + Math.sin(t * 23 + torch.phase * 2) * 0.08;
    torch.light.intensity = 14 * f;
    torch.flame.scale.set(1.25 * f, 1.45 * f, 1);
  }
  const flicker = 0.9 + Math.sin(t * 9) * 0.05 + Math.sin(t * 17.3) * 0.05;
  lantern.intensity = 42 * flicker * (0.45 + 0.55 * Math.max(0, oil) / 100);
  lantern.position.set(player.x, EYE + 0.25, player.z);
  const bob = Math.sin(bobPhase * 2) * 0.045;
  camera.position.set(player.x, EYE + bob, player.z);
  camera.rotation.order = 'YXZ';
  camera.rotation.y = player.yaw;
  camera.rotation.x = player.pitch;
  viewLantern.position.y = -0.46 + Math.sin(bobPhase * 2 + 0.6) * 0.018;
  viewLantern.rotation.z = Math.sin(bobPhase) * 0.05;
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);
window.__lantern = { get state() { return { level, oil, score, gemsGot, hasKey, steps, finished, started }; } };
