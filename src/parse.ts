// LaTeX math -> the tree in ast.ts. It decides what the source means, never
// how it looks: no spacing, no drawing.

import { EMPTY, isEmpty, itemsOf, row, space, text, Unsupported } from './ast.ts'
import type { Node } from './ast.ts'
import { COMMANDS } from './commands.ts'
import { character, symbol } from './symbols.ts'

// Between cells (&) and rows (\\). Every group splits at its separators, so
// none is left in the tree.
type Separator = { t: 'sep'; kind: 'row' | 'col' }
export type Item = Node | Separator

const GLUE: Node = { t: 'glue' }

// Environments that amsmath aligns at &, with an empty operand on both sides
// of it: the = of `&= b` and the - of `&- b` are spaced as after a term.
const ALIGNED = new Set(['aligned', 'align', 'alignat', 'alignedat', 'split', 'eqnarray'])

export type Parsed = { node: Node; tag?: Node }

export function parse(tex: string): Parsed {
  const p = new Parser(tex)
  return { node: p.readAll(), tag: p.tag }
}

export class Parser {
  // The \tag label, drawn at the right of display math.
  tag: Node | undefined
  private i = 0
  private src: string
  constructor(src: string) { this.src = src }

  readAll(): Node {
    const items = this.readItems()
    if (!this.done()) throw new Unsupported('unmatched \\end or \\right')
    return group(items)
  }

  // One argument: a group, or one atom.
  readArg(): Node {
    this.skipSpace()
    return this.take('{') ? group(this.readItems('}')) : group(this.readAtom())
  }

  readOptional(): Node | undefined {
    this.skipSpace()
    return this.take('[') ? group(this.readItems(']')) : undefined
  }

  skipOptional() {
    this.skipSpace()
    if (this.peek() !== '[') return
    const end = this.src.indexOf(']', this.i)
    if (end < 0) throw new Unsupported('unclosed [')
    this.i = end + 1
  }

  // An argument split into rows and cells.
  readRows(): Node[][] {
    this.skipSpace()
    return splitRows(this.take('{') ? this.readItems('}') : this.readAtom())
  }

  // A braced group's raw source, for \text and \begin{...}.
  readRawGroup(): string {
    this.skipSpace()
    if (this.peek() !== '{') return this.src[this.i++] ?? ''
    let depth = 0
    const start = ++this.i
    for (; !this.done(); this.i++) {
      const c = this.peek()
      if (c === '\\') { this.i++; continue }
      if (c === '{') depth++
      else if (c === '}') { if (depth-- === 0) break }
    }
    if (this.done()) throw new Unsupported('unclosed {')
    return this.src.slice(start, this.i++)
  }

  // A text-mode group, as \text reads it. Its outer spaces are drawn, and
  // `$…$` inside it is math again: \text{if $x > 0$}.
  readTextItems(): Node[] {
    const parts = this.readRawGroup().split(/(?<!\\)\$/)
    const math = parts.length % 2 === 1
    return (math ? parts : [parts.join('$')]).flatMap((part, k) => (k % 2 === 1 ? [new Parser(part).readAll()] : words(part)))
  }
  readText(): Node { return row(this.readTextItems()) }

  // The delimiter after \left, \right or \big; a dot is an empty one.
  readDelim(): Node & { t: 'text' } {
    this.skipSpace()
    if (this.take('.')) return { t: 'text', s: '', cls: 'ord' }
    if (this.done()) throw new Unsupported('no delimiter')
    const [d, ...rest] = this.readAtom()
    if (d?.t !== 'text' || rest.length) throw new Unsupported('unknown delimiter')
    return d
  }

  // From after \left to its \right and delimiter.
  readLeftRight(): Node {
    const l = this.readDelim().s
    const body = group(this.readItems())
    if (!this.takeCommand('right')) throw new Unsupported('\\left without \\right')
    return { t: 'lr', l, r: this.readDelim().s, body }
  }

  // From after \begin{name} to its \end{name}.
  readEnv(name: string): Node {
    const items = this.readItems()
    if (!this.takeCommand('end')) throw new Unsupported(`unclosed ${name}`)
    if (this.readRawGroup().replace('*', '') !== name) throw new Unsupported('mismatched \\end')
    return env(name, items)
  }

  // The * of a starred command.
  star(): boolean { return this.take('*') }

  // What `re`, anchored with ^, matches here, consumed.
  match(re: RegExp): string | undefined {
    const m = re.exec(this.src.slice(this.i))
    if (m) this.i += m[0].length
    return m?.[0]
  }

  private peek(): string { return this.src[this.i] ?? '' }
  private done(): boolean { return this.i >= this.src.length }
  private skipSpace() { while (!this.done() && /\s/.test(this.peek())) this.i++ }

  private take(s: string): boolean {
    if (!this.src.startsWith(s, this.i)) return false
    this.i += s.length
    return true
  }

  private atCommand(name: string): boolean {
    return this.src.startsWith(`\\${name}`, this.i) && !/[A-Za-z]/.test(this.src[this.i + name.length + 1] ?? '')
  }
  private takeCommand(name: string): boolean {
    if (!this.atCommand(name)) return false
    this.i += name.length + 1
    return true
  }

