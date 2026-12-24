// How many terminal columns text takes.

import { AMBIGUOUS, WIDE } from './generated/widths.ts'

export type Width = (s: string) => number

function inRanges(cp: number, r: readonly number[]) {
  let lo = 0, hi = r.length / 2 - 1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (cp < r[mid * 2]!) hi = mid - 1
    else if (cp > r[mid * 2 + 1]!) lo = mid + 1
    else return true
  }
  return false
}

const ZERO_WIDTH = /[\p{Mn}\p{Me}\u200b-\u200f\u2060]/u

// Combining marks take no column, wide characters two. `ambiguousWide`: the
// terminal draws East Asian ambiguous-width characters (α, →, ─, …) in two.
export const terminalWidth = (ambiguousWide: boolean): Width => s => {
  let n = 0
  for (const ch of s) {
    const cp = ch.codePointAt(0)!
    if (cp < 0xa1) { n++; continue }
    if (ZERO_WIDTH.test(ch)) continue
    n += inRanges(cp, WIDE) || (ambiguousWide && inRanges(cp, AMBIGUOUS)) ? 2 : 1
  }
  return n
}
