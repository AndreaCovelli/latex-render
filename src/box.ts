// Blocks of lines, and how to join them. The layout knows nothing of math.

import type { Width } from './width.ts'

// `base` is the line that sits on the text's baseline. Every line is `w`
// columns wide: build a box with `fit`, `line`, `hcat` or `vstack`.
export type Box = { lines: string[]; base: number; w: number }

// Top, middle and bottom of a tall delimiter, and its one-line form.
const TALL: Record<string, [string, string, string, string]> = {
  '(': ['⎛', '⎜', '⎝', '('], ')': ['⎞', '⎟', '⎠', ')'],
  '[': ['⎡', '⎢', '⎣', '['], ']': ['⎤', '⎥', '⎦', ']'],
  '{': ['⎧', '⎪', '⎩', '{'], '}': ['⎫', '⎪', '⎭', '}'],
  '|': ['│', '│', '│', '|'], '‖': ['‖', '‖', '‖', '‖'],
  '⌈': ['⌈', '│', '│', '⌈'], '⌉': ['⌉', '│', '│', '⌉'],
  '⌊': ['│', '│', '⌊', '⌊'], '⌋': ['│', '│', '⌋', '⌋'],
  '⟨': ['╱', '⟨', '╲', '⟨'], '⟩': ['╲', '⟩', '╱', '⟩'],
}

export function boxTools(width: Width) {
  // `ch` repeated to fill at least `cols` columns.
  const rule = (ch: string, cols: number) => ch.repeat(Math.max(1, Math.ceil(cols / width(ch))))
  const pad = (s: string, w: number) => s + ' '.repeat(Math.max(0, w - width(s)))
  // A box whose width is that of its widest line. Every line is padded to it:
  // vstack centres line by line, so a ragged box would lose its own alignment.
  const fit = (lines: string[], base: number): Box => {
    const w = Math.max(0, ...lines.map(width))
    return { lines: lines.map(l => pad(l, w)), base, w }
  }
  const center = (s: string, w: number) => {
    const left = Math.floor((w - width(s)) / 2)
    return pad(' '.repeat(Math.max(0, left)) + s, w)
  }
  const line = (s: string): Box => ({ lines: [s], base: 0, w: width(s) })

  function hcat(boxes: Box[]): Box {
    if (boxes.length === 0) return line('')
    const above = Math.max(...boxes.map(b => b.base))
    const below = Math.max(...boxes.map(b => b.lines.length - 1 - b.base))
    const lines: string[] = []
    for (let r = -above; r <= below; r++) {
      lines.push(boxes.map(b => pad(b.lines[b.base + r] ?? '', b.w)).join(''))
    }
    return { lines, base: above, w: boxes.reduce((a, b) => a + b.w, 0) }
  }

  function vstack(boxes: Box[], base: number, align: (s: string, w: number) => string = center): Box {
    const w = Math.max(...boxes.map(b => b.w))
    const lines = boxes.flatMap(b => b.lines.map(l => align(l, w)))
    return { lines, base, w }
  }

  // Drops the blank columns a box has at both sides.
  function trimBox(b: Box): Box {
    const used = b.lines.filter(l => l.trim())
    if (!used.length) return b
    const left = Math.min(...used.map(l => width(l) - width(l.trimStart())))
    return fit(b.lines.map(l => Array.from(l).slice(left).join('').trimEnd()), b.base)
  }

  function delim(ch: string, h: number, base: number): Box {
    if (!ch) return { lines: Array(h).fill(''), base, w: 0 }
    const t = TALL[ch]
    if (h === 1 || !t) return fit(Array.from({ length: h }, (_, i) => (i === base ? ch : t ? t[1] : ' ')), base)
    const lines = Array.from({ length: h }, (_, i) => (i === 0 ? t[0] : i === h - 1 ? t[2] : t[1]))
    if ((ch === '{' || ch === '}') && h >= 3) lines[Math.floor(h / 2)] = ch === '{' ? '⎨' : '⎬'
    // ⟨ of any height: ╱ over the top half, ╲ under the bottom half, ⟨ at an odd middle.
    if (ch === '⟨' || ch === '⟩') {
      const [up, down] = ch === '⟨' ? ['╱', '╲'] : ['╲', '╱']
      return fit(Array.from({ length: h }, (_, i) => (2 * i + 1 === h ? ch : 2 * i < h ? up : down)), base)
    }
    return fit(lines, base)
  }

  // a + b        n
  // ╰─┬─╯  or  ╭─┴─╮
  //   n        a + b
  function braced(body: Box, under: boolean, label?: Box): Box {
    // In glyphs: a terminal that draws ─ two columns wide gets half as many.
    const cw = width('─')
    const n = Math.max(Math.ceil(body.w / cw), 3), w = n * cw
    const inner: Box = { lines: body.lines.map(l => center(l, w)), base: body.base, w }
    const mid = Math.floor((n - 1) / 2)
    const [l, tick, r] = under ? ['╰', '┬', '╯'] : ['╭', '┴', '╮']
    const brace = line(l + '─'.repeat(mid - 1) + tick + '─'.repeat(n - mid - 2) + r)
    if (under) return vstack(label ? [inner, brace, label] : [inner, brace], inner.base)
    const parts = label ? [label, brace, inner] : [brace, inner]
    return vstack(parts, (label ? label.lines.length : 0) + 1 + inner.base)
  }

  return { rule, pad, fit, center, line, hcat, vstack, trimBox, delim, braced }
}
