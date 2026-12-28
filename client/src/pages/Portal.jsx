import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { api, inr, fdate, sum, Badge, Table, Modal } from '../lib.jsx'
import Paper, { upiLink } from '../paper.jsx'

function useLoad(path) {
  const [s, set] = useState({})
  const load = () => api(path).then(data => set({ data }), e => set({ error: e.message }))
  useEffect(() => { load() }, [path])
  return { ...s, load }
}

// Email "Download PDF" links end in download=1: open the print dialog (Save as PDF) once the page has rendered.
function useAutoPrint(ready, title) {
  useEffect(() => {
    if (!ready || new URLSearchParams(location.search).get('download') !== '1') return
    const old = document.title
    const t = setTimeout(async () => {
      await Promise.all([...document.images].map(i => i.decode().catch(() => {})))
      document.title = title
      window.print()
      document.title = old
    }, 600)
    return () => clearTimeout(t)
  }, [ready])
}

export function Share() {
  const { token } = useParams(), { data, error } = useLoad('/share/' + token)
  useAutoPrint(!!data, data?.doc.number)
  if (!data) return <div className="public"><div className="empty">{error || 'Loading…'}</div></div>
  return <div className="public">
    <div className="actions noprint">
      {data.org.upi && data.doc.balance > 0 && <a className="btn primary" href={upiLink(data.org, data.doc)}>Pay {inr(data.doc.balance)} via UPI</a>}
      <button className="btn" onClick={() => window.print()}>Download PDF</button>
    </div>
    <Paper type="invoices" doc={data.doc} org={data.org} customer={data.customer} />
  </div>
}

export function Portal() {
  const { token } = useParams(), { data, error, load } = useLoad('/portal/' + token)
  const [tab, setTab] = useState('Invoices'), [view, setView] = useState(null), [msg, setMsg] = useState(''), [review, setReview] = useState({ rating: 5, text: '' })
  useEffect(() => {
    const q = data?.quotes.find(r => r.id === new URLSearchParams(location.search).get('quote'))
    if (q) { setTab('Quotes'); setView(['quotes', q]) }
  }, [!!data])
  useAutoPrint(!!view, view?.[1].number)
  if (!data) return <div className="public"><div className="empty">{error || 'Loading…'}</div></div>
  const { org, customer } = data
  const answer = async (id, status) => { try { await api(`/portal/${token}/quote/${id}`, 'POST', { status }); await load() } catch (e) { setMsg(e.message) } }
  return <div className="public" style={{ '--brand': org.color }}>
    <div className="portal-head"><div><small>{org.name} · Customer portal</small><h1>Hello, {customer.name}</h1></div>
      <div><small>Amount due</small><h1>{inr(sum(data.invoices, i => i.balance))}</h1></div></div>
    {msg && <p className="note">{msg}</p>}
    <div className="tabs card noprint">{['Invoices', 'Quotes', 'Payments', 'Feedback'].map(t => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}</div>
    <div className="card flush noprint">
      {tab === 'Invoices' && <Table rows={data.invoices} onRow={r => setView(['invoices', r])} cols={[['Number', r => <b>{r.number}</b>], ['Date', r => fdate(r.date)], ['Due', r => fdate(r.dueDate)], ['Status', r => <Badge s={r.display} />], ['Balance', r => inr(r.balance), 'r']]} />}
      {tab === 'Quotes' && <Table rows={data.quotes} onRow={r => setView(['quotes', r])} cols={[['Number', r => <b>{r.number}</b>], ['Date', r => fdate(r.date)], ['Status', r => <Badge s={r.display} />], ['Amount', r => inr(r.total), 'r'], ['', r => r.display === 'sent' && <span className="actions" onClick={e => e.stopPropagation()}><button className="btn sm primary" onClick={() => answer(r.id, 'accepted')}>Accept</button><button className="btn sm" onClick={() => answer(r.id, 'declined')}>Decline</button></span>, 'r']]} />}
      {tab === 'Payments' && <Table rows={data.payments} cols={[['Date', r => fdate(r.date)], ['Number', r => r.number], ['Mode', r => r.mode], ['Amount', r => inr(r.amount), 'r']]} />}
      {tab === 'Feedback' && <form className="pad stack" onSubmit={async e => { e.preventDefault(); try { await api(`/portal/${token}/review`, 'POST', review); setMsg('Thank you for your feedback!') } catch (x) { setMsg(x.message) } }}>
        <label className="field"><span>Rating</span><select value={review.rating} onChange={e => setReview({ ...review, rating: +e.target.value })}>{[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{'★'.repeat(n)}</option>)}</select></label>
        <label className="field"><span>Comments</span><textarea rows="3" value={review.text} onChange={e => setReview({ ...review, text: e.target.value })} /></label>
        <div><button className="btn primary">Submit</button></div></form>}
    </div>
    {view && <Modal wide title={view[1].number} onClose={() => setView(null)}>
      <div className="actions noprint">{view[0] === 'invoices' && org.upi && view[1].balance > 0 && <a className="btn primary" href={upiLink(org, view[1])}>Pay via UPI</a>}<button className="btn" onClick={() => window.print()}>Download PDF</button></div>
      <Paper type={view[0]} doc={view[1]} org={org} customer={customer} />
    </Modal>}
  </div>
}
