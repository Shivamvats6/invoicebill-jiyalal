import { useState } from 'react'
import { Download, Printer } from 'lucide-react'
import { useApp, inr, fdate, sum, csv, Table, Head } from '../lib.jsx'
import { today } from '../../../shared/calc.js'

const group = (rows, key) => rows.reduce((m, r) => ((m[key(r)] ||= []).push(r), m), {})

export default function Reports() {
  const { data } = useApp(), t = today()
  const fy = (+t.slice(5, 7) >= 4 ? +t.slice(0, 4) : +t.slice(0, 4) - 1) + '-04-01'
  const [from, setFrom] = useState(fy), [to, setTo] = useState(t), [id, setId] = useState('customer')
  const inRange = r => r.date >= from && r.date <= to
  const inv = data.invoices.filter(i => inRange(i) && !['draft', 'void'].includes(i.status))
  const cn = data.creditnotes.filter(inRange)
  const pay = data.payments.filter(inRange), exp = data.expenses.filter(inRange)
  const tax = (docs, name) => sum(docs, d => d.taxes.find(x => x.name === name)?.amount)
  const taxable = docs => sum(docs, d => d.subTotal - d.discountAmount)

  const reports = {
    customer: ['Sales by customer', ['Customer', 'Invoices', 'Taxable', 'Total'], Object.entries(group(inv, i => i.customerId)).map(([c, r]) => [data.cust(c), r.length, taxable(r), sum(r, i => i.total)]), [2, 3]],
    item: ['Sales by item', ['Item', 'Quantity', 'Amount'], Object.entries(group(inv.flatMap(i => i.lines), l => l.name)).map(([n, r]) => [n, sum(r, l => l.qty), sum(r, l => l.amount)]), [2]],
    aging: ['Invoice ageing (as of today)', ['Invoice', 'Customer', 'Due date', 'Days overdue', 'Balance'], data.invoices.filter(i => i.balance > 0 && !['draft', 'void'].includes(i.status)).map(i => [i.number, data.cust(i.customerId), fdate(i.dueDate), Math.max(0, Math.round((new Date(t) - new Date(i.dueDate)) / 864e5)), i.balance]), [4]],
    tax: ['GST summary', ['Section', 'Taxable value', 'CGST', 'SGST', 'IGST'], [['Invoices', taxable(inv), tax(inv, 'CGST'), tax(inv, 'SGST'), tax(inv, 'IGST')], ['Less: credit notes', -taxable(cn), -tax(cn, 'CGST'), -tax(cn, 'SGST'), -tax(cn, 'IGST')]], [1, 2, 3, 4]],
    payments: ['Payments received', ['Date', 'Number', 'Customer', 'Mode', 'Amount'], pay.map(p => [fdate(p.date), p.number, data.cust(p.customerId), p.mode, p.amount]), [4]],
    expense: ['Expenses by category', ['Category', 'Entries', 'Amount'], Object.entries(group(exp, e => e.category)).map(([c, r]) => [c, r.length, sum(r, e => e.amount)]), [2]],
    cash: ['Income vs expense (cash basis)', ['Head', 'Amount'], [['Payments received', sum(pay, p => p.amount)], ['Expenses', -sum(exp, e => e.amount)], ['Net cash flow', sum(pay, p => p.amount) - sum(exp, e => e.amount)]], [1]]
  }
  const [title, head, rows, money] = reports[id]
  return <>
    <Head title="Reports" sub="Filter by date, then export or print">
      <button className="btn" onClick={() => csv(title, head, rows)}><Download size={16} />CSV</button>
      <button className="btn" onClick={() => window.print()}><Printer size={16} />Print</button>
    </Head>
    <div className="toolbar card">
      <div className="tabs">{Object.entries(reports).map(([k, r]) => <button key={k} className={id === k ? 'on' : ''} onClick={() => setId(k)}>{r[0].split(' (')[0]}</button>)}</div>
      <div className="range"><input type="date" aria-label="From" value={from} onChange={e => setFrom(e.target.value)} /><input type="date" aria-label="To" value={to} onChange={e => setTo(e.target.value)} /></div>
    </div>
    <div className="card flush print-area"><h3>{title}</h3><Table rows={rows} empty="No data in this period." cols={head.map((h, i) => [h, r => money.includes(i) ? inr(r[i]) : r[i], money.includes(i) ? 'r' : ''])} /></div>
  </>
}
