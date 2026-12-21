import { useEffect, useMemo, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { API_BASE } from '../apiBase'
import { useSession } from '../auth'
import { request, useFeed } from '../feed'
import type { Shop } from '../GoodieArt'
import {
  ALL_DEFAULT_DROPS,
  DEMO_STARTING_BALANCE,
  MERCH_IMAGE_BY_VARIANT,
  inferCategory,
  inferVariant,
  loadDemoWallet,
  saveDemoWallet,
  type CatalogItem,
  type DemoWalletState,
  type MerchCategory,
} from '../../data/goodiesCatalog'
import './goodies.css'

type FilterTab = 'all' | MerchCategory

function PickupPass({ token }: { token: string }) {
  const { data, error, retry } = useFeed<{ token: string }>('me/pass', token, 40_000)
  return (
    <div className="gd-pass">
      {error ? (
        <p role="alert">{error} <button type="button" className="gd-wallet__reset" onClick={retry}>Retry</button></p>
      ) : data ? (
        <QRCodeSVG value={'urja:pass:v1:' + data.token} title="URJA pickup pass" size={160} marginSize={3} />
      ) : (
        <p>Loading pass…</p>
      )}
      <p>Show this code to a volunteer for check-in or collection. It refreshes automatically.</p>
    </div>
  )
}

function stockPct(left: number, total: number): string {
  if (total <= 0) return '0%'
  return `${Math.max(4, Math.min(100, (left / total) * 100)).toFixed(1)}%`
}

function SizeRow({
  item,
  selectedSize,
  onSelect,
}: {
  item: CatalogItem
  selectedSize?: string
  onSelect: (size: string) => void
}) {
  if (item.sizes && item.sizes.length > 0) {
    return (
      <div className="gd-sizes" role="group" aria-label={`Select size for ${item.name}`}>
        {item.sizes.map(sz => {
          const on = (selectedSize ?? item.sizes?.[1] ?? item.sizes?.[0]) === sz
          return (
            <button
              key={sz}
              type="button"
              className={'gd-size' + (on ? ' is-on' : '')}
              aria-pressed={on}
              onClick={() => onSelect(sz)}
            >
              {sz}
            </button>
          )
        })}
      </div>
    )
  }
  return (
    <div className="gd-sizes">
      <span className="gd-size--spec">{item.spec}</span>
    </div>
  )
}

function ShopView({ token }: { token?: string }) {
  // Silent graceful fallback: timeout >2.5s, non-OK, or non-JSON HTML falls back cleanly to OFFICIAL DROPS.
  const [apiShop, setApiShop] = useState<Shop | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)

  useEffect(() => {
    let cancelled = false
    const ctrl = new AbortController()
    const timer = window.setTimeout(() => ctrl.abort(), 2500)

    async function load() {
      try {
        const res = await fetch(`${API_BASE}/v1/shop`, {
          signal: ctrl.signal,
          cache: 'no-store',
          headers: token ? { Authorization: 'Bearer ' + token } : undefined,
        })
        const contentType = res.headers.get('content-type') || ''
        if (!res.ok || !contentType.includes('application/json')) return
        const json = (await res.json()) as Shop
        if (!cancelled && json && Array.isArray(json.items) && json.items.length > 0) {
          setApiShop(json)
        }
      } catch {
        // Silently fall back to built-in URJA '27 Official Drop catalog
      } finally {
        window.clearTimeout(timer)
      }
    }

    void load()
    return () => {
      cancelled = true
      ctrl.abort()
      window.clearTimeout(timer)
    }
  }, [token, refreshTick])

  const usingLiveApi = Boolean(apiShop && apiShop.items.length > 0)

  const [demoWallet, setDemoWallet] = useState<DemoWalletState>(() => loadDemoWallet())
  const [filter, setFilter] = useState<FilterTab>('all')
  const [sizes, setSizes] = useState<Record<string, string>>({})
  const [showPass, setShowPass] = useState(false)
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState('')

  const items: CatalogItem[] = useMemo(() => {
    if (usingLiveApi && apiShop) {
      return apiShop.items.map((it, idx) => {
        const variant = inferVariant(it.icon, it.name)
        return {
          id: it.id,
          name: it.name,
          category: inferCategory(it.icon, it.name),
          cost: it.cost,
          stockLeft: it.stockLeft,
          stockTotal: Math.max(it.stockLeft, 25),
          spec: it.needsStamps ? `${it.needsStamps} check-ins` : 'OFFICIAL DROP',
          blurb: it.blurb ?? 'Official URJA ’27 festival merchandise.',
          variant,
          image: MERCH_IMAGE_BY_VARIANT[variant],
          passCode: `URJ-${210 + idx * 17}`,
          needsStamps: it.needsStamps,
          mine: it.mine,
          featured: idx === 0,
          fromApi: true,
        }
      })
    }
    return [...ALL_DEFAULT_DROPS]
  }, [apiShop, usingLiveApi])

  const featured = items.find(i => i.featured) ?? items[0]
  const gridItems = useMemo(() => {
    const rest = usingLiveApi ? items : items.filter(i => i.id !== featured?.id)
    if (filter === 'all') return rest
    return rest.filter(i => i.category === filter)
  }, [featured?.id, filter, items, usingLiveApi])

  const showHero = Boolean(featured && (filter === 'all' || featured.category === filter) && !usingLiveApi)
  const activeBalance = usingLiveApi ? apiShop?.balance ?? null : demoWallet.balance

  function setSize(itemId: string, size: string) {
    setSizes(prev => ({ ...prev, [itemId]: size }))
  }

  function resetDemoWallet() {
    const fresh: DemoWalletState = { balance: DEMO_STARTING_BALANCE, reservations: {} }
    setDemoWallet(fresh)
    saveDemoWallet(fresh)
    setNotice('Preview wallet reset to 1,200 demo pts.')
  }

  async function handleAction(item: CatalogItem) {
    if (busy) return

    if (usingLiveApi && token) {
      const cancel = item.mine === 'reserved'
      setBusy(item.id)
      setNotice('')
      try {
        await request(`me/shop/${encodeURIComponent(item.id)}/${cancel ? 'cancel' : 'redeem'}`, {
          token,
          method: 'POST',
        })
        setNotice(`${item.name} ${cancel ? 'reservation cancelled.' : 'reserved. Show your QR pass at the merch desk.'}`)
      } catch (e) {
        setNotice((e as Error).message)
      } finally {
        setRefreshTick(n => n + 1)
        setBusy('')
      }
      return
    }

    // Interactive Preview Wallet (works without login, persisted in localStorage)
    const existing = demoWallet.reservations[item.id]
    if (existing) {
      const next: DemoWalletState = {
        balance: demoWallet.balance + existing.cost,
        reservations: Object.fromEntries(Object.entries(demoWallet.reservations).filter(([k]) => k !== item.id)),
      }
      setDemoWallet(next)
      saveDemoWallet(next)
      setNotice(`Cancelled ${item.name} · ${existing.cost} demo pts refunded.`)
      return
    }

    if (demoWallet.balance < item.cost) {
      setNotice(`Need ${item.cost - demoWallet.balance} more demo pts to reserve ${item.name}. Cancel another item or click Reset.`)
      return
    }

    const pickedSize = item.sizes ? (sizes[item.id] ?? item.sizes[1] ?? item.sizes[0]) : undefined
    const next: DemoWalletState = {
      balance: demoWallet.balance - item.cost,
      reservations: {
        ...demoWallet.reservations,
        [item.id]: { size: pickedSize, passCode: item.passCode, cost: item.cost },
      },
    }
    setDemoWallet(next)
    saveDemoWallet(next)
    setNotice(
      `Reserved ${item.name}${pickedSize ? ` (${pickedSize})` : ''} · Pass #${item.passCode}. Cancel anytime before pickup for a full refund.`,
    )
  }

  const featuredRes = featured ? demoWallet.reservations[featured.id] : undefined
  const featuredLiveRes = featured?.mine === 'reserved'
  const featuredReserved = usingLiveApi ? featuredLiveRes : Boolean(featuredRes)
  const featuredStockLeft = featured
    ? Math.max(0, featured.stockLeft - (!usingLiveApi && featuredRes ? 1 : 0))
    : 0
  const featuredShort = !featuredReserved && activeBalance !== null && featured && activeBalance < featured.cost

  return (
    <div className="wrap gd-page">
      <header className="gd-head">
        <div className="gd-head__l">
          <h1>Goodies</h1>
          <p className="gd-intro">
            Reserve one of each item and collect it at the merch desk. Cancel before pickup to get your points back.{' '}
            <a href="/leaderboard">See rankings →</a>
          </p>
        </div>

        {token && usingLiveApi && apiShop?.balance != null ? (
          <div className="gd-head__acts">
            <b className="gd-balance">{apiShop.balance.toLocaleString()} PTS</b>
            <button type="button" className="gd-head__cta" aria-expanded={showPass} onClick={() => setShowPass(s => !s)}>
              {showPass ? 'Hide QR pass' : 'Show QR pass'}
            </button>
          </div>
        ) : (
          <a className="gd-head__cta" href={token ? '/login' : '/login?next=goodies'}>
            {token ? 'Your account' : 'Log in to reserve'}
          </a>
        )}
      </header>

      {token && showPass && <PickupPass token={token} />}

      {/* Interactive Preview Wallet Bar (active when live API is unavailable or logged out) */}
      {!usingLiveApi && (
        <div className="gd-wallet" aria-label="Interactive preview wallet">
          <div className="gd-wallet__l">
            <span className="gd-wallet__tag">Preview Mode</span>
            <span className="gd-wallet__pts">{demoWallet.balance.toLocaleString()} DEMO PTS</span>
            <span className="gd-wallet__note">Try reserving &amp; cancelling live — saved locally</span>
          </div>
          <button type="button" className="gd-wallet__reset" onClick={resetDemoWallet}>
            Reset
          </button>
        </div>
      )}

      {notice && (
        <p className="gd-status" role="status">
          {notice}
        </p>
      )}

      {/* Horizontal Hairline Category Filter Ribbon */}
      <div className="gd-ribbon">
        <div className="gd-tabs" role="tablist" aria-label="Filter merch category">
          {([
            ['all', 'All Drops'],
            ['apparel', 'Apparel'],
            ['gear', 'Gear'],
            ['accessories', 'Accessories'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              className={'gd-tab' + (filter === key ? ' is-on' : '')}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="gd-ribbon__tag">{usingLiveApi ? 'Live Merch Desk' : 'Merch Desk Preview'}</span>
      </div>

      {/* Featured Hero Drop Banner */}
      {showHero && featured && (
        <section className="gd-hero" aria-label="Featured drop">
          <div className="gd-hero__stage">
            <img
              className="mg-photo"
              src={featured.image}
              alt={`URJA '27 ${featured.name}`}
              width={1200}
              height={900}
              decoding="async"
              fetchPriority="high"
            />
          </div>
          <div className="gd-hero__body">
            <div className="gd-hero__top">
              <span className="gd-eyebrow">Flagship Drop · Limited Run</span>
              <div className="gd-stock">
                <span className="gd-stock__txt">
                  {featuredStockLeft} / {featured.stockTotal} Left
                </span>
                <div className="gd-bar" aria-hidden="true">
                  <span className="gd-bar__fill" style={{ width: stockPct(featuredStockLeft, featured.stockTotal) }} />
                </div>
              </div>
            </div>

            <h2 className="gd-hero__title">{featured.name}</h2>
            <p className="gd-hero__spec">{featured.spec}</p>

            <div className="gd-hero__cost">
              {featured.cost.toLocaleString()}
              <span>PTS</span>
            </div>

            <SizeRow
              item={featured}
              selectedSize={featuredRes?.size ?? sizes[featured.id]}
              onSelect={sz => setSize(featured.id, sz)}
            />

            {featuredRes && (
              <span className="gd-pass-chip">
                Reserved · Pass #{featuredRes.passCode}{featuredRes.size ? ` · Size ${featuredRes.size}` : ''}
              </span>
            )}

            <button
              type="button"
              className={'gd-btn' + (featuredReserved ? ' is-reserved' : '')}
              disabled={Boolean(busy === featured.id || (featuredShort && !featuredReserved))}
              onClick={() => void handleAction(featured)}
            >
              {busy === featured.id
                ? 'Updating…'
                : featuredReserved
                  ? 'Cancel reservation'
                  : featuredShort
                    ? `Need ${featured.cost - (activeBalance ?? 0)} more pts`
                    : `Reserve for ${featured.cost} pts`}
            </button>
          </div>
        </section>
      )}

      {/* Symmetric 3-Column Merch Catalog Grid */}
      <section className="gd-grid" aria-label="Merch catalog">
        {gridItems.map(item => {
          const res = demoWallet.reservations[item.id]
          const isReserved = usingLiveApi ? item.mine === 'reserved' : Boolean(res)
          const isCollected = usingLiveApi && item.mine === 'collected'
          const left = Math.max(0, item.stockLeft - (!usingLiveApi && res ? 1 : 0))
          const short = !isReserved && activeBalance !== null && activeBalance < item.cost

          return (
            <article key={item.id} className={'gd-card' + (isReserved ? ' is-reserved' : '')}>
              <div className="gd-card__art">
                <img
                  className="mg-photo"
                  src={item.image}
                  alt={`URJA '27 ${item.name}`}
                  width={1200}
                  height={900}
                  decoding="async"
                />
                <span className="gd-card__cat">{item.category}</span>
                <span className={'gd-card__badge' + (isReserved ? ' is-res' : '')}>
                  {isCollected ? 'Collected' : isReserved ? `Pass #${res?.passCode ?? item.passCode}` : `${left} left`}
                </span>
              </div>

              <div className="gd-card__body">
                <div className="gd-card__head">
                  <h2 className="gd-card__title">{item.name}</h2>
                  <strong className="gd-card__pts">
                    {item.cost}
                    <span>PTS</span>
                  </strong>
                </div>

                <p className="gd-card__blurb">{item.blurb}</p>

                <div className="gd-card__stock">
                  <div className="gd-card__stock-txt">
                    <span>Availability</span>
                    <span>{left} / {item.stockTotal} left</span>
                  </div>
                  <div className="gd-bar" aria-hidden="true">
                    <span className="gd-bar__fill" style={{ width: stockPct(left, item.stockTotal) }} />
                  </div>
                </div>

                <SizeRow
                  item={item}
                  selectedSize={res?.size ?? sizes[item.id]}
                  onSelect={sz => setSize(item.id, sz)}
                />

                {isCollected ? (
                  <button type="button" className="gd-btn is-ghost" disabled>
                    Collected
                  </button>
                ) : (
                  <button
                    type="button"
                    className={'gd-btn' + (isReserved ? ' is-reserved' : ' is-ghost')}
                    disabled={Boolean(busy === item.id || (short && !isReserved))}
                    onClick={() => void handleAction(item)}
                  >
                    {busy === item.id
                      ? 'Updating…'
                      : isReserved
                        ? 'Reserved ✓ · Cancel'
                        : short
                          ? `Need ${item.cost - (activeBalance ?? 0)} more pts`
                          : 'Reserve'}
                  </button>
                )}
              </div>
            </article>
          )
        })}
      </section>

      {/* Clean 3-Column Pickup Guide Strip */}
      <section className="gd-guide" aria-label="How the merch desk works">
        <div className="gd-guide__col">
          <h2>Earn points</h2>
          <p>Back winning picks on the Match Desk, log kilometres on URJA MOVE, and climb the fest standings.</p>
        </div>
        <div className="gd-guide__col">
          <h2>Reserve one each</h2>
          <p>Lock your size online anytime. Change your mind before pickup and get 100% of your points back.</p>
        </div>
        <div className="gd-guide__col">
          <h2>Collect at main ground</h2>
          <p>Show your reservation pass at the URJA Merch Desk beside the Sports Complex during fest hours.</p>
        </div>
      </section>

      <p className="gd-disclaimer">
        Final garments, sizing, and stock available at the URJA Merch Desk.
      </p>
    </div>
  )
}

export default function Goodies() {
  const session = useSession()
  return <ShopView key={session?.user.id} token={session?.token} />
}
