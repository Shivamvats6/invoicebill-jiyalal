import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Copy, Save, RotateCcw, FileCheck2, Trash2 } from 'lucide-react'
import { useApp, inr, Head, Table } from '../lib.jsx'
import { round, inWords } from '../../../shared/calc.js'

export function gst({ amount, qty, rate, mode, supply }) {
  const gross = round((+amount || 0) * (+qty || 0)), r = +rate || 0
  const taxable = mode === 'remove' ? round(gross * 100 / (100 + r)) : gross
  const tax = mode === 'remove' ? round(gross - taxable) : round(taxable * r / 100)
  const half = round(tax / 2)
  return { taxable, tax, total: round(taxable + tax), parts: supply === 'inter' ? [['IGST', r, tax]] : [['CGST', r / 2, half], ['SGST', r / 2, round(tax - half)]] }
}

const start = { amount: '', qty: 1, rate: 18, mode: 'add', supply: 'intra' }
const load = () => { try { return JSON.parse(localStorage.getItem('bc_gst') || '[]') } catch { return [] } }

export default function Gst() {
  const { data, toast } = useApp(), nav = useNavigate()
  const [v, setV] = useState(start), [history, setHistory] = useState(load)
  const set = (k, x) => setV(o => ({ ...o, [k]: x }))
  const res = gst(v), ok = res.total > 0
  const keep = h => { setHistory(h); localStorage.setItem('bc_gst', JSON.stringify(h)) }
  const text = `Taxable value: ${inr(res.taxable)}\n${res.parts.map(([n, r, a]) => `${n} @ ${r}%: ${inr(a)}`).join('\n')}\nTotal: ${inr(res.total)}`
  const seg = (key, options) => <div className="seg">{options.map(([val, label]) => <button type="button" key={val} className={v[key] === val ? 'on' : ''} onClick={() => set(key, val)}>{label}</button>)}</div>
  const pct = res.total ? res.taxable / res.total * 100 : 100
  return <>
    <Head title="GST calculator" sub="Add or remove GST and see the CGST, SGST or IGST split">
      <button className="btn" onClick={() => setV(start)}><RotateCcw size={15} />Reset</button>
    </Head>
    <div className="cols">
      <div className="card stack gst">
        {seg('mode', [['add', 'Add GST (exclusive)'], ['remove', 'Remove GST (inclusive)']])}
        <label className="field"><span>{v.mode === 'add' ? 'Amount before GST' : 'Amount including GST'} (₹ per unit)</span><input className="big" type="number" min="0" step="any" autoFocus placeholder="0.00" value={v.amount} onChange={e => set('amount', e.target.value)} /></label>
        <label className="field"><span>Quantity</span><input type="number" min="0" step="any" value={v.qty} onChange={e => set('qty', e.target.value)} /></label>
        <div className="field"><span>GST rate</span>
          <div className="chips">{[...new Set([...data.org.taxes, 3])].sort((a, b) => a - b).map(r => <button type="button" key={r} className={+v.rate === r ? 'on' : ''} onClick={() => set('rate', r)}>{r}%</button>)}
            <input type="number" min="0" max="100" step="any" aria-label="Custom GST rate" placeholder="Custom %" value={v.rate} onChange={e => set('rate', e.target.value)} /></div></div>
        {seg('supply', [['intra', 'Same state (CGST + SGST)'], ['inter', 'Other state (IGST)']])}
      </div>
      <div className="card gst-result">
        <span>Total amount</span><strong>{inr(res.total)}</strong><em>{inWords(res.total)}</em>
        <div className="gst-bar" title="Taxable value vs tax"><i style={{ width: pct + '%' }} /></div>
        <dl><dt>Taxable value</dt><dd>{inr(res.taxable)}</dd>
          {res.parts.map(([n, r, a]) => <span key={n} className="contents"><dt>{n} @ {r}%</dt><dd>{inr(a)}</dd></span>)}
          <dt>Total GST</dt><dd>{inr(res.tax)}</dd></dl>
        <div className="actions">
          <button className="btn" disabled={!ok} onClick={() => navigator.clipboard.writeText(text).then(() => toast('Copied'), () => toast('Could not copy', true))}><Copy size={15} />Copy</button>
          <button className="btn" disabled={!ok} onClick={() => keep([{ ...v, id: Date.now() }, ...history].slice(0, 10))}><Save size={15} />Save</button>
          <button className="btn primary" disabled={!ok} onClick={() => nav('/quotes/new', { state: { lines: [{ name: '', description: '', qty: +v.qty, rate: round(res.taxable / v.qty), discount: 0, tax: +v.rate || 0 }] } })}><FileCheck2 size={15} />Make quote</button>
        </div>
      </div>
    </div>
    <div className="card flush"><h3>Saved calculations</h3>
      <Table rows={history} empty="Press Save to keep a calculation here." onRow={h => setV(h)} cols={[
        ['Type', h => h.mode === 'add' ? 'Added GST' : 'Removed GST'], ['Rate', h => h.rate + '%'], ['Taxable', h => inr(gst(h).taxable), 'r'], ['GST', h => inr(gst(h).tax), 'r'], ['Total', h => <b>{inr(gst(h).total)}</b>, 'r'],
        ['', h => <button className="icon" aria-label="Delete" onClick={e => { e.stopPropagation(); keep(history.filter(x => x.id !== h.id)) }}><Trash2 size={15} /></button>, 'r']
      ]} /></div>
  </>
}
