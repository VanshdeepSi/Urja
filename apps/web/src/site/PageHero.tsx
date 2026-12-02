// The inner pages' opening: photographic band, display title, and lede. Eager LCP media with explicit aspect dimensions.
import type { ReactNode } from 'react'
import { photo } from './data'

export function PageHero({ title, lede, photos, children }:
  { eyebrow?: string; title: string[]; lede?: ReactNode; photos: number[]; children?: ReactNode }) {
  return (
    <section className="ph">
      <div className="ph__media" aria-hidden="true">
        {photos.map((n, i) => (
          <img
            key={n}
            src={photo(n)}
            width={1600}
            height={1067}
            alt=""
            style={{ '--i': i } as React.CSSProperties}
            fetchPriority={i === 0 ? 'high' : undefined}
            decoding="async"
          />
        ))}
      </div>
      <div className="ph__in">
        <h1 className="ph__title">
          {title.map((l, i) => (
            <span key={l} className="ph__mask">
              <span style={{ '--i': i } as React.CSSProperties}>{l}</span>
            </span>
          ))}
        </h1>
        {lede && <p className="ph__lede">{lede}</p>}
        {children}
      </div>
    </section>
  )
}
