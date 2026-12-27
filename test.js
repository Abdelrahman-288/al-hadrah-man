// Run with: node test.js
import assert from 'node:assert';
import { newGame, loadLevel, step, maxScore, STEP } from './engine.js';
import { cleanName } from './leaderboard.js';
import { LEVELS } from './levels.js';

function bot(s) {
  const p = s.player, front = p.x + p.w, b = s.boss;
  if (b?.hp > 0 && b.mode !== 'wait') {
    const mid = p.x + p.w / 2, dx = b.x + b.w / 2 - mid;
    if (b.mode === 'rest') return { right: dx > 8, left: dx < -8, jump: Math.abs(dx) < 175 && (p.grounded || p.vy < 0) };
    const right = b.mode === 'hover' ? mid < (s.arena.left + s.arena.right) / 2 : dx < 0;
    return { right, left: !right, jump: false };
  }
  const floor = [...s.solids, ...s.platforms];
  const under = x => floor.some(g => x > g.x && x < g.x + g.w && g.y >= p.y + p.h - 1);
  const gap = !under(front + 8);
  const wall = s.solids.some(g => g.x > p.x && g.x - front < 45 && g.y < p.y + p.h - 1);
  const foe = s.enemies.some(e => e.x + e.w > p.x && e.x - front < 85 && Math.abs(e.y + e.h - p.y - p.h) < 90);
  return { right: true, jump: p.grounded ? gap || wall || foe : p.vy < 0 };
}

LEVELS.forEach((L, i) => {
  const s = newGame();
  if (i) loadLevel(s, i);
  s.lives = 40;
  for (let t = 0; t < 400 && s.level === i && s.status === 'play'; t += STEP) step(s, bot(s));
  console.log(L.name, 'lives used', 40 - s.lives, 'x', Math.round(s.player.x / 40), s.status);
  assert(s.level > i || s.status === 'won', `${L.name} was not finished`);
});

// The driver only talks when he hits the player, not when he is stomped.
const d = newGame();
d.events.length = 0;
d.enemies = [{ type: 'tuktuk', x: 300, y: 378, w: 64, h: 62, dir: 1, t: 0, min: 0, max: 9999 }];
Object.assign(d.player, { x: 310, y: 315, vy: 400, safe: 0 });
step(d, {});
assert(d.enemies.length === 0 && d.events.some(e => e.type === 'stomp') && !d.events.some(e => e.type === 'driver'));

// A parcel hit from below pays out once.
const q = newGame(), box = q.parcels[0];
for (let n = 0; n < 2; n++) { Object.assign(q.player, { x: box.x, y: box.y + 42, vy: -700 }); step(q, { jump: true }); }
assert(box.open && q.score === 100);

// First hit swaps the face, second costs a life, a kit heals.
const s = newGame();
const touch = () => { s.player.safe = 0; s.enemies = [{ type: 'tuktuk', x: s.player.x, y: s.player.y + 20, w: 36, h: 38, dir: 1, t: 0, min: 0, max: 9999 }]; step(s, {}); };
s.events.length = 0; touch(); assert(s.player.hurt && s.lives === 3);
assert(['scream', 'driver'].every(type => s.events.some(e => e.type === type)));
s.enemies = []; s.kits = [{ x: s.player.x, y: s.player.y, w: 30, h: 30 }]; step(s, {}); assert(!s.player.hurt && s.lives === 4);
touch(); touch(); assert.equal(s.lives, 3);
s.lives = 1; s.player.y = 9999; step(s, {}); assert.equal(s.status, 'over');
assert.equal(cleanName('  a/b.#[x]   سارة and more text'), 'abx سارة and mor');
console.log('all good, highest possible score', maxScore());
