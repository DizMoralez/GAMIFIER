// Song mastery: for every song, what still needs work on each skill, the BPM you play it at comfortably,
// and clean runs in a row. All three together make a skill ready to record.
// Songs are typed in the app (or put in the synced data) and never live in this public code.
// Each song is one document, `songs/<id>`:
//   { id, title, bpm?, order?, skills?: ['guitar'], guitar: { bpm, clean, parts: [{ id, text, done }] }, vocals: {...} }

// ----- rules (pure) -----

const wholeBpm = n => (Number.isFinite(n) && n > 0 ? Math.min(400, Math.round(n)) : 0);

// Keeps only what a song can carry, so a damaged copy never breaks the screen.
export function cleanSong(s, skills) {
  if (!s || typeof s.id !== 'string' || typeof s.title !== 'string' || !s.title.trim()) return null;
  const song = { id: s.id, title: s.title };
  if (wholeBpm(s.bpm)) song.bpm = wholeBpm(s.bpm);
  if (Number.isFinite(s.order)) song.order = s.order;
  if (Array.isArray(s.skills)) song.skills = s.skills.filter(k => typeof k === 'string');
  for (const k of skills) {
    const side = s[k];
    if (!side || typeof side !== 'object') continue;
    song[k] = {
      bpm: wholeBpm(side.bpm),
      clean: Number.isFinite(side.clean) ? Math.max(0, Math.round(side.clean)) : 0,
      parts: (Array.isArray(side.parts) ? side.parts : [])
        .filter(p => p && typeof p.id === 'string' && typeof p.text === 'string')
        .map(p => ({ id: p.id, text: p.text, done: !!p.done })),
    };
  }
  return song;
}

// Every skill a song document can hold, whatever the player's config says.
export const SONG_SKILLS = ['guitar', 'vocals', 'bass', 'violin'];

export function cleanSongs(songs) {
  const out = {};
  for (const s of Object.values(songs && typeof songs === 'object' ? songs : {})) {
    const song = cleanSong(s, SONG_SKILLS);
    if (song) out[song.id] = song;
  }
  return out;
}

export const songSkills = (song, book) => {
  const own = book.skills.filter(k => !song.skills || song.skills.includes(k));
  return own.length ? own : book.skills;
};

// checks: [no open focus parts, at song speed, enough clean runs]. A side nobody has touched has passed nothing.
export function songSide(song, skill, book) {
  const { bpm = 0, clean = 0, parts = [] } = song[skill] || {};
  const open = parts.filter(p => !p.done).length;
  const started = bpm > 0 || clean > 0 || parts.length > 0;
  const checks = [started && open === 0, bpm > 0 && (!song.bpm || bpm >= song.bpm), clean >= book.cleanRuns];
  return { bpm, clean, parts, open, checks, ready: checks.every(Boolean) };
}

export const songReady = (song, book) => songSkills(song, book).every(k => songSide(song, k, book).ready);

export const songList = songs => Object.values(songs || {})
  .sort((a, b) => (a.order ?? 1e6) - (b.order ?? 1e6) || a.title.localeCompare(b.title));

// What changed between two versions of the songs, as ids. Used to send only those.
export function changedSongs(before = {}, after = {}) {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter(id => JSON.stringify(before[id]) !== JSON.stringify(after[id]));
}

// The shared copy wins, except for the songs still waiting to go up from this device.
export function adoptSongs(local = {}, docs, waiting = {}) {
  const songs = cleanSongs(Object.fromEntries(docs.map(d => [d.id, d])));
  for (const id of Object.keys(waiting)) {
    if (local[id]) songs[id] = local[id]; else delete songs[id];
  }
  return songs;
}

// ----- screens -----

