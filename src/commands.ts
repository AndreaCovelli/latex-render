// What each command does with its arguments. A command that is only a glyph is
// not here: it comes from symbols.ts, which the parser tries after this table.

import { ACCENTS } from './accents.ts'
import { isEmpty, itemsOf, row, space, text, Unsupported } from './ast.ts'
import type { Corners, Node } from './ast.ts'
import { withFont } from './fonts.ts'
import type { Font } from './fonts.ts'
import type { Item, Parser } from './parse.ts'
import { negated } from './symbols.ts'

export type Command = (p: Parser, name: string) => Item | Item[]

export const COMMANDS = new Map<string, Command>()

// `names` is a space-separated list. A name has one meaning, so a second
// definition is a mistake.
function define(names: string, command: Command) {
  for (const name of names.split(' ')) {
    if (COMMANDS.has(name)) throw new Error(`\\${name} is defined twice`)
    COMMANDS.set(name, command)
  }
}

// ---------------------------------------------------------------- characters and spaces

for (const c of '$%&#_') define(c, () => text(c))
define('{', () => text('{', 'open'))
define('}', () => text('}', 'close'))
define('|', () => text('‖'))
// The extra space a \\[4pt] asks for is dropped: lines cannot be a fraction apart.
define('\\', p => {
  p.star()
  p.match(/^\[\s*-?(?:\d+\.?\d*|\.\d+)\s*[a-z]{2}\s*\]/)
  return { t: 'sep', kind: 'row' }
})

for (const c of ', : > ;'.split(' ')) define(c, () => space(1))
COMMANDS.set(' ', () => space(1))
define('enspace thinspace medspace thickspace space', () => space(1))
define('! negthinspace', () => [])
define('quad', () => space(2))
define('qquad', () => space(4))

// Terminal columns in one unit of a length: \quad (1em) is two.
const COLUMNS: Record<string, number> = {
  em: 2, ex: 0.86, mu: 1 / 9, pt: 0.2, bp: 0.2, px: 0.2, mm: 0.57, cm: 5.7, in: 14.46,
}
const LENGTH = /^\s*(-?(?:\d+\.?\d*|\.\d+))\s*([a-z]{2})/

// A TeX length (`1em`, `-3mu`) as spaces; negative lengths give none.
function length(source: string): Node {
  const m = LENGTH.exec(source)
  const per = m ? COLUMNS[m[2]!] : undefined
  if (!m || per === undefined) throw new Unsupported(`unknown length ${source}`)
  return space(Math.max(0, Math.round(Number(m[1]) * per)))
}
define('hspace mspace', p => {
  p.star()
  const source = p.readRawGroup()
  if (source.replace(LENGTH, '').trim()) throw new Unsupported(`unknown length ${source}`)
  return length(source)
})
define('kern mkern hskip mskip', p => {
  // The stretch and shrink of a rubber length say nothing here.
  const source = p.match(/^\s*-?(?:\d+\.?\d*|\.\d+)\s*[a-z]{2}(?:\s+(?:plus|minus)\s+-?[\d.]+\s*[a-z]{2})*/)
  return length(source ?? '')
})

// Layout hints that change nothing in a terminal.
define('displaystyle textstyle scriptstyle scriptscriptstyle nonumber notag mathstrut strut', () => [])
define('label', p => { p.readRawGroup(); return [] })

// ---------------------------------------------------------------- operators

const operator = (s: string, limits: boolean): Node => ({ t: 'text', s, cls: 'op', limits })
define('sin cos tan cot sec csc arcsin arccos arctan sinh cosh tanh coth log ln lg exp ' +
  'dim ker deg arg hom tr rank sgn lcm', (_, name) => operator(name, false))
define('lim liminf limsup max min sup inf argmax argmin det gcd Pr', (_, name) => operator(name, true))
define('operatorname', p => {
  const limits = p.star()
  return { t: 'atom', cls: 'op', body: p.readArg(), limits }
})
// A word between its operands, so spaced like a relation: a mod b.
define('mod bmod', () => text('mod', 'rel'))
define('pmod', p => [space(1), text('(', 'open'), text('mod'), space(1), p.readArg(), text(')', 'close')])

// f\colon X → f: X.
define('colon', () => [text(':', 'punct'), space(1)])

define('mathop', p => ({ t: 'atom', cls: 'op', body: p.readArg(), limits: true }))
define('mathbin', p => ({ t: 'atom', cls: 'bin', body: p.readArg() }))
define('mathrel', p => ({ t: 'atom', cls: 'rel', body: p.readArg() }))
define('mathord', p => ({ t: 'atom', cls: 'ord', body: p.readArg() }))

define('not', p => {
  const n = p.readArg()
  return n.t === 'text' ? { ...n, s: negated(n.s) } : { t: 'accent', mark: '\u0338', body: n }
})

// \sideset's {_a^b} or {'}: scripts on nothing.
function corners(n: Node): Corners {
  if (isEmpty(n)) return {}
  if (n.t === 'scripts' && isEmpty(n.base)) return { sub: n.sub, sup: n.sup }
  throw new Unsupported('\\sideset corner')
}
define('sideset', p => {
  const pre = corners(p.readArg()), post = corners(p.readArg())
  return { t: 'sideset', pre, post, base: p.readArg() }
})

