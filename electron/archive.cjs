const { StoreError } = require('./native-messages.cjs')
const { createHash } = require('node:crypto')
const { zipSync, unzipSync } = require('fflate')
const { gunzipSync, gzipSync } = require('node:zlib')
const { writeFileSync, readFileSync } = require('node:fs')
const { join } = require('node:path')
const decode = (b) => JSON.parse(typeof b === 'string' ? b : gunzipSync(b).toString())
const hash = (b) => createHash('sha256').update(b).digest('hex')
const encode = (data) => Buffer.from(JSON.stringify(data))
const requireValue = (ok, code = 'invalidBackup') => {
  if (!ok) throw new StoreError(code)
}
const id = (x) => typeof x === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(x)
const integer = (x) => Number.isSafeInteger(x) && x >= 0
const languages = require('./code-languages.json')
const validLanguage = (code) =>
  code === undefined || (typeof code === 'string' && Object.hasOwn(languages, code))
const modes = ['copy', 'recall']
const validOptions = (o) =>
  o &&
  modes.includes(o.mode) &&
  ['rows', 'columns', 'ghost'].includes(o.layout) &&
  ['block', 'line', 'live', 'end'].includes(o.feedback)
const key = (t) => t.id + '/' + t.version
function validate(meta, files) {
  // TypeTest and typetest.json identify the existing backup format.
  requireValue(meta.schema === 1 && meta.app === 'TypeTest', 'unsupported')
  const { versions, active, runs, settings } = meta
  requireValue(Array.isArray(versions) && Array.isArray(active) && Array.isArray(runs) && settings)
  const versionSet = new Set()
  for (const t of versions) {
    requireValue(
      validLanguage(t.language) &&
        (t.practiceComments === undefined || typeof t.practiceComments === 'boolean') &&
        id(t.id) &&
        integer(t.version) &&
        t.version > 0 &&
        typeof t.text === 'string' &&
        t.text.trim() &&
        typeof t.name === 'string' &&
        typeof t.category === 'string' &&
        Array.isArray(t.tags) &&
        t.tags.every((x) => typeof x === 'string') &&
        integer(t.updated) &&
        !versionSet.has(key(t)),
    )
    versionSet.add(key(t))
  }
  for (const a of active) requireValue(versionSet.has(key(a)))
  const ids = new Set()
  let bytes = 0
  for (const r of runs) {
    requireValue(
      validLanguage(r.language) &&
        (r.commentsOmitted === undefined || typeof r.commentsOmitted === 'boolean') &&
        (r.targetLines === undefined || (integer(r.targetLines) && r.targetLines > 0)) &&
        id(r.id) &&
        !ids.has(r.id) &&
        integer(r.started) &&
        id(r.itemId) &&
        integer(r.version) &&
        integer(r.from) &&
        r.to >= r.from &&
        integer(r.to) &&
        typeof r.group === 'string' &&
        typeof r.name === 'string' &&
        validOptions(r.options) &&
        Number.isFinite(r.elapsedMs) &&
        r.elapsedMs >= 0 &&
        Array.isArray(r.timeline) &&
        r.created &&
        (!r.summary || Array.isArray(r.summary.buckets)),
    )
    if (r.summary)
      for (const b of r.summary.buckets)
        requireValue(
          typeof b.key === 'string' &&
            Array.isArray(b.timing) &&
            b.timing.every(Number.isFinite) &&
            integer(b.n),
        )
    ids.add(r.id)
    const data = files['events/' + r.id + '.gz']
    if (r.bytes) {
      requireValue(data && data.length === r.bytes && hash(data) === r.digest, 'corrupt')
      const payload = JSON.parse(gunzipSync(data, { maxOutputLength: 256 * 1024 * 1024 }).toString())
      requireValue(
        typeof payload.target === 'string' &&
          Array.isArray(payload.events) &&
          payload.events.every(
            (e) => Number.isFinite(e.t) && ['edit', 'up', 'down', 'move', 'pause', 'resume'].includes(e.kind),
          ),
      )
      bytes += r.bytes
    }
  }
  requireValue(
    integer(settings.capacity) &&
      settings.capacity <= 512 &&
      bytes <= settings.capacity * 1048576 &&
      typeof settings.record === 'boolean',
  )
  requireValue(!Object.keys(settings.options).length || validOptions(settings.options))
  const auto = settings.auto
  if (auto && Object.keys(auto).length) {
    requireValue(
      ['duration', 'count', 'forever'].includes(auto.unit) &&
        ['full', 'mixed', 'part'].includes(auto.scope) &&
        Number.isInteger(auto.goal) &&
        auto.goal >= 0 &&
        auto.goal < 7 &&
        Array.isArray(auto.mix) &&
        auto.mix.length === 4 &&
        auto.mix.every(integer) &&
        auto.mix.reduce((p, x) => p + x, 0) === 100 &&
        integer(auto.amount) &&
        auto.amount <= 180 &&
        integer(auto.minutes) &&
        auto.minutes <= 180,
    )
  }
}
function unpack(contents) {
  const files = unzipSync(new Uint8Array(contents), {
    filter: (f) =>
      ['typetest.json', 'sha256.txt'].includes(f.name) || /^events\/[a-zA-Z0-9-]+\.gz$/.test(f.name),
  })
  const data = files['typetest.json']
  requireValue(data && hash(data) === Buffer.from(files['sha256.txt'] ?? []).toString(), 'checksum')
  const meta = JSON.parse(Buffer.from(data).toString())
  validate(meta, files)
  return { meta, files }
}
function archive(db, dir) {
  function make({ templates = true, results = true, replays = true } = {}) {
    const settings = { capacity: 32, record: true, auto: {}, options: {} }
    if (results)
      for (const { key, json } of db.prepare('SELECT * FROM config').all())
        if (Object.hasOwn(settings, key)) settings[key] = JSON.parse(json)
    const versions = templates
      ? db
          .prepare('SELECT json FROM versions')
          .all()
          .map((r) => JSON.parse(r.json))
      : []
    const active = templates ? db.prepare('SELECT id,version FROM active').all() : []
    const files = {}
    const runs = results
      ? db
          .prepare('SELECT id,json,star,replay FROM runs')
          .all()
          .map((row) => {
            const r = { ...decode(row.json), star: !!row.star, bytes: 0 }
            if (row.replay && replays) {
              files['events/' + row.id + '.gz'] = [row.replay, { level: 0 }]
              r.digest = hash(row.replay)
              r.bytes = row.replay.length
            }
            return r
          })
      : []
    const data = encode({
      app: 'TypeTest',
      schema: 1,
      created: Date.now(),
      versions,
      active,
      runs,
      settings,
      templates,
      results,
    })
    files['typetest.json'] = data
    files['sha256.txt'] = Buffer.from(hash(data))
    return Buffer.from(zipSync(files))
  }
  function sources() {
    const files = {}
    const rows = db.prepare('SELECT v.json FROM active JOIN versions v USING(id,version)').all()
    for (const [i, row] of rows.entries()) {
      const t = JSON.parse(row.json)
      const code = (validLanguage(t.language) && t.language) || 'cpp'
      const suffix = languages[code].extensions[0]
      const name = t.name
        .replace(/[\u0000-\u001f\\/:*?"<>|]/g, '_')
        .slice(0, 100)
        .replace(/\.[a-z0-9]+$/i, (ext) =>
          Object.values(languages).some((lang) => lang.extensions.includes(ext.slice(1).toLowerCase()))
            ? ''
            : ext,
        )
      files[i + 1 + '-' + name + '.' + suffix] = Buffer.from(t.text)
    }
    requireValue(rows.length, 'noTemplates')
    return Buffer.from(zipSync(files))
  }
  function inspect({ meta, files }, overwrite = false) {
    const { versions, runs, settings } = meta
    let imported = 0,
      added = 0,
      bytes = 0,
      replays = 0
    const existing = db.prepare('SELECT json FROM versions WHERE id=? AND version=?')
    for (const item of versions) {
      const prev = !overwrite && existing.get(item.id, item.version)
      if (!prev) imported++
      else {
        const original = JSON.parse(prev.json)
        requireValue(
          original.text === item.text && (original.language ?? 'cpp') === (item.language ?? 'cpp'),
          'conflict',
        )
      }
    }
    const find = db.prepare('SELECT length(replay) n FROM runs WHERE id=?')
    for (const r of runs) {
      const prev = !overwrite && find.get(r.id)
      if (!prev) added++
      if (!prev?.n && r.bytes) {
        bytes += r.bytes
        replays++
      }
    }
    const used = overwrite ? 0 : db.prepare('SELECT coalesce(sum(length(replay)),0) n FROM runs').get().n
    const capacity = overwrite
      ? settings.capacity
      : JSON.parse(db.prepare("SELECT json FROM config WHERE key='capacity'").get()?.json ?? '32')
    return {
      imported,
      added,
      bytes,
      replays,
      versions: versions.length,
      templates: meta.active.length,
      runs: runs.length,
      created: meta.created,
      over: used + bytes > capacity * 1048576,
      capacity,
      overwrite,
      partial: !meta.templates || !meta.results,
    }
  }
  function restore(bundle, overwrite) {
    const stats = inspect(bundle, overwrite)
    requireValue(!stats.over, 'capacity')
    const { meta, files } = bundle
    const bak = join(dir, require('../package.json').brandEnglish + '-before-restore-' + Date.now() + '.bak')
    writeFileSync(bak, make(), { flag: 'wx' })
    unpack(readFileSync(bak))
    db.exec('BEGIN IMMEDIATE')
    try {
      if (overwrite)
        db.exec(
          "DELETE FROM active;DELETE FROM versions;DELETE FROM config WHERE key != 'editor';DELETE FROM runs",
        )
      const save = db.prepare('INSERT OR IGNORE INTO versions(id,version,json) VALUES(?,?,?)')
      for (const t of meta.versions) save.run(t.id, t.version, JSON.stringify(t))
      const up = db.prepare(
        'INSERT INTO active VALUES (?,?) ON CONFLICT(id) DO UPDATE SET version=max(active.version,excluded.version)',
      )
      for (const a of meta.active) up.run(a.id, a.version)
      const cfg = db.prepare('INSERT OR IGNORE INTO config VALUES(?,?)')
      if (meta.results)
        for (const k of ['capacity', 'record', 'options', 'auto'])
          cfg.run(k, JSON.stringify(meta.settings[k] ?? {}))
      const add = db.prepare(
        'INSERT INTO runs(id,started,json,star,replay) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET replay=coalesce(runs.replay,excluded.replay)',
      )
      for (const { digest, bytes, star, ...r } of meta.runs) {
        const data = bytes ? Buffer.from(files['events/' + r.id + '.gz']) : null
        add.run(r.id, r.started, gzipSync(encode(r)), star ? 1 : 0, data)
      }
      db.exec('COMMIT')
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
    return { bak, ...stats }
  }
  function totals() {
    const values = db
      .prepare('SELECT count(*) n,coalesce(sum(length(cast(json as blob))),0) bytes FROM versions')
      .get()
    const sizes = db
      .prepare('SELECT coalesce(sum(length(json)),0) bytes,coalesce(sum(length(replay)),0) events FROM runs')
      .get()
    const cfg = db.prepare('SELECT coalesce(sum(length(json)),0) n FROM config').get()
    const page = db.prepare('PRAGMA page_size').get().page_size,
      count = db.prepare('PRAGMA page_count').get().page_count
    return {
      versions: values.n,
      source: values.bytes,
      stats: sizes.bytes,
      events: sizes.events,
      preferences: cfg.n,
      dbSize: page * count,
    }
  }
  return { make, sources, inspect, restore, totals }
}
module.exports = { archive, unpack }
