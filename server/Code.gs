/**
 * GAMIFIER sync: keeps the app's log in one tab of YOUR Google Sheet.
 * Paste this into the Sheet's Extensions > Apps Script, run setup() once, then
 * Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
 * "Anyone" means anyone can reach the address; nothing is read or written without the key.
 * The line below limits the script to this one spreadsheet.
 *
 * @OnlyCurrentDoc
 */

var TAB = 'gamifier';

// Run once. Makes the tab and the secret key, and shows the key in the log.
function setup() {
  var props = PropertiesService.getScriptProperties();
  var key = props.getProperty('KEY');
  if (!key) {
    key = Utilities.getUuid().replace(/-/g, '');
    props.setProperty('KEY', key);
  }
  sheet_();
  Logger.log('Your sync key: ' + key);
}

function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents);
    var key = PropertiesService.getScriptProperties().getProperty('KEY');
    if (!key || body.key !== key) return reply_({ ok: false, error: 'Wrong key.' });
    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      if (body.op === 'write') {
        write_(body.writes || []);
        return reply_({ ok: true });
      }
      if (body.op === 'all') return reply_({ ok: true, docs: readAll_() });
      return reply_({ ok: false, error: 'Unknown request.' });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return reply_({ ok: false, error: String(err && err.message || err) });
  }
}

function reply_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}

// Columns: path (log/<id>, meta/state, meta/timer) and the entry as JSON.
function sheet_() {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var tab = book.getSheetByName(TAB);
  if (!tab) {
    tab = book.insertSheet(TAB);
    tab.appendRow(['path', 'json']);
  }
  return tab;
}

function rows_(tab) {
  var last = tab.getLastRow();
  return last < 2 ? [] : tab.getRange(2, 1, last - 1, 2).getValues();
}

// A path written twice (another tool appending a row) counts once: the lowest row wins.
function readAll_() {
  var docs = {};
  rows_(sheet_()).forEach(function (row) {
    if (!row[0] || !row[1]) return;
    try { docs[row[0]] = JSON.parse(row[1]); } catch (err) { /* a hand-edited cell is skipped */ }
  });
  return docs;
}

// Reads the tab once per request. New rows go in with appendRow, which cannot land on top of a row
// another tool is appending at the same moment; deletions come last so row numbers stay true.
function write_(writes) {
  var tab = sheet_();
  var rowsOf = {};
  rows_(tab).forEach(function (row, i) { (rowsOf[row[0]] = rowsOf[row[0]] || []).push(i + 2); });
  var latest = {};
  writes.forEach(function (w) { latest[w.path] = w.data; });
  var doomed = [];
  Object.keys(latest).forEach(function (path) {
    var data = latest[path];
    var found = rowsOf[path] || [];
    if (data === null) doomed = doomed.concat(found);
    else if (found.length) tab.getRange(found[found.length - 1], 2).setValue(JSON.stringify(data));
    else tab.appendRow([path, JSON.stringify(data)]);
  });
  doomed.sort(function (a, b) { return b - a; }).forEach(function (row) { tab.deleteRow(row); });
}
