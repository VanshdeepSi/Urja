import { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { useSession } from '../auth'
import { request, useFeed } from '../feed'
import { GoodieArt, type Item, type Shop } from '../GoodieArt'
import './festival.css'

function PickupPass({ token }: { token: string }) {
  const { data, error, retry } = useFeed<{ token: string }>('me/pass', token, 40_000)
  return (
    <div className="pickup">
      {error ? <p role="alert">{error} <button className="btn btn--ghost" onClick={retry}>Retry</button></p>
        : data ? <QRCodeSVG value={'urja:pass:v1:' + data.token} title="URJA pickup pass" size={220} marginSize={4} />
        : <p>Loading pass…</p>}
      <p>Show this code to a volunteer for check-in or collection. It refreshes automatically.</p>
    </div>
  )
}

function ShopView({ token }: { token?: string }) {
  const { data, error, retry } = useFeed<Shop>('shop', token, 30_000)
  const [showPass, setShowPass] = useState(false)
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState('')

  async function reserve(item: Item) {
    if (!token || busy) return
    const cancel = item.mine === 'reserved'
    setBusy(item.id)
    setNote('')
    try {
      await request('me/shop/' + encodeURIComponent(item.id) + (cancel ? '/cancel' : '/redeem'), { token, method: 'POST' })
      setNote(item.name + (cancel ? ' reservation cancelled.' : ' reserved. Show your QR pass at the merch desk.'))
    } catch (e) { setNote((e as Error).message) }
    finally { retry(); setBusy('') }
  }

  return (
    <div className="wrap festival">
      <header className="festival__head">
        <h1>Goodies</h1>
        {token && !data ? null : token && data?.balance != null ? <div className="festival__line">
          <b className="festival__highlight">{data.balance} pts available</b>
          <button className="btn btn--accent" aria-expanded={showPass} onClick={() => setShowPass(!showPass)}>{showPass ? 'Hide QR pass' : 'Show QR pass'}</button>
        </div> : <a className="btn btn--accent" href={token ? '/login' : '/login?next=goodies'}>{token ? 'Your account' : 'Log in to reserve'}</a>}
      </header>
      {token && showPass && <PickupPass token={token} />}
      <p>Reserve one of each item and collect it at the merch desk. Cancel before pickup to get your points back. <a href="/live#leaderboard">See rankings →</a></p>
      {error && <p role="alert">{error} <button className="btn btn--ghost" onClick={retry}>Retry</button></p>}
      {!data && !error && <p>Loading goodies…</p>}
      {token && data?.balance === null && <p role="alert">Session expired. Please log out and sign in again.</p>}
      {note && <p role="status" className="festival__highlight">{note}</p>}
      {data && !data.items.length && <p>Goodies will appear when the merch desk publishes them.</p>}
      <div className="shop-grid">
        {data?.items.map(item => {
          const checks = item.needsStamps - (data.stamps ?? 0)
          const points = item.cost - (data.balance ?? 0)
          const preview = item.sample && !import.meta.env.DEV
          const unavailable = item.mine === 'collected' ? 'Collected'
            : item.mine ? '' : preview ? 'Coming soon' : !item.stockLeft ? 'Sold out'
            : data.balance == null ? 'Log in to reserve'
            : checks > 0 ? checks + ' more check-in' + (checks === 1 ? '' : 's')
            : points > 0 ? points + ' more pts needed' : ''
          return (
            <article key={item.id} className="merch">
              <div className="merch__art">
                <GoodieArt icon={item.icon} />
                <span className="mono">{item.mine ?? (item.sample ? 'Sample' : item.stockLeft + ' left')}</span>
              </div>
              <div className="festival__line">
                <h2>{item.name}</h2>
                <strong>{item.cost ? item.cost + ' pts' : item.needsStamps ? item.needsStamps + ' check-ins' : 'Free'}</strong>
              </div>
              <p>{item.needsStamps ? 'Check in with volunteers at each era venue.' : item.blurb}</p>
              {unavailable ? <span className="merch__state">{unavailable}</span> :
                <button className="btn btn--ghost" disabled={!!busy || !!error} onClick={() => reserve(item)}>
                  {busy === item.id ? 'Updating…' : item.mine ? 'Cancel reservation' : 'Reserve ' + (item.cost ? 'for ' + item.cost + ' pts' : 'now')}
                </button>}
            </article>
          )
        })}
      </div>
      {!!data?.items.length && <p><small>Photos show proposed designs. Final merchandise may vary.</small></p>}
    </div>
  )
}

export default function Goodies() {
  const session = useSession()
  return <ShopView key={session?.user.id} token={session?.token} />
}
