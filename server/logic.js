import { list, get, insert, update, getOrg, saveOrg, uid, tx } from './db.js'
import { totals, round, today, addDays, nextDate } from '../shared/calc.js'

export const TYPES = ['customers','items','quotes','invoices','recurring','challans','creditnotes','payments','expenses','projects','timelogs']
const NUMBERED = { quotes: 'quote', invoices: 'invoice', challans: 'challan', creditnotes: 'creditnote', payments: 'payment' }
export const DOCS = ['quotes','invoices','recurring','challans','creditnotes']

export class Bad extends Error { constructor(m, status = 400) { super(m); this.status = status } }

export const defaultOrg = (name, email) => ({
  name, email, phone: '', address: '', state: 'Uttar Pradesh', gstin: '', website: '', logo: '', upi: '', bank: '',
  color: '#4f46e5', template: 'spreadsheet', signature: '', version: 2, terms: 'Payment is due by the due date mentioned above.', notes: 'Thank you for your business!',
  paymentTerms: 15, taxes: [0, 5, 18, 40], remindBefore: 3, remindAfter: [1, 7, 15],
  series: { invoice: { prefix: 'INV-', next: 1 }, quote: { prefix: 'QT-', next: 1 }, challan: { prefix: 'DC-', next: 1 }, creditnote: { prefix: 'CN-', next: 1 }, payment: { prefix: 'PAY-', next: 1 } }
})

function takeNumber(org, type) {
  const o = getOrg(org), s = o.series[NUMBERED[type]]
  const used = new Set(list(org, type).map(r => r.number))
  let number
  do { number = s.prefix + String(s.next++).padStart(5, '0') } while (used.has(number))
  saveOrg(org, o)
  return number
}

const paidOn = (org, id) => round(list(org, 'payments').filter(p => p.invoiceId === id).reduce((s, p) => s + +p.amount, 0))
const creditedOn = (org, id) => round(list(org, 'creditnotes').reduce((s, c) => s + (c.applied || []).filter(a => a.invoiceId === id).reduce((t, a) => t + a.amount, 0), 0))

// Read model: adds balances and derived statuses (never stored).
export function view(org, type, rows) {
  if (type === 'invoices') {
    const pays = {}, creds = {}
    list(org, 'payments').forEach(p => pays[p.invoiceId] = (pays[p.invoiceId] || 0) + +p.amount)
    list(org, 'creditnotes').forEach(c => (c.applied || []).forEach(a => creds[a.invoiceId] = (creds[a.invoiceId] || 0) + a.amount))
    return rows.map(r => {
      const paid = round(pays[r.id] || 0), credited = round(creds[r.id] || 0)
      const balance = r.status === 'void' ? 0 : round(r.total - paid - credited)
      let display = r.status === 'draft' && r.sendAt ? 'scheduled' : r.status
      if (r.status !== 'void' && r.status !== 'draft') {
        display = balance <= 0 ? 'paid' : r.dueDate < today() ? 'overdue' : paid + credited > 0 ? 'partial' : r.status
      }
      return { ...r, paid, credited, balance, display }
    })
  }
  if (type === 'creditnotes') return rows.map(r => {
    const used = round((r.applied || []).reduce((s, a) => s + a.amount, 0) + +(r.refunded || 0))
    const balance = round(r.total - used)
    return { ...r, balance, display: balance <= 0 ? 'closed' : 'open' }
  })
  if (type === 'quotes') return rows.map(r => ({ ...r, display: r.status === 'sent' && r.expiryDate && r.expiryDate < today() ? 'expired' : r.status }))
  return rows.map(r => ({ ...r, display: r.status }))
}

const need = (cond, msg) => { if (!cond) throw new Bad(msg) }

