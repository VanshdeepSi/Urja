// Site content for the inner pages. Sources: the URJA '26 site (urja.thapar.edu: sports, start times, Mid Match
// Madness, team, contact) and its gallery photos (public/gallery, resized). Nothing about URJA 2027 that is not
// known yet is stated as fact: dates, fees and the 2027 team are "to be announced".

import { DRIVE_GALLERY, DRIVE_VIDEOS, type GalleryPhoto, type GalleryVideo } from '../data/galleryMedia'

export const FEST = {
  name: 'URJA',
  year: 2027,
  edition: 'URJA 2027',
  tagline: 'The Evolution of Indian Sports',
  host: 'Thapar Institute of Engineering & Technology',
  city: 'Patiala, Punjab',
  dates: 'Dates to be announced',
  // Contact details are masked until the URJA 2027 team publishes its own.
  email: 'urja•••••@thapar.edu',
  phone: '+91 ••••• •••••',
  phoneHref: '',
  contactLive: false,
  previous: "URJA '26 · Where Legends Are Born",
} as const

export interface Page { id: string; href: string; label: string }
export const LIVE_HUB: Page = { id: 'live', href: '/live', label: 'Live Hub' }
export const SPORTS_PAGE: Page = { id: 'sports', href: '/sports', label: 'Sports' }
export const NAV: readonly Page[] = [
  { id: 'home', href: '/', label: 'Home' },
  LIVE_HUB,
  { id: 'leaderboard', href: '/leaderboard', label: 'Leaderboard' },
  { id: 'move', href: '/move', label: 'Move' },
  { id: 'goodies', href: '/goodies', label: 'Goodies' },
  SPORTS_PAGE,
  { id: 'gallery', href: '/gallery', label: 'Gallery' },
  { id: 'contact', href: '/contact', label: 'Contact & FAQs' },
]
export const LOGIN: Page = { id: 'login', href: '/login', label: 'Log in' }
export const sportHref = (id: string) => `${SPORTS_PAGE.href}?sport=${encodeURIComponent(id)}`

const sportPhotos: Record<number, Pick<GalleryPhoto,'sm'|'lg'|'width'|'height'|'smWidth'|'smHeight'>> = {
  [-1]: { sm:'/gallery/shooting.jpg', lg:'/gallery/shooting.jpg', width:1500, height:741, smWidth:1500, smHeight:741 },
  [-2]: { sm:'/gallery/bench-press.webp', lg:'/gallery/bench-press.webp', width:960, height:540, smWidth:960, smHeight:540 },
}
export const photoMeta = (n: number) => sportPhotos[n] ?? DRIVE_GALLERY.find(item => item.id === n) ?? DRIVE_GALLERY[0]
export const photo = (n: number, size: 'sm' | 'lg' = 'lg') => {
  const m = photoMeta(n)
  return size === 'sm' ? m.sm : m.lg
}

