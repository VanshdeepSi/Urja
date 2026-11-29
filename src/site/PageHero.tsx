// The inner pages' opening: a photographic band (one or more fest photos, slow Ken Burns drift), an eyebrow,
// a display title (lines rise in on load) and a lede. Reduced motion: no drift, no rise.
import type { ReactNode } from 'react'
import { photo } from './data'

export function PageHero({ title, lede, photos, children }:
  { eyebrow?: string; title: string[]; lede?: ReactNode; photos: number[]; children?: ReactNode }) {
  return (
    <section className="ph">
      <div className="ph__media" aria-hidden="true">
        {photos.map((n, i) => <img key={n} src={photo(n)} alt="" style={{ '--i': i } as React.CSSProperties} decoding="async" />)}
      </div>
      <div className="ph__in">
        <h1 className="ph__title">{title.map((l, i) => <span key={l} className="ph__mask"><span style={{ '--i': i } as React.CSSProperties}>{l}</span></span>)}</h1>
        {lede && <p className="ph__lede">{lede}</p>}
        {children}
      </div>
    </section>
  )
}
