import { DatabaseSync } from 'node:sqlite'
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = process.env.DATA_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data')
mkdirSync(dir, { recursive: true })
export const db = new DatabaseSync(path.join(dir, 'billcraft.db'))
db.exec(`
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS orgs (id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, org TEXT NOT NULL, email TEXT UNIQUE NOT NULL, name TEXT, role TEXT, hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS records (id TEXT PRIMARY KEY, org TEXT NOT NULL, type TEXT NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS records_org ON records(org, type);
`)

// One-time upgrade: accounts created earlier switch to the Spreadsheet layout.
for (const row of db.prepare('SELECT id,data FROM orgs').all()) {
  const o = JSON.parse(row.data)
  if (!o.version) db.prepare('UPDATE orgs SET data=? WHERE id=?').run(JSON.stringify({ ...o, template: 'spreadsheet', version: 2 }), row.id)
}

export const uid = (n = 9) => randomBytes(n).toString('hex')
export const hashPassword = p => { const salt = uid(16); return salt + ':' + scryptSync(p, salt, 64).toString('hex') }
export const checkPassword = (p, h) => { const [salt, key] = h.split(':'); return timingSafeEqual(Buffer.from(key, 'hex'), scryptSync(p, salt, 64)) }

const parse = r => r && { ...JSON.parse(r.data), id: r.id }
export const list = (org, type) => db.prepare('SELECT id,data FROM records WHERE org=? AND type=? ORDER BY created DESC, rowid DESC').all(org, type).map(parse)
export const get = (org, type, id) => parse(db.prepare('SELECT id,data FROM records WHERE org=? AND type=? AND id=?').get(org, type, String(id)))
export function insert(org, type, data) {
  const id = uid()
  db.prepare('INSERT INTO records VALUES (?,?,?,?,?)').run(id, org, type, JSON.stringify({ ...data, id }), Date.now())
  return { ...data, id }
}
export function update(org, type, id, data) {
  db.prepare('UPDATE records SET data=? WHERE org=? AND type=? AND id=?').run(JSON.stringify({ ...data, id }), org, type, id)
  return { ...data, id }
}
export const remove = (org, type, id) => db.prepare('DELETE FROM records WHERE org=? AND type=? AND id=?').run(org, type, id)
export const getOrg = id => JSON.parse(db.prepare('SELECT data FROM orgs WHERE id=?').get(id).data)
export const saveOrg = (id, data) => db.prepare('INSERT INTO orgs VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').run(id, JSON.stringify(data))
export function tx(fn) {
  db.exec('BEGIN')
  try { const r = fn(); db.exec('COMMIT'); return r } catch (e) { db.exec('ROLLBACK'); throw e }
}
