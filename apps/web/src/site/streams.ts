export function streamSource(value: string | null, previewOrigin?: string) {
  // The development seed uses this placeholder for a match without a broadcast.
  if (!value || value === 'https://example.com/stream') return null
  let url: URL
  try { url = new URL(value, previewOrigin) } catch { return null }
  const localPreview = url.protocol === 'http:' && url.origin === previewOrigin
  if ((!localPreview && url.protocol !== 'https:') || url.username || url.password) return null

  const [route, segment] = url.pathname.split('/').filter(Boolean)
  const videoId = url.hostname === 'youtu.be' ? route
    : ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'www.youtube-nocookie.com', 'youtube-nocookie.com'].includes(url.hostname)
      ? route === 'watch' ? url.searchParams.get('v') : ['live', 'embed', 'shorts'].includes(route) ? segment : null
      : null
  if (videoId && /^[\w-]{11}$/.test(videoId)) {
    return { url: url.href, player: 'youtube', embed: `https://www.youtube-nocookie.com/embed/${videoId}` } as const
  }
  if (/\.m3u8$/i.test(url.pathname)) return { url: url.href, player: 'hls' } as const
  if (/\.(mp4|webm)$/i.test(url.pathname)) return { url: url.href, player: 'video' } as const
  return { url: url.href, player: 'external' } as const
}

export type StreamSource = NonNullable<ReturnType<typeof streamSource>>
