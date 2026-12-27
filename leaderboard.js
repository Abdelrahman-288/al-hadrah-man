import { DATABASE_URL } from './config.js';

export const shared = Boolean(DATABASE_URL);
const LOCAL = 'al-hadrah-man-scores';

// The name is also the database key, which cannot hold / . # $ [ ] or control characters.
export const cleanName = raw => raw.replace(/[\/.#$\[\]\p{Cc}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16).trim();

const readLocal = () => { try { return JSON.parse(localStorage.getItem(LOCAL)) || {}; } catch { return {}; } };
const rank = rows => Object.values(rows || {}).sort((a, b) => b.score - a.score).slice(0, 10);

async function call(path, options) {
  const res = await fetch(`${DATABASE_URL}/${path}`, { ...options, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Leaderboard answered ${res.status}`);
  return res.json();
}

export async function topScores() {
  return rank(shared ? await call('scores.json?orderBy="score"&limitToLast=10') : readLocal());
}

// Each name keeps only its best score.
export async function submitScore(name, score) {
  const key = name.toLowerCase(), row = { name, score };
  if (!shared) {
    const all = readLocal();
    if (!(all[key]?.score >= score)) { all[key] = row; localStorage.setItem(LOCAL, JSON.stringify(all)); }
    return;
  }
  const path = `scores/${encodeURIComponent(key)}.json`;
  const old = await call(path);
  if (!(old?.score >= score)) await call(path, { method: 'PUT', body: JSON.stringify(row) });
}
