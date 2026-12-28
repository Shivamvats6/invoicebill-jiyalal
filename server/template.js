// HTML email for invoices, quotes and other documents. Tables and inline styles so Gmail and Outlook render it.
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const NAMES = { invoices: 'Invoice', quotes: 'Quote', challans: 'Delivery Challan', creditnotes: 'Credit Note', recurring: 'Recurring Invoice' }
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const lines = s => esc(s).replace(/\r?\n/g, '<br>')
const money = n => '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const day = d => d ? new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : ''

// Gmail blocks data-URL images and lists embedded ones as attachments, so the mail loads the logo from /api/logo.
// The embedded (cid) copy is only used when there is no public address.
export function logoFile(org) {
  const m = /^data:(image\/(png|jpe?g));base64,(.+)$/.exec(org.logo || '')
  if (m) return { filename: 'logo.' + m[2], content: Buffer.from(m[3], 'base64'), contentType: m[1], cid: 'logo' }
  const file = fileURLToPath(new URL('../client/public/logo.png', import.meta.url))
  return existsSync(file) ? { filename: 'logo.png', content: readFileSync(file), contentType: 'image/png', cid: 'logo' } : null
}

export function links(base, type, doc, customer) {
  if (!base) return {}
  if (type === 'invoices' && doc.shareToken) { const u = `${base}/share/${doc.shareToken}`; return { view: u, pdf: u + '?download=1' } }
  if (type === 'quotes' && customer.portalToken) { const u = `${base}/portal/${customer.portalToken}?quote=${doc.id}`; return { view: u, pdf: u + '&download=1' } }
  return {}
}

