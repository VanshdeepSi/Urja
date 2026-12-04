// Site content for the inner pages. Sources: the URJA '26 site (urja.thapar.edu: sports, start times, Mid Match
// Madness, team, contact) and its gallery photos (public/gallery, resized). Nothing about URJA 2027 that is not
// known yet is stated as fact: dates, fees and the 2027 team are "to be announced".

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
  SPORTS_PAGE,
  { id: 'map', href: '/map', label: 'Campus Map' },
  { id: 'gallery', href: '/gallery', label: 'Gallery' },
  { id: 'faq', href: '/faq', label: 'FAQs' },
  { id: 'contact', href: '/contact', label: 'Contact' },
]
export const LOGIN: Page = { id: 'login', href: '/login', label: 'Log in' }
export const sportHref = (id: string) => `${SPORTS_PAGE.href}?sport=${encodeURIComponent(id)}`

const g = (n: number, size: 'sm' | 'lg' = 'lg') => `/gallery/urja26-${String(n).padStart(2, '0')}-${size}.webp`
export const photo = g

export type Kind = 'Team' | 'Individual' | 'Team & individual'
export interface Sport {
  id: string; name: string; time?: string; venue: string; kind: Kind; blurb: string; photo: number | null
  madness: { name: string; tagline: string }[]
}
/** The URJA 2027 lineup. Where present, times and venue details come from the URJA ’26 archive. */
export const SPORTS: readonly Sport[] = [
  { id: 'cricket', name: 'Cricket', time: '8:00 AM', venue: 'Cricket Field & Fete Area', kind: 'Team', photo: 3,
    blurb: 'Eleven a side on the 22 yards.',
    madness: [{ name: 'Bowl Out', tagline: 'Hit. Or miss out.' }] },
  { id: 'badminton', name: 'Badminton', time: '2:00 PM', venue: 'Indoor hall', kind: 'Team & individual', photo: 8,
    blurb: 'Singles and doubles in the indoor hall.',
    madness: [{ name: 'Target Rush', tagline: 'Precision matters.' }] },
  { id: 'volleyball', name: 'Volleyball', time: '10:00 AM', venue: 'Volleyball courts', kind: 'Team', photo: 16,
    blurb: 'Six a side across the net. Serve, dig, set, spike.',
    madness: [{ name: 'Service Challenge', tagline: 'Serve with intent.' }, { name: 'Spike Showdown', tagline: 'Power proves everything.' }] },
  { id: 'football', name: 'Football', time: '9:00 AM', venue: 'Synthetic Track + Football Ground', kind: 'Team', photo: 11,
    blurb: 'Day matches and floodlit nights.',
    madness: [{ name: 'Dizzy Kick', tagline: 'Balance decides.' }, { name: 'Hit the Target', tagline: 'Control > power.' }] },
  { id: 'athletics', name: 'Athletics', time: '7:00 AM', venue: 'Synthetic Track', kind: 'Individual', photo: 23,
    blurb: 'Track and field: sprints, relays, jumps and throws.', madness: [] },
  { id: 'basketball', name: 'Basketball', time: '9:00 AM', venue: 'Basketball courts', kind: 'Team', photo: 25,
    blurb: 'Five a side on the outdoor courts.',
    madness: [{ name: '3-Point Contest', tagline: 'Shoot to rule.' }, { name: 'King of the Court', tagline: 'Stay king. Or step aside.' }] },
  { id: 'shooting', name: 'Shooting', time: '11:30 AM', venue: 'OAT / COS', kind: 'Individual', photo: null,
    blurb: 'Targets at distance, scored to the ring.',
    madness: [{ name: 'Target Practice', tagline: 'Precision under pressure.' }] },
  { id: 'powerlifting', name: 'Powerlifting', venue: 'Venue to be announced', kind: 'Individual', photo: null,
    blurb: 'A strength competition across the squat, bench press and deadlift.', madness: [] },
  { id: 'table-tennis', name: 'Table Tennis', time: '3:00 PM', venue: 'OAT / COS', kind: 'Team & individual', photo: 27,
    blurb: 'Singles and doubles.',
    madness: [{ name: 'Four Shot Cup', tagline: 'Four shots. No mercy.' }] },
  { id: 'chess', name: 'Chess', venue: 'Venue to be announced', kind: 'Individual', photo: 18,
    blurb: 'Head-to-head games played on the chessboard.', madness: [] },
  { id: 'tennis', name: 'Tennis', time: '11:00 AM', venue: 'Tennis courts', kind: 'Team & individual', photo: null,
    blurb: 'Singles and doubles.',
    madness: [{ name: 'Hit the Target', tagline: 'Clean hits only.' }] },
]
/** Other festival highlights from the URJA ’26 archive. */
export const ALSO = [
  { id: 'nights', name: 'Fest nights', photo: 13, blurb: 'Music under the lights after the last whistle.' },
]

