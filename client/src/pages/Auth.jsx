import { useEffect, useState } from 'react'
import { Eye, EyeOff, Mail, Lock, ArrowRight, RefreshCw, ShieldCheck, FileText, BadgeIndianRupee, Users, Calculator, CalendarClock, BarChart3, Phone, Globe } from 'lucide-react'
import { api } from '../lib.jsx'

// Brand shown on the sign-in screen. Background image: client/public/auth-bg.jpg.
const BRAND = { name: 'Jiyalal Suraksha Solutions', legal: 'Pvt. Ltd.', tagline: 'Protect • Care • Supply' }

const FEATURES = [
  [FileText, 'Quotes & invoices', 'GST ready with HSN/SAC'],
  [BadgeIndianRupee, 'Payments', 'Track dues and receipts'],
  [Users, 'Customer portal', 'Clients view and accept online'],
  [CalendarClock, 'Scheduling', 'Send invoices on a chosen date'],
  [Calculator, 'GST calculator', 'CGST, SGST and IGST split'],
  [BarChart3, 'Reports', 'Sales, ageing and tax summary']
]
const SERVICES = ['Supply', 'Installation', 'Testing', 'Commissioning', 'AMC']
const CONTACT = [
  [Phone, '8796540080', 'tel:+918796540080'],
  [Mail, 'accounts@jiyalalsuraksha.com', 'mailto:accounts@jiyalalsuraksha.com'],
  [Globe, 'jiyalalsuraksha.com', 'https://jiyalalsuraksha.com/']
]

function Input({ icon: Icon, label, type = 'text', value, onChange, ...rest }) {
  const [show, setShow] = useState(false), [caps, setCaps] = useState(false)
  const secret = type === 'password'
  return <div className="a-field">
    <label>{label}
      <span className="a-input"><Icon size={17} />
        <input {...rest} required type={secret && show ? 'text' : type} value={value || ''} onChange={e => onChange(e.target.value)}
          onKeyUp={e => secret && setCaps(e.getModifierState?.('CapsLock'))} />
        {secret && <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}>{show ? <EyeOff size={17} /> : <Eye size={17} />}</button>}
      </span>
    </label>
    {caps && <small className="a-warn">Caps Lock is on</small>}
  </div>
}

export default function Auth({ onDone }) {
  const [f, setF] = useState({ remember: true }), [cap, setCap] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const set = k => v => setF(x => ({ ...x, [k]: v }))
  const refresh = () => { set('captcha')(''); api('/captcha').then(setCap, e => setErr(e.message)) }
  useEffect(refresh, [])
  const go = async e => {
    e.preventDefault(); setErr(''); setBusy(true)
    try {
      const r = await api('/login', 'POST', { email: f.email, password: f.password, captcha: f.captcha, captchaId: cap?.id })
      ;(f.remember ? localStorage : sessionStorage).setItem('bc_token', r.token)
      onDone()
    } catch (x) { setErr(x.message); refresh() } finally { setBusy(false) }
  }
  return <div className="auth2">
    <section>
      <header>
        <img src="/logo.png" alt={BRAND.name + ' logo'} />
        <div><h1>{BRAND.name} <span>{BRAND.legal}</span></h1><p>{BRAND.tagline}</p></div>
      </header>
      <div className="a-hero">
        <h2>Safety you can trust.<br /><em>Billing you can rely on.</em></h2>
        <p>One portal for quotations, GST invoices, payments and customer accounts.</p>
      </div>
      <ul className="a-cards">{FEATURES.map(([Icon, title, text]) => <li key={title}><Icon size={20} /><div><b>{title}</b><span>{text}</span></div></li>)}</ul>
      <div className="a-services"><small>Our work</small><div>{SERVICES.map(x => <span key={x}>{x}</span>)}</div></div>
      <footer>{CONTACT.map(([Icon, text, href]) => <a key={text} href={href} target="_blank" rel="noreferrer"><Icon size={14} />{text}</a>)}</footer>
    </section>
    <main>
      <form onSubmit={go}>
        <img className="a-mobile" src="/logo.png" alt="" />
        <div><h2>Welcome back</h2><p>Sign in to continue to your billing portal.</p></div>
        <Input icon={Mail} label="Email" type="email" autoComplete="username" value={f.email} onChange={set('email')} />
        <Input icon={Lock} label="Password" type="password" autoComplete="current-password" value={f.password} onChange={set('password')} />
        <div className="a-captcha">
          {cap ? <img src={'data:image/svg+xml;utf8,' + encodeURIComponent(cap.svg)} alt="Captcha: type the 5 digits shown" /> : <span />}
          <button type="button" className="icon" onClick={refresh} aria-label="New captcha"><RefreshCw size={17} /></button>
        </div>
        <Input icon={ShieldCheck} label="Enter the digits shown above" inputMode="numeric" autoComplete="off" maxLength={5} value={f.captcha} onChange={set('captcha')} />
        <label className="check"><input type="checkbox" checked={f.remember} onChange={e => set('remember')(e.target.checked)} />Keep me signed in</label>
        {err && <p className="error" role="alert">{err}</p>}
        <button className="a-submit" disabled={busy}>{busy ? 'Please wait…' : 'Sign in'}<ArrowRight size={17} /></button>
      </form>
    </main>
  </div>
}
