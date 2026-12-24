// One LaTeX expression -> text. Both functions throw Unsupported on anything
// they do not know.

import { row, space } from './ast.ts'
import { displayRenderer } from './display.ts'
import { inlineRenderer } from './inline.ts'
import { parse } from './parse.ts'
import { terminalWidth } from './width.ts'

export type Options = {
  // The terminal draws East Asian ambiguous-width characters two columns wide.
  ambiguousWide?: boolean
}

export function inlineMath(tex: string, { ambiguousWide = false }: Options = {}): string {
  return inlineRenderer(terminalWidth(ambiguousWide)).flat(parse(tex).node, false).trim()
}

// The lines of the drawing.
export function displayMath(tex: string, { ambiguousWide = false }: Options = {}): string[] {
  const { node, tag } = parse(tex)
  const width = terminalWidth(ambiguousWide)
  const drawn = displayRenderer(width)(tag ? row([node, space(4), tag]) : node, false)
  return drawn.lines.map(l => l.trimEnd())
}
