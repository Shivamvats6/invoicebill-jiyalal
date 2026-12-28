import { db, uid, hashPassword, saveOrg, tx } from './db.js'
import { defaultOrg } from './logic.js'

const COMPANY = {
  name: 'Jiyalal Suraksha Solution Private Limited', phone: '8796540080', website: 'https://jiyalalsuraksha.com/', state: 'Delhi',
  address: 'House No. 3, Third Floor, Front side Portion\nInder Enclave, Rohtak Road\nNangloi Delhi 110041\nIndia'
}

// The portal serves one company: reuse the organisation that already holds the most data.
export const mainOrg = () => db.prepare('SELECT o.id FROM orgs o LEFT JOIN records r ON r.org=o.id GROUP BY o.id ORDER BY COUNT(r.id) DESC LIMIT 1').get()?.id

export function setAdmin(email, password, { removeOthers = false } = {}) {
  email = String(email || '').trim().toLowerCase()
  if (!/^\S+@\S+\.\S+$/.test(email) || String(password || '').length < 8) throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD (8+ characters) are required')
  return tx(() => {
    let org = mainOrg()
    if (!org) { org = uid(); saveOrg(org, { ...defaultOrg(COMPANY.name, email), ...COMPANY }) }
    const user = db.prepare('SELECT id FROM users WHERE email=?').get(email)
    const id = user?.id || uid()
    if (user) {
      db.prepare("UPDATE users SET org=?, role='admin', hash=? WHERE id=?").run(org, hashPassword(password), id)
      db.prepare('DELETE FROM sessions WHERE user=?').run(id)
    } else db.prepare('INSERT INTO users VALUES (?,?,?,?,?,?)').run(id, org, email, 'Admin', 'admin', hashPassword(password))
    if (removeOthers) {
      db.prepare('DELETE FROM users WHERE id<>?').run(id)
      db.prepare('DELETE FROM sessions WHERE user<>?').run(id)
    }
    return { id, org }
  })
}
