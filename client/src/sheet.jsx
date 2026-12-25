import { inr } from './lib.jsx'
import { inWords } from '../../shared/calc.js'

const TITLE = { invoices: ['Tax Invoice', 'Invoice Date'], quotes: ['Quote', 'Quote Date'], challans: ['Delivery Challan', 'Challan Date'], creditnotes: ['Credit Note', 'Credit Note Date'], recurring: ['Recurring Invoice', 'Start Date'] }
const num = n => new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n || 0)
const dmy = d => d ? d.split('-').reverse().join('/') : ''

// Bordered "spreadsheet" layout.
export default function Sheet({ type, doc, org, customer, qr }) {
  const [title, dateLabel] = TITLE[type]
  const hasTax = doc.taxTotal > 0, hasDisc = doc.lines.some(l => +l.discount > 0)
  const meta = [['#', doc.number || doc.name], [dateLabel, dmy(doc.date)],
    type === 'invoices' && ['Due Date', dmy(doc.dueDate)], type === 'quotes' && doc.expiryDate && ['Expiry Date', dmy(doc.expiryDate)],
    doc.reference && ['Reference', doc.reference]].filter(Boolean)
  const party = (address, showName) => <div>
    {showName && <b className="s-name">{customer?.name}</b>}
    <p className="pre">{address}</p>
    {showName && customer?.gstin && <p>GSTIN: {customer.gstin}</p>}
  </div>
  return <div className="paper sheet">
    {doc.display === 'draft' && <span className="ribbon noprint">Draft</span>}
    <div className="s-box">
      <div className="s-head">
        <div className="s-logo">{org.logo && <img src={org.logo} alt="logo" />}</div>
        <div className="s-org">
          <h2>{org.name}</h2>
          {org.address && <p className="pre">Address : {org.address}</p>}
          {org.phone && <p>Contact: {org.phone}</p>}
          {org.email && <p>Email ID: {org.email}</p>}
          {org.website && <p>Website : {org.website}</p>}
          {org.gstin && <p>GSTIN : {org.gstin}</p>}
        </div>
        <h1>{title}</h1>
      </div>
      <div className="s-two">
        <dl>{meta.map(([k, v]) => <span key={k} className="contents"><dt>{k}</dt><dd>: {v}</dd></span>)}</dl>
        <dl>{doc.placeOfSupply && <><dt>Place Of Supply</dt><dd>: {doc.placeOfSupply}</dd></>}</dl>
      </div>
      <div className="s-two s-label"><b>Bill To</b><b>Ship To</b></div>
      <div className="s-two">{party(customer?.address, true)}{party(customer?.shippingAddress || customer?.address)}</div>
      {doc.subject && <div className="s-sub"><p>Subject :</p><p className="pre">{doc.subject}</p></div>}
      <table>
        <thead><tr><th>#</th><th>Item &amp; Description</th><th className="r">Qty</th><th className="r">Rate</th>{hasDisc && <th className="r">Disc</th>}{hasTax && <th className="r">GST</th>}<th className="r">Amount</th></tr></thead>
        <tbody>{doc.lines.map((l, i) => <tr key={i}>
          <td>{i + 1}</td>
          <td>{l.name}{l.description && <p className="pre">{l.description}</p>}{l.hsn && <p>HSN/SAC: {l.hsn}</p>}</td>
          <td className="r">{num(l.qty)}</td><td className="r">{num(l.rate)}</td>
          {hasDisc && <td className="r">{+l.discount || 0}%</td>}{hasTax && <td className="r">{+l.tax || 0}%</td>}
          <td className="r">{num(l.amount)}</td>
        </tr>)}</tbody>
      </table>
      <div className="s-foot">
        <div className="s-left">
          <p>Total In Words</p><p><b><i>{inWords(doc.total)}</i></b></p>
          {doc.notes && <><p className="s-h">Notes</p><p className="pre">{doc.notes}</p></>}
          {doc.terms && <><p className="s-h">Terms &amp; Conditions</p><p className="pre">{doc.terms}</p></>}
          {type === 'invoices' && org.bank && <><p className="s-h">Bank Details</p><p className="pre">{org.bank}</p></>}
          {qr && <div className="p-qr"><img src={qr} alt="UPI QR" /><span>Scan to pay with any UPI app<br />{org.upi}</span></div>}
        </div>
        <div className="s-right">
          <dl>
            <dt>Sub Total</dt><dd>{num(doc.subTotal)}</dd>
            {doc.discountAmount > 0 && <><dt>Discount</dt><dd>- {num(doc.discountAmount)}</dd></>}
            {doc.taxes.map(t => <span key={t.name} className="contents"><dt>{t.name}</dt><dd>{num(t.amount)}</dd></span>)}
            {+doc.shipping > 0 && <><dt>Shipping</dt><dd>{num(doc.shipping)}</dd></>}
            {!!+doc.adjustment && <><dt>Adjustment</dt><dd>{num(doc.adjustment)}</dd></>}
            <dt><b>Total</b></dt><dd><b>{inr(doc.total)}</b></dd>
            {doc.paid > 0 && <><dt>Paid</dt><dd>- {num(doc.paid)}</dd></>}
            {doc.credited > 0 && <><dt>Credits</dt><dd>- {num(doc.credited)}</dd></>}
            {type === 'invoices' && <><dt><b>Balance Due</b></dt><dd><b>{inr(doc.balance)}</b></dd></>}
          </dl>
          <div className="s-sign">{org.signature && <img src={org.signature} alt="signature" />}<span>Authorized Signature</span></div>
        </div>
      </div>
    </div>
  </div>
}
