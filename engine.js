// Game rules only: no drawing, sound or DOM, so test.js can play the levels.
import { LEVELS } from './levels.js';

export const TILE = 40, VIEW_W = 960, VIEW_H = 540, STEP = 1 / 120;
const GRAVITY = 2100, RUN = 275, JUMP = 800, SPRING = 1120, STOMP_BOUNCE = 520;
const SIZES = { tuktuk: [64, 62], shawarma: [44, 58], pigeon: [42, 30], pot: [30, 34], slipper: [40, 20], ball: [30, 30] };
const SPEEDS = { tuktuk: 95, shawarma: 135, pigeon: 80, ball: 130 };
export const POINTS = { star: 100, tuktuk: 200, shawarma: 300, pigeon: 250, slipper: 150, ball: 150, pot: 0, boss: 3000, spareKit: 500, life: 1000 };

const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

export function newGame() {
  const s = { score: 0, lives: 3, status: 'play', events: [] };
  loadLevel(s, 0);
  return s;
}

export function loadLevel(s, index) {
  const L = LEVELS[index], t = TILE;
  s.level = index;
  s.theme = L.theme;
  s.time = 0;
  s.solids = L.ground.map(([a, b, y]) => ({ x: a * t, y: y * t, w: (b - a) * t, h: 900 }));
  s.platforms = L.platforms.map(([x, w, y]) => ({ x: x * t, y: y * t, w: w * t, h: 16 }));
  s.springs = L.springs.map(([x, y]) => ({ x: x * t, y: y * t - 18, w: 44, h: 18, squash: 0 }));
  s.stars = L.stars.flatMap(([x, y, n]) => Array.from({ length: n }, (_, i) => ({ x: (x + i) * t + 8, y: y * t + 6, w: 24, h: 24 })));
  s.kits = L.kits.map(([x, y]) => ({ x: x * t + 4, y: y * t + 10, w: 32, h: 26 }));
  s.parcels = L.parcels.map(([x, y]) => ({ x: x * t, y: y * t, w: t, h: t, open: false, bump: 0 }));
  s.enemies = L.enemies.map(([type, x, y]) => {
    const [w, h] = SIZES[type], ground = L.ground.find(g => x >= g[0] && x < g[1]);
    const e = { type, w, h, x: x * t, y: y * t - h, dir: -1, t: x, baseY: y * t - h };
    if (type === 'pot') Object.assign(e, { mode: 'hang', wait: 0, floor: ground[2] * t });
    else if (type === 'slipper') Object.assign(e, { startX: e.x, wait: 0 });
    else if (type === 'pigeon') { e.min = e.x - 110; e.max = e.x + 110; }
    else { e.min = Math.max(ground[0] * t, e.x - 240); e.max = Math.min(ground[1] * t - w, e.x + 240); }
    return e;
  });
  s.width = L.ground.at(-1)[1] * t;
  s.goal = { x: L.goal * t, y: L.ground.at(-1)[2] * t - 130, w: 70, h: 130 };
  s.checkpoint = { x: L.checkpoint * t, y: s.solids.find(g => L.checkpoint * t >= g.x && L.checkpoint * t < g.x + g.w).y, on: false };
  s.arena = L.arena ? { left: L.arena * t, right: s.width, floor: L.ground.at(-1)[2] * t } : null;
  s.boss = s.arena && { x: s.arena.left + 640, y: 90, w: 130, h: 96, hp: 5, mode: 'wait', t: 0, dir: -1, safe: 0 };
  s.spawn = { x: 60, y: L.ground[0][2] * t - 70 };
  spawnPlayer(s);
  s.events.push({ type: 'level' });
}

function spawnPlayer(s) {
  s.player = { ...s.spawn, w: 34, h: 70, vx: 0, vy: 0, dir: 1, grounded: false, coyote: 0, buffer: 0, hurt: false, safe: 1.5, run: 0 };
  if (s.boss?.hp > 0) Object.assign(s.boss, { x: s.arena.left + 640, y: 90, mode: 'wait', t: 0 });
  s.camera = Math.max(0, Math.min(s.width - VIEW_W, s.player.x - VIEW_W * 0.4));
}

function add(s, points, at, type) {
  s.score += points;
  s.events.push({ type, points, x: at.x + at.w / 2, y: at.y });
}

function loseLife(s) {
  s.lives--;
  s.events.push({ type: 'die' });
  if (s.lives <= 0) s.status = 'over';
  else spawnPlayer(s);
}

function hit(s, by) {
  const p = s.player;
  if (p.safe > 0) return;
  s.events.push({ type: 'scream' });
  if (by?.type === 'tuktuk') driverSpeaks(s, by);
  if (p.hurt) return loseLife(s);
  p.hurt = true;
  p.safe = 1.6;
  p.vy = -380;
  s.events.push({ type: 'hit', x: p.x + p.w / 2, y: p.y });
}

