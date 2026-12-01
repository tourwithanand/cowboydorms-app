// Booked-inventory list: one row per guest per booked night, grouped by date.
// Pure functions only, so they can be tested on their own.
import { daysBetween } from './util.js'

export const LIVE_STATUS = ['confirmed', 'checked_in']   // completed / cancelled bookings are hidden

// What to print in the Paid / Advance paid / Unpaid columns for a booking.
//   total 0           → amount not known yet: "?" instead of 0
//   paid in full      → the amount under Paid, Unpaid 0
//   part paid         → what came in under Advance paid, the rest under Unpaid
//   nothing paid yet  → the whole amount under Unpaid
export function money(b) {
  const total = Math.max(0, Number(b.total_amount || 0))
  const paid = Math.max(0, Number(b.paid_amount || 0))
  if (!total) return { kind: 'unknown', paid: null, advance: paid > 0 ? paid : null, unpaid: null }
  if (paid >= total) return { kind: 'paid', paid: total, advance: null, unpaid: 0 }
  if (paid > 0) return { kind: 'part', paid: null, advance: paid, unpaid: total - paid }
  return { kind: 'due', paid: null, advance: null, unpaid: total }
}

// Every booked night from `from` onwards, with the beds booked on each date.
// A 3-night stay appears on its 3 nights; the check-out day is not a booked night.
// The money sits on the first night shown only, so a long stay is never counted twice.
export function inventory(bookings, from) {
  const byDate = new Map()
  bookings.filter((b) => LIVE_STATUS.includes(b.status)).forEach((b) => {
    const nights = daysBetween(b.check_in, b.check_out)
    const shown = nights.filter((n) => n >= from)
    if (!shown.length) return
    const m = money(b)
    const beds = Number(b.beds_count || 0)
    shown.forEach((night, i) => {
      if (!byDate.has(night)) byDate.set(night, { date: night, beds: 0, rows: [] })
      const day = byDate.get(night)
      day.beds += beds
      day.rows.push({
        id: b.id, name: b.guest_name, channel_id: b.channel_id, beds, money: m, status: b.status,
        nights: nights.length, night_no: nights.indexOf(night) + 1,
        first: i === 0,          // money is printed on this row only
      })
    })
  })
  return [...byDate.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({ ...d, rows: d.rows.sort((x, y) => y.beds - x.beds || x.name.localeCompare(y.name)) }))
}

// Totals across the list, counting each booking once (never once per night).
export function summary(days) {
  let bookings = 0, unpaid = 0, unknown = 0
  days.forEach((d) => d.rows.filter((r) => r.first).forEach((r) => {
    bookings += 1
    if (r.money.kind === 'unknown') unknown += 1
    else unpaid += r.money.unpaid || 0
  }))
  return { bookings, unpaid, unknown }
}
