// Math as one line of text.

import { markEach, PER_CHAR_MARKS } from './accents.ts'
import { Unsupported } from './ast.ts'
import type { Corners, Node } from './ast.ts'
import { arrange } from './spacing.ts'
import type { Placed } from './spacing.ts'
import type { Width } from './width.ts'

export type InlineRenderer = {
  // `tight`: inside a fraction or a script, where operators take no space.
  flat(n: Node, tight: boolean): string
  join(items: Placed[], tight: boolean): string
  corners(c: Corners): string
}

const SUP: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷',
  '8': '⁸', '9': '⁹', '+': '⁺', '-': '⁻', '−': '⁻', '=': '⁼', '(': '⁽', ')': '⁾',
  a: 'ᵃ', b: 'ᵇ', c: 'ᶜ', d: 'ᵈ', e: 'ᵉ', f: 'ᶠ', g: 'ᵍ', h: 'ʰ', i: 'ⁱ', j: 'ʲ',
  k: 'ᵏ', l: 'ˡ', m: 'ᵐ', n: 'ⁿ', o: 'ᵒ', p: 'ᵖ', r: 'ʳ', s: 'ˢ', t: 'ᵗ', u: 'ᵘ',
  v: 'ᵛ', w: 'ʷ', x: 'ˣ', y: 'ʸ', z: 'ᶻ',
  A: 'ᴬ', B: 'ᴮ', D: 'ᴰ', E: 'ᴱ', G: 'ᴳ', H: 'ᴴ', I: 'ᴵ', J: 'ᴶ', K: 'ᴷ', L: 'ᴸ',
  M: 'ᴹ', N: 'ᴺ', O: 'ᴼ', P: 'ᴾ', R: 'ᴿ', T: 'ᵀ', U: 'ᵁ', V: 'ⱽ', W: 'ᵂ',
  'α': 'ᵅ', 'β': 'ᵝ', 'γ': 'ᵞ', 'δ': 'ᵟ', 'ε': 'ᵋ', 'ϵ': 'ᵋ', 'θ': 'ᶿ', 'ι': 'ᶥ',
  'ϕ': 'ᵠ', 'φ': 'ᵠ', 'χ': 'ᵡ', ' ': ' ', ',': '˒', '′': '′', '*': '*', '∗': '*', '⊤': 'ᵀ',
}
const SUB: Record<string, string> = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇',
  '8': '₈', '9': '₉', '+': '₊', '-': '₋', '−': '₋', '=': '₌', '(': '₍', ')': '₎',
  a: 'ₐ', e: 'ₑ', h: 'ₕ', i: 'ᵢ', j: 'ⱼ', k: 'ₖ', l: 'ₗ', m: 'ₘ', n: 'ₙ', o: 'ₒ',
  p: 'ₚ', r: 'ᵣ', s: 'ₛ', t: 'ₜ', u: 'ᵤ', v: 'ᵥ', x: 'ₓ',
  'β': 'ᵦ', 'γ': 'ᵧ', 'ρ': 'ᵨ', 'ϕ': 'ᵩ', 'φ': 'ᵩ', 'χ': 'ᵪ', ' ': ' ', ',': ',',
}

const VULGAR: Record<string, string> = {
  '1/2': '½', '1/3': '⅓', '2/3': '⅔', '1/4': '¼', '3/4': '¾', '1/5': '⅕',
  '2/5': '⅖', '3/5': '⅗', '4/5': '⅘', '1/6': '⅙', '5/6': '⅚', '1/8': '⅛',
  '3/8': '⅜', '5/8': '⅝', '7/8': '⅞', '1/7': '⅐', '1/9': '⅑', '1/10': '⅒',
}

// \stackrel{def}{=} and friends, which Unicode has as one character.
const STACKED_EQUALS: Record<string, string> = { def: '≝', '?': '≟', '△': '≜', '∧': '≙', '⋆': '≛', m: '≞' }

export const BRACKETS: Record<string, [string, string]> = {
  matrix: ['', ''], smallmatrix: ['', ''], pmatrix: ['(', ')'], bmatrix: ['[', ']'],
  Bmatrix: ['{', '}'], binom: ['(', ')'], vmatrix: ['|', '|'], Vmatrix: ['‖', '‖'], array: ['', ''],
}

// Environments drawn in the style around them. The others set their own, as in
// TeX: the operators in a matrix keep their space inside a fraction too.
const INHERITS_STYLE = new Set(['binom', 'substack', 'subarray', 'smallmatrix'])
export const cellsTight = (name: string, tight: boolean) => tight && INHERITS_STYLE.has(name)

function translate(s: string, table: Record<string, string>): string | undefined {
  let out = ''
  for (const ch of s) {
    const m = table[ch]
    if (m === undefined) return undefined
    out += m
  }
  return out
}

