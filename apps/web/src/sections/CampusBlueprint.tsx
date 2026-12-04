// Spatially accurate dark-mode architectural SVG vector map of Thapar Institute (TIET) Patiala campus.
// Strictly aligned to the real campus geometry: 4 perimeter gates, E-W & N-S spines, hostels, academic core,
// and exact locations of Synthetic Track (Athletics + Football), OAT/COS (Chess, TT, Shooting), Cricket Field,
// Fete Area (Cricket), Tennis Courts, and Sports Complex (Basketball, Volleyball, Indoor Hall [Badminton], Pool).
import type { KeyboardEvent } from 'react'

export type VenueId =
  | 'track'
  | 'oat'
  | 'cricket'
  | 'fete'
  | 'tennis'
  | 'basketball'
  | 'volleyball'
  | 'indoor'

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
    name: 'Synthetic Track + Football Ground',
    shortLabel: 'SYNTHETIC TRACK\n+ FOOTBALL',
    sector: 'East of FR Hostels · North of E–W Spine',
    dims: '400M SYNTHETIC OVAL · CENTER FOOTBALL TURF',
    badge: 'ATHLETICS 7:00 AM · FOOTBALL 9:00 AM · CENTER TURF',
    category: 'outdoor',
    sportIds: ['athletics', 'football'],
    pinX: 226,
    pinY: 288,
    labelDy: -38,
  },
  {
    id: 'oat',
    code: 'V-02',
    name: 'OAT / COS',
    shortLabel: 'OAT / COS',
    sector: 'Central Fest Amphitheater · East of Track',
    dims: 'CHESS · TABLE TENNIS · SHOOTING',
    badge: 'OAT / COS · CHESS · TABLE TENNIS · SHOOTING',
    category: 'indoor',
    sportIds: ['shooting', 'table-tennis', 'chess'],
    pinX: 304,
    pinY: 300,
    labelDy: 34,
  },
  {
    id: 'cricket',
    code: 'V-03',
    name: 'Cricket Field',
    shortLabel: 'CRICKET FIELD',
    sector: 'South of Ambaram Hall · West of N–S Spine',
    dims: 'TURF OVAL · 22-YARD STRIP',
    badge: 'CRICKET · 8:00 AM · MAIN OVAL & MADNESS',
    category: 'outdoor',
    sportIds: ['cricket'],
    pinX: 414,
    pinY: 172,
    labelDy: -30,
  },
  {
    id: 'fete',
    code: 'V-04',
    name: 'Fete Area (Cricket)',
    shortLabel: 'FETE AREA (CRICKET)',
    sector: 'South of Cricket Field · North of E–W Spine',
    dims: 'CRICKET CREASE · OUTFIELD GROUND',
    badge: 'CRICKET · 8:00 AM · FETE AREA GROUND',
    category: 'outdoor',
    sportIds: ['cricket'],
    pinX: 400,
    pinY: 342,
    labelDy: 32,
  },
  {
    id: 'tennis',
    code: 'V-05',
    name: 'Tennis Courts',
    shortLabel: 'TENNIS COURTS',
    sector: 'NE of Fete Area · Below Cricket Field Curve · West Edge of N–S Spine',
    dims: 'HARDCOURTS · SINGLES & DOUBLES',
    badge: 'TENNIS · 11:00 AM · 1 MADNESS CHALLENGE',
    category: 'outdoor',
    sportIds: ['tennis'],
    pinX: 465,
    pinY: 262,
    labelDy: -28,
  },
  {
    id: 'basketball',
    code: 'V-06',
    name: 'Basketball Court',
    shortLabel: 'BASKETBALL',
    sector: 'Sports Complex Top-Left Bay · East of N–S Spine',
    dims: 'OUTDOOR HARDCOURT · 3-POINT KEY',
    badge: 'BASKETBALL · 9:00 AM · 2 MADNESS CHALLENGES',
    category: 'outdoor',
    sportIds: ['basketball'],
    pinX: 562,
    pinY: 278,
    labelDy: -28,
  },
  {
    id: 'volleyball',
    code: 'V-07',
    name: 'Volleyball Court',
    shortLabel: 'VOLLEYBALL',
    sector: 'Sports Complex Top-Right Bay · West of Vasudha Hall',
    dims: 'OUTDOOR COURT · 3M ATTACK LINE',
    badge: 'VOLLEYBALL · 10:00 AM · 2 MADNESS CHALLENGES',
    category: 'outdoor',
    sportIds: ['volleyball'],
    pinX: 650,
    pinY: 278,
    labelDy: -28,
  },
  {
    id: 'indoor',
    code: 'V-08',
    name: 'Indoor Hall',
    shortLabel: 'INDOOR HALL',
    sector: 'Sports Complex Bottom-Right Bay · North of E–W Spine',
    dims: 'BADMINTON COURTS · WOODEN FLOOR',
    badge: 'INDOOR HALL · BADMINTON · 2:00 PM · 1 CHALLENGE',
    category: 'indoor',
    sportIds: ['badminton'],
    pinX: 650,
    pinY: 350,
    labelDy: 28,
  },
] as const

