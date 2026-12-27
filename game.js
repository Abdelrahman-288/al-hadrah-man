import { newGame, step, STEP, VIEW_W, VIEW_H } from './engine.js';
import { loadHero, draw } from './art.js';
import { shared, cleanName, topScores, submitScore } from './leaderboard.js';

const $ = id => document.getElementById(id);
const canvas = $('view'), ctx = canvas.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const input = { left: false, right: false, jump: false };
const fx = { bits: [], texts: [], bubbles: [], scream: 0, shake: 0, banner: 0 };
let game = newGame(), mode = 'loading', last = 0, owed = 0, audio, muted = false, unsent = null;

// Sound: short synthesized notes, [frequency, end frequency, seconds, wave, delay].
const SOUNDS = {
  jump: [[260, 520, 0.14, 'square']], spring: [[200, 900, 0.25, 'triangle']],
  star: [[880, 880, 0.06, 'triangle'], [1320, 1320, 0.1, 'triangle', 0.06]],
  stomp: [[240, 70, 0.14, 'square']], slam: [[90, 35, 0.35, 'sawtooth']],
  kit: [[520, 520, 0.09, 'triangle'], [660, 660, 0.09, 'triangle', 0.09], [880, 880, 0.18, 'triangle', 0.18]],
  checkpoint: [[440, 440, 0.1, 'triangle'], [740, 740, 0.2, 'triangle', 0.1]],
  die: [[400, 300, 0.15, 'square'], [280, 90, 0.4, 'square', 0.15]], boss: [[70, 180, 0.6, 'sawtooth']],
  bosshit: [[500, 100, 0.25, 'square']], bossdown: [[300, 900, 0.5, 'square']],
  won: [[523, 523, 0.14, 'triangle'], [659, 659, 0.14, 'triangle', 0.14], [784, 784, 0.14, 'triangle', 0.28], [1047, 1047, 0.45, 'triangle', 0.42]],
};
function play(name) {
  if (!audio || muted) return;
  for (const [from, to, length, wave, delay = 0] of SOUNDS[name] || []) {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + delay;
    o.type = wave;
    o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + length);
    g.gain.setValueAtTime(0.07, t); g.gain.exponentialRampToValueAtTime(0.001, t + length);
    o.connect(g).connect(audio.destination);
    o.start(t); o.stop(t + length);
  }
}

// "Ahhhhhhh": a wobbling, falling voice pitch shaped by the resonances of an open mouth.
function scream() {
  if (!audio || muted) return;
  const t = audio.currentTime, end = t + 1.1, voice = audio.createOscillator(), wobble = audio.createOscillator(), depth = audio.createGain(), out = audio.createGain();
  voice.type = 'sawtooth';
  voice.frequency.setValueAtTime(230, t); voice.frequency.linearRampToValueAtTime(390, t + 0.12); voice.frequency.linearRampToValueAtTime(190, end);
  wobble.frequency.value = 7; depth.gain.value = 14;
  wobble.connect(depth).connect(voice.frequency);
  out.gain.setValueAtTime(0.001, t); out.gain.linearRampToValueAtTime(0.5, t + 0.06); out.gain.setValueAtTime(0.5, t + 0.7); out.gain.linearRampToValueAtTime(0.001, end);
  for (const [frequency, q, level] of [[800, 7, 1], [1200, 9, 0.6], [2700, 10, 0.25]]) {
    const f = audio.createBiquadFilter(), g = audio.createGain();
    f.type = 'bandpass'; f.frequency.value = frequency; f.Q.value = q; g.gain.value = level;
    voice.connect(f).connect(g).connect(out);
  }
  out.connect(audio.destination);
  for (const o of [voice, wobble]) { o.start(t); o.stop(end); }
}

// Spoken aloud only on devices that have an Arabic voice; the bubble always shows.
const DRIVER_LINE = 'حسبي يا صاحبي';
function speakDriver() {
  const voice = window.speechSynthesis?.getVoices().filter(v => v.lang.startsWith('ar')).sort((a, b) => /EG/.test(b.lang) - /EG/.test(a.lang))[0];
  if (!voice || muted) return;
  const line = new SpeechSynthesisUtterance(DRIVER_LINE);
  line.voice = voice; line.lang = voice.lang;
  speechSynthesis.cancel();
  speechSynthesis.speak(line);
}

function burst(x, y, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * 7, v = speed * (0.4 + Math.random());
    fx.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, r: 2 + Math.random() * 3, life: 0.5, color });
  }
}

function handleEvents() {
  for (const e of game.events) {
    play(e.type);
    if (e.points) fx.texts.push({ text: `+${e.points}`, x: e.x, y: e.y - 8, life: 0.8 });
    if (e.type === 'star') burst(e.x, e.y + 12, '#ffd34d', 7, 110);
    if (e.type === 'stomp') burst(e.x, e.y + 12, '#dfe6f5', 12, 170);
    if (e.type === 'jump' || e.type === 'land') burst(e.x, e.y, '#ffffff', 4, 50);
    if (e.type === 'hit') burst(e.x, e.y + 10, '#fff6dc', 14, 190);
    if (e.type === 'bosshit' || e.type === 'bossdown') burst(e.x, e.y + 30, '#8791ad', 30, 280);
    if (!calm && ['hit', 'slam', 'die', 'bossdown'].includes(e.type)) fx.shake = 1;
    if (e.type === 'scream') { scream(); fx.scream = 1.1; }
    if (e.type === 'driver') { speakDriver(); const side = e.x < game.player.x + 17 ? -1 : 1; fx.bubbles = [{ text: DRIVER_LINE, x: e.x + side * 115, y: e.y - 6, life: 2.2 }]; }
    if (e.type === 'level') fx.banner = 2.2;
  }
  game.events.length = 0;
}

