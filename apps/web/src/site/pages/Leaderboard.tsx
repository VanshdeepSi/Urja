import { useState } from 'react'
import { useSession } from '../auth'
import { useFeed } from '../feed'
import './festival.css'

type Rank = { rank: number; points: number; college: string | null }
type Fan = Rank & { displayName: string; isMe: boolean }
type College = Rank & { fans: number; isMine: boolean }
type Board = {
  entries: (Fan | College)[]
  me?: { rank: number | null; points: number } | null
  total?: number
  updatedAt: string
}

const views = {
  fans: ['Fans', 'leaderboard?limit=100', 'Ranked by points earned. Spending points on goodies keeps your rank.'],
  colleges: ['College fans', 'leaderboard/colleges?limit=100', 'Each college’s total combines the points earned by its fans.'],
}

export default function Leaderboard() {
  const session = useSession()
  const [view, setView] = useState<keyof typeof views>('fans')
  const [, path, copy] = views[view]
  const { data, error, retry } = useFeed<Board>(path, session?.token, 30000)

  return (
    <section className="festival lh-board" aria-label="Leaderboard">
      <div className="festival__line">
        <div className="festival__tabs" role="group" aria-label="Rankings">
          {(Object.keys(views) as (keyof typeof views)[]).map(key =>
            <button key={key} aria-pressed={view === key} onClick={() => setView(key)}>{views[key][0]}</button>)}
        </div>
        <a href="/predictions" className="btn btn--accent">Make a pick →</a>
      </div>
      <div className="festival__line">
        <p>{copy}</p>
        {data?.me && <p className="festival__highlight">Your rank {data.me.rank ? '#' + data.me.rank : '—'} · {data.me.points} pts</p>}
      </div>
      {error && <p role="alert">{error} <button className="btn btn--ghost" onClick={retry}>Retry</button></p>}
      {!data && !error && <p role="status">Loading rankings…</p>}
      {data && (data.entries.length ? <>
        <table className="ranking" aria-label={views[view][0]}>
          <thead><tr><th>Rank</th><th>{view === 'fans' ? 'Fan' : 'College'}</th>
            {view === 'colleges' && <th>Fans</th>}
            <th>Pts</th></tr></thead>
          <tbody>{data.entries.map((entry, i) => {
            const mine = ('isMe' in entry && entry.isMe) || ('isMine' in entry && entry.isMine)
            return (
              <tr key={i} data-rank={entry.rank} className={mine ? 'mine' : ''}>
                <td>{String(entry.rank).padStart(2, '0')}</td>
                <th scope="row">
                  {'displayName' in entry ? entry.displayName : entry.college}
                  {mine && <span> · {'isMe' in entry ? 'You' : 'Your college'}</span>}
                  {'displayName' in entry && <small>{entry.college}</small>}
                </th>
                {'fans' in entry && <td>{entry.fans}</td>}
                <td>{entry.points}</td>
              </tr>
            )
          })}</tbody>
        </table>
        <p className="mono">{data.total && data.total > data.entries.length ? 'Top 100 of ' + data.total + ' · ' : ''}
          Updated {new Date(data.updatedAt).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })} IST</p>
      </> : <p role="status">Rankings will appear once points are earned.</p>)}
    </section>
  )
}
