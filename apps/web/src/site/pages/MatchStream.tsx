import { useEffect, useRef, useState } from 'react'
import type { StreamSource } from '../streams'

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
          <iframe src={source.embed} title={title} referrerPolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
        ) : (
          <Video key={source.url} url={source.url} title={title} hls={source.player === 'hls'} />
        )}
        <p className="lh-stream__empty">The inline player couldn’t load.</p>
      </div>
    </div>
  )
}