const SPORT_TO_VENUE: Record<string, VenueId> = {
  athletics: 'track',
  football: 'track',
  cricket: 'cricket',
  tennis: 'tennis',
  basketball: 'basketball',
  volleyball: 'volleyball',
  badminton: 'indoor',
  'table-tennis': 'oat',
  shooting: 'oat',
  chess: 'oat',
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
  const viewBox = compact ? '126 105 579 322' : '0 0 1200 680'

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
  const badgeW = focusedMeta ? Math.min(480, Math.max(240, focusedMeta.badge.length * 7.6 + 26)) : 0
  const bx = compact ? 142 : 38
  const by = compact ? 132 : 62
  const grainId = compact ? 'bp-grain-c' : 'bp-grain-f'
  const gridId = compact ? 'bp-grid-c' : 'bp-grid-f'

  return (
    <svg
      className={`tiet-bp ${compact ? 'tiet-bp--compact' : 'tiet-bp--full'} ${className}`.trim()}
      viewBox={viewBox}
      role="img"
      aria-label="Warm parchment architectural blueprint of the Thapar Institute Patiala campus showing gates, roads, hostels, academic core, and URJA sports venues"
    >
      <defs>
        <pattern id={gridId} width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#120E0B" strokeWidth="0.65" strokeOpacity="0.06" />
        </pattern>
        <filter id={grainId} x="0%" y="0%" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="2" stitchTiles="stitch" result="noise" />
          <feColorMatrix type="matrix" values="0 0 0 0 0.07  0 0 0 0 0.05  0 0 0 0 0.04  0 0 0 0.035 0" />
        </filter>
      </defs>

      {/* Archival Warm Parchment Base (#F1E6D2), 6% Coordinate Grid & Subtle Paper Grain */}
      <rect width="1200" height="680" fill="#F1E6D2" />
      <rect x="20" y="20" width="1160" height="640" fill={`url(#${gridId})`} />
      <rect width="1200" height="680" filter={`url(#${grainId})`} style={{ pointerEvents: 'none' }} />
      <rect x="20" y="20" width="1160" height="640" fill="none" stroke="#120E0B" strokeWidth="1.2" strokeOpacity="0.22" />

      {/* ==========================================================================
          CONTEXT LANDMARKS (#E6D9C2 Taupe / #D4DAC4 Sage-Olive Parks)
          ========================================================================== */}
      <g className="tiet-bp__ctx">
        {/* Far-Left Nurseries / Green Belts (#D4DAC4 sage-olive wash) & FR Hostels */}
        <rect x="40" y="42" width="124" height="100" rx="3" fill="#D4DAC4" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
        <rect x="186" y="42" width="154" height="62" rx="3" fill="#E6D9C2" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
        <rect x="186" y="114" width="154" height="68" rx="3" fill="#D4DAC4" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
        {[
          [40, 158, 54, 108, 'FR-D/F'],
          [104, 158, 60, 108, 'FR-E'],
          [40, 276, 54, 112, 'FR-B/C'],
          [104, 276, 60, 112, 'FR-A'],
        ].map(([x, y, w, h, lbl]) => (
          <g key={String(lbl)}>
            <rect x={Number(x)} y={Number(y)} width={Number(w)} height={Number(h)} rx="2" fill="#E6D9C2" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
            <text x={Number(x) + Number(w) / 2} y={Number(y) + Number(h) / 2 + 4} textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="11.5" fill="#5C5146">{lbl}</text>
          </g>
        ))}

        {/* North Center & East Halls / Staff Quarters */}
        <rect x="360" y="54" width="124" height="52" rx="2" fill="#E6D9C2" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
        <text x="422" y="84" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="11.5" fill="#5C5146">AMBARAM HALL</text>

        <rect x="618" y="54" width="88" height="52" rx="2" fill="#E6D9C2" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
        <text x="662" y="84" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="11.5" fill="#5C5146">VIJAY</text>

        <rect x="728" y="42" width="128" height="48" rx="2" fill="#E6D9C2" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
        <text x="792" y="70" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="11.5" fill="#5C5146">POLYTECHNIC</text>

        <path d="M 730 110 H 926 L 966 168 L 916 218 H 730 Z" fill="#E6D9C2" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
        <text x="838" y="168" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="11.5" fill="#5C5146">STAFF QUARTERS</text>

        <rect x="524" y="182" width="76" height="42" rx="2" fill="#E6D9C2" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
        <text x="562" y="207" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="11.5" fill="#5C5146">OFFICE</text>

        {/* Center-East Halls (Vasudha, Ira, Ananta) & Academic Core (CS, LP, Library, Workshop, Venture, TSLAS) */}
        <rect x="702" y="236" width="50" height="152" rx="2" fill="#E6D9C2" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
        <text x="727" y="316" textAnchor="middle" transform="rotate(-90 727 316)" fontFamily="'IBM Plex Mono', monospace" fontSize="11.5" fill="#5C5146">VASUDHA</text>

        <rect x="758" y="236" width="70" height="70" rx="2" fill="#E6D9C2" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
        <text x="793" y="275" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="11.5" fill="#5C5146">IRA</text>

        <rect x="758" y="318" width="70" height="70" rx="2" fill="#E6D9C2" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
        <text x="793" y="357" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="11.5" fill="#5C5146">ANANTA</text>

        <rect x="842" y="236" width="150" height="96" rx="2" fill="#E6D9C2" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
        <text x="917" y="288" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="11.5" fill="#5C5146">CS BLOCK</text>

        <rect x="842" y="342" width="72" height="46" rx="2" fill="#E6D9C2" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
        <text x="878" y="369" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="11.5" fill="#5C5146">LP</text>

        <rect x="920" y="342" width="72" height="46" rx="2" fill="#E6D9C2" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
        <text x="956" y="369" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="11.5" fill="#5C5146">LIBRARY</text>

        <rect x="1006" y="320" width="146" height="68" rx="2" fill="#E6D9C2" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
        <text x="1079" y="358" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="11.5" fill="#5C5146">MECH WORKSHOP</text>

        <rect x="1070" y="242" width="82" height="68" rx="2" fill="#E6D9C2" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
        <text x="1111" y="280" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="11.5" fill="#5C5146">VENTURE</text>

        <rect x="1018" y="102" width="138" height="128" rx="2" fill="#E6D9C2" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
        <text x="1087" y="170" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="11.5" fill="#5C5146">TSLAS</text>

        {/* Southwest Hostels Row 1 (Anantam, Tejas, Vyan) */}
        <rect x="128" y="428" width="118" height="92" rx="2" fill="#E6D9C2" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
        <text x="187" y="478" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="11.5" fill="#5C5146">ANANTAM</text>

        <rect x="300" y="428" width="90" height="92" rx="2" fill="#E6D9C2" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
        <text x="345" y="478" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="11.5" fill="#5C5146">TEJAS</text>

        <rect x="400" y="428" width="90" height="92" rx="2" fill="#E6D9C2" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
        <text x="445" y="478" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="11.5" fill="#5C5146">VYAN</text>

        {/* Southwest Hostels Row 2 (Neeram, Prithvi, Vyom, Amritam, Agira) */}
        {[
          [40, 'NEERAM'],
          [132, 'PRITHVI'],
          [224, 'VYOM'],
          [316, 'AMRITAM'],
          [408, 'AGIRA'],
        ].map(([x, lbl]) => (
          <g key={String(lbl)}>
            <rect x={Number(x)} y="544" width="82" height="76" rx="2" fill="#E6D9C2" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
            <text x={Number(x) + 41} y="586" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="11.5" fill="#5C5146">{lbl}</text>
          </g>
        ))}

        {/* South-Central (Central Park in sage-olive, Food Court, Hostel PG, Varni, TAN, G Block) */}
        <rect x="522" y="428" width="152" height="106" rx="2" fill="#D4DAC4" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
        <text x="598" y="484" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="11.5" fill="#4D5442">CENTRAL PARK</text>

        <rect x="684" y="428" width="78" height="54" rx="2" fill="#E6D9C2" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
        <text x="723" y="459" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="11.5" fill="#5C5146">FOOD CT</text>

        <rect x="684" y="492" width="78" height="52" rx="2" fill="#E6D9C2" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
        <text x="723" y="522" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="11.5" fill="#5C5146">TAN</text>

        <rect x="522" y="544" width="90" height="76" rx="2" fill="#E6D9C2" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
        <text x="567" y="586" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="11.5" fill="#5C5146">PG HALL</text>

        <rect x="622" y="544" width="90" height="76" rx="2" fill="#E6D9C2" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
        <text x="667" y="586" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="11.5" fill="#5C5146">VARNI</text>

        <rect x="772" y="428" width="88" height="76" rx="2" fill="#E6D9C2" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
        <text x="816" y="470" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="11.5" fill="#5C5146">G BLOCK</text>

        {/* Southeast Academic Core & Main Audi */}
        <rect x="892" y="428" width="258" height="122" rx="2" fill="#E6D9C2" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
        <text x="1021" y="494" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="11.5" fill="#5C5146">E · F · B · H BLOCKS</text>

        <rect x="1010" y="562" width="110" height="58" rx="2" fill="#E6D9C2" stroke="#120E0B" strokeOpacity="0.18" strokeWidth="1" />
        <text x="1065" y="595" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="11.5" fill="#5C5146">MAIN AUDI</text>
      </g>

      {/* ==========================================================================
          SANDSTONE DOUBLE-LINE ROADS (#E2D3B8 fill, #120E0B 22% border)
          ========================================================================== */}
      <g className="tiet-bp__roads">
        <path d="M 350 36 H 710" fill="none" stroke="#E2D3B8" strokeWidth="12" />
        <path d="M 350 30 H 710 M 350 42 H 710" fill="none" stroke="#120E0B" strokeOpacity="0.22" strokeWidth="1" />

        <path d="M 40 532 H 497 M 876 416 V 632" fill="none" stroke="#E2D3B8" strokeWidth="10" />
        <path d="M 40 527 H 497 M 40 537 H 497 M 871 416 V 632 M 881 416 V 632" fill="none" stroke="#120E0B" strokeOpacity="0.2" strokeWidth="1" />

        {/* 1. Main East-West Spine (Western Gate -> TSLAS Gate) */}
        <rect x="30" y="400" width="1140" height="16" fill="#E2D3B8" />
        <line x1="30" y1="400" x2="1170" y2="400" stroke="#120E0B" strokeOpacity="0.24" strokeWidth="1.2" />
        <line x1="30" y1="416" x2="1170" y2="416" stroke="#120E0B" strokeOpacity="0.24" strokeWidth="1.2" />

        {/* 2. Main North-South Spine (Polytechnic Gate -> Bottom Perimeter) */}
        <rect x="497" y="30" width="16" height="604" fill="#E2D3B8" />
        <line x1="497" y1="30" x2="497" y2="634" stroke="#120E0B" strokeOpacity="0.24" strokeWidth="1.2" />
        <line x1="513" y1="30" x2="513" y2="634" stroke="#120E0B" strokeOpacity="0.24" strokeWidth="1.2" />

        {/* 3. Bottom Perimeter Road (SW Hostels -> Main Entrance) */}
        <rect x="30" y="632" width="1140" height="14" fill="#E2D3B8" />
        <line x1="30" y1="632" x2="1170" y2="632" stroke="#120E0B" strokeOpacity="0.24" strokeWidth="1.2" />
        <line x1="30" y1="646" x2="1170" y2="646" stroke="#120E0B" strokeOpacity="0.24" strokeWidth="1.2" />

        <rect x="497" y="400" width="16" height="16" fill="#E2D3B8" />
        <rect x="497" y="632" width="16" height="14" fill="#E2D3B8" />
      </g>

      {/* ==========================================================================
          FOUR PERIMETER GATES (AAA Contrast #120E0B)
          ========================================================================== */}
      {!compact && (
        <g fontFamily="'IBM Plex Mono', monospace" fontSize="12" fontWeight="700" letterSpacing="1.2" fill="#120E0B" fillOpacity="0.82">
          <text x="580" y="24">▲ POLYTECHNIC GATE</text>
          <text x="34" y="434">◄ WESTERN GATE</text>
          <text x="1166" y="434" textAnchor="end">TSLAS GATE ►</text>
          <text x="1166" y="622" textAnchor="end">MAIN ENTRANCE ►</text>
        </g>
      )}

      {/* Compass Header */}
      <g fontFamily="'IBM Plex Mono', monospace" fontSize="12" fontWeight="600" fill="#120E0B" fillOpacity="0.68" letterSpacing="1.2">
        <text x={compact ? 142 : 38} y={compact ? 124 : 52}>
          {compact ? 'TIET PATIALA · SPORTS QUADRANT' : 'TIET PATIALA · CAMPUS BLUEPRINT · N ↑'}
        </text>
      </g>

      {/* ==========================================================================
          ACTIVE SPORTS VENUES (Architectural Tinted Grounds + #120E0B/#A8481C Markings)
          ========================================================================== */}

      {/* V-01 Synthetic Track: Burnt terracotta oval + sage-turf Football center */}
      <g className={zoneClass('track', 'outdoor')}>
        <rect x="184" y="196" width="84" height="190" rx="42" fill="#C86A3B" fillOpacity="0.28" stroke="#A8481C" strokeOpacity="0.88" strokeWidth="1.6" />
        <rect x="196" y="208" width="60" height="166" rx="30" fill="none" stroke="#A8481C" strokeOpacity="0.52" strokeWidth="1" />
        <rect x="208" y="222" width="36" height="138" rx="18" fill="#C6D1B4" stroke="#120E0B" strokeOpacity="0.45" strokeDasharray="4 4" strokeWidth="1" />
        <line x1="209" y1="291" x2="243" y2="291" stroke="#120E0B" strokeOpacity="0.48" strokeWidth="1" />
        <circle cx="226" cy="291" r="10" fill="none" stroke="#120E0B" strokeOpacity="0.48" strokeWidth="1" />
      </g>

      {/* V-02 OAT / COS: Warm bronze amphitheater (Chess, TT, Shooting) */}
      <g className={zoneClass('oat', 'indoor')}>
        <path d="M 276 250 L 332 266 A 64 64 0 0 1 332 334 L 276 350 Z" fill="#D9C09E" stroke="#A8481C" strokeOpacity="0.65" strokeWidth="1.5" />
        <path d="M 288 266 L 320 276 A 44 44 0 0 1 320 324 L 288 334 Z" fill="none" stroke="#A8481C" strokeOpacity="0.52" strokeWidth="1" />
      </g>

      {/* V-03 Cricket Field: Heritage turf green circular oval with 22-yard pitch */}
      <g className={zoneClass('cricket', 'outdoor')}>
        <circle cx="414" cy="172" r="52" fill="#C6D1B4" stroke="#120E0B" strokeOpacity="0.55" strokeWidth="1.5" />
        <circle cx="414" cy="172" r="32" fill="none" stroke="#120E0B" strokeOpacity="0.38" strokeDasharray="4 4" strokeWidth="1" />
        <rect x="409" y="152" width="10" height="40" fill="#DFC8A6" stroke="#120E0B" strokeOpacity="0.58" strokeWidth="1.1" />
      </g>

      {/* V-04 Fete Area (Cricket): Heritage turf green ground south of Cricket Field */}
      <g className={zoneClass('fete', 'outdoor')}>
        <path
          d="M 344 236 H 434 V 298 H 488 V 388 H 344 Z"
          fill="#C6D1B4"
          stroke="#120E0B"
          strokeOpacity="0.55"
          strokeWidth="1.5"
        />
        <circle cx="389" cy="316" r="34" fill="none" stroke="#120E0B" strokeOpacity="0.38" strokeDasharray="4 4" strokeWidth="1" />
        <rect x="384" y="296" width="10" height="40" fill="#DFC8A6" stroke="#120E0B" strokeOpacity="0.58" strokeWidth="1.1" />
        <line x1="378" y1="302" x2="400" y2="302" stroke="#120E0B" strokeOpacity="0.52" strokeWidth="1" />
        <line x1="378" y1="330" x2="400" y2="330" stroke="#120E0B" strokeOpacity="0.52" strokeWidth="1" />
      </g>

      {/* V-05 Tennis Courts: Warm clay court fill nestled between Fete Area & Cricket Field */}
      <g className={zoneClass('tennis', 'outdoor')}>
        <rect x="442" y="234" width="46" height="56" rx="2" fill="#D8B892" stroke="#120E0B" strokeOpacity="0.58" strokeWidth="1.5" />
        <line x1="442" y1="262" x2="488" y2="262" stroke="#A8481C" strokeOpacity="0.78" strokeWidth="1.3" />
        <line x1="448" y1="234" x2="448" y2="290" stroke="#120E0B" strokeOpacity="0.45" strokeWidth="0.9" />
        <line x1="482" y1="234" x2="482" y2="290" stroke="#120E0B" strokeOpacity="0.45" strokeWidth="0.9" />
        <line x1="465" y1="244" x2="465" y2="280" stroke="#120E0B" strokeOpacity="0.4" strokeWidth="0.9" />
        <line x1="448" y1="244" x2="482" y2="244" stroke="#120E0B" strokeOpacity="0.42" strokeWidth="0.9" />
        <line x1="448" y1="280" x2="482" y2="280" stroke="#120E0B" strokeOpacity="0.42" strokeWidth="0.9" />
      </g>

      {/* SPORTS COMPLEX ENCLOSURE */}
      <rect x="522" y="236" width="170" height="152" rx="4" fill="#EAE0CC" stroke="#120E0B" strokeOpacity="0.28" strokeWidth="1.2" strokeDasharray="5 4" />
      {!compact && (
        <text x="607" y="220" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="12" fontWeight="700" letterSpacing="1" fill="#120E0B" fillOpacity="0.72">
          SPORTS COMPLEX
        </text>
      )}

      {/* V-06 Basketball Court inside Sports Complex Top-Left Quadrant */}
      <g className={zoneClass('basketball', 'outdoor')}>
        <rect x="530" y="244" width="68" height="68" rx="2" fill="#D8B892" stroke="#120E0B" strokeOpacity="0.58" strokeWidth="1.5" />
        <line x1="530" y1="278" x2="598" y2="278" stroke="#120E0B" strokeOpacity="0.45" strokeWidth="1" />
        <circle cx="564" cy="278" r="9" fill="none" stroke="#A8481C" strokeOpacity="0.78" strokeWidth="1.1" />
        <path d="M 552 244 V 256 A 12 12 0 0 0 576 256 V 244" fill="none" stroke="#120E0B" strokeOpacity="0.45" strokeWidth="0.9" />
        <path d="M 552 312 V 300 A 12 12 0 0 1 576 300 V 312" fill="none" stroke="#120E0B" strokeOpacity="0.45" strokeWidth="0.9" />
      </g>

      {/* V-07 Volleyball Court inside Sports Complex Top-Right Quadrant */}
      <g className={zoneClass('volleyball', 'outdoor')}>
        <rect x="614" y="244" width="70" height="68" rx="2" fill="#DFC8A6" stroke="#120E0B" strokeOpacity="0.58" strokeWidth="1.5" />
        <line x1="614" y1="278" x2="684" y2="278" stroke="#A8481C" strokeOpacity="0.82" strokeWidth="1.3" />
        <line x1="614" y1="264" x2="684" y2="264" stroke="#120E0B" strokeOpacity="0.42" strokeDasharray="3 3" strokeWidth="0.9" />
        <line x1="614" y1="292" x2="684" y2="292" stroke="#120E0B" strokeOpacity="0.42" strokeDasharray="3 3" strokeWidth="0.9" />
        <rect x="622" y="250" width="54" height="56" fill="none" stroke="#120E0B" strokeOpacity="0.45" strokeWidth="0.9" />
      </g>

      {/* Swimming Pool Reference Bay inside Sports Complex Bottom-Left Quadrant (Muted Non-Interactive Landmark) */}
      <g aria-hidden="true" style={{ pointerEvents: 'none' }}>
        <rect x="530" y="320" width="68" height="60" rx="2" fill="#E6D9C2" stroke="#120E0B" strokeOpacity="0.22" strokeWidth="1" />
        {[334, 346, 358, 370].map(y => (
          <line key={y} x1="538" y1={y} x2="590" y2={y} stroke="#120E0B" strokeOpacity="0.16" strokeDasharray="3 3" strokeWidth="0.8" />
        ))}
        <text x="564" y="355" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace" fontSize="11" fill="#5C5146">POOL</text>
      </g>

      {/* V-08 Indoor Hall (Badminton) inside Sports Complex Bottom-Right Quadrant */}
      <g className={zoneClass('indoor', 'indoor')}>
        <rect x="614" y="320" width="70" height="60" rx="2" fill="#DFC8A6" stroke="#120E0B" strokeOpacity="0.58" strokeWidth="1.5" />
        <line x1="649" y1="320" x2="649" y2="380" stroke="#A8481C" strokeOpacity="0.78" strokeWidth="1.2" />
        <rect x="622" y="326" width="54" height="48" fill="none" stroke="#120E0B" strokeOpacity="0.45" strokeWidth="0.9" />
        <line x1="636" y1="326" x2="636" y2="374" stroke="#120E0B" strokeOpacity="0.38" strokeWidth="0.9" />
        <line x1="662" y1="326" x2="662" y2="374" stroke="#120E0B" strokeOpacity="0.38" strokeWidth="0.9" />
        <line x1="622" y1="350" x2="676" y2="350" stroke="#120E0B" strokeOpacity="0.38" strokeWidth="0.9" />
      </g>

      {/* ==========================================================================
          INTERACTIVE PULSING PINS (#A8481C Terracotta + #120E0B Pill Badges)
          ========================================================================== */}
      {CAMPUS_VENUES.map(v => {
        const isOn = focusVenue === v.id
        const filterDim = categoryFilter !== 'all' && categoryFilter !== v.category
        const interactive = Boolean(onSelectVenue)
        const lines = v.shortLabel.split('\n')
        const maxLen = Math.max(...lines.map(l => l.length))
        const pillW = Math.max(76, maxLen * 6.9 + 14)
        const multi = lines.length > 1
        const pillH = multi ? 32 : 21
        const pillY = multi ? -19 : -12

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
            <circle cx="0" cy="0" r="28" fill="transparent" />
            <circle className="tiet-bp__pulse" cx="0" cy="0" r={isOn ? 18 : 11} fill="none" stroke="#A8481C" strokeWidth={isOn ? 2 : 1.2} />
            <circle cx="0" cy="0" r={isOn ? 9 : 6} fill="#F1E6D2" stroke="#A8481C" strokeWidth="2" />
            <circle cx="0" cy="0" r={isOn ? 4 : 2.8} fill={isOn ? '#A8481C' : '#D9733B'} />

            <g transform={`translate(0, ${v.labelDy})`}>
              <rect
                x={-pillW / 2}
                y={pillY}
                width={pillW}
                height={pillH}
                rx="4"
                fill={isOn ? '#A8481C' : '#120E0B'}
                stroke={isOn ? '#120E0B' : '#A8481C'}
                strokeOpacity={isOn ? 0.9 : 0.4}
                strokeWidth="1"
              />
              <text
                x="0"
                y={multi ? 0 : 2.5}
                textAnchor="middle"
                fontFamily="'IBM Plex Mono', monospace"
                fontSize="11"
                fontWeight="600"
                letterSpacing="0.45"
                fill="#F1E6D2"
              >
                {multi ? lines.map((ln, idx) => (
                  <tspan
                    key={idx}
                    x="0"
                    dy={idx === 0 ? -4.5 : 12.5}
                    fontSize={idx === 0 ? 10.5 : 9.8}
                    opacity={idx === 0 || isOn ? 1 : 0.88}
                  >
                    {ln}
                  </tspan>
                )) : lines[0]}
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
            fill="#120E0B"
            stroke="#A8481C"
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
            fill="#F1E6D2"
          >
            {focusedMeta.badge}
          </text>
        </g>
      )}
    </svg>
  )
}
