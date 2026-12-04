// Official DAASTAN-E URJA'27 crest logo component.
import { useState } from 'react'

export interface UrjaLogoProps {
  /** 'animated' adds subtle hover/entrance polish; 'full' | 'dark' | 'nav' render the transparent WebP crest. */
  mode?: 'animated' | 'full' | 'dark' | 'nav'
  className?: string
  alt?: string
  replayKey?: number
  lazy?: boolean
}

const SRC = '/images/urja27-official-logo.png'

export function UrjaLogo({ mode = 'full', className = '', alt = "DAASTAN-E URJA'27", replayKey = 0, lazy = false }: UrjaLogoProps) {
  const [bump, setBump] = useState(0)

  if (mode === 'animated') {
    return (
      <span
        key={`${replayKey}-${bump}`}
        className={'ulogo is-anim is-interactive ' + className}
        onMouseEnter={() => setBump(k => k + 1)}
      >
        <img
          className="ulogo__crest"
          src={SRC}
          width={1024}
          height={576}
          alt={alt}
          decoding="async"
        />
      </span>
    )
  }

  return (
    <img
      className={className}
      src={SRC}
      width={1024}
      height={576}
      alt={alt}
      loading={lazy ? 'lazy' : undefined}
      decoding="async"
    />
  )
}
