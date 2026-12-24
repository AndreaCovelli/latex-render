// Accents, as combining marks.

export const ACCENTS = {
  hat: '\u0302',
  widehat: '\u0302',
  bar: '\u0304',
  overline: '\u0305',
  vec: '\u20d7',
  overrightarrow: '\u20d7',
  dot: '\u0307',
  ddot: '\u0308',
  tilde: '\u0303',
  widetilde: '\u0303',
  check: '\u030c',
  breve: '\u0306',
  acute: '\u0301',
  grave: '\u0300',
  underline: '\u0332',
  mathring: '\u030a',
  dddot: '\u20db',
  overleftarrow: '\u20d6',
  cancel: '\u0338',
  bcancel: '\u20e5',
  xcancel: '\u0338\u20e5',
  sout: '\u0336',
}

// Marks drawn on every character rather than once over the whole body.
export const PER_CHAR_MARKS = new Set<string>([
  ACCENTS.overline, ACCENTS.underline, ACCENTS.cancel, ACCENTS.bcancel, ACCENTS.xcancel, ACCENTS.sout,
])

// `mark` on every character of `s` but the spaces.
export const markEach = (s: string, mark: string) => Array.from(s, c => (c === ' ' ? c : c + mark)).join('')
