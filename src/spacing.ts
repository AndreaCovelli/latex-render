// The space between the items of a row, from their math classes. The rules are
// TeX's, in whole columns, except that whitespace in the source still parts
// two terms that no operator spaces: `f(x) dx`.

import { EMPTY } from './ast.ts'
import type { Cls, Node } from './ast.ts'

// An item and the columns before it.
export type Placed = { node: Node; gap: number }

type Atom = {
  node: Node
  left: Cls
  right: Cls
  // Whitespace in the source, and columns asked for by commands, before it.
  glue: boolean
  space: number
  // A + or - that opens a term, drawn against what follows it.
  sign?: boolean
}

// The classes a node shows to what is before and after it.
function edges(n: Node): [Cls, Cls] {
  switch (n.t) {
    case 'text':
    case 'atom': return [n.cls, n.cls]
    case 'scripts': return edges(n.base)
    case 'sideset': return ['op', 'op']
    case 'xarrow': return ['rel', 'rel']
    case 'lr': return [n.l ? 'open' : 'ord', n.r ? 'close' : 'ord']
    case 'row': {
      const first = n.items[0], last = n.items.at(-1)
      return [first && edges(first)[0] === 'open' ? 'open' : 'ord', last && edges(last)[1] === 'close' ? 'close' : 'ord']
    }
    default: return ['ord', 'ord']
  }
}

// Whether a node starts with an opening delimiter.
export const opens = (n: Node): boolean => edges(n)[0] === 'open'

// Whether a node starts with a word: `mod` needs its spaces even where + does not.
function isWord(n: Node | undefined): boolean {
  switch (n?.t) {
    case 'text': return /^\p{L}/u.test(n.s)
    case 'atom': return isWord(n.body)
    case 'scripts': return isWord(n.base)
    case 'row': return isWord(n.items[0])
    default: return false
  }
}

function atoms(items: readonly Node[]): Atom[] {
  const out: Atom[] = []
  let glue = false, space = 0
  const add = (node: Node) => {
    const [left, right] = edges(node)
    out.push({ node, left, right, glue, space })
    glue = false
    space = 0
  }
  for (const n of items) {
    if (n.t === 'glue') glue = true
    else if (n.t === 'space') space += n.w
    else add(n)
  }
  if (space) add(EMPTY)
  return out
}

const OPENS_TERM = new Set<Cls | undefined>([undefined, 'bin', 'op', 'rel', 'open', 'punct'])
const ENDS_TERM = new Set<Cls | undefined>([undefined, 'rel', 'close', 'punct'])

// The | or ‖ a node is, or has scripts on.
function bar(n: Node): string | undefined {
  if (n.t === 'scripts') return bar(n.base)
  return n.t === 'text' && n.cls === 'ord' && /^[|‖]$/.test(n.s) ? n.s : undefined
}

const isSlash = (n: Node) => n.t === 'text' && n.s === '/'

// `tight`: inside a fraction or a script, where operators take no space.
export function arrange(items: readonly Node[], tight: boolean): Placed[] {
  const all = atoms(items)
  const bars: string[] = []
  all.forEach((a, i) => {
    // A bar opens where a term would start, and the next one like it after a
    // term closes it: |x|. Any other bar stands between two terms: P(A|B).
    const s = bar(a.node), before = all[i - 1]
    if (s) {
      if (a.node.t === 'text' && (OPENS_TERM.has(before?.right) || before?.node === EMPTY)) {
        bars.push(s)
        a.right = 'open'
      } else if (bars.at(-1) === s) {
        bars.pop()
        a.left = a.right = 'close'
      }
      return
    }
    if (a.left !== 'bin') return
    // A sign, not an operation: it has no operand on one side.
    if (OPENS_TERM.has(before?.right)) {
      a.left = a.right = 'ord'
      // A bare name can be a value, as in max − min. After ∑ or min_θ it is a sign.
      a.sign = !(before?.right === 'op' && before.node.t !== 'scripts' && isWord(before.node))
      if (all[i + 1]) all[i + 1]!.glue = false
    } else if (ENDS_TERM.has(all[i + 1]?.left)) a.left = a.right = 'ord'
  })
  return all.map((b, i) => ({ node: b.node, gap: Math.max(b.space, between(all[i - 1], b, tight)) }))
}

function between(a: Atom | undefined, b: Atom, tight: boolean): number {
  if (!a || a.right === 'open' || b.left === 'close' || b.left === 'punct') return 0
  const rels = Number(a.right === 'rel') + Number(b.left === 'rel')
  if (rels === 2) return 0
  if (rels || a.right === 'bin' || b.left === 'bin') {
    const operator = a.right === 'rel' || a.right === 'bin' ? a : b
    return tight && !isWord(operator.node) ? 0 : 1
  }
  // sin x and 2 sin x, but sin(x) and n/log n.
  if (isSlash(a.node) || isSlash(b.node)) return b.glue ? 1 : 0
  if (a.right === 'op' && b.left !== 'open') return 1
  // −log p: a sign, or the empty operand at an &, is no term to space it from.
  if (b.left === 'op') return a.sign || a.node === EMPTY ? 0 : 1
  return b.glue ? 1 : 0
}
