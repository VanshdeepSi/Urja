export const activities = ['Cycling', 'Running', 'Walking'] as const
export type Activity = typeof activities[number]
export type Log = {
  name: string; dept: string; type: Activity; km: number; minutes: number
  steps: number; date: string; source: string; track?: string
}
export const storageKey = 'urja27.move.v1'
export function readLogs(): Log[] {
  try {
    const rows = JSON.parse(localStorage.getItem(storageKey) || '[]')
    return Array.isArray(rows) ? rows : []
  } catch { return [] }
}
export function day(time = Date.now()) {
  return new Date(time + 330 * 60000).toISOString().slice(0, 10)
}
type Point = { lat: number; lon: number; time: number }
function haversine(a: Point, b: Point) {
  const rad = Math.PI / 180
  const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lon - a.lon) * rad / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)))
}

export async function importTrack(file: File) {
  if (file.size > 25 * 1024 ** 2) throw Error('Choose a track under 25 MB.')
  const xml = new DOMParser().parseFromString(await file.text(), 'application/xml')
  const root = xml.documentElement
  const gpx = root.localName === 'gpx'
  if (!gpx && root.localName !== 'TrainingCenterDatabase') throw Error('Choose a valid GPX or TCX export.')
  const all = (el: Element, name: string) => Array.from(el.getElementsByTagNameNS('*', name))
  const field = (el: Element, name: string) => all(el, name)[0]?.textContent?.trim()
  const coord = (v?: string | null) => v?.trim() ? Number(v) : NaN
  let km = 0, seconds = 0, first = NaN
  const segments = all(root, gpx ? 'trkseg' : 'Track')
  for (const segment of segments.length ? segments : [root]) {
    let prev: Point | undefined
    let start = NaN, end = NaN
    for (const node of all(segment, gpx ? 'trkpt' : 'Trackpoint')) {
      const lat = coord(gpx ? node.getAttribute('lat') : field(node, 'LatitudeDegrees'))
      const lon = coord(gpx ? node.getAttribute('lon') : field(node, 'LongitudeDegrees'))
      const time = Date.parse(field(node, gpx ? 'time' : 'Time') || '')
      if (Number.isFinite(time)) {
        if (!Number.isFinite(first)) first = time
        if (!Number.isFinite(start)) start = time
        end = time
      }
      if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) continue
      const p = { lat, lon, time }
      if (prev) km += haversine(prev, p)
      prev = p
    }
    if (end > start) seconds += (end - start) / 1000
  }
  const laps = all(root, 'Lap')
  const sum = (key: string) => laps.reduce((n, lap) => n + Number(field(lap, key) || 0), 0)
  if (!km) km = sum('DistanceMeters') / 1000
  if (!seconds) seconds = sum('TotalTimeSeconds')
  if (!(km > 0 && seconds > 0 && Number.isFinite(km + seconds)))
    throw Error('This track needs distance and elapsed time. Try a timed export or Quick log.')
  const speed = km * 3600 / seconds
  const hint = [all(root, 'Activity')[0]?.getAttribute('Sport'), field(root, 'type'), field(root, 'name'), file.name].join(' ')
  const type: Activity = /cycl|bik|ride/i.test(hint) ? 'Cycling' : /walk|hik/i.test(hint) ? 'Walking'
    : /run|jog/i.test(hint) ? 'Running' : speed > 15 ? 'Cycling' : speed > 7 ? 'Running' : 'Walking'
  const date = day(Number.isFinite(first) ? first : Date.parse(laps[0]?.getAttribute('StartTime') || '') || Date.now())
  return { km, minutes: seconds / 60, type, date, source: gpx ? 'GPX' : 'TCX',
    track: [first, seconds, km.toFixed(5)].join('-'), speed, pace: 60 / speed }
}

export function connectStrava(client: string) {
  const state = crypto.randomUUID()
  sessionStorage.setItem('move.state', state)
  const params = new URLSearchParams({ client_id: client, redirect_uri: location.origin + '/move',
    response_type: 'code', scope: 'activity:read', state })
  location.assign('https://www.strava.com/oauth/authorize?' + params)
}

