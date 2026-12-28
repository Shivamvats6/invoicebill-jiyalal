import { useState } from 'react'
import { useNavigate, useParams, useLocation, Link, NavLink } from 'react-router-dom'
import { Plus, Trash2, Printer, Send, CalendarClock, Copy, Link2, MessageCircle, Download, Pencil } from 'lucide-react'
import { useApp, api, inr, fdate, sum, csv, Badge, Table, Head, Field, Form, Modal } from '../lib.jsx'
import Paper from '../paper.jsx'
import { totals, today, addDays, STATES } from '../../../shared/calc.js'

export const META = {
  quotes: { title: 'Quotes', one: 'Quote', tabs: ['all', 'draft', 'sent', 'accepted', 'declined', 'expired', 'invoiced'] },
  invoices: { title: 'Invoices', one: 'Invoice', tabs: ['all', 'draft', 'scheduled', 'sent', 'partial', 'overdue', 'paid', 'void'] },
  recurring: { title: 'Recurring invoices', one: 'Recurring profile', tabs: ['all', 'active', 'paused'] },
  challans: { title: 'Delivery challans', one: 'Delivery challan', tabs: ['all', 'open', 'delivered', 'invoiced', 'returned'] },
  creditnotes: { title: 'Credit notes', one: 'Credit note', tabs: ['all', 'open', 'closed'] }
}

const fdateTime = s => `${fdate(s.slice(0, 10))}, ${s.slice(11)}`

