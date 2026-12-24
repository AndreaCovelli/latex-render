// Glyphs and their math classes: the generated table plus our own entries.

import { text } from './ast.ts'
import type { Cls, Node } from './ast.ts'
import { CLASS_CHARS, PORTED_SYMBOLS } from './generated/symbols.ts'

// Where we differ from the generated table, or add to it.
const OWN_SYMBOLS: Record<string, string> = {
  implies: '⟹', impliedby: '⟸', iff: '⟺', l: 'ł', L: 'Ł', aa: 'å', AA: 'Å',
}

// The class of a name whose glyph alone would give another one.
const OWN_CLASSES: Record<string, Cls> = {
  // Shares its glyph with \bot, an ordinary symbol.
  perp: 'rel',
  // Shares its glyph with \bigtriangleup, a binary operator.
  triangle: 'ord',
  // Spaced as \setminus is, whose glyph it stands in for.
  backslash: 'bin',
  // | and ‖ are both left and right delimiters; these names say which.
  lvert: 'open', lVert: 'open', rvert: 'close', rVert: 'close',
}

const GLYPH_CLASSES = new Map<string, Cls>([
  ...(Object.entries(CLASS_CHARS) as [Cls, string][]).flatMap(([cls, chars]) => Array.from(chars, c => [c, cls] as const)),
  ...Array.from('([{', c => [c, 'open'] as const),
  ...Array.from(')]}', c => [c, 'close'] as const),
  ...Array.from('=<>', c => [c, 'rel'] as const),
  ...Array.from(',;', c => [c, 'punct'] as const),
  ['+', 'bin'],
])

const INTEGRAL = /^[∫-∳⨋-⨜]/u

// A glyph with its class. Large operators but integrals take limits.
export function glyph(s: string, cls: Cls = GLYPH_CLASSES.get(Array.from(s)[0] ?? '') ?? 'ord'): Node {
  return cls === 'op' ? { t: 'text', s, cls, limits: !INTEGRAL.test(s) } : text(s, cls)
}

// A character typed as itself.
export const character = (c: string): Node => glyph(c === '-' ? '−' : c === '*' ? '∗' : c)

export function symbol(name: string): Node | undefined {
  const s = Object.hasOwn(OWN_SYMBOLS, name) ? OWN_SYMBOLS[name] : Object.hasOwn(PORTED_SYMBOLS, name) ? PORTED_SYMBOLS[name] : undefined
  if (s === undefined) return undefined
  // Names the table gives as spaces, or as nothing at all.
  if (!s.trim()) return { t: 'space', w: s.length }
  return glyph(s, Object.hasOwn(OWN_CLASSES, name) ? OWN_CLASSES[name] : undefined)
}

// \not before a relation.
const NEGATIONS: Record<string, string> = {
  '=': '≠', '<': '≮', '>': '≯', '∈': '∉', '∋': '∌', '⊂': '⊄', '⊃': '⊅', '⊆': '⊈',
  '⊇': '⊉', '≤': '≰', '≥': '≱', '∼': '≁', '≃': '≄', '≅': '≇', '≈': '≉', '≡': '≢',
  '∃': '∄', '∣': '∤', '∥': '∦', '⊢': '⊬', '⊨': '⊭', '≺': '⊀', '≻': '⊁', '→': '↛',
  '←': '↚', '⇒': '⇏', '⇔': '⇎',
}
export const negated = (s: string): string => NEGATIONS[s] ?? s + '\u0338'
