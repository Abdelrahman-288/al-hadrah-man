import { newGame, step, STEP, VIEW_W, VIEW_H } from './engine.js';
import { loadHero, draw } from './art.js';
import { shared, cleanName, topScores, submitScore } from './leaderboard.js';

const $ = id => document.getElementById(id);
const canvas = $('view'), ctx = canvas.getContext('2d');
const phone = (navigator.maxTouchPoints > 0 || 'ontouchstart' in window) && (/Android|iPhone|Mobile/i.test(navigator.userAgent) || Math.min(screen.width, screen.height) < 820);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const input = { left: false, right: false, jump: false };
const fx = { bits: [], texts: [], scream: 0, shake: 0, banner: 0 };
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
    g.gain.setValueAtTime(phone ? 0.2 : 0.07, t); g.gain.exponentialRampToValueAtTime(0.001, t + length);
    o.connect(g).connect(audio.destination);
    o.start(t); o.stop(t + length);
  }
}

// Recorded voices: [the scream], [three takes of the driver's line].
const VOICES = { scream: ['scream'], driver: ['driver1', 'driver2', 'driver3'] };
const clips = {};
function loadVoices() {
  for (const name of Object.values(VOICES).flat()) {
    if (!clips[name]) fetch(`assets/${name}.mp3`).then(r => r.arrayBuffer()).then(b => audio.decodeAudioData(b)).then(clip => { clips[name] = clip; }).catch(console.error);
  }
}
const lastTake = {}, playing = {};
function say(who, delay = 0) {
  if (!audio || muted) return;
  const takes = VOICES[who].filter(n => clips[n] && (VOICES[who].length === 1 || n !== lastTake[who]));
  if (!takes.length) return;
  const name = lastTake[who] = takes[Math.floor(Math.random() * takes.length)];
  playing[who]?.stop();
  const source = playing[who] = audio.createBufferSource(), g = audio.createGain();
  source.buffer = clips[name];
  g.gain.value = (who === 'driver' ? 0.5 : 0.75) * (phone ? 1.8 : 1);
  source.connect(g).connect(audio.destination);
  source.start(audio.currentTime + delay);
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
    if (e.type === 'kit') fx.texts.push({ text: '+1 life', x: e.x, y: e.y - 8, life: 1.2 });
    if (e.type === 'star') burst(e.x, e.y + 12, '#ffd34d', 7, 110);
    if (e.type === 'stomp') burst(e.x, e.y + 12, '#dfe6f5', 12, 170);
    if (e.type === 'jump' || e.type === 'land') burst(e.x, e.y, '#ffffff', 4, 50);
    if (e.type === 'hit') burst(e.x, e.y + 10, '#fff6dc', 14, 190);
    if (e.type === 'bosshit' || e.type === 'bossdown') burst(e.x, e.y + 30, '#8791ad', 30, 280);
    if (!calm && ['hit', 'slam', 'die', 'bossdown'].includes(e.type)) fx.shake = 1;
    if (e.type === 'scream') { say('scream'); fx.scream = Math.min(2, clips.scream?.duration ?? 1.1); }
    if (e.type === 'driver') say('driver', 0.7); // after the scream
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
  $('touch').hidden = next !== 'play' || !(phone || matchMedia('(any-pointer: coarse)').matches);
  for (const k in input) input[k] = false;
}

// Android can fill the screen and lock to landscape. iPhones refuse, so turnPage does it instead.
async function goLandscape() {
  if (!phone || innerWidth > innerHeight) return;
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    await screen.orientation.lock('landscape');
  } catch { /* not supported here */ }
}

function start() {
  document.querySelectorAll('.confetti').forEach(bit => bit.remove());
  game = newGame();
  Object.assign(fx, { bits: [], texts: [], scream: 0, shake: 0, banner: 0 });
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

function confetti() {
  if (calm) return;
  for (let i = 0; i < 50; i++) {
    const bit = document.createElement('i');
    bit.className = 'confetti';
    bit.style.cssText = `left:${Math.random() * 100}%;background:${['#e8bf4a', '#c9574a', '#46b8a6', '#5f8fe0'][i % 4]};animation-delay:${-Math.random() * 4}s`;
    $('panel').append(bit);
  }
}

function finish() {
  const won = game.status === 'won';
  if (won) { play('won'); confetti(); }
  $('title').textContent = won ? 'You did it! 🎂' : 'Game over';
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
  wakeAudio();
  play('checkpoint');
  start();
};
// Sound can only begin on a tap, and phones suspend it after going full screen, a call or switching apps,
// so every tap wakes it. A silent looping clip stops the iPhone ring switch from muting the game.
const hush = phone ? Object.assign(new Audio('assets/silence.wav'), { loop: true }) : null;
function wakeAudio() {
  if (navigator.audioSession) navigator.audioSession.type = 'playback';
  if (hush?.paused) hush.play().catch(() => {});
  if (!audio) { audio = new (window.AudioContext || window.webkitAudioContext)(); loadVoices(); }
  if (audio.state !== 'running') audio.resume().catch(() => {});
}
for (const type of ['touchend', 'click', 'keydown']) addEventListener(type, wakeAudio, true);
addEventListener('click', e => { if (e.target !== $('name')) goLandscape(); }, true);

// Opening the game with ?check shows what the phone reports, for tracking down problems.
if (location.search.includes('check')) {
  $('check').hidden = false;
  setInterval(() => {
    $('check').textContent = `Version 3 | phone: ${phone} | turned: ${document.documentElement.classList.contains('turn')}
page ${innerWidth}x${innerHeight} | screen ${screen.width}x${screen.height} ${screen.orientation?.type}
sound: ${audio?.state ?? 'not started'} | voices: ${Object.keys(clips).length}/4 | silent clip: ${hush && !hush.paused ? 'playing' : 'off'}
${navigator.userAgent}`;
  }, 500);
}

$('retry').onclick = refreshBoard;
$('pause').onclick = () => show('paused');
$('resume').onclick = () => show('play');
$('quit').onclick = () => { show('menu'); refreshBoard(); };
$('mute').onclick = () => { muted = !muted; if (muted) for (const s of Object.values(playing)) s.stop(); $('mute').textContent = muted ? 'Sound off' : 'Sound on'; $('mute').setAttribute('aria-pressed', muted); $('mute').blur(); };
addEventListener('blur', () => { if (mode === 'play') show('paused'); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) return; hush?.pause(); if (mode === 'play') show('paused'); });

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

// Turns the page sideways while a phone is held upright.
function turnPage() {
  if (phone && document.activeElement === $('name')) return; // the keyboard changes the page's shape
  const turn = phone && innerHeight > innerWidth, root = document.documentElement;
  root.classList.toggle('turn', turn);
  root.style.setProperty('--w', `${turn ? innerHeight : innerWidth}px`);
  root.style.setProperty('--h', `${turn ? innerWidth : innerHeight}px`);
}

function resize() {
  turnPage();
  const scale = Math.min(2.5, Math.max(1, canvas.clientWidth * devicePixelRatio / VIEW_W));
  canvas.width = Math.round(VIEW_W * scale); canvas.height = Math.round(VIEW_H * scale);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
}
addEventListener('resize', resize);
addEventListener('orientationchange', resize);
$('name').addEventListener('blur', () => setTimeout(resize, 300));
screen.orientation?.addEventListener?.('change', resize);
if (phone) $('controls').textContent = 'Use the arrows to move and the Jump button to jump.';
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
