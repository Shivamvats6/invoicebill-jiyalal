import { useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { Plus, Link2, Pencil, Trash2, ExternalLink, Printer, Download } from 'lucide-react'
import { useApp, inr, fdate, sum, csv, Badge, Table, Head, Form, Modal } from '../lib.jsx'
import { STATES } from '../../../shared/calc.js'

const customerFields = [['name', 'Display name *', 'text', null, true], ['company', 'Company'], ['email', 'Email', 'email'], ['phone', 'Phone / WhatsApp'], ['gstin', 'GSTIN'], ['state', 'State', 'select', STATES], ['address', 'Billing address', 'area'], ['shippingAddress', 'Shipping address', 'area'], ['notes', 'Internal notes', 'area']]
const itemFields = [['name', 'Item name *', 'text', null, true], ['kind', 'Type', 'select', ['Service', 'Goods']], ['rate', 'Selling price (₹) *', 'number', null, true], ['tax', 'GST %', 'number'], ['unit', 'Unit'], ['sku', 'SKU'], ['hsn', 'HSN / SAC'], ['description', 'Description', 'area']]

const due = (data, id) => sum(data.invoices.filter(i => i.customerId === id && !['draft', 'void'].includes(i.status)), i => i.balance)

export function Customers() {
  const { data, save, toast } = useApp(), nav = useNavigate(), [open, setOpen] = useState(false), [q, setQ] = useState('')
  const rows = data.customers.filter(c => `${c.name} ${c.company} ${c.email} ${c.phone}`.toLowerCase().includes(q.toLowerCase()))
  return <>
    <Head title="Customers" sub={`${data.customers.length} contacts`}>
      <button className="btn" onClick={() => csv('customers', ['Name', 'Company', 'Email', 'Phone', 'GSTIN', 'State', 'Receivable'], rows.map(c => [c.name, c.company, c.email, c.phone, c.gstin, c.state, due(data, c.id)]))}><Download size={16} />Export</button>
      <button className="btn primary" onClick={() => setOpen(true)}><Plus size={16} />New customer</button>
    </Head>
    <div className="card flush"><div className="toolbar"><input placeholder="Search customers…" value={q} onChange={e => setQ(e.target.value)} /></div>
      <Table rows={rows} onRow={r => nav('/customers/' + r.id)} cols={[['Name', r => <div className="who"><i>{r.name.replace('Sample: ', '')[0]}</i><div><b>{r.name}</b><small>{r.company}</small></div></div>], ['Email', r => r.email], ['State', r => r.state], ['Receivable', r => inr(due(data, r.id)), 'r']]} />
    </div>
    {open && <Modal wide title="New customer" onClose={() => setOpen(false)}><Form fields={customerFields} onSubmit={async v => { await save('customers', v); toast('Customer added'); setOpen(false) }} /></Modal>}
  </>
}

export function CustomerView() {
  const { data, save, del, toast, isAdmin } = useApp(), nav = useNavigate(), { id } = useParams(), [edit, setEdit] = useState(false)
  const c = data.customers.find(x => x.id === id)
  if (!c) return <div className="empty">Customer not found.</div>
  const invoices = data.invoices.filter(i => i.customerId === id && !['draft', 'void'].includes(i.status))
  const rows = [
    ...invoices.map(i => ({ date: i.date, text: 'Invoice ' + i.number, debit: i.total, credit: 0 })),
    ...data.payments.filter(p => p.customerId === id).map(p => ({ date: p.date, text: 'Payment ' + p.number, debit: 0, credit: p.amount })),
    ...data.creditnotes.filter(n => n.customerId === id).flatMap(n => [...(n.applied || []).map(a => ({ date: a.date, text: 'Credit ' + n.number, debit: 0, credit: a.amount }))])
  ].sort((a, b) => a.date.localeCompare(b.date) || b.debit - a.debit)
  let run = 0; rows.forEach(r => { run = Math.round((run + r.debit - r.credit) * 100) / 100; r.balance = run })
  const portal = `${location.origin}/portal/${c.portalToken}`
  return <>
    <Head title={c.name} sub={[c.email, c.phone, c.gstin].filter(Boolean).join(' · ')}>
      <button className="btn" onClick={() => setEdit(true)}><Pencil size={15} />Edit</button>
      <button className="btn" onClick={() => navigator.clipboard.writeText(portal).then(() => toast('Portal link copied'), () => toast(portal))}><Link2 size={15} />Portal link</button>
      <a className="btn" href={portal} target="_blank" rel="noreferrer"><ExternalLink size={15} />Open portal</a>
      <Link className="btn primary" to="/invoices/new" state={{ customerId: id, placeOfSupply: c.state }}><Plus size={15} />Invoice</Link>
      {isAdmin && <button className="icon" aria-label="Delete customer" onClick={async () => { if (!confirm('Delete customer?')) return; try { await del('customers', id); nav('/customers') } catch (e) { toast(e.message, true) } }}><Trash2 size={16} /></button>}
    </Head>
    <div className="kpis">
      <div className="card kpi"><span>Receivable</span><strong>{inr(due(data, id))}</strong></div>
      <div className="card kpi"><span>Lifetime billed</span><strong>{inr(sum(invoices, i => i.total))}</strong></div>
      <div className="card kpi"><span>Credits available</span><strong>{inr(sum(data.creditnotes.filter(n => n.customerId === id), n => n.balance))}</strong></div>
      <div className="card kpi"><span>Review</span><strong>{c.review ? '★'.repeat(c.review.rating) : '—'}</strong><small>{c.review?.text}</small></div>
    </div>
    <div className="card flush print-area"><div className="between pad"><h3>Statement of account · {c.name}</h3><button className="btn noprint" onClick={() => window.print()}><Printer size={15} />Print</button></div>
      <Table rows={rows} cols={[['Date', r => fdate(r.date)], ['Transaction', r => r.text], ['Amount', r => r.debit ? inr(r.debit) : '', 'r'], ['Received', r => r.credit ? inr(r.credit) : '', 'r'], ['Balance', r => <b>{inr(r.balance)}</b>, 'r']]} />
    </div>
    {edit && <Modal wide title="Edit customer" onClose={() => setEdit(false)}><Form value={c} fields={customerFields} onSubmit={async v => { await save('customers', v, id); toast('Saved'); setEdit(false) }} /></Modal>}
  </>
}

export function Items() {
  const { data, save, del, toast, isAdmin } = useApp(), [edit, setEdit] = useState(null), [q, setQ] = useState('')
  const rows = data.items.filter(i => `${i.name} ${i.sku}`.toLowerCase().includes(q.toLowerCase()))
  return <>
    <Head title="Items" sub="Products and services you sell"><button className="btn primary" onClick={() => setEdit({ tax: 18, kind: 'Service' })}><Plus size={16} />New item</button></Head>
    <div className="card flush"><div className="toolbar"><input placeholder="Search name or SKU…" value={q} onChange={e => setQ(e.target.value)} /></div>
      <Table rows={rows} onRow={setEdit} cols={[['Name', r => <b>{r.name}</b>], ['SKU', r => r.sku], ['HSN/SAC', r => r.hsn], ['Unit', r => r.unit], ['GST', r => (r.tax || 0) + '%'], ['Rate', r => inr(r.rate), 'r'],
        ...(isAdmin ? [['', r => <button className="icon" aria-label="Delete item" onClick={e => { e.stopPropagation(); confirm('Delete item?') && del('items', r.id) }}><Trash2 size={15} /></button>, 'r']] : [])]} />
    </div>
    {edit && <Modal title={edit.id ? 'Edit item' : 'New item'} onClose={() => setEdit(null)}><Form value={edit} fields={itemFields} onSubmit={async v => { await save('items', v, edit.id); toast('Saved'); setEdit(null) }} /></Modal>}
  </>
}
