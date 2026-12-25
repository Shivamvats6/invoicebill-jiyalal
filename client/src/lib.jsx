import { createContext, useContext, useEffect, useState } from 'react'
import { X } from 'lucide-react'

export const getToken = () => localStorage.getItem('bc_token') || sessionStorage.getItem('bc_token')
export const clearToken = () => { localStorage.removeItem('bc_token'); sessionStorage.removeItem('bc_token') }

export async function api(path, method = 'GET', body) {
  const token = getToken()
  const res = await fetch('/api' + path, { method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) }, body: body && JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  if (res.status === 401 && token && path !== '/login') { clearToken(); location.href = '/' }
  if (!res.ok) throw new Error(data.error || 'Request failed')
  return data
}

export const Ctx = createContext(null)
export const useApp = () => useContext(Ctx)

export const inr = n => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 }).format(n || 0)
export const short = n => '₹' + new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 }).format(n || 0)
export const fdate = d => d ? new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'
export const sum = (rows, f) => Math.round(rows.reduce((s, r) => s + (+f(r) || 0), 0) * 100) / 100

export const Badge = ({ s }) => <span className={'badge ' + s}>{s}</span>

export function csv(name, head, rows) {
  const cell = v => { let s = String(v ?? ''); if (/^[=+@\t\r]/.test(s) || /^-\D/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"` }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\ufeff' + [head, ...rows].map(r => r.map(cell).join(',')).join('\n')], { type: 'text/csv' }))
  a.download = name + '.csv'; a.click(); URL.revokeObjectURL(a.href)
}

export function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const k = e => e.key === 'Escape' && onClose()
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  }, [onClose])
  return <div className="overlay" onMouseDown={e => e.target === e.currentTarget && onClose()}>
    <div className={'modal' + (wide ? ' wide' : '')} role="dialog" aria-label={title}>
      <header><h3>{title}</h3><button className="icon" onClick={onClose} aria-label="Close"><X size={18} /></button></header>
      {children}
    </div>
  </div>
}

export function Field({ label, children, full }) {
  return <label className={'field' + (full ? ' full' : '')}><span>{label}</span>{children}</label>
}

// Schema driven form: [key, label, type, options]
export function Form({ fields, value, onSubmit, submit = 'Save', children }) {
  const [v, set] = useState(value || {})
  const [busy, setBusy] = useState(false)
  const { toast } = useApp() || {}
  const go = async e => {
    e.preventDefault(); setBusy(true)
    try { await onSubmit(v) } catch (err) { toast?.(err.message, true) } finally { setBusy(false) }
  }
  return <form onSubmit={go} className="grid2">
    {fields.map(([k, label, type = 'text', opts, required]) => {
      const p = { value: v[k] ?? '', required, onChange: e => set({ ...v, [k]: e.target.value }) }
      if (type === 'check') return <label key={k} className="check full"><input type="checkbox" checked={!!v[k]} onChange={e => set({ ...v, [k]: e.target.checked })} />{label}</label>
      return <Field key={k} label={label} full={type === 'area'}>
        {type === 'select' ? <select {...p}><option value="">Select…</option>{opts.map(o => Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o}>{o}</option>)}</select>
          : type === 'area' ? <textarea rows="3" {...p} /> : <input type={type} step={type === 'number' ? 'any' : undefined} min={type === 'number' ? 0 : undefined} {...p} />}
      </Field>
    })}
    {children}
    <div className="full actions"><button className="btn primary" disabled={busy}>{busy ? 'Saving…' : submit}</button></div>
  </form>
}

export function Table({ cols, rows, onRow, empty = 'Nothing here yet.' }) {
  if (!rows.length) return <div className="empty">{empty}</div>
  return <div className="scroll"><table>
    <thead><tr>{cols.map(c => <th key={c[0]} className={c[2]}>{c[0]}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={r.id || i} className={onRow ? 'click' : ''} onClick={onRow ? () => onRow(r) : undefined}>
      {cols.map(c => <td key={c[0]} className={c[2]}>{c[1](r)}</td>)}
    </tr>)}</tbody>
  </table></div>
}

export function Head({ title, sub, children }) {
  return <div className="head"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div><div className="actions">{children}</div></div>
}
