// A4 invoice / receipt drawn on a canvas, saved as a PNG image or a one-page PDF.
import { diffDays, fmtDateY, inr, todayIndia } from './util.js'
import { PROPERTY } from './config.js'
import { words } from './words.js'

const W = 1240, H = 1754                    // A4 at 150 dpi
const INK = '#24160D', SOFT = '#6B5646', RED = '#B3202A', LINE = '#E7DFD2', TINT = '#F8F1E4'

// An invoice needs a fixed total; a receipt needs money actually received.
export const canMake = (b) => ({ invoice: Number(b.total_amount) > 0, receipt: Number(b.paid_amount) > 0 })

const loadImage = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src })

export async function drawDoc(b, type, platform) {
  const receipt = type === 'receipt'
  const total = Number(b.total_amount || 0), paid = Number(b.paid_amount || 0), due = Math.max(0, total - paid)
  const nights = diffDays(b.check_in, b.check_out)
  await document.fonts?.ready
  const logo = await loadImage('/logo.svg')
  const family = getComputedStyle(document.body).fontFamily || 'sans-serif'
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d')
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H)
  const L = 90, R = W - 90

  const font = (size, bold) => { g.font = `${bold ? 700 : 400} ${size}px ${family}` }
  // text that shrinks to fit the width given
  const text = (s, x, y, { size = 25, bold, color = INK, align = 'left', max = R - L } = {}) => {
    let z = size; font(z, bold)
    while (z > 12 && g.measureText(s).width > max) font(--z, bold)
    g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y)
  }
  const rule = (y, color = LINE, h = 2) => { g.fillStyle = color; g.fillRect(L, y, R - L, h) }

  g.fillStyle = RED; g.fillRect(0, 0, W, 16)
  if (logo) g.drawImage(logo, L, 80, 390, 390 * (logo.height / logo.width || 0.22))
  let y = 220
  text(PROPERTY.name, L, y, { bold: true, max: 640 })
  ;[...PROPERTY.address, `Ph: ${PROPERTY.phone}`, PROPERTY.email].forEach((s) => text(s, L, (y += 36), { size: 23, color: SOFT, max: 640 }))
  text(PROPERTY.gstNote, L, (y += 36), { size: 23, bold: true, color: RED, max: 640 })

  text(receipt ? 'RECEIPT' : 'INVOICE', R, 130, { size: 60, bold: true, align: 'right', max: 440 })
  ;[[receipt ? 'Receipt No.' : 'Invoice No.', (receipt ? 'R-' : '') + b.ref], ['Date', fmtDateY(todayIndia())],
    ['Status', due > 0 || !total ? (paid > 0 ? 'Partly paid' : 'Unpaid') : 'Paid']].forEach(([k, v], i) => {
    text(k, R - 270, 195 + i * 40, { size: 23, color: SOFT, align: 'right' })
    text(v, R, 195 + i * 40, { size: 23, bold: true, align: 'right', max: 250 })
  })

  rule(480)
  const head = (s, x, at) => text(s, x, at, { size: 20, bold: true, color: RED })
  head(receipt ? 'RECEIVED FROM' : 'BILLED TO', L, 535)
  text(b.guest_name, L, 580, { size: 32, bold: true, max: 500 })
  if (b.phone) text(b.phone, L, 622, { color: SOFT, max: 500 })
  head('STAY DETAILS', 680, 535)
  ;[`Check-in: ${fmtDateY(b.check_in)}, ${PROPERTY.checkIn}`, `Check-out: ${fmtDateY(b.check_out)}, ${PROPERTY.checkOut}`,
    `Nights: ${nights}  ·  Beds: ${b.beds_count}`, platform ? `Booked via: ${platform}` : '', b.ota_ref ? `Booking no: ${b.ota_ref}` : '']
    .filter(Boolean).forEach((s, i) => text(s, 680, 578 + i * 38, { size: 24, max: R - 680 }))

  y = 800
  g.fillStyle = TINT; g.fillRect(L, y, R - L, 64)
  text('Description', L + 20, y + 42, { size: 23, bold: true })
  text('Amount', R - 20, y + 42, { size: 23, bold: true, align: 'right' })
  const desc = `AC dorm bed · ${b.beds_count} bed${b.beds_count > 1 ? 's' : ''} × ${nights} night${nights > 1 ? 's' : ''}`
  text(desc, L + 20, y + 120, { max: 760 })
  text(total ? inr(total) : 'To be confirmed', R - 20, y + 120, { bold: true, align: 'right', max: 260 })
  rule(y + 155)

  const line = (k, v, at, o = {}) => { text(k, 860, at, { color: SOFT, align: 'right', ...o }); text(v, R - 20, at, { bold: true, align: 'right', max: 260, ...o }) }
  line('Total', total ? inr(total) : 'To be confirmed', 1020)
  line('Amount received', inr(paid), 1070)
  g.fillStyle = TINT; g.fillRect(560, 1105, R - 560, 82)
  if (receipt) line('Received', inr(paid), 1160, { size: 36, bold: true, color: INK })
  else line('Balance due', inr(due), 1160, { size: 36, bold: true, color: due ? RED : INK })
  if (receipt && total) line('Balance due', inr(due), 1240, { color: due ? RED : INK })

  const amount = receipt ? paid : due || total
  const label = receipt ? 'Received' : due ? 'Balance due' : 'Total'
  text(`${label} in words: Rupees ${words(amount)} Only`, L, 1330, { bold: true })
  if (b.payment_mode) text(`Payment mode: ${b.payment_mode}`, L, 1375, { color: SOFT })
  rule(1440)
  text('Cowboy Dorms is not registered under GST, so no GST is charged.', L, 1495, { size: 23, color: SOFT })
  text('Thank you for choosing Cowboy Dorms. Safe travels!', L, 1535, { size: 23, color: SOFT })
  text(`This is a computer-generated ${receipt ? 'receipt' : 'invoice'} and does not require a signature or seal.`, W / 2, H - 80, { size: 20, color: SOFT, align: 'center' })
  return c
}

export const toBlob = (canvas, type, q) => new Promise((ok) => canvas.toBlob(ok, type, q))

// Minimal one-page A4 PDF holding the page as a JPEG.
export async function toPdf(canvas) {
  const jpg = new Uint8Array(await (await toBlob(canvas, 'image/jpeg', 0.92)).arrayBuffer())
  const enc = new TextEncoder(), parts = [], at = []
  let size = 0
  const put = (x) => { const u = typeof x === 'string' ? enc.encode(x) : x; parts.push(u); size += u.length }
  const obj = (n, body, stream) => {
    at[n] = size; put(`${n} 0 obj\n${body}\n`)
    if (stream) { put('stream\n'); put(stream); put('\nendstream\n') }
    put('endobj\n')
  }
  const draw = 'q 595.28 0 0 841.89 0 0 cm /Im0 Do Q'
  put('%PDF-1.4\n')
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>')
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>')
  obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>')
  obj(4, `<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>`, jpg)
  obj(5, `<< /Length ${draw.length} >>`, draw)
  const xref = size
  put('xref\n0 6\n0000000000 65535 f \n')
  for (let n = 1; n <= 5; n++) put(`${String(at[n]).padStart(10, '0')} 00000 n \n`)
  put(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)
  return new Blob(parts, { type: 'application/pdf' })
}
