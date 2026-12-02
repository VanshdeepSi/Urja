// Verbatim copy and facts only (DESIGN.md §6.4). Do not add facts here: BRIEF.md lists the only verified history,
// and everything in LIVE / FIXTURES / RULES is sample data that must be labelled as sample or demo on the page.
// A number and its unit never split across a line break: they are joined by a literal no-break space (U+00A0), as in
// the VIJAY record's '87.58 m' (it looks like a plain space here; keep it).
export type EraId = 'aadi' | 'virasat' | 'udaan' | 'vijay'
export interface Era { id: EraId; n: 1 | 2 | 3 | 4; name: string; subtitle: string; years: string; line: string; sports: string[]; marking: string
  label: string; backdrop: string; records: { num: string; text: string; stage?: false }[]; ctas: { label: string; href?: string; action?: 'throw' }[]
  focus: [number, number]; alt: string }
export const photo = (id: EraId, q: 'sd' | 'hd') => `/photos/${id}-${q}.webp`
// The four eras and their timeframes (from the organisers, 2026-12-02): AADI the royal era, VIRASAT 1950–2000,
// UDAAN 2000 to the present, VIJAY the future. Each record sits in the era its year belongs to; `stage: false` keeps a
// record off the chapter (at most two fit beside the wall) and lists it only in the Record section.
export const ERAS: Era[] = [
 { id: 'aadi', n: 1, name: 'AADI', subtitle: 'Era of Kings', years: 'The royal era', line: 'Sports of the royal era: wrestling, archery, polo and chaturanga, played in the royal courts.',
   sports: ['Kushti', 'Archery', 'Polo', 'Chaturanga'], marking: 'The circle of an akhara', label: 'AKHARA · THE CIRCLE', backdrop: 'AADI',
   records: [],
   ctas: [], focus: [.45, .45], alt: 'Kushti: a wrestler lifts another upside down before a crowd.' },
 { id: 'virasat', n: 2, name: 'VIRASAT', subtitle: 'The Legacy', years: '1950–2000', line: 'The legacy after independence: hockey golds, Milkha Singh, P. T. Usha, the 1983 World Cup and our traditional sports.',
   sports: ['Hockey', 'Athletics', 'Kabaddi', 'Mallakhamb'], marking: 'A divided kabaddi court', label: 'KABADDI · THE MIDLINE', backdrop: '6',
   records: [{ num: '1928–1956', text: 'India won six consecutive Olympic men’s hockey golds, from 1928 to 1956. Dhyan Chand played on the first three.' },
             { num: '1952', text: 'K. D. Jadhav won bronze in wrestling at Helsinki 1952, independent India’s first individual Olympic medal.', stage: false },
             { num: '1983', text: 'India won the 1983 Cricket World Cup.' }],
   ctas: [], focus: [.5, .55], alt: 'Women’s kabaddi: a raider in light blue lunges at defenders in navy.' },
 { id: 'udaan', n: 3, name: 'UDAAN', subtitle: 'The Transformation', years: '2000–today', line: 'India on the world stage: Bindra’s gold, the IPL, the 2011 World Cup, Neeraj Chopra and Gukesh.',
   sports: ['Cricket', 'Shooting', 'Javelin', 'Chess'], marking: '22 yards, creases and stumps', label: '22 YARDS · 20.12 m', backdrop: '2011',
   records: [{ num: '87.58 m', text: 'Neeraj Chopra won javelin gold at the Tokyo 2020 Olympics with a throw of 87.58 m.' },
             { num: '2024', text: 'India won both the open and the women’s gold at the 45th Chess Olympiad, Budapest 2024.' }],
   ctas: [{ label: 'Open the match desk', href: '#match-desk' }],
   focus: [.6, .55], alt: 'Virat Kohli plays a cut shot, the keeper behind the stumps.' },
 { id: 'vijay', n: 4, name: 'VIJAY', subtitle: 'The Future', years: 'What comes next', line: 'The next generation of Indian champions is on the field. Back your pick, follow your team and collect your rewards.',
   sports: ['Predictions', 'Points', 'The throw'], marking: 'The arc of a javelin’s flight', label: '← 87.58 m · TOKYO 2020', backdrop: '87.58',
   records: [],
   ctas: [{ label: 'Back your pick →', href: '#predict' }, { label: 'Take the throw', action: 'throw' }],
   focus: [.55, .6], alt: 'Neeraj Chopra mid-throw with the javelin, a stadium crowd behind.' },
]
export const COVER = { kicker: 'URJA 2027 · College sports festival', title: 'The Evolution of Indian Sports', backdrop: 'URJA',
  hint: { desktop: 'Scroll, or drag the wall', phone: 'Swipe the wall, or scroll' } }
export const LIVE = { home: 'Raiders', away: 'Bulls', score: [21, 18], venue: 'Indoor court', clip: '/media/kabaddi.mp4', poster: '/media/kabaddi.webp' }
export const FIXTURES = {
  today: [{ time: '15:30', sport: 'Hockey', stage: 'Semifinal', home: 'Falcons', away: 'Titans', venue: 'Main ground', predict: true },
          { time: '16:15', sport: 'Kabaddi', stage: 'Group round', venue: 'Indoor court' },
          { time: '17:30', sport: 'Athletics', stage: '4 × 100 m relay', venue: 'Athletics track' }],
  tomorrow: [{ time: '10:00', sport: 'Chess', stage: 'Round 2', venue: 'Seminar hall' }] }
export const RULES = { winner: 10, margin: 15, checkin: 5 }
export const FACTS = [...ERAS[1].records, ...ERAS[2].records]
const CC = (v: string) => `https://creativecommons.org/licenses/by-sa/${v}/`, WM = 'https://commons.wikimedia.org/wiki/File:'
export const CREDITS = [['AADI', 'Kushti.jpg', 'Artoffabhi', '4.0'], ['VIRASAT', 'Sadugudu sadugude.jpg', 'Arivazhagan89', '3.0'],
  ['UDAAN', '2015 CWC I v UAE 02-28 Kohli (10).JPG', 'Bahnfrend', '4.0'],
  ['VIJAY', 'Neeraj Chopra Of India In Action 2.jpg', 'Athletics Federation of India', '4.0'], ['Clip', 'Kabaddi-japan-2015-10-4.webm', 'Nesnad', '4.0'],
].map(([era, work, by, v]) => ({ era, work, by, licence: `CC BY-SA ${v}`, licenceUrl: CC(v), source: WM + work.replaceAll(' ', '_') }))
export const MARK_PATHS = ['M6 24h5l5-12h-5z', 'M13 27h5l7-21h-5z', 'M20 23h5l5-13h-5z'] // three forward-leaning strokes

/** Era index (0..3) → id, and the reverse. Photo array layer = era index. */
export const ERA_IDS: EraId[] = ['aadi', 'virasat', 'udaan', 'vijay']
export const eraIndex = (id: EraId) => ERA_IDS.indexOf(id)