export interface Shot { n: number; sport: string; caption: string; tall: boolean }
export const GALLERY: readonly Shot[] = [
  { n: 24, sport: 'Basketball', caption: 'On the outdoor court', tall: false },
  { n: 25, sport: 'Basketball', caption: 'Driving toward the basket', tall: false },
  { n: 26, sport: 'Table Tennis', caption: 'Serving at the table', tall: false },
  { n: 27, sport: 'Table Tennis', caption: 'Returning the ball', tall: false },
  { n: 28, sport: 'Table Tennis', caption: 'Ready for the return', tall: false },
  { n: 29, sport: 'Opening Ceremony', caption: 'Guests at the opening ceremony', tall: false },
  { n: 30, sport: 'Opening Ceremony', caption: 'Balloons at the opening ceremony', tall: false },
  { n: 31, sport: 'Opening Ceremony', caption: 'Gathered for the opening ceremony', tall: false },
  { n: 32, sport: 'Closing Ceremony', caption: 'The crowd at the closing ceremony', tall: false },
  { n: 33, sport: 'Closing Ceremony', caption: 'Teams at the awards ceremony', tall: false },
  { n: 34, sport: 'Closing Ceremony', caption: 'A team celebrates with its trophy', tall: false },
  { n: 1, sport: 'Cricket', caption: 'The team walks out', tall: false },
  { n: 3, sport: 'Cricket', caption: 'Stumps in the morning sun', tall: false },
  { n: 2, sport: 'Cricket', caption: 'At the crease', tall: true },
  { n: 9, sport: 'Cricket', caption: 'Waiting on the delivery', tall: false },
  { n: 8, sport: 'Badminton', caption: 'Doubles in the hall', tall: false },
  { n: 4, sport: 'Badminton', caption: 'Ready position', tall: true },
  { n: 6, sport: 'Badminton', caption: 'The follow-through', tall: true },
  { n: 10, sport: 'Football', caption: 'Floodlit counter-attack', tall: false },
  { n: 11, sport: 'Football', caption: 'Corner kick, night match', tall: false },
  { n: 12, sport: 'Football', caption: 'The huddle', tall: false },
  { n: 15, sport: 'Volleyball', caption: 'Block at the net', tall: false },
  { n: 16, sport: 'Volleyball', caption: 'Spike', tall: true },
  { n: 17, sport: 'Chess', caption: 'Opening moves', tall: false },
  { n: 18, sport: 'Chess', caption: 'Deep in thought', tall: false },
  { n: 19, sport: 'Chess', caption: 'Endgame', tall: false },
  { n: 20, sport: 'Basketball', caption: 'Free throw', tall: true },
  { n: 21, sport: 'Basketball', caption: 'On the court', tall: true },
  { n: 22, sport: 'Athletics', caption: 'On the track', tall: true },
  { n: 23, sport: 'Athletics', caption: 'Long jump', tall: true },
  { n: 13, sport: 'Fest nights', caption: 'Concert night', tall: true },
  { n: 14, sport: 'Fest nights', caption: 'Under the lights', tall: true },
]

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
  { q: 'Who do I contact?', a: 'The URJA 2027 email and phone will be published here with the announcement. Until then, use the contact page.' },
]
