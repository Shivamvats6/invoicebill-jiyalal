export const round = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100

// Single source of truth for document totals (used by server and UI).
export function totals(doc, orgState = '') {
  const lines = (doc.lines || []).map(l => {
    const gross = (+l.qty || 0) * (+l.rate || 0)
    const amount = round(gross - gross * (+l.discount || 0) / 100)
    return { ...l, amount }
  })
  const subTotal = round(lines.reduce((s, l) => s + l.amount, 0))
  const discount = round(subTotal * (+doc.discount || 0) / 100)
  const factor = subTotal ? (subTotal - discount) / subTotal : 0
  const taxTotal = round(lines.reduce((s, l) => s + l.amount * factor * (+l.tax || 0) / 100, 0))
  const inter = !!(doc.placeOfSupply && orgState && doc.placeOfSupply !== orgState)
  const taxes = !taxTotal ? [] : inter
    ? [{ name: 'IGST', amount: taxTotal }]
    : [{ name: 'CGST', amount: round(taxTotal / 2) }, { name: 'SGST', amount: round(taxTotal - round(taxTotal / 2)) }]
  const total = round(subTotal - discount + taxTotal + (+doc.shipping || 0) + (+doc.adjustment || 0))
  return { lines, subTotal, discountAmount: discount, taxTotal, taxes, total }
}

export const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10) }

// Month arithmetic keeps the anchor day and clamps to month end (31 Jan -> 28 Feb -> 31 Mar).
export function nextDate(date, frequency, anchor) {
  if (frequency === 'weekly') return addDays(date, 7)
  const months = { monthly: 1, quarterly: 3, halfyearly: 6, yearly: 12 }[frequency] || 1
  const [y, m, d] = date.split('-').map(Number)
  const first = new Date(Date.UTC(y, m - 1 + months, 1))
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
  first.setUTCDate(Math.min(anchor || d, last))
  return first.toISOString().slice(0, 10)
}

export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())

export const STATES = ['Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chhattisgarh','Goa','Gujarat','Haryana','Himachal Pradesh','Jharkhand','Karnataka','Kerala','Madhya Pradesh','Maharashtra','Manipur','Meghalaya','Mizoram','Nagaland','Odisha','Punjab','Rajasthan','Sikkim','Tamil Nadu','Telangana','Tripura','Uttar Pradesh','Uttarakhand','West Bengal','Andaman and Nicobar','Chandigarh','Dadra and Nagar Haveli and Daman and Diu','Delhi','Jammu and Kashmir','Ladakh','Lakshadweep','Puducherry']

// Amount in words, Indian numbering (lakh, crore).
export function inWords(value) {
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen']
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']
  const two = n => n < 20 ? ones[n] : tens[Math.floor(n / 10)] + (n % 10 ? '-' + ones[n % 10] : '')
  const words = n => {
    const out = []
    if (n >= 1e7) { out.push(words(Math.floor(n / 1e7)), 'Crore'); n %= 1e7 }
    for (const [size, name] of [[1e5, 'Lakh'], [1e3, 'Thousand'], [100, 'Hundred']]) if (n >= size) { out.push(two(Math.floor(n / size)), name); n %= size }
    if (n) out.push(two(n))
    return out.join(' ')
  }
  const paise = Math.round(Math.abs(+value || 0) * 100), rupees = Math.floor(paise / 100)
  return `Indian Rupee ${words(rupees) || 'Zero'}${paise % 100 ? ` and ${two(paise % 100)} Paise` : ''} Only`
}
