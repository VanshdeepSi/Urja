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
export const NAV: readonly Page[] = [
  { id: 'home', href: '/', label: 'Home' },
  { id: 'events', href: '/events', label: 'Events' },
  { id: 'map', href: '/map', label: 'Campus Map' },
  { id: 'gallery', href: '/gallery', label: 'Gallery' },
  { id: 'team', href: '/team', label: 'Team' },
  { id: 'faq', href: '/faq', label: 'FAQs' },
  { id: 'contact', href: '/contact', label: 'Contact' },
]
export const REGISTER: Page = { id: 'register', href: '/register', label: 'Register' }

const g = (n: number, size: 'sm' | 'lg' = 'lg') => `/gallery/urja26-${String(n).padStart(2, '0')}-${size}.webp`
export const photo = g

export type Kind = 'Team' | 'Individual' | 'Team & individual'
export interface Sport {
  id: string; name: string; time: string; venue: string; kind: Kind; blurb: string; photo: number | null
  madness: { name: string; tagline: string }[]
}
/** The nine URJA '26 sports with their URJA '26 start times (2027 timings to be announced). Venues are on-campus
 *  facilities described generically. */
export const SPORTS: readonly Sport[] = [
  { id: 'athletics', name: 'Athletics', time: '7:00 AM', venue: 'Athletics track', kind: 'Individual', photo: 23,
    blurb: 'Track and field: sprints, relays, jumps and throws. Speed, strength and endurance, measured to the hundredth.', madness: [] },
  { id: 'cricket', name: 'Cricket', time: '8:00 AM', venue: 'Cricket ground', kind: 'Team', photo: 3,
    blurb: 'Eleven a side on the 22 yards. Bat, ball and the longest afternoons of the fest.',
    madness: [{ name: 'Bowl Out', tagline: 'Hit. Or miss out.' }] },
  { id: 'basketball', name: 'Basketball', time: '9:00 AM', venue: 'Basketball courts', kind: 'Team', photo: 20,
    blurb: 'Fast breaks, full-court pressure and buzzer-beaters on the outdoor courts.',
    madness: [{ name: '3-Point Contest', tagline: 'Shoot to rule.' }, { name: 'King of the Court', tagline: 'Stay king. Or step aside.' }] },
  { id: 'football', name: 'Football', time: '9:00 AM', venue: 'Football ground', kind: 'Team', photo: 11,
    blurb: 'Day matches and floodlit nights. Ninety minutes, one ball, everything on the line.',
    madness: [{ name: 'Dizzy Kick', tagline: 'Balance decides.' }, { name: 'Hit the Target', tagline: 'Control > power.' }] },
  { id: 'volleyball', name: 'Volleyball', time: '10:00 AM', venue: 'Volleyball courts', kind: 'Team', photo: 16,
    blurb: 'Six a side across the net. Serve, dig, set, spike.',
    madness: [{ name: 'Service Challenge', tagline: 'Serve with intent.' }, { name: 'Spike Showdown', tagline: 'Power proves everything.' }] },
  { id: 'tennis', name: 'Tennis', time: '11:00 AM', venue: 'Tennis courts', kind: 'Team & individual', photo: null,
    blurb: 'Singles and doubles. Long rallies, clean winners.',
    madness: [{ name: 'Hit the Target', tagline: 'Clean hits only.' }] },
  { id: 'shooting', name: 'Shooting', time: '11:30 AM', venue: 'Shooting range', kind: 'Individual', photo: null,
    blurb: 'Focus, stillness and a steady hand. Targets at distance, scored to the ring.',
    madness: [{ name: 'Target Practice', tagline: 'Precision under pressure.' }] },
  { id: 'badminton', name: 'Badminton', time: '2:00 PM', venue: 'Indoor hall', kind: 'Team & individual', photo: 8,
    blurb: 'Singles and doubles under the hall lights. Reflexes at shuttle speed.',
    madness: [{ name: 'Target Rush', tagline: 'Precision matters.' }] },
  { id: 'table-tennis', name: 'Table Tennis', time: '3:00 PM', venue: 'Indoor hall', kind: 'Team & individual', photo: null,
    blurb: 'Spin, speed and nerve across nine feet of table.',
    madness: [{ name: 'Four Shot Cup', tagline: 'Four shots. No mercy.' }] },
]
/** Also seen at URJA '26 (gallery): chess and a concert night. */
export const ALSO = [
  { id: 'chess', name: 'Chess', photo: 18, blurb: 'Quiet rooms, loud minds.' },
  { id: 'nights', name: 'Fest nights', photo: 13, blurb: 'Music under the lights after the last whistle.' },
]

