// Math fonts, as Unicode's mathematical alphanumerics.

import type { Node } from './ast.ts'

export type Font = 'bb' | 'cal' | 'frak' | 'bf' | 'sf' | 'tt'

// [capital A, small a, digit 0] (0 = none), plus the letters Unicode put elsewhere.
const FONTS: Record<Font, { base: [number, number, number]; holes: Record<string, string> }> = {
  bb: { base: [0x1d538, 0x1d552, 0x1d7d8], holes: { C: 'ℂ', H: 'ℍ', N: 'ℕ', P: 'ℙ', Q: 'ℚ', R: 'ℝ', Z: 'ℤ' } },
  cal: { base: [0x1d49c, 0x1d4b6, 0], holes: { B: 'ℬ', E: 'ℰ', F: 'ℱ', H: 'ℋ', I: 'ℐ', L: 'ℒ', M: 'ℳ', R: 'ℛ', e: 'ℯ', g: 'ℊ', o: 'ℴ' } },
  frak: { base: [0x1d504, 0x1d51e, 0], holes: { C: 'ℭ', H: 'ℌ', I: 'ℑ', R: 'ℜ', Z: 'ℨ' } },
  bf: { base: [0x1d400, 0x1d41a, 0x1d7ce], holes: {} },
  sf: { base: [0x1d5a0, 0x1d5ba, 0x1d7e2], holes: {} },
  tt: { base: [0x1d670, 0x1d68a, 0x1d7f6], holes: {} },
}

function mapFont(s: string, font: Font): string {
  const { base, holes } = FONTS[font]
  return Array.from(s, ch => {
    const hole = holes[ch]
    if (hole) return hole
    const code = ch.codePointAt(0)!
    if (ch >= 'A' && ch <= 'Z') return String.fromCodePoint(base[0] + code - 65)
    if (ch >= 'a' && ch <= 'z') return String.fromCodePoint(base[1] + code - 97)
    if (ch >= '0' && ch <= '9' && base[2]) return String.fromCodePoint(base[2] + code - 48)
    return ch
  }).join('')
}

// `n` in a font, all the way down. Scripts, a root's index and the labels on
// arrows stay regular: Unicode has no small letters in these fonts.
export function withFont(n: Node, font: Font): Node {
  const on = (m: Node) => withFont(m, font)
  switch (n.t) {
    case 'text': return { ...n, s: mapFont(n.s, font) }
    case 'space':
    case 'glue':
    case 'xarrow': return n
    case 'row': return { ...n, items: n.items.map(on) }
    case 'frac': return { ...n, num: on(n.num), den: on(n.den) }
    case 'scripts':
    case 'sideset': return { ...n, base: on(n.base) }
    case 'env': return { ...n, rows: n.rows.map(r => r.map(on)) }
    case 'atom':
    case 'sqrt':
    case 'accent':
    case 'lr':
    case 'brace':
    case 'boxed':
    case 'phantom': return { ...n, body: on(n.body) }
  }
}
