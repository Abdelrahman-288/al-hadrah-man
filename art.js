// Draws the world. The hero is rendered once from the 3D model into flat frames.
import * as THREE from './vendor/three.module.min.js';
import { buildHero } from './hero.js';
import { VIEW_W, VIEW_H } from './engine.js';
import { LEVELS } from './levels.js';

const RUN_FRAMES = 10, UNITS = 3.9, SPRITE_H = 106, SPRITE_W = 88;
const frames = { normal: {}, hurt: {} };

export async function loadHero() {
  const hero = await buildHero();
  const gl = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  gl.setSize(SPRITE_W * 3, SPRITE_H * 3);
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight(0xfff0d0, 2.2);
  sun.position.set(2.5, 5, 4);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a86a8, 2.1), sun, hero.group);
  hero.group.rotation.y = 0.6;
  const half = UNITS * SPRITE_W / SPRITE_H / 2;
  const cam = new THREE.OrthographicCamera(-half, half, UNITS - 0.1, -0.1, 0.1, 20);
  cam.position.z = 8;
  const shoot = (pose, t) => {
    hero.pose(pose, t);
    gl.render(scene, cam);
    const c = document.createElement('canvas');
    c.width = gl.domElement.width; c.height = gl.domElement.height;
    c.getContext('2d').drawImage(gl.domElement, 0, 0);
    return c;
  };
  for (const face of ['normal', 'hurt']) {
    hero.setHurt(face === 'hurt');
    frames[face] = {
      idle: [shoot('idle', 0)], jump: [shoot('jump', 0)],
      run: Array.from({ length: RUN_FRAMES }, (_, i) => shoot('run', i / RUN_FRAMES * Math.PI * 2 / 11)),
    };
  }
  gl.dispose();
  gl.forceContextLoss();
}

const THEMES = {
  city: { sky: ['#ff9d6c', '#ffd9a0'], far: '#c9705f', near: '#8c4a5b', ground: '#5a3a52', top: '#e07a5f', plank: '#3f7d8c' },
  harbor: { sky: ['#101a3d', '#2b4a78'], far: '#1b2c58', near: '#14213f', ground: '#34435f', top: '#8fa3b8', plank: '#a8683c' },
  festival: { sky: ['#1b1740', '#5b3a7d'], far: '#352a63', near: '#281f4d', ground: '#46507e', top: '#eef4ff', plank: '#b8455a' },
};
// Steady pseudo-random numbers, so scenery stays put from frame to frame.
const rnd = n => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };

