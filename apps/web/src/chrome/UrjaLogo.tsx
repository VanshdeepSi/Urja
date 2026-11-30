// Approved Concept 1 URJA Logo component with animated terracotta-to-gold arrow sweeping across letterforms.
import { useState } from 'react'

export interface UrjaLogoProps {
  /** 'animated' splits letters + arrow so the arrow shoots across URJA; 'full' renders the composite PNG; 'dark' renders dark-ink letters for light paper. */
  mode?: 'animated' | 'full' | 'dark' | 'nav'
  className?: string
  alt?: string
  replayKey?: number
  lazy?: boolean
}

export function UrjaLogo({ mode = 'full', className = '', alt = 'URJA 2027', replayKey = 0, lazy = false }: UrjaLogoProps) {
  const [bump, setBump] = useState(0)

  if (mode === 'nav') {
    return (
      <img
        className={className}
        src="/images/urja-logo-nav.png"
        width={199}
        height={80}
        alt={alt}
        loading={lazy ? 'lazy' : undefined}
        decoding="async"
      />
    )
  }

  if (mode === 'dark') {
    return (
      <img
        className={className}
        src="/images/urja-logo-dark.png"
        width={520}
        height={210}
        alt={alt}
        loading={lazy ? 'lazy' : undefined}
        decoding="async"
      />
    )
  }

  if (mode === 'full') {
    return (
      <img
        className={className}
        src="/images/urja-logo.png"
        width={520}
        height={210}
        alt={alt}
        loading={lazy ? 'lazy' : undefined}
        decoding="async"
      />
    )
  }

  return (
    <span
      className={'ulogo is-anim is-interactive ' + className}
      onMouseEnter={() => setBump(k => k + 1)}
    >
      <img
        className="ulogo__letters"
        src="/images/urja-logo-letters.png"
        width={520}
        height={210}
        alt={alt}
        decoding="async"
      />
      <img
        key={`${replayKey}-${bump}`}
        className="ulogo__arrow"
        src="/images/urja-logo-arrow.png"
        width={520}
        height={210}
        alt=""
        aria-hidden="true"
        decoding="async"
      />
    </span>
  )
}
