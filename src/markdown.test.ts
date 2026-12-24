import { expect, test } from 'claude-code/testing'
import { renderMath } from './markdown.ts'

test('an unknown command shows the LaTeX as written, backslashes kept', () => {
  expect(renderMath('see $\\softplus(x)\\, y$ here')).toBe('see $\\\\softplus(x)\\\\, y$ here')
})

test('unknown display math becomes a code block of its source', () => {
  expect(renderMath('$$\n\\foo{x}\n$$')).toBe('```\n$$\n\\foo{x}\n$$\n```\n')
})

test('an inline overbrace shows its source', () => {
  expect(renderMath('so $\\overbrace{a+b}^{n}$')).toBe('so $\\\\overbrace{a+b}^{n}$')
})

test('ambiguousWide reaches the drawing', () => {
  expect(renderMath('$$\\boxed{x}$$', { ambiguousWide: true })).toBe('```\n┌──┐\n│ x  │\n└──┘\n```\n')
})

test('text after a display block drawn mid-sentence starts its line with no space', () => {
  expect(renderMath('roots $$x = \\frac{a}{b}$$ and more')).toBe('roots \n```\n     a\nx = ───\n     b\n```\nand more')
  expect(renderMath('a $$\\foo{x}$$ b')).toBe('a \n```\n$$\\foo{x}$$\n```\nb')
  expect(renderMath('a $$x + y$$ b')).toBe('a x + y b')
  expect(renderMath('$$\\frac{a}{b}$$\nnext')).toBe('```\n a\n───\n b\n```\n\nnext')
})

test('a $ glued to a word opens math only for a script on that word', () => {
  expect(renderMath('becomes "error$_{k+1}\\le$ error$_k$", which')).toBe('becomes "errorₖ₊₁ ≤ errorₖ", which')
  expect(renderMath('x$^2$ and e$^{i\\pi}$')).toBe('x² and e^(iπ)')
  expect(renderMath('a$b and c$d')).toBe('a$b and c$d')
  expect(renderMath('perl foo$_ bar$ baz')).toBe('perl foo$_ bar$ baz')
})

test('display math in a list item or a quote stays in it', () => {
  expect(renderMath('1. $$x = \\frac{1}{2}$$')).toBe('1. ```\n        1\n   x = ───\n        2\n   ```\n')
  expect(renderMath('  - $$\\frac{a}{b}$$ tail')).toBe('  - ```\n     a\n    ───\n     b\n    ```\n    tail')
  expect(renderMath('> $$\n> \\frac{a}{b}\n> $$\n> after')).toBe('> ```\n>  a\n> ───\n>  b\n> ```\n>\n> after')
  expect(renderMath('> quote $$\\frac{a}{b}$$')).toBe('> quote \n> ```\n>  a\n> ───\n>  b\n> ```\n')
})

test('a closing $ may run into an ordinal suffix', () => {
  expect(renderMath('the $k$th entry')).toBe('the kth entry')
})
