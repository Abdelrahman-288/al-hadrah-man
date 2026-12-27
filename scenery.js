// Drawing helpers and the backdrops: Al Hadrah streets, the Corniche, and a night of lanterns.
import { VIEW_W, VIEW_H } from './engine.js';

export const THEMES = {
  streets: { sky: ['#7fbfd6', '#f9e2b0'], far: '#dcc59c', walls: ['#d9b27c', '#c99a72', '#cfae8e', '#b98d6f'], trim: '#8f6a50', glass: '#6d7f86', shutter: '#5f8a78', ground: '#4a4a55', top: '#e9e4d6', plank: '#a5673f' },
  corniche: { sky: ['#101a3d', '#33568a'], far: '#1c2f5e', ground: '#5a5f73', top: '#d8c7a2', plank: '#a8683c' },
  lanterns: { night: true, sky: ['#1a1440', '#5a3570'], far: '#33265f', walls: ['#4a3768', '#553f70', '#3f3060', '#4d3560'], trim: '#2c2148', glass: '#ffcf7a', shutter: '#6b4f8a', ground: '#3b3557', top: '#e3b95c', plank: '#a13f55' },
};
const SHOPS = ['قهوة', 'فول وطعمية', 'عصير قصب', 'بقالة', 'مخبز', 'كشري'];
const CLOTHES = ['#e9e4da', '#c9574a', '#4f86a8', '#e0b04c', '#7a9a6a'];

// Steady pseudo-random numbers, so scenery stays put from frame to frame.
const rnd = n => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };

