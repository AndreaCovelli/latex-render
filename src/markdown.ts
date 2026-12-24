// Finds the math in a markdown text and draws it as Unicode: inline math as one
// line, display math that needs several as a fenced block, so the terminal
// keeps its alignment. Code is left alone.

import { displayMath, inlineMath } from './convert.ts'
import type { Options } from './convert.ts'

// Characters markdown would read as markup.
const escapeMd = (s: string) => s.replace(/[\\`*_[\]<>|~#]/g, '\\$&')

// Inline: $...$ with no space inside its edges, a closing $ not followed by a
// digit ("$5 and $10" is money, not math), or \(...\). An opening $ after a
// letter or digit counts only before a script on that word: error$_{k+1}$.
// A closing $ may run into an ordinal or plural suffix: the $k$th, $n$s.
const MATH = /\$\$([\s\S]+?)\$\$([ \t]*)|\\\[([\s\S]+?)\\\]([ \t]*)|\\\(([\s\S]+?)\\\)|(?:(?<![\\$\w])\$(?![\s$])|(?<=[A-Za-z0-9])\$(?=[_^][^\s$]))((?:\\\$|[^$\n])+?)(?<![\s\\])\$(?:(?![\d$\w])|(?=(?:th|st|nd|rd|s)(?!\w)))/g

// The start of a line that belongs to markdown, not to its text: indentation,
// quote marks and list markers.
const LINE_LEAD = /^[ \t]*(?:(?:>[ \t]?|(?:[-*+]|\d{1,9}[.)])[ \t]+)[ \t]*)*/

function renderSpan(text: string, opts: Options): string {
  return text.replace(MATH, (all, d1, t1, d2, t2, i1, i2, offset: number, src: string) => {
    const display = d1 ?? d2
    // The spaces after a display block: kept if it stays on its line, dropped
    // if it becomes a code block, where the text after it starts a new line.
    const trail: string = t1 ?? t2 ?? ''
    const lineStart = src.lastIndexOf('\n', offset - 1) + 1
    // What a line inside the block must start with to stay in the list item or
    // quote it began in: `> ` stays, a list marker (`- `, `1. `) becomes spaces.
    const lead = LINE_LEAD.exec(src.slice(lineStart, offset))![0]
    const indent = lead.replace(/(?:[-*+]|\d{1,9}[.)])(?=[ \t])/g, m => ' '.repeat(m.length))
    // In a quote, the lines of the math carry the quote's `>` too: they are not math.
    const quotes = (indent.match(/>/g) ?? []).length
    const unquote = (s: string) =>
      quotes ? s.replace(new RegExp(`\n[ \t]*(?:>[ \t]?){0,${quotes}}`, 'g'), '\n') : s
    const source = unquote(all.slice(0, all.length - trail.length))
    const alone = src.slice(lineStart + lead.length, offset).trim() === ''
    const rest = offset + all.length < src.length && src[offset + all.length] !== '\n'
    // The opening fence goes right after the lead when nothing else is before it.
    // The blank line after the block keeps a quote's `>`, so the quote goes on.
    const more = offset + all.length < src.length
    const fenced = (lines: string[]) =>
      (alone ? '' : '\n' + indent) + ['```', ...lines, '```'].map((l, k) => (k === 0 ? l : indent + l)).join('\n') + '\n' +
      (rest ? indent : quotes && more ? indent.trimEnd() : '')
    try {
      if (display === undefined) return escapeMd(inlineMath(i1 ?? i2, opts))
      const lines = displayMath(unquote(display).trim(), opts)
      return lines.length === 1 ? escapeMd(lines[0]!.trim()) + trail : fenced(lines)
    } catch {
      // Something it does not know: the source as written, which markdown
      // would otherwise strip of its backslashes (\, and \\).
      return display === undefined ? escapeMd(all) : fenced(source.split('\n'))
    }
  })
}

// Leaves fenced code blocks and `code spans` alone.
export function renderMath(md: string, opts: Options = {}): string {
  if (!/\$|\\[(\[]/.test(md)) return md
  const out: string[] = []
  const lines = md.split('\n')
  let fence: string | null = null
  let prose: string[] = []
  const flush = () => { if (prose.length) out.push(renderProse(prose.join('\n'), opts)); prose = [] }
  for (const l of lines) {
    const mark = /^\s*(`{3,}|~{3,})/.exec(l)?.[1]
    if (fence) {
      out.push(l)
      if (mark && mark[0] === fence[0] && mark.length >= fence.length && l.trim() === mark) fence = null
    } else if (mark) {
      flush()
      fence = mark
      out.push(l)
    } else prose.push(l)
  }
  flush()
  return out.join('\n')
}

function renderProse(s: string, opts: Options): string {
  let result = ''
  let last = 0
  for (const m of s.matchAll(/(`+)[\s\S]*?(?<!`)\1(?!`)/g)) {
    result += renderSpan(s.slice(last, m.index), opts) + m[0]
    last = m.index! + m[0].length
  }
  return result + renderSpan(s.slice(last), opts)
}
