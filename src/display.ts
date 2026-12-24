// Display math: a two-dimensional layout of boxes joined on their baselines.

import { ACCENTS, markEach, PER_CHAR_MARKS } from './accents.ts'
import { Unsupported } from './ast.ts'
import type { Node } from './ast.ts'
import { boxTools } from './box.ts'
import type { Box } from './box.ts'
import { BRACKETS, cellsTight, inlineRenderer, subscript, superscript } from './inline.ts'
import { arrange, opens } from './spacing.ts'
import type { Placed } from './spacing.ts'
import type { Width } from './width.ts'

// The operator of `n` when display math puts its scripts above and below it:
// it takes limits, or \overset or \underset put them there.
function limitsOp(n: Node): Node | undefined {
  if (n.t !== 'scripts') return undefined
  const op = n.base.t === 'sideset' ? n.base.base : n.base
  return (op.t === 'text' || op.t === 'atom') && op.cls === 'op' && (n.stacked || op.limits) ? op : undefined
}

export function displayRenderer(width: Width): (n: Node, tight: boolean) => Box {
  const { rule, pad, fit, center, line, hcat, vstack, trimBox, delim, braced } = boxTools(width)
  const { flat, join, corners } = inlineRenderer(width)

  function box(n: Node, tight: boolean): Box {
    switch (n.t) {
      case 'text':
      case 'space':
      case 'glue':
      case 'sideset': return line(flat(n, tight))
      case 'atom': return box(n.body, tight)
      case 'row': {
        // Runs of one-line items are joined as text, so they read as inline.
        const out: Box[] = []
        let run: Placed[] = []
        const flush = () => { if (run.length) out.push(line(join(run, tight))); run = [] }
        let afterLimits = false
        for (const { node, gap } of arrange(n.items, tight)) {
          const b = box(node, tight)
          // Limits are wider than their operator, so ∑ is spaced from a ( too.
          const placed = { node, gap: gap || (afterLimits && opens(node) ? 1 : 0) }
          afterLimits = limitsOp(node) !== undefined
          if (b.lines.length === 1) { run.push(placed); continue }
          flush()
          if (placed.gap) out.push(line(' '.repeat(placed.gap)))
          out.push(b)
        }
        flush()
        return hcat(out)
      }
      case 'frac': {
        // \tfrac is the text-size fraction: a/b even in display.
        if (n.inline) return line(flat(n, tight))
        const num = trimBox(box(n.num, true)), den = trimBox(box(n.den, true))
        // A rule as wide as a fraction inside it would leave which one is the main
        // fraction ambiguous: it then reaches one column past each side.
        const w = Math.max(num.w, den.w), nested = num.lines.length > 1 || den.lines.length > 1
        return vstack([num, line(rule('─', w < 3 || nested ? w + 2 : w)), den], num.lines.length)
      }
      case 'sqrt': {
        const body = box(n.body, tight)
        if (body.lines.length === 1) return line(flat(n, tight))
        const idx = n.idx ? flat(n.idx, true) : ''
        const h = body.lines.length
        // Every line starts with as many columns as the last one's `idx╲│`.
        const lead = ' '.repeat(width(idx) + width('╲'))
        const lines = [lead + '┌' + rule('─', body.w + 1)]
        body.lines.forEach((l, i) => lines.push((i === h - 1 ? idx + '╲' : lead) + '│ ' + l))
        return fit(lines, body.base + 1)
      }
      case 'scripts': {
        if (n.base.t === 'brace') {
          const label = n.base.under ? n.sub : n.sup
          return braced(box(n.base.body, tight), n.base.under, label && box(label, true))
        }
        // \sideset{_a}{'}\sum_{i}: the limits centre on the ∑, the corners beside it.
        const side = n.base.t === 'sideset' ? n.base : undefined
        const op = limitsOp(n)
        if (op) {
          const opBox = box(op, tight)
          const small = (m?: Node) => m && trimBox(box(m, true))
          const parts = [small(n.sup), opBox, small(n.sub)].filter((b): b is Box => !!b)
          const column = vstack(parts, (parts[0] !== opBox ? parts[0]!.lines.length : 0) + opBox.base)
          if (!side) return column
          const pre = corners(side.pre), post = corners(side.post)
          const off = Math.floor((column.w - opBox.w) / 2), x = Math.max(width(pre), off)
          const middle = hcat([line(pre), opBox, line(post)]), top = column.base - opBox.base
          const lines = column.lines.map((l, k) =>
            middle.lines[k - top] === undefined ? ' '.repeat(x - off) + l : ' '.repeat(x - width(pre)) + middle.lines[k - top])
          return fit(lines, column.base)
        }
        const base = box(n.base, tight)
        if (base.lines.length === 1) return line(flat(n, tight))
        // On a tall base, as in TeX: the superscript ends on its top line, the
        // subscript starts on its bottom line (⎛a⎞² … ⎝b⎠ᵢ, or the bar of f(x)|ₓ₌₀).
        // A script Unicode has small letters for is drawn with them: ⎞², not ⎞2.
        const small = (m: Node | undefined, translate: (s: string) => string | undefined) => {
          if (!m) return undefined
          const b = box(m, true)
          const s = b.lines.length === 1 ? translate(flat(m, true).trim()) : undefined
          return s === undefined ? b : line(s)
        }
        const sub = small(n.sub, subscript), sup = small(n.sup, superscript)
        const w = Math.max(sup?.w ?? 0, sub?.w ?? 0)
        const above = sup ? sup.lines.length - 1 : 0, h = base.lines.length
        const below = sub ? sub.lines.length - 1 : 0
        const lines: string[] = []
        for (let r = 0; r < above + h + below; r++) {
          const right = sup?.lines[r] ?? sub?.lines[r - above - h + 1] ?? ''
          lines.push(pad(base.lines[r - above] ?? '', base.w) + pad(right, w))
        }
        return { lines, base: above + base.base, w: base.w + w }
      }
      case 'brace': return braced(box(n.body, tight), n.under)
      case 'boxed': {
        const body = trimBox(box(n.body, tight))
        // The inside is widened to a whole number of ─, so the sides line up.
        const cw = width('─')
        const inner = Math.ceil((body.w + 2) / cw) * cw
        const top = '─'.repeat(inner / cw)
        const lines = ['┌' + top + '┐', ...body.lines.map(l => '│ ' + pad(l, inner - 2) + ' │'), '└' + top + '┘']
        return fit(lines, body.base + 1)
      }
      case 'phantom': {
        const body = box(n.body, true)
        const w = n.keepW ? body.w : 0
        return n.keepH ? { lines: body.lines.map(() => ' '.repeat(w)), base: body.base, w } : line(' '.repeat(w))
      }
      case 'xarrow': {
        const [l, fill, r] = n.ends
        const above = box(n.above, true), below = n.below && box(n.below, true)
        const len = Math.max(above.w, below?.w ?? 0) + 2
        const arrow = line(l + rule(fill, len - width(l) - width(r)) + r)
        const parts = [above.w ? above : undefined, arrow, below].filter((b): b is Box => !!b)
        return vstack(parts, above.w ? above.lines.length : 0)
      }
      case 'accent': {
        const body = box(n.body, tight)
        if (body.lines.length === 1) return line(flat(n, tight))
        // A line over or under several lines is a rule; other marks have no tall form.
        const r = line(rule('─', body.w))
        if (n.mark === ACCENTS.overline || n.mark === ACCENTS.bar) return vstack([r, body], body.base + 1)
        if (n.mark === ACCENTS.underline) return vstack([body, r], body.base)
        // \cancel and \sout strike every character, as they do on one line.
        if (PER_CHAR_MARKS.has(n.mark)) {
          return fit(body.lines.map(l => markEach(l, n.mark)), body.base)
        }
        throw new Unsupported('accent over several lines')
      }
      case 'lr': {
        const body = trimBox(box(n.body, tight))
        const h = body.lines.length
        // A tall delimiter stands a space off the body; \left. draws none, so no space.
        const gap = (d: string) => (h > 1 && d ? [line(' ')] : [])
        return hcat([delim(n.l, h, body.base), ...gap(n.l), body, ...gap(n.r), delim(n.r, h, body.base)])
      }
      case 'env': return envBox(n, tight)
    }
  }

  function envBox(n: Extract<Node, { t: 'env' }>, tight: boolean): Box {
    // \substack: centred lines, as under a ∑.
    if (n.name === 'substack' || n.name === 'subarray') {
      return vstack(n.rows.map(r => trimBox(hcat(r.map(c => box(c, true))))), 0)
    }
    const inTight = cellsTight(n.name, tight)
    const isMatrix = n.name in BRACKETS
    const isCases = n.name === 'cases' || n.name === 'dcases'
    const centred = isMatrix || n.name === 'gather' || n.name === 'gathered'
    // An align cell keeps its edges: `&= b` starts with the space before `=`.
    const cells = n.rows.map(r => r.map(c => (isMatrix || isCases ? trimBox(box(c, inTight)) : box(c, inTight))))
    const cols = Math.max(...cells.map(r => r.length))
    const colW = Array.from({ length: cols }, (_, c) => Math.max(0, ...cells.map(r => r[c]?.w ?? 0)))
    // align: columns alternate right- and left-aligned, with no gap at the &.
    const gap = (c: number) => (c === 0 ? '' : isMatrix ? '  ' : isCases ? '   ' : c % 2 === 1 ? '' : '  ')
    const align = (s: string, c: number) =>
      centred ? center(s, colW[c]!) : !isCases && c % 2 === 0 && cols > 1 ? ' '.repeat(colW[c]! - width(s)) + s : pad(s, colW[c]!)
    const lines: string[] = []
    for (const r of cells) {
      // Cells sit on one baseline: the row is as tall as the most above it plus the most below.
      const top = Math.max(...r.map(b => b.base))
      const h = top + 1 + Math.max(...r.map(b => b.lines.length - 1 - b.base))
      for (let k = 0; k < h; k++) {
        lines.push(r.map((b, c) => gap(c) + align(b.lines[k - top + b.base] ?? '', c)).join(''))
      }
      if (n.name === 'smallmatrix' || r === cells[cells.length - 1]) continue
      if (isMatrix && h > 1) lines.push('')
    }
    const w = Math.max(...lines.map(width))
    const body: Box = { lines: lines.map(l => pad(l, w)), base: Math.floor((lines.length - 1) / 2), w }
    if (isCases) return hcat([delim('{', lines.length, body.base), line(' '), body])
    const br = BRACKETS[n.name]
    if (!br) return body
    const inner = br[0] ? hcat([line(' '), body, line(' ')]) : body
    return hcat([delim(br[0], lines.length, inner.base), inner, delim(br[1], lines.length, inner.base)])
  }

  return box
}
