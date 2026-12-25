import { StrictMode, useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route, NavLink, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { LayoutDashboard, Users, Package, FileText, FileCheck2, Repeat, Truck, Undo2, Banknote, Receipt, Clock, BarChart3, Settings as Cog, LogOut, Moon, Sun, Menu, Search, Calculator, KeyRound } from 'lucide-react'
import { api, Ctx, Form, Modal, inr, getToken, clearToken } from './lib.jsx'
import Dashboard from './pages/Dashboard.jsx'
import { DocList, DocForm, DocView } from './pages/Docs.jsx'
import { Customers, CustomerView, Items } from './pages/People.jsx'
import { Payments, Expenses, TimeTracking } from './pages/Money.jsx'
import Reports from './pages/Reports.jsx'
import Settings from './pages/Settings.jsx'
import { Portal, Share } from './pages/Portal.jsx'
import Auth from './pages/Auth.jsx'
import Gst from './pages/Gst.jsx'
import './styles.css'

const NAV = [['/', 'Dashboard', LayoutDashboard], ['/customers', 'Customers', Users], ['/items', 'Items', Package], ['Sales'], ['/quotes', 'Quotes', FileCheck2], ['/invoices', 'Invoices', FileText], ['/recurring', 'Recurring', Repeat], ['/challans', 'Delivery challans', Truck], ['/payments', 'Payments', Banknote], ['/creditnotes', 'Credit notes', Undo2], ['Track'], ['/expenses', 'Expenses', Receipt], ['/time', 'Time tracking', Clock], ['/reports', 'Reports', BarChart3], ['/gst', 'GST calculator', Calculator], ['/settings', 'Settings', Cog]]

function Shell() {
  const [token, setToken] = useState(getToken())
  const [data, setData] = useState(null), [pwd, setPwd] = useState(false), [toasts, setToasts] = useState([]), [open, setOpen] = useState(false), [q, setQ] = useState('')
  const [dark, setDark] = useState(localStorage.getItem('bc_dark') === '1')
  const loc = useLocation(), nav = useNavigate()
  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : ''; localStorage.setItem('bc_dark', dark ? '1' : '0') }, [dark])
  const toast = useCallback((text, bad) => { const id = Math.random(); setToasts(t => [...t, { id, text, bad }]); setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3500) }, [])
  const reload = useCallback(async () => {
    const d = await api('/bootstrap')
    d.cust = id => d.customers.find(c => c.id === id)?.name || '—'
    setData(d)
  }, [])
  useEffect(() => { if (token) reload().catch(e => toast(e.message, true)) }, [token])
  useEffect(() => { setOpen(false); setQ(''); scrollTo(0, 0) }, [loc.pathname])
  if (!token) return <Auth onDone={() => setToken(getToken())} />
  if (!data) return <div className="empty">Loading…</div>

  const act = async (path, body, method = 'POST') => { const r = await api(path, method, body); await reload(); return r }
  const ctx = {
    data, toast, act, name: data.user.name, isAdmin: data.user.role === 'admin',
    save: (type, v, id) => act(`/${type}${id ? '/' + id : ''}`, v, id ? 'PUT' : 'POST'),
    del: (type, id) => act(`/${type}/${id}`, null, 'DELETE').catch(e => { toast(e.message, true); throw e })
  }
  const logout = async () => { await api('/logout', 'POST').catch(() => {}); clearToken(); setData(null); setToken(null); nav('/') }
  const hits = q.length < 2 ? [] : [
    ...data.customers.map(c => ['/customers/' + c.id, c.name, 'Customer']),
    ...['invoices', 'quotes', 'challans', 'creditnotes'].flatMap(t => data[t].map(r => [`/${t}/${r.id}`, `${r.number} · ${data.cust(r.customerId)}`, inr(r.total)]))
  ].filter(h => h[1].toLowerCase().includes(q.toLowerCase())).slice(0, 8)

  return <Ctx.Provider value={ctx}>
    <div className={'app' + (open ? ' open' : '')} style={{ '--brand': data.org.color }}>
      <aside>
        <div className="logo"><img src="/logo.png" alt="" />Invoice</div>
        <nav>{NAV.map(([to, label, I]) => I ? <NavLink key={to} to={to} end={to === '/'}><I size={17} />{label}</NavLink> : <small key={to}>{to}</small>)}</nav>
      </aside>
      <div className="scrim" onClick={() => setOpen(false)} />
      <main>
        <div className="topbar">
          <button className="icon menu" aria-label="Menu" onClick={() => setOpen(true)}><Menu /></button>
          <div className="search"><Search size={16} /><input placeholder="Search invoices, customers…" value={q} onChange={e => setQ(e.target.value)} />
            {hits.length > 0 && <div className="results">{hits.map(h => <button key={h[0]} onClick={() => { nav(h[0]); setQ('') }}><span>{h[1]}</span><small>{h[2]}</small></button>)}</div>}</div>
          <button className="icon" aria-label="Toggle dark mode" onClick={() => setDark(!dark)}>{dark ? <Sun size={18} /> : <Moon size={18} />}</button>
          <div className="me"><i>{data.user.name[0]}</i><div><b>{data.user.name}</b><small>{data.org.name}</small></div></div>
          <button className="icon" aria-label="Change password" title="Change password" onClick={() => setPwd(true)}><KeyRound size={18} /></button>
          <button className="icon" aria-label="Sign out" onClick={logout}><LogOut size={18} /></button>
        </div>
        <div className="content" key={loc.pathname}>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/customers" element={<Customers />} />
            <Route path="/customers/:id" element={<CustomerView />} />
            <Route path="/items" element={<Items />} />
            {['quotes', 'invoices', 'recurring', 'challans', 'creditnotes'].flatMap(t => [
              <Route key={t} path={'/' + t} element={<DocList key={t} type={t} />} />,
              <Route key={t + 'n'} path={`/${t}/new`} element={<DocForm key={t} type={t} />} />,
              <Route key={t + 'v'} path={`/${t}/:id`} element={<DocView key={t} type={t} />} />,
              <Route key={t + 'e'} path={`/${t}/:id/edit`} element={<DocForm key={t} type={t} />} />
            ])}
            <Route path="/payments" element={<Payments />} />
            <Route path="/expenses" element={<Expenses />} />
            <Route path="/time" element={<TimeTracking />} />
            <Route path="/gst" element={<Gst />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </div>
      </main>
    </div>
    {pwd && <Modal title="Change password" onClose={() => setPwd(false)}>
      <Form fields={[['current', 'Current password', 'password', null, true], ['password', 'New password (8+ characters)', 'password', null, true]]} onSubmit={async v => { await api('/password', 'POST', v); toast('Password changed'); setPwd(false) }} />
    </Modal>}
    <div className="toasts" role="status">{toasts.map(t => <div key={t.id} className={t.bad ? 'bad' : ''}>{t.text}</div>)}</div>
  </Ctx.Provider>
}

createRoot(document.getElementById('root')).render(<StrictMode><BrowserRouter><Routes>
  <Route path="/portal/:token" element={<Portal />} />
  <Route path="/share/:token" element={<Share />} />
  <Route path="*" element={<Shell />} />
</Routes></BrowserRouter></StrictMode>)
