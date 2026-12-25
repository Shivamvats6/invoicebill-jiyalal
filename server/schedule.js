import { db, list, get, update, getOrg } from './db.js'
import { mailReady, sendMail } from './mail.js'
import { Bad, view } from './logic.js'
import { addDays } from '../shared/calc.js'

// Schedule times are stored as "YYYY-MM-DDTHH:mm" in India time.
const istNow = (plusMinutes = 0) => new Date(Date.now() + (330 + plusMinutes) * 60e3).toISOString().slice(0, 16)

export function schedule(org, id, { sendAt, subject, note, origin }) {
  const inv = get(org, 'invoices', id)
  if (!inv || inv.status !== 'draft') throw new Bad('Only a draft invoice can be scheduled')
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(sendAt || '') || Number.isNaN(Date.parse(sendAt)) || sendAt <= istNow()) throw new Bad('Choose a future date and time')
  if (mailReady() && !get(org, 'customers', inv.customerId)?.email) throw new Bad('Add an email address for this customer first')
  // The invoice is dated on the day it goes out; the payment period stays the same.
  const date = sendAt.slice(0, 10)
  const term = Math.max(0, Math.round((new Date(inv.dueDate) - new Date(inv.date)) / 864e5))
  return update(org, 'invoices', id, {
    ...inv, date, dueDate: addDays(date, term), sendAt, sendError: '', retryAt: '',
    sendSubject: String(subject || '').slice(0, 200), sendNote: String(note || '').slice(0, 2000),
    sendOrigin: /^https?:\/\/[^\s/]+$/.test(origin || '') ? origin : ''
  })
}

export function unschedule(org, id) {
  const inv = get(org, 'invoices', id)
  if (!inv?.sendAt) throw new Bad('This invoice is not scheduled')
  return update(org, 'invoices', id, { ...inv, sendAt: '', sendError: '', retryAt: '' })
}

let running = false
export async function runScheduled() {
  if (running) return
  running = true
  try {
    for (const { id: orgId } of db.prepare('SELECT id FROM orgs').all()) {
      const due = list(orgId, 'invoices').filter(i => i.status === 'draft' && i.sendAt && i.sendAt <= istNow() && !(i.retryAt > istNow()))
      for (const { id } of due) {
        // Re-read: the user may have edited or cancelled while earlier mails were going out.
        const inv = get(orgId, 'invoices', id)
        if (!inv || inv.status !== 'draft' || !inv.sendAt || inv.sendAt > istNow()) continue
        let emailed = false
        try {
          if (mailReady()) {
            const org = getOrg(orgId), c = get(orgId, 'customers', inv.customerId)
            if (!c?.email) throw new Error('Customer has no email address')
            const [v] = view(orgId, 'invoices', [inv])
            const base = (process.env.APP_URL || inv.sendOrigin || '').replace(/\/$/, '')
            const text = [`Hello ${c.name},`, inv.sendNote, `Invoice ${inv.number} for Rs. ${v.total.toFixed(2)} from ${org.name}.\nBalance Rs. ${v.balance.toFixed(2)} is due on ${inv.dueDate}.`, base && `View and download: ${base}/share/${inv.shareToken}`, 'Thank you.'].filter(Boolean).join('\n\n')
            await sendMail(org, c.email, inv.sendSubject || `Invoice ${inv.number} from ${org.name}`, text)
            emailed = true
          }
          const now = get(orgId, 'invoices', id)
          if (now?.status === 'draft') update(orgId, 'invoices', id, { ...now, status: 'sent', sendAt: '', sendError: '', retryAt: '', sentAt: istNow(), emailed })
        } catch (e) {
          console.error('Scheduled send failed:', inv.number, e.message)
          const now = get(orgId, 'invoices', id)
          if (now?.sendAt) update(orgId, 'invoices', id, { ...now, sendError: e.message.slice(0, 200), retryAt: istNow(15) })
        }
      }
    }
  } finally { running = false }
}