const driverSpeaks = (s, e) => s.events.push({ type: 'driver', x: e.x + e.w / 2, y: e.y });

// True when the player is dropping onto the top part of the target.
const stomping = (p, e) => p.vy > 0 && p.y + p.h < e.y + e.h * 0.6;

function movePlayer(s, input, dt) {
  const p = s.player, want = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const rate = (p.grounded ? 2400 : 1700) * dt;
  p.vx += Math.max(-rate, Math.min(rate, want * RUN - p.vx));
  if (want) p.dir = want;
  p.coyote = p.grounded ? 0.09 : p.coyote - dt;
  p.buffer = input.jump && !p.held ? 0.12 : p.buffer - dt;
  p.held = input.jump;
  if (p.buffer > 0 && p.coyote > 0) {
    p.vy = -JUMP; p.buffer = p.coyote = 0; p.cut = true;
    s.events.push({ type: 'jump', x: p.x + p.w / 2, y: p.y + p.h });
  }
  if (p.cut && !input.jump && p.vy < -300) p.vy = -300; // letting go early makes a short hop
  if (p.vy >= 0) p.cut = false;
  p.vy = Math.min(900, p.vy + GRAVITY * dt);

  p.x += p.vx * dt;
  for (const g of s.solids) if (overlap(p, g)) { p.x = p.vx > 0 ? g.x - p.w : g.x + g.w; p.vx = 0; }
  const fighting = s.boss?.hp > 0 && s.boss.mode !== 'wait';
  p.x = Math.max(fighting ? s.arena.left : 0, Math.min(s.width - p.w, p.x));

  const feet = p.y + p.h, top = p.y, wasGrounded = p.grounded;
  p.y += p.vy * dt;
  p.grounded = false;
  if (p.vy >= 0) for (const g of [...s.solids, ...s.platforms, ...s.parcels]) {
    if (p.x < g.x + g.w && p.x + p.w > g.x && feet <= g.y + 0.01 && p.y + p.h >= g.y) {
      p.y = g.y - p.h; p.vy = 0; p.grounded = true;
    }
  }
  for (const g of s.parcels) {
    g.bump = Math.max(0, g.bump - dt * 5);
    if (p.vy < 0 && p.x < g.x + g.w && p.x + p.w > g.x && top >= g.y + g.h && p.y <= g.y + g.h) {
      p.y = g.y + g.h; p.vy = 60; p.cut = false; g.bump = 1;
      if (g.open) s.events.push({ type: 'land', x: g.x + 20, y: p.y });
      else { g.open = true; add(s, POINTS.star, g, 'star'); }
      break;
    }
  }
  if (p.grounded && !wasGrounded) s.events.push({ type: 'land', x: p.x + p.w / 2, y: p.y + p.h });
  p.run = p.grounded && Math.abs(p.vx) > 20 ? p.run + Math.abs(p.vx) * dt : 0;
  p.safe -= dt;
}

function moveBoss(s, dt) {
  const b = s.boss, p = s.player, a = s.arena, rage = 1 + (5 - b.hp) * 0.12;
  b.t += dt; b.safe -= dt;
  const next = mode => { b.mode = mode; b.t = 0; };
  if (b.mode === 'wait') {
    if (p.x > a.left + 60) { next('hover'); s.events.push({ type: 'boss' }); }
    return;
  }
  if (b.mode === 'hover') {
    const target = Math.max(a.left, Math.min(a.right - b.w, p.x + p.w / 2 - b.w / 2));
    const dx = target - b.x;
    b.x += Math.sign(dx) * Math.min(Math.abs(dx), 230 * rage * dt);
    b.y += (90 + Math.sin(b.t * 4) * 14 - b.y) * Math.min(1, 6 * dt);
    if (Math.abs(dx) > 4) b.dir = Math.sign(dx);
    if (b.t > 2.2 / rage) next('aim');
  } else if (b.mode === 'aim') { // a pause to warn before the dive
    if (b.t > 0.45) next('dive');
  } else if (b.mode === 'dive') {
    b.y += 720 * rage * dt;
    if (b.y + b.h >= a.floor) { b.y = a.floor - b.h; next('rest'); s.events.push({ type: 'slam', x: b.x + b.w / 2, y: a.floor }); }
  } else if (b.mode === 'rest') {
    if (b.t > 1.6) next('rise');
  } else {
    b.y -= 420 * dt;
    if (b.y <= 90) next('hover');
  }
  if (!overlap(p, b)) return;
  if (stomping(p, b) && b.safe <= 0) {
    p.vy = -STOMP_BOUNCE - 100;
    p.safe = Math.max(p.safe, 0.6);
    b.hp--; b.safe = 1;
    if (b.hp <= 0) add(s, POINTS.boss, b, 'bossdown');
    else { next('rise'); s.events.push({ type: 'bosshit', x: b.x + b.w / 2, y: b.y }); }
  } else if (b.safe <= 0) hit(s);
}

