import { useId } from 'react'
import type { MerchVariant } from '../../data/goodiesCatalog'

// High-craft editorial studio vector mockups in the URJA obsidian / ivory / amber palette.
// Pure inline SVG — zero external asset failures, sharp at any DPR, theme-aware.
export function MerchArtwork({ variant, hero = false }: { variant: MerchVariant; hero?: boolean }) {
  const uid = useId().replace(/:/g, '')
  const bg = `bg-${uid}`
  const body = `body-${uid}`
  const sheen = `sheen-${uid}`
  const acc = `acc-${uid}`

  return (
    <svg
      className={'mg-art' + (hero ? ' is-hero' : '')}
      viewBox="0 0 400 300"
      role="img"
      aria-label={`Studio illustration of URJA '27 ${variant}`}
    >
      <defs>
        <radialGradient id={bg} cx="50%" cy="42%" r="60%">
          <stop offset="0%" stopColor="var(--gd-glow)" />
          <stop offset="100%" stopColor="var(--gd-stage-bg)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={body} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#26201C" />
          <stop offset="52%" stopColor="#171310" />
          <stop offset="100%" stopColor="#0D0B09" />
        </linearGradient>
        <linearGradient id={sheen} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#F3EADB" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#F3EADB" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={acc} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#E88B4D" />
          <stop offset="100%" stopColor="#B84A18" />
        </linearGradient>
      </defs>

      {/* Studio backdrop & subtle architectural crosshairs */}
      <rect width="400" height="300" fill={`url(#${bg})`} />
      <g stroke="var(--gd-grid)" strokeWidth="1" opacity="0.7">
        <line x1="28" y1="28" x2="48" y2="28" />
        <line x1="28" y1="28" x2="28" y2="48" />
        <line x1="372" y1="272" x2="352" y2="272" />
        <line x1="372" y1="272" x2="372" y2="252" />
      </g>
      <ellipse cx="200" cy="258" rx="92" ry="12" fill="#000000" opacity="0.28" />

      {variant === 'hoodie' && (
        <g transform="translate(0, -4)">
          {/* Sleeves */}
          <path d="M132 76 L86 112 L74 206 L106 210 L122 146 Z" fill={`url(#${body})`} stroke="#3A312A" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M268 76 L314 112 L326 206 L294 210 L278 146 Z" fill={`url(#${body})`} stroke="#3A312A" strokeWidth="1.5" strokeLinejoin="round" />
          {/* Cuffs */}
          <rect x="73" y="200" width="33" height="12" rx="3" fill="#100D0B" stroke="#3A312A" strokeWidth="1" />
          <rect x="294" y="200" width="33" height="12" rx="3" fill="#100D0B" stroke="#3A312A" strokeWidth="1" />
          {/* Main torso */}
          <path d="M126 76 Q160 66 200 66 Q240 66 274 76 L278 232 Q278 242 268 242 L132 242 Q122 242 122 232 Z" fill={`url(#${body})`} stroke="#453A32" strokeWidth="1.6" strokeLinejoin="round" />
          {/* Lighting sheen */}
          <path d="M128 78 Q160 68 200 68 Q224 68 248 73 L228 240 L126 240 Z" fill={`url(#${sheen})`} />
          {/* Hem band */}
          <rect x="122" y="226" width="156" height="16" rx="3" fill="#100D0B" stroke="#3A312A" strokeWidth="1" />
          {/* Structured hood */}
          <path d="M148 74 Q146 30 200 28 Q254 30 252 74 Q228 96 200 96 Q172 96 148 74 Z" fill="#1D1814" stroke="#453A32" strokeWidth="1.6" />
          <path d="M168 72 Q174 44 200 42 Q226 44 232 72 Q216 86 200 86 Q184 86 168 72 Z" fill="#0B0908" stroke="#2E2620" strokeWidth="1" />
          {/* Drawstrings */}
          <line x1="186" y1="88" x2="184" y2="128" stroke="#F3EADB" strokeWidth="2" strokeLinecap="round" opacity="0.72" />
          <line x1="214" y1="88" x2="216" y2="124" stroke="#F3EADB" strokeWidth="2" strokeLinecap="round" opacity="0.72" />
          <rect x="182" y="126" width="4" height="6" rx="1" fill="#D98A4E" />
          <rect x="214" y="122" width="4" height="6" rx="1" fill="#D98A4E" />
          {/* Kangaroo pocket */}
          <path d="M150 176 L250 176 L260 212 L140 212 Z" fill="#14110F" stroke="#332B24" strokeWidth="1.2" strokeLinejoin="round" />
          {/* Spine & chest varsity typography */}
          <text x="200" y="138" textAnchor="middle" fill="#F3EADB" fontFamily="Barlow Condensed, sans-serif" fontWeight="800" fontSize="29" letterSpacing="2">URJA ’27</text>
          <line x1="168" y1="146" x2="232" y2="146" stroke="#D98A4E" strokeWidth="2" />
          <text x="200" y="160" textAnchor="middle" fill="#D98A4E" fontFamily="IBM Plex Mono, monospace" fontWeight="500" fontSize="8.5" letterSpacing="2.4">TIET · PATIALA</text>
          {/* Woven terracotta hem tag */}
          <rect x="234" y="220" width="24" height="10" rx="1.5" fill={`url(#${acc})`} />
          <text x="246" y="227.5" textAnchor="middle" fill="#FFFDF9" fontFamily="IBM Plex Mono, monospace" fontWeight="700" fontSize="5.5" letterSpacing="0.8">U27</text>
        </g>
      )}

      {variant === 'jersey' && (
        <g transform="translate(0, 2)">
          {/* Sleeves */}
          <path d="M134 62 L84 96 L104 140 L132 124 Z" fill={`url(#${body})`} stroke="#40362E" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M266 62 L316 96 L296 140 L268 124 Z" fill={`url(#${body})`} stroke="#40362E" strokeWidth="1.5" strokeLinejoin="round" />
          {/* Sleeve amber cuffs */}
          <line x1="88" y1="100" x2="108" y2="136" stroke="#D98A4E" strokeWidth="4" strokeLinecap="round" />
          <line x1="312" y1="100" x2="292" y2="136" stroke="#D98A4E" strokeWidth="4" strokeLinecap="round" />
          {/* Torso */}
          <path d="M132 60 L170 48 L200 72 L230 48 L268 60 L266 238 L134 238 Z" fill={`url(#${body})`} stroke="#453A32" strokeWidth="1.6" strokeLinejoin="round" />
          {/* Diagonal amber racing stripe */}
          <polygon points="134,154 266,94 266,120 134,180" fill={`url(#${acc})`} opacity="0.92" />
          <polygon points="134,188 266,128 266,134 134,194" fill="#F3EADB" opacity="0.4" />
          {/* V-neck collar */}
          <path d="M170 48 L200 78 L230 48" fill="none" stroke="#D98A4E" strokeWidth="4" strokeLinejoin="round" />
          {/* Jersey number & crest */}
          <text x="200" y="138" textAnchor="middle" fill="#F3EADB" fontFamily="Barlow Condensed, sans-serif" fontWeight="800" fontSize="54" letterSpacing="-1">27</text>
          <text x="200" y="210" textAnchor="middle" fill="#F3EADB" fontFamily="IBM Plex Mono, monospace" fontSize="8" letterSpacing="2.2" opacity="0.78">URJA ARENA</text>
          <rect x="232" y="70" width="16" height="16" rx="2" fill="none" stroke="#F3EADB" strokeWidth="1.2" opacity="0.75" />
          <text x="240" y="81" textAnchor="middle" fill="#F3EADB" fontFamily="IBM Plex Mono, monospace" fontWeight="700" fontSize="6.5">TI</text>
        </g>
      )}

      {variant === 'tee' && (
        <g transform="translate(0, 6)">
          {/* Oversized drop-shoulder sleeves */}
          <path d="M126 62 L74 96 L92 152 L128 134 Z" fill={`url(#${body})`} stroke="#40362E" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M274 62 L326 96 L308 152 L272 134 Z" fill={`url(#${body})`} stroke="#40362E" strokeWidth="1.5" strokeLinejoin="round" />
          {/* Boxy tee body */}
          <path d="M126 60 Q164 46 200 46 Q236 46 274 60 L274 234 L126 234 Z" fill={`url(#${body})`} stroke="#453A32" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M128 62 Q164 48 200 48 L220 232 L128 232 Z" fill={`url(#${sheen})`} />
          {/* Crew neck */}
          <path d="M170 50 Q200 72 230 50" fill="#0D0B09" stroke="#453A32" strokeWidth="2.4" />
          {/* Back editorial era stack */}
          <rect x="158" y="96" width="84" height="92" fill="none" stroke="#F3EADB" strokeOpacity="0.24" strokeWidth="1" />
          <text x="200" y="122" textAnchor="middle" fill="#F3EADB" fontFamily="Barlow Condensed, sans-serif" fontWeight="800" fontSize="22" letterSpacing="2">URJA ’27</text>
          <line x1="168" y1="130" x2="232" y2="130" stroke="#D98A4E" strokeWidth="1.5" />
          <text x="200" y="146" textAnchor="middle" fill="#F3EADB" opacity="0.72" fontFamily="IBM Plex Mono, monospace" fontSize="7" letterSpacing="2">AADI</text>
          <text x="200" y="159" textAnchor="middle" fill="#F3EADB" opacity="0.72" fontFamily="IBM Plex Mono, monospace" fontSize="7" letterSpacing="2">VIRASAT</text>
          <text x="200" y="172" textAnchor="middle" fill="#F3EADB" opacity="0.72" fontFamily="IBM Plex Mono, monospace" fontSize="7" letterSpacing="2">UDAAN</text>
          <text x="200" y="185" textAnchor="middle" fill="#D98A4E" fontFamily="IBM Plex Mono, monospace" fontSize="7" letterSpacing="2">VIJAY</text>
          <line x1="126" y1="224" x2="274" y2="224" stroke="#362E28" strokeWidth="1" strokeDasharray="3 3" />
        </g>
      )}

      {variant === 'bottle' && (
        <g transform="translate(0, 2)">
          {/* Carry loop */}
          <path d="M180 56 Q200 22 220 56" fill="none" stroke="#3A312A" strokeWidth="8" strokeLinecap="round" />
          <path d="M180 56 Q200 26 220 56" fill="none" stroke="#5A4C41" strokeWidth="1.5" strokeLinecap="round" />
          {/* Steel cap */}
          <rect x="172" y="54" width="56" height="22" rx="4" fill="#1E1916" stroke="#4D4138" strokeWidth="1.4" />
          <rect x="172" y="68" width="56" height="4" fill="#D98A4E" />
          {/* Neck */}
          <path d="M174 76 L160 100 L240 100 L226 76 Z" fill="#181411" stroke="#3A312A" strokeWidth="1.4" />
          {/* Main matte cylinder */}
          <rect x="158" y="98" width="84" height="148" rx="14" fill={`url(#${body})`} stroke="#4A3F36" strokeWidth="1.6" />
          {/* Cylinder specular sheen */}
          <rect x="170" y="102" width="16" height="140" rx="8" fill={`url(#${sheen})`} opacity="0.7" />
          {/* Laser-etched vertical URJA mark */}
          <g transform="translate(200, 174) rotate(-90)">
            <text x="0" y="5" textAnchor="middle" fill="#F3EADB" opacity="0.88" fontFamily="Barlow Condensed, sans-serif" fontWeight="800" fontSize="22" letterSpacing="4">URJA ’27</text>
          </g>
          <text x="200" y="232" textAnchor="middle" fill="#D98A4E" fontFamily="IBM Plex Mono, monospace" fontSize="7" letterSpacing="1.8">750 ML</text>
        </g>
      )}

      {variant === 'cap' && (
        <g transform="translate(0, 14)">
          {/* Curved visor / brim */}
          <path d="M88 188 Q162 214 298 182 Q278 164 218 164 L118 168 Q94 172 88 188 Z" fill="#120F0D" stroke="#453A32" strokeWidth="1.6" />
          <path d="M98 186 Q164 206 286 180" fill="none" stroke="#3A312A" strokeWidth="1" strokeDasharray="3 3" />
          {/* 6-panel crown */}
          <path d="M114 172 Q112 96 196 86 Q272 80 286 168 L220 176 L114 172 Z" fill={`url(#${body})`} stroke="#453A32" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M116 170 Q114 98 196 88 Q210 120 206 174 Z" fill={`url(#${sheen})`} opacity="0.8" />
          {/* Panel seam lines */}
          <path d="M196 86 Q180 126 178 174" fill="none" stroke="#3A312A" strokeWidth="1.2" />
          <path d="M196 86 Q226 122 238 172" fill="none" stroke="#3A312A" strokeWidth="1.2" />
          {/* Top button */}
          <ellipse cx="196" cy="84" rx="8" ry="4" fill="#2A231E" stroke="#453A32" strokeWidth="1" />
          {/* Raised terracotta U27 stitch */}
          <text x="208" y="146" textAnchor="middle" fill="#D98A4E" fontFamily="Barlow Condensed, sans-serif" fontWeight="800" fontSize="34" letterSpacing="1">U27</text>
          <text x="208" y="159" textAnchor="middle" fill="#F3EADB" opacity="0.68" fontFamily="IBM Plex Mono, monospace" fontSize="6.5" letterSpacing="2">TIET</text>
        </g>
      )}

      {variant === 'tote' && (
        <g transform="translate(0, 2)">
          {/* Back handle */}
          <path d="M168 108 Q168 48 200 48 Q232 48 232 108" fill="none" stroke="#2D2620" strokeWidth="10" strokeLinecap="round" />
          {/* Front handle */}
          <path d="M158 112 Q158 58 200 58 Q242 58 242 112" fill="none" stroke="#CFC4B2" strokeWidth="9" strokeLinecap="round" />
          <path d="M158 112 Q158 58 200 58 Q242 58 242 112" fill="none" stroke="#181411" strokeWidth="1" strokeDasharray="3 3" opacity="0.4" />
          {/* Heavy natural canvas bag body */}
          <path d="M124 106 L276 106 L266 244 Q265 250 258 250 L142 250 Q135 250 134 244 Z" fill="#E8DFD0" stroke="#A69A88" strokeWidth="1.6" strokeLinejoin="round" />
          {/* Subtle gusset shadow */}
          <path d="M244 106 L276 106 L266 244 Q265 250 258 250 L238 250 Z" fill="#D4C9B6" opacity="0.7" />
          {/* Top hem reinforcement */}
          <rect x="124" y="106" width="152" height="14" fill="#DDD2C0" stroke="#A69A88" strokeWidth="1" />
          {/* Printed obsidian mark */}
          <text x="200" y="172" textAnchor="middle" fill="#181411" fontFamily="Barlow Condensed, sans-serif" fontWeight="800" fontSize="34" letterSpacing="2">URJA</text>
          <text x="200" y="190" textAnchor="middle" fill="#B84A18" fontFamily="IBM Plex Mono, monospace" fontWeight="700" fontSize="9.5" letterSpacing="3">2027</text>
          <line x1="158" y1="202" x2="242" y2="202" stroke="#181411" strokeWidth="1.2" opacity="0.35" />
          <text x="200" y="216" textAnchor="middle" fill="#524940" fontFamily="IBM Plex Mono, monospace" fontSize="7" letterSpacing="1.8">ATHLETE CARRY</text>
        </g>
      )}

      {variant === 'wristband' && (
        <g transform="translate(0, 6)">
          {/* Matte lanyard loop */}
          <path d="M126 52 L176 184 L196 184 L148 48 Z" fill="#1D1814" stroke="#453A32" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M274 52 L224 184 L204 184 L252 48 Z" fill="#171310" stroke="#453A32" strokeWidth="1.2" strokeLinejoin="round" />
          {/* Lanyard clasp */}
          <rect x="184" y="182" width="32" height="14" rx="2" fill="#D98A4E" />
          <rect x="192" y="196" width="16" height="16" rx="4" fill="none" stroke="#8C7E71" strokeWidth="2.4" />
          {/* All-access pass tag */}
          <rect x="166" y="210" width="68" height="44" rx="4" fill="#14110F" stroke="#453A32" strokeWidth="1.4" />
          <text x="200" y="232" textAnchor="middle" fill="#F3EADB" fontFamily="Barlow Condensed, sans-serif" fontWeight="800" fontSize="15" letterSpacing="1.5">URJA ’27</text>
          <text x="200" y="244" textAnchor="middle" fill="#D98A4E" fontFamily="IBM Plex Mono, monospace" fontSize="6" letterSpacing="1.6">ARENA PASS</text>
          {/* Woven jacquard amber wristband */}
          <g transform="translate(96, 118) rotate(-8)">
            <rect x="0" y="0" width="208" height="36" rx="18" fill={`url(#${acc})`} stroke="#8C3812" strokeWidth="1.4" />
            <line x1="18" y1="6" x2="190" y2="6" stroke="#FFFDF9" strokeWidth="1" opacity="0.32" />
            <line x1="18" y1="30" x2="190" y2="30" stroke="#FFFDF9" strokeWidth="1" opacity="0.32" />
            <text x="104" y="24" textAnchor="middle" fill="#FFFDF9" fontFamily="Barlow Condensed, sans-serif" fontWeight="800" fontSize="17" letterSpacing="2.4">URJA ’27 · PATIALA</text>
          </g>
        </g>
      )}
    </svg>
  )
}