// `s` in Unicode's small raised or lowered characters, if it has them all.
export const superscript = (s: string) => translate(s.replace(/−/g, '-'), SUP)
export const subscript = (s: string) => translate(s.replace(/−/g, '-'), SUB)

// ∂L and ∇f read as one term, as dx does: ∂L/∂w.
function isAtomic(s: string) { return Array.from(s).length <= 1 || /^[∂∇]?[\p{L}\p{N}.]+$/u.test(s) }
function group(s: string) { return isAtomic(s) ? s : `(${s})` }

export function inlineRenderer(width: Width): InlineRenderer {
  const trimmed = (n: Node, tight: boolean) => flat(n, tight).trim()

  function flat(n: Node, tight: boolean): string {
    switch (n.t) {
      case 'text': return n.s
      case 'atom': return trimmed(n.body, tight)
      case 'space': return ' '.repeat(n.w)
      case 'glue': return ' '
      case 'row': return join(arrange(n.items, tight), tight)
      case 'frac': {
        const a = trimmed(n.num, true), b = trimmed(n.den, true)
        const vulgar = VULGAR[`${a}/${b}`]
        if (vulgar) return vulgar
        if (/^\d+$/.test(a) && /^\d+$/.test(b)) return superscript(a)! + '⁄' + subscript(b)!
        return group(a) + '/' + group(b)
      }
      case 'sqrt': {
        const idx = n.idx ? trimmed(n.idx, true) : ''
        const root = idx === '3' ? '∛' : idx === '4' ? '∜' : (idx ? superscript(idx) ?? `(${idx})` : '') + '√'
        return root + group(trimmed(n.body, tight))
      }
      case 'scripts': {
        const base = flat(n.base, tight)
        const equals = n.stacked && base === '=' && n.sup && STACKED_EQUALS[trimmed(n.sup, true)]
        if (equals) return equals + corners({ sub: n.sub })
        // (a/b)², not a/b², which reads as a over b²; (√x)², not √x².
        const parted = (n.base.t === 'frac' || n.base.t === 'sqrt') && !isAtomic(base)
        return (parted ? `(${base})` : base) + corners(n)
      }
      // On one line a brace's label would read as a power or an index.
      case 'brace': throw new Unsupported('brace inline')
      case 'accent': {
        const body = flat(n.body, tight)
        if (PER_CHAR_MARKS.has(n.mark)) return markEach(body, n.mark)
        return (Array.from(body).length === 1 ? body : `(${body})`) + n.mark
      }
      case 'sideset': return corners(n.pre) + flat(n.base, tight) + corners(n.post)
      case 'boxed': return `[${trimmed(n.body, tight)}]`
      case 'phantom': return n.keepW ? ' '.repeat(width(flat(n.body, true))) : ''
      case 'xarrow': {
        const [l, fill, r] = n.ends
        const label = trimmed(n.above, true)
        return l + fill + (label ? label + fill : '') + r + corners({ sub: n.below })
      }
      case 'lr': return n.l + trimmed(n.body, tight) + n.r
      case 'env': return env(n, tight)
    }
  }

  // A script with no small letters (∇_θ) is spaced from a letter after it,
  // which would otherwise read as part of it: ∇_θ J, not ∇_θJ.
  function join(items: Placed[], tight: boolean): string {
    let out = ''
    let open = false
    for (const { node, gap } of items) {
      const s = flat(node, tight)
      out += ' '.repeat(gap || (open && /^[\p{L}\p{N}]/u.test(s) ? 1 : 0)) + s
      if (s) open = node.t === 'scripts' && /[_^][^()\s]$/u.test(s)
    }
    return out
  }

  function env(n: Extract<Node, { t: 'env' }>, tight: boolean): string {
    const inner = cellsTight(n.name, tight)
    const rows = (sep: string) => n.rows.map(cells => cells.map(c => flat(c, inner)).join(sep).trim())
    switch (n.name) {
      case 'binom': return `C(${rows('').join(', ')})`
      case 'cases':
      case 'dcases': return `{ ${rows(' ').join('; ')} }`
      case 'substack':
      case 'subarray': return rows(' ').join(', ')
    }
    const brackets = BRACKETS[n.name]
    if (brackets) return brackets[0] + rows(' ').join('; ') + brackets[1]
    // align, gather, split, …
    return rows('').join('; ')
  }

  function script(n: Node | undefined, small: (s: string) => string | undefined, mark: string): string {
    if (!n) return ''
    const s = trimmed(n, true)
    if (s === '∘' && mark === '^') return '°'
    if (/^[′″‴†∗]$/.test(s)) return s
    return small(s) ?? mark + (Array.from(s).length > 1 ? `(${s})` : s)
  }
  const corners = (c: Corners) => script(c.sub, subscript, '_') + script(c.sup, superscript, '^')

  return { flat, join, corners }
}
