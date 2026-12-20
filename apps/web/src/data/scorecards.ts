// Typed multi-sport scorecards anchored to team names, venues, pools, and timings
// from the URJA fixtures sheet and src/core/content.ts.

export type ScorecardKind = 'cricket' | 'field' | 'kabaddi' | 'basketball' | 'sets' | 'leaderboard'
export type ScorecardStatus = 'live' | 'final' | 'upcoming'
export type ScorecardAccent = 'clay' | 'indigo' | 'blue' | 'gold' | 'rose'

export interface ScorecardSide {
  name: string
  short: string
  score: string
  sub?: string
}

export interface SportFixtureSlot {
  day: string
  time: string
  stage: string
  match: string
  venue: string
}

export interface CricketBreakdown {
  kind: 'cricket'
  runRate: string
  reqRate: string
  batters: { name: string; r: number; b: number; fours: number; sixes: number; sr: string; onStrike?: boolean }[]
  bowler: { name: string; o: string; m: number; r: number; w: number; econ: string }
  recentBalls: string[]
}

export interface FieldBreakdown {
  kind: 'field'
  clock: string
  scorers: { side: 'home' | 'away'; player: string; time: string }[]
  stats: { label: string; home: string; away: string }[]
}

export interface KabaddiBreakdown {
  kind: 'kabaddi'
  clock: string
  stats: { label: string; home: number; away: number }[]
}

export interface BasketballBreakdown {
  kind: 'basketball'
  clock: string
  quarters: { label: string; home: number; away: number }[]
  topScorers: { side: 'home' | 'away'; player: string; stat: string }[]
}

export interface SetsBreakdown {
  kind: 'sets'
  format: string
  sets: { label: string; home: number; away: number }[]
}

export interface LeaderboardBreakdown {
  kind: 'leaderboard'
  eventTitle: string
  unitLabel: string
  rows: { rank: number; participant: string; team: string; mark: string; note?: string }[]
}

export type ScorecardBreakdown =
  | CricketBreakdown
  | FieldBreakdown
  | KabaddiBreakdown
  | BasketballBreakdown
  | SetsBreakdown
  | LeaderboardBreakdown

export interface SportScorecard {
  id: string
  sportId: string
  sport: string
  status: ScorecardStatus
  stage: string
  time: string
  venue: string
  accent: ScorecardAccent
  home: ScorecardSide
  away: ScorecardSide
  summary: string
  breakdown: ScorecardBreakdown
  fixtures: SportFixtureSlot[]
}