export type Kind = 'Team' | 'Individual' | 'Team & individual'
export interface Sport {
  id: string; name: string; time?: string; venue: string; kind: Kind; blurb: string; photo: number | null
  madness: { name: string; tagline: string }[]
}
/** The URJA 2027 lineup. Where present, times and venue details come from the URJA ’26 archive. */
export const SPORTS: readonly Sport[] = [
  { id: 'cricket', name: 'Cricket', time: '8:00 AM', venue: 'Cricket Field & Fete Area', kind: 'Team', photo: 11,
    blurb: 'Eleven a side on the 22 yards.',
    madness: [{ name: 'Bowl Out', tagline: 'Hit. Or miss out.' }] },
  { id: 'badminton', name: 'Badminton', time: '2:00 PM', venue: 'Indoor hall', kind: 'Team & individual', photo: 29,
    blurb: 'Singles and doubles in the indoor hall.',
    madness: [{ name: 'Target Rush', tagline: 'Precision matters.' }] },
  { id: 'volleyball', name: 'Volleyball', time: '10:00 AM', venue: 'Volleyball courts', kind: 'Team', photo: 20,
    blurb: 'Six a side across the net. Serve, dig, set, spike.',
    madness: [{ name: 'Service Challenge', tagline: 'Serve with intent.' }, { name: 'Spike Showdown', tagline: 'Power proves everything.' }] },
  { id: 'football', name: 'Football', time: '9:00 AM', venue: 'Synthetic Track + Football Ground', kind: 'Team', photo: 10,
    blurb: 'Day matches and floodlit nights.',
    madness: [{ name: 'Dizzy Kick', tagline: 'Balance decides.' }, { name: 'Hit the Target', tagline: 'Control > power.' }] },
  { id: 'athletics', name: 'Athletics', time: '7:00 AM', venue: 'Synthetic Track', kind: 'Individual', photo: 30,
    blurb: 'Track and field: sprints, relays, jumps and throws.', madness: [] },
  { id: 'basketball', name: 'Basketball', time: '9:00 AM', venue: 'Basketball courts', kind: 'Team', photo: 5,
    blurb: 'Five a side on the outdoor courts.',
    madness: [{ name: '3-Point Contest', tagline: 'Shoot to rule.' }, { name: 'King of the Court', tagline: 'Stay king. Or step aside.' }] },
  { id: 'shooting', name: 'Shooting', time: '11:30 AM', venue: 'OAT / COS', kind: 'Individual', photo: -1,
    blurb: 'Targets at distance, scored to the ring.',
    madness: [{ name: 'Target Practice', tagline: 'Precision under pressure.' }] },
  { id: 'powerlifting', name: 'Powerlifting', venue: 'Venue to be announced', kind: 'Individual', photo: -2,
    blurb: 'A strength competition across the squat, bench press and deadlift.', madness: [] },
  { id: 'table-tennis', name: 'Table Tennis', time: '3:00 PM', venue: 'OAT / COS', kind: 'Team & individual', photo: 31,
    blurb: 'Singles and doubles.',
    madness: [{ name: 'Four Shot Cup', tagline: 'Four shots. No mercy.' }] },
  { id: 'chess', name: 'Chess', venue: 'Venue to be announced', kind: 'Individual', photo: 24,
    blurb: 'Head-to-head games played on the chessboard.', madness: [] },
  { id: 'tennis', name: 'Tennis', time: '11:00 AM', venue: 'Tennis courts', kind: 'Team & individual', photo: 3,
    blurb: 'Singles and doubles.',
    madness: [{ name: 'Hit the Target', tagline: 'Clean hits only.' }] },
]
/** Other festival highlights from the URJA ’26 archive. */
export const ALSO = [
  { id: 'nights', name: 'Fest nights', photo: 38, blurb: 'Music under the lights after the last whistle.' },
]

export interface Shot {
  n: number; mediaId: string; sport: string; caption: string; tall: boolean
  width: number; height: number; smWidth: number; smHeight: number
}
export const GALLERY: readonly Shot[] = DRIVE_GALLERY.map(p => ({
  n: p.id,
  mediaId: p.mediaId,
  sport: p.category,
  caption: p.caption,
  tall: p.tall,
  width: p.width,
  height: p.height,
  smWidth: p.smWidth,
  smHeight: p.smHeight,
}))
export const HIGHLIGHT_VIDEOS: readonly GalleryVideo[] = DRIVE_VIDEOS

export const FAQS: { q: string; a: string }[] = [
  { q: 'What is URJA?', a: 'URJA is the annual sports festival of Thapar Institute of Engineering & Technology, Patiala. The 2027 edition is themed The Evolution of Indian Sports.' },
  { q: 'When is URJA 2027?', a: 'The dates are yet to be announced. Check back on this site for the announcement.' },
  { q: 'Where does it take place?', a: 'On the Thapar Institute campus in Patiala, Punjab, across its grounds, courts, track and indoor halls.' },
  { q: 'Which sports are there?', a: `URJA 2027 features ${SPORTS.slice(0, -1).map(s => s.name).join(', ')} and ${SPORTS[SPORTS.length - 1].name}. The schedule is to be announced.` },
  { q: 'What is Mid Match Madness?', a: 'Quick skill challenges held between matches: Bowl Out, 3-Point Contest, Dizzy Kick, Spike Showdown, Four Shot Cup and more. Anyone at the venue can have a go.' },
  { q: 'Can students from other colleges take part?', a: 'URJA has welcomed outside participants. Eligibility, fees and required documents for URJA 2027 are to be announced.' },
  { q: 'How can I take part?', a: 'Participation details for URJA 2027 are to be announced. Contact the organisers with questions about taking part.' },
  { q: 'Is accommodation or food provided?', a: 'Arrangements for outside participants are to be announced. At URJA ’26, food and stay timings for outside participants were shared in advance, so check the notice before you travel.' },
  { q: 'How do I reach Thapar Institute?', a: 'Patiala is connected by road and rail, and the campus is in the city. Travel to the venue is arranged by participants themselves.' },
  { q: 'Who do I contact?', a: 'The URJA 2027 email and phone will be published here with the announcement.' },
]
