import { useEffect, useRef, useState } from 'react'

export function streamSource(value: string | null) {
  if (!value) return null
  let url: URL
  try { url = new URL(value, import.meta.env.DEV ? location.origin : undefined) } catch { return null }
  const localPreview = import.meta.env.DEV && url.protocol === 'http:' && url.origin === location.origin
  if ((!localPreview && url.protocol !== 'https:') || url.username || url.password) return null

  const [route, segment] = url.pathname.split('/').filter(Boolean)
  const videoId = url.hostname === 'youtu.be' ? route
    : ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'www.youtube-nocookie.com'].includes(url.hostname)
      ? route === 'watch' ? url.searchParams.get('v') : ['live', 'embed'].includes(route) ? segment : null
      : null
  if (videoId && /^[\w-]{11}$/.test(videoId)) {
    return { url: url.href, player: 'youtube', embed: `https://www.youtube-nocookie.com/embed/${videoId}` } as const
  }
  if (/\.m3u8$/i.test(url.pathname)) return { url: url.href, player: 'hls' } as const
  if (/\.(mp4|webm)$/i.test(url.pathname)) return { url: url.href, player: 'video' } as const
  return { url: url.href, player: 'external' } as const
}

export type StreamSource = NonNullable<ReturnType<typeof streamSource>>

function Video({ url, title, hls }: { url: string; title: string; hls: boolean }) {
  const video = useRef<HTMLVideoElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const el = video.current
    if (!hls || !el) return
    if (el.canPlayType('application/vnd.apple.mpegurl')) {
      el.src = url
      return
    }

    let active = true
    let teardown: (() => void) | undefined
    import('hls.js').then(({ default: Hls }) => {
      if (!active) return
      if (!Hls.isSupported()) { setFailed(true); return }
      const player = new Hls()
      teardown = () => player.destroy()
      player.on(Hls.Events.ERROR, (_event, data) => { if (data.fatal) setFailed(true) })
      player.loadSource(url)
      player.attachMedia(el)
    }).catch(() => { if (active) setFailed(true) })
    return () => { active = false; teardown?.() }
  }, [hls, url])

  return <video ref={video} src={hls ? undefined : url} controls playsInline preload="metadata" aria-label={title}
    hidden={failed} onError={() => setFailed(true)} />
}

export function MatchStream({ source, title }: { source: Exclude<StreamSource, { player: 'external' }>; title: string }) {
  return (
    <div className="lh-stream">
      <div className="lh-stream__frame">
        {source.player === 'youtube' ? (
          <iframe src={source.embed} title={title} allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
        ) : (
          <Video key={source.url} url={source.url} title={title} hls={source.player === 'hls'} />
        )}
        <p className="lh-stream__empty">The inline player couldn’t load.</p>
      </div>
    </div>
  )
}
