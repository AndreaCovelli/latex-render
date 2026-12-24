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

// `tight`: inside a fraction or a script, where operators take no space.
export function arrange(items: readonly Node[], tight: boolean): Placed[] {
  const all = atoms(items)
  all.forEach((a, i) => {
    if (a.left !== 'bin') return
    // A sign, not an operation: it has no operand on one side.
    if (OPENS_TERM.has(all[i - 1]?.right)) {
      a.left = a.right = 'ord'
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
  // sin x and 2 sin x, but sin(x).
  if ((a.right === 'op' && b.left !== 'open') || b.left === 'op') return 1
  return b.glue ? 1 : 0
}