// ---------------------------------------------------------------- structures

define('frac dfrac cfrac', p => ({ t: 'frac', num: p.readArg(), den: p.readArg() }))
define('tfrac', p => ({ t: 'frac', num: p.readArg(), den: p.readArg(), inline: true }))
define('binom dbinom tbinom', p => ({ t: 'env', name: 'binom', rows: [[p.readArg()], [p.readArg()]] }))
define('sqrt', p => ({ t: 'sqrt', idx: p.readOptional(), body: p.readArg() }))
define('underbrace overbrace', (p, name) => ({ t: 'brace', under: name === 'underbrace', body: p.readArg() }))
define('overset stackrel', p => {
  const sup = p.readArg()
  return { t: 'scripts', base: p.readArg(), sup, stacked: true }
})
define('underset', p => {
  const sub = p.readArg()
  return { t: 'scripts', base: p.readArg(), sub, stacked: true }
})
define('substack', p => ({ t: 'env', name: 'substack', rows: p.readRows() }))
define('boxed', p => ({ t: 'boxed', body: p.readArg() }))
define('fbox', p => ({ t: 'boxed', body: p.readText() }))
define('phantom hphantom vphantom', (p, name) =>
  ({ t: 'phantom', body: p.readArg(), keepW: name !== 'vphantom', keepH: name !== 'hphantom' }))
define('tag', p => {
  const starred = p.star()
  const label = p.readText()
  p.tag = starred ? label : row([text('('), label, text(')')])
  return []
})

// The arrow's left end, fill and right end.
const XARROWS: Record<string, [string, string, string]> = {
  xrightarrow: ['', '─', '→'], xleftarrow: ['←', '─', ''], xleftrightarrow: ['←', '─', '→'],
  xRightarrow: ['', '═', '⇒'], xLeftarrow: ['⇐', '═', ''], xLeftrightarrow: ['⇐', '═', '⇒'],
  xmapsto: ['├', '─', '→'],
}
for (const [name, ends] of Object.entries(XARROWS)) {
  define(name, p => {
    const below = p.readOptional()
    return { t: 'xarrow', ends, above: p.readArg(), below }
  })
}

// ---------------------------------------------------------------- delimiters

define('left', p => p.readLeftRight())
define('big Big bigg Bigg middle', p => p.readDelim())
define('bigl Bigl biggl Biggl', p => ({ ...p.readDelim(), cls: 'open' }))
define('bigr Bigr biggr Biggr', p => ({ ...p.readDelim(), cls: 'close' }))
define('bigm Bigm biggm Biggm', p => ({ ...p.readDelim(), cls: 'rel' }))

// ---------------------------------------------------------------- environments

const ENVIRONMENTS = new Set([
  'matrix', 'pmatrix', 'bmatrix', 'Bmatrix', 'vmatrix', 'Vmatrix', 'smallmatrix',
  'cases', 'dcases', 'aligned', 'align', 'alignat', 'alignedat', 'gather',
  'gathered', 'split', 'equation', 'multline', 'eqnarray', 'array', 'subarray',
])
const WITH_COLUMN_SPEC = new Set(['array', 'alignat', 'alignedat', 'subarray'])

define('begin', p => {
  const name = p.readRawGroup().replace('*', '')
  if (!ENVIRONMENTS.has(name)) throw new Unsupported(`unknown environment ${name}`)
  if (WITH_COLUMN_SPEC.has(name)) p.readRawGroup()
  return p.readEnv(name)
})

// ---------------------------------------------------------------- fonts, text and accents

const FONTS: Record<Font, string> = {
  bb: 'mathbb Bbb', cal: 'mathcal mathscr', frak: 'mathfrak', bf: 'mathbf bm boldsymbol', sf: 'mathsf', tt: 'mathtt',
}
for (const [font, names] of Object.entries(FONTS) as [Font, string][]) define(names, p => withFont(p.readArg(), font))
define('mathrm mathit mathnormal', p => p.readArg())

define('text textrm textnormal textit textsf emph mbox hbox', p => p.readTextItems())
define('textbf', p => p.readTextItems().map(n => withFont(n, 'bf')))
define('texttt', p => p.readTextItems().map(n => withFont(n, 'tt')))

// Colours are dropped, what they colour is kept, spaced as if it had none.
define('color', p => { p.skipOptional(); p.readRawGroup(); return [] })
define('textcolor', p => { p.skipOptional(); p.readRawGroup(); return itemsOf(p.readArg()) })
define('colorbox', p => { p.skipOptional(); p.readRawGroup(); return p.readTextItems() })
define('fcolorbox', p => { p.skipOptional(); p.readRawGroup(); p.readRawGroup(); return p.readTextItems() })

for (const [name, mark] of Object.entries(ACCENTS)) define(name, p => ({ t: 'accent', mark, body: p.readArg() }))
