import { randomInt, randomBytes } from 'node:crypto'

// Self-hosted image captcha: digits drawn as jittered strokes, answer kept in memory, single use.
const SEG = { a: [0, 0, 1, 0], b: [1, 0, 1, 1], c: [1, 1, 1, 2], d: [0, 2, 1, 2], e: [0, 1, 0, 2], f: [0, 0, 0, 1], g: [0, 1, 1, 1] }
const DIGITS = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg']
const store = new Map()
const j = n => randomInt(-n * 10, n * 10 + 1) / 10

export function createCaptcha() {
  for (const [k, v] of store) if (v.expires < Date.now() || store.size > 2000) store.delete(k)
  const code = Array.from({ length: 5 }, () => randomInt(10)).join('')
  let paths = ''
  ;[...code].forEach((d, i) => {
    const x = 18 + i * 34 + j(3), y = 12 + j(4), skew = j(4)
    const line = [...DIGITS[+d]].map(s => {
      const [x1, y1, x2, y2] = SEG[s]
      const p = (px, py) => `${(x + px * 17 + (2 - py) * skew / 2 + j(1.5)).toFixed(1)} ${(y + py * 15 + j(1.5)).toFixed(1)}`
      return `M${p(x1, y1)}L${p(x2, y2)}`
    }).sort(() => randomInt(3) - 1).join('')
    paths += `<path d="${line}" stroke="#13224a" stroke-width="3.2" stroke-linecap="round" fill="none"/>`
  })
  for (let i = 0; i < 6; i++) paths += `<path d="M${randomInt(190)} ${randomInt(56)}Q${randomInt(190)} ${randomInt(56)} ${randomInt(190)} ${randomInt(56)}" stroke="#c9a24b" stroke-width="1.2" fill="none"/>`
  const id = randomBytes(12).toString('hex')
  store.set(id, { code, expires: Date.now() + 5 * 60e3 })
  return { id, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 190 56" width="190" height="56"><rect width="190" height="56" fill="#f4efe0"/>${paths}</svg>` }
}

export function verifyCaptcha(id, answer) {
  const item = store.get(id)
  store.delete(id)
  return !!item && item.expires > Date.now() && item.code === String(answer || '').trim()
}
