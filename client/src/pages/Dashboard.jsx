import { useNavigate, Link } from 'react-router-dom'
import { Wallet, AlertTriangle, TrendingUp, Receipt, Plus } from 'lucide-react'
import { useApp, inr, short, sum, fdate, Badge, Table, Head } from '../lib.jsx'
import { today, addDays } from '../../../shared/calc.js'

export default function Dashboard() {
  const { data, name } = useApp(), nav = useNavigate(), t = today()
  const open = data.invoices.filter(i => i.balance > 0 && !['draft', 'void'].includes(i.status))
  const overdue = open.filter(i => i.display === 'overdue')
  const month = t.slice(0, 7)
  const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(t.slice(0, 7) + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 5 + i); return d.toISOString().slice(0, 7) })
  const series = months.map(m => ({ m, income: sum(data.payments.filter(p => p.date.startsWith(m)), p => p.amount), expense: sum(data.expenses.filter(e => e.date.startsWith(m)), e => e.amount) }))
  const max = Math.max(1, ...series.flatMap(s => [s.income, s.expense]))
  const age = (lo, hi) => sum(open.filter(i => (!lo || i.dueDate <= addDays(t, -lo)) && (!hi || i.dueDate > addDays(t, -hi))), i => i.balance)
  const aging = [['Not due', sum(open.filter(i => i.dueDate >= t), i => i.balance)], ['1–30 days', age(1, 31)], ['31–60 days', age(31, 61)], ['60+ days', age(61)]]
  const kpis = [
    ['Outstanding', sum(open, i => i.balance), `${open.length} unpaid invoices`, Wallet, 'indigo'],
    ['Overdue', sum(overdue, i => i.balance), `${overdue.length} need follow-up`, AlertTriangle, 'red'],
    ['Collected this month', series[5].income, 'payments received', TrendingUp, 'green'],
    ['Expenses this month', sum(data.expenses.filter(e => e.date.startsWith(month)), e => e.amount), 'recorded spend', Receipt, 'amber']
  ]
  const reminders = open.filter(i => i.dueDate <= addDays(t, data.org.remindBefore))
  return <>
    <Head title={`Namaste, ${name.split(' ')[0]}`} sub="Here is how your business is doing today."><Link className="btn primary" to="/invoices/new"><Plus size={16} />New invoice</Link></Head>
    <div className="kpis">{kpis.map(([l, v, s, I, c]) => <div key={l} className="card kpi"><i className={c}><I size={20} /></i><span>{l}</span><strong>{inr(v)}</strong><small>{s}</small></div>)}</div>
    <div className="cols">
      <div className="card"><h3>Cash flow <small>last 6 months</small></h3>
        <div className="chart">{series.map(s => <div key={s.m}>
          <div className="bars">
            <b style={{ height: s.income / max * 100 + '%' }} title={'Received ' + inr(s.income)}><em>{s.income ? short(s.income) : ''}</em></b>
            <b className="alt" style={{ height: s.expense / max * 100 + '%' }} title={'Expenses ' + inr(s.expense)} />
          </div><span>{new Date(s.m + '-01').toLocaleString('en-IN', { month: 'short' })}</span></div>)}</div>
        <div className="legend"><span><i />Received</span><span><i className="alt" />Expenses</span></div>
      </div>
      <div className="card"><h3>Receivables ageing</h3>
        {aging.map(([l, v]) => <div className="age" key={l}><div><span>{l}</span><b>{inr(v)}</b></div><p><i style={{ width: (v / Math.max(1, sum(open, i => i.balance)) * 100) + '%' }} /></p></div>)}
      </div>
    </div>
    <div className="cols">
      <div className="card flush"><h3>Recent invoices</h3>
        <Table rows={data.invoices.slice(0, 6)} onRow={r => nav('/invoices/' + r.id)} cols={[['Number', r => <b>{r.number}</b>], ['Customer', r => data.cust(r.customerId)], ['Status', r => <Badge s={r.display} />], ['Amount', r => inr(r.total), 'r']]} />
      </div>
      <div className="card flush"><h3>Payment reminders due</h3>
        <Table rows={reminders.slice(0, 6)} empty="No reminders due." onRow={r => nav('/invoices/' + r.id)} cols={[['Customer', r => data.cust(r.customerId)], ['Due', r => fdate(r.dueDate)], ['Balance', r => inr(r.balance), 'r']]} />
      </div>
    </div>
  </>
}
