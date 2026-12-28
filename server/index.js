import express from 'express'
import path from 'node:path'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { db, uid, hashPassword, checkPassword, list, get, update, remove, getOrg, saveOrg } from './db.js'
import { TYPES, DOCS, Bad, view, save, applyCredit, runRecurring } from './logic.js'
import { createCaptcha, verifyCaptcha } from './captcha.js'
import { setAdmin, mainOrg } from './admin.js'
import { mailReady, sendMail } from './mail.js'
import { documentMail, logoFile } from './template.js'
import { schedule, unschedule, runScheduled } from './schedule.js'
import { today } from '../shared/calc.js'

const app = express()
app.disable('x-powered-by')
app.set('trust proxy', 'loopback') // real visitor IP when running behind Nginx
app.use((req, res, next) => { res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin' }); next() })
app.use(express.json({ limit: '4mb' }))
const api = express.Router()
app.use('/api', api)

const session = userId => {
  const token = uid(24)
  db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(token, userId, Date.now() + 30 * 864e5)
  return token
}
const validUser = ({ name, email, password }) => {
  if (!name?.trim() || !/^\S+@\S+\.\S+$/.test(email || '') || (password || '').length < 8) throw new Bad('Name, valid email and password (8+ characters) are required')
  if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email.toLowerCase())) throw new Bad('This email is already registered')
}

const attempts = new Map()
api.get('/captcha', (req, res) => res.set('Cache-Control', 'no-store').json(createCaptcha()))
api.post('/login', (req, res) => {
  const key = req.ip, a = attempts.get(key) || { n: 0, at: Date.now() }
  if (Date.now() - a.at > 15 * 60e3) { a.n = 0; a.at = Date.now() }
  if (a.n >= 10) throw new Bad('Too many attempts. Try again after 15 minutes.', 429)
  if (!verifyCaptcha(req.body.captchaId, req.body.captcha)) throw new Bad('Captcha is wrong or expired')
  const u = db.prepare('SELECT * FROM users WHERE email=?').get(String(req.body.email || '').trim().toLowerCase())
  if (!u || !checkPassword(String(req.body.password || ''), u.hash)) { a.n++; attempts.set(key, a); throw new Bad('Wrong email or password', 401) }
  attempts.delete(key)
  db.prepare('DELETE FROM sessions WHERE expires<?').run(Date.now())
  res.json({ token: session(u.id) })
})

// Company logo for emails (public).
api.get('/logo', (req, res) => {
  const id = mainOrg(), logo = id && logoFile(getOrg(id))
  if (!logo) throw new Bad('No logo', 404)
  res.set('Cache-Control', 'public, max-age=3600').type(logo.contentType).send(logo.content)
})

// ---- customer portal (public, token based) ----
const findByToken = (type, field, token) => {
  const row = db.prepare(`SELECT org,id FROM records WHERE type=? AND json_extract(data,'$.${field}')=?`).get(type, token)
  if (!row) throw new Bad('This link is not valid', 404)
  return { org: row.org, rec: get(row.org, type, row.id) }
}
const publicOrg = org => { const { series, remindAfter, remindBefore, ...o } = getOrg(org); return o }
api.get('/portal/:token', (req, res) => {
  const { org, rec } = findByToken('customers', 'portalToken', req.params.token)
  const mine = t => view(org, t, list(org, t).filter(r => r.customerId === rec.id))
  res.json({
    org: publicOrg(org), customer: { name: rec.name, company: rec.company, email: rec.email, address: rec.address, shippingAddress: rec.shippingAddress, gstin: rec.gstin },
    invoices: mine('invoices').filter(i => !['draft', 'void'].includes(i.status)),
    quotes: mine('quotes').filter(q => q.status !== 'draft'),
    payments: mine('payments'), creditnotes: mine('creditnotes').filter(c => c.status !== 'draft')
  })
})
api.post('/portal/:token/quote/:id', (req, res) => {
  const { org, rec } = findByToken('customers', 'portalToken', req.params.token)
  const q = get(org, 'quotes', req.params.id)
  const [v] = q ? view(org, 'quotes', [q]) : []
  if (!v || q.customerId !== rec.id || v.display !== 'sent') throw new Bad('This quote can no longer be answered')
  if (!['accepted', 'declined'].includes(req.body.status)) throw new Bad('Invalid response')
  update(org, 'quotes', q.id, { ...q, status: req.body.status, customerComment: String(req.body.comment || '').slice(0, 500) })
  res.json({ ok: true })
})
api.post('/portal/:token/review', (req, res) => {
  const { org, rec } = findByToken('customers', 'portalToken', req.params.token)
  const rating = Math.min(5, Math.max(1, Math.round(+req.body.rating) || 5))
  update(org, 'customers', rec.id, { ...rec, review: { rating, text: String(req.body.text || '').slice(0, 500), date: today() } })
  res.json({ ok: true })
})
api.get('/share/:token', (req, res) => {
  const { org, rec } = findByToken('invoices', 'shareToken', req.params.token)
  if (['draft', 'void'].includes(rec.status)) throw new Bad('This invoice is not available', 404)
  const c = get(org, 'customers', rec.customerId)
  res.json({ org: publicOrg(org), doc: view(org, 'invoices', [rec])[0], customer: { name: c?.name, company: c?.company, address: c?.address, shippingAddress: c?.shippingAddress, gstin: c?.gstin, email: c?.email } })
})