export function save(org, type, body, id) {
  return tx(() => {
    const old = id ? get(org, type, id) : null
    if (id && !old) throw new Bad('Record not found', 404)
    const data = { ...old, ...body }
    delete data.id; delete data.display; delete data.balance; delete data.paid; delete data.credited
    // server-owned fields cannot be set by the client
    for (const k of ['portalToken', 'shareToken', 'applied', 'refunded', 'number', 'sendAt', 'sendSubject', 'sendNote', 'sendOrigin', 'sendError', 'retryAt', 'sentAt', 'emailed']) {
      if (old && k in old) data[k] = old[k]; else delete data[k]
    }

    if (type === 'customers') {
      need(String(data.name || '').trim(), 'Customer name is required')
      data.portalToken ||= uid(18)
    }
    if (type === 'items') { need(String(data.name || '').trim(), 'Item name is required'); need(+data.rate >= 0, 'Rate cannot be negative') }
    if (type === 'projects') need(data.name && get(org, 'customers', data.customerId), 'Project name and customer are required')
    if (type === 'timelogs') need(get(org, 'projects', data.projectId) && +data.hours > 0, 'Project and hours are required')
    if (type === 'expenses') need(+data.amount > 0 && data.date, 'Date and amount are required')
      need(!data.receipt || /^data:(image\/(png|jpeg)|application\/pdf);base64,/.test(data.receipt), 'Receipt must be a PNG, JPG or PDF')
    if (DOCS.includes(type)) {
      need(get(org, 'customers', data.customerId), 'Select a customer')
      need(data.lines?.length && data.lines.every(l => l.name && +l.qty > 0 && +l.rate >= 0), 'Every line needs a name, quantity and rate')
      need(data.date, 'Date is required')
      // carry the item's HSN/SAC onto the line when the form did not send one
      data.lines = data.lines.map(l => l.hsn === undefined && l.itemId ? { ...l, hsn: get(org, 'items', l.itemId)?.hsn || '' } : l)
      Object.assign(data, totals(data, getOrg(org).state))
      need(data.total >= 0, 'Total cannot be negative')
      data.status ||= type === 'recurring' ? 'active' : type === 'challans' ? 'open' : 'draft'
      if (data.status !== 'draft') { delete data.sendAt; delete data.sendError; delete data.retryAt }
      if (type === 'invoices') {
        data.dueDate ||= addDays(data.date, getOrg(org).paymentTerms)
        data.shareToken ||= uid(18)
        if (old) need(data.total >= round(paidOn(org, id) + creditedOn(org, id)), 'Total cannot be less than payments and credits already recorded')
        if (data.status === 'void') need(!paidOn(org, id) && !creditedOn(org, id), 'Delete payments/credits before voiding')
      }
      if (type === 'recurring') { if (!old || old.date !== data.date) data.nextDate = data.date; data.anchor = +data.date.slice(8) }
      if (type === 'creditnotes' && old) need(data.total >= round((old.applied || []).reduce((s, a) => s + a.amount, 0) + +(old.refunded || 0)), 'Total is lower than the amount already used')
    }
    if (type === 'payments') {
      const inv = get(org, 'invoices', data.invoiceId)
      need(inv && !['void', 'draft'].includes(inv.status), 'Select a sent invoice')
      need(+data.amount > 0, 'Amount must be greater than zero')
      const [v] = view(org, 'invoices', [inv])
      const own = old && old.invoiceId === inv.id ? +old.amount : 0
      need(+data.amount <= round(v.balance + own), `Amount exceeds balance due (${round(v.balance + own)})`)
      data.amount = round(data.amount); data.customerId = inv.customerId; data.date ||= today()
    }
    if (NUMBERED[type] && !data.number) data.number = takeNumber(org, type)
    const saved = old ? update(org, type, id, data) : insert(org, type, data)
    if (type === 'invoices' && !old) {
      // mark source time/expenses as billed
      for (const [t, ids] of [['timelogs', saved.timeIds], ['expenses', saved.expenseIds]])
        for (const x of ids || []) { const r = get(org, t, x); if (r) update(org, t, x, { ...r, billedOn: saved.id }) }
    }
    return saved
  })
}

export function applyCredit(org, creditId, invoiceId, amount) {
  return tx(() => {
    const c = get(org, 'creditnotes', creditId), inv = get(org, 'invoices', invoiceId)
    need(c && inv && c.customerId === inv.customerId && !['void', 'draft'].includes(inv.status), 'Choose an open invoice of the same customer')
    const cv = view(org, 'creditnotes', [c])[0], iv = view(org, 'invoices', [inv])[0]
    amount = round(amount)
    need(amount > 0 && amount <= cv.balance && amount <= iv.balance, 'Amount exceeds credit or invoice balance')
    return update(org, 'creditnotes', creditId, { ...c, applied: [...(c.applied || []), { invoiceId, amount, date: today() }] })
  })
}

export function runRecurring(org) {
  for (const r of list(org, 'recurring')) {
    let p = r, guard = 0
    try { while (p.status === 'active' && p.nextDate <= today() && (!p.endDate || p.nextDate <= p.endDate) && guard++ < 36) {
      const { id, number, nextDate: nd, anchor, frequency, endDate, status, name, dueDate, ...rest } = p
      save(org, 'invoices', { ...rest, date: nd, dueDate: '', status: 'sent', recurringId: id })
      p = update(org, 'recurring', id, { ...p, nextDate: nextDate(nd, frequency, anchor) })
    } } catch (e) { console.error('Recurring profile failed:', r.name, e.message) }
  }
}
