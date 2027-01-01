// The only module that touches persistence. To swap localStorage out, keep
// load/save and pass a different backend (anything with getItem/setItem).

import { cleanSongs } from './songs.js';

const VERSION = 1;
const emptyData = () => ({ version: VERSION, log: [], claimed: {} });

// Sandboxed pages (such as a Claude artifact) can refuse to even look at localStorage.
// Fall back to memory so the app still runs, and the cloud copy keeps the data.
function defaultBackend() {
  try {
    const ls = globalThis.localStorage;
    ls.getItem('gamifier.probe');
    return ls;
  } catch (err) {
    const mem = new Map();
    return { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => { mem.set(k, String(v)); } };
  }
}

export function createStore(backend = defaultBackend(), key = 'gamifier.v1.data') {
  return {
    load() {
      const raw = backend.getItem(key);
      if (raw === null) return emptyData();
      try {
        return parseBackup(raw);
      } catch (err) {
        // Keep the unreadable copy so the next save can't destroy it.
        backend.setItem(`${key}.corrupt`, raw);
        return emptyData();
      }
    },
    save(data) {
      try {
        backend.setItem(key, JSON.stringify(data));
        return true;
      } catch (err) {
        return false;
      }
    },
  };
}

export const toBackupJson = data => JSON.stringify(data, null, 2);

// Validates a backup file and returns clean data. Throws with a readable message.
export function parseBackup(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    throw new Error('Not a valid JSON file.');
  }
  if (!parsed || parsed.version !== VERSION || !Array.isArray(parsed.log)) {
    throw new Error('Not a GAMIFIER v1 backup.');
  }
  const ids = new Set();
  const log = parsed.log.map((e, i) => {
    const valid = e && typeof e.id === 'string' && typeof e.region === 'string'
      && typeof e.action === 'string' && Number.isFinite(e.ts);
    if (!valid || ids.has(e.id)) throw new Error(`Entry ${i + 1} is damaged.`);
    ids.add(e.id);
    // Mastery used to be one region; its entries were all guitar.
    const entry = { id: e.id, region: e.region === 'mastery' ? 'guitar' : e.region, action: e.action, ts: e.ts };
    if (Number.isFinite(e.minutes) && e.minutes >= 0) entry.minutes = e.minutes;
    if (typeof e.note === 'string') entry.note = e.note;
    if (typeof e.technique === 'string') entry.technique = e.technique;
    if (typeof e.link === 'string') entry.link = e.link;
    // Every other field an entry can carry. One missing here is lost the next time the app opens.
    for (const k of ['hours', 'sanity']) if (Number.isFinite(e[k]) && e[k] >= 0) entry[k] = e[k];
    for (const k of ['title', 'rubric', 'ideaId', 'tag', 'song', 'result', 'quest', 'part']) if (typeof e[k] === 'string') entry[k] = e[k];
    return entry;
  });
  const claimed = parsed.claimed && typeof parsed.claimed === 'object' ? parsed.claimed : {};
  const clean = { version: VERSION, log, claimed };
  if (Array.isArray(parsed.scholars)) clean.scholars = parsed.scholars.filter(s => typeof s === 'string');
  if (Number.isFinite(parsed.lastBackupAt)) clean.lastBackupAt = parsed.lastBackupAt;
  // Skills unlocked for good (a fogged skill's UNLOCK button) and the idea being worked on.
  if (Array.isArray(parsed.unlocked)) clean.unlocked = parsed.unlocked.filter(s => typeof s === 'string');
  if (parsed.songs) clean.songs = cleanSongs(parsed.songs);
  if (typeof parsed.workingOn === 'string') clean.workingOn = parsed.workingOn;
  return clean;
}
