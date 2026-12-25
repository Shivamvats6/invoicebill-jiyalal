import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Play, Square, Trash2, Receipt } from 'lucide-react'
import { useApp, inr, fdate, sum, Table, Head, Form, Modal, Badge } from '../lib.jsx'
import { today } from '../../../shared/calc.js'

export function Payments() {
  const { data, del, toast, isAdmin } = useApp(), nav = useNavigate()
  return <>
    <Head title="Payments received" sub={inr(sum(data.payments, p => p.amount)) + ' collected in total'} />
    <div className="card flush"><Table rows={[...data.payments].sort((a, b) => b.date.localeCompare(a.date))} empty="Open a sent invoice and record a payment." onRow={p => nav('/invoices/' + p.invoiceId)} cols={[
      ['Date', p => fdate(p.date)], ['Number', p => <b>{p.number}</b>], ['Customer', p => data.cust(p.customerId)], ['Invoice', p => data.invoices.find(i => i.id === p.invoiceId)?.number], ['Mode', p => p.mode], ['Reference', p => p.reference], ['Amount', p => inr(p.amount), 'r'],
      ...(isAdmin ? [['', p => <button className="icon" aria-label="Delete payment" onClick={e => { e.stopPropagation(); confirm('Delete this payment?') && del('payments', p.id).then(() => toast('Deleted')) }}><Trash2 size={15} /></button>, 'r']] : [])
    ]} /></div>
  </>
}

const readFile = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f) })

export function Expenses() {
  const { data, save, del, toast, isAdmin } = useApp(), nav = useNavigate(), [edit, setEdit] = useState(null)
  const fields = [['date', 'Date', 'date', null, true], ['category', 'Category', 'select', ['Office', 'Software', 'Travel', 'Mileage', 'Marketing', 'Rent', 'Salary', 'Utilities', 'Other'], true], ['amount', 'Amount (₹) — leave 0 for mileage', 'number'], ['km', 'Distance (km)', 'number'], ['kmRate', 'Rate per km', 'number'], ['vendor', 'Vendor'], ['customerId', 'Customer (if billable)', 'select', data.customers.map(c => [c.id, c.name])], ['billable', 'Billable to customer', 'check'], ['notes', 'Notes', 'area']]
  const bill = e => nav('/invoices/new', { state: { customerId: e.customerId, expenseIds: [e.id], placeOfSupply: data.customers.find(c => c.id === e.customerId)?.state, lines: [{ name: e.category + ' expense', description: e.notes || '', qty: 1, rate: e.amount, tax: 0, discount: 0 }] } })
  return <>
    <Head title="Expenses" sub={inr(sum(data.expenses, e => e.amount)) + ' recorded'}><button className="btn primary" onClick={() => setEdit({ date: today(), kmRate: 10 })}><Plus size={16} />New expense</button></Head>
    <div className="card flush"><Table rows={[...data.expenses].sort((a, b) => b.date.localeCompare(a.date))} onRow={setEdit} cols={[
      ['Date', e => fdate(e.date)], ['Category', e => <b>{e.category}</b>], ['Vendor', e => e.vendor], ['Customer', e => e.customerId ? data.cust(e.customerId) : '—'],
      ['Receipt', e => e.receipt ? <a href={e.receipt} download={e.receiptName} onClick={x => x.stopPropagation()}><Receipt size={15} /></a> : ''],
      ['Billing', e => e.billedOn ? <Badge s="invoiced" /> : e.billable && e.customerId ? <button className="btn sm" onClick={x => { x.stopPropagation(); bill(e) }}>Invoice it</button> : '—'],
      ['Amount', e => inr(e.amount), 'r'],
      ...(isAdmin ? [['', e => <button className="icon" aria-label="Delete expense" onClick={x => { x.stopPropagation(); confirm('Delete expense?') && del('expenses', e.id) }}><Trash2 size={15} /></button>, 'r']] : [])
    ]} /></div>
    {edit && <Modal title={edit.id ? 'Edit expense' : 'New expense'} onClose={() => setEdit(null)}><ExpenseForm value={edit} fields={fields} done={async v => {
      const amount = +v.amount || Math.round((+v.km || 0) * (+v.kmRate || 0) * 100) / 100
      await save('expenses', { ...v, amount }, edit.id); toast('Saved'); setEdit(null)
    }} /></Modal>}
  </>
}
function ExpenseForm({ value, fields, done }) {
  const [file, setFile] = useState(null), { toast } = useApp()
  return <Form value={value} fields={fields} onSubmit={v => done({ ...v, ...file })}>
    <label className="field full"><span>Receipt (image/PDF, max 2 MB)</span><input type="file" accept="image/png,image/jpeg,application/pdf" onChange={async e => {
      const f = e.target.files[0]; if (!f) return
      if (f.size > 2e6) { e.target.value = ''; return toast('File is larger than 2 MB', true) }
      setFile({ receipt: await readFile(f), receiptName: f.name })
    }} /></label>
  </Form>
}

