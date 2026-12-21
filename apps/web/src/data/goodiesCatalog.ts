export type MerchCategory = 'apparel' | 'gear' | 'accessories'
export type MerchVariant = 'hoodie' | 'jersey' | 'tee' | 'bottle' | 'cap' | 'tote' | 'wristband'

export interface CatalogItem {
  id: string
  name: string
  category: MerchCategory
  cost: number
  stockLeft: number
  stockTotal: number
  sizes?: readonly string[]
  spec: string
  blurb: string
  variant: MerchVariant
  passCode: string
  featured?: boolean
  needsStamps?: number
  mine?: 'reserved' | 'collected' | null
  fromApi?: boolean
}

export const DEMO_STARTING_BALANCE = 1200
export const DEMO_STORAGE_KEY = 'urja27.goodies.preview.v1'

export interface DemoWalletState {
  balance: number
  reservations: Record<string, { size?: string; passCode: string; cost: number }>
}

export const FLAGSHIP_DROP: CatalogItem = {
  id: 'varsity-hoodie',
  name: 'Heavyweight Varsity Hoodie',
  category: 'apparel',
  cost: 900,
  stockLeft: 14,
  stockTotal: 50,
  sizes: ['S', 'M', 'L', 'XL'],
  spec: '420 GSM brushed fleece · Embroidered TIET crest & URJA ’27 spine print',
  blurb: '420 GSM brushed fleece · Embroidered TIET crest & URJA ’27 spine print',
  variant: 'hoodie',
  passCode: 'URJ-401',
  featured: true,
}

export const CATALOG_ITEMS: readonly CatalogItem[] = [
  {
    id: 'arena-jersey',
    name: "URJA '27 Arena Jersey",
    category: 'apparel',
    cost: 550,
    stockLeft: 32,
    stockTotal: 100,
    sizes: ['S', 'M', 'L', 'XL'],
    spec: 'S–XL',
    blurb: 'Breathable mesh match jersey with diagonal amber stripe.',
    variant: 'jersey',
    passCode: 'URJ-214',
  },
  {
    id: 'official-fest-tee',
    name: 'Official Fest Tee',
    category: 'apparel',
    cost: 400,
    stockLeft: 48,
    stockTotal: 120,
    sizes: ['S', 'M', 'L', 'XL'],
    spec: 'S–XL',
    blurb: '240 GSM oversized cotton tee with back era typography.',
    variant: 'tee',
    passCode: 'URJ-308',
  },
  {
    id: 'matte-sipper',
    name: 'Matte Insulated Sipper',
    category: 'gear',
    cost: 350,
    stockLeft: 26,
    stockTotal: 80,
    spec: '750 ML',
    blurb: 'Powder-coated obsidian stainless steel bottle with laser-etched URJA mark.',
    variant: 'bottle',
    passCode: 'URJ-512',
  },
  {
    id: 'field-cap',
    name: 'Embroidered Field Cap',
    category: 'apparel',
    cost: 300,
    stockLeft: 19,
    stockTotal: 60,
    spec: 'ONE SIZE',
    blurb: '6-panel washed canvas cap with raised terracotta U27 stitch.',
    variant: 'cap',
    passCode: 'URJ-619',
  },
  {
    id: 'athlete-tote',
    name: 'Heavy Canvas Athlete Tote',
    category: 'gear',
    cost: 250,
    stockLeft: 41,
    stockTotal: 100,
    spec: 'ONE SIZE',
    blurb: '16 oz structured cotton carryall built for court gear & laptops.',
    variant: 'tote',
    passCode: 'URJ-705',
  },
  {
    id: 'wristband-pack',
    name: 'Wristband & Lanyard Pack',
    category: 'accessories',
    cost: 150,
    stockLeft: 64,
    stockTotal: 150,
    spec: 'ONE SIZE',
    blurb: 'Woven jacquard fest wristband + matte lanyard for arena entry.',
    variant: 'wristband',
    passCode: 'URJ-822',
  },
] as const

export const ALL_DEFAULT_DROPS: readonly CatalogItem[] = [FLAGSHIP_DROP, ...CATALOG_ITEMS]

export function loadDemoWallet(): DemoWalletState {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY)
    if (!raw) return { balance: DEMO_STARTING_BALANCE, reservations: {} }
    const parsed = JSON.parse(raw) as Partial<DemoWalletState>
    if (typeof parsed.balance !== 'number' || !parsed.reservations || typeof parsed.reservations !== 'object') {
      return { balance: DEMO_STARTING_BALANCE, reservations: {} }
    }
    return { balance: parsed.balance, reservations: parsed.reservations }
  } catch {
    return { balance: DEMO_STARTING_BALANCE, reservations: {} }
  }
}

export function saveDemoWallet(state: DemoWalletState) {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // ignore storage quota errors in private browsing
  }
}

export function inferCategory(icon: string, name: string): MerchCategory {
  const s = `${icon} ${name}`.toLowerCase()
  if (/bottle|sipper|tote|bag|flask/.test(s)) return 'gear'
  if (/wrist|lanyard|sticker|badge|band|pin|key/.test(s)) return 'accessories'
  return 'apparel'
}

export function inferVariant(icon: string, name: string): MerchVariant {
  const s = `${icon} ${name}`.toLowerCase()
  if (/hoodie/.test(s)) return 'hoodie'
  if (/jersey/.test(s)) return 'jersey'
  if (/tee|shirt/.test(s)) return 'tee'
  if (/bottle|sipper|flask/.test(s)) return 'bottle'
  if (/cap|hat/.test(s)) return 'cap'
  if (/tote|bag/.test(s)) return 'tote'
  return 'wristband'
}
