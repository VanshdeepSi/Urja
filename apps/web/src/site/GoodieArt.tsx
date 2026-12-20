export type Item = {
  id: string; name: string; icon: string; blurb: string | null; cost: number; stockLeft: number
  needsStamps: number; sample: boolean; mine: 'reserved' | 'collected' | null
}
export type Shop = { items: Item[]; balance: number | null; stamps: number | null }

const photos = new Map([
  ['wristband', 'Orange wristband with a white URJA ’27 logo'],
  ['stickers', 'Sticker sheet with URJA logos and all four era names'],
  ['cap', 'Natural canvas cap with an embroidered URJA logo'],
  ['bottle', 'White steel bottle with a vertical URJA logo'],
  ['tee', 'Back of a black T-shirt with the URJA elephant crest and four era badges'],
  ['tote', 'Natural canvas tote printed with the URJA elephant crest'],
])

export function GoodieArt({ icon }: { icon: string }) {
  const alt = photos.get(icon)
  if (!alt) return (
    <svg className="gift-art" viewBox="0 0 160 128" fill="none" stroke="currentColor" strokeWidth="3"
      strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <path d="M42 50h76v51H42ZM36 37h88v13H36ZM80 37v64M80 37Q42 9 57 34ZM80 37q38-28 23-3Z" />
    </svg>
  )

  const src = '/images/goodies/' + icon
  return (
    <img className="gift-art" alt={alt} width={1100} height={880} loading="lazy" decoding="async"
      src={src + '-480.webp'} srcSet={`${src}-480.webp 480w, ${src}-1100.webp 1100w`}
      sizes="auto, (max-width: 620px) 100vw, (max-width: 960px) 50vw, 420px" />
  )
}
