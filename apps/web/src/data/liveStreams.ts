export interface LiveStreamChannel {
  id: string
  sportId: string | null
  channel: string
  shortLabel: string
  label: string
  venue: string
  title: string
  videoId: string
  watchUrl: string
  isArchive?: boolean
}

export const LIVE_STREAMS: readonly LiveStreamChannel[] = [
  {
    id: 'kabaddi',
    sportId: 'kabaddi',
    channel: 'CH 01',
    shortLabel: 'KABADDI',
    label: 'INDOOR COURT',
    venue: 'Indoor court',
    title: 'Raiders vs Bulls · Kabaddi Group Round',
    videoId: 'uvSrMQT5mUg',
    watchUrl: 'https://www.youtube.com/watch?v=uvSrMQT5mUg',
  },
  {
    id: 'football',
    sportId: 'football',
    channel: 'CH 02',
    shortLabel: 'FOOTBALL',
    label: 'MAIN GROUND',
    venue: 'Synthetic Track + Football Ground',
    title: 'Thapar vs TU B · Football Live Feed',
    videoId: 'KBF2SATKHoA',
    watchUrl: 'https://www.youtube.com/watch?v=KBF2SATKHoA',
  },
  {
    id: 'hockey',
    sportId: 'hockey',
    channel: 'CH 03',
    shortLabel: 'HOCKEY',
    label: 'HOCKEY TURF',
    venue: 'Main ground',
    title: 'Falcons vs TIET · Hockey Live Feed',
    videoId: '9Hli7sRTb30',
    watchUrl: 'https://www.youtube.com/watch?v=9Hli7sRTb30',
  },
  {
    id: 'urja-showcase',
    sportId: null,
    channel: 'CH 04',
    shortLabel: 'URJA REEL',
    label: 'URJA ARCHIVE',
    venue: 'Thapar Institute, Patiala',
    title: 'Thapar University · URJA Official Broadcast Preview',
    videoId: 'azRcQD6otfw',
    watchUrl: 'https://www.youtube.com/watch?v=azRcQD6otfw',
    isArchive: true,
  },
] as const

export const ARCHIVE_STREAM: LiveStreamChannel =
  LIVE_STREAMS.find(s => s.isArchive) ?? LIVE_STREAMS[LIVE_STREAMS.length - 1]

export function streamForSport(sportId: string): LiveStreamChannel {
  return LIVE_STREAMS.find(s => s.sportId === sportId) ?? ARCHIVE_STREAM
}

export function youtubeEmbedUrl(videoId: string): string {
  return `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1&playsinline=1&color=white`
}
