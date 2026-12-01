import { useEffect, useMemo, useState } from 'react'
import { api } from '../api.js'
import { useApp, Loading } from '../components/ui.jsx'
import Icon from '../components/Icons.jsx'
import { todayIndia, monthStart, parse, iso, fmtDate, fmtDow, fmtMonth, inr, errMsg } from '../util.js'
import { inventory, summary, LIVE_STATUS } from '../inventory.js'

const PAY = {
  paid: { label: 'Paid', cls: 'p-paid' },
  part: { label: 'Partial paid', cls: 'p-part' },
  due: { label: 'Unpaid', cls: 'p-due' },
  unknown: { label: 'Amount ?', cls: 'p-unknown' },
}
const shiftMonth = (m, n) => { const d = parse(m); d.setMonth(d.getMonth() + n, 1); return iso(d) }

export default function Inventory() {
  const { ver, say, openBooking } = useApp()
  const T = todayIndia()                 // always the real date, in India time
  const [days, setDays] = useState(null)
  const [month, setMonth] = useState(monthStart(T))

  useEffect(() => {
    api.bookings({ from: T, status: LIVE_STATUS })
      .then((bk) => setDays(inventory(bk, T)))
      .catch((e) => say(errMsg(e), true))
  }, [ver])

  const bedsOn = useMemo(() => new Map((days || []).map((d) => [d.date, d.beds])), [days])

  if (!days) return <Loading />
  const sum = summary(days)
  const totalBeds = days.reduce((s, d) => s + d.beds, 0)

  // ---- calendar cells for the month on show ----
  const first = parse(month)
  const lead = first.getDay()
  const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const cells = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: count }, (_, i) => iso(new Date(first.getFullYear(), first.getMonth(), i + 1))),
  ]

  return (
    <div className="stack">
      {/* 1 — total bookings */}
      <div className="card tot">
        <div className="lab">Total bookings from today</div>
        <div className="val">{sum.bookings}</div>
        <div className="sub">
          {totalBeds} bed-night{totalBeds === 1 ? '' : 's'} over {days.length} date{days.length === 1 ? '' : 's'}
          {sum.unpaid > 0 && <> · <b style={{ color: 'var(--amber)' }}>{inr(sum.unpaid)} to collect</b></>}
        </div>
      </div>

      {/* 2 — booked dates and beds */}
      <div className="card inv">
        <div className="sechead">Booked dates</div>
        <table>
          <thead><tr><th className="l">Date</th><th>Beds booked</th></tr></thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.date}>
                <td className="l"><b>{fmtDate(d.date)}</b> <span className="dow">{fmtDow(d.date)}</span></td>
                <td><span className="beds">{d.beds}</span></td>
              </tr>
            ))}
            {!days.length && <tr><td className="empty" colSpan={2}>No beds booked from today onwards</td></tr>}
          </tbody>
        </table>
      </div>

      {/* 3 — calendar of beds booked */}
      <div className="card cal">
        <div className="sechead row">
          <button className="btn sm ghost icon-btn" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month"><Icon name="left" /></button>
          <span className="grow" style={{ textAlign: 'center' }}>{fmtMonth(month)}</span>
          <button className="btn sm ghost icon-btn" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Next month"><Icon name="right" /></button>
        </div>
        <div className="grid7 head">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d}>{d}</div>)}</div>
        <div className="grid7">
          {cells.map((d, i) => {
            const beds = d ? bedsOn.get(d) || 0 : 0
            return (
              <div key={d || 'x' + i} className={'cell' + (!d ? ' blank' : '') + (d === T ? ' today' : '') + (d && d < T ? ' past' : '')}>
                {d && <><span className="dnum">{parse(d).getDate()}</span>{beds > 0 && <span className="beds">{beds}</span>}</>}
              </div>
            )
          })}
        </div>
        <div className="muted tiny" style={{ padding: '2px 12px 12px', textAlign: 'center' }}>Number in a day = beds booked that night</div>
      </div>

      {/* 4 — date-wise detail */}
      <div className="card inv det">
        <div className="sechead">Bookings date by date</div>
        <table>
          <thead><tr><th className="l">Date</th><th className="l">Name</th><th>Beds</th><th>Payment</th></tr></thead>
          <tbody>
            {days.map((d) => d.rows.map((r) => {
              const p = PAY[r.money.kind]
              return (
                <tr key={d.date + '-' + r.id} className="click" onClick={() => openBooking(r.id)}>
                  <td className="l dt">{fmtDate(d.date)}</td>
                  <td className="l">
                    <span className="nm">{r.name}</span>
                    {r.nights > 1 && <span className="n">night {r.night_no}/{r.nights}</span>}
                  </td>
                  <td>{r.beds}</td>
                  <td>
                    <span className={'paychip ' + p.cls}>{p.label}</span>
                    {r.first && r.money.unpaid > 0 && <span className="n">{inr(r.money.unpaid)} left</span>}
                  </td>
                </tr>
              )
            }))}
            {!days.length && <tr><td className="empty" colSpan={4}>Nothing booked yet</td></tr>}
          </tbody>
        </table>
      </div>

      <p className="muted tiny" style={{ textAlign: 'center' }}>
        Today onwards only. A stay shows on every night booked, never on the check-out day.
        Tap a row to open, edit or check in the booking.
      </p>
    </div>
  )
}
