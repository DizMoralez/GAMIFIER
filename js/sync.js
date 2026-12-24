// A private Google Sheet as the shared database, for the app outside Claude (GitHub Pages, Home Screen).
// The Sheet is reached through a small Apps Script web app (server/Code.gs) that asks for a secret key.
// The address and key are typed into Settings and stay on the device; they are never part of this code.
// It offers the same small interface as the artifact database, so app.js treats both alike:
// doc(path).get/set/delete/onSnapshot, collection(name).get/onSnapshot, plus batch(writes).

const URL_SHAPE = /^https:\/\/script\.google\.com\/(a\/[^/]+\/)?macros\/s\/[\w-]+\/exec$/;

// Returns a clean { url, key }, or throws with a message to show.
export function readSyncConfig(url, key) {
  const clean = { url: String(url || '').trim(), key: String(key || '').trim() };
  if (!URL_SHAPE.test(clean.url)) throw new Error('The address should start with https://script.google.com and end in /exec.');
  if (clean.key.length < 16) throw new Error('The key looks too short. Copy the whole line.');
  return clean;
}

export function sheetDb({ url, key }, fetchFn = (...args) => fetch(...args)) {
  let cache = {};               // path -> data, as last seen in the Sheet
  const inFlight = [];          // writes not yet confirmed, laid over every read
  const listeners = new Set();
  let queue = Promise.resolve();

  // One request at a time, so a read never overtakes an earlier write.
  function request(body) {
    const run = queue.then(async () => {
      const response = await fetchFn(url, { method: 'POST', body: JSON.stringify({ key, ...body }) });
      if (!response.ok) throw new Error(`Sync failed (${response.status}).`);
      const reply = await response.json();
      if (!reply.ok) throw new Error(reply.error || 'Sync failed.');
      return reply;
    });
    queue = run.catch(() => {});
    return run;
  }

  const apply = (docs, writes) => {
    for (const w of writes) {
      if (w.data === null) delete docs[w.path];
      else docs[w.path] = w.data;
    }
    return docs;
  };
  const view = () => apply({ ...cache }, inFlight);

  const docSnap = (docs, path) => ({ exists: path in docs, data: () => docs[path] });
  const collectionSnap = (docs, name) => {
    const list = Object.keys(docs).filter(p => p.startsWith(`${name}/`)).map(p => ({ data: () => docs[p] }));
    return { docs: list, empty: !list.length, metadata: { fromCache: false } };
  };

  // Listeners hear about the Sheet after every read; there is no push from Google.
  async function pull() {
    const reply = await request({ op: 'all' });
    cache = reply.docs || {};
    const docs = view();
    for (const notify of listeners) notify(docs);
    return docs;
  }

  async function batch(writes) {
    if (!writes.length) return;
    const own = writes.map(w => ({ path: w.path, data: w.data ?? null }));
    inFlight.push(...own);
    try {
      await request({ op: 'write', writes: own });
      apply(cache, own);
    } finally {
      for (const w of own) inFlight.splice(inFlight.indexOf(w), 1);
    }
  }

  const listen = notify => {
    listeners.add(notify);
    notify(view());
    return () => listeners.delete(notify);
  };

  return {
    batch,
    doc: path => ({
      get: async () => docSnap(await pull(), path),
      set: data => batch([{ path, data }]),
      delete: () => batch([{ path, data: null }]),
      onSnapshot: next => listen(docs => next(docSnap(docs, path))),
    }),
    collection: name => ({
      get: async () => collectionSnap(await pull(), name),
      onSnapshot: next => listen(docs => next(collectionSnap(docs, name))),
    }),
  };
}