export interface Shot { n: number; sport: string; caption: string; tall: boolean }
export const GALLERY: readonly Shot[] = [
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

export interface Member { name: string; role: string }
/** The URJA '26 organising team (from urja.thapar.edu). The URJA 2027 team is to be announced. */
export const TEAM_26: { group: string; members: Member[] }[] = [
  { group: 'Core', members: [
    { name: 'Aarush Gupta', role: 'Overall Student Coordinator' },
    { name: 'Ajinkya Hon', role: 'Overall Student Convener' },
    { name: 'Rishika Bajpai', role: 'Overall Student Convener' },
    { name: 'Abhi Garg', role: 'Deputy Overall Student Coordinator' },
    { name: 'Devansh Aggarwal', role: 'Deputy Overall Student Coordinator' },
    { name: 'Mouli Bhardwaj', role: 'Deputy Overall Student Coordinator' },
  ] },
  { group: 'Games & events', members: [
    { name: 'Aahana Gul Raparia', role: 'Overall Games Coordinator' },
    { name: 'Aditya Paliwal', role: 'Overall Games Coordinator' },
    { name: 'Ansh Pratap Singh', role: 'Overall Events Coordinator' },
    { name: 'Avani Singh', role: 'Overall Events Coordinator' },
    { name: 'Vansh Dixit', role: 'Deputy Overall Events Coordinator' },
    { name: 'Shantanu Singh', role: 'Deputy Overall Events Coordinator' },
    { name: 'Sakshi', role: 'Deputy Overall Events Coordinator' },
  ] },
  { group: 'Organising & operations', members: [
    { name: 'Sanchit Luthra', role: 'Overall Organizing Coordinator' },
    { name: 'Kanav Samiyal', role: 'Deputy Overall Organizing Coordinator' },
    { name: 'Abhyudit', role: 'Overall Management Coordinator' },
    { name: 'Mansahaj Kaur', role: 'Overall Management Coordinator' },
    { name: 'Kunal Kaushal', role: 'Overall Logistics Coordinator' },
    { name: 'Rahul', role: 'Overall Hospitality Coordinator' },
    { name: 'Prashant Gagneja', role: 'Overall Discipline Coordinator' },
    { name: 'Ashmit Cajila', role: 'Overall Fin and Doc Coordinator' },
    { name: 'Garv Telwar', role: 'Overall Fin and Doc Coordinator' },
  ] },
  { group: 'Experience, creative & outreach', members: [
    { name: 'Anant Tyagi', role: 'Overall Experience Coordinator' },
    { name: 'Sherry Singh', role: 'Overall Experience Coordinator' },
    { name: 'Ansh Singh', role: 'Overall Creativity Coordinator' },
    { name: 'Mankeerat Singh', role: 'Deputy Overall Creativity Coordinator' },
    { name: 'Gurnoor', role: 'Overall Design Coordinator' },
    { name: 'Ayushman', role: 'Overall Outreach Coordinator' },
    { name: 'Harshmit Ghuman', role: 'Overall Outreach Coordinator' },
    { name: 'Tanmay Kapoor', role: 'Overall Media Coordinator' },
    { name: 'Sidharth', role: 'Overall PR Coordinator' },
    { name: 'Divyansh Mehta', role: 'Deputy Overall Publicity Coordinator' },
  ] },
  { group: 'Tech', members: [
    { name: 'Lakshay Singla', role: 'Overall Technical Coordinator' },
    { name: 'Abhinav Kumar Singh', role: 'Tech Team Member' },
    { name: 'Anshika Mangal', role: 'Tech Team Member' },
    { name: 'Ishjaap Singh', role: 'Tech Team Member' },
    { name: 'Khushi Dangi', role: 'Tech Team Member' },
    { name: 'Saksham Mishra', role: 'Tech Team Member' },
    { name: 'Yuvaan Mutreja', role: 'Tech Team Member' },
  ] },
]

export const FAQS: { q: string; a: string }[] = [
  { q: 'What is URJA?', a: 'URJA is the annual sports festival of Thapar Institute of Engineering & Technology, Patiala. The 2027 edition is themed The Evolution of Indian Sports.' },
  { q: 'When is URJA 2027?', a: 'The dates are yet to be announced. Check back on this site for the announcement.' },
  { q: 'Where does it take place?', a: 'On the Thapar Institute campus in Patiala, Punjab, across its grounds, courts, track and indoor halls.' },
  { q: 'Which sports are there?', a: 'Athletics, cricket, basketball, football, volleyball, tennis, shooting, badminton and table tennis were played at URJA ’26, plus Mid Match Madness challenges between games. The URJA 2027 line-up will be confirmed with the schedule.' },
  { q: 'What is Mid Match Madness?', a: 'Quick skill challenges held between matches: Bowl Out, 3-Point Contest, Dizzy Kick, Spike Showdown, Four Shot Cup and more. Anyone at the venue can have a go.' },
  { q: 'Can students from other colleges take part?', a: 'URJA has welcomed outside participants. Eligibility, fees and the documents to bring for URJA 2027 will be published with registration; carry your college ID either way.' },
  { q: 'How do I register?', a: 'Use the Register page on this site. Registration for URJA 2027 opens when the dates are announced; you can leave your details to be notified.' },
  { q: 'Is accommodation or food provided?', a: 'Arrangements for outside participants are announced with registration. At URJA ’26, food and stay timings for outside participants were shared in advance, so check the notice before you travel.' },
  { q: 'How do I reach Thapar Institute?', a: 'Patiala is connected by road and rail, and the campus is in the city. Travel to the venue is arranged by participants themselves.' },
  { q: 'Who do I contact?', a: 'The URJA 2027 email and phone will be published here with the announcement. Until then, use the contact page.' },
]