function box(c, x, y, w, h, r, fill) { c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); }
function disc(c, x, y, r, fill) { c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
function shape(c, fill, ...pts) { c.fillStyle = fill; c.beginPath(); pts.forEach(([x, y]) => c.lineTo(x, y)); c.fill(); }

function starShape(c, x, y, r, fill) {
  c.fillStyle = fill; c.beginPath();
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? r * 0.5 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  c.fill();
}

function background(c, s, th, now) {
  const g = c.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, th.sky[0]); g.addColorStop(1, th.sky[1]);
  c.fillStyle = g; c.fillRect(0, 0, VIEW_W, VIEW_H);
  if (s.theme === 'city') disc(c, 700, 250, 62, '#fff1c9');
  else {
    for (let i = 0; i < 50; i++) disc(c, rnd(i) * VIEW_W, rnd(i + 90) * 280, 0.6 + rnd(i + 7), '#ffffffaa');
    disc(c, 780, 90, 30, '#fdf3d0');
  }
  for (const [depth, color, base, size] of [[0.2, th.far, 230, 110], [0.45, th.near, 320, 130]]) {
    const shift = s.camera * depth, first = Math.floor(shift / size);
    for (let i = first; i < first + VIEW_W / size + 2; i++) {
      const x = i * size - shift, h = rnd(i + depth * 99) * 110, y = base - h + 40, w = size * (0.72 + rnd(i + 5) * 0.2);
      c.fillStyle = color; c.fillRect(x, y, w, VIEW_H - y);
      if (rnd(i + 31) > 0.5) c.fillRect(x + w * 0.3, y - 22, w * 0.25, 22);
      c.fillStyle = '#ffd98a';
      for (let k = 0; k < 15; k++) if (rnd(i * 17 + k) > 0.62) c.fillRect(x + 12 + (k % 3) * w * 0.29, y + 16 + Math.floor(k / 3) * 28, 9, 12);
    }
  }
  if (s.theme === 'harbor') {
    c.fillStyle = '#16305c'; c.fillRect(0, 430, VIEW_W, 110);
    for (let i = 0; i < 26; i++) box(c, (rnd(i) * 1300 - s.camera * 0.3 % 1300 + 1300) % 1300 - 100, 442 + rnd(i + 3) * 90, 30 + rnd(i + 8) * 50 + Math.sin(now * 2 + i) * 8, 3, 2, i % 3 ? '#ffd98a66' : '#9fd8ff66');
  }
  if (s.theme === 'festival') {
    for (let i = Math.floor(s.camera * 0.6 / 240); i < s.camera * 0.6 / 240 + 5; i++) {
      const x = i * 240 - s.camera * 0.6 + 60;
      for (let k = 0; k < 4; k++) shape(c, '#1d5a50', [x, 230 + k * 45], [x - 28 - k * 17, 300 + k * 48], [x + 28 + k * 17, 300 + k * 48]);
      for (let k = 0; k < 14; k++) { const v = rnd(k + i * 3); disc(c, x + (rnd(k * 7 + i) - 0.5) * (20 + v * 110), 265 + v * 175, 3, Math.sin(now * 3 + k) > -0.3 ? ['#ffe08a', '#ff8f7a', '#8fe3ff'][k % 3] : '#3d7a6a'); }
    }
  }
}

function world(c, s, th, now) {
  for (const g of s.solids) {
    c.fillStyle = th.ground; c.fillRect(g.x, g.y, g.w, VIEW_H - g.y + 20);
    c.fillStyle = '#00000022';
    for (let x = g.x + 14; x < g.x + g.w - 30; x += 74) c.fillRect(x, g.y + 34 + (x / 74 | 0) % 2 * 22, 44, 9);
    box(c, g.x - 4, g.y, g.w + 8, 13, 5, th.top);
  }
  for (const p of s.platforms) {
    box(c, p.x, p.y, p.w, 16, 6, th.plank);
    c.fillStyle = '#ffffff40'; c.fillRect(p.x + 6, p.y + 3, p.w - 12, 3);
    c.fillStyle = '#0003'; for (let x = p.x + 38; x < p.x + p.w - 10; x += 40) c.fillRect(x, p.y, 3, 16);
  }
  for (const b of s.parcels) { // a wrapped parcel tied with string, torn open once used
    const y = b.y - b.bump * 9;
    box(c, b.x + 1, y + 1, 38, 38, 5, b.open ? '#8d8296' : '#4fb3a5');
    if (b.open) { shape(c, '#5d546b', [b.x + 6, y + 6], [b.x + 34, y + 6], [b.x + 29, y + 15], [b.x + 20, y + 10], [b.x + 11, y + 16]); continue; }
    c.fillStyle = '#fff6dc'; c.fillRect(b.x + 17, y + 1, 6, 38); c.fillRect(b.x + 1, y + 17, 38, 6);
    disc(c, b.x + 13, y + 1, 6, '#fff6dc'); disc(c, b.x + 27, y + 1, 6, '#fff6dc');
  }
  for (const p of s.springs) {
    const h = 18 - p.squash * 11, y = p.y + 18 - h;
    c.strokeStyle = '#dfe6f5'; c.lineWidth = 3; c.beginPath();
    for (let i = 0; i <= 6; i++) c.lineTo(p.x + 8 + (i % 2) * 28, y + 5 + i * (h - 5) / 6);
    c.stroke(); box(c, p.x, y, p.w, 7, 4, '#ff6b4a');
  }
  const k = s.checkpoint;
  c.fillStyle = '#dfe6f5'; c.fillRect(k.x, k.y - 96, 5, 96);
  box(c, k.x - 13, k.y - 116, 31, 26, 8, k.on ? '#ffe08a' : '#6d7694');
  if (k.on) disc(c, k.x + 2, k.y - 103, 34, '#ffe08a33');
  for (const o of s.stars) starShape(c, o.x + 12, o.y + 12 + Math.sin(now * 4 + o.x) * 3, 13, '#ffd34d');
  for (const o of s.kits) {
    const y = o.y + Math.sin(now * 3) * 3;
    box(c, o.x + 10, y - 6, 12, 10, 4, '#d7dbe6'); box(c, o.x, y, 32, 26, 6, '#fffdf5');
    c.fillStyle = '#2faa6a'; c.fillRect(o.x + 13, y + 5, 6, 16); c.fillRect(o.x + 8, y + 10, 16, 6);
  }
  goal(c, s, now);
}

