import { createContext } from 'react'
import { useFeed } from './feed'
import { streamSource } from './streams'

export type Category = 'live' | 'scheduled' | 'final'
export type Fixture = {
  id: string
  sportId: string
  stage: string
  venue: string
  startsAt: string
  status: Category | 'cancelled'
  home: string | null
  away: string | null
  homeScore: number
  awayScore: number
  predictable: boolean
  streamUrl: string | null
  updatedAt: string
}
export type Sport = { id: string; name: string; venue: string }
export const displayDate = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })
export const matchHref = (id: string) => '/live?match=' + encodeURIComponent(id)
export const matchTitle = (f: Fixture, sport: string) => f.home && f.away ? f.home + ' vs ' + f.away : sport + ' · ' + f.stage
export const pickable = (f: Fixture) => f.predictable && f.status === 'scheduled' && Boolean(f.home && f.away) && Date.parse(f.startsAt) > Date.now()
export const sportLabel = (id: string) => id.replaceAll('-', ' ').replace(/\b\w/g, c => c.toUpperCase())

export function useFixtures() {
  const { data: fixtures, error, retry, refreshing } = useFeed<Fixture[]>('fixtures?include=cancelled', undefined, 10_000)
  const live = fixtures?.filter(f => f.status === 'live')
  const featured = live?.find(f => f.home && f.away && streamSource(f.streamUrl)) ?? live?.find(f => f.home && f.away) ?? live?.[0]
  return { fixtures, stale: Boolean(error), retry, refreshing, featured }
}

export const HomeFixtures = createContext<ReturnType<typeof useFixtures>>({
  fixtures: undefined, stale: false, retry: () => {}, refreshing: false, featured: undefined,
})
