# latex-render

A Claude Code mod that draws the LaTeX math in Claude's replies as Unicode in
the terminal. Only the drawing changes: the stored message, and what Claude
sees, keep the LaTeX source.

| Claude writes | The terminal shows |
| --- | --- |
| `$x^2 + y^2 = z^2$` | x² + y² = z² |
| `$\sum_{i=1}^{n} i$` | ∑ᵢ₌₁ⁿ i |
| `$f: \mathbb{N} \to \mathbb{Z}$` | f: ℕ → ℤ |
| `$\frac{1}{2}$`, `$\frac{a+b}{c}$` | ½, (a+b)/c |

Display math (`$$…$$`, `\[…\]`) that needs several lines is drawn in a code
block so its columns stay aligned:

```
    −b±√(b²−4ac)        n      n(n+1)       a + b
x = ────────────        ∑  i = ──────       ╰─┬─╯
         2a            i=1       2            n
```

It handles:

- fractions, roots, sub/superscripts, and big operators with limits (also
  `\substack` and `\sideset`)
- `\left…\right`, matrices (`pmatrix`, `bmatrix`, `vmatrix`, …), `cases`,
  `aligned`
- `\underbrace`/`\overbrace` (drawn in display math only), `\boxed`,
  `\xrightarrow` and the other extensible arrows, `\tag`
- accents, `\cancel`, `\mathbb`/`\mathcal`/`\mathbf`/`\mathfrak`/…
- `\color`/`\textcolor`, which keep the text but drop the colour
- `\phantom`, `\quad`, `\hspace` and the other spacing commands
- about 2,000 symbols: Greek letters, operators, relations, arrows and more,
  plus `\colon` and function names such as `\lcm`

Spacing follows TeX's rules, not the spaces in the source: operators are spaced
(`a+b` is a + b), except in scripts and fractions, and a sign is not
(`a \times -b` is a × −b). Spaces between other terms are kept, as in
`f(x) dx`.

What it leaves alone:

- Prices such as `$5 and $10`, `code spans` and fenced code blocks.
- Math with a command or environment it does not know, or that does not parse:
  that is shown as its LaTeX source, backslashes intact, rather than a guess.
  Inline `\underbrace`/`\overbrace` are shown as source too, since one line has
  no room for the brace.
- Every surface but the terminal (desktop, VS Code, mobile).

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install latex-render --marketplace AndreaCovelli/latex-render
```

Answer `y` to add the marketplace, then pick a scope (user, the first, makes
it load in every session). From a shell:

```
claude plugin install latex-render --marketplace AndreaCovelli/latex-render
```

Requires a Claude Code version that runs mods (function-hook plugins); it was
built on 2.1.316. To try a local checkout for one session:
`claude --plugin-dir /path/to/latex-render`.

### Setting

**Wide ambiguous-width symbols** (`ambiguousWide`, off by default). Some
terminals draw symbols such as α, → and ─ two columns wide: those set for a
CJK locale, or with an "ambiguous width: wide" option. In those terminals,
turn this on so multi-line math stays aligned. You can set it at install
time, or later in `/config`. Wide characters such as 日本 always count as two
columns.

### Seeing the source

`/latex-render source` shows every reply as the LaTeX Claude wrote, for the
rest of the session; run it again to draw the math again. The ctrl+o
transcript draws the math too, but pressing `v` there opens the stored text,
LaTeX included, in an editor.

### Getting Claude to write LaTeX

Claude only writes LaTeX when it has a reason to. A line like this in your
`CLAUDE.md` makes it a habit:

```
Write math in LaTeX: $...$ inline and $$...$$ for display.
```

## Layout

- `hooks/register.ts`: the `ui.render` hook on `AssistantMessage` that rewrites
  the text before the terminal draws it, and the `/latex-render` command.
- `types/index.d.ts`: the session state the mod keeps (whether
  `/latex-render source` is on).
- `src/`: the converter, pure functions with no engine calls and no I/O.
  `markdown.ts` finds the math, `parse.ts` reads it into a tree, and `inline.ts`
  and `display.ts` draw that tree.
- `src/generated/`: the symbol table, built by `scripts/gen-symbols.mjs` from
  markview.nvim, render-latex.nvim and unicode-math, and the terminal column
  widths, built by `scripts/gen-widths.py` from the Unicode data.
- `*.test.ts(x)`, beside the code they test.

## Development

With [mise](https://mise.jdx.dev), which pins the tools:

```
mise install
mise run setup
mise run check             # what CI runs
mise run check:types:all   # also the hooks and tests, once Claude Code has loaded the mod and laid its types
```

Without it: `claude plugin validate .`, `claude plugin test .`, and `tsc -p src`
or `tsc -p .`.

The mod uses Claude Code's function-hook API, which is marked early access; a
Claude Code update may change it.

## License

Apache-2.0: see [LICENSE](LICENSE). The symbol table comes from
[markview.nvim](https://github.com/OXY2DEV/markview.nvim) and
[render-latex.nvim](https://github.com/techwizrd/render-latex.nvim), both
Apache-2.0; the width tables come from the Unicode Character Database.
[NOTICE](NOTICE) has the credits.