// The way out of each level is a hot-air balloon.
function goal(c, s, now) {
  const { x, y } = s.goal, locked = s.boss?.hp > 0, bob = locked ? 0 : Math.sin(now * 2) * 5;
  c.globalAlpha = locked ? 0.35 : 1;
  c.strokeStyle = '#fff6dc'; c.lineWidth = 2; c.beginPath();
  c.moveTo(x + 8, y + 10 + bob); c.lineTo(x + 18, y + 94 + bob); c.moveTo(x + 62, y + 10 + bob); c.lineTo(x + 52, y + 94 + bob); c.stroke();
  disc(c, x + 35, y - 22 + bob, 56, '#e8bf4a');
  c.fillStyle = '#ff6b4a'; c.beginPath(); c.ellipse(x + 35, y - 22 + bob, 22, 56, 0, 0, 7); c.fill();
  box(c, x + 12, y + 92 + bob, 46, 34, 6, '#a8683c');
  c.globalAlpha = 1;
}

function enemy(c, e, now) {
  const m = e.x + e.w / 2, y = e.y;
  c.save(); c.translate(m, y); c.scale(-e.dir, 1); // drawn facing left
  if (e.type === 'tuktuk') { // three-quarter view: the front on the left, the open side on the right
    const puff = now * 2 % 1, orange = '#f39a1f', black = '#1b1e27';
    disc(c, 35 + puff * 12, 46 - puff * 8, 2 + puff * 4, `rgba(255,255,255,${0.4 - puff * 0.4})`);
    const wheel = (x, y, w, h) => { c.fillStyle = '#0c0d12'; c.beginPath(); c.ellipse(x, y, w, h, 0, 0, 7); c.fill(); c.fillStyle = '#8d94a3'; c.beginPath(); c.ellipse(x, y, w * 0.4, h * 0.45, 0, 0, 7); c.fill(); };
    wheel(-24, 55, 4, 7); wheel(25, 53, 5, 9);
    c.translate(0, Math.sin(now * 30) * 0.7); // engine rattle
    shape(c, black, [6, 3], [24, 3], [32, 9], [33, 50], [8, 56]);
    shape(c, '#59606f', [13, 13], [27, 14], [28, 38], [13, 40]); // open side
    shape(c, '#7a3146', [18, 27], [28, 27], [28, 38], [18, 39]); // back seat
    shape(c, '#3a3f4d', [-27, 5], [-21, 0], [20, 0], [32, 8], [32, 12], [10, 7]); // soft roof
    box(c, -33, 3, 44, 31, 7, orange);
    box(c, -29, 7, 36, 19, 4, '#2c3a47'); // windscreen
    disc(c, -9, 15, 4.5, '#b98262'); shape(c, '#3f9c8c', [-17, 26], [-14, 20], [-4, 20], [-1, 26]);
    shape(c, '#ffffff2e', [-27, 9], [-19, 9], [-25, 25], [-27, 25]);
    c.strokeStyle = '#0c0d12'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-12, 26); c.lineTo(0, 14); c.stroke();
    shape(c, black, [-33, 31], [11, 31], [10, 48], [2, 56], [-23, 56], [-32, 48]);
    shape(c, '#343947', [-31, 41], [-20, 45], [-22, 54], [-30, 47]); shape(c, '#343947', [9, 41], [-2, 45], [0, 54], [8, 47]);
    box(c, -31, 28, 9, 3.5, 1, '#d8431f'); box(c, 0, 28, 9, 3.5, 1, '#d8431f');
    for (const x of [-25, 3]) { disc(c, x, 37, 5, '#aeb6c4'); disc(c, x, 37, 3.6, '#fffbe0'); }
    disc(c, -36, 9, 3.2, black); disc(c, 14, 10, 3.2, black);
    wheel(-11, 53, 4, 9);
    c.fillStyle = '#4b5263'; c.beginPath(); c.ellipse(-11, 47, 7, 5, 0, Math.PI, 0); c.fill(); // mudguard
  } else if (e.type === 'pot') {
    if (e.mode === 'broken') {
      for (const [x, y, r] of [[-14, 30, 5], [-3, 28, 6], [10, 30, 5]]) shape(c, '#c4633f', [x - r, y + 4], [x, y - r], [x + r, y + 4]);
      disc(c, 2, 31, 4, '#4a3024');
    } else {
      if (e.mode === 'wobble') c.rotate(Math.sin(now * 45) * 0.16);
      for (const [x, y] of [[-8, -8], [8, -8], [0, -15]]) { c.strokeStyle = '#3c9a5f'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 8); c.lineTo(x, y); c.stroke(); disc(c, x, y, 6, '#ff7fa5'); disc(c, x, y, 2.5, '#ffe08a'); }
      shape(c, '#c4633f', [-12, 10], [12, 10], [8, 34], [-8, 34]); box(c, -15, 5, 30, 8, 3, '#dd7b52');
    }
  } else if (e.type === 'slipper') {
    c.translate(0, 10); c.rotate(-now * 13);
    c.fillStyle = '#2d6fb0'; c.beginPath(); c.ellipse(0, 0, 20, 8, 0, 0, 7); c.fill();
    c.fillStyle = '#8fc7ee'; c.beginPath(); c.ellipse(0, -1, 17, 5.5, 0, 0, 7); c.fill();
    c.strokeStyle = '#ff6b4a'; c.lineWidth = 5; c.beginPath(); c.arc(-6, 0, 8, Math.PI, 0); c.stroke();
  } else if (e.type === 'ball') {
    c.translate(0, 15); c.rotate(now * 6);
    disc(c, 0, 0, 15, '#f7f7f2');
    for (let i = 0; i < 5; i++) { const a = i * Math.PI * 0.4; disc(c, Math.cos(a) * 11, Math.sin(a) * 11, 3, '#2b3147'); }
    disc(c, 0, 0, 4.5, '#2b3147');
  } else if (e.type === 'shawarma') { // a spinning skewer of meat on little legs
    const k = Math.sin(now * 16) * 4;
    box(c, -13, 51, 11, 7 + k / 3, 3, '#2b3147'); box(c, 3, 51, 11, 7 - k / 3, 3, '#2b3147');
    c.fillStyle = '#cfd6e4'; c.fillRect(-1.5, -9, 3, 60);
    box(c, -17, 47, 34, 6, 3, '#cfd6e4');
    c.save();
    c.beginPath(); c.moveTo(-22, 4); c.quadraticCurveTo(0, -3, 22, 4); c.lineTo(11, 48); c.lineTo(-11, 48); c.closePath();
    c.fillStyle = '#a4562c'; c.fill(); c.clip();
    for (let i = 0; i < 7; i++) { // slices slide sideways, so it looks like it is turning
      const y = 5 + i * 6.5, shift = (now * 45 + i * 17) % 30;
      for (let x = -52; x < 30; x += 30) { box(c, x + shift, y, 17, 4, 2, '#d98a4b'); box(c, x + shift + 19, y + 1, 7, 3, 1.5, '#74371b'); }
    }
    c.restore();
    disc(c, 0, -3, 7, '#d9412f'); shape(c, '#3c9a5f', [-5, -8], [0, -13], [5, -8]); // tomato on top
    disc(c, -9, 19, 5, '#fff'); disc(c, 4, 19, 5, '#fff'); disc(c, -11, 20, 2.4, '#222'); disc(c, 2, 20, 2.4, '#222');
    c.strokeStyle = '#2b1a12'; c.lineWidth = 3; c.beginPath(); c.moveTo(-15, 11); c.lineTo(-6, 14); c.moveTo(10, 11); c.lineTo(1, 14); c.moveTo(-9, 32); c.quadraticCurveTo(-3, 27, 4, 32); c.stroke();
  } else bird(c, 1, Math.sin(now * 14), false);
  c.restore();
}

