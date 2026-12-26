# Contract, version 1

The player is shared. A paper supplies data and, when it helps, sandboxed visuals. Nothing in one paper's folder can change how another paper renders.

| Shared, fixed | Per paper, free |
|---|---|
| Flow, look, navigation, saving, parking, comments | Which exercises run, their order, wording and minutes |
| The ten exercise types below | All content inside them |
| Guess before reveal; a reason before each verdict | Evidence, wrong options, explanations |
| The visual sandbox and its `gym` interface | Any drawing or interaction inside it |

Need something the types cannot do? Build it as a visual. A visual that proves useful for a second paper can be promoted to a shared type, by the student, with a contract version bump.

## Folder

    library/<id>/
      paper.pdf, text.md     source, never edited
      claims.json            [{claim, where, quote, strength: supported / weak / not tested}]
      studio.json            the exercises
      visuals/<name>.js      optional

## studio.json

    {"contract": 1, "id": "<folder name>", "title": "", "short": "", "url": "https://...", "type": "method|study|benchmark|system",
     "check": [{"id": "theme", "q": "..."}],
     "exercises": [ ... ]}

Every exercise has `id` (lowercase, hyphens, unique), `type`, `title`, `minutes`, and `evidence: [{"where": "Table 2", "quote": "up to 25 exact words"}]`. Every piece of evidence needs a quote. Optional: `intro`, `next` (a teaser question), `visual` (shown after the answer), `parked: true` (starts outside the core path), `derived: [{"value": 3.8, "from": "97.3 - 93.5"}]` for a number you worked out yourself.

| type | fields |
|---|---|
| choice | q, options[], answer (index), why |
| map | nodes[3-9] {id, kind: model/guard/proof/data, title, sub, receives, does, passes}, blanks[] of node ids, loop {from, to, label} |
| match | items[2-6] {id, title, sub, text, gap}: the student matches each gap to its item |
| predict | items[] {label, actual, min, max}, after |
| derive | steps[] {q, options[], answer, eq, why} |
| judge | claims[] {text, verdict: 0 supported / 1 weak / 2 not tested, why} |
| compute | q, setup, answer, tol, hints[] {near, text}, why |
| code | stub, tests, reference |
| write | prompt, reference |
| visual | visual, intro: the visual itself is the exercise and must call gym.answer() |

All text is plain text. HTML is shown literally.

`check` looks up every decimal and percentage in an explanation, and every `predict` score, in text.md. It does not check whole numbers, or that a number describes the right thing. A paper with missing evidence still opens, with a notice.

Rewording an explanation never affects an answer. Changing what is asked, the options or the key marks the old answer as out of date. The student can bring it back, but prefer a new id for a new question.

## Visuals

    function mount(el, gym) { ... }

It runs alone in a sandboxed frame: no network, no access to the page, other papers or saved answers.

- `gym.saved`: what this visual last saved, or null
- `gym.save(value)`: store small JSON
- `gym.answer(value)`: mark the exercise as answered
- `gym.color`: ink, dim, line, bg, panel, blue, green, amber, red. Use these so both themes work.
- A visual that throws, or stops responding for 6 seconds, is removed and reported.
- Height is measured automatically. It must work at 340px wide, and by keyboard.

A visual earns its place if the student moves one variable, predicts first, and sees why the result happens. Label invented numbers as an illustration.

## Compiling a paper

1. Write claims.json first: each claim with its section and an exact quote.
2. Pick 4 to 5 core exercises, 30 minutes at most. Add up to 5 more with `parked: true`.
3. Must-run types. method: map, derive. study: predict, judge. benchmark: judge, plus a visual or write exercise that attacks the grader. system: map, plus a trade-off choice or write.
4. `check` asks three things: main theme, place in the field, open questions.
5. At most one visual in the core path. None is better than a decorative one.
6. Mark anything inferred as an inference in the text.

## Question tests

Reject a question if it still works with another paper's name swapped in, if the abstract alone answers it, or if a wrong option is not a mistake a real reader would make.