// ---- authenticated ----
api.use((req, res, next) => {
  const token = (req.headers.authorization || '').replace('Bearer ', '')
  const u = db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user WHERE s.token=? AND s.expires>?').get(token, Date.now())
  if (!u) return res.status(401).json({ error: 'Please sign in' })
  req.user = u; req.org = u.org; req.token = token
  next()
})
const admin = (req, res, next) => { if (req.user.role !== 'admin') throw new Bad('Only an admin can do this', 403); next() }

api.post('/logout', (req, res) => { db.prepare('DELETE FROM sessions WHERE token=?').run(req.token); res.json({ ok: true }) })
api.get('/bootstrap', (req, res) => {
  runRecurring(req.org)
  const data = Object.fromEntries(TYPES.map(t => [t, view(req.org, t, list(req.org, t))]))
  res.json({
    user: { id: req.user.id, name: req.user.name, email: req.user.email, role: req.user.role },
    org: getOrg(req.org), users: db.prepare('SELECT id,name,email,role FROM users WHERE org=?').all(req.org),
    mail: mailReady(), ...data
  })
})
api.put('/org', admin, (req, res) => {
  const next = { ...getOrg(req.org), ...req.body }
  if (!next.name?.trim()) throw new Bad('Company name is required')
  if (!/^#[0-9a-f]{6}$/i.test(next.color)) throw new Bad('Invalid colour')
  saveOrg(req.org, next); res.json(next)
})
api.post('/users', admin, (req, res) => {
  validUser(req.body)
  const { name, email, password, role } = req.body
  db.prepare('INSERT INTO users VALUES (?,?,?,?,?,?)').run(uid(), req.org, email.toLowerCase(), name, role === 'admin' ? 'admin' : 'staff', hashPassword(password))
  res.json({ ok: true })
})
api.delete('/users/:id', admin, (req, res) => {
  if (req.params.id === req.user.id) throw new Bad('You cannot remove yourself')
  if (db.prepare('DELETE FROM users WHERE id=? AND org=?').run(req.params.id, req.org).changes) db.prepare('DELETE FROM sessions WHERE user=?').run(req.params.id)
  res.json({ ok: true })
})
api.post('/password', (req, res) => {
  const { current, password } = req.body
  if (!checkPassword(String(current || ''), req.user.hash)) throw new Bad('Current password is wrong')
  if (String(password || '').length < 8) throw new Bad('New password needs 8 or more characters')
  db.prepare('UPDATE users SET hash=? WHERE id=?').run(hashPassword(password), req.user.id)
  db.prepare('DELETE FROM sessions WHERE user=? AND token<>?').run(req.user.id, req.token)
  res.json({ ok: true })
})
api.post('/creditnotes/:id/apply', (req, res) => res.json(applyCredit(req.org, req.params.id, req.body.invoiceId, req.body.amount)))
api.post('/creditnotes/:id/refund', (req, res) => {
  const c = get(req.org, 'creditnotes', req.params.id)
  const amount = +req.body.amount
  if (!c || !(amount > 0) || amount > view(req.org, 'creditnotes', [c])[0].balance) throw new Bad('Refund exceeds credit balance')
  res.json(update(req.org, 'creditnotes', c.id, { ...c, refunded: +(c.refunded || 0) + amount }))
})
api.post('/email', async (req, res) => {
  if (!mailReady()) throw new Bad('Email is not configured. Add SMTP settings in .env (see README).')
  const { customerId, subject, message, type, id, origin } = req.body
  const rec = DOCS.includes(type) ? get(req.org, type, id) : null
  if (type && !rec) throw new Bad('Record not found', 404)
  if (rec?.status === 'void') throw new Bad('A void document cannot be emailed')
  const c = get(req.org, 'customers', rec ? rec.customerId : customerId)
  if (!c?.email) throw new Bad('This customer has no email address')
  const org = getOrg(req.org)
  if (!rec) await sendMail(org, c.email, String(subject), String(message))
  else {
    const base = (process.env.APP_URL || (/^https?:\/\/[^\s/]+$/.test(origin || '') ? origin : '')).replace(/\/$/, '')
    const [doc] = view(req.org, type, [rec])
    await sendMail(org, c.email, String(subject), documentMail({ org, customer: c, type, doc, note: String(message || ''), base }))
    // Customer links work only for sent documents, so a draft becomes "sent" once the mail has gone.
    const now = get(req.org, type, id)
    if (['invoices', 'quotes', 'creditnotes'].includes(type) && now?.status === 'draft') update(req.org, type, id, { ...now, status: type === 'creditnotes' ? 'open' : 'sent', sendAt: '', sendError: '', retryAt: '' })
  }
  res.json({ ok: true })
})

api.post('/invoices/:id/schedule', (req, res) => res.json(schedule(req.org, req.params.id, req.body)))
api.delete('/invoices/:id/schedule', (req, res) => res.json(unschedule(req.org, req.params.id)))

const checkType = req => { if (!TYPES.includes(req.params.type)) throw new Bad('Not found', 404); return req.params.type }
api.post('/:type', (req, res) => res.json(save(req.org, checkType(req), req.body)))
api.put('/:type/:id', (req, res) => res.json(save(req.org, checkType(req), req.body, req.params.id)))
api.delete('/:type/:id', admin, (req, res) => {
  const type = checkType(req), { id } = req.params
  const used = (t, f) => list(req.org, t).some(f)
  if (type === 'customers' && [...DOCS, 'payments', 'projects', 'expenses'].some(t => used(t, r => r.customerId === id))) throw new Bad('Customer has transactions and cannot be deleted')
  if (type === 'projects' && used('timelogs', r => r.projectId === id)) throw new Bad('Delete the time entries first')
  if (type === 'invoices' && (used('payments', p => p.invoiceId === id) || used('creditnotes', c => c.applied?.some(a => a.invoiceId === id)))) throw new Bad('Invoice has payments or credits. Delete those first.')
  if (type === 'creditnotes' && used('creditnotes', c => c.id === id && (c.applied?.length || c.refunded))) throw new Bad('Credit note has already been used')
  if (type === 'invoices') for (const t of ['timelogs', 'expenses']) list(req.org, t).filter(r => r.billedOn === id).forEach(r => update(req.org, t, r.id, { ...r, billedOn: '' }))
  remove(req.org, type, id); res.json({ ok: true })
})

api.use((req, res) => res.status(404).json({ error: 'Not found' }))
app.use((err, req, res, next) => {
  if (!err.status) console.error(err)
  res.status(err.status || 500).json({ error: err.status ? err.message : 'Something went wrong' })
})

const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client', 'dist')
if (existsSync(dist)) {
  app.use(express.static(dist))
  app.use((req, res) => res.sendFile(path.join(dist, 'index.html')))
}
setInterval(() => db.prepare('SELECT id FROM orgs').all().forEach(o => { try { runRecurring(o.id) } catch (e) { console.error(e.message) } }), 3600e3).unref()
setInterval(() => runScheduled().catch(e => console.error(e.message)), 30e3).unref()
runScheduled().catch(e => console.error(e.message))
// First start on an empty database: create the admin from the environment.
if (!db.prepare('SELECT 1 FROM users').get()) {
  if (process.env.ADMIN_EMAIL) setAdmin(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD)
  else console.warn('No users yet. Set ADMIN_EMAIL and ADMIN_PASSWORD in .env and restart.')
}
const port = process.env.PORT || 4000
app.listen(port, process.env.HOST || '0.0.0.0', () => console.log(`BillCraft running on http://localhost:${port}`))
