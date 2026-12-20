import { useFeed } from '../site/feed'
import { SectionHead } from './Record'
import { GoodieArt, type Shop } from '../site/GoodieArt'

export function Goodies() {
  const { data } = useFeed<Shop>('shop')
  return (
    <section id="pass" className="sec sec--pass" aria-labelledby="goodies-h">
      <div className="sec__in rewards">
        <div>
          <SectionHead id="goodies-h" lines={['Goodies']} lede="Use your points to reserve URJA gear. Pick it up at the merch desk with your QR pass." />
          <a href="/goodies" className="btn btn--accent">Browse goodies →</a>
        </div>
        <div className="rewards__preview">
          {data?.items.slice(0, 3).map(item => <a key={item.id} href="/goodies">
            <GoodieArt icon={item.icon} />
            {item.name}{item.sample && <small> · Sample</small>}
          </a>)}
        </div>
      </div>
    </section>
  )
}
