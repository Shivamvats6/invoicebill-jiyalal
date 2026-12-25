// Create or reset the admin login from ADMIN_EMAIL / ADMIN_PASSWORD.
//   npm run set-admin                  keeps other logins
//   npm run set-admin -- --only        removes every other login (business data is kept)
import { setAdmin } from '../server/admin.js'
import { db } from '../server/db.js'

setAdmin(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD, { removeOthers: process.argv.includes('--only') })
console.log('Admin ready. Logins:', db.prepare('SELECT email, role FROM users').all().map(u => `${u.email} (${u.role})`).join(', '))