// Shared by the small pigeons and the boss. Origin is the top middle.
function bird(c, k, flap, angry) {
  c.save(); c.scale(k, k);
  shape(c, '#5b6785', [10, 12], [27, 8], [25, 20]);
  c.fillStyle = '#8791ad'; c.beginPath(); c.ellipse(2, 17, 17, 12, 0, 0, 7); c.fill();
  disc(c, -12, 8, 9, '#4e8f86'); shape(c, '#f0a03c', [-19, 6], [-28, 10], [-19, 13]);
  disc(c, -14, 6, 3.4, '#fff'); disc(c, -15, 6, 1.7, '#222');
  c.strokeStyle = '#222'; c.lineWidth = 2; c.beginPath(); c.moveTo(-19, 1); c.lineTo(-11, 4); c.stroke();
  shape(c, '#5b6785', [-6, 14], [13, 14], [7, 14 - flap * 17]);
  if (angry) for (const x of [-14, -10, -6]) shape(c, '#ffd34d', [x - 2, 0], [x, -6], [x + 2, 0]);
  c.restore();
}

function boss(c, s, now) {
  const b = s.boss;
  if (!(b?.hp > 0)) return;
  if (b.safe > 0 && Math.floor(now * 16) % 2) return;
  c.save();
  c.translate(b.x + b.w / 2 + (b.mode === 'aim' ? Math.sin(now * 60) * 4 : 0), b.y);
  if (b.mode === 'aim') { c.globalAlpha = 0.35; c.fillStyle = '#ff6b4a'; c.fillRect(-b.w / 2, b.h, b.w, s.arena.floor - b.y - b.h); c.globalAlpha = 1; }
  c.scale(-b.dir, 1);
  bird(c, 3.2, b.mode === 'rest' ? -0.2 : Math.sin(now * 10), true);
  if (b.mode === 'rest') for (let i = 0; i < 3; i++) starShape(c, -38 + Math.cos(now * 4 + i * 2.1) * 34, -10 + Math.sin(now * 4 + i * 2.1) * 8, 8, '#ffd34d');
  c.restore();
}

