import { save } from './logic.js'
import { addDays, today } from '../shared/calc.js'

// Fictional sample data so a new account can explore every screen.
export function seed(org) {
  const t = today(), ago = n => addDays(t, -n)
  const cust = [['Sample: Neel Traders', 'Uttar Pradesh'], ['Sample: Orbit Studio', 'Delhi'], ['Sample: Kaveri Foods', 'Karnataka'], ['Sample: Maple Clinic', 'Uttar Pradesh']]
    .map(([name, state], i) => save(org, 'customers', { name, company: name.replace('Sample: ', ''), email: `client${i + 1}@example.com`, phone: '', state, address: state }))
  const items = [['Website design', 25000, 18, 'nos'], ['Hosting (yearly)', 6000, 18, 'year'], ['SEO retainer', 12000, 18, 'month'], ['Support hour', 900, 18, 'hrs']]
    .map(([name, rate, tax, unit]) => save(org, 'items', { name, rate, tax, unit, sku: name.slice(0, 3).toUpperCase(), hsn: '998314' }))
  const line = (i, qty = 1) => ({ itemId: items[i].id, name: items[i].name, qty, rate: items[i].rate, tax: items[i].tax, discount: 0 })
  const doc = (c, date, lines, extra) => ({ customerId: cust[c].id, placeOfSupply: cust[c].state, date, lines, discount: 0, ...extra })
  const inv = [[0, 150, 0], [1, 120, 2], [2, 95, 1], [3, 65, 0], [0, 40, 2], [1, 24, 1], [2, 8, 0], [3, 2, 3]]
    .map(([c, d, i], n) => save(org, 'invoices', doc(c, ago(d), [line(i), line(3, n + 1)], { status: 'sent', dueDate: addDays(ago(d), 15) })))
  inv.slice(0, 4).forEach((v, n) => save(org, 'payments', { invoiceId: v.id, amount: v.total, mode: 'UPI', date: addDays(v.date, 9 + n) }))
  save(org, 'payments', { invoiceId: inv[4].id, amount: 10000, mode: 'Bank transfer', date: ago(20) })
  save(org, 'quotes', doc(1, ago(3), [line(0), line(1)], { status: 'sent', expiryDate: addDays(t, 20) }))
  save(org, 'quotes', doc(2, ago(12), [line(2, 3)], { status: 'accepted', expiryDate: addDays(t, 10) }))
  save(org, 'recurring', doc(3, addDays(t, 6), [line(2)], { name: 'Monthly SEO', frequency: 'monthly', status: 'active' }))
  const p = save(org, 'projects', { name: 'Portal revamp', customerId: cust[1].id, rate: 900, budget: 80 })
  ;[[1, 3.5, 'UI screens'], [2, 5, 'API integration'], [4, 2, 'Client review']].forEach(([d, hours, note]) => save(org, 'timelogs', { projectId: p.id, date: ago(d), hours, note, billable: true }))
  ;[[140, 'Software', 3200], [100, 'Travel', 1800], [70, 'Office', 5400], [35, 'Software', 3200], [9, 'Marketing', 7500], [1, 'Travel', 950]]
    .forEach(([d, category, amount]) => save(org, 'expenses', { date: ago(d), category, amount, vendor: 'Sample vendor', billable: false }))
}