// A pot hangs until the player comes close, wobbles as a warning, falls, breaks, and is later replaced.
function movePot(e, p, dt) {
  e.wait -= dt;
  if (e.mode === 'hang' && Math.abs(e.x - p.x - p.vx * 0.5) < 60) { e.mode = 'wobble'; e.wait = 0.35; }
  else if (e.mode === 'wobble' && e.wait <= 0) { e.mode = 'fall'; e.vy = 0; }
  else if (e.mode === 'fall') {
    e.vy += 1500 * dt; e.y += e.vy * dt;
    if (e.y + e.h >= e.floor) { e.y = e.floor - e.h; e.mode = 'broken'; e.hidden = true; e.wait = 2.5; }
  } else if (e.mode === 'broken' && e.wait <= 0) { e.mode = 'hang'; e.hidden = false; e.y = e.baseY; }
}

// A slipper flies left, then a new one follows after a pause.
function moveSlipper(e, dt) {
  e.wait -= dt;
  e.hidden = e.wait > 0;
  if (e.hidden) return;
  e.x -= 290 * dt;
  if (e.x < e.startX - 720) { e.x = e.startX; e.wait = 1.4; }
}

export function step(s, input, dt = STEP) {
  if (s.status !== 'play') return;
  s.time += dt;
  movePlayer(s, input, dt);
  const p = s.player;
  if (p.y > VIEW_H + 80) return loseLife(s);

  for (const sp of s.springs) {
    sp.squash = Math.max(0, sp.squash - dt * 4);
    if (p.vy >= 0 && overlap({ ...p, h: p.h + 1 }, sp)) { p.vy = -SPRING; p.cut = false; p.grounded = false; p.coyote = 0; sp.squash = 1; s.events.push({ type: 'spring' }); }
  }
  s.stars = s.stars.filter(o => !overlap(p, o) || add(s, POINTS.star, o, 'star'));
  s.kits = s.kits.filter(o => {
    if (!overlap(p, o)) return true;
    add(s, p.hurt ? 0 : POINTS.spareKit, o, 'kit');
    p.hurt = false;
    return false;
  });

  for (const e of s.enemies) {
    e.t += dt;
    if (Math.abs(e.x - p.x) > 1100) continue;
    if (e.type === 'pot') movePot(e, p, dt);
    else if (e.type === 'slipper') moveSlipper(e, dt);
    else {
      e.x += e.dir * SPEEDS[e.type] * dt;
      if (e.x < e.min) { e.x = e.min; e.dir = 1; }
      if (e.x > e.max) { e.x = e.max; e.dir = -1; }
    }
    if (e.type === 'ball') e.y = e.baseY - Math.abs(Math.sin(e.t * 3.2)) * 75;
    if (e.type === 'pigeon') e.y = e.baseY + Math.sin(e.t * 2.5) * 22;
    if (e.hidden || !overlap(p, e)) continue;
    if (e.type !== 'pot' && stomping(p, e)) {
      if (e.type === 'tuktuk') driverSpeaks(s, e);
      e.dead = true; p.vy = -STOMP_BOUNCE; add(s, POINTS[e.type], e, 'stomp'); }
    else { hit(s, e); if (s.player !== p) return; }
  }
  s.enemies = s.enemies.filter(e => !e.dead);
  if (s.boss?.hp > 0) { moveBoss(s, dt); if (s.player !== p || s.status !== 'play') return; }

  if (!s.checkpoint.on && p.x > s.checkpoint.x) {
    s.checkpoint.on = true;
    s.spawn = { x: s.checkpoint.x, y: s.checkpoint.y - p.h };
    s.events.push({ type: 'checkpoint' });
  }
  const target = Math.max(0, Math.min(s.width - VIEW_W, p.x - VIEW_W * 0.4 + p.dir * 50));
  s.camera += (target - s.camera) * Math.min(1, 6 * dt);

  if (!(s.boss?.hp > 0) && overlap(p, s.goal)) {
    s.score += Math.max(0, Math.floor(120 - s.time)) * 10;
    if (s.level === LEVELS.length - 1) { s.score += s.lives * POINTS.life; s.status = 'won'; }
    else { const hurt = p.hurt; loadLevel(s, s.level + 1); s.player.hurt = hurt; }
  }
}

// The most points anyone can earn, used to reject impossible leaderboard scores.
export function maxScore() {
  return LEVELS.reduce((sum, L) => sum + 1200 + L.kits.length * POINTS.spareKit + L.parcels.length * POINTS.star
    + L.stars.reduce((n, a) => n + a[2] * POINTS.star, 0)
    + L.enemies.reduce((n, e) => n + POINTS[e[0]], 0), POINTS.boss + 3 * POINTS.life);
}
