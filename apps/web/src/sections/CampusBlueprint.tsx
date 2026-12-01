// Spatially accurate dark-mode architectural SVG vector map of Thapar Institute (TIET) Patiala campus.
// Strictly aligned to the real campus geometry: 4 perimeter gates, E-W & N-S spines, hostels, academic core,
// and exact locations of Synthetic Track, OAT/COS, Cricket Field, Football Ground, Tennis Courts, and Sports Complex.
import type { KeyboardEvent } from 'react'

export type VenueId =
  | 'track'
  | 'oat'
  | 'cricket'
  | 'football'
  | 'tennis'
  | 'courts'
  | 'indoor'
  | 'range'

export type VenueCategory = 'all' | 'outdoor' | 'indoor'

export interface CampusVenue {
  id: VenueId
  code: string
  name: string
  shortLabel: string
  sector: string
  dims: string
  badge: string
  category: 'outdoor' | 'indoor'
  sportIds: readonly string[]
  pinX: number
  pinY: number
  labelDy: number
}

export const CAMPUS_VENUES: readonly CampusVenue[] = [
  {
    id: 'track',
    code: 'V-01',
    name: 'Synthetic Track',
    shortLabel: 'SYNTHETIC TRACK',
    sector: 'East of FR Hostels · North of E–W Spine',
    dims: '400M SYNTHETIC · 8 LANES',
    badge: 'ATHLETICS · 7:00 AM · TRACK & FIELD',
    category: 'outdoor',
    sportIds: ['athletics'],
    pinX: 226,
    pinY: 288,
    labelDy: -30,
  },
  {
    id: 'oat',
    code: 'V-02',
    name: 'OAT / COS',
    shortLabel: 'OAT / COS',
    sector: 'Central Fest Amphitheater · East of Track',
    dims: 'FEST HUB · MID MATCH GATHERING',
    badge: 'OAT / COS · FEST HUB & EVENING STAGE',
    category: 'outdoor',
    sportIds: [],
    pinX: 306,
    pinY: 300,
    labelDy: 28,
  },
  {
    id: 'cricket',
    code: 'V-03',
    name: 'Cricket Field',
    shortLabel: 'CRICKET FIELD',
    sector: 'South of Ambaram Hall · West of N–S Spine',
    dims: 'TURF OVAL · 22-YARD STRIP',
    badge: 'CRICKET · 8:00 AM · 1 MADNESS CHALLENGE',
    category: 'outdoor',
    sportIds: ['cricket'],
    pinX: 418,
    pinY: 178,
    labelDy: -28,
  },
  {
    id: 'football',
    code: 'V-04',
    name: 'Football Ground & Fete',
    shortLabel: 'FOOTBALL / FETE',
    sector: 'South of Cricket Field · North of E–W Spine',
    dims: 'FLOODLIT TURF · FETE ARENA',
    badge: 'FOOTBALL · 9:00 AM · 2 MADNESS CHALLENGES',
    category: 'outdoor',
    sportIds: ['football'],
    pinX: 386,
    pinY: 318,
    labelDy: -30,
  },
  {
    id: 'tennis',
    code: 'V-05',
    name: 'Tennis Courts',
    shortLabel: 'TENNIS COURTS',
    sector: 'East of Fete Area · West Edge of N–S Spine',
    dims: 'HARDCOURTS · SINGLES & DOUBLES',
    badge: 'TENNIS · 11:00 AM · 1 MADNESS CHALLENGE',
    category: 'outdoor',
    sportIds: ['tennis'],
    pinX: 459,
    pinY: 318,
    labelDy: 28,
  },
  {
    id: 'courts',
    code: 'V-06',
    name: 'Outdoor Courts',
    shortLabel: 'HOOPS / VOLLEY',
    sector: 'Sports Complex West Bay · East of N–S Spine',
    dims: 'BASKETBALL & VOLLEYBALL',
    badge: 'BASKETBALL 9:00 AM · VOLLEYBALL 10:00 AM · 4 CHALLENGES',
    category: 'outdoor',
    sportIds: ['basketball', 'volleyball'],
    pinX: 562,
    pinY: 278,
    labelDy: -28,
  },
  {
    id: 'indoor',
    code: 'V-07',
    name: 'Indoor Hall',
    shortLabel: 'INDOOR HALL',
    sector: 'Sports Complex East Bay · West of Vasudha Hall',
    dims: 'BADMINTON · TABLE TENNIS',
    badge: 'BADMINTON 2:00 PM · TABLE TENNIS 3:00 PM · 2 CHALLENGES',
    category: 'indoor',
    sportIds: ['badminton', 'table-tennis'],
    pinX: 650,
    pinY: 278,
    labelDy: 24,
  },
  {
    id: 'range',
    code: 'V-08',
    name: 'Shooting Range',
    shortLabel: 'SHOOTING RANGE',
    sector: 'Sports Complex South-East Bay · North of E–W Spine',
    dims: '10M PRECISION TARGETS · SWIMMING POOL BAY',
    badge: 'SHOOTING · 11:30 AM · 1 MADNESS CHALLENGE',
    category: 'indoor',
    sportIds: ['shooting'],
    pinX: 650,
    pinY: 350,
    labelDy: 28,
  },
] as const