export function DocList({ type }) {
  const { data } = useApp(), nav = useNavigate(), [tab, setTab] = useState('all'), [q, setQ] = useState('')
  const m = META[type]
  const rows = data[type].filter(r => (tab === 'all' || r.display === tab) && `${r.number} ${r.name} ${data.cust(r.customerId)}`.toLowerCase().includes(q.toLowerCase()))
  return <>
    <Head title={m.title} sub={`${data[type].length} records · ${inr(sum(rows, r => r.total))} shown`}>
      <button className="btn" onClick={() => csv(type, ['Number', 'Date', 'Customer', 'Status', 'Total', 'Balance'], rows.map(r => [r.number || r.name, r.date, data.cust(r.customerId), r.display, r.total, r.balance ?? '']))}><Download size={16} />Export</button>
      <Link className="btn primary" to={`/${type}/new`}><Plus size={16} />New</Link>
    </Head>
    <div className="card flush">
      <div className="toolbar"><div className="tabs">{m.tabs.map(t => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}</div>
        <input placeholder="Search number or customer…" value={q} onChange={e => setQ(e.target.value)} /></div>
      <Table rows={rows} onRow={r => nav(`/${type}/${r.id}`)} cols={[
        ['Date', r => fdate(r.date)],
        [type === 'recurring' ? 'Profile' : 'Number', r => <b>{r.number || r.name}</b>],
        ['Customer', r => data.cust(r.customerId)],
        ...(type === 'recurring' ? [['Frequency', r => r.frequency], ['Next invoice', r => fdate(r.nextDate)]] : type === 'invoices' ? [['Due date', r => fdate(r.dueDate)]] : []),
        ['Status', r => <Badge s={r.display} />],
        ['Amount', r => inr(r.total), 'r'],
        ...(['invoices', 'creditnotes'].includes(type) ? [['Balance', r => inr(r.balance), 'r']] : [])
      ]} />
    </div>
  </>
}

const blank = { name: '', description: '', qty: 1, rate: 0, discount: 0, tax: 18 }

export function DocForm({ type }) {
  const { data, save, toast } = useApp(), nav = useNavigate(), { id } = useParams(), { state } = useLocation()
  const old = data[type].find(r => r.id === id)
  const [d, setD] = useState(() => old || { date: today(), lines: [{ ...blank }], discount: 0, shipping: 0, adjustment: 0, notes: data.org.notes, terms: data.org.terms, frequency: 'monthly', ...(type === 'quotes' && { expiryDate: addDays(today(), 30) }), ...state })
  const [busy, setBusy] = useState(false)
  const set = (k, v) => setD(x => ({ ...x, [k]: v }))
  const line = (i, patch) => set('lines', d.lines.map((l, j) => j === i ? { ...l, ...patch } : l))
  const calc = totals(d, data.org.state)
  const input = (k, t = 'text') => <input type={t} value={d[k] ?? ''} step="any" onChange={e => set(k, e.target.value)} />

  const submit = async (status) => {
    setBusy(true)
    try {
      const r = await save(type, { ...d, ...(status && { status }) }, id)
      toast(META[type].one + ' saved'); nav(`/${type}/${r.id}`)
    } catch (e) { toast(e.message, true) } finally { setBusy(false) }
  }
  return <form onSubmit={e => { e.preventDefault(); submit() }}>
    <Head title={(id ? 'Edit ' : 'New ') + META[type].one.toLowerCase()} />
    <div className="card grid3">
      <Field label="Customer *"><select required value={d.customerId || ''} onChange={e => { const c = data.customers.find(c => c.id === e.target.value); setD({ ...d, customerId: e.target.value, placeOfSupply: c?.state || '' }) }}>
        <option value="">Select customer…</option>{data.customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <Link to="/customers" className="hint">+ Add customer</Link></Field>
      <Field label="Place of supply"><select value={d.placeOfSupply || ''} onChange={e => set('placeOfSupply', e.target.value)}><option value="">Same state</option>{STATES.map(s => <option key={s}>{s}</option>)}</select></Field>
      <Field label="Reference / PO number">{input('reference')}</Field>
      <Field label="Subject" full><input placeholder="e.g. Annual Maintenance Contract (AMC)" value={d.subject || ''} onChange={e => set('subject', e.target.value)} /></Field>
      <Field label={type === 'recurring' ? 'Start date *' : 'Date *'}>{input('date', 'date')}</Field>
      {type === 'invoices' && <Field label={`Due date (blank = ${data.org.paymentTerms} days)`}>{input('dueDate', 'date')}</Field>}
      {type === 'quotes' && <Field label="Expiry date">{input('expiryDate', 'date')}</Field>}
      {type === 'recurring' && <>
        <Field label="Profile name *"><input required value={d.name || ''} onChange={e => set('name', e.target.value)} /></Field>
        <Field label="Repeat every"><select value={d.frequency} onChange={e => set('frequency', e.target.value)}>{['weekly', 'monthly', 'quarterly', 'halfyearly', 'yearly'].map(f => <option key={f}>{f}</option>)}</select></Field>
        <Field label="End date (optional)">{input('endDate', 'date')}</Field>
      </>}
    </div>
    <div className="card flush">
      <div className="scroll"><table className="lines">
        <thead><tr><th>Item</th><th>Qty</th><th>Rate</th><th>Disc %</th><th>GST %</th><th className="r">Amount</th><th /></tr></thead>
        <tbody>{d.lines.map((l, i) => <tr key={i}>
          <td className="item">
            <input required list="items" placeholder="Type or pick an item" value={l.name} onChange={e => { const it = data.items.find(x => x.name === e.target.value); line(i, it ? { name: it.name, itemId: it.id, hsn: it.hsn || '', rate: it.rate, tax: it.tax ?? 0, description: it.description || '' } : { name: e.target.value, ...(l.itemId && { itemId: '', hsn: '' }) }) }} />
            <input placeholder="Description (optional)" value={l.description || ''} onChange={e => line(i, { description: e.target.value })} />
            <label className="hsn">HSN/SAC <input placeholder="Code" value={l.hsn || ''} onChange={e => line(i, { hsn: e.target.value })} /></label>
          </td>
          {['qty', 'rate', 'discount'].map(k => <td key={k}><input type="number" min="0" step="any" max={k === 'discount' ? 100 : undefined} value={l[k]} onChange={e => line(i, { [k]: e.target.value })} /></td>)}
          <td><select value={l.tax} onChange={e => line(i, { tax: +e.target.value })}>{[...new Set([...data.org.taxes, +l.tax])].sort((a, b) => a - b).map(t => <option key={t} value={t}>{t}</option>)}</select></td>
          <td className="r"><b>{inr(calc.lines[i].amount)}</b></td>
          <td><button type="button" className="icon" aria-label="Remove line" disabled={d.lines.length === 1} onClick={() => set('lines', d.lines.filter((_, j) => j !== i))}><Trash2 size={16} /></button></td>
        </tr>)}</tbody>
      </table></div>
      <datalist id="items">{data.items.map(i => <option key={i.id} value={i.name} />)}</datalist>
      <div className="pad"><button type="button" className="btn" onClick={() => set('lines', [...d.lines, { ...blank }])}><Plus size={16} />Add line</button></div>
    </div>
    <div className="cols">
      <div className="card stack">
        <Field label="Customer notes"><textarea rows="3" value={d.notes || ''} onChange={e => set('notes', e.target.value)} /></Field>
        <Field label="Terms & conditions"><textarea rows="3" value={d.terms || ''} onChange={e => set('terms', e.target.value)} /></Field>
      </div>
      <div className="card summary">
        <div><span>Sub total</span><b>{inr(calc.subTotal)}</b></div>
        <div><span>Discount %</span>{input('discount', 'number')}</div>
        {calc.taxes.map(t => <div key={t.name}><span>{t.name}</span><b>{inr(t.amount)}</b></div>)}
        <div><span>Shipping</span>{input('shipping', 'number')}</div>
        <div><span>Adjustment</span>{input('adjustment', 'number')}</div>
        <div className="grand"><span>Total</span><b>{inr(calc.total)}</b></div>
      </div>
    </div>
    <div className="sticky">
      <button type="button" className="btn" onClick={() => nav(-1)}>Cancel</button>
      <button className="btn" disabled={busy}>Save</button>
      {['invoices', 'quotes'].includes(type) && (!id || old?.status === 'draft') && <button type="button" className="btn primary" disabled={busy} onClick={e => e.target.form.reportValidity() && submit('sent')}>Save & mark as sent</button>}
    </div>
  </form>
}

export function DocView({ type }) {
  const { data, save, del, act, toast, isAdmin } = useApp(), nav = useNavigate(), { id } = useParams()
  const [modal, setModal] = useState(null)
  const doc = data[type].find(r => r.id === id)
  if (!doc) return <div className="empty">Record not found.</div>
  const customer = data.customers.find(c => c.id === doc.customerId)
  const run = async (fn, msg) => { try { await fn(); msg && toast(msg) } catch (e) { toast(e.message, true) } }
  const status = s => run(() => save(type, { status: s }, id), 'Marked as ' + s)
  const copyFields = () => { const { customerId, placeOfSupply, lines, discount, shipping, adjustment, notes, terms, reference, subject } = doc; return { customerId, placeOfSupply, lines, discount, shipping, adjustment, notes, terms, reference, subject } }
  const convert = () => run(async () => {
    const r = await save('invoices', { ...copyFields(), date: today(), status: 'draft' })
    await save(type, { status: 'invoiced' }, id); toast('Converted to invoice'); nav('/invoices/' + r.id)
  })
  const link = `${location.origin}/share/${doc.shareToken}`
  const message = `Hello ${customer?.name},\n\n${META[type].one} ${doc.number} for ${inr(doc.total)} from ${data.org.name}.\n${doc.dueDate && type === 'invoices' ? `Balance ${inr(doc.balance)} is due on ${fdate(doc.dueDate)}.\n` : ''}${doc.status === 'draft' ? '' : `View online: ${type === 'invoices' ? link : `${location.origin}/portal/${customer?.portalToken}`}\n`}\nThank you.`
  const history = data.payments.filter(p => p.invoiceId === id)
  const openInvoices = data.invoices.filter(i => i.customerId === doc.customerId && i.balance > 0 && !['draft', 'void'].includes(i.status))
  return <div className="split">
    <div className="card flush side noprint">
      <header><b>All {META[type].title.toLowerCase()}</b><Link className="btn sm primary" to={`/${type}/new`} aria-label="New"><Plus size={14} /></Link></header>
      {data[type].map(r => <NavLink key={r.id} to={`/${type}/${r.id}`} end>
        <div><b>{data.cust(r.customerId)}</b><span>{inr(r.total)}</span></div>
        <small>{r.number || r.name} · {fdate(r.date)}</small><div><Badge s={r.display} /></div>
      </NavLink>)}
    </div>
    <div className="detail">
    <Head title={doc.number || doc.name} sub={<><Badge s={doc.display} /> {customer?.name}{doc.customerComment ? ` · “${doc.customerComment}”` : ''}</>}>
      {!(doc.status === 'void') && <Link className="btn" to={`/${type}/${id}/edit`}><Pencil size={15} />Edit</Link>}
      {['invoices', 'quotes'].includes(type) && doc.status === 'draft' && <button className="btn" onClick={() => status('sent')}><Send size={15} />Mark sent</button>}
      {type === 'invoices' && doc.status === 'draft' && <button className="btn primary" onClick={() => setModal('schedule')}><CalendarClock size={15} />{doc.sendAt ? 'Reschedule' : 'Schedule send'}</button>}
      {type === 'invoices' && doc.status === 'draft' && doc.sendAt && <button className="btn" onClick={() => run(() => act(`/invoices/${id}/schedule`, null, 'DELETE'), 'Schedule cancelled')}>Cancel schedule</button>}
      {type === 'invoices' && doc.balance > 0 && doc.status !== 'draft' && <button className="btn primary" onClick={() => setModal('pay')}>Record payment</button>}
      {type === 'quotes' && doc.status === 'sent' && <><button className="btn" onClick={() => status('accepted')}>Accept</button><button className="btn" onClick={() => status('declined')}>Decline</button></>}
      {type === 'quotes' && doc.status === 'accepted' && <button className="btn" onClick={() => run(async () => { await save('projects', { name: `${doc.number} project`, customerId: doc.customerId, rate: doc.lines[0].rate }); nav('/time') }, 'Project created')}>Create project</button>}
      {(type === 'quotes' && ['sent', 'accepted'].includes(doc.status) || type === 'challans' && doc.status !== 'invoiced') && <button className="btn primary" onClick={convert}>Convert to invoice</button>}
      {type === 'challans' && doc.status === 'open' && <button className="btn" onClick={() => status('delivered')}>Mark delivered</button>}
      {type === 'recurring' && <button className="btn" onClick={() => status(doc.status === 'active' ? 'paused' : 'active')}>{doc.status === 'active' ? 'Pause' : 'Resume'}</button>}
      {type === 'creditnotes' && doc.balance > 0 && <><button className="btn primary" onClick={() => setModal('apply')}>Apply to invoice</button><button className="btn" onClick={() => setModal('refund')}>Refund</button></>}
    </Head>
    <div className="toolrow">
      <button onClick={() => window.print()}><Printer size={15} />Print / PDF</button>
      <button onClick={() => setModal('email')}><Send size={15} />Email</button>
      <button onClick={() => window.open(`https://wa.me/${(customer?.phone || '').replace(/\D/g, '').replace(/^(\d{10})$/, '91$1')}?text=${encodeURIComponent(message)}`, '_blank', 'noopener')}><MessageCircle size={15} />WhatsApp</button>
      {type === 'invoices' && !['draft', 'void'].includes(doc.status) && <button onClick={() => run(() => navigator.clipboard.writeText(link), 'Link copied')}><Link2 size={15} />Copy link</button>}
      <button onClick={() => nav(`/${type}/new`, { state: copyFields() })}><Copy size={15} />Clone</button>
      {type === 'invoices' && !['void', 'paid'].includes(doc.display) && <button onClick={() => confirm('Void this invoice?') && status('void')}>Void</button>}
      {isAdmin && <button className="danger" onClick={() => confirm('Delete permanently?') && run(async () => { await del(type, id); nav('/' + type) }, 'Deleted')}><Trash2 size={15} />Delete</button>}
    </div>
    {type === 'invoices' && doc.status === 'draft' && doc.sendAt && <div className="card noprint">
      <b>Scheduled for {fdateTime(doc.sendAt)} (IST)</b>
      <p>{data.mail ? `Will be emailed to ${customer?.email}.` : 'Email is not configured, so it will only be marked as sent. No email will go out.'}</p>
      {doc.sendError && <p className="error">Last attempt failed: {doc.sendError}. It will retry in 15 minutes.</p>}
    </div>}
    {type === 'invoices' && doc.sentAt && doc.emailed === false && <div className="card noprint">Marked as sent by schedule on {fdateTime(doc.sentAt)}. No email was sent.</div>}
    {['invoices', 'quotes'].includes(type) && doc.display === 'draft' && <div className="card next noprint">
      <span><b>What's next?</b> Email this {META[type].one.toLowerCase()} to your customer or mark it as sent.</span>
      <span className="actions"><button className="btn primary" onClick={() => setModal('email')}>Send {META[type].one.toLowerCase()}</button><button className="btn" onClick={() => status('sent')}>Mark as sent</button></span>
    </div>}
    <Paper type={type} doc={doc} org={data.org} customer={customer} />
    {type === 'invoices' && history.length > 0 && <div className="card flush noprint"><h3>Payment history</h3><Table rows={history} cols={[['Date', p => fdate(p.date)], ['Number', p => p.number], ['Mode', p => p.mode], ['Amount', p => inr(p.amount), 'r']]} /></div>}
    {modal === 'pay' && <Modal title={'Record payment · ' + doc.number} onClose={() => setModal(null)}>
      <Form value={{ amount: doc.balance, date: today(), mode: 'UPI' }} fields={[['amount', 'Amount (₹)', 'number', null, true], ['date', 'Date', 'date', null, true], ['mode', 'Mode', 'select', ['UPI', 'Cash', 'Bank transfer', 'Cheque', 'Card']], ['reference', 'Reference']]}
        onSubmit={async v => { await save('payments', { ...v, invoiceId: id }); toast('Payment recorded'); setModal(null) }} />
    </Modal>}
    {modal === 'schedule' && <Modal title={'Schedule ' + doc.number} onClose={() => setModal(null)}>
      <p>{data.mail ? `The invoice will be emailed to ${customer?.email || '(no email added)'} at this time.` : 'Email is not configured (SMTP in .env). The invoice will only be marked as sent; no email will go out.'} The invoice date changes to the send date.</p>
      <Form submit="Schedule" value={{ sendAt: doc.sendAt || addDays(today(), 1) + 'T10:00', subject: doc.sendSubject || `Invoice ${doc.number} from ${data.org.name}`, note: doc.sendNote || '' }}
        fields={[['sendAt', 'Send on (India time)', 'datetime-local', null, true], ['subject', 'Email subject'], ['note', 'Personal message (optional)', 'area']]}
        onSubmit={async v => { await act(`/invoices/${id}/schedule`, { ...v, origin: location.origin }); toast('Invoice scheduled'); setModal(null) }} />
    </Modal>}
    {modal === 'apply' && <Modal title="Apply credit" onClose={() => setModal(null)}>
      <Form value={{ amount: doc.balance }} fields={[['invoiceId', 'Invoice', 'select', openInvoices.map(i => [i.id, `${i.number} (due ${inr(i.balance)})`]), true], ['amount', 'Amount', 'number', null, true]]}
        onSubmit={async v => { await act(`/creditnotes/${id}/apply`, v); toast('Credit applied'); setModal(null) }} />
    </Modal>}
    {modal === 'refund' && <Modal title="Refund credit" onClose={() => setModal(null)}>
      <Form value={{ amount: doc.balance }} fields={[['amount', 'Refund amount', 'number', null, true]]} onSubmit={async v => { await act(`/creditnotes/${id}/refund`, v); toast('Refund recorded'); setModal(null) }} />
    </Modal>}
    {modal === 'email' && <Modal title="Send email" onClose={() => setModal(null)}>
      {data.mail && <p>{doc.number || doc.name} details, amount{['invoices', 'quotes'].includes(type) ? ', Download PDF button' : ''} and company contact are added to the email automatically.</p>}
      <Form submit={data.mail ? 'Send' : 'Open in mail app'} value={{ subject: `${META[type].one} ${doc.number || ''} from ${data.org.name}`, message: data.mail ? '' : message }} fields={[['subject', 'Subject'], ['message', data.mail ? 'Personal message (optional)' : 'Message', 'area']]}
        onSubmit={async v => {
          if (data.mail) { await act('/email', { ...v, type, id, origin: location.origin }); toast('Email sent') }
          else location.href = `mailto:${customer?.email || ''}?subject=${encodeURIComponent(v.subject)}&body=${encodeURIComponent(v.message)}`
          setModal(null)
        }} />
    </Modal>}
    </div>
  </div>
}