function player(c, s, now) {
  const p = s.player;
  const set = frames[p.hurt ? 'hurt' : 'normal'];
  const img = !p.grounded ? set.jump[0] : p.run ? set.run[Math.floor(p.run / 17) % RUN_FRAMES] : set.idle[0];
  c.save(); c.translate(p.x + p.w / 2, p.y + p.h + 4); c.scale(p.dir, 1);
  if (p.safe > 0 && Math.floor(now * 14) % 2) c.globalAlpha = 0.45;
  c.drawImage(img, -SPRITE_W / 2, -SPRITE_H, SPRITE_W, SPRITE_H);
  c.restore();
}

// A speech bubble whose tail points at (x, y).
function bubble(c, text, x, y, size) {
  c.font = `700 ${size}px "Trebuchet MS", Tahoma, system-ui, sans-serif`;
  const w = c.measureText(text).width + 28, h = size + 20;
  shape(c, '#fff', [x - 8, y - 13], [x + 8, y - 13], [x, y]);
  box(c, x - w / 2, y - 12 - h, w, h, 14, '#fff');
  c.fillStyle = '#24304f'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(text, x, y - 11 - h / 2);
}

function hud(c, s, fx) {
  box(c, 12, 10, VIEW_W - 24, 34, 10, '#24304fd9');
  c.font = '700 17px "Trebuchet MS", system-ui, sans-serif'; c.textBaseline = 'middle';
  const put = (text, x, align, color = '#fff6dc') => { c.textAlign = align; c.fillStyle = color; c.fillText(text, x, 28); };
  put(`Score ${s.score}`, 28, 'left', '#ffd34d');
  put(`Lives ${s.lives}`, 230, 'left');
  put(s.player.hurt ? 'Hurt! Find a first-aid kit' : LEVELS[s.level].name, VIEW_W / 2 + 20, 'center', s.player.hurt ? '#ffab96' : '#fff6dc');
  put(`Time ${Math.floor(s.time)}`, VIEW_W - 28, 'right');
  if (s.boss?.hp > 0 && s.boss.mode !== 'wait') for (let i = 0; i < 5; i++) box(c, VIEW_W / 2 - 122 + i * 50, 54, 44, 10, 5, i < s.boss.hp ? '#ff6b4a' : '#24304f');
  if (fx.banner > 0) {
    c.globalAlpha = Math.min(1, fx.banner * 2); c.textAlign = 'center'; c.fillStyle = '#fff6dc'; c.strokeStyle = '#24304f'; c.lineWidth = 8; c.lineJoin = 'round';
    c.font = '700 46px "Trebuchet MS", system-ui, sans-serif';
    c.strokeText(LEVELS[s.level].name, VIEW_W / 2, 190); c.fillText(LEVELS[s.level].name, VIEW_W / 2, 190); c.globalAlpha = 1;
  }
}

