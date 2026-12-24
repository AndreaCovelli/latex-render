# AGENTS.md

Guidance for coding agents working in this repository.

## What this is

A Claude Code mod (a function-hook plugin) that redraws the LaTeX math in
Claude's replies as Unicode, in the terminal only. It changes the drawing,
never the stored message or what the model sees.

## Layout

- `.claude-plugin/plugin.json`: the manifest (`name` must stay `latex-render`:
  it is the install name).
- `.claude-plugin/marketplace.json`: makes the repo installable with
  `/plugin install latex-render --marketplace AndreaCovelli/latex-render`.
- `.claude-plugin/icon.png`: the plugin icon, 1024×1024.
- `hooks/hooks.json`: names the hooks module, `./register.ts`.
- `hooks/register.ts`: one `ui.render` hook on `AssistantMessage`. It rewrites
  `e.props.text` on the `terminal` surface and passes everything else through
  with `next(e)`; its `.catch` falls back to `next(e)` so a converter bug can
  never blank a reply. It also serves `/latex-render source`, which flips the
  `showingSource` atom; the hook reads it while drawing, so a switch redraws
  every reply. The hook cannot tell the ctrl+o transcript from the normal view
  (`AssistantMessage` has no such prop), so it draws the same in both.
- `types/index.d.ts`: the `$.state` contract (`showingSource`), named by
  `types` in `plugin.json`; `claude plugin validate` checks the module against
  it.
- `src/`: the converter. Pure: no `$` engine calls, no I/O.
  - `markdown.ts`: `renderMath(markdown)` finds math outside code.
  - `convert.ts`: `inlineMath(tex)` and `displayMath(tex)` convert one
    expression.
  - `parse.ts`: LaTeX to the tree in `ast.ts`; `commands.ts` is its command
    table, `symbols.ts` gives glyphs and their math classes.
  - `spacing.ts`: the gaps in a row, from the math classes.
  - `inline.ts` and `display.ts`: the two renderers; `box.ts` is the 2D layout
    under `display.ts`, `width.ts` counts terminal columns.
  - `fonts.ts`, `accents.ts`: letters in a font, combining marks.
- `src/generated/`: do not edit by hand.
  - `symbols.ts`: `PORTED_SYMBOLS` (about 2,000 names from markview.nvim and
    render-latex.nvim) and `CLASS_CHARS` (the math classes unicode-math gives
    those glyphs), written by `scripts/gen-symbols.mjs`; its header has the
    usage. `VERBOSE=1` lists the entries it drops (emoji, wide glyphs, names
    that are not plain letters).
  - `widths.ts`: `WIDE` and `AMBIGUOUS`, East_Asian_Width ranges, written by
    `python3 -I scripts/gen-widths.py src/generated/widths.ts` from the running
    Python's `unicodedata`.
- `mise.toml`: pinned tools and the check tasks CI runs. Claude Code is pinned
  under `[vars]`, not `[tools]`, so it never replaces your own `claude` here.
- `LICENSE` (Apache-2.0) and `NOTICE`: keep the NOTICE credits when the ported
  data changes source.
- `*.test.ts(x)`, beside the code: tests for `claude plugin test`.
- `.claude-plugin/types/`: written by the engine when it loads the mod;
  git-ignored. Never edit or commit it.

## How the converter works

1. `renderMath` skips fenced blocks and code spans, then matches `$$…$$`,
   `\[…\]`, `\(…\)` and `$…$`. A `$` span needs no space inside its edges and a
   closing `$` not followed by a digit, so prices (`$5 and $10`) stay text.
   An opening `$` right after a letter or digit counts only before a script
   (`error$_{k+1}$`), so `a$b` stays text.
2. `parse()` builds the tree. Anything it does not know (a command, an
   environment, a delimiter) or cannot parse (unbalanced braces, `\left`
   without `\right`, a stray `\end`) throws `Unsupported`. The parser never
   draws: it must not import a renderer or decide a space.
