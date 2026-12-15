const { StoreError } = require('./native-messages.cjs')
const { DatabaseSync } = require('node:sqlite')
const { gzipSync, gunzipSync } = require('node:zlib')
const encode = (v) => gzipSync(JSON.stringify(v))
const decode = (data) => JSON.parse(typeof data === 'string' ? data : gunzipSync(data).toString())

function openStore(path) {
  const db = new DatabaseSync(path)
  db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;')
  db.exec(`
    CREATE TABLE IF NOT EXISTS versions(
      id TEXT NOT NULL, version INTEGER NOT NULL, json TEXT NOT NULL,
      PRIMARY KEY(id,version));
    CREATE TABLE IF NOT EXISTS active(id TEXT PRIMARY KEY,version INTEGER NOT NULL,
      FOREIGN KEY(id,version) REFERENCES versions(id,version));
    CREATE TABLE IF NOT EXISTS config(key TEXT PRIMARY KEY,json TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY,started INTEGER NOT NULL,
      json TEXT NOT NULL,star INTEGER DEFAULT 0, replay BLOB);
  `)
  if (
    !db
      .prepare('PRAGMA table_info(runs)')
      .all()
      .some((c) => c.name === 'accessed')
  )
    db.exec('ALTER TABLE runs ADD COLUMN accessed INTEGER')
  const read = (key, def) =>
    JSON.parse(db.prepare('SELECT json FROM config WHERE key=?').get(key)?.json ?? JSON.stringify(def))
  const write = (key, v) =>
    db.prepare('INSERT OR REPLACE INTO config VALUES (?,?)').run(key, JSON.stringify(v))
  function txn(fn) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const v = fn()
      db.exec('COMMIT')
      return v
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }
  function trim(limit, incoming = 0) {
    const rows = db
      .prepare(
        'SELECT id,star,length(replay) n FROM runs WHERE replay IS NOT NULL ORDER BY coalesce(accessed,started),rowid',
      )
      .all()
    const protectedBytes = rows.reduce((sum, row) => sum + (row.star ? row.n : 0), 0)
    if (protectedBytes + incoming > limit) return false
    let total = rows.reduce((sum, row) => sum + row.n, incoming)
    for (const row of rows) {
      if (total <= limit) break
      if (!row.star) {
        db.prepare('UPDATE runs SET replay=NULL WHERE id=?').run(row.id)
        total -= row.n
      }
    }
    return true
  }
  function state() {
    // Preserve the v1 shape when the profile has no local editor preferences.
    const editor = read('editor', null)
    const templates = db
      .prepare('SELECT v.json FROM active JOIN versions v USING(id,version)')
      .all()
      .map((r) => JSON.parse(r.json))
      .sort((a, b) => b.updated - a.updated)
    const runs = db
      .prepare('SELECT json,star,coalesce(length(replay),0) bytes FROM runs ORDER BY started DESC')
      .all()
      .map((r) => ({ ...decode(r.json), star: !!r.star, bytes: r.bytes }))
    return {
      templates,
      runs,
      options: read('options', {}),
      capacity: read('capacity', 32),
      record: read('record', true),
      auto: read('auto', {}),
      ...(editor ? { editor } : {}),
    }
  }
  const api = {
    close: () => db.close(),
    state,
    archive: require('./archive.cjs').archive(db, require('node:path').dirname(path)),
    version: (id, v) =>
      JSON.parse(db.prepare('SELECT json FROM versions WHERE id=? AND version=?').get(id, v)?.json ?? 'null'),
    saveTemplates: (items) =>
      txn(() => {
        for (const item of items) {
          if (
            !item.text.trim() ||
            !item.id ||
            !Number.isSafeInteger(item.version) ||
            (item.practiceComments !== undefined && typeof item.practiceComments !== 'boolean')
          )
            throw new StoreError('invalidTemplate')
          const old = api.version(item.id, item.version)
          if (old && (old.text !== item.text || (old.language ?? 'cpp') !== (item.language ?? 'cpp')))
            throw new StoreError('versionExists')
          db.prepare(
            'INSERT INTO versions VALUES(?,?,?) ON CONFLICT(id,version) DO UPDATE SET json=excluded.json',
          ).run(item.id, item.version, JSON.stringify(item))
          db.prepare('INSERT OR REPLACE INTO active VALUES(?,?)').run(item.id, item.version)
        }
      }),
    removeTemplate: (id) => {
      db.prepare('DELETE FROM active WHERE id=?').run(id)
    },
    config: (key, value) =>
      txn(() => {
        if (!['capacity', 'options', 'record', 'auto', 'editor'].includes(key))
          throw new StoreError('invalidPreference')
        if (key === 'capacity' && (!Number.isInteger(value) || value < 0 || !trim(value * 1048576)))
          throw new StoreError('pinnedLimit')
        write(key, value)
      }),
    saveRun: (summary, events) =>
      txn(() => {
        const limit = read('capacity', 32) * 1048576
        let data = limit && read('record', true) ? gzipSync(JSON.stringify(events)) : null
        if (data && !trim(limit, data.length)) data = null
        db.prepare('INSERT INTO runs(id,started,json,replay) VALUES(?,?,?,?)').run(
          summary.id,
          summary.started,
          encode(summary),
          data,
        )
        return data?.length ?? 0
      }),
    replay: (id) => {
      const data = db.prepare('SELECT replay FROM runs WHERE id=?').get(id)?.replay
      if (data) db.prepare('UPDATE runs SET accessed=? WHERE id=?').run(Date.now(), id)
      return data ? JSON.parse(gunzipSync(data).toString()) : null
    },
    changeRun: (id, action) => {
      const command = {
        star: 'UPDATE runs SET star=1-star WHERE id=?',
        forget: 'UPDATE runs SET replay=NULL WHERE id=?',
        delete: 'DELETE FROM runs WHERE id=?',
        clean: 'UPDATE runs SET replay=NULL WHERE star=0',
      }
      if (!Object.hasOwn(command, action)) throw new StoreError('invalidHistory')
      db.prepare(command[action]).run(...(action === 'clean' ? [] : [id]))
    },
  }
  return api
}
module.exports = { openStore }
