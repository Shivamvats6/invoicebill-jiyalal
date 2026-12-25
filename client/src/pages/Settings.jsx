import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { useApp, Table, Head, Form, Field } from '../lib.jsx'
import { STATES } from '../../../shared/calc.js'

export default function Settings() {
  const { data, act, toast, isAdmin } = useApp()
  const [o, setO] = useState(data.org), [tab, setTab] = useState('Company')
  const [taxes, setTaxes] = useState(o.taxes.join(', ')), [after, setAfter] = useState(o.remindAfter.join(', '))
  const set = (k, v) => setO(x => ({ ...x, [k]: v }))
  const inp = (k, label, type = 'text') => <Field label={label}><input type={type} value={o[k] ?? ''} onChange={e => set(k, type === 'number' ? +e.target.value : e.target.value)} /></Field>
  const nums = s => s.split(',').map(x => x.trim()).filter(x => x !== '' && +x >= 0).map(Number)
  const submit = async e => { e.preventDefault(); try { await act('/org', { ...o, taxes: nums(taxes), remindAfter: nums(after) }, 'PUT'); toast('Settings saved') } catch (x) { toast(x.message, true) } }
  if (!isAdmin) return <div className="empty">Only an admin can change settings.</div>
  return <>
    <Head title="Settings" />
    <div className="tabs card">{['Company', 'Invoice design', 'Taxes & terms', 'Numbering', 'Payments', 'Users & roles'].map(t => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}</div>
    {tab === 'Users & roles' ? <>
      <div className="card flush"><Table rows={data.users} cols={[['Name', u => <b>{u.name}</b>], ['Email', u => u.email], ['Role', u => u.role], ['', u => u.id !== data.user.id && <button className="icon" aria-label="Remove user" onClick={() => confirm('Remove user?') && act('/users/' + u.id, null, 'DELETE')}><Trash2 size={15} /></button>, 'r']]} /></div>
      <div className="card"><h3>Add team member</h3><Form key={data.users.length} submit="Add user" value={{ role: 'staff' }} fields={[['name', 'Name', 'text', null, true], ['email', 'Email', 'email', null, true], ['password', 'Password (8+ chars)', 'password', null, true], ['role', 'Role', 'select', [['staff', 'Staff (no delete/settings)'], ['admin', 'Admin']]]]} onSubmit={async v => { await act('/users', v); toast('User added') }} /></div>
    </> : <form className="card grid2" onSubmit={submit}>
      {tab === 'Company' && <>{inp('name', 'Company name')}{inp('email', 'Email', 'email')}{inp('phone', 'Phone')}{inp('website', 'Website')}{inp('gstin', 'GSTIN')}
        <Field label="State (decides CGST/SGST vs IGST)"><select value={o.state} onChange={e => set('state', e.target.value)}>{STATES.map(s => <option key={s}>{s}</option>)}</select></Field>
        <Field label="Address" full><textarea rows="3" value={o.address} onChange={e => set('address', e.target.value)} /></Field></>}
      {tab === 'Invoice design' && <>
        <Field label="Template"><select value={o.template} onChange={e => set('template', e.target.value)}><option value="spreadsheet">Spreadsheet (bordered)</option><option value="modern">Modern</option><option value="classic">Classic</option><option value="minimal">Minimal</option></select></Field>
        <Field label="Accent colour"><input type="color" value={o.color} onChange={e => set('color', e.target.value)} /></Field>
        <Field label="Logo (PNG/JPG, max 500 KB)" full><input type="file" accept="image/png,image/jpeg" onChange={e => { const f = e.target.files[0]; if (!f) return; if (f.size > 5e5) return toast('Logo is larger than 500 KB', true); const r = new FileReader(); r.onload = () => set('logo', r.result); r.readAsDataURL(f) }} />
          {o.logo && <span className="logo-preview"><img src={o.logo} alt="logo" /><button type="button" className="btn sm" onClick={() => set('logo', '')}>Remove</button></span>}</Field></>}
      {tab === 'Invoice design' && <Field label="Authorized signature (PNG/JPG, max 300 KB, shown in Spreadsheet template)" full>
        <input type="file" accept="image/png,image/jpeg" onChange={e => { const f = e.target.files[0]; if (!f) return; if (f.size > 3e5) return toast('Signature is larger than 300 KB', true); const r = new FileReader(); r.onload = () => set('signature', r.result); r.readAsDataURL(f) }} />
        {o.signature && <span className="logo-preview"><img src={o.signature} alt="signature" /><button type="button" className="btn sm" onClick={() => set('signature', '')}>Remove</button></span>}</Field>}
      {tab === 'Taxes & terms' && <>
        <Field label="GST rates (comma separated)"><input value={taxes} onChange={e => setTaxes(e.target.value)} /></Field>
        {inp('paymentTerms', 'Payment terms (days)', 'number')}{inp('remindBefore', 'Show reminder days before due', 'number')}
        <Field label="Follow up days after due (for your reference)"><input value={after} onChange={e => setAfter(e.target.value)} /></Field>
        <Field label="Default notes" full><textarea rows="2" value={o.notes} onChange={e => set('notes', e.target.value)} /></Field>
        <Field label="Default terms" full><textarea rows="2" value={o.terms} onChange={e => set('terms', e.target.value)} /></Field></>}
      {tab === 'Numbering' && Object.entries(o.series).map(([k, s]) => <div key={k} className="series full"><b>{k}</b>
        <Field label="Prefix"><input value={s.prefix} onChange={e => set('series', { ...o.series, [k]: { ...s, prefix: e.target.value } })} /></Field>
        <Field label="Next number"><input type="number" min="1" value={s.next} onChange={e => set('series', { ...o.series, [k]: { ...s, next: +e.target.value || 1 } })} /></Field></div>)}
      {tab === 'Payments' && <>{inp('upi', 'UPI ID (QR appears on invoices)')}<Field label="Bank details" full><textarea rows="4" value={o.bank} onChange={e => set('bank', e.target.value)} /></Field></>}
      <div className="full actions"><button className="btn primary">Save settings</button></div>
    </form>}
  </>
}