export const SCORECARDS: readonly SportScorecard[] = [
  {
    id: 'kabaddi-live',
    sportId: 'kabaddi',
    sport: 'Kabaddi',
    status: 'live',
    stage: 'Group Round',
    time: '16:15',
    venue: 'Indoor court',
    accent: 'rose',
    home: { name: 'Raiders', short: 'RAI', score: '21', sub: 'Home · TIET' },
    away: { name: 'Bulls', short: 'BUL', score: '18', sub: 'Away · Visitor' },
    summary: 'Raiders lead by 3 pts late in the second half',
    breakdown: {
      kind: 'kabaddi',
      clock: '2nd Half · 14:20',
      stats: [
        { label: 'Raid Points', home: 13, away: 11 },
        { label: 'Tackle Points', home: 6, away: 5 },
        { label: 'All-Out Bonus', home: 2, away: 2 },
      ],
    },
    fixtures: [
      { day: 'Today', time: '16:15', stage: 'Group Round', match: 'Raiders vs Bulls', venue: 'Indoor court' },
    ],
  },
  {
    id: 'football-day1',
    sportId: 'football',
    sport: 'Football',
    status: 'live',
    stage: 'Day 1 · Pool A',
    time: '11:00',
    venue: 'Synthetic Track + Football Ground',
    accent: 'blue',
    home: { name: 'THAPAR', short: 'THP', score: '2', sub: 'Home · Pool A' },
    away: { name: 'THAPAR DB', short: 'TDB', score: '1', sub: 'Away · Derabassi' },
    summary: 'THAPAR lead 2–1 entering the final twelve minutes',
    breakdown: {
      kind: 'field',
      clock: "78' · 2nd Half",
      scorers: [
        { side: 'home', player: 'Arjun Gill', time: "19'" },
        { side: 'away', player: 'Rohan Mehta', time: "43'" },
        { side: 'home', player: 'Kabir Saini', time: "64'" },
      ],
      stats: [
        { label: 'Possession', home: '57%', away: '43%' },
        { label: 'Shots on Target', home: '7', away: '4' },
        { label: 'Corners', home: '6', away: '3' },
      ],
    },
    fixtures: [
      { day: 'Day 1', time: '09:30', stage: 'Match 1 · Pool B', match: 'PEC vs AMITY MOHALI', venue: 'Football Ground' },
      { day: 'Day 1', time: '11:00', stage: 'Match 2 · Pool A', match: 'THAPAR vs THAPAR DERABASSI(TDB)', venue: 'Football Ground' },
      { day: 'Day 1', time: '15:30', stage: 'Match 3 · Pool B', match: 'MU vs AMITY MOHALI', venue: 'Football Ground' },
      { day: 'Day 1', time: '20:00', stage: 'Match 4 · Pool A', match: 'THAPAR vs GMC', venue: 'Football Ground' },
      { day: 'Day 2', time: '11:30', stage: 'Match 3 · Pool A', match: 'THAPAR vs UIET', venue: 'Football Ground' },
      { day: 'Day 2', time: '14:30', stage: 'Match 4 · Pool B', match: 'PEC vs MU', venue: 'Football Ground' },
      { day: 'Day 3', time: '08:30', stage: 'Match 1 · Pool B', match: 'THAPAR ALUMNI vs MU', venue: 'Football Ground' },
      { day: 'Day 3', time: '14:30', stage: 'Match 4', match: 'Finals', venue: 'Football Ground' },
    ],
  },
  {
    id: 'hockey-sf',
    sportId: 'hockey',
    sport: 'Hockey',
    status: 'live',
    stage: 'Semifinal',
    time: '15:30',
    venue: 'Main ground',
    accent: 'indigo',
    home: { name: 'Falcons', short: 'FAL', score: '3', sub: 'Home · Main Ground' },
    away: { name: 'Titans', short: 'TIT', score: '2', sub: 'Away · Challenger' },
    summary: 'Falcons hold a one-goal edge in the closing quarter',
    breakdown: {
      kind: 'field',
      clock: 'Q4 · 54:10',
      scorers: [
        { side: 'home', player: 'Viraj Sandhu (PC)', time: "14'" },
        { side: 'away', player: 'Sartaj Aulakh', time: "22'" },
        { side: 'home', player: 'Nikhil Brar', time: "37'" },
        { side: 'away', player: 'Harman Preet', time: "44'" },
        { side: 'home', player: 'Manpreet Cheema', time: "51'" },
      ],
      stats: [
        { label: 'Shots on Target', home: '11', away: '8' },
        { label: 'Penalty Corners', home: '6', away: '4' },
        { label: 'Circle Entries', home: '19', away: '14' },
      ],
    },
    fixtures: [
      { day: 'Today', time: '15:30', stage: 'Semifinal', match: 'Falcons vs Titans', venue: 'Main ground' },
    ],
  },
  {
    id: 'cricket-tpl',
    sportId: 'cricket',
    sport: 'Cricket',
    status: 'final',
    stage: 'Day 1 · Pool A',
    time: '11:00',
    venue: 'Cricket Field · G1',
    accent: 'clay',
    home: { name: 'THAPAR', short: 'THP', score: '142/4', sub: '16.4 ov · CRR 8.52' },
    away: { name: 'MU', short: 'MU', score: '138/7', sub: '20.0 ov · Target 139' },
    summary: 'THAPAR won by 6 wickets · 20 balls remaining',
    breakdown: {
      kind: 'cricket',
      runRate: 'CRR 8.52',
      reqRate: 'Target 139 chased',
      batters: [
        { name: 'Yuvraj Grewal', r: 58, b: 36, fours: 6, sixes: 3, sr: '161.1', onStrike: true },
        { name: 'Armaan Sidhu', r: 31, b: 22, fours: 3, sixes: 1, sr: '140.9' },
        { name: 'Harshdeep Mann', r: 24, b: 19, fours: 2, sixes: 1, sr: '126.3' },
        { name: 'Rohan Batra', r: 17, b: 12, fours: 1, sixes: 1, sr: '141.7' },
      ],
      bowler: { name: 'R. Deshmukh', o: '3.4', m: 0, r: 34, w: 2, econ: '9.27' },
      recentBalls: ['1', '4', 'W', '0', '6', '2'],
    },
    fixtures: [
      { day: 'Day 1', time: '07:30', stage: 'Pool B · G1', match: 'BADDI vs AMITY', venue: 'Cricket Field G1' },
      { day: 'Day 1', time: '07:30', stage: 'Pool C · G2', match: 'DERABASSI vs PEC', venue: 'Cricket Field G2' },
      { day: 'Day 1', time: '11:00', stage: 'Pool A · G1', match: 'THAPAR vs MU', venue: 'Cricket Field G1' },
      { day: 'Day 1', time: '14:00', stage: 'Pool C · G2', match: 'PEC vs PILANI', venue: 'Cricket Field G2' },
      { day: 'Day 2', time: '07:30', stage: 'Inter-Pool · G1', match: 'ALUMNI vs MU', venue: 'Cricket Field G1' },
      { day: 'Day 2', time: '11:00', stage: 'Pool A · G1', match: 'THAPAR vs GMC', venue: 'Cricket Field G1' },
      { day: 'Day 2', time: '14:00', stage: 'Pool A · G1', match: 'THAPAR vs ALUMNI', venue: 'Cricket Field G1' },
      { day: 'Day 3', time: '13:00', stage: 'Final · G1', match: 'Winner SF1 vs Winner SF2', venue: 'Cricket Field G1' },
    ],
  },
  {
    id: 'basketball-day1',
    sportId: 'basketball',
    sport: 'Basketball',
    status: 'final',
    stage: 'Day 1 · Match 4',
    time: '19:00',
    venue: 'Basketball courts',
    accent: 'clay',
    home: { name: 'THAPAR', short: 'THP', score: '74', sub: 'Home · Pool A' },
    away: { name: 'PEC', short: 'PEC', score: '68', sub: 'Away · Chandigarh' },
    summary: 'Full time · THAPAR closed out a floodlit six-point win',
    breakdown: {
      kind: 'basketball',
      clock: 'Final · Q4 0:00',
      quarters: [
        { label: 'Q1', home: 18, away: 16 },
        { label: 'Q2', home: 20, away: 19 },
        { label: 'Q3', home: 17, away: 15 },
        { label: 'Q4', home: 19, away: 18 },
      ],
      topScorers: [
        { side: 'home', player: 'Veer Singh', stat: '24 PTS · 7 REB' },
        { side: 'away', player: 'Aarav Khanna', stat: '21 PTS · 5 AST' },
      ],
    },
    fixtures: [
      { day: 'Day 1', time: '10:30', stage: 'Match 1 · Pool A', match: 'RGNLU vs AMITY MOHALI', venue: 'Basketball courts' },
      { day: 'Day 1', time: '12:00', stage: 'Match 2 · Girls', match: 'PEC(GIRLS) vs PLAKSHA(GIRLS)', venue: 'Basketball courts' },
      { day: 'Day 1', time: '15:00', stage: 'Match 3 · Pool B', match: 'UILS vs PLAKSHA', venue: 'Basketball courts' },
      { day: 'Day 1', time: '19:00', stage: 'Match 4 · Pool A', match: 'THAPAR vs PEC', venue: 'Basketball courts' },
      { day: 'Day 2', time: '08:00', stage: 'Girls', match: 'PEC(GIRLS) vs THAPAR(GIRLS)', venue: 'Basketball courts' },
      { day: 'Day 2', time: '16:30', stage: 'Girls', match: 'THAPAR(GIRLS) vs PLAKSHA(GIRLS)', venue: 'Basketball courts' },
      { day: 'Day 3', time: '11:30', stage: 'Girls Finals', match: 'Pool Leaders', venue: 'Basketball courts' },
      { day: 'Day 3', time: '14:30', stage: 'Boys Finals', match: 'Winner SF1 vs Winner SF2', venue: 'Basketball courts' },
    ],
  },
  {
    id: 'volleyball-day1',
    sportId: 'volleyball',
    sport: 'Volleyball',
    status: 'final',
    stage: '14 Feb · Pool A',
    time: '17:30',
    venue: 'Volleyball courts',
    accent: 'gold',
    home: { name: 'THAPAR', short: 'THP', score: '2', sub: 'Sets won' },
    away: { name: 'GMC', short: 'GMC', score: '1', sub: 'Sets won' },
    summary: 'THAPAR took the decider 25–19 to win the tie 2–1',
    breakdown: {
      kind: 'sets',
      format: 'Best of 3 Sets',
      sets: [
        { label: 'Set 1', home: 25, away: 21 },
        { label: 'Set 2', home: 22, away: 25 },
        { label: 'Set 3', home: 25, away: 19 },
      ],
    },
    fixtures: [
      { day: '14 Feb', time: '10:00', stage: 'Pool B', match: 'PEC vs ALUMINI', venue: 'Volleyball courts' },
      { day: '14 Feb', time: '11:00', stage: 'Pool A', match: 'THAPAR vs AMITY MOHALI', venue: 'Volleyball courts' },
      { day: '14 Feb', time: '12:00', stage: 'Pool B', match: 'BADDI vs ALUMINI', venue: 'Volleyball courts' },
      { day: '14 Feb', time: '15:30', stage: 'Pool A', match: 'GMC vs AMITY MOHALI', venue: 'Volleyball courts' },
      { day: '14 Feb', time: '16:30', stage: 'Pool B', match: 'BADDI vs PEC', venue: 'Volleyball courts' },
      { day: '14 Feb', time: '17:30', stage: 'Pool A', match: 'THAPAR vs GMC', venue: 'Volleyball courts' },
      { day: '15 Feb', time: '15:00', stage: 'Final', match: 'Winner SF1 vs Winner SF2', venue: 'Volleyball courts' },
    ],
  },
  {
    id: 'badminton-day1',
    sportId: 'badminton',
    sport: 'Badminton',
    status: 'final',
    stage: 'Day 1 · League',
    time: '15:00',
    venue: 'Indoor hall',
    accent: 'blue',
    home: { name: 'Thapar', short: 'THP', score: '2', sub: 'Games won' },
    away: { name: 'Khalsa', short: 'KHL', score: '1', sub: 'Games won' },
    summary: 'Thapar advance 2–1 on golden point format',
    breakdown: {
      kind: 'sets',
      format: '15-pt Best of 3 · Golden Point',
      sets: [
        { label: 'Game 1', home: 15, away: 11 },
        { label: 'Game 2', home: 13, away: 15 },
        { label: 'Game 3', home: 15, away: 12 },
      ],
    },
    fixtures: [
      { day: 'Day 1', time: '09:00', stage: 'Boys', match: 'UILS vs Thapar', venue: 'Indoor hall' },
      { day: 'Day 1', time: '10:00', stage: 'Girls', match: 'Thapar(G) vs Thapar DB(G)', venue: 'Indoor hall' },
      { day: 'Day 1', time: '13:00', stage: 'Boys', match: 'PEC vs Thapar DB', venue: 'Indoor hall' },
      { day: 'Day 1', time: '14:00', stage: 'Boys', match: 'Amity vs UIET', venue: 'Indoor hall' },
      { day: 'Day 1', time: '15:00', stage: 'Boys', match: 'Thapar vs Khalsa', venue: 'Indoor hall' },
      { day: 'Day 2', time: '10:00', stage: 'Boys', match: 'Thapar vs Baddi', venue: 'Indoor hall' },
      { day: 'Day 3', time: '12:00', stage: 'Finals', match: 'Winner SF1 vs Winner SF2 (21 Best of 3)', venue: 'Indoor hall' },
    ],
  },
  {
    id: 'table-tennis-day1',
    sportId: 'table-tennis',
    sport: 'Table Tennis',
    status: 'final',
    stage: 'Day 1 · Boys League',
    time: '11:00',
    venue: 'OAT / COS',
    accent: 'clay',
    home: { name: 'Thapar Patiala', short: 'THP', score: '3', sub: 'Games won' },
    away: { name: 'Plaksha', short: 'PLK', score: '1', sub: 'Games won' },
    summary: 'Thapar Patiala claimed the best-of-five tie 3–1',
    breakdown: {
      kind: 'sets',
      format: 'Best of 5 Games (11 pts)',
      sets: [
        { label: 'G1', home: 11, away: 8 },
        { label: 'G2', home: 9, away: 11 },
        { label: 'G3', home: 11, away: 6 },
        { label: 'G4', home: 11, away: 7 },
      ],
    },
    fixtures: [
      { day: 'Day 1', time: '11:00', stage: 'Boys League 1', match: 'Thapar Patiala vs Plaksha', venue: 'OAT / COS' },
      { day: 'Day 1', time: '11:00', stage: 'Boys League 2', match: 'Derabassi vs PEC', venue: 'OAT / COS' },
      { day: 'Day 1', time: '12:30', stage: 'Girls League 1', match: 'Thapar Patiala vs GNDEC', venue: 'OAT / COS' },
      { day: 'Day 1', time: '12:30', stage: 'Girls League 2', match: 'Amity Mohali vs PEC CHD', venue: 'OAT / COS' },
      { day: 'Day 2', time: '11:00', stage: 'Boys League 2', match: 'Thapar Patiala vs MU (Delhi)', venue: 'OAT / COS' },
      { day: 'Day 3', time: '12:00', stage: 'Boys Final', match: 'Winner SF1 vs Winner SF2', venue: 'OAT / COS' },
    ],
  },
  {
    id: 'tennis-day1',
    sportId: 'tennis',
    sport: 'Tennis',
    status: 'final',
    stage: 'Day 1 · Pool A',
    time: '11:00',
    venue: 'Tennis courts',
    accent: 'gold',
    home: { name: 'THAPAR', short: 'THP', score: '2', sub: 'Sets won' },
    away: { name: 'AMITY MOHALI', short: 'AMT', score: '1', sub: 'Sets won' },
    summary: 'THAPAR closed out the third set 6–3 on Centre Court',
    breakdown: {
      kind: 'sets',
      format: 'Best of 3 Sets',
      sets: [
        { label: 'Set 1', home: 6, away: 4 },
        { label: 'Set 2', home: 4, away: 6 },
        { label: 'Set 3', home: 6, away: 3 },
      ],
    },
    fixtures: [
      { day: 'Day 1', time: '11:00', stage: 'Pool A', match: 'THAPAR vs AMITY MOHALI', venue: 'Tennis courts' },
      { day: 'Day 1', time: '12:30', stage: 'Pool B', match: 'MU vs PEC', venue: 'Tennis courts' },
      { day: 'Day 1', time: '14:00', stage: 'Girls', match: 'AMITY MOHALI vs THAPAR DERABASSI', venue: 'Tennis courts' },
      { day: 'Day 2', time: '10:30', stage: 'Pool A', match: 'THAPAR vs AURBINDO', venue: 'Tennis courts' },
      { day: 'Day 2', time: '13:30', stage: 'Girls', match: 'AMITY MOHALI vs THAPAR PATIALA', venue: 'Tennis courts' },
      { day: 'Day 3', time: '11:00', stage: 'Final', match: 'Winner Semi 1 vs Winner Semi 2', venue: 'Tennis courts' },
    ],
  },
  {
    id: 'athletics-final',
    sportId: 'athletics',
    sport: 'Athletics',
    status: 'final',
    stage: '15 Feb · Final',
    time: '08:00',
    venue: 'Synthetic Track',
    accent: 'clay',
    home: { name: 'Samarvir Singh', short: 'THP', score: '10.84s', sub: 'Leader · THAPAR' },
    away: { name: 'Karanjot Dhaliwal', short: 'PEC', score: '11.02s', sub: 'Runner-up · PEC' },
    summary: 'Men’s 100m Final · Wind +0.4 m/s',
    breakdown: {
      kind: 'leaderboard',
      eventTitle: '100m Final · Track Session',
      unitLabel: 'Time',
      rows: [
        { rank: 1, participant: 'Samarvir Singh', team: 'THAPAR', mark: '10.84 s', note: '+10 pts' },
        { rank: 2, participant: 'Karanjot Dhaliwal', team: 'PEC', mark: '11.02 s', note: '+6 pts' },
        { rank: 3, participant: 'Harshvardhan Rao', team: 'MU', mark: '11.18 s', note: '+4 pts' },
        { rank: 4, participant: 'Pranav Sharma', team: 'UIET', mark: '11.29 s', note: '+2 pts' },
      ],
    },
    fixtures: [
      { day: '13 Feb', time: '15:00', stage: 'Relay', match: '4×400m Relay (Men & Women)', venue: 'Athletics track' },
      { day: '13 Feb', time: '19:00', stage: 'Track', match: '800m · Followed by 200m (20:00)', venue: 'Athletics track' },
      { day: '14 Feb', time: '08:00', stage: 'Track & Field', match: '100m Heats · Discus · Long Jump · Shotput', venue: 'Athletics track' },
      { day: '14 Feb', time: '15:30', stage: 'Finals', match: '200m Final · 3000m · High Jump · Javelin', venue: 'Athletics track' },
      { day: '15 Feb', time: '08:00', stage: 'Finals Day', match: '100m Final · Triple Jump · 1500m · 4×100m Relay', venue: 'Athletics track' },
      { day: '15 Feb', time: '15:30', stage: 'Closing Relay', match: '4×400m Mixed Relay', venue: 'Athletics track' },
    ],
  },
  {
    id: 'chess-day2',
    sportId: 'chess',
    sport: 'Chess',
    status: 'final',
    stage: 'Day 2 · Classical Pool',
    time: '15:00',
    venue: 'Seminar hall',
    accent: 'indigo',
    home: { name: 'THAPAR', short: 'THP', score: '3.5', sub: 'Boards 1–4' },
    away: { name: 'KHALSA', short: 'KHL', score: '2.5', sub: 'Boards 1–4' },
    summary: 'Classical pool standings after Day 2 matches',
    breakdown: {
      kind: 'leaderboard',
      eventTitle: 'Classical Pool Standings (THAPAR / THAPAR DB / KHALSA)',
      unitLabel: 'Match Pts',
      rows: [
        { rank: 1, participant: 'THAPAR (Boards 1–4)', team: 'THAPAR', mark: '4.0 MP', note: '7.5 / 8.0 GP' },
        { rank: 2, participant: 'KHALSA', team: 'KHALSA', mark: '2.0 MP', note: '4.5 / 8.0 GP' },
        { rank: 3, participant: 'THAPAR DB (Derabassi)', team: 'THAPAR DB', mark: '0.0 MP', note: '0.0 / 8.0 GP' },
      ],
    },
    fixtures: [
      { day: 'Day 2', time: '11:00', stage: 'Match 1', match: 'THAPAR vs THAPAR DB', venue: 'Seminar hall' },
      { day: 'Day 2', time: '13:00', stage: 'Match 2', match: 'KHALSA vs THAPAR DB', venue: 'Seminar hall' },
      { day: 'Day 2', time: '15:00', stage: 'Match 3', match: 'THAPAR vs KHALSA', venue: 'Seminar hall' },
    ],
  },
  {
    id: 'powerlifting-open',
    sportId: 'powerlifting',
    sport: 'Powerlifting',
    status: 'final',
    stage: 'Men’s 74–83kg Total',
    time: 'Final',
    venue: 'TIET Strength Arena',
    accent: 'gold',
    home: { name: 'Raghav Jindal', short: 'THP', score: '565 kg', sub: 'Leader · THAPAR' },
    away: { name: 'Jaskaran Singh', short: 'TDB', score: '540 kg', sub: 'Runner-up · THAPAR DB' },
    summary: 'Combined Squat, Bench Press and Deadlift total',
    breakdown: {
      kind: 'leaderboard',
      eventTitle: '3-Lift Total (Squat / Bench / Deadlift)',
      unitLabel: 'Total',
      rows: [
        { rank: 1, participant: 'Raghav Jindal', team: 'THAPAR', mark: '565 kg', note: '195 / 135 / 235' },
        { rank: 2, participant: 'Jaskaran Singh', team: 'THAPAR DB', mark: '540 kg', note: '185 / 125 / 230' },
        { rank: 3, participant: 'Devansh Kapoor', team: 'PEC', mark: '515 kg', note: '180 / 115 / 220' },
      ],
    },
    fixtures: [
      { day: 'Day 2', time: '10:00', stage: 'Open Weigh-In', match: 'Squat · Bench Press · Deadlift Flights', venue: 'TIET Strength Arena' },
    ],
  },
  {
    id: 'shooting-open',
    sportId: 'shooting',
    sport: 'Shooting',
    status: 'final',
    stage: '10m Air Rifle Final',
    time: '11:30',
    venue: 'OAT / COS',
    accent: 'blue',
    home: { name: 'Ananya Verma', short: 'THP', score: '622.4', sub: 'Leader · THAPAR' },
    away: { name: 'Rhea Chauhan', short: 'PEC', score: '619.1', sub: 'Runner-up · PEC' },
    summary: '60-shot electronic target qualification leaderboard',
    breakdown: {
      kind: 'leaderboard',
      eventTitle: '10m Air Rifle · 60 Shots',
      unitLabel: 'Score',
      rows: [
        { rank: 1, participant: 'Ananya Verma', team: 'THAPAR', mark: '622.4', note: '42× inner ten' },
        { rank: 2, participant: 'Rhea Chauhan', team: 'PEC', mark: '619.1', note: '39× inner ten' },
        { rank: 3, participant: 'Tejinder Sandhu', team: 'AMITY', mark: '615.8', note: '36× inner ten' },
      ],
    },
    fixtures: [
      { day: 'Day 1', time: '11:30', stage: 'Qualification', match: '10m Air Rifle & Pistol Flights', venue: 'OAT / COS' },
    ],
  },
]

export const PRIMARY_LIVE_SCORECARD: SportScorecard =
  SCORECARDS.find(s => s.status === 'live') ?? SCORECARDS[0]
