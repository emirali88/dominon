// Database layer on Node's built-in node:sqlite (no native compilation; works on Windows without Visual Studio).
// Same SQLite file format as before, so existing data/dominion.db files keep working.
const { DatabaseSync } = require('node:sqlite'), fs = require('fs'), path = require('path');
const file = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'dominion.db');
fs.mkdirSync(path.dirname(file), { recursive: true });
const raw = new DatabaseSync(file);
raw.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
const db = {
  exec: s => raw.exec(s),
  prepare: s => { const st = raw.prepare(s); return { run: (...a) => st.run(...a), get: (...a) => st.get(...a), all: (...a) => st.all(...a) }; },
  transaction: fn => (...args) => { // BEGIN IMMEDIATE = write lock, so check-then-write sequences are atomic; nested calls join the outer transaction
    if(raw.isTransaction)return fn(...args);
    raw.exec('BEGIN IMMEDIATE');
    try { const r = fn(...args); raw.exec('COMMIT'); return r; } catch (e) { try { raw.exec('ROLLBACK'); } catch {} throw e; }
  },
};
db.exec('CREATE TABLE IF NOT EXISTS migrations(id INTEGER PRIMARY KEY)');
const dir = path.join(__dirname, '..', 'migrations');
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) {
  const id = parseInt(f);
  if (!db.prepare('SELECT 1 FROM migrations WHERE id=?').get(id)) {
    db.transaction(() => { db.exec(fs.readFileSync(path.join(dir, f), 'utf8')); db.prepare('INSERT INTO migrations VALUES(?)').run(id); })();
    console.log('migration applied', f);
  }
}
module.exports = db;
