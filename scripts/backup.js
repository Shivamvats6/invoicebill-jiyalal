// Consistent copy of the database; keeps the latest 14.
import { mkdirSync, readdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { db } from '../server/db.js'

const dir = process.env.BACKUP_DIR || 'backups'
mkdirSync(dir, { recursive: true })
db.prepare('VACUUM INTO ?').run(path.join(dir, `billcraft-${new Date().toISOString().replace(/[:.]/g, '-')}.db`))
readdirSync(dir).filter(f => f.startsWith('billcraft-')).sort().slice(0, -14).forEach(f => rmSync(path.join(dir, f)))