const SPORT_TO_VENUE: Record<string, VenueId> = {
  athletics: 'track',
  cricket: 'cricket',
  football: 'football',
  tennis: 'tennis',
  basketball: 'courts',
  volleyball: 'courts',
  badminton: 'indoor',
  'table-tennis': 'indoor',
  shooting: 'range',
}

export function venueForSport(sportId: string | null | undefined): VenueId {
  return (sportId && SPORT_TO_VENUE[sportId]) || 'cricket'
}

export function CampusBlueprint({
  activeVenue,
  hoveredVenue = null,
  categoryFilter = 'all',
  onSelectVenue,
  onHoverVenue,
  compact = false,
  className = '',
}: {
  activeVenue: VenueId | null
  hoveredVenue?: VenueId | null
  categoryFilter?: VenueCategory
  onSelectVenue?: (id: VenueId) => void
  onHoverVenue?: (id: VenueId | null) => void
  compact?: boolean
  className?: string
}) {
  const focusVenue = hoveredVenue ?? activeVenue
  const focusedMeta = focusVenue ? CAMPUS_VENUES.find(v => v.id === focusVenue) ?? null : null
  const viewBox = compact ? '150 105 555 322' : '0 0 1200 680'

  const onPinKey = (e: KeyboardEvent<SVGGElement>, id: VenueId) => {
    if (!onSelectVenue) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onSelectVenue(id)
    }
  }

  const zoneClass = (vId: VenueId, cat: 'outdoor' | 'indoor') => {
    const active = focusVenue === vId
    const filterDim = categoryFilter !== 'all' && categoryFilter !== cat
    const focusDim = !active && Boolean(focusVenue) && categoryFilter === 'all'
    return (
      'tiet-bp__zone' +
      (active ? ' is-active' : '') +
      (filterDim || focusDim ? ' is-dim' : '')
    )
  }

  // Pin floating Event Badge in top-left open HUD zone so it remains visible even when right drawer opens
  const badgeW = focusedMeta ? Math.min(460, Math.max(240, focusedMeta.badge.length * 7.6 + 26)) : 0
  const bx = compact ? 166 : 38
  const by = compact ? 132 : 62

  return (
    <svg
      className={`tiet-bp ${compact ? 'tiet-bp--compact' : 'tiet-bp--full'} ${className}`.trim()}
      viewBox={viewBox}
      role="img"
      aria-label="Spatially accurate architectural blueprint of the Thapar Institute Patiala campus showing gates, roads, hostels, academic core, and URJA sports venues"
    >
      <defs>
        <pattern id={compact ? 'bp-grid-c' : 'bp-grid-f'} width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#F3EADB" strokeWidth="0.6" strokeOpacity="0.05" />
        </pattern>
      </defs>

      {/* Warm Obsidian Base & Subtle Architectural Coordinate Grid */}
      <rect width="1200" height="680" fill="#0B0908" />
      <rect x="20" y="20" width="1160" height="640" fill={`url(#${compact ? 'bp-grid-c' : 'bp-grid-f'})`} />
      <rect x="20" y="20" width="1160" height="640" fill="none" stroke="#F3EADB" strokeWidth="1" strokeOpacity="0.18" />

      {/* ==========================================================================
          CONTEXT LANDMARKS (Muted ~18% Opacity Layer so Active Sports Venues Pop)
          ========================================================================== */}
      <g className="tiet-bp__ctx" opacity="0.22">
        {/* Far-Left Nurseries & FR Hostels (FRD, FRF, FRE, FRC, FRB, FRA) */}
        <rect x="40" y="42" width="124" height="100" rx="3" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
        <rect x="186" y="42" width="154" height="62" rx="3" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
        <rect x="186" y="114" width="154" height="68" rx="3" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
        {[
          [40, 158, 54, 108, 'FR-D/F'],
          [104, 158, 60, 108, 'FR-E'],
          [40, 276, 54, 112, 'FR-B/C'],
          [104, 276, 60, 112, 'FR-A'],
        ].map(([x, y, w, h, lbl]) => (
          <g key={String(lbl)}>
            <rect x={Number(x)} y={Number(y)} width={Number(w)} height={Number(h)} rx="2" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
            <text x={Number(x) + Number(w) / 2} y={Number(y) + Number(h) / 2 + 4} textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fill="#F3EADB">{lbl}</text>
          </g>
        ))}

        {/* North Center & East Halls / Staff Quarters */}
        <rect x="360" y="54" width="124" height="52" rx="2" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
        <text x="422" y="84" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fill="#F3EADB">AMBARAM HALL</text>

        <rect x="618" y="54" width="88" height="52" rx="2" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
        <text x="662" y="84" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fill="#F3EADB">VIJAY</text>

        <rect x="728" y="42" width="128" height="48" rx="2" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
        <text x="792" y="70" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fill="#F3EADB">POLYTECHNIC</text>

        <path d="M 730 110 H 926 L 966 168 L 916 218 H 730 Z" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
        <text x="838" y="168" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fill="#F3EADB">STAFF QUARTERS</text>

        <rect x="524" y="182" width="76" height="42" rx="2" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
        <text x="562" y="207" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fill="#F3EADB">OFFICE</text>

        {/* Center-East Halls (Vasudha, Ira, Ananta) & Academic Core (CS, LP, Library, Workshop, Venture, TSLAS) */}
        <rect x="702" y="236" width="50" height="152" rx="2" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
        <text x="727" y="316" textAnchor="middle" transform="rotate(-90 727 316)" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fill="#F3EADB">VASUDHA</text>

        <rect x="758" y="236" width="70" height="70" rx="2" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
        <text x="793" y="275" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fill="#F3EADB">IRA</text>

        <rect x="758" y="318" width="70" height="70" rx="2" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
        <text x="793" y="357" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fill="#F3EADB">ANANTA</text>

        <rect x="842" y="236" width="150" height="96" rx="2" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
        <text x="917" y="288" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fill="#F3EADB">CS BLOCK</text>

        <rect x="842" y="342" width="72" height="46" rx="2" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
        <text x="878" y="369" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fill="#F3EADB">LP</text>

        <rect x="920" y="342" width="72" height="46" rx="2" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
        <text x="956" y="369" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fill="#F3EADB">LIBRARY</text>

        <rect x="1006" y="320" width="146" height="68" rx="2" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
        <text x="1079" y="358" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fill="#F3EADB">MECH WORKSHOP</text>

        <rect x="1070" y="242" width="82" height="68" rx="2" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
        <text x="1111" y="280" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fill="#F3EADB">VENTURE</text>

        <rect x="1018" y="102" width="138" height="128" rx="2" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
        <text x="1087" y="170" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fill="#F3EADB">TSLAS</text>

        {/* Southwest Hostels Row 1 (Anantam, Tejas, Vyan) */}
        <rect x="128" y="428" width="118" height="92" rx="2" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
        <text x="187" y="478" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fill="#F3EADB">ANANTAM</text>

        <rect x="300" y="428" width="90" height="92" rx="2" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
        <text x="345" y="478" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fill="#F3EADB">TEJAS</text>

        <rect x="400" y="428" width="90" height="92" rx="2" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
        <text x="445" y="478" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fill="#F3EADB">VYAN</text>

        {/* Southwest Hostels Row 2 (Neeram, Prithvi, Vyom, Amritam, Agira) */}
        {[
          [40, 'NEERAM'],
          [132, 'PRITHVI'],
          [224, 'VYOM'],
          [316, 'AMRITAM'],
          [408, 'AGIRA'],
        ].map(([x, lbl]) => (
          <g key={String(lbl)}>
            <rect x={Number(x)} y="544" width="82" height="76" rx="2" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
            <text x={Number(x) + 41} y="586" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fill="#F3EADB">{lbl}</text>
          </g>
        ))}

        {/* South-Central (Central Park, Food Court, Hostel PG, Varni, TAN, G Block) */}
        <rect x="522" y="428" width="152" height="106" rx="2" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
        <text x="598" y="484" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fill="#F3EADB">CENTRAL PARK</text>

        <rect x="684" y="428" width="78" height="54" rx="2" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
        <text x="723" y="459" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fill="#F3EADB">FOOD CT</text>

        <rect x="684" y="492" width="78" height="52" rx="2" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
        <text x="723" y="522" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fill="#F3EADB">TAN</text>

        <rect x="522" y="544" width="90" height="76" rx="2" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
        <text x="567" y="586" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fill="#F3EADB">PG HALL</text>

        <rect x="622" y="544" width="90" height="76" rx="2" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
        <text x="667" y="586" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fill="#F3EADB">VARNI</text>

        <rect x="772" y="428" width="88" height="76" rx="2" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
        <text x="816" y="470" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fill="#F3EADB">G BLOCK</text>

        {/* Southeast Academic Core & Main Audi */}
        <rect x="892" y="428" width="258" height="122" rx="2" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
        <text x="1021" y="494" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fill="#F3EADB">E · F · B · H BLOCKS</text>

        <rect x="1010" y="562" width="110" height="58" rx="2" fill="#13100E" stroke="#F3EADB" strokeWidth="1" />
        <text x="1065" y="595" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fill="#F3EADB">MAIN AUDI</text>
      </g>

      {/* ==========================================================================
          CLEAN DOUBLE-LINE DARK-SLATE ROADS (#1E1A18 fill, #F3EADB 18% stroke)
          ========================================================================== */}
      <g className="tiet-bp__roads">
        {/* Top Polytechnic lane + Hostel / Academic secondary connectors */}
        <path d="M 350 36 H 710" fill="none" stroke="#1E1A18" strokeWidth="12" />
        <path d="M 350 30 H 710 M 350 42 H 710" fill="none" stroke="#F3EADB" strokeOpacity="0.16" strokeWidth="1" />

        <path d="M 40 532 H 497 M 876 416 V 632" fill="none" stroke="#1E1A18" strokeWidth="10" />
        <path d="M 40 527 H 497 M 40 537 H 497 M 871 416 V 632 M 881 416 V 632" fill="none" stroke="#F3EADB" strokeOpacity="0.15" strokeWidth="1" />

        {/* 1. Main East-West Spine (Western Gate -> TSLAS Gate) */}
        <rect x="30" y="400" width="1140" height="16" fill="#1E1A18" />
        <line x1="30" y1="400" x2="1170" y2="400" stroke="#F3EADB" strokeOpacity="0.22" strokeWidth="1.2" />
        <line x1="30" y1="416" x2="1170" y2="416" stroke="#F3EADB" strokeOpacity="0.22" strokeWidth="1.2" />

        {/* 2. Main North-South Spine (Polytechnic Gate -> Bottom Perimeter) */}
        <rect x="497" y="30" width="16" height="604" fill="#1E1A18" />
        <line x1="497" y1="30" x2="497" y2="634" stroke="#F3EADB" strokeOpacity="0.22" strokeWidth="1.2" />
        <line x1="513" y1="30" x2="513" y2="634" stroke="#F3EADB" strokeOpacity="0.22" strokeWidth="1.2" />

        {/* 3. Bottom Perimeter Road (SW Hostels -> Main Entrance) */}
        <rect x="30" y="632" width="1140" height="14" fill="#1E1A18" />
        <line x1="30" y1="632" x2="1170" y2="632" stroke="#F3EADB" strokeOpacity="0.22" strokeWidth="1.2" />
        <line x1="30" y1="646" x2="1170" y2="646" stroke="#F3EADB" strokeOpacity="0.22" strokeWidth="1.2" />

        {/* Subtle road intersection fill patches */}
        <rect x="497" y="400" width="16" height="16" fill="#1E1A18" />
        <rect x="497" y="632" width="16" height="14" fill="#1E1A18" />
      </g>

      {/* ==========================================================================
          FOUR PERIMETER GATES (IBM Plex Mono)
          ========================================================================== */}
      {!compact && (
        <g fontFamily="'IBM Plex Mono', monospace" fontSize="12" fontWeight="600" letterSpacing="1.2" fill="#F3EADB" fillOpacity="0.72">
          <text x="580" y="24">▲ POLYTECHNIC GATE</text>
          <text x="34" y="434">◄ WESTERN GATE</text>
          <text x="1166" y="434" textAnchor="end">TSLAS GATE ►</text>
          <text x="1166" y="622" textAnchor="end">MAIN ENTRANCE ►</text>
        </g>
      )}

      {/* Compass Header */}
      <g fontFamily="'IBM Plex Mono', monospace" fontSize="12" fill="#F3EADB" fillOpacity="0.54" letterSpacing="1.2">
        <text x={compact ? 166 : 38} y={compact ? 124 : 52}>
          {compact ? 'TIET PATIALA · SPORTS QUADRANT' : 'TIET PATIALA · CAMPUS BLUEPRINT · N ↑'}
        </text>
      </g>

      {/* ==========================================================================
          ACTIVE SPORTS VENUES (High-Contrast #F3EADB 55% Outlines + #E58A55 Active)
          ========================================================================== */}

      {/* V-01 Synthetic Track: Vertical 400m oval east of FR hostels, north of E-W Spine */}
      <g className={zoneClass('track', 'outdoor')}>
        <rect x="184" y="196" width="84" height="190" rx="42" fill="#110E0C" stroke="#F3EADB" strokeOpacity="0.58" strokeWidth="1.5" />
        <rect x="196" y="208" width="60" height="166" rx="30" fill="none" stroke="#F3EADB" strokeOpacity="0.34" strokeWidth="1" />
        <rect x="208" y="222" width="36" height="138" rx="18" fill="none" stroke="#E58A55" strokeOpacity="0.45" strokeDasharray="4 4" strokeWidth="1" />
      </g>

      {/* V-02 OAT / COS: Semi-circular amphitheater wedge immediately east of Synthetic Track */}
      <g className={zoneClass('oat', 'outdoor')}>
        <path d="M 276 250 L 332 266 A 64 64 0 0 1 332 334 L 276 350 Z" fill="#110E0C" stroke="#F3EADB" strokeOpacity="0.58" strokeWidth="1.5" />
        <path d="M 288 266 L 320 276 A 44 44 0 0 1 320 324 L 288 334 Z" fill="none" stroke="#E58A55" strokeOpacity="0.48" strokeWidth="1" />
      </g>

      {/* V-03 Cricket Field: Large circular oval with vertical 22-yard pitch, south of Ambaram Hall */}
      <g className={zoneClass('cricket', 'outdoor')}>
        <circle cx="418" cy="178" r="52" fill="#110E0C" stroke="#F3EADB" strokeOpacity="0.58" strokeWidth="1.5" />
        <circle cx="418" cy="178" r="32" fill="none" stroke="#F3EADB" strokeOpacity="0.32" strokeDasharray="4 4" strokeWidth="1" />
        <rect x="413" y="158" width="10" height="40" fill="none" stroke="#E58A55" strokeOpacity="0.68" strokeWidth="1.1" />
      </g>

      {/* V-04 Football Ground & Fete Area: South of Cricket Field, between OAT & Tennis, north of E-W Spine */}
      <g className={zoneClass('football', 'outdoor')}>
        <rect x="348" y="248" width="76" height="140" rx="2" fill="#110E0C" stroke="#F3EADB" strokeOpacity="0.58" strokeWidth="1.5" />
        <line x1="348" y1="318" x2="424" y2="318" stroke="#F3EADB" strokeOpacity="0.34" strokeWidth="1" />
        <circle cx="386" cy="318" r="14" fill="none" stroke="#F3EADB" strokeOpacity="0.34" strokeWidth="1" />
        <rect x="368" y="248" width="36" height="18" fill="none" stroke="#F3EADB" strokeOpacity="0.32" strokeWidth="1" />
        <rect x="368" y="370" width="36" height="18" fill="none" stroke="#F3EADB" strokeOpacity="0.32" strokeWidth="1" />
        {[[348, 248], [424, 248], [348, 388], [424, 388]].map(([cx, cy], idx) => (
          <circle key={idx} cx={cx} cy={cy} r="3.5" fill="#E58A55" fillOpacity="0.86" />
        ))}
      </g>

      {/* V-05 Tennis Courts: East of Football/Fete Area, bordering west edge of N-S Spine */}
      <g className={zoneClass('tennis', 'outdoor')}>
        <rect x="434" y="248" width="52" height="140" rx="2" fill="#110E0C" stroke="#F3EADB" strokeOpacity="0.58" strokeWidth="1.5" />
        <line x1="434" y1="318" x2="486" y2="318" stroke="#E58A55" strokeOpacity="0.62" strokeWidth="1.2" />
        <line x1="442" y1="248" x2="442" y2="388" stroke="#F3EADB" strokeOpacity="0.28" strokeWidth="0.9" />
        <line x1="478" y1="248" x2="478" y2="388" stroke="#F3EADB" strokeOpacity="0.28" strokeWidth="0.9" />
      </g>

      {/* SPORTS COMPLEX ENCLOSURE (Directly east of N-S Spine, west of Vasudha Hall, below Sports Office) */}
      <rect x="522" y="236" width="170" height="152" rx="4" fill="#0E0B0A" stroke="#F3EADB" strokeOpacity="0.32" strokeWidth="1.2" strokeDasharray="5 4" />
      {!compact && (
        <text x="607" y="229" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fontWeight="600" letterSpacing="1" fill="#F3EADB" fillOpacity="0.6">
          SPORTS COMPLEX
        </text>
      )}

      {/* V-06 Outdoor Courts (Basketball & Volleyball) inside Sports Complex West Bay */}
      <g className={zoneClass('courts', 'outdoor')}>
        <rect x="530" y="244" width="68" height="68" rx="2" fill="#110E0C" stroke="#F3EADB" strokeOpacity="0.58" strokeWidth="1.5" />
        <rect x="536" y="250" width="25" height="56" fill="none" stroke="#F3EADB" strokeOpacity="0.34" strokeWidth="0.9" />
        <rect x="567" y="250" width="25" height="56" fill="none" stroke="#F3EADB" strokeOpacity="0.34" strokeWidth="0.9" />
      </g>

      {/* V-07 Indoor Hall (Badminton & Table Tennis) inside Sports Complex East Bay */}
      <g className={zoneClass('indoor', 'indoor')}>
        <rect x="614" y="244" width="70" height="68" rx="2" fill="#110E0C" stroke="#F3EADB" strokeOpacity="0.58" strokeWidth="1.5" />
        <line x1="614" y1="278" x2="684" y2="278" stroke="#E58A55" strokeOpacity="0.55" strokeWidth="1" />
        <rect x="622" y="252" width="22" height="20" fill="none" stroke="#F3EADB" strokeOpacity="0.32" strokeWidth="0.9" />
        <rect x="652" y="284" width="22" height="20" fill="none" stroke="#F3EADB" strokeOpacity="0.32" strokeWidth="0.9" />
      </g>

      {/* Swimming Pool Reference Bay inside Sports Complex South-West Bay */}
      <g opacity={categoryFilter === 'outdoor' ? 0.35 : 0.72}>
        <rect x="530" y="320" width="68" height="60" rx="2" fill="#110E0C" stroke="#F3EADB" strokeOpacity="0.34" strokeWidth="1.1" />
        {[334, 346, 358, 370].map(y => (
          <line key={y} x1="538" y1={y} x2="590" y2={y} stroke="#F3EADB" strokeOpacity="0.18" strokeDasharray="3 3" strokeWidth="0.8" />
        ))}
        <text x="564" y="355" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fill="#F3EADB" fillOpacity="0.46">POOL</text>
      </g>

      {/* V-08 Shooting Range inside Sports Complex South-East Bay */}
      <g className={zoneClass('range', 'indoor')}>
        <rect x="614" y="320" width="70" height="60" rx="2" fill="#110E0C" stroke="#F3EADB" strokeOpacity="0.58" strokeWidth="1.5" />
        {[22, 13, 6].map(r => (
          <circle key={r} cx="649" cy="350" r={r} fill="none" stroke="#E58A55" strokeOpacity="0.52" strokeWidth="1" />
        ))}
      </g>

      {/* ==========================================================================
          INTERACTIVE PULSING PINS & ACCESSIBLE HOTSPOTS
          ========================================================================== */}
      {CAMPUS_VENUES.map(v => {
        const isOn = focusVenue === v.id
        const filterDim = categoryFilter !== 'all' && categoryFilter !== v.category
        const interactive = Boolean(onSelectVenue)
        const pillW = Math.max(88, v.shortLabel.length * 7.6 + 18)

        return (
          <g
            key={v.id}
            className={'tiet-bp__pin' + (isOn ? ' is-on' : '') + (filterDim ? ' is-dim' : '')}
            transform={`translate(${v.pinX}, ${v.pinY})`}
            role={interactive ? 'button' : undefined}
            tabIndex={interactive ? 0 : undefined}
            aria-label={interactive ? `Inspect ${v.name}, ${v.sector}` : undefined}
            aria-pressed={interactive ? activeVenue === v.id : undefined}
            onClick={interactive ? () => onSelectVenue?.(v.id) : undefined}
            onKeyDown={interactive ? e => onPinKey(e, v.id) : undefined}
            onMouseEnter={() => onHoverVenue?.(v.id)}
            onMouseLeave={() => onHoverVenue?.(null)}
            style={interactive ? { cursor: 'pointer' } : undefined}
          >
            {/* Generous transparent hit target for touch & mouse */}
            <circle cx="0" cy="0" r="28" fill="transparent" />
            <circle className="tiet-bp__pulse" cx="0" cy="0" r={isOn ? 18 : 11} fill="none" stroke="#E58A55" strokeWidth={isOn ? 1.8 : 1.1} />
            <circle cx="0" cy="0" r={isOn ? 9 : 6} fill="#0B0908" stroke="#E58A55" strokeWidth="1.8" />
            <circle cx="0" cy="0" r={isOn ? 3.8 : 2.5} fill="#E58A55" />

            <g transform={`translate(0, ${v.labelDy})`}>
              <rect
                x={-pillW / 2}
                y="-12"
                width={pillW}
                height="21"
                rx="4"
                fill={isOn ? '#E58A55' : '#14110F'}
                stroke={isOn ? '#E58A55' : '#F3EADB'}
                strokeOpacity={isOn ? 1 : 0.34}
                strokeWidth="1"
              />
              <text
                x="0"
                y="2.5"
                textAnchor="middle"
                fontFamily="'IBM Plex Mono', monospace"
                fontSize="12"
                fontWeight="600"
                letterSpacing="0.5"
                fill={isOn ? '#0B0908' : '#F3EADB'}
              >
                {v.shortLabel}
              </text>
            </g>
          </g>
        )
      })}

      {/* Floating Event Badge for Hovered / Active Venue */}
      {focusedMeta && (
        <g className="tiet-bp__badge" transform={`translate(${bx}, ${by})`} style={{ pointerEvents: 'none' }}>
          <rect
            x="0"
            y="0"
            width={badgeW}
            height="28"
            rx="6"
            fill="#14110F"
            stroke="#E58A55"
            strokeWidth="1.5"
          />
          <text
            x={badgeW / 2}
            y="18"
            textAnchor="middle"
            fontFamily="'IBM Plex Mono', monospace"
            fontSize="12"
            fontWeight="600"
            letterSpacing="0.6"
            fill="#E58A55"
          >
            {focusedMeta.badge}
          </text>
        </g>
      )}
    </svg>
  )
}
