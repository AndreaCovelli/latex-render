// The tree the parser builds and the two renderers (inline.ts, display.ts) draw.

// TeX's math classes. spacing.ts decides every gap from them.
export type Cls = 'ord' | 'op' | 'bin' | 'rel' | 'open' | 'close' | 'punct'

// The scripts \sideset puts at an operator's corners.
export type Corners = { sub?: Node; sup?: Node }

// `limits`, on an operator: display math puts its scripts above and below it.
export type Node =
  | { t: 'text'; s: string; cls: Cls; limits?: boolean }
  // Any other body a command gives a class: \mathbin{…}, \operatorname{…}.
  | { t: 'atom'; cls: Cls; body: Node; limits?: boolean }
  // Columns a command asked for (\quad, \,), and whitespace in the source,
  // which only counts between two terms that no operator spaces.
  | { t: 'space'; w: number }
  | { t: 'glue' }
  | { t: 'row'; items: Node[] }
  | { t: 'frac'; num: Node; den: Node; inline?: boolean }
  | { t: 'sqrt'; idx?: Node; body: Node }
  // stacked: from \overset or \underset, not ^ or _.
  | { t: 'scripts'; base: Node; sub?: Node; sup?: Node; stacked?: boolean }
  | { t: 'accent'; mark: string; body: Node }
  | { t: 'lr'; l: string; r: string; body: Node }
  | { t: 'env'; name: string; rows: Node[][] }
  | { t: 'brace'; under: boolean; body: Node }
  | { t: 'boxed'; body: Node }
  | { t: 'phantom'; body: Node; keepW: boolean; keepH: boolean }
  | { t: 'xarrow'; ends: [string, string, string]; above: Node; below?: Node }
  | { t: 'sideset'; pre: Corners; post: Corners; base: Node }

// Thrown on anything the converter does not know: the span is then shown as
// its LaTeX source rather than a guess.
export class Unsupported extends Error {}

export const text = (s: string, cls: Cls = 'ord'): Node => ({ t: 'text', s, cls })
export const space = (w: number): Node => ({ t: 'space', w })
export const row = (items: Node[]): Node => (items.length === 1 ? items[0]! : { t: 'row', items })
export const itemsOf = (n: Node): Node[] => (n.t === 'row' ? n.items : [n])

// TeX's {}: takes no room, but an operator beside it has an operand.
export const EMPTY = text('')

export const isEmpty = (n: Node): boolean =>
  n.t === 'space' || n.t === 'glue' || (n.t === 'text' && !n.s) || (n.t === 'row' && n.items.every(isEmpty))