  // Reads until `stop` (consumed) or the end, or an \end or \right (left for the caller).
  private readItems(stop?: string): Item[] {
    const items: Item[] = []
    while (!this.done()) {
      if (stop && this.take(stop)) return items
      if (this.atCommand('end') || this.atCommand('right')) break
      if (/\s/.test(this.peek())) {
        this.skipSpace()
        items.push(GLUE)
      } else if (this.take('^')) addScript(items, 'sup', this.readArg())
      else if (this.take('_')) addScript(items, 'sub', this.readArg())
      else if (this.peek() === "'") addScript(items, 'sup', primes(this.match(/^'+/)!.length))
      else if (this.takeCommand('limits')) setLimits(items, true)
      else if (this.takeCommand('nolimits')) setLimits(items, false)
      else items.push(...this.readAtom())
    }
    if (stop) throw new Unsupported(`unclosed ${stop}`)
    return items
  }

  // One character or command. Some stand for several nodes, some for none.
  private readAtom(): Item[] {
    if (this.done()) return []
    const c = String.fromCodePoint(this.src.codePointAt(this.i)!)
    this.i += c.length
    switch (c) {
      case '\\': return this.readCommand()
      case '{': return [group(this.readItems('}'))]
      case '}': throw new Unsupported('stray }')
      case '&': return [{ t: 'sep', kind: 'col' }]
      case '~': return [space(1)]
      case ':': return [this.take('=') ? text(':=', 'rel') : text(c)]
      default: return [character(c)]
    }
  }

  private readCommand(): Item[] {
    const word = this.match(/^[A-Za-z]+/)
    const name = word ?? this.src[this.i++] ?? ''
    // As in TeX, the spaces after a control word end it and are not math: \langle u -> ⟨u.
    if (word) this.skipSpace()
    const command = COMMANDS.get(name)
    if (command) {
      const made = command(this, name)
      return Array.isArray(made) ? made : [made]
    }
    const sym = symbol(name)
    if (!sym) throw new Unsupported(`unknown command \\${name}`)
    return [sym]
  }
}

// x' -> x′, x'' -> x″
const primes = (n: number): Node => text(n === 2 ? '″' : n === 3 ? '‴' : '′'.repeat(n))

// As in TeX, a space before a script or \limits is not part of what it is on.
function dropGlue(items: Item[]) {
  while (items.at(-1)?.t === 'glue') items.pop()
}

function addScript(items: Item[], side: 'sub' | 'sup', script: Node) {
  dropGlue(items)
  const last = items.at(-1)
  if (!last || last.t === 'sep') items.push({ t: 'scripts', base: EMPTY, [side]: script })
  else items[items.length - 1] = last.t === 'scripts' && !last[side] ? { ...last, [side]: script } : { t: 'scripts', base: last, [side]: script }
}

// \limits or \nolimits after an operator.
function setLimits(items: Item[], limits: boolean) {
  dropGlue(items)
  const last = items.at(-1)
  const op = last?.t === 'sideset' ? last.base : last
  if (!last || (op?.t !== 'text' && op?.t !== 'atom') || op.cls !== 'op') return
  const set = { ...op, limits }
  items[items.length - 1] = last.t === 'sideset' ? { ...last, base: set } : set
}

// The words of a \text, with a space at each end that has one.
function words(source: string): Node[] {
  const s = source.replace(/\\([{}$%&_# ])/g, '$1').replace(/\s+/g, ' ')
  const inner = s.trim()
  if (!inner) return s ? [space(1)] : []
  return [...(s.startsWith(' ') ? [space(1)] : []), text(inner), ...(s.endsWith(' ') ? [space(1)] : [])]
}

const trim = (items: Node[]): Node[] => {
  const kept = items.map(n => n.t !== 'glue')
  return items.slice(kept.indexOf(true) < 0 ? items.length : kept.indexOf(true), kept.lastIndexOf(true) + 1)
}

// What a group holds as one node. A \\ or & outside any environment breaks the
// line, as KaTeX does: aligned at & if there is one, else centred.
function group(items: Item[]): Node {
  const nodes = items.filter((it): it is Node => it.t !== 'sep')
  if (nodes.length === items.length) return row(trim(nodes))
  return env(items.some(it => it.t === 'sep' && it.kind === 'col') ? 'aligned' : 'gathered', items)
}

function env(name: string, items: Item[]): Node {
  const rows = splitRows(items)
  if (ALIGNED.has(name)) return { t: 'env', name, rows: rows.map(padCells) }
  // A multline breaks a formula: a + that starts a later line has its operand on the line before.
  if (name === 'multline') return { t: 'env', name, rows: rows.map((r, k) => (k ? r.map(c => row([EMPTY, ...itemsOf(c)])) : r)) }
  return { t: 'env', name, rows }
}

const padCells = (cells: Node[]): Node[] => cells.map((c, k) => {
  return row([...(k % 2 === 1 ? [EMPTY] : []), ...itemsOf(c), ...(k < cells.length - 1 ? [EMPTY] : [])])
})

function splitRows(items: Item[]): Node[][] {
  const rows: Node[][] = [[]]
  let cell: Node[] = []
  const endCell = () => { rows.at(-1)!.push(row(trim(cell))); cell = [] }
  for (const it of items) {
    if (it.t !== 'sep') { cell.push(it); continue }
    endCell()
    if (it.kind === 'row') rows.push([])
  }
  endCell()
  // A trailing \\ leaves an empty last row.
  const last = rows.at(-1)!
  if (rows.length > 1 && last.length === 1 && isEmpty(last[0]!)) rows.pop()
  return rows
}
