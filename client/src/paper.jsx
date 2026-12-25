import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { inr, fdate } from './lib.jsx'
import Sheet from './sheet.jsx'

const TITLES = { invoices: 'TAX INVOICE', quotes: 'QUOTE', challans: 'DELIVERY CHALLAN', creditnotes: 'CREDIT NOTE', recurring: 'RECURRING PROFILE' }
export const upiLink = (org, doc) => `upi://pay?pa=${encodeURIComponent(org.upi)}&pn=${encodeURIComponent(org.name)}&am=${doc.balance}&cu=INR&tn=${encodeURIComponent(doc.number)}`

export default function Paper({ type, doc, org, customer }) {
  const [qr, setQr] = useState('')
  const payable = type === 'invoices' && org.upi && doc.balance > 0 && doc.status !== 'draft'
  useEffect(() => { payable ? QRCode.toDataURL(upiLink(org, doc), { margin: 0, width: 220 }).then(setQr) : setQr('') }, [payable, org.upi, doc.balance, doc.number])
  if (org.template === 'spreadsheet') return <Sheet type={type} doc={doc} org={org} customer={customer} qr={qr} />
  return <div className={'paper ' + org.template} style={{ '--doc': org.color }}>
    <div className="p-top">
      <div>
        {org.logo && <img src={org.logo} alt="logo" className="p-logo" />}
        <h2>{org.name}</h2>
        <p className="pre">{[org.address, org.state, org.gstin && 'GSTIN: ' + org.gstin, org.email, org.phone].filter(Boolean).join('\n')}</p>
      </div>
      <div className="p-title">
        <h1>{TITLES[type]}</h1>
        <b>{doc.number || doc.name}</b>
        {type === 'invoices' && <div className="p-due"><span>Balance due</span><strong>{inr(doc.balance)}</strong></div>}
      </div>
    </div>
    <div className="p-meta">
      <div><small>BILL TO</small><b>{customer?.name}</b><p className="pre">{[customer?.address, customer?.gstin && 'GSTIN: ' + customer.gstin, customer?.email].filter(Boolean).join('\n')}</p></div>
      <dl>
        <dt>Date</dt><dd>{fdate(doc.date)}</dd>
        {doc.dueDate && type === 'invoices' && <><dt>Due date</dt><dd>{fdate(doc.dueDate)}</dd></>}
        {doc.expiryDate && type === 'quotes' && <><dt>Valid till</dt><dd>{fdate(doc.expiryDate)}</dd></>}
        {doc.reference && <><dt>Reference</dt><dd>{doc.reference}</dd></>}
        {doc.placeOfSupply && <><dt>Place of supply</dt><dd>{doc.placeOfSupply}</dd></>}
      </dl>
    </div>
    <table>
      <thead><tr><th>#</th><th>Item & description</th><th className="r">Qty</th><th className="r">Rate</th><th className="r">Disc</th><th className="r">GST</th><th className="r">Amount</th></tr></thead>
      <tbody>{doc.lines.map((l, i) => <tr key={i}><td>{i + 1}</td><td><b>{l.name}</b>{l.description && <p>{l.description}</p>}{l.hsn && <p>HSN/SAC: {l.hsn}</p>}</td><td className="r">{l.qty}</td><td className="r">{inr(l.rate)}</td><td className="r">{+l.discount || 0}%</td><td className="r">{+l.tax || 0}%</td><td className="r">{inr(l.amount)}</td></tr>)}</tbody>
    </table>
    <div className="p-bottom">
      <div>
        {doc.notes && <><small>NOTES</small><p className="pre">{doc.notes}</p></>}
        {doc.terms && <><small>TERMS</small><p className="pre">{doc.terms}</p></>}
        {org.bank && type === 'invoices' && <><small>BANK DETAILS</small><p className="pre">{org.bank}</p></>}
        {qr && <div className="p-qr"><img src={qr} alt="UPI QR" /><span>Scan to pay with any UPI app<br />{org.upi}</span></div>}
      </div>
      <dl className="p-total">
        <dt>Sub total</dt><dd>{inr(doc.subTotal)}</dd>
        {doc.discountAmount > 0 && <><dt>Discount</dt><dd>- {inr(doc.discountAmount)}</dd></>}
        {doc.taxes.map(t => <span key={t.name} className="contents"><dt>{t.name}</dt><dd>{inr(t.amount)}</dd></span>)}
        {+doc.shipping > 0 && <><dt>Shipping</dt><dd>{inr(doc.shipping)}</dd></>}
        {!!+doc.adjustment && <><dt>Adjustment</dt><dd>{inr(doc.adjustment)}</dd></>}
        <dt className="grand">Total</dt><dd className="grand">{inr(doc.total)}</dd>
        {doc.paid > 0 && <><dt>Paid</dt><dd>- {inr(doc.paid)}</dd></>}
        {doc.credited > 0 && <><dt>Credits</dt><dd>- {inr(doc.credited)}</dd></>}
        {type === 'invoices' && <><dt className="bal">Balance due</dt><dd className="bal">{inr(doc.balance)}</dd></>}
      </dl>
    </div>
  </div>
}
