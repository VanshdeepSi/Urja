// Build-time glyph outlines for the hero monument (LD1): reads public/fonts/ArchivoBlack.ttf with opentype.js and
// writes src/gl/wall/glyphs.json — the path commands of U, R, J and A in font units (y up, baseline 0), their advance
// widths and bounding boxes, the pair kerning between neighbours and the font's metrics. The runtime builds
// THREE.Shape outlines from these commands; it never parses a font and never fetches anything.
// Usage: npm run glyphs   (re-run only if the font or the word changes; the JSON is committed with the source)
//
// Format (compact, integers unless the font has fractional points):
//   { font, unitsPerEm, capHeight, ascender, descender, word,
//     glyphs: { U: { adv, bbox: [x1, y1, x2, y2], cmds: [["M", x, y], ["L", x, y], ["Q", cx, cy, x, y],
//                                                      ["C", c1x, c1y, c2x, c2y, x, y], ["Z"]] }, … },
//     kerning: { UR: 0, RJ: 0, JA: -26 } }
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import opentype from 'opentype.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const FONT = path.join(root, 'public/fonts/ArchivoBlack.ttf')
const OUT = path.join(root, 'src/gl/wall/glyphs.json')
const WORD = 'URJA'

const buf = fs.readFileSync(FONT)
const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
const r = v => (Number.isInteger(v) ? v : Math.round(v * 100) / 100)

const glyphs = {}
for (const ch of new Set(WORD)) {
  const g = font.charToGlyph(ch)
  if (!g || g.index === 0) throw new Error(`glyph ${ch} missing from ${FONT}`)
  const cmds = []
  // glyph.path is in font units with y up (getPath() would flip y for a canvas)
  for (const c of g.path.commands) {
    if (c.type === 'M' || c.type === 'L') cmds.push([c.type, r(c.x), r(c.y)])
    else if (c.type === 'Q') cmds.push(['Q', r(c.x1), r(c.y1), r(c.x), r(c.y)])
    else if (c.type === 'C') cmds.push(['C', r(c.x1), r(c.y1), r(c.x2), r(c.y2), r(c.x), r(c.y)])
    else if (c.type === 'Z') cmds.push(['Z'])
    else throw new Error(`unknown path command ${c.type} in ${ch}`)
  }
  const bb = g.getBoundingBox()
  glyphs[ch] = { adv: r(g.advanceWidth), bbox: [r(bb.x1), r(bb.y1), r(bb.x2), r(bb.y2)], cmds }
}
const kerning = {}
for (let i = 0; i + 1 < WORD.length; i++) {
  const a = WORD[i], b = WORD[i + 1]
  kerning[a + b] = r(font.getKerningValue(font.charToGlyph(a), font.charToGlyph(b)))
}
const os2 = font.tables.os2
const out = {
  font: 'Archivo Black (OFL, public/fonts/ArchivoBlack.ttf)',
  unitsPerEm: font.unitsPerEm,
  capHeight: os2?.sCapHeight || glyphs[WORD[0]].bbox[3],
  ascender: font.ascender,
  descender: font.descender,
  word: WORD,
  glyphs,
  kerning,
}
// one glyph per line: small, diffable, still valid JSON
const body = Object.entries(glyphs).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')
const head = Object.entries(out).filter(([k]) => k !== 'glyphs').map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`)
const text = `{\n${head.slice(0, 6).join(',\n')},\n  "glyphs": {\n${body}\n  },\n${head.slice(6).join(',\n')}\n}\n`
JSON.parse(text) // sanity
fs.writeFileSync(OUT, text)
const n = Object.values(glyphs).reduce((a, g) => a + g.cmds.length, 0)
console.log(`glyphs: ${Object.keys(glyphs).join('')} · ${n} commands · ${text.length} B → ${path.relative(root, OUT)}`)