export function draw(c, s, fx, now) {
  const th = THEMES[s.theme];
  background(c, s, th, now);
  c.save();
  c.translate(-Math.round(s.camera) + fx.shake * Math.sin(now * 90) * 8, fx.shake * Math.cos(now * 70) * 6);
  world(c, s, th, now);
  for (const e of s.enemies) {
    if (e.type === 'pot') { box(c, e.x - 12, e.baseY + e.h, 54, 7, 3, '#dfe6f5'); c.fillStyle = '#dfe6f5'; for (let x = -10; x < 40; x += 12) c.fillRect(e.x + x, e.baseY + e.h, 3, 16); } // balcony
    if (!e.hidden || e.mode === 'broken') enemy(c, e, now);
  }
  boss(c, s, now);
  player(c, s, now);
  for (const p of fx.bits) { c.globalAlpha = Math.min(1, p.life * 3); disc(c, p.x, p.y, p.r, p.color); }
  c.globalAlpha = 1;
  c.font = '700 17px "Trebuchet MS", system-ui, sans-serif'; c.textAlign = 'center'; c.fillStyle = '#fff'; c.strokeStyle = '#24304f'; c.lineWidth = 4;
  for (const t of fx.texts) { c.strokeText(t.text, t.x, t.y); c.fillText(t.text, t.x, t.y); }
  for (const b of fx.bubbles) bubble(c, b.text, b.x, b.y, 26);
  if (fx.scream > 0) bubble(c, 'AHHHHHHH!', s.player.x + 17 + (Math.random() - 0.5) * 4, s.player.y - 44, 24);
  c.restore();
  if (s.theme === 'festival') for (let i = 0; i < 45; i++) disc(c, (rnd(i) * 1100 + Math.sin(now + i) * 20 - s.camera * 0.5 % 1100 + 1100) % 1100 - 60, (rnd(i + 40) * 560 + now * (24 + rnd(i) * 30)) % 560, 1.5 + rnd(i + 2) * 2, '#ffffffbb');
  hud(c, s, fx);
}
