import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, DEMO } from './api.js'
import { Ctx, Sheet, Prompt } from './components/ui.jsx'
import Icon from './components/Icons.jsx'
import { errMsg } from './util.js'
import Login from './pages/Login.jsx'
import Inventory from './pages/Inventory.jsx'
import Today from './pages/Today.jsx'
import Calendar from './pages/Calendar.jsx'
import Bookings from './pages/Bookings.jsx'
import OtaUpdates from './pages/OtaUpdates.jsx'
import Reports from './pages/Reports.jsx'
import Settings from './pages/Settings.jsx'
import QuickForm from './pages/QuickForm.jsx'
import BookingDetail from './pages/BookingDetail.jsx'
import Bill from './pages/Bill.jsx'
import Setup from './pages/Setup.jsx'

// One screen. The other pages are still in the app but nothing links to them
// except the small footer: open them with #/settings, #/today, #/calendar,
// #/bookings, #/ota, #/reports.
const PAGES = { inventory: Inventory, today: Today, calendar: Calendar, bookings: Bookings, ota: OtaUpdates, reports: Reports, settings: Settings }
const OWNER_ONLY = ['reports', 'settings']

const readHash = () => (window.location.hash.replace(/^#\/?/, '') || 'inventory')

export default function App() {
  const [session, setSession] = useState(undefined)
  const [me, setMe] = useState(null)
  const [master, setMaster] = useState(null)
  const [route, setRoute] = useState(readHash())
  const [ver, setVer] = useState(0)
  const [toast, setToast] = useState(null)
  const [form, setForm] = useState(null)        // {booking} | {prefill}
  const [detail, setDetail] = useState(null)    // booking id
  const [pw, setPw] = useState(false)
  const [setup, setSetup] = useState(null)       // users file when the app is not set up yet

  // ---- auth ----
  useEffect(() => {
    api.session().then(async (s) => {
      if (!s) { const need = await api.needsSetup().catch(() => null); if (need) setSetup(need) }
      setSession(s)
    }).catch(() => setSession(null))
    return api.onAuth((s) => setSession(s))
  }, [])
  useEffect(() => {
    if (!session) { setMe(null); setMaster(null); return }
    api.me().then(setMe).catch(() => setMe(null))
  }, [session])

  const loadMaster = useCallback(async () => {
    const [channels, dorms, beds] = await Promise.all([api.channels(), api.dorms(), api.beds()])
    setMaster({ channels, dorms, beds })
  }, [])
  useEffect(() => { if (me?.active) loadMaster().catch((e) => say(errMsg(e), true)) }, [me, loadMaster])

  // ---- routing ----
  useEffect(() => {
    const f = () => setRoute(readHash())
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  const go = (r) => { window.location.hash = '/' + r; window.scrollTo(0, 0) }

  const say = useCallback((msg, err) => {
    setToast({ msg, err }); clearTimeout(window.__t); window.__t = setTimeout(() => setToast(null), err ? 5000 : 2600)
  }, [])
  const refresh = useCallback(() => setVer((v) => v + 1), [])

  const ctx = useMemo(() => ({
    me, master, ver, refresh, say, go, isOwner: me?.role === 'owner',
    channel: (id) => master?.channels.find((c) => c.id === id),
    dorm: (id) => master?.dorms.find((d) => d.id === id),
    bed: (id) => master?.beds.find((b) => b.id === id),
    reloadMaster: loadMaster,
    newBooking: (prefill = {}) => setForm({ prefill }),
    editBooking: (booking) => { setDetail(null); setForm({ booking }) },
    openBooking: (id) => setDetail(id),
  }), [me, master, ver, refresh, say, loadMaster])

  // ---- screens ----
  if (session === undefined) return <div className="empty" style={{ paddingTop: 80 }}>Loading…</div>
  if (!session && setup) return <Setup cfg={setup} onDone={() => setSetup(null)} />
  if (!session) return <><DemoBanner /><Login /></>
  if (!me) return <div className="empty" style={{ paddingTop: 80 }}>Loading your profile…</div>
  if (!me.active) return (
    <div className="login"><div className="card" style={{ textAlign: 'center' }}>
      <img src="/logo.svg" alt="cowboy dorms." />
      <h2 style={{ marginTop: 14 }}>Waiting for approval</h2>
      <p className="muted">Your login ({me.username}) is created but not switched on yet. Ask the owner to activate it in Settings → Users.</p>
      <button className="btn" onClick={() => api.signOut()}>Sign out</button>
    </div></div>
  )
  if (!master) return <div className="empty" style={{ paddingTop: 80 }}>Loading…</div>

  if (route.startsWith('bill/')) return <Ctx.Provider value={ctx}><DemoBanner /><Bill key={route} id={route.split('/')[1]} kind={route.split('/')[2] || 'receipt'} /></Ctx.Provider>

  let page = route.split('/')[0]
  if (!PAGES[page] || (OWNER_ONLY.includes(page) && !ctx.isOwner)) page = 'inventory'
  const Page = PAGES[page]

  return (
    <Ctx.Provider value={ctx}>
      <DemoBanner />
      <div className="shell one">
        <header className="top">
          <img src="/logo.svg" alt="cowboy dorms." />
          <div className="right muted small" style={{ textAlign: 'right', lineHeight: 1.2 }}>
            <b style={{ color: 'var(--ink)' }}>{me.full_name || me.username}</b><br />{me.role === 'owner' ? 'Owner' : 'Staff'}
          </div>
        </header>
        <main className="main"><Page /></main>
        <footer className="minifoot">
          {page !== 'inventory' && <button onClick={() => go('inventory')}>← Bookings</button>}
          {ctx.isOwner && page !== 'settings' && <button onClick={() => go('settings')}>Settings</button>}
          <button onClick={() => setPw(true)}>Password</button>
          <button onClick={() => api.signOut()}>Sign out</button>
        </footer>
      </div>

      {!form && !detail && <button className="fab" onClick={() => ctx.newBooking()}><Icon name="plus" />Booking</button>}

      {pw && <Prompt title="Change my password" label="New password (min 8 characters)" type="password" confirm="Save password"
        onClose={() => setPw(false)}
        onSubmit={async (v) => {
          if (v.length < 8) return say('Password must be at least 8 characters', true)
          try { await api.changeMyPassword(v); say('Password changed'); setPw(false) } catch (e) { say(errMsg(e), true) }
        }} />}

      {form && <QuickForm {...form} onClose={() => setForm(null)} onSaved={(b) => { setForm(null); refresh(); setDetail(b.id) }} />}
      {detail && <BookingDetail id={detail} onClose={() => setDetail(null)} />}
      {toast && <div className={'toast' + (toast.err ? ' err' : '')}>{toast.msg}</div>}
    </Ctx.Provider>
  )
}

function DemoBanner() {
  if (!DEMO) return null
  return <div className="demo-banner"><b>DEMO MODE</b> · sample data, nothing is saved · log in as <b>ali</b> / <b>demo</b> (owner) or <b>staff</b> / <b>demo</b> · <a href="/" style={{ color: '#fff', textDecoration: 'underline' }}>leave demo</a></div>
}