function updateEffects(dt) {
  for (const p of fx.bits) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 500 * dt; p.life -= dt; }
  for (const t of fx.texts) { t.y -= 45 * dt; t.life -= dt; }
  fx.bits = fx.bits.filter(p => p.life > 0);
  fx.texts = fx.texts.filter(t => t.life > 0);
  fx.shake = Math.max(0, fx.shake - dt * 4);
  fx.banner -= dt;
  fx.scream -= dt;
  for (const b of fx.bubbles) b.life -= dt;
  fx.bubbles = fx.bubbles.filter(b => b.life > 0);
}

function frame(ms) {
  const now = ms / 1000, dt = Math.min(0.05, now - last);
  last = now;
  if (mode === 'play') {
    for (owed += dt; owed >= STEP; owed -= STEP) step(game, input);
    handleEvents();
    updateEffects(dt);
    if (game.status !== 'play') finish();
  }
  draw(ctx, game, fx, now);
  requestAnimationFrame(frame);
}

function show(next) {
  mode = next;
  $('panel').hidden = next === 'play';
  for (const id of ['loading', 'menu', 'paused']) $(id).hidden = id !== next;
  $('tools').hidden = next !== 'play';
  $('touch').hidden = next !== 'play' || !matchMedia('(any-pointer: coarse)').matches;
  for (const k in input) input[k] = false;
}

function start() {
  game = newGame();
  Object.assign(fx, { bits: [], texts: [], bubbles: [], scream: 0, shake: 0, banner: 0 });
  owed = 0;
  show('play');
  document.activeElement?.blur();
}

const playerName = () => cleanName($('name').value);

async function refreshBoard() {
  $('retry').hidden = true;
  $('boardnote').textContent = 'Loading scores…';
  try {
    if (unsent) { await submitScore(unsent.name, unsent.score); unsent = null; }
    const rows = await topScores();
    $('scores').replaceChildren(...rows.map((r, i) => {
      const li = document.createElement('li');
      li.classList.toggle('me', r.name.toLowerCase() === playerName().toLowerCase());
      li.append(...[i + 1, r.name, r.score].map(v => Object.assign(document.createElement('span'), { textContent: v, dir: 'auto' })));
      return li;
    }));
    $('boardnote').textContent = !rows.length ? 'No scores yet. Yours could be the first.' : shared ? '' : 'Scores on this device only.';
  } catch (err) {
    console.error(err);
    $('boardnote').textContent = unsent ? "Your score hasn't been saved. Check your connection and try again." : "Couldn't load the scores. Check your connection and try again.";
    $('retry').hidden = false;
  }
}

function finish() {
  const won = game.status === 'won';
  if (won) play('won');
  $('title').textContent = won ? 'You did it!' : 'Game over';
  $('message').textContent = `${playerName()}, you scored ${game.score}.`;
  $('play').textContent = 'Play again';
  unsent = { name: playerName(), score: game.score };
  show('menu');
  refreshBoard();
}

$('start').onsubmit = e => {
  e.preventDefault();
  const name = playerName();
  $('name').value = name;
  if (!name) return $('name').reportValidity();
  localStorage.setItem('al-hadrah-man-name', name);
  audio ||= new AudioContext();
  audio.resume();
  window.speechSynthesis?.getVoices(); // some browsers only load voices once asked
  start();
};
$('retry').onclick = refreshBoard;
$('pause').onclick = () => show('paused');
$('resume').onclick = () => show('play');
$('quit').onclick = () => { show('menu'); refreshBoard(); };
$('mute').onclick = () => { muted = !muted; $('mute').textContent = muted ? 'Sound off' : 'Sound on'; $('mute').setAttribute('aria-pressed', muted); $('mute').blur(); };
addEventListener('blur', () => { if (mode === 'play') show('paused'); });
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') show('paused'); });

const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'jump', KeyW: 'jump', Space: 'jump' };
addEventListener('keydown', e => {
  if (e.code === 'Escape' || (e.code === 'KeyP' && mode !== 'menu')) { if (mode === 'play') show('paused'); else if (mode === 'paused') show('play'); return; }
  if (mode !== 'play' || !KEYS[e.code]) return;
  input[KEYS[e.code]] = true;
  e.preventDefault();
});
addEventListener('keyup', e => { if (KEYS[e.code]) input[KEYS[e.code]] = false; });
for (const b of document.querySelectorAll('[data-key]')) {
  const set = on => e => { e.preventDefault(); input[b.dataset.key] = on; b.classList.toggle('down', on); };
  b.onpointerdown = set(true);
  b.onpointerup = b.onpointercancel = b.onpointerleave = set(false);
  b.oncontextmenu = e => e.preventDefault();
}

function resize() {
  const scale = Math.min(2.5, Math.max(1, canvas.clientWidth * devicePixelRatio / VIEW_W));
  canvas.width = Math.round(VIEW_W * scale); canvas.height = Math.round(VIEW_H * scale);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
}
addEventListener('resize', resize);
resize();

$('name').value = localStorage.getItem('al-hadrah-man-name') || '';
loadHero().then(() => {
  show('menu');
  refreshBoard();
  requestAnimationFrame(frame);
}).catch(err => {
  console.error(err);
  $('loading').textContent = "The game couldn't load its 3D hero. Refresh the page, or try another browser.";
});
