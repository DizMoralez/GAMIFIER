// The private tracker (CONFIG.PRIVATE) and the character's state (CONFIG.AVATAR). Pure rules: no DOM, no storage,
// and the clock is always passed in.
// What the tracker counts is not in this code: the button's name, its tiers and its warning come from a setup
// code pasted in Settings. That and the tracker's log stay on the device, never in sync, backups or this repo.

import { gameDay } from './engine.js';

const isText = (v, max = 200) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;

// Returns a clean pack, or throws with a message to show.
function cleanPack(p) {
  const bad = () => { throw new Error('That setup code is not complete. Copy all of it.'); };
  if (!p || !isText(p.label, 16) || !Array.isArray(p.groups) || !p.groups.length) bad();
  const ids = new Set();
  const groups = p.groups.map(g => {
    if (!g || !isText(g.name, 30) || !Array.isArray(g.tiers) || !g.tiers.length) bad();
    return {
      name: g.name,
      tiers: g.tiers.map(t => {
        if (!t || !isText(t.id, 30) || ids.has(t.id) || !isText(t.label, 30) || ![1, 2, 3].includes(t.level)) bad();
        ids.add(t.id);
        return { id: t.id, label: t.label, level: t.level, status: isText(t.status, 20) ? t.status : '' };
      }),
    };
  });
  const colors = Array.isArray(p.colors) ? p.colors.filter(c => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 3) : [];
  const icon = typeof p.icon === 'string' && /^data:image\/png;base64,[\w+/=]{1,20000}$/.test(p.icon) ? p.icon : '';
  return {
    label: p.label,
    groups,
    colors,
    icon,
    // the best clean run from before this log, if there was one
    best: Number.isInteger(p.best) && p.best > 0 ? p.best : 0,
    statusHours: p.statusHours > 0 ? p.statusHours : 2,
    warnAt: Number.isInteger(p.warnAt) && p.warnAt > 0 ? p.warnAt : 3,
    warning: isText(p.warning) ? p.warning : '',
    speaker: isText(p.speaker, 20) ? p.speaker : '',   // the name tag on the warning's text box
    // 'YYYY-MM-DD': no warning before this day, and the days in a row are counted from it.
    warnFrom: typeof p.warnFrom === 'string' && /^\d{4}-\d\d-\d\d$/.test(p.warnFrom) ? p.warnFrom : '',
  };
}

const cleanLog = log => (Array.isArray(log) ? log : [])
  .filter(e => e && isText(e.id, 40) && isText(e.tier, 30) && Number.isFinite(e.ts))
  .map(e => ({ id: e.id, tier: e.tier, ts: e.ts }));

// The stored text, a setup code, or a private backup (the same shape with a log): { pack, log }.
export function readPrivate(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    throw new Error('That is not a setup code. Copy all of it.');
  }
  const wrapped = parsed && parsed.pack;
  return { pack: cleanPack(wrapped ? parsed.pack : parsed), log: cleanLog(wrapped ? parsed.log : []) };
}

export const tierOf = (pack, id) => pack.groups.flatMap(g => g.tiers).find(t => t.id === id);

// Map(game day -> { count, level }), level being the strongest tier of that day, 0 when no entry says (old history).
export function privateDays(priv, cfg) {
  const days = new Map();
  for (const e of priv.log) {
    const d = gameDay(e.ts, cfg);
    const was = days.get(d) || { count: 0, level: 0 };
    days.set(d, { count: was.count + 1, level: Math.max(was.level, (tierOf(priv.pack, e.tier) || { level: 0 }).level) });
  }
  return days;
}

// run: days in a row with an entry, still alive until a whole day passes without one.
// clean: whole days since the last entry, today included once nothing is logged in it.
// best: the longest such gap. Days before the first entry are unknown, so they count for nothing.
export function privateStats(priv, cfg, now) {
  const days = privateDays(priv, cfg);
  const today = gameDay(now, cfg);
  let run = 0;
  for (let d = days.has(today) ? today : today - 1; days.has(d); d--) run++;
  const [y, m, d0] = (priv.pack.warnFrom || '').split('-').map(Number);
  const from = y ? Date.UTC(y, m - 1, d0) / 86400000 : -Infinity;   // a game day number
  const counted = Math.max(0, Math.min(run, (days.has(today) ? today : today - 1) - from + 1));
  const past = [...days.keys()].filter(d => d <= today).sort((a, b) => a - b);
  const clean = past.length ? today - past[past.length - 1] : null;
  let best = Math.max(clean || 0, priv.pack.best || 0);
  for (let i = 1; i < past.length; i++) best = Math.max(best, past[i] - past[i - 1] - 1);
  return { days, today, run, counted, clean, best, warn: priv.pack.warnAt <= counted, first: past.length ? past[0] : null };
}

// The tier whose status is still on, or null.
export function activeTier(priv, now) {
  if (!priv) return null;
  const since = now - priv.pack.statusHours * 3600000;
  const last = priv.log.filter(e => e.ts > since && e.ts <= now).sort((a, b) => a.ts - b.ts).pop();
  return last ? tierOf(priv.pack, last.tier) || null : null;
}

// Which sprite the character wears. A running timer wins, then the private status,
// then whatever was logged a little while ago (cfg.AVATAR.recent, in minutes).
export function avatarState(cfg, { log, timer, priv, now }) {
  const def = cfg.AVATAR;
  if (!def) return 'everyday';
  const kind = e => def.kinds.find(k => (k.regions || []).includes(e.region) && !(k.actions && !k.actions.includes(e.action))
    && !(k.skip || []).includes(e.action));
  const running = timer && kind(timer);
  if (running) return running.id;
  if (activeTier(priv, now)) return 'private';
  const last = log.filter(e => e.ts <= now && kind(e)).sort((a, b) => a.ts - b.ts).pop();
  if (last && now - last.ts <= kind(last).minutes * 60000) return kind(last).id;
  return 'everyday';
}
