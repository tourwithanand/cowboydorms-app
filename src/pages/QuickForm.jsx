import { useState } from 'react'
import { api } from '../api.js'
import { useApp, Sheet, Field } from '../components/ui.jsx'
import Icon from '../components/Icons.jsx'
import { todayIndia, addDays, diffDays, errMsg } from '../util.js'

// Short form: only what the table shows. When editing, every other saved detail
// (phone, notes, booking number, beds chosen) is passed back unchanged.
export default function QuickForm({ booking, prefill = {}, onClose, onSaved }) {
  const { master, say } = useApp()
  const edit = !!booking
  const chans = master.channels.filter((c) => c.active || c.id === booking?.channel_id)
  const start = booking?.check_in || prefill.check_in || todayIndia()
  const end = booking?.check_out || prefill.check_out || addDays(start, 1)

  const [f, setF] = useState({
    check_in: start,
    nights: String(diffDays(start, end)),
    guest_name: booking?.guest_name || '',
    beds_count: String(booking?.beds_count || prefill.bed_ids?.length || 1),
    channel_id: String(booking?.channel_id || chans.find((c) => /direct/i.test(c.name))?.id || chans[0]?.id || ''),
    total_amount: String(booking?.total_amount || ''),
    paid_amount: String(booking?.paid_amount || ''),
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (k) => (e) => { const v = e.target.value; setF((x) => ({ ...x, [k]: v })) }
  const num = (k) => (e) => { const v = e.target.value.replace(/\D/g, ''); setF((x) => ({ ...x, [k]: v })) }

  const save = async () => {
    setError('')
    const nights = Number(f.nights), beds = Number(f.beds_count)
    if (!f.check_in) return setError('Choose the date')
    if (!(nights >= 1 && nights <= 60)) return setError('Nights must be from 1 to 60')
    if (!f.guest_name.trim()) return setError('Enter the guest name')
    if (!(beds >= 1)) return setError('Beds must be at least 1')
    const total = Number(f.total_amount || 0), paid = Number(f.paid_amount || 0)
    const channel_id = Number(f.channel_id)
    // keep the saved commission unless the amount or platform changed
    const sameMoney = edit && total === Number(booking.total_amount) && channel_id === booking.channel_id
    setSaving(true)
    try {
      const b = await api.saveBooking({
        ...(booking || {}), allocations: undefined, bed_ids: edit ? undefined : prefill.bed_ids,
        id: booking?.id, dorm_id: booking?.dorm_id || prefill.dorm_id || null,
        channel_id, guest_name: f.guest_name, beds_count: beds,
        check_in: f.check_in, check_out: addDays(f.check_in, nights),
        total_amount: total, paid_amount: paid,
        commission_amount: sameMoney ? booking.commission_amount : '',
      })
      say(edit ? 'Booking updated' : 'Booking saved')
      onSaved(b)
    } catch (e) { setError(errMsg(e)) } finally { setSaving(false) }
  }

  return (
    <Sheet title={edit ? 'Edit booking' : 'New booking'} onClose={onClose}
      footer={<>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary grow" disabled={saving} onClick={save}><Icon name="check" />{saving ? 'Saving…' : 'Save'}</button>
      </>}>
      <div className="stack">
        <Field label="Date (check-in)"><input className="inp" type="date" value={f.check_in} onChange={set('check_in')} /></Field>
        <Field label="Nights"><input className="inp num" inputMode="numeric" value={f.nights} onChange={num('nights')} /></Field>
        <Field label="Name"><input className="inp" value={f.guest_name} onChange={set('guest_name')} placeholder="Guest name" /></Field>
        <Field label="Beds"><input className="inp num" inputMode="numeric" value={f.beds_count} onChange={num('beds_count')} /></Field>
        <Field label="Platform">
          <select className="inp" value={f.channel_id} onChange={set('channel_id')}>
            {chans.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Total amount (₹)"><input className="inp num" inputMode="numeric" value={f.total_amount} onChange={num('total_amount')} placeholder="Leave blank if not fixed" /></Field>
        <Field label="Paid / advance (₹)"><input className="inp num" inputMode="numeric" value={f.paid_amount} onChange={num('paid_amount')} placeholder="0" /></Field>
        {error && <div className="note bad">{error}</div>}
      </div>
    </Sheet>
  )
}