export function TimeTracking() {
  const { data, save, del, toast, isAdmin } = useApp(), nav = useNavigate(), [modal, setModal] = useState(null)
  const [timer, setTimer] = useState(() => JSON.parse(localStorage.getItem('bc_timer') || 'null'))
  const [, tick] = useState(0)
  useEffect(() => { if (!timer) return; const i = setInterval(() => tick(n => n + 1), 1000); return () => clearInterval(i) }, [timer])
  const secs = timer ? Math.floor((Date.now() - timer.start) / 1000) : 0
  const start = id => { const t = { projectId: id, start: Date.now() }; localStorage.setItem('bc_timer', JSON.stringify(t)); setTimer(t) }
  const stop = () => { localStorage.removeItem('bc_timer'); setTimer(null); setModal({ type: 'log', value: { projectId: timer.projectId, date: today(), hours: Math.max(0.01, Math.round(secs / 36) / 100), billable: true } }) }
  const logs = p => data.timelogs.filter(l => l.projectId === p.id)
  const unbilled = p => logs(p).filter(l => l.billable && !l.billedOn)
  const bill = p => { const u = unbilled(p); nav('/invoices/new', { state: { customerId: p.customerId, placeOfSupply: data.customers.find(c => c.id === p.customerId)?.state, timeIds: u.map(l => l.id), lines: [{ name: p.name + ' — billable hours', description: u.map(l => l.note).filter(Boolean).join(', '), qty: sum(u, l => l.hours), rate: +p.rate || 0, tax: 18, discount: 0 }] } }) }
  return <>
    <Head title="Time tracking" sub="Projects, timesheets and billable hours">
      <button className="btn" onClick={() => setModal({ type: 'log', value: { date: today(), billable: true } })}>Log time</button>
      <button className="btn primary" onClick={() => setModal({ type: 'project', value: {} })}><Plus size={16} />New project</button>
    </Head>
    {timer && <div className="card timer"><div><span>Running: {data.projects.find(p => p.id === timer.projectId)?.name}</span><strong>{new Date(secs * 1000).toISOString().slice(11, 19)}</strong></div><button className="btn primary" onClick={stop}><Square size={15} />Stop & save</button></div>}
    <div className="projects">{data.projects.map(p => <div className="card" key={p.id}>
      <h3>{p.name}</h3><p>{data.cust(p.customerId)} · {inr(p.rate)}/hr</p>
      <div className="age"><div><span>{sum(logs(p), l => l.hours)} hrs logged</span><b>{p.budget ? `of ${p.budget}` : ''}</b></div>{+p.budget > 0 && <p><i style={{ width: Math.min(100, sum(logs(p), l => l.hours) / p.budget * 100) + '%' }} /></p>}</div>
      <div className="actions">
        <button className="btn sm" disabled={!!timer} onClick={() => start(p.id)}><Play size={13} />Timer</button>
        <button className="btn sm" disabled={!unbilled(p).length} onClick={() => bill(p)}>Invoice {sum(unbilled(p), l => l.hours)} hrs</button>
        {isAdmin && <button className="icon" aria-label="Delete project" onClick={() => confirm('Delete project?') && del('projects', p.id).catch(e => toast(e.message, true))}><Trash2 size={15} /></button>}
      </div>
    </div>)}</div>
    <div className="card flush"><h3>Timesheet</h3><Table rows={[...data.timelogs].sort((a, b) => b.date.localeCompare(a.date))} cols={[
      ['Date', l => fdate(l.date)], ['Project', l => data.projects.find(p => p.id === l.projectId)?.name], ['Notes', l => l.note], ['Billing', l => <Badge s={l.billedOn ? 'invoiced' : l.billable ? 'open' : 'closed'} />], ['Hours', l => l.hours, 'r'],
      ...(isAdmin ? [['', l => <button className="icon" aria-label="Delete entry" onClick={() => confirm('Delete entry?') && del('timelogs', l.id)}><Trash2 size={15} /></button>, 'r']] : [])
    ]} /></div>
    {modal?.type === 'project' && <Modal title="New project" onClose={() => setModal(null)}><Form value={modal.value} fields={[['name', 'Project name', 'text', null, true], ['customerId', 'Customer', 'select', data.customers.map(c => [c.id, c.name]), true], ['rate', 'Hourly rate (₹)', 'number'], ['budget', 'Budget hours', 'number']]} onSubmit={async v => { await save('projects', v); toast('Project created'); setModal(null) }} /></Modal>}
    {modal?.type === 'log' && <Modal title="Log time" onClose={() => setModal(null)}><Form value={modal.value} fields={[['projectId', 'Project', 'select', data.projects.map(p => [p.id, p.name]), true], ['date', 'Date', 'date', null, true], ['hours', 'Hours', 'number', null, true], ['billable', 'Billable', 'check'], ['note', 'Notes', 'area']]} onSubmit={async v => { await save('timelogs', v); toast('Time saved'); setModal(null) }} /></Modal>}
  </>
}
