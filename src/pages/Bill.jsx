import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { useApp, Loading } from '../components/ui.jsx'
import Icon from '../components/Icons.jsx'
import { errMsg } from '../util.js'
import { drawDoc, canMake, toBlob, toPdf } from '../billdoc.js'

const NAME = { invoice: 'Invoice', receipt: 'Receipt' }

function download(file) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file); a.download = file.name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}

export default function Bill({ id, kind }) {
  const { say, channel } = useApp()
  const [b, setB] = useState(null)
  const [pick, setPick] = useState(kind)
  const [out, setOut] = useState(null)          // {type, url, png, pdf}
  useEffect(() => { api.booking(id).then(setB).catch((e) => say(errMsg(e), true)) }, [id])

  const can = b ? canMake(b) : {}
  const type = can[pick] ? pick : can.invoice ? 'invoice' : can.receipt ? 'receipt' : null

  // files are prepared ahead so Share works straight from the tap
  useEffect(() => {
    if (!b || !type) return
    let live = true
    setOut(null)
    ;(async () => {
      const c = await drawDoc(b, type, channel(b.channel_id)?.name)
      const base = `${NAME[type]}-${b.ref}-${b.guest_name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')}`
      const png = new File([await toBlob(c, 'image/png')], base + '.png', { type: 'image/png' })
      const pdf = new File([await toPdf(c)], base + '.pdf', { type: 'application/pdf' })
      if (live) setOut({ type, url: c.toDataURL('image/png'), png, pdf })
    })().catch((e) => say(errMsg(e), true))
    return () => { live = false }
  }, [b, type])

  if (!b) return <Loading />

  const share = async (file) => {
    if (!navigator.canShare?.({ files: [file] })) return download(file)
    try { await navigator.share({ files: [file] }) } catch (e) { if (e.name !== 'AbortError') download(file) }
  }

  return (
    <div className="docpage">
      <div className="docbar">
        <button className="btn" onClick={() => window.history.back()}><Icon name="left" />Back</button>
        {['receipt', 'invoice'].map((t) => (
          <button key={t} className={'btn' + (type === t ? ' dark' : '')} disabled={!can[t]} onClick={() => setPick(t)}>{NAME[t]}</button>
        ))}
      </div>
      {!type && <div className="empty">Enter the total or the amount paid first, then the receipt or invoice can be made.</div>}
      {type && !out && <Loading />}
      {out && <>
        <img className="docimg" src={out.url} alt={`${NAME[out.type]} for ${b.guest_name}`} />
        <div className="docbar">
          <button className="btn" onClick={() => download(out.png)}>Save image</button>
          <button className="btn" onClick={() => download(out.pdf)}>Save PDF</button>
          <button className="btn primary" onClick={() => share(out.png)}>Share image</button>
          <button className="btn primary" onClick={() => share(out.pdf)}>Share PDF</button>
        </div>
      </>}
      {type && !can.receipt && <p className="muted tiny">No receipt yet: nothing has been recorded as paid.</p>}
    </div>
  )
}