export function box(c, x, y, w, h, r, fill) { c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); }
export function rect(c, x, y, w, h, fill) { c.fillStyle = fill; c.fillRect(x, y, w, h); }
export function disc(c, x, y, r, fill) { c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
export function shape(c, fill, ...pts) { c.fillStyle = fill; c.beginPath(); pts.forEach(([x, y]) => c.lineTo(x, y)); c.fill(); }

// Calls paint(x, i) for each repeating piece of scenery that is on screen.
function along(camera, depth, size, paint) {
  const shift = camera * depth;
  for (let i = Math.floor(shift / size) - 1; i <= (shift + VIEW_W) / size; i++) paint(i * size - shift, i);
}

function dish(c, x, y, color) {
  rect(c, x - 1, y - 14, 3, 14, color);
  c.fillStyle = color; c.beginPath(); c.ellipse(x - 2, y - 17, 10, 6, -0.7, 0, 7); c.fill();
}

function flat(c, th, x, y, r, seed) {
  rect(c, x + 8, y, 30, 36, th.night && r >= 0.45 ? '#241b3d' : th.glass);
  if (r > 0.3) { rect(c, x + 2, y, 9, 36, th.shutter); rect(c, x + 35, y, 9, 36, th.shutter); }
  if (r > 0.45) { // balcony, some with washing
    rect(c, x - 3, y + 37, 52, 5, th.trim);
    rect(c, x - 3, y + 21, 52, 2, th.trim);
    for (let k = 0; k <= 6; k++) rect(c, x - 2 + k * 8, y + 22, 2, 16, th.trim);
    if (r > 0.68) for (let k = 0; k < 4; k++) rect(c, x + 1 + k * 11, y + 42, 9, 11 + (k * 7 + seed) % 4, CLOTHES[(k + seed) % 5]);
  } else if (r < 0.15) { // air conditioner
    box(c, x + 11, y + 38, 24, 13, 2, '#d5d5cf'); disc(c, x + 19, y + 44, 4, '#9a9a98');
  }
}

// An apartment block with a shop at street level.
function building(c, th, x, index, w) {
  const i = Math.abs(index), y = 95 + rnd(i) * 95;
  rect(c, x, y, w, VIEW_H - y, th.walls[Math.floor(rnd(i + 3) * 4)]);
  rect(c, x - 4, y, w + 8, 8, th.trim);
  dish(c, x + 36, y, th.trim);
  if (rnd(i + 8) > 0.4) dish(c, x + w - 40, y, th.trim);
  if (rnd(i + 12) > 0.5) box(c, x + w / 2 - 18, y - 30, 36, 30, 4, th.trim); // water tank
  for (let row = 0; y + 26 + row * 66 < 290; row++) for (let col = 0; col < 3; col++) {
    flat(c, th, x + 20 + col * (w - 40) / 3, y + 26 + row * 66, rnd(i * 31 + row * 7 + col), i * 3 + col);
  }
  const top = 380, awning = ['#a84a3f', '#3f7a6a', '#3f6590'][i % 3];
  rect(c, x + 14, top, w - 28, VIEW_H - top, th.night ? '#ffcf7a66' : '#5a4638');
  for (let k = 0; k < 8; k++) {
    const a = x + 10 + k * (w - 20) / 8, b = x + 6 + k * (w - 12) / 8;
    shape(c, k % 2 ? '#e8dfcb' : awning, [a, top], [a + (w - 20) / 8, top], [b + (w - 12) / 8, top + 20], [b, top + 20]);
  }
  box(c, x + 24, top - 28, w - 48, 27, 4, th.trim);
  c.font = '700 18px Tahoma, "Segoe UI", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffe9b8';
  c.fillText(SHOPS[i % SHOPS.length], x + w / 2, top - 14);
}

// Buildings are detailed, so each one is painted once and reused; redrawing them every frame is too slow for phones.
const painted = new Map();
function cachedBuilding(c, s, th, x, i) {
  const key = `${s.theme}${i}`;
  if (!painted.has(key)) {
    const art = document.createElement('canvas');
    art.width = 234 * 1.5; art.height = VIEW_H * 1.5;
    const a = art.getContext('2d');
    a.scale(1.5, 1.5);
    building(a, th, 10, i, 214);
    painted.set(key, art);
  }
  c.drawImage(painted.get(key), x - 10, 0, 234, VIEW_H);
}

function lantern(c, x, y, color, now) {
  rect(c, x - 1, y, 2, 14, '#e3b95c');
  disc(c, x, y + 34, 26 + Math.sin(now * 3 + x) * 2, color + '30');
  shape(c, '#e3b95c', [x, y + 12], [x + 11, y + 23], [x - 11, y + 23]);
  shape(c, color, [x - 10, y + 23], [x + 10, y + 23], [x + 13, y + 36], [x + 8, y + 50], [x - 8, y + 50], [x - 13, y + 36]);
  shape(c, '#fff3c4', [x, y + 27], [x + 5, y + 37], [x, y + 46], [x - 5, y + 37]);
  rect(c, x - 10, y + 50, 20, 4, '#e3b95c');
}

function skyline(c, s, th) {
  along(s.camera, 0.15, 90, (x, i) => { // distant blocks, with a minaret now and then
    const y = (s.theme === 'corniche' ? 245 : 120) + rnd(i + 60) * 80;
    rect(c, x, y, 78, VIEW_H, th.far);
    if (i % 5 === 0) {
      rect(c, x + 28, y - 90, 14, 90, th.far); rect(c, x + 23, y - 56, 24, 5, th.far);
      shape(c, th.far, [x + 27, y - 90], [x + 35, y - 116], [x + 43, y - 90]);
    }
    if (s.theme !== 'streets') for (let k = 0; k < 8; k++) if (rnd(i * 13 + k) > 0.5) rect(c, x + 10 + (k % 4) * 17, y + 14 + (k >> 2) * 22, 6, 8, '#ffd98a99');
  });
}

function seafront(c, cam, now) {
  rect(c, 0, 345, VIEW_W, 200, '#17386b');
  along(cam, 0.25, 70, (x, i) => box(c, x + rnd(i) * 40, 356 + rnd(i + 3) * 120, 26 + rnd(i + 8) * 40 + Math.sin(now * 2 + i) * 7, 3, 2, i % 3 ? '#ffd98a55' : '#9fd8ff55'));
  along(cam, 0.3, 330, (x, i) => { // fishing boats
    const y = 376 + rnd(i) * 22 + Math.sin(now * 1.4 + i) * 3;
    shape(c, ['#c9574a', '#3f8f86', '#d8a13f'][Math.abs(i) % 3], [x, y], [x + 92, y - 6], [x + 76, y + 18], [x + 14, y + 18]);
    rect(c, x + 8, y + 3, 76, 3, '#f3ead2'); box(c, x + 38, y - 18, 24, 17, 3, '#f3ead2');
    rect(c, x + 26, y - 46, 2.5, 46, '#f3ead2'); disc(c, x + 27, y - 47, 3, '#ffe08a');
  });
  along(cam, 0.55, 260, x => { // promenade lamps
    disc(c, x + 40, 246, 46, '#ffe08a1f'); rect(c, x + 38, 240, 5, 300, '#0e1630'); rect(c, x + 22, 240, 37, 4, '#0e1630');
    disc(c, x + 22, 249, 7, '#ffe9a8'); disc(c, x + 59, 249, 7, '#ffe9a8');
  });
  along(cam, 0.55, 46, x => { rect(c, x, 412, 46.5, 7, '#8b7f6b'); rect(c, x + 14, 419, 16, 130, '#766b5a'); });
}

export function background(c, s, now) {
  const th = THEMES[s.theme], cam = s.camera, g = c.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, th.sky[0]); g.addColorStop(1, th.sky[1]);
  rect(c, 0, 0, VIEW_W, VIEW_H, g);
  if (s.theme === 'streets') disc(c, 760, 95, 34, '#fff3c9');
  else {
    for (let i = 0; i < 50; i++) disc(c, rnd(i) * VIEW_W, rnd(i + 90) * 260, 0.6 + rnd(i + 7), '#ffffffaa');
    disc(c, 800, 95, 26, '#fdf3d0');
  }
  skyline(c, s, th);
  if (s.theme === 'corniche') return seafront(c, cam, now);

  along(cam, 0.4, 236, (x, i) => cachedBuilding(c, s, th, x, i));
  rect(c, 0, 0, VIEW_W, VIEW_H, th.night ? '#1a144040' : '#fbe8c44d'); // haze keeps the action in front
  if (!th.night) return along(cam, 0.6, 420, x => { // overhead wires
    c.strokeStyle = '#4d4038'; c.lineWidth = 1.5;
    for (const d of [0, 12]) { c.beginPath(); c.moveTo(x, 90 + d); c.quadraticCurveTo(x + 210, 140 + d, x + 420, 90 + d); c.stroke(); }
    rect(c, x - 3, 78, 6, 470, '#6b5646');
  });
  along(cam, 0.6, 300, x => { // bunting and lanterns
    const at = k => [x + k * 300, 66 + 184 * k * (1 - k)];
    c.strokeStyle = '#e3b95c'; c.lineWidth = 1.5; c.beginPath();
    for (let k = 0; k <= 20; k++) c.lineTo(...at(k / 20));
    c.stroke();
    for (let k = 0; k < 14; k++) { const [px, py] = at((k + 0.5) / 14); shape(c, ['#c9574a', '#3f9c8c', '#e3b95c', '#5f83c9'][k % 4], [px - 7, py], [px + 7, py], [px, py + 13]); }
    lantern(c, ...at(0.25), '#e0574a', now); lantern(c, ...at(0.5), '#46b8a6', now); lantern(c, ...at(0.75), '#5f8fe0', now);
  });
}