3. Both renderers get the gaps of a row from `arrange()` in `spacing.ts`. Inline
   math goes through `flat()` to one line. Display math goes through `box()`, a
   2D layout of `Box { lines, base, w }` joined by `hcat`/`vstack` on baselines;
   several lines become a fenced code block.
4. On `Unsupported` the span is shown as its source: inline math escaped for
   markdown (so `\,` and `\\` keep their backslashes), display math as a code
   block.

Conventions to keep:

- Unknown input shows its source. Never add a silent fallback that guesses.
- Spacing comes from TeX's math classes (`Cls`), never from string matching on
  drawn text. Operators ignore the source's spaces: spaced at the top level, not
  when `tight` (inside fractions and scripts). An operator without an operand on
  one side is a sign. Between other terms the source's space (`glue`) is kept.
- An environment sets its own style, so its operators are spaced inside a
  fraction too; `INHERITS_STYLE` in `inline.ts` lists the exceptions.
- Every node is a complete `switch` case in `withFont`, `flat` and `box`. Do not
  add a `default` there: the compiler finds the missing case.
- Text drawn into markdown goes through `escapeMd`; text in a code block does
  not.
- `width()` counts terminal columns: combining marks 0, `WIDE` 2, `AMBIGUOUS`
  2 when the `ambiguousWide` option is on, else 1. Box drawing must hold under
  both settings: draw rules with `rule(ch, cols)` (rounds up to whole glyphs),
  and build a box whose lines carry non-ASCII glyphs with `fit(lines, base)`,
  never with a hand-counted `w`. Use `width(s)`, never `s.length`.
- Every line of a `Box` is `w` columns wide. `vstack` centres line by line, so
  a ragged box loses its own alignment (a ∑'s limit drifts off the ∑).
- The `ambiguousWide` option reaches the renderers as a `Width` function from
  `terminalWidth()`; `register.ts` reads it from the manifest's `userConfig`.
- Spaces after a control word (`\langle u`) are dropped by the parser, as in TeX.
- Inline `\underbrace`/`\overbrace` throw `Unsupported`, so they show their
  source: one line has no room for the brace.
- The parser looks a name up in `COMMANDS` before the symbols, so a ported name
  (the table has `sqrt`, `not`, `underbrace`, `overbrace` as glyphs) can never
  shadow a command. `define` throws on a name defined twice.

## Adding a command

- A plain symbol: `OWN_SYMBOLS` in `symbols.ts`, which overrides the ported
  table; if its glyph alone gives the wrong class, also `OWN_CLASSES`. To pick up
  upstream changes instead, regenerate `src/generated/symbols.ts`.
- Anything else: a `define` in `commands.ts`. A function name goes in the list
  with limits in display or the one without; fonts, accents and environments
  have tables of their own.
- A new structure also needs a `Node` variant in `ast.ts`, a case in each
  renderer and in `withFont`, and in `edges` (`spacing.ts`) if it is not
  ordinary.

Add a test in `src/convert.test.ts` for each new construct, inline and
display.
A new multi-line construct also goes in the pieces of the test "a multi-line
piece keeps its own layout inside any other construct", and a new way of
holding one (a stretched, centred or padded box) in its wrappers.

## Checks

Before committing:

```
mise run check             # what CI runs
mise run check:types:all   # needs .claude-plugin/types, laid when the engine loads the mod
```

CI cannot run the second: `plugin validate` and `plugin test` do not lay the types.

For a quick look at output, `node` runs `src/convert.ts` directly (type
stripping): import `inlineMath`/`displayMath` from it in a scratch `.mjs`
outside the repo. Avoid TypeScript syntax Node cannot strip (parameter
properties, enums, namespaces).

## Commits

Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `refactor:` …).

## Constraints of the mod runtime

The hooks module runs in its own environment: no DOM, no Node, no `require`,
no dynamic `import()`. Files are ES modules imported with `import`
declarations. The hook API is early access and may change between Claude Code
releases; the types in `.claude-plugin/types/claude-code/index.d.ts` are the
reference for the installed version.