// ui: the pieces of app.js this needs. Returns the two screens, the link to them and their buttons.
export function createSongbook(ui) {
  const { $, esc, pick, backButton, openDialog, closeDialog, openConfirm, dialogButton, CANCEL, ARROW, uid, commit, render, toast } = ui;
  const book = ui.config.SONGBOOK;
  const songs = () => ui.data().songs || {};
  const current = () => songs()[ui.songId()];
  const skillName = k => ui.config.REGIONS[k].name;
  const mastered = (song, k) => ui.isMastered(k, song.title);
  const word = value => value.trim().replace(/\s+/g, ' ');

  const change = (id, edit) => {
    if (commit(d => {
      const song = d.songs && d.songs[id];
      if (song) edit(song);
      return d;
    })) render();
  };
  const changeSide = (id, skill, edit) => change(id, song => {
    song[skill] = { bpm: 0, clean: 0, parts: [], ...song[skill] };
    edit(song[skill]);
  });

  const link = () => {
    const list = songList(songs());
    return `<section class="box menu" data-region="${esc(book.home)}">${pick({
      key: 'nav-songs', attrs: 'data-act="go" data-to="songs"', label: 'Songs', sub: 'Notes, BPM, clean runs',
      right: `<span class="pick-xp">${list.filter(s => songReady(s, book)).length}/${list.length} READY</span>` })}</section>`;
  };

  const tempo = (song, side) => `${side.bpm || '--'}${song.bpm ? `/${song.bpm}` : ''}`;

  function listView() {
    const rows = songList(songs()).map(song => `<button class="box pick song-row" data-key="song-${esc(song.id)}" data-act="go" data-to="song/${esc(song.id)}">
        <span class="pick-main">
          <span class="song-head"><span class="pick-label">${esc(song.title)}</span>
            ${songReady(song, book) ? '<span class="tag song-ready">READY</span>' : `<span class="num">${song.bpm ? `${song.bpm} BPM` : ''}</span>`}</span>
          ${songSkills(song, book).map(k => {
    const side = songSide(song, k, book);
    return `<span class="song-line" data-region="${k}"><span class="song-line-name">${esc(skillName(k))}</span>
              <span class="song-line-bpm">${tempo(song, side)}</span>
              <span class="song-checks" aria-label="${side.checks.filter(Boolean).length} of 3 done">${side.checks.map(c => `<i class="${c ? 'done' : ''}"></i>`).join('')}</span></span>`;
  }).join('')}
        </span>
      </button>`).join('');
    return `
      ${backButton(book.home)}
      <section class="box group-head" data-region="${esc(book.home)}"><h1 class="title">SONGS</h1></section>
      ${rows || '<section class="box"><p class="dim">No songs yet.</p></section>'}
      <button class="action" data-act="songAdd">${ARROW}ADD SONG</button>`;
  }

  function sidePanel(song, k) {
    const side = songSide(song, k, book);
    const at = `data-skill="${k}"`;
    const pct = song.bpm ? Math.min(100, (side.bpm / song.bpm) * 100) : side.bpm ? 100 : 0;
    // Open parts first: they are the reason to be here.
    const parts = [...side.parts].sort((a, b) => a.done - b.done).map(p => `<div class="focus-row${p.done ? ' done' : ''}">
        <button class="focus-tick" data-act="songTick" ${at} data-id="${esc(p.id)}" aria-pressed="${p.done}" aria-label="${esc(p.text)}"><i></i></button>
        <button class="focus-text" data-act="songPart" ${at} data-id="${esc(p.id)}">${esc(p.text)}</button>
      </div>`).join('');
    const tag = mastered(song, k) ? 'MASTERED' : side.ready ? 'READY' : '';
    return `<section class="box song-side" data-region="${k}">
      <div class="song-head"><h2 class="title">${esc(skillName(k))}</h2>${tag ? `<span class="tag song-ready">${tag}</span>` : ''}</div>
      <div>
        <button class="action song-bpm" data-act="songBpm" ${at}><span>COMFY BPM</span><span class="song-big">${tempo(song, side)}</span></button>
        <span class="bar" style="display:block"><span class="bar-fill" style="width:${pct}%"></span></span>
      </div>
      <h3 class="song-label">FOCUS ON</h3>
      ${parts ? `<div class="focus-list">${parts}</div>` : ''}
      <button class="action" data-act="songPart" ${at}>${ARROW}ADD A PART</button>
      <h3 class="song-label">CLEAN RUNS IN A ROW</h3>
      <div class="run-row"><span class="run-pips" aria-label="${Math.min(side.clean, book.cleanRuns)} of ${book.cleanRuns}">${
  Array.from({ length: book.cleanRuns }, (_, i) => `<i class="${i < side.clean ? 'done' : ''}"></i>`).join('')}</span>
        <button class="tag-btn" data-act="songRun" ${at} data-by="1"${side.clean >= book.cleanRuns ? ' disabled' : ''}>CLEAN</button>
        <button class="tag-btn" data-act="songRun" ${at} data-by="0"${side.clean ? '' : ' disabled'}>MISSED</button></div>
      <button class="action choice" data-act="songPractice" ${at}>${ARROW}<span>PRACTICE THIS</span><span class="choice-xp">+${ui.practiceRate(k)}/HR</span></button>
      ${side.ready && !mastered(song, k) ? `<button class="action choice song-master" data-act="songMaster" ${at}>${ARROW}<span>MASTERED</span><span class="choice-xp">+${ui.masterXp(k)} XP</span></button>` : ''}
    </section>`;
  }

  function songView() {
    const song = current();
    if (!song) return `${backButton('songs')}<section class="box"><p class="dim">This song is gone.</p></section>`;
    return `
      ${backButton('songs')}
      <section class="box group-head" data-region="${esc(book.home)}">
        <div class="song-head"><h1 class="title">${esc(song.title)}</h1><button class="entry-del" data-act="songEdit">EDIT</button></div>
        <p class="num">${song.bpm ? `${song.bpm} BPM` : 'BPM NOT SET'}</p>
        ${songReady(song, book) ? '<p class="reward-line">READY TO RECORD</p>' : ''}
      </section>
      ${songSkills(song, book).map(k => sidePanel(song, k)).join('')}`;
  }

  // ----- dialogs -----

  const readBpm = selector => {
    const raw = $(selector).value.trim();
    if (!raw) return 0;
    const n = Number(raw);
    return n >= 20 && n <= 400 ? Math.round(n) : NaN;
  };
  const fail = text => { $('#dialog-error').textContent = text; };

  function songDialog(song) {
    const picked = new Set(song ? songSkills(song, book) : book.skills);
    const mark = () => { for (const el of document.querySelectorAll('.song-skill')) el.setAttribute('aria-pressed', String(picked.has(el.dataset.skill))); };
    openDialog(`
      <h2 class="title">${song ? 'Edit song' : 'Add song'}</h2>
      <label>Title <input id="song-title" maxlength="60" autocomplete="off" value="${esc(song ? song.title : '')}"></label>
      <label>Song BPM <input id="song-bpm" type="number" inputmode="numeric" min="20" max="400" autocomplete="off" value="${song && song.bpm ? song.bpm : ''}"></label>
      <div class="tag-row">${book.skills.map(k => `<button type="button" class="tag-btn song-skill" data-skill="${k}" data-dialog="skill-${k}">${esc(skillName(k))}</button>`).join('')}</div>
      <p class="error" id="dialog-error"></p>
      <div class="stack">
        <button type="submit" class="action" data-dialog="submit">${ARROW}SAVE</button>
        ${song ? dialogButton('remove', 'DELETE SONG') : ''}
        ${CANCEL}
      </div>`, {
      ...Object.fromEntries(book.skills.map(k => [`skill-${k}`, () => { if (!picked.delete(k)) picked.add(k); mark(); }])),
      submit() {
        const title = word($('#song-title').value);
        const bpm = readBpm('#song-bpm');
        if (!title) return fail('Enter a title.');
        if (Number.isNaN(bpm)) return fail('BPM goes from 20 to 400.');
        if (!picked.size) return fail('Pick at least one skill.');
        if (songList(songs()).some(s => s.id !== song?.id && s.title.toLowerCase() === title.toLowerCase())) return fail(`"${title}" is already here.`);
        const id = song ? song.id : uid();
        closeDialog();
        if (!commit(d => {
          const next = { ...(song ? d.songs[id] : { id }), title };
          if (bpm) next.bpm = bpm; else delete next.bpm;
          if (picked.size === book.skills.length) delete next.skills; else next.skills = book.skills.filter(k => picked.has(k));
          d.songs = { ...d.songs, [id]: next };
          return d;
        })) return undefined;
        if (song) render(); else ui.go(`song/${id}`);
        return undefined;
      },
      remove() {
        openConfirm('Delete song?', `${song.title} and its notes go for good. XP already earned stays.`, 'YES, DELETE', () => {
          if (commit(d => { delete d.songs[song.id]; return d; })) ui.go('songs');
        });
      },
      cancel: closeDialog,
    });
    mark();
  }

  function bpmDialog(song, k) {
    const side = songSide(song, k, book);
    const step = by => () => { const el = $('#comfy'); el.value = Math.max(20, Math.min(400, (Number(el.value) || song.bpm || 100) + by)); };
    openDialog(`
      <h2 class="title">${esc(skillName(k))}: comfy BPM</h2>
      <p class="dim">The fastest you play it relaxed and clean.${song.bpm ? ` The song is <span class="digits">${song.bpm}</span>.` : ''}</p>
      <div class="stepper">
        <button type="button" class="action step" data-dialog="minus" aria-label="5 slower">-5</button>
        <input id="comfy" class="num" type="number" inputmode="numeric" min="20" max="400" autocomplete="off" aria-label="Comfortable BPM" value="${side.bpm || ''}">
        <button type="button" class="action step" data-dialog="plus" aria-label="5 faster">+5</button>
      </div>
      <p class="error" id="dialog-error"></p>
      <div class="stack">
        <button type="submit" class="action" data-dialog="submit">${ARROW}SAVE</button>
        ${CANCEL}
      </div>`, {
      minus: step(-5),
      plus: step(5),
      submit() {
        const bpm = readBpm('#comfy');
        if (Number.isNaN(bpm)) { fail('BPM goes from 20 to 400.'); return; }
        closeDialog();
        changeSide(song.id, k, s => { s.bpm = bpm; });
      },
      cancel: closeDialog,
    });
  }

  function partDialog(song, k, part) {
    openDialog(`
      <h2 class="title">${esc(skillName(k))}: ${part ? 'edit part' : 'add a part'}</h2>
      <label>What needs work <input id="part-text" maxlength="140" autocomplete="off" value="${esc(part ? part.text : '')}"></label>
      <p class="error" id="dialog-error"></p>
      <div class="stack">
        <button type="submit" class="action" data-dialog="submit">${ARROW}SAVE</button>
        ${part ? dialogButton('remove', 'DELETE') : ''}
        ${CANCEL}
      </div>`, {
      submit() {
        const text = word($('#part-text').value);
        if (!text) { fail('Write what needs work.'); return; }
        closeDialog();
        changeSide(song.id, k, s => {
          const old = part && s.parts.find(p => p.id === part.id);
          if (old) old.text = text; else s.parts.push({ id: uid(), text, done: false });
        });
      },
      remove() {
        closeDialog();
        changeSide(song.id, k, s => { s.parts = s.parts.filter(p => p.id !== part.id); });
      },
      cancel: closeDialog,
    });
    $('#part-text').focus();
  }

  // Runs `fn(song, skill, el)` for a button on the song screen.
  const onSong = fn => el => { const song = current(); if (song) fn(song, el.dataset.skill, el); };

  return {
    link,
    views: { songs: listView, song: songView },
    actions: {
      songAdd: () => songDialog(null),
      songEdit: onSong(song => songDialog(song)),
      songBpm: onSong(bpmDialog),
      songPart: onSong((song, k, el) => partDialog(song, k, songSide(song, k, book).parts.find(p => p.id === el.dataset.id))),
      songTick: onSong((song, k, el) => changeSide(song.id, k, s => {
        const part = s.parts.find(p => p.id === el.dataset.id);
        if (part) part.done = !part.done;
      })),
      songRun: onSong((song, k, el) => {
        const clean = el.dataset.by === '1' ? songSide(song, k, book).clean + 1 : 0;
        changeSide(song.id, k, s => { s.clean = clean; });
        if (songSide(songs()[song.id], k, book).ready) toast(`${song.title}: ${skillName(k)} is ready.`);
      }),
      songPractice: onSong((song, k) => ui.practice(k, song.title)),
      songMaster: onSong((song, k) => ui.master(k, song.title)),
    },
  };
}