export function documentMail({ org, customer, type, doc, note, base }) {
  const name = NAMES[type] || 'Document', number = doc.number || doc.name || ''
  const color = /^#[0-9a-f]{6}$/i.test(org.color) ? org.color : '#3949ab'
  const { view, pdf } = links(base, type, doc, customer)
  const invoice = type === 'invoices'
  const amount = invoice ? doc.balance : doc.total
  const amountLabel = invoice ? (doc.balance > 0 ? 'Balance due' : 'Balance') : 'Total amount'
  const rows = [
    [name + ' number', number], [name + ' date', day(doc.date)],
    invoice && ['Due date', day(doc.dueDate)], type === 'quotes' && ['Valid until', day(doc.expiryDate)],
    doc.reference && ['Reference', doc.reference], doc.subject && ['Subject', doc.subject],
    ['Total', money(doc.total)], invoice && doc.total > doc.balance && ['Paid / credited', money(doc.total - doc.balance)]
  ].filter(r => r && r[1])
  const intro = {
    invoices: `Thank you for your business. Please find below the summary of your invoice from ${org.name}.`,
    quotes: `Thank you for your enquiry. Please find below our quote. You can review it online and accept or decline it.`
  }[type] || `Please find below the details of your ${name.toLowerCase()} from ${org.name}.`
  const website = /^https?:\/\//i.test(org.website || '') ? org.website : org.website ? 'https://' + org.website : ''
  const site = website.replace(/^https?:\/\//i, '').replace(/\/$/, '')
  const file = logoFile(org)
  const logo = file && (base ? `${base}/api/logo` : 'cid:logo')
  const td = 'padding:10px 0;border-bottom:1px solid #eceef5;font-size:14px;'
  const button = (href, label, solid) => `<a href="${esc(href)}" style="display:inline-block;margin:0 6px 10px;padding:13px 26px;border-radius:8px;font-size:14px;font-weight:bold;text-decoration:none;border:2px solid ${color};${solid ? `background:${color};color:#ffffff` : `background:#ffffff;color:${color}`}">${label}</a>`
  const section = (title, body) => `<tr><td style="padding:0 32px 22px"><div style="font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#8a90a6;margin-bottom:8px">${title}</div>${body}</td></tr>`
  const items = (doc.lines || []).map(l => `<tr><td style="${td}">${esc(l.name)}${l.hsn ? `<div style="font-size:12px;color:#8a90a6">HSN/SAC: ${esc(l.hsn)}</div>` : ''}</td><td align="center" style="${td}padding-left:8px;padding-right:8px">${esc(l.qty)}</td><td align="right" style="${td}white-space:nowrap">${money(l.qty * l.rate)}</td></tr>`).join('')

  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#f3f4f9;font-family:Arial,Helvetica,sans-serif;color:#1f2337">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f9"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden">
<tr><td align="center" style="padding:24px 32px 18px;border-top:6px solid ${color}">${logo ? `<img src="${esc(logo)}" alt="" height="64" style="height:64px;max-width:220px"><br>` : ''}<div style="font-size:19px;font-weight:bold;margin-top:8px">${esc(org.name)}</div></td></tr>
<tr><td align="center" style="background:${color};color:#ffffff;padding:26px 32px">
<div style="font-size:13px;opacity:.85">${name} ${esc(number)}</div><div style="font-size:32px;font-weight:bold;margin:6px 0">${money(amount)}</div>
<div style="font-size:13px;opacity:.85">${amountLabel}${invoice && doc.balance > 0 && doc.dueDate ? ' · due on ' + day(doc.dueDate) : ''}</div></td></tr>
<tr><td style="padding:28px 32px 20px;font-size:14px;line-height:1.7">Dear ${esc(customer.name)},<br><br>${esc(intro)}${note?.trim() ? `<br><br>${lines(note.trim())}` : ''}</td></tr>
${view ? `<tr><td align="center" style="padding:0 20px 20px">${button(pdf, 'Download PDF', true)}${button(view, 'View ' + name + ' Online')}</td></tr>` : ''}
${section('Details', `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows.map(([k, v]) => `<tr><td style="${td}color:#6b7190">${esc(k)}</td><td align="right" style="${td}font-weight:bold">${esc(v)}</td></tr>`).join('')}</table>`)}
${items ? section('Items', `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${items}</table><div style="font-size:12px;color:#8a90a6;margin-top:6px">Amounts are before discount and tax. The total above is final.</div>`) : ''}
${invoice && doc.balance > 0 && (org.bank || org.upi) ? section('How to pay', `<div style="background:#f6f7fb;border-radius:8px;padding:14px 16px;font-size:14px;line-height:1.7">${org.bank ? lines(org.bank) : ''}${org.upi ? `${org.bank ? '<br>' : ''}UPI ID: <b>${esc(org.upi)}</b>` : ''}<br>Please mention ${esc(number)} with your payment.</div>`) : ''}
<tr><td style="padding:0 32px 26px;font-size:14px;line-height:1.7">If you have any question about this ${name.toLowerCase()}, just reply to this email${org.phone ? ` or call us on <b>${esc(org.phone)}</b>` : ''}.<br><br>Warm regards,<br><b>${esc(org.name)}</b></td></tr>
<tr><td align="center" style="background:#1f2337;color:#c9cce0;padding:24px 32px;font-size:12px;line-height:1.8">
${website ? `<a href="${esc(website)}" style="display:inline-block;margin-bottom:12px;padding:10px 22px;border-radius:8px;background:#ffffff;color:#1f2337;font-weight:bold;text-decoration:none">Visit our website</a><br><a href="${esc(website)}" style="color:#ffffff">${esc(site)}</a><br>` : ''}
<b style="color:#ffffff">${esc(org.name)}</b>${org.address ? '<br>' + lines(org.address) : ''}${org.phone || org.email ? '<br>' + [org.phone, org.email].filter(Boolean).map(esc).join(' · ') : ''}${org.gstin ? '<br>GSTIN: ' + esc(org.gstin) : ''}
</td></tr></table></td></tr></table></body></html>`

  const text = [`Dear ${customer.name},`, intro, note?.trim(), rows.map(([k, v]) => `${k}: ${v}`).join('\n') + `\n${amountLabel}: ${money(amount)}`,
    pdf && `Download PDF: ${pdf}\nView online: ${view}`, website && `Website: ${website}`, `Regards,\n${org.name}${org.phone ? '\n' + org.phone : ''}`].filter(Boolean).join('\n\n')
  return { html, text, attachments: file && !base ? [file] : [] }
}
